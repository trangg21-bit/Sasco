# Tích hợp thanh toán QR EPAY (UAT)

Backend gọi EPAY theo kênh POS `03` và phương thức Mobile Banking QR `04`. Ứng dụng SASCO nhận mã QR do EPAY trả về, kiểm tra thanh toán qua `check_status`, và nhận IPN tại `POST /api/pos/epay/ipn`. QR Customer Presented (`06`, thu ngân quét QR của khách) chưa nằm trong luồng này.

## Cấu hình cục bộ

URL gateway, merchant, tài khoản, secret và các khóa UAT được ghi trực tiếp tại `EpayGatewayConfig` trong `epay.gateway.ts` theo file onboard SASCOPOC UAT. Các trường này không đọc từ biến môi trường. Không ghi giá trị mật khẩu hoặc khóa vào log hay tài liệu. Các URL return/cancel/again và tùy chọn khác vẫn dùng cấu hình môi trường bên dưới.

URL return/cancel/again của UAT có thể trỏ về giao diện SASCO trên localhost (tài liệu EPAY cũng có ví dụ localhost). Cấu hình hiện tại trỏ các URL này về trang POS local:

```env
EPAY_ENV=uat
EPAY_RETURN_URL=http://localhost:5173/pos
EPAY_CANCEL_URL=http://localhost:5173/pos
EPAY_AGAIN_URL=http://localhost:5173/pos
EPAY_TIME_LIMIT_MINUTES=15
```

Return URL chỉ đưa trình duyệt khách quay lại SASCO; không dùng nội dung redirect để kết luận đã thu tiền.

## Địa chỉ IPN

Nếu muốn dùng IPN, đăng ký với EPAY URL HTTPS public của backend SASCO:

```text
https://<host-backend-SASCO>/api/pos/epay/ipn
```

Endpoint này kiểm tra chữ ký EPAY, gọi `check_status` để xác nhận mã giao dịch và số tiền, rồi mới hoàn tất đơn và trừ tồn/RFID. Địa chỉ `localhost` chỉ truy cập được trên máy đang chạy ứng dụng; máy chủ EPAY không thể gọi vào máy đó. Khi chưa có host public, màn POS vẫn kiểm tra kết quả bằng API `check_status` polling; IPN chưa thể kiểm thử đầu cuối.

## Luồng xử lý

1. POS lưu lần thử thanh toán và yêu cầu token EPAY.
2. Backend gửi `create_order` với mã đơn duy nhất cho lần thử, tổng tiền và các dòng SKU.
3. POS hiển thị QR EPAY trả về và hỏi trạng thái định kỳ qua backend.
4. Khi EPAY xác nhận trạng thái `1`, backend khóa đơn, đối chiếu số tiền, ghi một biến động bán kho và chuyển EPC sang đã bán trong cùng transaction. IPN lặp lại không ghi tồn lần hai.
5. Trạng thái `2`/`4` chuyển lần thử sang thất bại/hủy; trạng thái chờ xử lý giữ nguyên để tiếp tục tra cứu.

Không khởi động backend/frontend trong lúc cấu hình. Cần khởi động lại backend bằng quy trình vận hành SASCO sau khi hoàn tất URL public và migration; lệnh khởi động server phải được người dùng xác nhận theo `AGENTS.md`.
