# Carina Control (Windows) · v2.1

Tool độc lập cho đầu đọc RFID Carina HRD0800F-3 (SSI), giao tiếp USB–RS232 (Prolific USB-to-Serial). Không cần web, HTTPS hay chạy backend/frontend.

## Hướng dẫn sử dụng

1. **Ngắt kết nối các app khác**: Đóng cổng COM trong Hercules/Reader@Express và ngắt kết nối thiết bị trên giao diện web SASCO trước khi mở tool (Windows chỉ cho phép 1 tiến trình mở COM tại một thời điểm).
2. **Khởi chạy**: Chạy `CarinaControl.exe` tại `C:\Users\huyna\Downloads\Carina-Control\CarinaControl.exe`.
3. **Kết nối**:
   - Chọn đúng cổng COM của đầu chuyển (ví dụ `COM12` - Prolific USB-to-Serial).
   - Chọn Baud: mặc định `9600` (hoặc `Tự dò baud`).
   - Bấm **Kết nối**: Tool tự động tạm dừng luồng quét, đọc Firmware (`>v`), trạng thái Còi (`>b`) và Khoảng lặp báo thẻ (`>3`).
4. **Cấu hình**:
   - **Tắt còi / Bật còi**: Đổi trạng thái buzzer thiết bị, xác nhận đọc lại và tự động lưu vào Flash.
   - **Khoảng lặp báo thẻ (Report Time)**: Từ 0–9999 giây. Đổi khoảng lặp báo lại của cùng một thẻ EPC, xác nhận đọc lại và lưu vào Flash.
   - **Lưu cấu hình vào Flash (NVRAM)**: Gửi lệnh `>x a` để lưu thông số vĩnh viễn vào bộ nhớ không bay hơi của máy (không mất sau khi rút nguồn).
   - **Bắt đầu đọc thẻ / Dừng đọc thẻ**: Bật/tắt chế độ quét thẻ Gen2 (`>f` / `>3`).
   - **Đọc cấu hình**: Đọc lại toàn bộ tham số hiện tại từ đầu đọc bất kỳ lúc nào.

## Căn cứ giao thức đã kiểm chứng thực tế trên thiết bị

Đối chiếu từ SDK SSI `Reader@Express_ssi_240412` (`V24011600`) và kiểm chứng trực tiếp trên đầu đọc Carina HRD0800F-3 (Firmware `22121473`):

- **Dừng quét (Stop Operation)**: Lệnh `>3\r` (3 byte `[0x3E, 0x33, 0x0D]`). Thiết bị phản hồi ACK: `>A3\r\n`.
  - *Nguyên nhân gây lỗi "Đọc cấu hình" trước đây*: Khi đầu đọc đang ở chế độ quét thẻ liên tục (Inventory), chip MCU bận phát sóng và xuất luồng `>T...`, bỏ qua toàn bộ lệnh đọc `>y`. Cần gửi `>3\r` để chuyển đầu đọc về chế độ chờ lệnh (Command Mode) trước khi gửi lệnh đọc/ghi cấu hình.
- **Bắt đầu quét thẻ (Start Inventory)**: Lệnh `>f\r\n`. Thiết bị phản hồi ACK `>Af\r\n` và bắt đầu phát luồng thẻ `>T<PC><EPC>\r\n`.
- **Đọc cấu hình (GetSetting)**: `>y <key>\r\n`.
  - `>y v\r\n` -> Phản hồi: `>v 22121473\r\n` (Firmware version).
  - `>y b\r\n` -> Phản hồi: `>b 0\r\n` (Tắt còi) hoặc `>b 1\r\n` (Bật còi).
  - `>y 3\r\n` -> Phản hồi: `>3 <số_giây>\r\n` (Report Time).
- **Ghi cấu hình (SetSetting)**: `>x <key> <value>\r\n`.
  - `>x b 0\r\n` -> Phản hồi: `>b 0\r\n`.
  - `>x 3 <giây>\r\n` -> Phản hồi: `>3 <giây>\r\n`.
- **Lưu vào Flash (SaveSettings)**: `>x a\r\n` -> Ghi giá trị vào NVRAM của đầu đọc để giữ nguyên khi tắt nguồn.

## Build và Self-test

Chạy `build.ps1` trên PowerShell Windows:
- Biên dịch bằng `csc.exe` (.NET Framework 4.6+).
- Tự động chạy `--self-test` (kiểm tra framing, stop operation, parsing, baud detection).
- Tự động copy file thực thi ra `C:\Users\huyna\Downloads\Carina-Control\CarinaControl.exe`.
