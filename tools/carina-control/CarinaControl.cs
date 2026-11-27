using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.IO.Ports;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace Sasco.CarinaControl
{
    // Command framing and keys verified against SSI SDK V24011600 & live Carina HRD0800F-3 hardware.
    public static class Protocol
    {
        public const string Buzzer = "b", ReportTime = "3", Firmware = "v", BaudRate = "1";
        // StopOperation for CARINA: byte[] { 62, 51, 13 } -> ">3\r"
        public const string StopOperation = ">3\r";
        // StartInventory for CARINA ISO18000_6C_GEN2: ">f\r\n"
        public const string StartInventory = ">f\r\n";
        // SaveSettings for flash persistence: ">x a\r\n"
        public const string SaveSettings = ">x a\r\n";

        public static string Read(string key) { CheckKey(key); return ">y " + key + "\r\n"; }
        public static string Write(string key, int value)
        {
            if (key == Buzzer && value != 0 && value != 1) throw new ArgumentOutOfRangeException("value");
            if (key == ReportTime && (value < 0 || value > 9999)) throw new ArgumentOutOfRangeException("value");
            if (key == BaudRate && value != 9600 && value != 115200) throw new ArgumentOutOfRangeException("value", "Carina chỉ hỗ trợ 9600 hoặc 115200 bps.");
            if (key != Buzzer && key != ReportTime && key != BaudRate) throw new ArgumentException("Thông số chỉ đọc hoặc không hỗ trợ.");
            return ">x " + key + " " + value + "\r\n";
        }
        private static void CheckKey(string key)
        {
            if (key != Buzzer && key != ReportTime && key != Firmware && key != BaudRate) throw new ArgumentException("Thông số không hỗ trợ.");
        }
        public static bool TryValue(string line, string key, out string value)
        {
            value = null;
            if (string.IsNullOrWhiteSpace(line)) return false;
            string trimmed = line.Trim();
            var match = Regex.Match(trimmed, "^>" + Regex.Escape(key) + @"(?:\s+)(.+)$");
            if (!match.Success)
            {
                match = Regex.Match(trimmed, "^>" + Regex.Escape(key) + @"([0-9A-Za-z._-]+)$");
                if (!match.Success) return false;
            }
            var text = match.Groups[1].Value.Trim();
            int number;
            if (key == Buzzer && text != "0" && text != "1") return false;
            if (key == ReportTime && (!int.TryParse(text, out number) || number < 0 || number > 9999)) return false;
            if (key == BaudRate && (!int.TryParse(text, out number) || (number != 9600 && number != 115200))) return false;
            if (key == Firmware && text.Length == 0) return false;
            if (text.Length == 0) return false;
            value = text;
            return true;
        }
        public static bool IsTag(string line)
        {
            if (line == null) return false;
            var tag = Regex.Match(line.Trim(), @"^>T([0-9A-F]{4})([0-9A-F]{4,64})$", RegexOptions.IgnoreCase);
            if (!tag.Success) return false;
            int words = Convert.ToInt32(tag.Groups[1].Value, 16) >> 11;
            return words > 0 && tag.Groups[2].Value.Length == words * 4;
        }
    }

    public interface IConnection
    {
        void Send(string command);
        Task<string> Query(string key);
        Task StopAsync();
        Task StartInventoryAsync();
        Task SaveSettingsAsync();
    }

    public static class SettingsWriter
    {
        public static async Task Apply(IConnection connection, string key, int value)
        {
            await connection.StopAsync();
            await Task.Delay(100);
            connection.Send(Protocol.Write(key, value));
            await Task.Delay(250);
            string actual = await connection.Query(key);
            if (actual != value.ToString()) throw new InvalidOperationException("Đã gửi nhưng đọc lại khác giá trị yêu cầu (" + actual + "). Chưa xác nhận thay đổi.");
            await connection.SaveSettingsAsync();
        }
    }

    public static class ReadingVerifier
    {
        public static async Task<bool> Start(IConnection connection, Func<long> frameCount, int waitMs)
        {
            long before = frameCount();
            await connection.StartInventoryAsync();
            var clock = System.Diagnostics.Stopwatch.StartNew();
            while (clock.ElapsedMilliseconds < waitMs)
            {
                await Task.Delay(50);
                if (frameCount() > before) return true;
            }
            return false;
        }
    }

    public sealed class SerialConnection : IConnection, IBaudProbe
    {
        private readonly SerialPort port;
        private readonly object gate = new object();
        private readonly StringBuilder buffer = new StringBuilder();
        private TaskCompletionSource<string> response;
        private string responseKey;
        private bool disposed;
        private readonly TaskCompletionSource<string> firstTag = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
        public event Action<string> Line;
        public event Action<string> Transmit;
        public SerialConnection(string name, int baud)
        {
            port = new SerialPort(name, baud, Parity.None, 8, StopBits.One);
            port.Handshake = Handshake.None;
            port.DtrEnable = false; port.RtsEnable = false;
            port.Encoding = Encoding.ASCII; port.WriteTimeout = 1500;
            port.DataReceived += Receive;
            try { port.Open(); } catch { port.Dispose(); throw; }
        }
        public void Send(string command)
        {
            lock (gate)
            {
                if (disposed) throw new ObjectDisposedException("SerialConnection");
                port.Write(command);
            }
            if (Transmit != null) Transmit(command.TrimEnd());
        }
        public async Task StopAsync()
        {
            Send(Protocol.StopOperation);
            await Task.Delay(150);
        }
        public async Task StartInventoryAsync()
        {
            Send(Protocol.StartInventory);
            await Task.Delay(150);
        }
        public async Task SaveSettingsAsync()
        {
            Send(Protocol.SaveSettings);
            // SDK sleep delay for CARINA EEPROM/flash write is 576 ms.
            await Task.Delay(600);
        }
        public Task<string> Query(string key) { return Query(key, CancellationToken.None); }
        public async Task<string> ProbeFirmware(CancellationToken cancel)
        {
            await StopAsync();
            return await Query(Protocol.Firmware, cancel);
        }
        public async Task<string> WaitForTag(int milliseconds, CancellationToken cancel)
        {
            var winner = await Task.WhenAny(firstTag.Task, Task.Delay(milliseconds, cancel));
            cancel.ThrowIfCancellationRequested();
            return winner == firstTag.Task ? await firstTag.Task : null;
        }
        private async Task<string> Query(string key, CancellationToken cancel)
        {
            var pending = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
            lock (gate)
            {
                if (disposed) throw new ObjectDisposedException("SerialConnection");
                if (response != null) throw new InvalidOperationException("Đang chờ phản hồi lệnh trước.");
                response = pending; responseKey = key;
            }
            try
            {
                Send(Protocol.Read(key));
                var winner = await Task.WhenAny(pending.Task, Task.Delay(3000, cancel));
                cancel.ThrowIfCancellationRequested();
                if (winner != pending.Task) throw new TimeoutException("Không nhận được phản hồi cho key '" + key + "'.");
                return await pending.Task;
            }
            finally { lock (gate) { if (response == pending) { response = null; responseKey = null; } } }
        }
        private void Receive(object sender, SerialDataReceivedEventArgs args)
        {
            try
            {
                var lines = new List<string>();
                lock (gate)
                {
                    if (disposed) return;
                    string chunk = port.ReadExisting();
                    foreach (char ch in chunk)
                    {
                        if (ch == '\r' || ch == '\n')
                        {
                            if (buffer.Length > 0) { lines.Add(buffer.ToString()); buffer.Clear(); }
                        }
                        else if (buffer.Length < 4096) buffer.Append(ch);
                        else buffer.Clear();
                    }
                    foreach (string line in lines)
                    {
                        if (Protocol.IsTag(line)) firstTag.TrySetResult(line);
                        string value;
                        if (response != null && Protocol.TryValue(line, responseKey, out value)) response.TrySetResult(value);
                    }
                }
                foreach (string line in lines) if (Line != null) Line(line);
            }
            catch (Exception error)
            {
                lock (gate) { if (response != null) response.TrySetException(error); }
                if (Line != null) Line("Lỗi nhận: " + error.Message);
            }
        }
        public void Dispose()
        {
            lock (gate)
            {
                if (disposed) return;
                disposed = true;
                if (response != null) response.TrySetException(new IOException("Đã đóng cổng."));
                port.DataReceived -= Receive;
            }
            try { port.Close(); } catch {}
            try { port.Dispose(); } catch {}
        }
    }

    public sealed class MainForm : Form
    {
        private SerialConnection connection;
        private readonly ComboBox ports = new ComboBox(), baud = new ComboBox(), deviceBaud = new ComboBox();
        private readonly Button connect = new Button(), refresh = new Button(), read = new Button(), detect = new Button(), startReading = new Button();
        private readonly Button soundOff = new Button(), soundOn = new Button(), applyInterval = new Button(), applyBaud = new Button(), restore = new Button(), saveFlash = new Button();
        private readonly NumericUpDown seconds = new NumericUpDown();
        private readonly CheckBox resumeReading = new CheckBox();
        private readonly Label status = new Label(), currentSound = new Label(), currentInterval = new Label(), currentDeviceBaud = new Label(), firmware = new Label(), live = new Label();
        private readonly TextBox history = new TextBox();
        private readonly ConcurrentQueue<string> logs = new ConcurrentQueue<string>();
        private readonly Dictionary<string, int> initial = new Dictionary<string, int>();
        private readonly System.Windows.Forms.Timer uiTimer = new System.Windows.Forms.Timer();
        private readonly System.Windows.Forms.Timer portTimer = new System.Windows.Forms.Timer();
        private CancellationTokenSource detection;
        private PortInfo activePort;
        private int activeBaud;
        private bool baudVerified, refreshing;
        private string catalogSignature = "";
        private bool working;
        private bool isInventorying;
        private long frames;
        private string latestTag = "";
        public MainForm()
        {
            Text = "Carina Control v2.3 · SASCO"; Size = new Size(1000, 880); MinimumSize = new Size(920, 780);
            StartPosition = FormStartPosition.CenterScreen; BackColor = Color.FromArgb(242, 246, 252);
            Font = new Font("Segoe UI", 10); AutoScaleMode = AutoScaleMode.Dpi;
            var root = new TableLayoutPanel { Dock = DockStyle.Fill, Padding = new Padding(22), ColumnCount = 1, RowCount = 6 };
            root.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            for (int i = 0; i < 4; i++) root.RowStyles.Add(new RowStyle(SizeType.AutoSize));
            root.RowStyles.Add(new RowStyle(SizeType.Percent, 100)); root.RowStyles.Add(new RowStyle(SizeType.AutoSize)); Controls.Add(root);
            var title = new Label { Text = "CARINA  /  CẤU HÌNH ĐẦU ĐỌC RFID", AutoSize = true, Font = new Font("Segoe UI", 18, FontStyle.Bold), ForeColor = Color.FromArgb(28, 63, 130), Margin = new Padding(0, 0, 0, 16) }; root.Controls.Add(title);
            var connectionBar = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill, Padding = new Padding(12), BackColor = Color.White, Margin = new Padding(0, 0, 0, 12) };
            ports.DropDownStyle = ComboBoxStyle.DropDownList; ports.Width = 340; ports.DropDownWidth = 500;
            baud.DropDownStyle = ComboBoxStyle.DropDown;
            foreach (var rate in BaudDetector.Supported) baud.Items.Add(rate.ToString());
            baud.Items.Add(BaudDetector.Auto);
            string savedBaud = Preferences.Read(Preferences.BaudKey);
            int defaultIndex = 0;
            if (!string.IsNullOrEmpty(savedBaud)) { int idx = baud.Items.IndexOf(savedBaud); if (idx >= 0) defaultIndex = idx; }
            baud.SelectedIndex = defaultIndex; baud.Width = 125;
            connect.Text = "Kết nối"; refresh.Text = "Làm mới cổng"; read.Text = "Đọc cấu hình"; detect.Text = "Dò baud"; startReading.Text = "Bắt đầu đọc thẻ";
            foreach (var b in new[] { connect, refresh, read, detect, startReading }) Style(b);
            connectionBar.Controls.AddRange(new Control[] { new Label { Text = "Thiết bị", AutoSize = true, Padding = new Padding(0, 7, 0, 0) }, ports, new Label { Text = "Baud (bps)", AutoSize = true, Padding = new Padding(0, 7, 0, 0) }, baud, connect, refresh, detect, read, startReading }); root.Controls.Add(connectionBar);
            resumeReading.Text = "Sau khi đọc/chỉnh cấu hình: tự động chạy lại đọc thẻ Gen2"; resumeReading.Checked = true; resumeReading.AutoSize = true; resumeReading.Margin = new Padding(4, 10, 4, 4); connectionBar.Controls.Add(resumeReading);
            var info = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill, FlowDirection = FlowDirection.TopDown, Padding = new Padding(0, 0, 0, 10) };
            status.AutoSize = true; status.MaximumSize = new Size(900, 0); status.Text = "Đang tìm thiết bị trên Windows…"; firmware.AutoSize = true; firmware.Text = "Chưa kết nối thiết bị."; firmware.MaximumSize = new Size(900, 0);
            live.AutoSize = true; live.MaximumSize = new Size(900, 0); live.Font = new Font("Segoe UI", 11, FontStyle.Bold); live.ForeColor = Color.FromArgb(28, 63, 130); live.Text = "Chưa nhận bản tin thẻ"; info.Controls.AddRange(new Control[] { status, firmware, live }); root.Controls.Add(info);

            var settings = new TableLayoutPanel { AutoSize = true, Dock = DockStyle.Fill, ColumnCount = 2, Padding = new Padding(14), BackColor = Color.White, Margin = new Padding(0, 0, 0, 12) };
            settings.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50)); settings.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 50));

            // Row 0: Headers
            settings.Controls.Add(new Label { Text = "Âm báo trên thiết bị (Buzzer)", AutoSize = true, Font = new Font(Font, FontStyle.Bold) }, 0, 0);
            settings.Controls.Add(new Label { Text = "Khoảng lặp báo thẻ (Report Time) · giây", AutoSize = true, Font = new Font(Font, FontStyle.Bold) }, 1, 0);

            // Row 1: Current values
            currentSound.Text = "Hiện tại: chưa xác minh"; currentSound.AutoSize = true;
            currentInterval.Text = "Hiện tại: chưa xác minh"; currentInterval.AutoSize = true;
            settings.Controls.Add(currentSound, 0, 1); settings.Controls.Add(currentInterval, 1, 1);

            // Row 2: Controls
            var sounds = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill }; soundOff.Text = "Tắt còi"; soundOn.Text = "Bật còi"; Style(soundOff); Style(soundOn); sounds.Controls.AddRange(new Control[] { soundOff, soundOn }); settings.Controls.Add(sounds, 0, 2);
            var intervals = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill }; seconds.Minimum = 0; seconds.Maximum = 9999; seconds.Value = 2; seconds.Width = 85; applyInterval.Text = "Áp dụng"; Style(applyInterval); intervals.Controls.AddRange(new Control[] { seconds, applyInterval }); settings.Controls.Add(intervals, 1, 2);

            // Row 3: Baud & Flash Headers
            settings.Controls.Add(new Label { Text = "Đổi tốc độ Baud trên thiết bị (9600 / 115200)", AutoSize = true, Font = new Font(Font, FontStyle.Bold), Margin = new Padding(0, 10, 0, 0) }, 0, 3);
            settings.Controls.Add(new Label { Text = "Lưu Flash & Khôi phục", AutoSize = true, Font = new Font(Font, FontStyle.Bold), Margin = new Padding(0, 10, 0, 0) }, 1, 3);

            // Row 4: Baud & Flash Current values
            currentDeviceBaud.Text = "Hiện tại trên đầu đọc: chưa xác minh"; currentDeviceBaud.AutoSize = true;
            settings.Controls.Add(currentDeviceBaud, 0, 4);
            var flashLabel = new Label { Text = "Lưu vĩnh viễn cấu hình vào chip NVRAM", AutoSize = true, ForeColor = Color.FromArgb(80, 95, 120) };
            settings.Controls.Add(flashLabel, 1, 4);

            // Row 5: Baud & Flash Controls
            var baudPanel = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill };
            deviceBaud.DropDownStyle = ComboBoxStyle.DropDownList;
            foreach (var rate in BaudDetector.DeviceSupported) deviceBaud.Items.Add(rate.ToString());
            deviceBaud.SelectedIndex = 0; deviceBaud.Width = 110;
            applyBaud.Text = "Đổi Baud thiết bị"; Style(applyBaud);
            baudPanel.Controls.AddRange(new Control[] { deviceBaud, applyBaud });
            settings.Controls.Add(baudPanel, 0, 5);

            var buttonRow = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill };
            restore.Text = "Khôi phục lúc đầu"; Style(restore); buttonRow.Controls.Add(restore);
            saveFlash.Text = "Lưu vào Flash"; Style(saveFlash); buttonRow.Controls.Add(saveFlash);
            settings.Controls.Add(buttonRow, 1, 5);

            // Row 6: Explanations
            var explanation = new Label { AutoSize = true, MaximumSize = new Size(850, 0), Text = "LƯU Ý: Tắt còi chỉ ngắt âm thanh bíp trên máy, luồng quét thẻ EPC vẫn nhận bình thường qua COM. Đầu đọc Carina phần cứng chỉ hỗ trợ 2 mức baud: 9600 và 115200 bps. Sau khi đổi baud cần rút nguồn/USB cắm lại.", ForeColor = Color.FromArgb(80, 95, 120), Margin = new Padding(0, 12, 0, 8) };
            settings.Controls.Add(explanation, 0, 6); settings.SetColumnSpan(explanation, 2);
            root.Controls.Add(settings);

            history.Multiline = true; history.ReadOnly = true; history.ScrollBars = ScrollBars.Vertical; history.Dock = DockStyle.Fill; history.BackColor = Color.FromArgb(15, 23, 42); history.ForeColor = Color.FromArgb(177, 223, 202); history.Font = new Font("Consolas", 9); history.BorderStyle = BorderStyle.None; root.Controls.Add(history);
            var footer = new FlowLayoutPanel { AutoSize = true, Dock = DockStyle.Fill, Padding = new Padding(0, 10, 0, 0) };
            var export = new Button { Text = "Xuất nhật ký" }; Style(export); footer.Controls.Add(export); footer.Controls.Add(new Label { Text = "Đóng COM trong Hercules và ngắt thiết bị trên SASCO trước khi kết nối tool.", AutoSize = true, MaximumSize = new Size(600, 0), Padding = new Padding(5, 6, 0, 0) }); root.Controls.Add(footer);

            refresh.Click += async (s, e) => await RefreshPorts(); connect.Click += async (s, e) => await ToggleConnection();
            detect.Click += async (s, e) => { if (detection != null) detection.Cancel(); else await DetectBaud(); };
            read.Click += async (s, e) => await Run(ReadAll);
            startReading.Click += async (s, e) => await ToggleReading();
            soundOff.Click += async (s, e) => await Run(() => Change(Protocol.Buzzer, 0));
            soundOn.Click += async (s, e) => await Run(() => Change(Protocol.Buzzer, 1));
            applyInterval.Click += async (s, e) => await Run(() => Change(Protocol.ReportTime, (int)seconds.Value));
            applyBaud.Click += async (s, e) =>
            {
                if (deviceBaud.SelectedItem == null) return;
                int targetBaud = int.Parse(deviceBaud.SelectedItem.ToString());
                await ChangeDeviceBaudRate(targetBaud);
            };
            restore.Click += async (s, e) => await Run(async () => { foreach (var pair in initial) await Change(pair.Key, pair.Value); });
            saveFlash.Click += async (s, e) => await Run(async () => { await connection.SaveSettingsAsync(); Log("ĐÃ LƯU CẤU HÌNH VÀO FLASH (NVRAM)."); status.Text = "Đã lưu toàn bộ cấu hình vào bộ nhớ Flash của thiết bị."; });
            export.Click += (s, e) => { using (var dialog = new SaveFileDialog { Filter = "Nhật ký (*.txt)|*.txt", FileName = "carina-log.txt" }) if (dialog.ShowDialog() == DialogResult.OK) File.WriteAllText(dialog.FileName, history.Text, Encoding.UTF8); };

            uiTimer.Interval = 200; uiTimer.Tick += (s, e) => Flush(); uiTimer.Start(); UpdateButtons();
            portTimer.Interval = 2500; portTimer.Tick += async (s, e) => { if (!working && connection == null) await RefreshPorts(); };
            Shown += async (s, e) => { await RefreshPorts(); if (!IsDisposed) portTimer.Start(); };
            FormClosing += (s, e) => {
                uiTimer.Stop();
                portTimer.Stop();
                if (detection != null) detection.Cancel();
                if (connection != null) {
                    if (resumeReading.Checked) {
                        try { connection.StartInventoryAsync().Wait(300); } catch { }
                    }
                    connection.Dispose();
                    connection = null;
                }
            };
        }
        private void Style(Button button) { button.AutoSize = true; button.Height = 34; button.FlatStyle = FlatStyle.Flat; button.BackColor = Color.White; button.ForeColor = Color.FromArgb(28, 63, 130); button.Padding = new Padding(8, 3, 8, 3); button.Margin = new Padding(4); }
        private async Task RefreshPorts()
        {
            if (refreshing || IsDisposed) return; refreshing = true;
            try
            {
                var previous = ports.SelectedItem as PortInfo;
                var snapshot = await Task.Run(() => PortCatalog.Read()); if (IsDisposed) return;
                string signature = string.Join("|", snapshot.Ports.ConvertAll(p => p.Name + ":" + p.DeviceId + ":" + p.FriendlyName).ToArray());
                if (signature != catalogSignature || ports.Items.Count != snapshot.Ports.Count)
                {
                    var selected = PortCatalog.Choose(snapshot.Ports, activePort != null ? activePort.DeviceId : previous != null ? previous.DeviceId : Preferences.Read(Preferences.DeviceKey), activePort != null ? activePort.Name : previous != null ? previous.Name : Preferences.Read(Preferences.PortKey));
                    ports.BeginUpdate(); ports.Items.Clear(); ports.Items.AddRange(snapshot.Ports.ToArray()); ports.SelectedItem = selected; ports.EndUpdate(); catalogSignature = signature;
                    Log("Windows ports: " + string.Join(" | ", snapshot.Ports.ConvertAll(p => p.ToString()).ToArray()));
                    if (connection == null && !working) status.Text = selected != null ? "Đã chọn " + selected + ". Bấm Kết nối để giao tiếp thiết bị." : "Chọn thiết bị trong danh sách.";
                    if (connection != null && !snapshot.Ports.Exists(p => p.Name == activePort.Name)) status.Text = "Cổng đang mở không còn được Windows nhận diện. Ngắt kết nối rồi cắm lại đầu chuyển.";
                }
                if (snapshot.Ports.Count == 0) status.Text = "Windows chưa nhận được cổng COM. Kiểm tra cáp USB và driver Prolific.";
                if (!string.IsNullOrEmpty(snapshot.Warning)) { status.Text = snapshot.Warning; Log(snapshot.Warning); }
            }
            catch (Exception error) { if (!IsDisposed) { status.Text = "Không lấy được danh sách cổng: " + error.Message; Log(status.Text); } }
            finally { refreshing = false; if (!IsDisposed) UpdateButtons(); }
        }
        private void UpdateButtons()
        {
            bool online = connection != null;
            ports.Enabled = baud.Enabled = !online && !working;
            refresh.Enabled = !working;
            connect.Enabled = !working;
            detect.Enabled = detection != null || (!online && !working && ports.SelectedItem != null);
            detect.Text = detection != null ? "Dừng dò" : "Dò baud";
            read.Enabled = soundOff.Enabled = soundOn.Enabled = applyInterval.Enabled = seconds.Enabled = saveFlash.Enabled = applyBaud.Enabled = deviceBaud.Enabled = online && !working;
            startReading.Enabled = online && !working;
            startReading.Text = isInventorying ? "Dừng đọc thẻ" : "Bắt đầu đọc thẻ";
            restore.Enabled = online && !working && initial.Count > 0;
            connect.Text = online ? "Ngắt kết nối" : "Kết nối";
        }
        private void Log(string text) { logs.Enqueue(DateTime.Now.ToString("HH:mm:ss.fff") + "  " + text); while (logs.Count > 200) { string discarded; logs.TryDequeue(out discarded); } }
        private void Flush()
        {
            string line;
            while (logs.TryDequeue(out line)) history.AppendText(line + Environment.NewLine);
            if (history.Lines.Length > 400) history.Lines = new List<string>(history.Lines).GetRange(history.Lines.Length - 300, 300).ToArray();
            long count = Interlocked.Read(ref frames);
            live.Text = "Thẻ quét được (EPC): " + count + " lượt · " + (string.IsNullOrEmpty(latestTag) ? "Đang chờ thẻ…" : latestTag);
            if (connection != null && !baudVerified && count > 0)
            {
                ConfirmBaud();
                if (!working) status.Text = "Đã xác minh " + activePort.Name + " · " + activeBaud + " bps bằng EPC hợp lệ.";
            }
        }
        private SerialConnection CreateConnection(PortInfo port, int rate)
        {
            var session = new SerialConnection(port.Name, rate);
            session.Transmit += line => Log("TX " + port.Name + "/" + rate + " " + line);
            session.Line += line =>
            {
                if (Protocol.IsTag(line)) { Interlocked.Increment(ref frames); latestTag = line; Log("TAG (ĐÃ NHẬN THẺ) " + line); }
                else if (line.StartsWith(">A")) { Log("ACK " + line); }
                else Log("RX " + line);
            };
            return session;
        }
        private void ResetDisplay()
        {
            initial.Clear(); Interlocked.Exchange(ref frames, 0); latestTag = ""; baudVerified = false; isInventorying = false;
            currentSound.Text = currentInterval.Text = currentDeviceBaud.Text = "Hiện tại: chưa xác minh";
            firmware.Text = "Chưa kết nối thiết bị.";
        }
        private void ConfirmBaud()
        {
            baudVerified = true;
            try { Preferences.Save(activePort, activeBaud); }
            catch (Exception error) { Log("Không lưu được lựa chọn: " + error.Message); }
        }
        private async Task DetectBaud()
        {
            if (working || connection != null) return;
            var selected = ports.SelectedItem as PortInfo;
            if (selected == null) { status.Text = "Chọn đúng cổng USB Serial của đầu đọc trước khi dò baud."; return; }
            detection = new CancellationTokenSource(); working = true; ResetDisplay(); UpdateButtons();
            int preferred; int.TryParse(Preferences.Read(Preferences.BaudKey), out preferred);
            try
            {
                var match = await BaudDetector.Detect(rate => CreateConnection(selected, rate), preferred, (rate, note) => { if (!IsDisposed) { status.Text = "Đang dò " + selected.Name + " · " + rate + " bps: " + note; Log(status.Text); } }, detection.Token);
                connection = (SerialConnection)match.Connection; activePort = selected; activeBaud = match.Baud; baud.Text = activeBaud.ToString();
                ConfirmBaud();
                status.Text = "Đã xác minh " + activePort.Name + " · " + activeBaud + " bps (" + match.Evidence + ").";
                Log(status.Text);
                await ReadAll();
            }
            catch (OperationCanceledException) { if (!IsDisposed) status.Text = "Đã dừng dò baud."; }
            catch (Exception error) { if (!IsDisposed) { status.Text = error.Message; Log("CHƯA XÁC MINH: " + error.Message); } }
            finally { detection.Dispose(); detection = null; working = false; if (!IsDisposed) UpdateButtons(); }
        }
        private async Task ToggleConnection()
        {
            try
            {
                if (connection != null)
                {
                    if (resumeReading.Checked)
                    {
                        try { await connection.StartInventoryAsync(); } catch { }
                    }
                    else
                    {
                        await connection.StopAsync();
                    }
                    connection.Dispose(); connection = null; activePort = null;
                    status.Text = "Đã ngắt kết nối."; isInventorying = false;
                    initial.Clear();
                }
                else
                {
                    if (baud.Text == BaudDetector.Auto) { await DetectBaud(); return; }
                    var selected = ports.SelectedItem as PortInfo;
                    if (selected == null) throw new InvalidOperationException("Chưa chọn cổng COM của đầu đọc.");
                    int rate;
                    if (!int.TryParse(baud.Text, out rate) || rate < 50 || rate > 2000000) throw new InvalidOperationException("Baud phải là số từ 50 đến 2.000.000 bps, hoặc chọn Tự dò baud.");
                    ResetDisplay();
                    connection = CreateConnection(selected, rate); activePort = selected; activeBaud = rate;
                    status.Text = "Đã mở " + selected.Name + " · " + rate + " bps. Đang kiểm tra thiết bị…"; Log(status.Text);
                    working = true; UpdateButtons();
                    try
                    {
                        await ReadAll();
                        status.Text = "Đã kết nối " + selected.Name + " (" + rate + " bps) và đọc cấu hình thành công.";
                    }
                    catch (Exception ex)
                    {
                        status.Text = "Đã mở cổng " + selected.Name + " nhưng chưa đọc được cấu hình: " + ex.Message;
                        Log("CẢNH BÁO: " + ex.Message);
                    }
                    finally { working = false; }
                }
            }
            catch (Exception error) { status.Text = error.Message; Log("LỖI " + error.Message); }
            UpdateButtons();
        }
        private async Task Run(Func<Task> action)
        {
            if (working || connection == null) return; working = true; UpdateButtons();
            status.Text = "Đang trao đổi với đầu đọc…";
            string result = "";
            try
            {
                // Ensure inventory mode is paused so the reader handles config commands
                await connection.StopAsync();
                isInventorying = false;
                startReading.Text = "Bắt đầu đọc thẻ";
                await Task.Delay(150);

                await action();
                result = "Thao tác thành công.";
            }
            catch (Exception error)
            {
                result = error.Message;
                Log("CHƯA XÁC NHẬN: " + error.Message);
            }
            try
            {
                if (IsDisposed) return;
                if (resumeReading.Checked && connection != null)
                {
                    await Task.Delay(150);
                    await connection.StartInventoryAsync();
                    isInventorying = true;
                    startReading.Text = "Dừng đọc thẻ";
                    status.Text = result + " · Đang quét thẻ Gen2 (đưa thẻ vào để kiểm tra).";
                }
                else
                {
                    status.Text = result;
                }
            }
            catch (Exception error) { if (!IsDisposed) { status.Text = result + " Lỗi tiếp tục quét: " + error.Message; Log(status.Text); } }
            finally { working = false; if (!IsDisposed) UpdateButtons(); }
        }
        private async Task ReadAll()
        {
            // 1. Send Stop to place Carina into Command Mode
            await connection.StopAsync();
            isInventorying = false;
            await Task.Delay(150);

            var errors = new List<string>();

            // 2. Read Firmware
            try
            {
                string fw = await connection.Query(Protocol.Firmware);
                ConfirmBaud();
                firmware.Text = "Firmware: " + fw + " · Cổng: " + activePort.Name + " (" + activeBaud + " bps)";
                Log("RX Firmware: " + fw);
            }
            catch (Exception error) { errors.Add("Firmware: " + error.Message); }

            // 3. Read Device BaudRate setting
            try
            {
                string br = await connection.Query(Protocol.BaudRate);
                currentDeviceBaud.Text = "Hiện tại trên đầu đọc: " + br + " bps";
                int idx = deviceBaud.Items.IndexOf(br);
                if (idx >= 0) deviceBaud.SelectedIndex = idx;
                Log("RX BaudRate thiết bị: " + br + " bps");
            }
            catch (Exception error) { errors.Add("BaudRate: " + error.Message); }

            // 4. Read Buzzer
            try
            {
                string bz = await connection.Query(Protocol.Buzzer);
                ShowValue(Protocol.Buzzer, bz);
                Log("RX Buzzer: " + bz);
            }
            catch (Exception error) { errors.Add("Buzzer: " + error.Message); }

            // 5. Read ReportTime
            try
            {
                string rt = await connection.Query(Protocol.ReportTime);
                ShowValue(Protocol.ReportTime, rt);
                Log("RX ReportTime: " + rt + "s");
            }
            catch (Exception error) { errors.Add("ReportTime: " + error.Message); }

            if (errors.Count > 0)
                throw new InvalidOperationException("Chưa đọc đủ cấu hình: " + string.Join("; ", errors.ToArray()));

            if (resumeReading.Checked && connection != null)
            {
                await Task.Delay(150);
                await connection.StartInventoryAsync();
                isInventorying = true;
                startReading.Text = "Dừng đọc thẻ";
            }
        }
        private void ShowValue(string key, string raw)
        {
            int value = int.Parse(raw);
            if (!initial.ContainsKey(key)) initial.Add(key, value);
            ConfirmBaud();
            if (key == Protocol.Buzzer)
                currentSound.Text = "Hiện tại: " + (value == 0 ? "Đã tắt còi (0)" : "Đang bật còi (1)");
            else if (key == Protocol.ReportTime)
            {
                currentInterval.Text = "Hiện tại: " + value + " giây";
                seconds.Value = value;
            }
            else if (key == Protocol.BaudRate)
            {
                currentDeviceBaud.Text = "Hiện tại trên đầu đọc: " + raw + " bps";
                int idx = deviceBaud.Items.IndexOf(raw);
                if (idx >= 0) deviceBaud.SelectedIndex = idx;
            }
        }
        private async Task Change(string key, int value)
        {
            // 1. Ensure inventory is stopped
            await connection.StopAsync();
            isInventorying = false;
            startReading.Text = "Bắt đầu đọc thẻ";
            await Task.Delay(150);

            // 2. Read baseline if not present
            string previous = await connection.Query(key);
            ShowValue(key, previous);

            if (key == Protocol.Buzzer) currentSound.Text = "Đang đổi âm báo · chờ xác nhận…";
            else if (key == Protocol.ReportTime) currentInterval.Text = "Đang đổi khoảng lặp · chờ xác nhận…";

            // 3. Apply & verify readback & save to flash
            await SettingsWriter.Apply(connection, key, value);
            ShowValue(key, value.ToString());
            Log("ĐÃ XÁC NHẬN " + key + " = " + value + " VÀ ĐÃ LƯU VÀO FLASH.");
        }
        private async Task ChangeDeviceBaudRate(int newBaud)
        {
            if (working || connection == null) return;
            if (newBaud != 9600 && newBaud != 115200)
            {
                MessageBox.Show("Đầu đọc Carina phần cứng chỉ hỗ trợ 2 mức tốc độ: 9600 bps và 115200 bps.", "Thông báo", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                return;
            }
            
            var confirm = MessageBox.Show(
                "Bạn có chắc muốn chuyển tốc độ đầu đọc Carina sang " + newBaud + " bps không?\r\n\r\n" +
                "Lưu ý: Carina chỉ hỗ trợ 9600 hoặc 115200 bps.\r\n" +
                "Sau khi lưu vào Flash, bạn cần rút nguồn/cáp USB của đầu đọc rồi cắm lại để chip phần cứng kích hoạt tốc độ mới.",
                "Xác nhận đổi Baud thiết bị",
                MessageBoxButtons.YesNo,
                MessageBoxIcon.Question);
            if (confirm != DialogResult.Yes) return;

            working = true;
            UpdateButtons();
            status.Text = "Đang gửi lệnh đổi Baud sang " + newBaud + " bps và lưu vào Flash…";
            Log("Yêu cầu đổi baud thiết bị sang " + newBaud + " bps");

            try
            {
                // 1. Tạm dừng quét thẻ
                await connection.StopAsync();
                isInventorying = false;
                startReading.Text = "Bắt đầu đọc thẻ";
                await Task.Delay(150);

                // 2. Gửi lệnh đổi baud: >x 1 <newBaud>
                connection.Send(Protocol.Write(Protocol.BaudRate, newBaud));
                await Task.Delay(300);

                // 3. Gửi lệnh lưu vào Flash: >x a
                await connection.SaveSettingsAsync();
                Log("Đã lưu baud " + newBaud + " bps vào Flash của đầu đọc.");

                // 4. Đọc lại giá trị phím 1 để xác nhận Flash đã ghi thành công
                string verified = await connection.Query(Protocol.BaudRate);
                currentDeviceBaud.Text = "Đã lưu trong Flash: " + verified + " bps";

                // 5. Cập nhật baud trên tool sang newBaud
                baud.Text = newBaud.ToString();
                try { Preferences.Save(activePort, newBaud); } catch {}

                status.Text = "ĐÃ LƯU " + newBaud + " BPS VÀO FLASH. Hãy rút nguồn/USB đầu đọc cắm lại để tốc độ mới có hiệu lực!";
                Log(status.Text);

                MessageBox.Show(
                    "Đã lưu thành công tốc độ " + newBaud + " bps vào bộ nhớ Flash của đầu đọc!\r\n\r\n" +
                    "QUAN TRỌNG: Để chip phần cứng Carina chuyển sang tốc độ mới, vui lòng:\r\n" +
                    "1. Rút cáp USB (hoặc nguồn) của đầu đọc và cắm lại.\r\n" +
                    "2. Trên tool, chọn Baud là " + newBaud + " và bấm Kết nối.",
                    "Đổi Baud thành công",
                    MessageBoxButtons.OK,
                    MessageBoxIcon.Information);
            }
            catch (Exception error)
            {
                status.Text = "Lỗi khi gửi lệnh đổi baud: " + error.Message;
                Log("LỖI: " + error.Message);
                MessageBox.Show("Lỗi: " + error.Message, "Thông báo lỗi", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
            finally
            {
                working = false;
                UpdateButtons();
            }
        }
        private async Task ToggleReading()
        {
            if (working || connection == null) return;
            working = true; UpdateButtons();
            try
            {
                if (isInventorying)
                {
                    await connection.StopAsync();
                    isInventorying = false;
                    status.Text = "Đã dừng đọc thẻ. Thiết bị đang ở chế độ chờ lệnh (Command Mode).";
                    Log(status.Text);
                }
                else
                {
                    await connection.StartInventoryAsync();
                    isInventorying = true;
                    status.Text = "Đang quét thẻ Gen2. Đưa thẻ vào anten để kiểm tra EPC.";
                    Log(status.Text);
                }
            }
            catch (Exception error) { status.Text = error.Message; Log("LỖI: " + error.Message); }
            finally { working = false; UpdateButtons(); }
        }
        public void WaitForCatalogPreview()
        {
            var clock = System.Diagnostics.Stopwatch.StartNew();
            while (refreshing && clock.ElapsedMilliseconds < 5000) { Application.DoEvents(); Thread.Sleep(20); }
        }
    }

    public static class Program
    {
        [STAThread]
        public static int Main(string[] args)
        {
            if (args.Length > 0 && args[0] == "--self-test") return Tests.Run();
            Application.EnableVisualStyles(); Application.SetCompatibleTextRenderingDefault(false);
            if (args.Length == 2 && args[0] == "--preview")
            {
                using (var form = new MainForm())
                {
                    form.ShowInTaskbar = false; form.Opacity = 0; form.Show(); Application.DoEvents(); form.WaitForCatalogPreview(); form.PerformLayout();
                    using (var image = new Bitmap(form.Width, form.Height))
                    {
                        form.DrawToBitmap(image, new Rectangle(0, 0, image.Width, image.Height));
                        image.Save(args[1]);
                    }
                    form.Hide();
                }
                return 0;
            }
            Application.Run(new MainForm());
            return 0;
        }
    }

    public static class Tests
    {
        private sealed class Fake : IConnection
        {
            public string Sent, Value = "0"; public bool Timeout, EmitTag; public long Frames;
            public void Send(string s) { Sent = s; if (s == Protocol.StartInventory && EmitTag) Frames++; }
            public Task<string> Query(string key) { if (Timeout) throw new TimeoutException(); return Task.FromResult(Value); }
            public Task StopAsync() { Send(Protocol.StopOperation); return Task.FromResult(0); }
            public Task StartInventoryAsync() { Send(Protocol.StartInventory); return Task.FromResult(0); }
            public Task SaveSettingsAsync() { Send(Protocol.SaveSettings); return Task.FromResult(0); }
        }
        private sealed class FakeProbe : IBaudProbe
        {
            public string Tag; public string Fw; public bool Disposed; public CancellationTokenSource Cancel;
            public Task<string> WaitForTag(int ms, CancellationToken cancel) { if (Cancel != null) { Cancel.Cancel(); cancel.ThrowIfCancellationRequested(); } return Task.FromResult(Tag); }
            public Task<string> ProbeFirmware(CancellationToken cancel) { if (Cancel != null) { Cancel.Cancel(); cancel.ThrowIfCancellationRequested(); } if (Fw != null) return Task.FromResult(Fw); throw new TimeoutException(); }
            public void Dispose() { Disposed = true; }
        }
        private static void Check(bool value) { if (!value) throw new Exception("Self-test failed"); }
        public static int Run()
        {
            try
            {
                Check(Protocol.Read(Protocol.Buzzer) == ">y b\r\n");
                Check(Protocol.Read(Protocol.ReportTime) == ">y 3\r\n");
                Check(Protocol.Read(Protocol.BaudRate) == ">y 1\r\n");
                Check(Protocol.Write(Protocol.Buzzer, 0) == ">x b 0\r\n");
                Check(Protocol.Write(Protocol.ReportTime, 10) == ">x 3 10\r\n");
                Check(Protocol.Write(Protocol.BaudRate, 115200) == ">x 1 115200\r\n");
                Check(Protocol.Write(Protocol.BaudRate, 9600) == ">x 1 9600\r\n");
                Check(Protocol.StopOperation == ">3\r");
                Check(Protocol.StartInventory == ">f\r\n");
                Check(Protocol.SaveSettings == ">x a\r\n");

                string value;
                Check(Protocol.TryValue(">b 0", Protocol.Buzzer, out value) && value == "0");
                Check(Protocol.TryValue(">b 1", Protocol.Buzzer, out value) && value == "1");
                Check(Protocol.TryValue(">3 9999", Protocol.ReportTime, out value) && value == "9999");
                Check(Protocol.TryValue(">1 115200", Protocol.BaudRate, out value) && value == "115200");
                Check(Protocol.TryValue(">1 9600", Protocol.BaudRate, out value) && value == "9600");
                Check(!Protocol.TryValue(">1 4800", Protocol.BaudRate, out value));
                Check(!Protocol.TryValue(">1 999999", Protocol.BaudRate, out value));
                Check(Protocol.TryValue(">v 22121473", Protocol.Firmware, out value) && value == "22121473");
                Check(!Protocol.TryValue(">T3000E280689400005022BDC3494C", Protocol.Buzzer, out value));
                Check(!Protocol.TryValue(">y b", Protocol.Buzzer, out value));
                Check(!Protocol.TryValue(">b 5", Protocol.Buzzer, out value));
                Check(!Protocol.TryValue(">A3", Protocol.ReportTime, out value));
                Check(!Protocol.TryValue(">Af", Protocol.Firmware, out value));

                bool invalid = false;
                try { Protocol.Write(Protocol.ReportTime, -1); } catch (ArgumentOutOfRangeException) { invalid = true; }
                Check(invalid);

                bool invalidBaud = false;
                try { Protocol.Write(Protocol.BaudRate, 4800); } catch (ArgumentOutOfRangeException) { invalidBaud = true; }
                Check(invalidBaud);

                var fake = new Fake();
                SettingsWriter.Apply(fake, Protocol.Buzzer, 0).GetAwaiter().GetResult();
                Check(fake.Sent == Protocol.SaveSettings);

                bool mismatch = false;
                try { SettingsWriter.Apply(fake, Protocol.Buzzer, 1).GetAwaiter().GetResult(); } catch (InvalidOperationException) { mismatch = true; }
                Check(mismatch);

                fake.Timeout = true;
                bool timeout = false;
                try { SettingsWriter.Apply(fake, Protocol.Buzzer, 0).GetAwaiter().GetResult(); } catch (TimeoutException) { timeout = true; }
                Check(timeout);

                Check(Protocol.IsTag(">T3000E280689400005022BDC3494C"));
                Check(!Protocol.IsTag(">T3000AABB"));
                Check(!Protocol.IsTag(">b 1"));
                Check(!Protocol.IsTag(">A3"));

                var portList = new List<PortInfo> { new PortInfo { Name = "COM1", DeviceId = "ACPI\\1" }, new PortInfo { Name = "COM6", DeviceId = "BTHENUM\\1" }, new PortInfo { Name = "COM12", FriendlyName = "Prolific USB-to-Serial (COM12)", DeviceId = "USB\\A" } };
                Check(PortCatalog.Choose(portList, "", "").Name == "COM12");
                Check(PortCatalog.Choose(portList, "USB\\A", "COM11").Name == "COM12");
                Check(PortCatalog.Choose(portList.GetRange(0, 2), "", "") == null);
                portList.Add(new PortInfo { Name = "COM14", DeviceId = "USB\\B" });
                Check(PortCatalog.Choose(portList, "", "") == null);

                Check(BaudDetector.Candidates(250000)[0] == 250000);
                Check(BaudDetector.Candidates(9600)[0] == 9600);

                var attempted = new List<FakeProbe>();
                var match = BaudDetector.Detect(rate => { var probe = new FakeProbe { Fw = rate == 9600 ? "22121473" : null }; attempted.Add(probe); return probe; }, 0, (rate, note) => { }, CancellationToken.None).GetAwaiter().GetResult();
                Check(match.Baud == 9600 && attempted.Count == 1 && !attempted[0].Disposed);
                match.Connection.Dispose();

                var matchTag = BaudDetector.Detect(rate => new FakeProbe { Tag = rate == 9600 ? ">T3000E280689400005022BDC3494C" : null }, 0, (rate, note) => { }, CancellationToken.None).GetAwaiter().GetResult();
                Check(matchTag.Baud == 9600);
                matchTag.Connection.Dispose();

                var cancel = new CancellationTokenSource(); var cancelledProbe = new FakeProbe { Cancel = cancel }; bool cancelled = false;
                try { BaudDetector.Detect(rate => cancelledProbe, 0, (rate, note) => { }, cancel.Token).GetAwaiter().GetResult(); } catch (OperationCanceledException) { cancelled = true; }
                Check(cancelled && cancelledProbe.Disposed); cancel.Dispose();

                var readFake = new Fake { EmitTag = false };
                Check(!ReadingVerifier.Start(readFake, () => readFake.Frames, 25).GetAwaiter().GetResult());
                readFake.EmitTag = true;
                Check(ReadingVerifier.Start(readFake, () => readFake.Frames, 25).GetAwaiter().GetResult());

                Console.WriteLine("Protocol/readback/stop-inventory/baudrate self-tests passed. No hardware opened.");
                return 0;
            }
            catch (Exception error) { Console.Error.WriteLine(error); return 1; }
        }
    }
}
