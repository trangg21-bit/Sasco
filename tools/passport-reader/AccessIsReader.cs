using System.Collections.Concurrent;
using System.Diagnostics;

// All native calls stay on one persistent STA, as required by Programmer's Guide p4.
sealed class AccessIsReader : IDisposable
{
    private readonly INativeReader native;
    private readonly BlockingCollection<Action> jobs = new();
    private readonly CancellationTokenSource stopping = new();
    private readonly SemaphoreSlim gate = new(1, 1);
    private readonly Thread worker;
    private bool initialised;
    private TaskCompletionSource<string>? pendingMrz;
    private int processingComplete;
    private int badDecode;
    private ScanTiming? lastTiming;
    public bool IsBusy => gate.CurrentCount == 0;
    public ScanTiming? LastTiming => Volatile.Read(ref lastTiming);

    public AccessIsReader(INativeReader? native = null)
    {
        this.native = native ?? new NativeReader();
        worker = new Thread(Run) { IsBackground = true, Name = "Access-IS reader" };
        worker.SetApartmentState(ApartmentState.STA);
        worker.Start();
    }

    private void Run()
    {
        try
        {
            while (!stopping.IsCancellationRequested)
            {
                if (jobs.TryTake(out var job, 25)) job();
                System.Windows.Forms.Application.DoEvents();
            }
        }
        finally { if (initialised) native.Terminate(); }
    }

    private void Initialise()
    {
        if (initialised) return;
        native.Initialise(raw =>
        {
            var pending = Volatile.Read(ref pendingMrz);
            if (string.IsNullOrWhiteSpace(raw))
                pending?.TrySetException(new ReaderException(ReaderCode.Decode, "Không đọc được dữ liệu hộ chiếu. Hãy quét lại."));
            else pending?.TrySetResult(raw);
        }, status =>
        {
            if (status == ReaderStatus.ProcessingComplete) Interlocked.Exchange(ref processingComplete, 1);
            if (status == ReaderStatus.BadDecode && Volatile.Read(ref pendingMrz) is not null)
                Interlocked.Exchange(ref badDecode, 1);
        });
        initialised = true;
    }

    // Start camera discovery when the bridge opens, before the operator presses Scan.
    public Task WarmUp()
    {
        var completion = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        jobs.Add(() =>
        {
            var timer = Stopwatch.StartNew();
            try { Initialise(); completion.TrySetResult(); }
            catch (Exception e) { completion.TrySetException(e); }
            Console.WriteLine($"reader_initialise_ms={timer.ElapsedMilliseconds}");
        });
        return completion.Task;
    }

    public async Task<ScanResult> Scan(CancellationToken cancellation)
    {
        if (!await gate.WaitAsync(0, cancellation))
            throw new ReaderException(ReaderCode.Busy, "Đầu đọc đang hoàn tất lượt quét trước. Vui lòng thử lại sau giây lát.");
        var completion = new TaskCompletionSource<ScanResult>(TaskCreationOptions.RunContinuationsAsynchronously);
        try
        {
            jobs.Add(() =>
            {
                try { ScanCore(completion, cancellation); }
                catch (OperationCanceledException) { completion.TrySetCanceled(); }
                catch (Exception e) { completion.TrySetException(e); }
                finally { gate.Release(); }
            });
        }
        catch { gate.Release(); throw; }
        return await completion.Task;
    }

    private void Pause(CancellationToken cancellation)
    {
        cancellation.ThrowIfCancellationRequested();
        stopping.Token.ThrowIfCancellationRequested();
        System.Windows.Forms.Application.DoEvents();
        Thread.Sleep(25);
    }

