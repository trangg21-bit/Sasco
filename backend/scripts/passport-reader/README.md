# Máy đọc hộ chiếu SASCO

Mã đọc MRZ quang học nằm trong backend SASCO. Bộ cài Windows x64 chạy Node.js trên máy thu ngân để truy cập thiết bị USB Access-IS. Backend triển khai trên máy chủ vẫn dùng API và cổng hiện có. Bộ đọc dùng lại cổng loopback 18765 của bản cũ. Máy đọc chip không thuộc luồng này.

## Đóng gói

Dùng Node.js Windows x64, trình biên dịch [Zig](https://ziglang.org/download/), Node headers cùng bản Node đang dùng (gồm `include/node/node_api.h` và `x64/node.lib`), và bộ SDK Access-IS x64 5.5.0.1 đã giải nén. `SdkRoot` trỏ tới thư mục chứa `Bin`, `Includes` và `License`, cùng cấp với thư mục `Access-IS/DocumentReader` trong bản giải nén.

```powershell
npm run build:passport-reader -- -SdkRoot '<thư mục SDK>' -NodeHeaders '<thư mục Node headers>'
& .\backend\scripts\passport-reader\dist\node.exe .\backend\scripts\passport-reader\dist\index.cjs --probe
```

Tham số `-Zig` chọn executable khác và `-OutputDirectory` chọn thư mục đầu ra. Nếu bản Node đã cài thiếu tệp `LICENSE` cạnh `node.exe`, truyền `-NodeLicense` từ bản phát hành Node tương ứng. Khi phân phối, giữ toàn bộ thư mục đầu ra cùng giấy phép của Node và thư viện Access-IS. SDK có thể cần Visual C++ Redistributable. Lệnh `--probe` chỉ nạp DLL và kiểm tra các hàm SDK.

## Backend chạy trên cùng máy Windows x64 với đầu đọc

Chạy lệnh đóng gói ở trên, giữ gói tại thư mục `backend/scripts/passport-reader/dist`, rồi khởi động backend SASCO. Backend tự chạy đầu đọc, thử lại mỗi 5 giây nếu tiến trình thoát và dừng đầu đọc khi backend tắt. Dịch vụ tiếp tục dò USB kể cả lúc chưa cắm đầu đọc. Gói tại đường dẫn khác có thể cấu hình bằng `SASCO_PASSPORT_READER_DIR`.

Origin lấy từ `APP_ORIGINS` của backend. Nếu đổi cổng bằng `SASCO_PASSPORT_PORT`, đặt `VITE_PASSPORT_READER_URL` của frontend cho khớp. Có thể cung cấp tệp cấu hình riêng bằng `SASCO_PASSPORT_SETTINGS` hoặc tắt tự chạy bằng `SASCO_PASSPORT_AUTOSTART=false`. Chọn một cách khởi động trên mỗi máy để tránh trùng cổng, đóng bản đang chạy và tắt mục Startup cũ nếu chuyển sang backend quản lý.

## Backend chạy trên máy chủ khác hoặc trong Docker

Triển khai frontend và backend như bình thường. Với website dùng domain, dùng HTTPS và cấu hình đúng origin HTTPS của domain trong bộ cài tại từng máy Windows cắm USB. Ví dụ `Install.ps1 -Origin 'https://sasco.example.com'`. Cấp quyền truy cập mạng cục bộ hoặc loopback cho domain trong trình duyệt khi được hỏi.

1. Đặt bộ cài ở đường dẫn cố định. Nếu đang dùng bản C# cũ, đóng tiến trình `PassportReader.exe` trước khi chuyển phiên bản.
2. Chạy `Install.ps1 -Origin '<origin SASCO>'` bằng tài khoản Windows dùng tại quầy. Với nhiều địa chỉ, truyền danh sách origin, ví dụ `-Origin 'https://uat.example.com','https://sasco.example.com'`. Bộ cài ghi cấu hình và đăng ký chạy nền khi tài khoản đăng nhập Windows. Nếu chuyển thư mục, chạy lại bộ cài từ vị trí mới.
3. Đăng xuất rồi đăng nhập Windows để áp dụng. Cắm USB và mở SASCO. Nếu trình duyệt yêu cầu quyền truy cập mạng cục bộ, cấp quyền cho trang SASCO. Quản lý thiết bị tự lấy trạng thái USB. Trong POS, bấm **Quét hộ chiếu** và xác nhận kết quả trước khi điền đơn hàng.

Nếu cổng mặc định đang bị chiếm, đặt `-Port` khi cài và đặt `VITE_PASSPORT_READER_URL=http://127.0.0.1:<cổng>` khi build frontend tương ứng. Backend của website và máy in dùng cấu hình riêng. Có thể dùng `SASCO_PASSPORT_SETTINGS` để chỉ định tệp cấu hình khác khi chẩn đoán thủ công. Khởi động thủ công bằng `node.exe index.cjs` từ bộ cài cần xác nhận theo quy định repo.

Windows Script Host phải được bật để mục Startup chạy nền. Có thể tắt mục **SascoPassportReader** trong Startup Apps hoặc xóa giá trị cùng tên trong `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` để dừng tự khởi động. Lần chạy đầu sao chép các tệp SDK còn thiếu vào `%ProgramData%\Access-IS\DocumentReader`. Tệp đã có được giữ lại. Tài khoản tại quầy cần quyền đọc cấu hình SDK và quyền ghi nếu cần bổ sung tệp.

## Giao tiếp và kiểm tra

- `GET /health` trả phiên bản, trạng thái USB thực tế qua `voQueryReaderState`, trạng thái bận và thời gian lượt quét cuối. SDK dò camera khi tiến trình bắt đầu chạy.
- `POST /connect` yêu cầu SDK dò USB ngay từ nút **Kết nối ngay** và trả trạng thái thật. Trong lúc quét, API trả trạng thái hiện tại để tránh gián đoạn lượt quét. Cập nhật frontend và gói đọc hộ chiếu cùng nhau.
- Dịch vụ tự thử khởi tạo đầu đọc tối đa 3 lần khi chưa kết nối. Sau đó dịch vụ chỉ đọc trạng thái USB. Bấm **Kết nối ngay** để thử khởi tạo một lần nữa. Khi kết nối thành công, lần mất kết nối tiếp theo có lại tối đa 3 lượt tự thử.
- `POST /scan` giữ hợp đồng JSON `{ "mrz": "..." }`, một lượt quét mỗi lần. Kết quả trả trước khi hoàn tất dọn capture. Native binding giữ SDK trên một luồng STA, bơm thông điệp Windows và sao chép dữ liệu callback trước khi trả quyền điều khiển cho SDK.
- Chỉ lắng nghe loopback và cho phép origin đã cấu hình. Phản hồi tắt cache. Worker không ghi nhật ký MRZ và không lưu lịch sử hộ chiếu. SDK dùng cấu hình logging sẵn có nếu máy đã được cài trước.
- Kiểm tra vòng đời bằng `npm --prefix backend run test:passport-reader`. Chạy probe và sau đó nghiệm thu cắm/rút USB, quét hộ chiếu thật và tiếng bíp trên máy thu ngân.
