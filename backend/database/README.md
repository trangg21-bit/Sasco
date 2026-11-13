# Database migrations

Thêm mọi thay đổi database vào `migrations/`, mỗi thay đổi là một file SQL mới:

```text
001-administration.sql
002-inventory.sql
003-receipts.sql
```

- Dùng số thứ tự tối thiểu 3 chữ số, cùng độ dài, không trùng số; thống nhất số tiếp theo trước khi merge.
- Chỉ thêm file mới. Không đổi tên, xóa hoặc sửa migration đã áp dụng.
- Chỉ viết SQL, không viết `BEGIN`/`COMMIT`: runner quản lý transaction cho từng file.
- Ưu tiên thay đổi bổ sung, bảo toàn dữ liệu. Script chuyển dữ liệu phải có điều kiện rõ ràng.
- Không tạo tài khoản, mật khẩu hoặc sample data trong migration cấu trúc.
- Mọi bảng của ứng dụng nằm trong schema `sasco`; không tác động bảng của ứng dụng khác.

Từ thư mục gốc chạy `npm run db:migrate`, hoặc từ `backend/` chạy `npm run db:migrate`.
NestJS cũng migrate trước khi nhận request khi khởi động.

Runner luôn quét toàn bộ file `.sql`, kiểm tra tên, thứ tự và checksum lịch sử,
sau đó chạy tất cả file chưa áp dụng theo thứ tự tên. File đã chạy được kiểm tra và bỏ qua.
Lịch sử nằm trong `sasco.schema_migrations`. Đổi CRLF/LF không làm đổi checksum.
Advisory lock PostgreSQL ngăn nhiều máy chạy migration đồng thời.
Nếu một file lỗi, transaction của file đó được rollback, các file sau không chạy;
sửa file chưa áp dụng rồi chạy lại. Thiếu hoặc sửa file đã áp dụng sẽ báo lỗi.

Kết nối được đọc từ `backend/.env`. File này được Git theo dõi theo yêu cầu dự án.
