# Quản lý sản phẩm

Chức năng #7 (nhóm II. Sản phẩm/Hàng hóa). Sản phẩm là mức trên của SKU: một sản phẩm có các **đặc tính** (Size, Màu…) và sinh ra nhiều **SKU** (xem chức năng Quản lý SKU đã có). Sản phẩm chọn **loại**, **nhóm**, **đơn vị tính** từ [Quản lý danh mục](danh-muc.md), nên cần làm danh mục trước.

Chỗ ghi **[Giả định]** là phần yêu cầu chưa nói rõ, đề xuất tạm, cần xác nhận (tổng hợp ở cuối file).

## Hiện trạng

- Bảng `products` đã có (migration `005`) với `code`, `name`, `unit` (chữ), `description`, `attributes`, `active`.
- Sản phẩm hiện chỉ được tạo gián tiếp qua màn hình **Tạo SKU tự động** của Quản lý SKU.
- Trang `/products` trước đây là trang mẫu dùng dữ liệu giả; đã được thay bằng trang thật "Quản lý sản phẩm" theo tài liệu này.

## Chức năng

| # | Chức năng | Mô tả |
| --- | --- | --- |
| 1 | Danh sách, tìm kiếm | Bảng sản phẩm; tìm theo mã / tên; lọc theo loại, nhóm, đơn vị tính, trạng thái; sắp xếp mọi cột; phân trang |
| 2 | Nhập tay để tạo mới | Hộp thoại nhập thông tin; tùy chọn tạo luôn SKU từ đặc tính |
| 3 | Import file để tạo mới | Tải file Excel theo mẫu, kiểm tra và báo lỗi từng dòng, xác nhận rồi mới ghi |
| 4 | Xem chi tiết | Panel trượt: thông tin, đặc tính, danh sách SKU của sản phẩm, lịch sử tạo / sửa |
| 5 | Cập nhật thông tin | Sửa tên, loại, nhóm, đơn vị tính, mô tả, đặc tính |
| 6 | Chuyển trạng thái | Kích hoạt / Ngừng bán |
| 7 | Xuất danh sách | Xuất Excel theo bộ lọc đang áp dụng |

Màn hình dùng bố cục chuẩn của dự án: `SubHeader` (nút "Xuất Excel", "Import", "Thêm sản phẩm") → `Panel` chứa `FilterBar` kiểu toolbar và `CommonTable`; hộp thoại dùng `FormDialog`, chi tiết dùng `ViewSidebar`.

## Trường dữ liệu

| Trường | Kiểu | Bắt buộc | Quy tắc |
| --- | --- | --- | --- |
| Mã sản phẩm | chữ in hoa, số, `-`, `_` (tối đa 30) | Có | Duy nhất (không phân biệt hoa thường) trong số bản ghi chưa xóa; **không đổi sau khi tạo** vì mã SKU được sinh từ mã sản phẩm |
| Tên sản phẩm | văn bản (tối đa 150) | Có | |
| Loại hàng hóa | chọn 1 loại đang dùng | Có | Từ danh mục Loại hàng hóa |
| Nhóm hàng hóa | chọn 1 nhóm đang dùng | Có | Chỉ liệt kê nhóm thuộc loại đã chọn; đổi loại thì xóa nhóm đã chọn |
| Đơn vị tính | chọn 1 đơn vị đang dùng | Có | Từ danh mục Đơn vị tính |
| Mô tả | văn bản (tối đa 500) | Không | |
| Đặc tính | danh sách (tên + các giá trị) | Không | Tối đa 5 đặc tính, mỗi đặc tính tối đa 20 giá trị; cùng quy tắc với Quản lý SKU |
| Trạng thái | Kích hoạt / Ngừng bán | Có | Mặc định Kích hoạt |
| Tạo SKU ngay | tùy chọn khi tạo | Không | Bật thì sinh toàn bộ SKU từ đặc tính, giống "Tạo SKU tự động" |

## Trạng thái

```text
Kích hoạt ◄──► Ngừng bán
```

| Trạng thái | Mã | Ý nghĩa | Hệ quả |
| --- | --- | --- | --- |
| Kích hoạt | `active` | Đang kinh doanh | Chọn được khi tạo phiếu nhập, tạo RFID… |
| Ngừng bán | `discontinued` | Không còn kinh doanh | Các SKU của sản phẩm cũng ngừng dùng (**[Giả định]**); dữ liệu cũ (RFID, tồn kho, phiếu) vẫn giữ nguyên |

**[Giả định]** Ngừng bán sản phẩm sẽ **tự ngưng dùng các SKU** của nó để không nhập thêm hàng cũ. Kích hoạt lại sản phẩm **không** tự kích hoạt lại các SKU (người dùng chọn kích hoạt SKU nào). Nếu muốn đồng bộ hai chiều thì cần xác nhận.

