# Quản lý danh mục

Chức năng #6 (nhóm II. Sản phẩm/Hàng hóa). Danh mục là dữ liệu nền để phân loại sản phẩm; làm **trước** chức năng [Quản lý sản phẩm](san-pham.md) vì sản phẩm chọn các danh mục này.

Chỗ ghi **[Giả định]** là phần yêu cầu chưa nói rõ, đề xuất tạm, cần xác nhận (tổng hợp ở cuối file).

## Phạm vi

Ba danh mục độc lập, **mỗi danh mục là một màn hình riêng** và một mục con trong menu:

| Danh mục | Ví dụ dữ liệu | Màn hình / route |
| --- | --- | --- |
| Loại hàng hóa | Hàng miễn thuế, Đặc sản địa phương, Đồ uống | `/categories/product-types` |
| Nhóm hàng hóa | Rượu, Nước hoa, Bánh kẹo, Cà phê | `/categories/product-groups` |
| Đơn vị tính | Chai, Hộp, Thùng, Cái, Kg | `/categories/units` |

## Menu

Thêm một mục cha **"Danh mục"** vào menu bên trái (nhóm "Quản lý hàng hóa", cạnh "Hàng hóa" / "Quản lý SKU"), bấm vào thì xổ ra 3 mục con:

```text
Danh mục  ▾
  ├─ Loại hàng hóa
  ├─ Nhóm hàng hóa
  └─ Đơn vị tính
```

- Mục cha chỉ mở / đóng danh sách con, không có trang riêng. Khi đang ở một trang con thì mục cha tự mở và mục con đó được tô sáng.
- Mục con chỉ hiện khi người dùng có quyền xem danh mục (xem phần Quyền).
- Cần mở rộng cấu trúc menu hiện tại (`navItems`) để hỗ trợ mục có `children`; thu gọn menu thì mục cha hiện biểu tượng và mục con xổ ra dạng popover.

## Mô tả chung của một màn hình danh mục

Cả ba màn hình dùng **cùng một bố cục và cùng một bộ component chung** (`SubHeader`, `FilterBar`, `CommonTable`, `FormDialog`, `ViewSidebar`, `ConfirmDialog`), chỉ khác cấu hình cột và trường nhập.

| Thao tác | Mô tả |
| --- | --- |
| Danh sách + tìm kiếm | Cột: mã, tên, (nhóm: loại hàng hóa), mô tả, thứ tự, trạng thái, số sản phẩm đang dùng, ngày cập nhật. Tìm theo mã / tên; lọc theo trạng thái (nhóm: lọc thêm theo loại). Sắp xếp mọi cột, phân trang |
| Thêm mới | Hộp thoại (`FormDialog`) nhập các trường bên dưới |
| Xem chi tiết | Panel trượt (`ViewSidebar`): thông tin, người tạo / người sửa, thời điểm; danh sách sản phẩm đang dùng (tối đa 10 dòng, có liên kết sang màn sản phẩm) |
| Sửa | Hộp thoại sửa; **mã không đổi sau khi tạo** (vì sản phẩm, SKU và file import tham chiếu theo mã) |
| Ngưng dùng / Kích hoạt | Chuyển trạng thái; danh mục ngưng dùng không còn xuất hiện trong ô chọn khi tạo / sửa sản phẩm nhưng sản phẩm cũ vẫn giữ nguyên |
| Xóa | Xóa mềm; chỉ xóa được khi **chưa có sản phẩm nào dùng**, nếu đã dùng thì chỉ được ngưng dùng |

## Trường dữ liệu

### Loại hàng hóa (`product_types`)

| Trường | Kiểu | Bắt buộc | Quy tắc |
| --- | --- | --- | --- |
| Mã | chữ in hoa, số, `-`, `_` (tối đa 30) | Có | Duy nhất (không phân biệt hoa thường) trong số bản ghi chưa xóa; không đổi sau khi tạo |
| Tên | văn bản (tối đa 150) | Có | |
| Mô tả | văn bản (tối đa 500) | Không | |
| Thứ tự hiển thị | số nguyên ≥ 0 | Không | Mặc định 0; dùng để sắp xếp trong ô chọn |
| Trạng thái | Đang dùng / Ngưng dùng | Có | Mặc định Đang dùng |

### Nhóm hàng hóa (`product_groups`)

Như trên, thêm:

| Trường | Kiểu | Bắt buộc | Quy tắc |
| --- | --- | --- | --- |
| Loại hàng hóa | chọn 1 loại đang dùng | Có (**[Giả định]**) | Nhóm thuộc đúng một loại; mã nhóm duy nhất trên toàn hệ thống (không chỉ trong loại) |

**[Giả định]** Nhóm nằm trong loại (một loại có nhiều nhóm, vd. loại "Hàng miễn thuế" có nhóm "Rượu", "Nước hoa"). Khi sản phẩm chọn nhóm thì loại được suy ra từ nhóm, giao diện tự điền loại và không cho chọn lệch.

### Đơn vị tính (`units`)

| Trường | Kiểu | Bắt buộc | Quy tắc |
| --- | --- | --- | --- |
| Mã | chữ in hoa, số, `-`, `_` (tối đa 30) | Có | Duy nhất; không đổi sau khi tạo (vd. `CHAI`, `HOP`, `THUNG`) |
| Tên | văn bản (tối đa 50) | Có | Tên hiển thị, vd. "Chai" |
| Ký hiệu | văn bản (tối đa 10) | Không | Tên viết tắt, vd. "kg" |
| Mô tả | văn bản (tối đa 500) | Không | |
| Trạng thái | Đang dùng / Ngưng dùng | Có | Mặc định Đang dùng |