    private void ScanCore(TaskCompletionSource<ScanResult> completion, CancellationToken cancellation)
    {
        var timer = Stopwatch.StartNew();
        bool started = false;
        long readyMs = 0, mrzMs = 0;
        long soundMs = 0;
        bool? soundAccepted = null;
        var result = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
        try
        {
            Initialise();
            using var ready = CancellationTokenSource.CreateLinkedTokenSource(cancellation, stopping.Token);
            ready.CancelAfter(TimeSpan.FromSeconds(20));
            try { while (!native.CameraPresent()) Pause(ready.Token); }
            catch (OperationCanceledException) when (!cancellation.IsCancellationRequested && !stopping.IsCancellationRequested)
            { throw new ReaderException(ReaderCode.NotConnected, "Không tìm thấy đầu đọc. Kiểm tra USB và đóng ứng dụng khác đang dùng thiết bị."); }
            native.EnableFeedback();
            readyMs = timer.ElapsedMilliseconds;
            Interlocked.Exchange(ref processingComplete, 0);
            Interlocked.Exchange(ref badDecode, 0);
            Volatile.Write(ref pendingMrz, result);
            started = native.Start();
            if (!started) throw new ReaderException(ReaderCode.Initialisation, "Đầu đọc chưa sẵn sàng quét.");
            while (!result.Task.IsCompleted)
            {
                cancellation.ThrowIfCancellationRequested();
                if (Interlocked.Exchange(ref badDecode, 0) != 0 && !result.Task.IsCompleted)
                    SendBeep(ReaderTone.Failed);
                if (timer.ElapsedMilliseconds - readyMs >= 60000)
                    throw new ReaderException(ReaderCode.Timeout, "Chưa đọc được hộ chiếu. Đặt lại trang thông tin và quét lại.");
                if (!native.CameraPresent()) throw new ReaderException(ReaderCode.NotConnected, "Đầu đọc đã mất kết nối USB.");
                Pause(cancellation);
            }
            var raw = result.Task.GetAwaiter().GetResult();
            mrzMs = timer.ElapsedMilliseconds - readyMs;
            cancellation.ThrowIfCancellationRequested();
            var soundStarted = timer.ElapsedMilliseconds;
            soundAccepted = SendBeep(ReaderTone.Success);
            soundMs = timer.ElapsedMilliseconds - soundStarted;
            // Deliver data before capture cleanup; do not make the browser wait for native shutdown.
            completion.TrySetResult(new ScanResult(raw, readyMs, mrzMs));
        }
        finally
        {
            Volatile.Write(ref pendingMrz, null);
            var cleanupStarted = timer.ElapsedMilliseconds;
            try
            {
                // Finish capture processing before stopping; audio has already been sent before the response.
                // Bounded wait prevents a missing ProcessingComplete event from blocking subsequent scans.
                if (started && result.Task.IsCompletedSuccessfully)
                    while (Volatile.Read(ref processingComplete) == 0 && timer.ElapsedMilliseconds - cleanupStarted < 3000 && !stopping.IsCancellationRequested)
                        Pause(CancellationToken.None);
            }
            catch (OperationCanceledException) when (stopping.IsCancellationRequested) { }
            finally
            {
                if (started) native.Stop();
                Volatile.Write(ref lastTiming, new ScanTiming(readyMs, mrzMs, timer.ElapsedMilliseconds - cleanupStarted, soundMs, soundAccepted));
                Console.WriteLine($"scan_ready_ms={readyMs} scan_mrz_ms={mrzMs} scan_cleanup_ms={timer.ElapsedMilliseconds - cleanupStarted} sound_ms={soundMs} sound_accepted={soundAccepted}");
            }
        }
    }

    private bool SendBeep(ReaderTone tone)
    {
        var accepted = native.Beep(tone);
        if (!accepted) Console.Error.WriteLine("Reader did not accept sounder command.");
        return accepted;
    }

    public void Dispose()
    {
        stopping.Cancel();
        jobs.CompleteAdding();
        worker.Join(TimeSpan.FromSeconds(5));
    }
}

record ScanResult(string Mrz, long ReadyMs, long MrzMs);
record ScanTiming(long ReadyMs, long MrzMs, long CleanupMs, long SoundMs, bool? SoundAccepted);
static class ReaderStatus { public const int BadDecode = 3, ProcessingComplete = 4; }
static class ReaderCode
{
    public const string Busy = "READER_BUSY", Decode = "MRZ_DECODE_FAILED",
        Initialisation = "READER_INITIALISATION_FAILED", NotConnected = "READER_NOT_CONNECTED",
        Timeout = "SCAN_TIMEOUT", SdkMissing = "SDK_UNAVAILABLE";
}
sealed class ReaderException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}