**Đã triển khai:** trạng thái vẫn lưu bằng cột `active` (boolean) của `products` (`true` = Kích hoạt, `false` = Ngừng bán); API và giao diện dùng enum `ProductStatus` (`active` / `discontinued`) ánh xạ từ cột này, nên không cần cột `status` riêng hay chuyển dữ liệu cũ.

## Import file

Tải **file mẫu** từ nút "Import" → "Tải file mẫu"; chọn file `.xlsx` (tối đa 2 MB, tối đa 1.000 dòng) → nút **Kiểm tra file** → xem kết quả → **Thêm N sản phẩm**.

| Cột | Bắt buộc | Ghi chú |
| --- | --- | --- |
| Mã sản phẩm | Có | Chữ in hoa / số / `-` / `_` |
| Tên sản phẩm | Có | |
| Mã loại | Có | Phải khớp mã trong danh mục Loại hàng hóa (đang dùng) |
| Mã nhóm | Có | Phải khớp mã nhóm đang dùng **và thuộc đúng loại** ở cột trước |
| Mã đơn vị tính | Có | Phải khớp mã trong danh mục Đơn vị tính |
| Mô tả | Không | |
| Đặc tính | Không | Dạng `Size: S\|M\|L; Màu: Đỏ\|Xanh` (đặc tính cách nhau `;`, giá trị cách nhau `\|`) |
| Tạo SKU | Không | `Có` / `Không`; `Có` thì sinh SKU từ cột Đặc tính |
| URL ảnh | Không | Liên kết trực tiếp đến ảnh, ưu tiên HTTPS. SASCO lưu liên kết và trình duyệt tải ảnh khi hiển thị. |

- **Mã sản phẩm đã tồn tại** → có hai cách xử lý, chọn trước khi kiểm tra: **Báo lỗi** (mặc định) hoặc **Bỏ qua** dòng đó. **[Giả định]** Không cập nhật đè sản phẩm có sẵn bằng import để tránh ghi nhầm.
- Lỗi báo theo **số dòng Excel** (thiếu cột bắt buộc, mã loại / nhóm / đơn vị không tồn tại, nhóm không thuộc loại, trùng mã trong file, đặc tính sai định dạng…). Chỉ khi bấm **Thêm** thì các dòng hợp lệ mới được ghi; dòng lỗi không ghi.
- Kiểm tra (chưa ghi) và ghi là hai bước riêng. Ghi trong **một giao dịch**: có lỗi bất ngờ thì không ghi dòng nào.
- Dùng chung khuôn import với phiếu nhập: backend `common/excel.ts`, frontend `components/app/ExcelImportDialog`.

## Xuất danh sách

Nút "Xuất Excel" xuất các sản phẩm theo **bộ lọc đang áp dụng**, tối đa 5.000 dòng. Cột: mã, tên, loại, nhóm, đơn vị tính, trạng thái, số SKU, mô tả, người tạo, ngày tạo, ngày cập nhật.

## Bảng dữ liệu

### Thay đổi bảng `products` (migration mới, chỉ thêm, giữ dữ liệu)

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `product_type_id` | uuid FK → `product_types` | Bắt buộc với bản ghi mới |
| `product_group_id` | uuid FK → `product_groups` | Bắt buộc với bản ghi mới; nhóm phải thuộc loại đã chọn |
| `unit_id` | uuid FK → `units` | Thay cho cột chữ `unit` |
| `active` | boolean | Giữ nguyên; thể hiện trạng thái Kích hoạt / Ngừng bán |

Cột `unit` (chữ) giữ lại làm tên đơn vị tính tại thời điểm lưu cho dữ liệu cũ chưa có `unit_id`; sản phẩm cũ chưa có loại / nhóm hiển thị trống cho đến khi được sửa.

Bảng `products` vẫn có đủ trường audit và xóa mềm như đã có.

### Quan hệ

```mermaid
erDiagram
  product_types ||--o{ products : "loại"
  product_groups ||--o{ products : "nhóm"
  units ||--o{ products : "đơn vị tính"
  products ||--o{ skus : "sinh ra"
```

## Quyền

| Mã quyền | Cho phép |
| --- | --- |
| `products.read` | Xem danh sách, chi tiết, xuất Excel |
| `products.write` | Thêm, import, sửa, chuyển trạng thái, xóa |

Quyền `skus.read` / `skus.write` của Quản lý SKU giữ nguyên. Cấp quyền mới cho nhóm hệ thống bằng migration (cùng cách `003`, `004`, `006`).

## API đề xuất

