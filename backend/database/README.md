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
F5/NestJS luôn tự migrate trước khi nhận request, không cần cấu hình mode.

Runner luôn quét toàn bộ file `.sql`, kiểm tra tên, thứ tự và checksum lịch sử,
sau đó chạy tất cả file chưa áp dụng theo thứ tự tên. File đã chạy được kiểm tra và bỏ qua.
Lịch sử nằm trong `sasco.schema_migrations`. Đổi CRLF/LF không làm đổi checksum.
Advisory lock PostgreSQL ngăn nhiều máy chạy migration đồng thời.
Nếu một file lỗi, transaction của file đó được rollback, các file sau không chạy;
sửa file chưa áp dụng rồi chạy lại. File đã áp dụng nhưng bị sửa checksum sẽ báo lỗi.
Migration có trong lịch sử database nhưng thiếu file ở local được bỏ qua; lịch sử vẫn được giữ nguyên.
Kiểm tra thứ tự chỉ đối chiếu với migration đã áp dụng có file trong checkout hiện tại.

Kết nối được đọc từ `backend/.env`. File này được Git theo dõi theo yêu cầu dự án.

## Nhiều thành viên cùng phát triển

- Nên dùng database phát triển riêng cho mỗi member, đặt `PGDATABASE` bằng biến môi trường
  của máy hoặc cấu hình debug riêng; không cần đổi schema `sasco` trong code.
- Nếu dùng chung database, mỗi member chạy tự động các migration có trong checkout của mình.
  Advisory lock vẫn ngăn nhiều máy áp dụng script cùng lúc.
- Commit/đồng bộ script cho cả nhóm trước khi áp dụng lên database chung. Thống nhất số migration
  tiếp theo khi tích hợp nhánh; chỉ đổi số/tên trước khi migration được áp dụng ở bất kỳ database nào.
- Không cần tạo file rỗng thay thế hoặc xóa lịch sử cho migration của member khác chưa có ở local.
  Khi pull được file đó, runner sẽ kiểm tra checksum với lịch sử như bình thường.
- Việc bỏ qua file không có ở local không bảo đảm code cũ tương thích với thay đổi database.
  Mỗi migration phải giữ khả năng
  tương thích khi còn nhiều nhánh/máy đang chạy; thay đổi phá vỡ tương thích cần phối hợp cập nhật.
