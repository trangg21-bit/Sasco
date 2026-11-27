using System;
using System.Collections.Generic;
using System.IO.Ports;
using System.Linq;
using System.Management;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace Sasco.CarinaControl
{
    public sealed class PortInfo
    {
        public string Name, FriendlyName, DeviceId;
        public bool IsUsb { get { return !string.IsNullOrEmpty(DeviceId) && DeviceId.StartsWith("USB\\", StringComparison.OrdinalIgnoreCase); } }
        public override string ToString() { return string.IsNullOrEmpty(FriendlyName) ? Name : FriendlyName; }
    }
    public sealed class PortSnapshot
    {
        public List<PortInfo> Ports = new List<PortInfo>();
        public string Warning;
    }
    public static class PortCatalog
    {
        public static PortSnapshot Read()
        {
            var snapshot = new PortSnapshot();
            var names = new HashSet<string>(SerialPort.GetPortNames(), StringComparer.OrdinalIgnoreCase);
            using (var map = Registry.LocalMachine.OpenSubKey(@"HARDWARE\DEVICEMAP\SERIALCOMM"))
                if (map != null) foreach (var key in map.GetValueNames())
                {
                    var value = map.GetValue(key) as string;
                    if (value != null && Regex.IsMatch(value, @"^COM\d+$", RegexOptions.IgnoreCase)) names.Add(value.ToUpperInvariant());
                }
            foreach (var name in names) snapshot.Ports.Add(new PortInfo { Name = name, DeviceId = "", FriendlyName = "" });
            try
            {
                using (var search = new ManagementObjectSearcher("SELECT Name, PNPDeviceID FROM Win32_PnPEntity WHERE PNPClass='Ports'"))
                using (var results = search.Get())
                    foreach (ManagementObject item in results)
                    {
                        using (item)
                        {
                            var label = Convert.ToString(item["Name"]);
                            var match = Regex.Match(label, @"\((COM\d+)\)", RegexOptions.IgnoreCase);
                            if (!match.Success) continue;
                            var found = snapshot.Ports.Find(p => p.Name.Equals(match.Groups[1].Value, StringComparison.OrdinalIgnoreCase));
                            if (found == null) continue; // Ignore stale/not-present Device Manager records.
                            found.FriendlyName = label; found.DeviceId = Convert.ToString(item["PNPDeviceID"]);
                        }
                    }
            }
            catch (Exception error) { snapshot.Warning = "Không truy vấn được tên thiết bị: " + error.Message + ". Danh sách COM vẫn lấy từ Windows."; }
            snapshot.Ports = snapshot.Ports.OrderByDescending(p => p.IsUsb).ThenBy(p => int.Parse(p.Name.Substring(3))).ToList();
            return snapshot;
        }
        public static PortInfo Choose(List<PortInfo> ports, string previousDeviceId, string previousPort)
        {
            if (!string.IsNullOrEmpty(previousDeviceId))
            {
                var device = ports.Find(p => p.DeviceId == previousDeviceId);
                if (device != null) return device;
            }
            if (!string.IsNullOrEmpty(previousPort))
            {
                var port = ports.Find(p => p.Name == previousPort);
                if (port != null) return port;
            }
            var usb = ports.Where(p => p.IsUsb).ToList();
            return usb.Count == 1 ? usb[0] : null; // Never silently fall back to COM1/Bluetooth.
        }
    }
    public static class Preferences
    {
        public const string Path = @"Software\SASCO\CarinaControl";
        public const string DeviceKey = "VerifiedDeviceId", PortKey = "VerifiedPort", BaudKey = "VerifiedBaud";
        public static string Read(string key) { using (var store = Registry.CurrentUser.OpenSubKey(Path)) return store == null ? "" : Convert.ToString(store.GetValue(key)); }
        public static void Save(PortInfo port, int baud)
        {
            using (var store = Registry.CurrentUser.CreateSubKey(Path))
            { store.SetValue(DeviceKey, port.DeviceId ?? ""); store.SetValue(PortKey, port.Name); store.SetValue(BaudKey, baud.ToString()); }
        }
    }
    public interface IBaudProbe : IDisposable
    {
        Task<string> WaitForTag(int milliseconds, CancellationToken cancel);
        Task<string> ProbeFirmware(CancellationToken cancel);
    }
    public sealed class BaudMatch
    {
        public int Baud;
        public string Evidence;
        public IBaudProbe Connection;
    }
    public static class BaudDetector
    {
        public const string Auto = "Tự dò baud";
        // Carina HRD0800F-3 supports 9600 and 115200.
        public static readonly int[] Supported = { 9600, 115200, 57600, 38400, 19200 };
        public static readonly int[] DeviceSupported = { 9600, 115200 };
        public static int[] Candidates(int preferred) { return preferred >= 50 && preferred <= 2000000 ? new[] { preferred }.Concat(Supported.Where(n => n != preferred)).ToArray() : Supported.ToArray(); }
        public static bool IsFirmware(string value) { return value != null && Regex.IsMatch(value, @"^[A-Za-z0-9._-]{3,80}$") && Regex.IsMatch(value, @"\d"); }
        public static async Task<BaudMatch> Detect(Func<int, IBaudProbe> factory, int preferred, Action<int,string> progress, CancellationToken cancel)
        {
            var failures = new List<string>();
            foreach (var rate in Candidates(preferred))
            {
                cancel.ThrowIfCancellationRequested(); progress(rate, "Đang kiểm tra kết nối (" + rate + " bps)…");
                IBaudProbe probe = null;
                try
                {
                    probe = factory(rate);
                    
                    // 1. Kiểm tra xem luồng thẻ EPC có đang phát không (250ms)
                    var tag = await probe.WaitForTag(250, cancel);
                    if (Protocol.IsTag(tag))
                    {
                        cancel.ThrowIfCancellationRequested();
                        var result = new BaudMatch { Baud = rate, Evidence = "Nhận được bản tin EPC hợp lệ (" + tag + ")", Connection = probe };
                        probe = null;
                        return result;
                    }

                    // 2. Dừng quét và truy vấn Firmware Carina
                    progress(rate, "Đang truy vấn Firmware (" + rate + " bps)…");
                    var fwTask = probe.ProbeFirmware(cancel);
                    var winner = await Task.WhenAny(fwTask, Task.Delay(1200, cancel));
                    cancel.ThrowIfCancellationRequested();
                    if (winner == fwTask)
                    {
                        string fw = await fwTask;
                        if (IsFirmware(fw))
                        {
                            var result = new BaudMatch { Baud = rate, Evidence = "Đầu đọc phản hồi Firmware: " + fw, Connection = probe };
                            probe = null;
                            return result;
                        }
                    }

                    throw new TimeoutException("Không có phản hồi ở " + rate + " bps.");
                }
                catch (UnauthorizedAccessException) { throw new InvalidOperationException("Không mở được cổng: có thể bị ứng dụng/tab khác giữ hoặc Windows từ chối truy cập. Hãy ngắt kết nối ở nơi khác trước."); }
                catch (OperationCanceledException) { throw; }
                catch (Exception error) { failures.Add(rate + ": " + error.Message); progress(rate, error.Message); }
                finally { if (probe != null) probe.Dispose(); }
            }
            throw new InvalidOperationException("Chưa xác minh được baud. Mở được COM không đồng nghĩa đã kết nối đúng đầu đọc. " + string.Join(" | ", failures.ToArray()));
        }
    }
}
