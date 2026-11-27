# Chức năng của Hậu

Chi tiết 4 chức năng theo đúng yêu cầu trong bảng phân công. Bảng dữ liệu xem ở [co-so-du-lieu.md](co-so-du-lieu.md).
Chỗ nào ghi **[Giả định]** là phần yêu cầu chưa nói rõ, mình đề xuất tạm, cần bạn xác nhận (tổng hợp ở cuối file).

## Quyền (đề xuất thêm vào danh mục quyền)

Cùng kiểu với các quyền hiện có (`users.read`, `shifts.write`…), gán qua nhóm người dùng của Huy.

| Mã quyền | Cho phép |
| --- | --- |
| `rfid.read` / `rfid.write` | Xem, tra cứu RFID / tạo RFID, đổi trạng thái |
| `labels.read` / `labels.write` | Xem / cấu hình tem |
| `receipts.read` / `receipts.write` | Xem, xuất danh sách phiếu nhập / tạo, sửa, hoàn tất, hủy phiếu |
| `inventory.read` | Xem tồn kho và lịch sử biến động |

Người dùng chỉ thao tác trên **kho/cửa hàng được gán** (`user_warehouses`, của Huy).

---

## 9. Quản lý RFID

**Yêu cầu:** tự động tạo RFID cho SKU · quản lý trạng thái của RFID · tra cứu thông tin sản phẩm qua RFID.
**Phối hợp:** Toàn (dữ liệu SKU), Tú (dùng trạng thái RFID để kiểm kê).

### Tự động tạo RFID cho SKU

- Mỗi RFID là một thẻ gắn trên **một sản phẩm vật lý** thuộc đúng một SKU, có mã EPC duy nhất.
- Hệ thống tự sinh EPC (không cần người dùng nhập), tạo theo số lượng cần.
- **[Giả định]** Thời điểm tạo: khi **phiếu nhập hoàn tất**, mỗi đơn vị trong dòng phiếu sinh một RFID gắn với SKU và dòng phiếu đó. Phương án khác: tạo ngay khi tạo SKU, hoặc cho người dùng bấm tạo thủ công theo SKU + số lượng. Cần chốt với Toàn.

### Quản lý trạng thái của RFID

| Trạng thái | Mã | Ý nghĩa | Chuyển sang khi |
| --- | --- | --- | --- |
| Mới tạo | `created` | Đã sinh mã, chưa vào kho | Tạo RFID |
| Trong kho | `in_stock` | Đang ở một kho/cửa hàng | Phiếu nhập hoàn tất |
| Đã bán | `sold` | Đã bán ra | Do luồng bán/kiểm kê (Tú) |
| Thất lạc | `lost` | Kiểm kê không thấy | Do kiểm kê (Tú) |
| Ngưng sử dụng | `void` | Thẻ hỏng/không dùng nữa | Người dùng đổi tay, kèm lý do |

**[Giả định]** Bộ trạng thái này cần Tú xác nhận vì kiểm kê dùng nó để đối soát. Chỉ RFID `in_stock` mới có kho hiện tại.

### Tra cứu thông tin sản phẩm qua RFID

Nhập hoặc quét mã EPC, hệ thống trả về: SKU, tên hàng, trạng thái RFID, kho hiện tại, mẫu tem đang gắn, phiếu nhập đã đưa vào kho. Cho phép tra nhiều EPC một lần (dán danh sách).

### Màn hình

Danh sách RFID có tìm kiếm (theo EPC) và lọc (SKU, trạng thái, kho); chi tiết một RFID; ô tra cứu nhanh.

### Quy tắc

- EPC duy nhất toàn hệ thống, không tái sử dụng kể cả khi đã ngưng sử dụng.
- RFID không đổi SKU sau khi tạo. Không ngưng sử dụng được RFID đã `sold`.

### API đề xuất

| Phương thức | Đường dẫn | Việc |
| --- | --- | --- |
| GET | `/api/rfid` | Danh sách, lọc, phân trang |
| GET | `/api/rfid/lookup?epc=` | Tra cứu qua EPC |
| PATCH | `/api/rfid/:id/status` | Đổi trạng thái (kèm lý do) |

Việc tạo RFID tự động nằm trong luồng hoàn tất phiếu nhập; nếu chốt phương án tạo thủ công thì thêm `POST /api/rfid/generate`.

---

## 10. Cấu hình tem

**Yêu cầu:** cấu hình tem cho từng RFID.

### Cách hiểu

Mỗi RFID có một tem. Người dùng cấu hình **mẫu tem** (kích thước, các thông tin hiển thị) và **gán mẫu đó cho RFID**. Yêu cầu không nói tới việc in tem, nên in tem **không nằm trong phạm vi** ở đây.

