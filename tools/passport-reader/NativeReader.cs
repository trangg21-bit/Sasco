using System.Runtime.InteropServices;

interface INativeReader
{
    void Initialise(Action<string> onMrz, Action<int> onStatus);
    bool CameraPresent();
    void EnableFeedback();
    bool Beep(ReaderTone tone);
    bool Start();
    void Stop();
    void Terminate();
}

// ABI verified against SDK 5.5.0.1 Includes/VideoOCR.h; callbacks use LPVOID, not ref uint.
sealed class NativeReader : INativeReader
{
    private const string Library = "VideoOCR.dll";
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate void MrzCallback(IntPtr parameter, IntPtr data);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    private delegate void StatusCallback(IntPtr parameter, int status);
    private MrzCallback? mrz;
    private StatusCallback? status;
    private readonly int[] readerState = new int[14];

    [DllImport(Library, CallingConvention = CallingConvention.StdCall)]
    private static extern bool voInitialiseReader(bool ir, bool colour, bool uv, bool rfid, bool autoStop);
    [DllImport(Library, CallingConvention = CallingConvention.StdCall)]
    private static extern bool voRegisterMrzCallback(MrzCallback callback, IntPtr parameter);
    [DllImport(Library, CallingConvention = CallingConvention.StdCall)]
    private static extern void voRegisterStatusCallback(StatusCallback callback, IntPtr parameter);
    [DllImport(Library, CallingConvention = CallingConvention.StdCall)]
    private static extern bool voQueryReaderState([Out] int[] state);
    [DllImport(Library, CallingConvention = CallingConvention.StdCall)]
    private static extern bool voStartRead();
    [DllImport(Library, CallingConvention = CallingConvention.StdCall)]
    private static extern bool voStopRead();
    [DllImport(Library, CallingConvention = CallingConvention.StdCall)]
    private static extern bool voTerminate();
    [DllImport(Library, CallingConvention = CallingConvention.StdCall)]
    private static extern void voSetMRZValidation(bool enabled);
    [DllImport(Library, CallingConvention = CallingConvention.StdCall)]
    private static extern void voSetSounder(bool enabled);
    [DllImport(Library, CallingConvention = CallingConvention.StdCall)]
    private static extern bool voSounderDirect(byte value);
    [DllImport(Library, CallingConvention = CallingConvention.StdCall)]
    private static extern void voSetAirportMode(bool enabled);

    public void Initialise(Action<string> onMrz, Action<int> onStatus)
    {
        mrz = (_, data) =>
        {
            string raw;
            try { raw = Marshal.PtrToStringBSTR(Marshal.ReadIntPtr(data)); }
            catch { raw = string.Empty; }
            onMrz(raw);
        };
        status = (_, value) => onStatus(value);
        if (!voInitialiseReader(true, false, false, false, true))
            throw new ReaderException(ReaderCode.Initialisation, "Không khởi tạo được đầu đọc. Hãy đóng ứng dụng khác đang dùng thiết bị.");
        try
        {
            if (!voRegisterMrzCallback(mrz, IntPtr.Zero))
                throw new ReaderException(ReaderCode.Initialisation, "Không đăng ký được chức năng đọc hộ chiếu.");
            voRegisterStatusCallback(status, IntPtr.Zero);
            voSetMRZValidation(true);
        }
        catch { voTerminate(); throw; }
    }
    public bool CameraPresent() => voQueryReaderState(readerState) && readerState[0] != 0;
    public void EnableFeedback()
    {
        // Disable automatic feedback, which waits for the full capture pipeline.
        // VIDEOOCR API 2.5.3 allows direct sound commands after camera initialisation.
        voSetSounder(false);
        voSetAirportMode(true); // Only report a good read for decoded MRZ/barcode, not an arbitrary page.
    }
    public bool Beep(ReaderTone tone) => voSounderDirect((byte)tone);
    public bool Start() => voStartRead();
    public void Stop() => voStopRead();
    public void Terminate()
    {
        voTerminate();
        GC.KeepAlive(mrz);
        GC.KeepAlive(status);
    }
}

enum ReaderTone : byte { Success = 1, Failed = 2 }
