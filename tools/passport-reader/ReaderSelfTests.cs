using System.Collections.Concurrent;

static class ReaderSelfTests
{
    public static async Task Run()
    {
        static void Check(bool value, string message) { if (!value) throw new Exception(message); }
        var fake = new FakeReader();
        using (var reader = new AccessIsReader(fake))
        {
            await reader.WarmUp();
            var first = await reader.Scan(CancellationToken.None);
            Check(first.Mrz == "fixture", "MRZ not delivered");
            Check(fake.Stopped.Wait(2000), "Capture was not stopped");
            fake.Stopped.Reset();
            Check(SpinWait.SpinUntil(() => !reader.IsBusy, 2000), "Scan gate not released");
            await reader.Scan(CancellationToken.None);
            Check(fake.Stopped.Wait(2000), "Second capture did not stop");
            Check(fake.Initialisations == 1, "SDK was reinitialised between scans");
            Check(fake.FeedbackCalls == 2, "Sounder not enabled for both scans");
            Check(fake.Terminations == 0, "SDK terminated between scans");
            Check(fake.ThreadIds.Distinct().Count() == 1, "Native API calls crossed threads");
        }
        Check(fake.Terminations == 1, "SDK not terminated on exit");

        var pending = new FakeReader { AutoComplete = false };
        using (var reader = new AccessIsReader(pending))
        using (var cancellation = new CancellationTokenSource())
        {
            var scan = reader.Scan(cancellation.Token);
            Check(pending.Started.Wait(2000), "Capture did not start");
            try { await reader.Scan(CancellationToken.None); throw new Exception("Concurrent scan accepted"); }
            catch (ReaderException e) when (e.Code == ReaderCode.Busy) { }
            cancellation.Cancel();
            try { await scan; throw new Exception("Cancellation ignored"); }
            catch (OperationCanceledException) { }
            Check(pending.Stopped.Wait(2000), "Cancelled capture did not stop");
        }
        Console.WriteLine("Reader self-tests passed: warm reuse, sound configuration, STA ownership, cleanup, busy rejection, cancellation.");
    }

    private sealed class FakeReader : INativeReader
    {
        public int Initialisations, Terminations, FeedbackCalls;
        public bool AutoComplete = true;
        public readonly ConcurrentBag<int> ThreadIds = new();
        public readonly ManualResetEventSlim Started = new(), Stopped = new();
        private Action<string>? mrz;
        private Action<int>? status;
        private void Track() => ThreadIds.Add(Environment.CurrentManagedThreadId);
        public void Initialise(Action<string> onMrz, Action<int> onStatus)
        { Track(); Initialisations++; mrz = onMrz; status = onStatus; }
        public bool CameraPresent() { Track(); return true; }
        public void EnableFeedback() { Track(); FeedbackCalls++; }
        public bool Start()
        {
            Track(); Started.Set();
            if (AutoComplete) { mrz!("fixture"); status!(ReaderStatus.ProcessingComplete); }
            return true;
        }
        public void Stop() { Track(); Stopped.Set(); }
        public void Terminate() { Track(); Terminations++; }
    }
}