### Chức năng

| Thao tác | Mô tả |
| --- | --- |
| Danh sách mẫu tem | Mã, tên, kích thước, trạng thái, số RFID đang dùng |
| Thêm / sửa mẫu | Mã, tên, kích thước (mm), chọn thông tin hiển thị và vị trí; có xem trước |
| Ngưng dùng / kích hoạt | Mẫu đã gắn cho RFID thì chỉ ngưng dùng, không xóa |
| Gán mẫu cho RFID | Chọn một hoặc nhiều RFID (hoặc theo SKU), gán mẫu tem |

### Thông tin hiển thị trên tem

Tên hàng, mã SKU, giá bán, mã vạch/EPC, logo. Mỗi thành phần bật/tắt được, có vị trí (x, y mm) và cỡ chữ. **[Giả định]** Bắt buộc có EPC.

### Quy tắc

- Mã mẫu duy nhất; kích thước > 0; các thành phần nằm trong khung tem.
- Một RFID gắn tối đa một mẫu tem tại một thời điểm.
- **[Giả định]** Có thể đặt một mẫu làm mặc định để RFID mới tạo tự gắn mẫu đó.

### API đề xuất

| Phương thức | Đường dẫn | Việc |
| --- | --- | --- |
| GET / POST | `/api/label-templates` | Danh sách / thêm |
| GET / PUT | `/api/label-templates/:id` | Chi tiết / sửa |
| PATCH | `/api/label-templates/:id/active` | Ngưng dùng / kích hoạt |
| PUT | `/api/rfid/label-template` | Gán mẫu cho danh sách RFID |

---

## 11. Quản lý phiếu nhập

**Yêu cầu:** tạo phiếu nhập hàng vào kho/cửa hàng · thêm sản phẩm vào phiếu · import danh sách sản phẩm vào phiếu · xem danh sách · xem chi tiết · cập nhật thông tin phiếu · quản lý trạng thái phiếu · xuất danh sách phiếu.

### Chức năng

| Thao tác | Mô tả |
| --- | --- |
| Tạo phiếu | Chọn kho/cửa hàng nhận (trong các kho được gán), nhà cung cấp, ngày chứng từ, số hóa đơn, ghi chú |
| Thêm sản phẩm vào phiếu | Chọn SKU, nhập số lượng, giá nhập (tùy chọn), số lô, hạn dùng (tùy chọn). Có tổng số lượng, tổng tiền |
| Import danh sách sản phẩm | Tải file Excel theo mẫu, kiểm tra và báo lỗi từng dòng trước khi nạp vào phiếu |
| Xem danh sách | Cột: mã phiếu, kho nhận, nhà cung cấp, ngày, tổng số lượng, trạng thái, người tạo. Tìm theo mã phiếu / nhà cung cấp / số hóa đơn; lọc theo kho, trạng thái, khoảng ngày |
| Xem chi tiết | Thông tin phiếu, danh sách dòng, người tạo/sửa, thời điểm hoàn tất |
| Cập nhật thông tin phiếu | Sửa thông tin chung và các dòng, **chỉ khi phiếu còn Nháp** |
| Quản lý trạng thái | Hoàn tất (nhập kho) hoặc Hủy, xem bên dưới |
| Xuất danh sách | Xuất Excel theo bộ lọc đang áp dụng |

### Trạng thái phiếu

Yêu cầu chỉ nói "quản lý trạng thái phiếu", không có bước duyệt. **[Giả định]** dùng 3 trạng thái đơn giản:

```text
Nháp ──► Hoàn tất
  └────► Đã hủy
```

| Trạng thái | Mã | Ý nghĩa | Cho phép |
| --- | --- | --- | --- |
| Nháp | `draft` | Đang soạn, chưa nhập kho | Sửa, thêm/xóa dòng, import, hoàn tất, hủy |
| Hoàn tất | `completed` | Đã nhập kho, tồn đã cộng | Chỉ xem, xuất |
| Đã hủy | `cancelled` | Phiếu không còn hiệu lực | Chỉ xem (có lý do hủy) |

- Hủy chỉ áp dụng cho phiếu Nháp. Phiếu đã Hoàn tất không hủy/sửa được (điều chỉnh sai sót đi qua kiểm kê hoặc phiếu khác).
- Nếu sau này cần bước duyệt thì thêm trạng thái `pending`/`approved` ở giữa mà không phải đổi cấu trúc bảng.

### Quy tắc