## Bảng dữ liệu

Mọi bảng nằm trong schema `sasco`, khóa chính `uuid`, **có đủ trường audit** (`created_at`, `created_by`, `updated_at`, `updated_by`) và **xóa mềm** (`deleted_at`, `deleted_by`), cùng quy ước với các bảng khác (xem [co-so-du-lieu.md](co-so-du-lieu.md)).

```mermaid
erDiagram
  product_types ||--o{ product_groups : "có nhiều nhóm"
  product_types ||--o{ products : "phân loại"
  product_groups ||--o{ products : "phân nhóm"
  units ||--o{ products : "đơn vị tính"
```

| Bảng | Cột riêng (ngoài `id` và audit / xóa mềm) | Ràng buộc |
| --- | --- | --- |
| `product_types` | `code`, `name`, `description`, `sort_order`, `active` | UNIQUE `lower(code)` khi `deleted_at IS NULL` |
| `product_groups` | `product_type_id` (FK → `product_types`), `code`, `name`, `description`, `sort_order`, `active` | UNIQUE `lower(code)` khi chưa xóa; INDEX `(product_type_id)` |
| `units` | `code`, `name`, `symbol`, `description`, `active` | UNIQUE `lower(code)` khi chưa xóa |

Bảng `products` (đã có từ migration `005`) cần thêm cột `product_type_id`, `product_group_id`, `unit_id` — xem [san-pham.md](san-pham.md), mục "Thay đổi bảng".

## Quyền

Theo cùng kiểu quyền hiện có (`<tài nguyên>.read` / `.write`), thêm vào danh mục quyền và cấp cho nhóm hệ thống bằng migration:

| Mã quyền | Cho phép |
| --- | --- |
| `categories.read` | Xem cả 3 danh mục (hiện menu "Danh mục") |
| `categories.write` | Thêm, sửa, ngưng dùng / kích hoạt, xóa |

**[Giả định]** Một cặp quyền chung cho cả ba danh mục. Nếu cần phân quyền riêng từng danh mục thì tách thành `product-types.*`, `product-groups.*`, `units.*`.

## API đề xuất

Một bộ route dùng chung cho cả ba danh mục: `/api/categories/{kind}` với `{kind}` = `product-types` | `product-groups` | `units` (đã triển khai, controller và service dùng chung theo cấu hình).

| Phương thức | Đường dẫn | Việc |
| --- | --- | --- |
| GET | `/api/categories/{kind}` | Danh sách: `q`, `active`, (nhóm: `productTypeId`), `sorting`, `page`, `pageSize` |
| GET | `/api/categories/{kind}/:id` | Chi tiết kèm số sản phẩm đang dùng |
| POST | `/api/categories/{kind}` | Thêm mới |
| PUT | `/api/categories/{kind}/:id` | Sửa (không đổi `code`) |
| PATCH | `/api/categories/{kind}/:id/active` | Ngưng dùng / kích hoạt |
| DELETE | `/api/categories/{kind}/:id` | Xóa mềm; 409 nếu đang được sản phẩm dùng |
| GET | `/api/categories/{kind}/options` | Danh mục đang dùng cho ô chọn |
| GET | `/api/skus/categories/{kind}` | Như trên nhưng kiểm tra quyền `skus.read`, dùng cho form Tạo SKU tự động |

## Quy tắc nghiệp vụ

- Mã duy nhất trong từng danh mục; trùng thì báo lỗi rõ ràng "Mã đã tồn tại".
- Ngưng dùng một **loại**: các nhóm thuộc loại đó **không** tự ngưng; chỉ không còn chọn được loại này cho sản phẩm / nhóm mới.
- Không xóa loại khi còn nhóm hoặc sản phẩm dùng; không xóa nhóm / đơn vị khi còn sản phẩm dùng.
- Mọi thay đổi ghi `updated_by` / `updated_at`; xóa ghi `deleted_by` / `deleted_at`.

## Dữ liệu khởi tạo (gợi ý)

Cung cấp sẵn bộ danh mục thường dùng để màn hình sản phẩm dùng được ngay: loại (Hàng miễn thuế, Đặc sản địa phương, Đồ uống, Thực phẩm đóng gói, Vật tư vận hành) và đơn vị tính (Chai, Hộp, Thùng, Túi, Gói, Cây, Cái, Hũ, Thanh, Cuộn) lấy từ dữ liệu mẫu hiện có. Thêm bằng migration riêng, không nhét vào migration cấu trúc.

## Thứ tự làm đề xuất

1. Migration: 3 bảng + quyền + dữ liệu khởi tạo.
2. Backend: một module dùng chung khuôn (`features/categories/...`), ba controller / service mỏng theo cấu hình để tránh lặp.
3. Frontend: một bộ component danh mục dùng chung nhận cấu hình (cột, trường form); 3 route; menu cha có mục con.
4. Hoàn thiện [Quản lý sản phẩm](san-pham.md) dùng các ô chọn danh mục.

## Giả định cần xác nhận

| # | Nội dung | Hỏi ai |
| --- | --- | --- |
| 1 | Nhóm hàng hóa thuộc một loại hàng hóa (quan hệ 1 loại – nhiều nhóm) | Toàn |
| 2 | Một cặp quyền `categories.*` cho cả ba danh mục | Toàn / Huy |
| 3 | Mã danh mục không đổi sau khi tạo | Toàn |
| 4 | Menu "Danh mục" có mục con, mỗi danh mục một màn hình | Đã yêu cầu |