| Phương thức | Đường dẫn | Việc |
| --- | --- | --- |
| GET | `/api/products` | Danh sách: `q`, `productTypeId`, `productGroupId`, `unitId`, `status`, `sorting`, `page`, `pageSize` |
| GET | `/api/products/summary` | Số liệu cho thẻ KPI (tổng, kích hoạt, ngừng bán, tổng SKU) theo bộ lọc, không tính lọc trạng thái |
| GET | `/api/products/categories/:kind` | Loại / nhóm / đơn vị tính đang dùng cho form và bộ lọc (kiểm tra quyền sản phẩm) |
| GET | `/api/products/:id` | Chi tiết kèm danh sách SKU |
| DELETE | `/api/products/:id` | Xóa mềm sản phẩm và SKU của nó; 409 nếu có SKU đã dùng cho RFID, phiếu nhập hoặc tồn kho |
| POST | `/api/products` | Tạo (nhập tay), có cờ `generateSkus` |
| PUT | `/api/products/:id` | Cập nhật (không đổi `code`) |
| PATCH | `/api/products/:id/status` | Kích hoạt / Ngừng bán |
| POST | `/api/products/import` | Kiểm tra file Excel, trả dòng hợp lệ + lỗi theo dòng |
| POST | `/api/products/import/commit` | Ghi các dòng hợp lệ đã kiểm tra |
| GET | `/api/products/import-template` | Tải file mẫu |
| GET | `/api/products/export` | Xuất Excel theo bộ lọc |

Màn hình **Tạo SKU tự động** hiện có nên gọi chung phần logic tạo sản phẩm với API này để không có hai nơi tạo sản phẩm khác nhau.

## Giao diện đã làm

Bố cục giống màn hình Tồn kho: 4 thẻ số liệu (Sản phẩm, Kích hoạt, Ngừng bán, Tổng SKU) theo bộ lọc → `Panel` có thanh lọc + bảng (cột Tên có biểu tượng, nhãn trạng thái). Form chọn **Nhóm hàng hóa** (hiện dạng "Loại › Nhóm", loại suy ra từ nhóm) và Đơn vị tính; không có ô chọn loại riêng.

Liên kết với chức năng khác: ghi sản phẩm làm mới ô chọn sản phẩm của Quản lý SKU; ghi SKU làm mới thẻ số liệu và chi tiết sản phẩm; số sản phẩm dùng loại / nhóm / đơn vị hiện ở màn hình danh mục.

## Quy tắc nghiệp vụ

- Mã sản phẩm duy nhất, không đổi sau khi tạo.
- Chọn nhóm thì loại phải trùng loại của nhóm; chỉ chọn được danh mục đang dùng.
- Sửa đặc tính của sản phẩm **không tự xóa** SKU đã sinh; sinh thêm SKU cho tổ hợp mới thì dùng chức năng Tạo SKU. Cảnh báo người dùng khi bỏ một giá trị đặc tính mà SKU của giá trị đó đã tồn tại.
- Không xóa sản phẩm đã có SKU được dùng (RFID, phiếu nhập, tồn kho); chỉ Ngừng bán.
- Mọi thay đổi ghi `updated_by` / `updated_at`.

## Thứ tự làm đề xuất

1. Làm xong [Quản lý danh mục](danh-muc.md) (3 bảng, API, 3 màn hình, menu con).
2. Migration mở rộng `products` (+ chuyển dữ liệu cũ, quyền).
3. Backend `features/products`: danh sách, tạo, sửa, trạng thái, import / export (tái dùng khuôn Excel của phiếu nhập).
4. Frontend `features/products`: trang `/products` thật, `FormDialog` tạo / sửa, `ViewSidebar` chi tiết kèm bảng SKU, hộp thoại Import.
5. Nối màn hình Quản lý SKU với trang sản phẩm (từ SKU mở sản phẩm, từ sản phẩm mở danh sách SKU đã lọc).

## Giả định cần xác nhận

| # | Nội dung | Hỏi ai |
| --- | --- | --- |
| 1 | Loại, nhóm, đơn vị tính đều bắt buộc khi tạo sản phẩm | Toàn |
| 2 | Ngừng bán sản phẩm tự ngưng dùng các SKU; kích hoạt lại không tự bật lại SKU | Toàn |
| 3 | Import chỉ tạo mới; mã đã có thì báo lỗi hoặc bỏ qua, không cập nhật đè | Toàn |
| 4 | Định dạng cột Đặc tính trong file import (`Size: S\|M; Màu: Đỏ\|Xanh`) | Toàn |
| 5 | Có thêm giá bán, hình ảnh, mã vạch ở cấp sản phẩm không (hiện chưa có; mã vạch nằm ở SKU) | Toàn |
| 6 | Gộp màn hình Tạo SKU tự động vào trang sản phẩm hay giữ riêng | Toàn / Hậu |