- Phiếu cần ít nhất 1 dòng, mọi dòng có số lượng nguyên > 0 thì mới hoàn tất được.
- Một SKU chỉ một dòng trong phiếu (import trùng SKU thì báo lỗi hoặc cộng gộp, chọn lúc import).
- Chỉ nhập vào kho/cửa hàng đang hoạt động và được gán cho người dùng.
- Mã phiếu tự sinh, ví dụ `PN-2611-0001`, không trùng khi nhiều người tạo cùng lúc.
- Chỉ xóa mềm phiếu Nháp.

### Mẫu file import (Excel)

| Cột | Bắt buộc | Ghi chú |
| --- | --- | --- |
| Mã SKU | Có | Phải tồn tại |
| Số lượng | Có | Số nguyên > 0 |
| Giá nhập | Không | Số ≥ 0, VND |
| Số lô | Không | |
| Hạn dùng | Không | `dd/MM/yyyy` |

Báo lỗi theo dòng (SKU không tồn tại, số lượng sai, trùng SKU, sai định dạng ngày). Tối đa 1.000 dòng mỗi file.

### API đề xuất

| Phương thức | Đường dẫn | Việc |
| --- | --- | --- |
| GET / POST | `/api/receipts` | Danh sách / tạo phiếu (kèm dòng) |
| GET / PUT | `/api/receipts/:id` | Chi tiết / sửa (khi Nháp) |
| DELETE | `/api/receipts/:id` | Xóa mềm phiếu Nháp |
| POST | `/api/receipts/import-lines` | Kiểm tra file Excel, trả dòng hợp lệ + lỗi |
| POST | `/api/receipts/:id/complete` | Nháp → Hoàn tất (cập nhật tồn kho) |
| POST | `/api/receipts/:id/cancel` | Nháp → Đã hủy (kèm lý do) |
| GET | `/api/receipts/export` | Xuất Excel theo bộ lọc |

---

## 12. Cập nhật tồn kho

**Yêu cầu:** cập nhật tồn kho khi nhập hàng.
**Phối hợp:** Tú dùng dữ liệu tồn cho kiểm kê và đối soát.

### Cách hoạt động

Khi **hoàn tất phiếu nhập**, hệ thống chạy **một giao dịch duy nhất**:

1. Kiểm tra phiếu đang `draft` (chưa hoàn tất, chưa hủy).
2. Mỗi dòng phiếu: ghi một bản ghi biến động tồn (cộng số lượng, tham chiếu phiếu).
3. Cộng vào tồn của (kho, SKU); chưa có thì tạo mới.
4. Tạo RFID cho các đơn vị nhập, trạng thái `in_stock`, gán kho nhận (xem chức năng 9, **[Giả định]**).
5. Chuyển phiếu sang `completed`, ghi người và thời điểm hoàn tất.

Bất kỳ bước nào lỗi thì rollback toàn bộ, phiếu vẫn là Nháp.

### Cung cấp cho kiểm kê (Tú)

Tú đọc **tồn hiện tại theo (kho, SKU)** và **trạng thái RFID**. Chức năng này không có màn hình riêng theo yêu cầu; chỉ cần API đọc để Tú và giao diện tra cứu dùng:

| Phương thức | Đường dẫn | Việc |
| --- | --- | --- |
| GET | `/api/inventory/balances` | Tồn theo kho / SKU |
| GET | `/api/inventory/movements` | Lịch sử biến động (truy vết, đối soát) |

### Quy tắc

- Hoàn tất một phiếu chỉ cộng tồn **một lần**.
- Tồn không âm (ràng buộc ở database).
- Bản ghi biến động chỉ thêm, không sửa/xóa. Tồn hiện tại phải bằng tổng biến động của (kho, SKU) để đối soát.
- Phần nhập chỉ có biến động loại `receipt`; loại khác (xuất, điều chuyển, điều chỉnh sau kiểm kê) để các chức năng sau dùng chung bảng.

---

## Giả định cần xác nhận

| # | Nội dung | Hỏi ai |
| --- | --- | --- |
| 1 | Phiếu nhập chỉ 3 trạng thái Nháp → Hoàn tất / Đã hủy, không có bước duyệt | Bạn / người phân công |
| 2 | RFID tạo khi phiếu nhập hoàn tất (1 đơn vị = 1 RFID), hay tạo lúc tạo SKU, hay thủ công | Toàn, Bạn |
| 3 | Bộ trạng thái RFID: Mới tạo, Trong kho, Đã bán, Thất lạc, Ngưng sử dụng | Tú |
| 4 | Cấu hình tem chỉ là mẫu + gán cho RFID, không gồm in tem | Bạn |
| 5 | Nhà cung cấp lưu dạng chữ trên phiếu (chưa có bảng nhà cung cấp) | Cả nhóm |
