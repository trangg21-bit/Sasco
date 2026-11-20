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
            Check(fake.Sounds.Count == 2 && fake.Sounds.All(tone => tone == ReaderTone.Success), "Expected one immediate success beep per scan");
            Check(fake.Terminations == 0, "SDK terminated between scans");
            Check(fake.ThreadIds.Distinct().Count() == 1, "Native API calls crossed threads");
        }
        Check(fake.Terminations == 1, "SDK not terminated on exit");

        var delayed = new FakeReader { CompleteProcessing = false };
        using (var reader = new AccessIsReader(delayed))
        {
            await reader.Scan(CancellationToken.None).WaitAsync(TimeSpan.FromSeconds(2));
            Check(delayed.Sounds.TryPeek(out var tone) && tone == ReaderTone.Success, "Result returned before sound was sent");
            Check(!delayed.Stopped.IsSet, "Test must hold capture processing open");
            delayed.FinishProcessing();
            Check(delayed.Stopped.Wait(2000), "Delayed processing did not finish");
            Check(delayed.Sounds.Count == 1, "ProcessingComplete produced a duplicate beep");
        }

        var pending = new FakeReader { AutoComplete = false };
        using (var reader = new AccessIsReader(pending))
        using (var cancellation = new CancellationTokenSource())
        {
            var scan = reader.Scan(cancellation.Token);
            Check(pending.Started.Wait(2000), "Capture did not start");
            pending.BadDecode();
            Check(SpinWait.SpinUntil(() => pending.Sounds.Count == 1, 2000), "Bad decode did not produce immediate failure feedback");
            try { await reader.Scan(CancellationToken.None); throw new Exception("Concurrent scan accepted"); }
            catch (ReaderException e) when (e.Code == ReaderCode.Busy) { }
            cancellation.Cancel();
            try { await scan; throw new Exception("Cancellation ignored"); }
            catch (OperationCanceledException) { }
            Check(pending.Stopped.Wait(2000), "Cancelled capture did not stop");
            Check(pending.Sounds.All(tone => tone == ReaderTone.Failed), "Cancelled scan produced a success beep");
        }
        Console.WriteLine("Reader self-tests passed: warm reuse, sound configuration, STA ownership, cleanup, busy rejection, cancellation.");
    }

    private sealed class FakeReader : INativeReader
    {
        public int Initialisations, Terminations, FeedbackCalls;
        public bool AutoComplete = true, CompleteProcessing = true;
        public readonly ConcurrentQueue<ReaderTone> Sounds = new();
        public readonly ConcurrentBag<int> ThreadIds = new();
        public readonly ManualResetEventSlim Started = new(), Stopped = new();
        private Action<string>? mrz;
        private Action<int>? status;
        private void Track() => ThreadIds.Add(Environment.CurrentManagedThreadId);
        public void Initialise(Action<string> onMrz, Action<int> onStatus)
        { Track(); Initialisations++; mrz = onMrz; status = onStatus; }
        public bool CameraPresent() { Track(); return true; }
        public void EnableFeedback() { Track(); FeedbackCalls++; }
        public bool Beep(ReaderTone tone) { Track(); Sounds.Enqueue(tone); return true; }
        public void BadDecode() => status!(ReaderStatus.BadDecode);
        public void FinishProcessing() => status!(ReaderStatus.ProcessingComplete);
        public bool Start()
        {
            Track(); Started.Set();
            if (AutoComplete) { mrz!("fixture"); if (CompleteProcessing) FinishProcessing(); }
            return true;
        }
        public void Stop() { Track(); Stopped.Set(); }
        public void Terminate() { Track(); Terminations++; }
    }
}
