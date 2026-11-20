using System.Runtime.InteropServices;

const string ScanRoute = "/scan";
const string HealthRoute = "/health";
const string BridgeVersion = "2";
if (args.Contains("--self-test"))
{
    await ReaderSelfTests.Run();
    return;
}
// The registered URL handler accepts only the fixed start command, never arbitrary CLI options.
if (args.Contains("--launch"))
{
    if (args.Length != 2 || args[0] != "--launch" || !Uri.TryCreate(args[1], UriKind.Absolute, out var launch)
        || launch.Scheme != "sasco-passport" || launch.Host != "start" || launch.AbsolutePath is not ("" or "/")
        || launch.Query.Length != 0 || launch.Fragment.Length != 0 || launch.UserInfo.Length != 0 || !launch.IsDefaultPort)
        return;
    args = [];
}
using var instance = new Mutex(true, "Local\\SascoPassportReader", out var firstInstance);
if (!firstInstance) return;
var sdkDirectory = Path.Combine(AppContext.BaseDirectory, "sdk");
if (!Directory.Exists(sdkDirectory))
{
    Console.Error.WriteLine("Missing sdk folder. Distribute the entire Passport Reader dist folder.");
    Environment.ExitCode = 1;
    return;
}
Directory.SetCurrentDirectory(sdkDirectory);
// Constrain native dependency loading to the packaged SDK and Windows directories.
SetDefaultDllDirectories(0x00001000);
AddDllDirectory(sdkDirectory);
if (args.Contains("--probe"))
{
    try
    {
        // A probe only checks native dependency loading; it does not capture documents.
        var handle = NativeLibrary.Load(Path.Combine(sdkDirectory, "VideoOCR.dll"));
        NativeLibrary.Free(handle);
        Console.WriteLine("Access-IS SDK x64 loaded successfully.");
        return;
    }
    catch (Exception e) { Console.Error.WriteLine(e.Message); Environment.ExitCode = 1; return; }
}
// Programmer's Guide 2.2: the native SDK reads these fixed ProgramData locations.
// Provision only missing files; never overwrite another installation's settings.
try
{
    var dataRoot = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "Access-IS", "DocumentReader");
    foreach (var directory in new[] { "Data", "DataHAAR", "certificates" })
    {
        var source = Path.Combine(sdkDirectory, directory);
        if (!Directory.Exists(source)) throw new IOException($"Missing SDK data folder: {directory}");
        foreach (var file in Directory.EnumerateFiles(source, "*", SearchOption.AllDirectories))
        {
            var target = Path.Combine(dataRoot, directory, Path.GetRelativePath(source, file));
            Directory.CreateDirectory(Path.GetDirectoryName(target)!);
            if (!File.Exists(target)) File.Copy(file, target, false);
        }
    }
}
catch (Exception e) when (e is IOException or UnauthorizedAccessException)
{
    Console.Error.WriteLine($"Cannot prepare Access-IS SDK configuration: {e.Message}");
    Environment.ExitCode = 1;
    return;
}
var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = args, ContentRootPath = AppContext.BaseDirectory });
using var reader = new AccessIsReader();
builder.WebHost.UseUrls("http://127.0.0.1:18765");
builder.Logging.ClearProviders(); // Do not log document payloads.
var origins = (builder.Configuration["origins"] ?? "http://localhost:8080;http://127.0.0.1:8080;http://localhost:5173;http://127.0.0.1:5173")
    .Split(';', StringSplitOptions.RemoveEmptyEntries).ToHashSet(StringComparer.Ordinal);
var app = builder.Build();
app.Use(async (context, next) =>
{
    context.Response.Headers.CacheControl = "no-store";
    var origin = context.Request.Headers.Origin.ToString();
    if (context.Request.Host.Host != "127.0.0.1" || !origins.Contains(origin))
    { context.Response.StatusCode = StatusCodes.Status403Forbidden; return; }
    context.Response.Headers.AccessControlAllowOrigin = origin;
    context.Response.Headers.Vary = "Origin";
    if (HttpMethods.IsOptions(context.Request.Method))
    {
        context.Response.Headers.AccessControlAllowMethods = "GET, POST, OPTIONS";
        context.Response.Headers.AccessControlAllowHeaders = "Content-Type";
        context.Response.Headers["Access-Control-Allow-Private-Network"] = "true";
        context.Response.StatusCode = StatusCodes.Status204NoContent;
        return;
    }
    await next();
});
app.MapGet(HealthRoute, () => Results.Ok(new { available = File.Exists(Path.Combine(sdkDirectory, "VideoOCR.dll")), version = BridgeVersion, busy = reader.IsBusy, timing = reader.LastTiming }));
app.MapPost(ScanRoute, async (HttpContext context) =>
{
    if (!context.Request.HasJsonContentType()) return Results.StatusCode(StatusCodes.Status415UnsupportedMediaType);
    try
    {
        var result = await reader.Scan(context.RequestAborted);
        context.Response.Headers["Server-Timing"] = $"ready;dur={result.ReadyMs}, mrz;dur={result.MrzMs}";
        return Results.Ok(new { mrz = result.Mrz });
    }
    catch (ReaderException e)
    { return Results.Json(new { code = e.Code, message = e.Message }, statusCode: e.Code == ReaderCode.Busy ? 409 : 503); }
    catch (Exception e) when (e is DllNotFoundException or BadImageFormatException or EntryPointNotFoundException)
    { return Results.Json(new { code = ReaderCode.SdkMissing, message = "Không nạp được SDK Access-IS x64 hoặc thư viện phụ thuộc. Chạy lại bộ đóng gói và kiểm tra runtime của SDK." }, statusCode: 503); }
    catch (OperationCanceledException) { return Results.StatusCode(499); }
});
app.Lifetime.ApplicationStarted.Register(() => { _ = WarmReader(); });
async Task WarmReader()
{
    try { await reader.WarmUp(); }
    catch (Exception) { Console.Error.WriteLine("Access-IS warmup failed; check SDK/device. The next scan will report the failure."); }
}
await app.RunAsync();

[DllImport("kernel32.dll", SetLastError = true)]
static extern bool SetDefaultDllDirectories(uint flags);
[DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
static extern IntPtr AddDllDirectory(string directory);
