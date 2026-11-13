# SASCO backend

NestJS + PostgreSQL. Cấu hình kết nối nằm trong `.env` và được Git theo dõi theo yêu cầu dự án.

```sh
npm ci
npm run db:migrate
npm run start:dev
```

Không cần khởi động thêm server nếu đang chạy F5 từ workspace gốc.
NestJS tự migrate trước khi mở HTTP server. Có thể chạy riêng bằng `npm run db:migrate`.
Migration đã có trong database nhưng không có file ở checkout hiện tại được bỏ qua,
không làm BE dừng khởi động. Các file có ở local vẫn được kiểm tra checksum và chạy nếu chưa áp dụng.

## Phần dùng chung

- `src/database.service.ts`: pool kết nối và transaction với cùng một PostgreSQL client; tự rollback khi lỗi.
- `database/migrations/`: SQL đánh số, lịch sử/checksum trong `sasco.schema_migrations`. Xem [quy ước migration](database/README.md).
- `src/admin/keys.ts`: permission, resource, API route và các key dùng chung. Thêm key bằng `const`/`enum`.
- `src/admin/security.ts`: `SessionGuard`, `OriginGuard`, `RequirePermission` để bảo vệ controller/route.
- `src/admin/api-error.filter.ts`: lỗi validation 400, chưa đăng nhập 401, thiếu quyền 403, không tồn tại 404, xung đột dữ liệu 409.
- `src/admin/contracts.ts`: schema Zod; parse body trước khi gọi service. Không tin dữ liệu từ client.

Module mới cần đăng ký trong `AppModule`, inject `DatabaseService`, dùng parameterized query,
và bảo vệ API bằng guard cùng permission tương ứng. Schema ứng dụng: `sasco`.
Không import mock frontend vào backend; không thêm endpoint giả hoặc trả dữ liệu rỗng để che lỗi.

## API

Tiền tố `/api`, mặc định cổng 3001.

| Method | Route | Mục đích |
| --- | --- | --- |
| GET | `/api/health` | Kiểm tra tiến trình |
| GET | `/api/auth/status` | Tài khoản hiện tại và cờ `needsSetup` |
| POST | `/api/auth/setup` | Tạo quản trị đầu tiên, chỉ khi chưa có người dùng |
| POST | `/api/auth/login` | Đăng nhập bằng email/mật khẩu |
| POST | `/api/auth/logout` | Hủy session hiện tại |
| GET | `/api/admin/data` | Dữ liệu quản trị theo quyền và danh sách quyền |
| POST / PUT | `/api/admin/users[/:id]` | Thêm/sửa người dùng, nhóm, ca và phạm vi kho |
| PATCH | `/api/admin/users/:id/active` | Khóa/mở tài khoản |
| POST / PUT | `/api/admin/groups[/:id]` | Thêm/sửa nhóm, thành viên và quyền |
| POST / PUT / DELETE | `/api/admin/shifts[/:id]` | Quản lý ca; không xóa ca đang được sử dụng |
| POST / PUT | `/api/admin/warehouses[/:id]` | Quản lý kho/cửa hàng và thành viên |

Setup body: `{ name, email, password }`, mật khẩu tối thiểu 10 ký tự.
Đăng nhập trả cookie HttpOnly `sasco_session`, thời hạn 8 giờ; frontend gửi `credentials: include`.
Mật khẩu được hash bằng scrypt. Token session chỉ lưu hash trong database.
Khóa tài khoản/đổi mật khẩu hủy các phiên hiện có; thay quyền có hiệu lực ở request tiếp theo.
Không cho tự khóa tài khoản và luôn phải giữ một quản trị viên hệ thống hoạt động.
Thử sai quá 10 lần/email trong 15 phút trả 429. Origin cho phép được cấu hình tại `.env`.
Khi triển khai HTTPS, đặt `COOKIE_SECURE=true` và điều chỉnh `APP_ORIGINS`.

## Kiểm tra

```sh
npm run typecheck
npm run build
```
