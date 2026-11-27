# Playwright E2E — phần quản trị của Huy

Test chạy trên Chromium với giao diện, API NestJS và PostgreSQL thật.
Không mock API và không tự khởi động BE/FE. Chạy F5 từ workspace gốc trước.

## Cài đặt và chạy

Từ thư mục gốc:

```sh
npm --prefix e2e ci
npm --prefix e2e run install:browser
npm run test:e2e
```

Lệnh mặc định mở **một cửa sổ Chromium, một tab, một case duy nhất**.
Case đi xuyên suốt 12 bước bằng cùng một bộ dữ liệu: đăng nhập → tạo ca → tạo cửa hàng
→ tạo nhóm và cấp quyền → tạo/sửa người dùng, gán nhóm/ca/kho → khóa/mở
→ đổi quyền → sửa cửa hàng → đăng nhập tài khoản mới để kiểm tra quyền
→ bỏ phân ca và xóa ca → đăng xuất. Browser chỉ đóng một lần sau khi hoàn tất.

Popup góc dưới bên phải hiển thị bước hiện tại và tiến độ `1/12` đến `12/12`.
Mỗi thao tác chậm thêm 300ms, đầu mỗi bước dừng 900ms để đọc popup,
và giữ thông báo hoàn tất 3 giây. Có thể chỉnh các hằng số `DemoTiming`
trong `support/progress.ts`. Popup chỉ tồn tại trong browser test, không sửa code UI ứng dụng.
Terminal và HTML report cũng ghi rõ tên từng bước (`test.step`).

Các lệnh khác:

```sh
npm run test:e2e:headed       # Alias của luồng một case mặc định
npm --prefix e2e run test:ui  # Playwright UI cho luồng một case
npm --prefix e2e run report   # Xem HTML report gần nhất
npm --prefix e2e run typecheck
npm --prefix e2e run test:regression  # Bộ 21 ca độc lập, chạy headless
```

Mặc định dùng frontend `http://localhost:5173`, API `http://localhost:3001/api`.
Có thể đổi bằng biến môi trường `E2E_BASE_URL` và `E2E_API_URL`.
Chạy cùng hostname mà frontend dùng để gọi API, để cookie session được gửi đúng.
Kết nối PostgreSQL đọc từ `backend/.env`; biến `PG*` của tiến trình có thể ghi đè.
Database này phải trùng database BE đang chạy. Không dùng bộ test này với môi trường production.

## Bộ regression: 21 ca độc lập

Bộ regression được giữ riêng để tìm lỗi theo từng chức năng, không chạy trong lệnh demo mặc định.

- Đăng nhập/đăng xuất: chặn truy cập khi chưa đăng nhập, sai mật khẩu, giữ phiên sau reload,
  đăng xuất thật, thu hồi phiên và chặn đăng nhập khi tài khoản bị khóa.
- Điều hướng: bốn màn quản trị, breadcrumb, mở/hủy form, kiểm tra trường bắt buộc;
  tài khoản chỉ xem không thấy thao tác ghi và bị API từ chối khi cố ghi.
- Người dùng: thêm, tìm kiếm, chi tiết, sửa, phân nhóm/ca/kho; lọc theo nhóm/ca/trạng thái;
  khóa/mở, chặn tự khóa, email trùng và xác nhận mật khẩu không khớp.
- Nhóm: thêm/sửa, tìm kiếm, chi tiết, gán/bỏ thành viên, cấp/thu hồi quyền có hiệu lực
  trên session hiện có; không bỏ nhầm thành viên khỏi nhóm khác; quyền nhóm hệ thống bị khóa trên UI.
- Ca: thêm ca qua đêm, tìm kiếm, chi tiết, sửa, hủy/xác nhận xóa;
  từ chối ca có giờ đầu/cuối trùng nhau và từ chối xóa ca đang được dùng.
- Kho/cửa hàng: thêm, chọn loại, tìm kiếm, chi tiết, sửa địa chỉ/trạng thái,
  gán nhân sự và kiểm tra quan hệ hai chiều; chặn mã trùng.

Mỗi luồng ghi kiểm tra kết quả qua UI và/hoặc API đọc, các luồng CRUD chính reload trang
để kiểm tra dữ liệu được lưu thực sự. Chưa kiểm thử luồng khởi tạo quản trị viên đầu tiên,
vì bộ test không reset database chung hoặc sửa tài khoản quản trị thật.

## Dữ liệu test

Không cần mật khẩu admin hiện có. Fixture tạo hai tài khoản và hai nhóm riêng cho mỗi ca,
với tiền tố `PW_<random>`, mật khẩu ngẫu nhiên, rồi đăng nhập bằng API hoặc UI tùy ca.
Database phải có ít nhất một quản trị viên hệ thống hoạt động trước khi test chạy.

Test chỉ sửa tài khoản/dữ liệu do chính ca đó tạo. Các ID được theo dõi ngay từ response tạo mới;
teardown xóa chính xác các ID này và login attempts tương ứng, kể cả khi assertion thất bại.
Không xóa theo wildcard và không sửa nhóm/tài khoản của người dùng thật.
Ca kiểm tra nhóm hệ thống chỉ đọc/mở form rồi hủy, không lưu.
Nếu bị kill cưỡng bức hoặc mất kết nối database khi teardown, dữ liệu test có thể còn lại;
Playwright sẽ báo lỗi cleanup để xử lý theo các ID của lần chạy đó.

Mỗi test dùng browser context mới, một worker, không retry mặc định.
Khi thất bại, screenshot và trace nằm trong `e2e/test-results/`, HTML report tại
`e2e/playwright-report/`. Các artifact này được Git ignore; chúng có thể chứa cookie test.
