# Cơ sở dữ liệu

Tất cả bảng nằm trong schema `sasco` (PostgreSQL), khóa chính `uuid`, giống `001-administration.sql`.

> **Trạng thái:** đã có migration [`002-rfid-receipts-inventory.sql`](../backend/database/migrations/002-rfid-receipts-inventory.sql) (chưa áp dụng lên database dùng chung). `sku_id` chưa có khóa ngoại vì bảng `skus` của Toàn chưa có, sẽ thêm bằng migration riêng. Phần dựa trên **[Giả định]** xem [chuc-nang.md](chuc-nang.md) (mục cuối).

## Trường audit chuẩn (mọi bảng đều có)

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `created_at` | timestamptz NOT NULL DEFAULT now() | Thời điểm tạo |
| `created_by` | uuid NOT NULL FK → `users` | Người tạo |
| `updated_at` | timestamptz NOT NULL DEFAULT now() | Thời điểm sửa gần nhất |
| `updated_by` | uuid NOT NULL FK → `users` | Người sửa gần nhất (mới tạo thì bằng `created_by`) |

Bảng cho **xóa mềm** có thêm `deleted_at` (timestamptz, null) và `deleted_by` (uuid, null, FK → `users`). Truy vấn mặc định loại bản ghi đã xóa.

Quy ước:
- `updated_*` do tầng ứng dụng (hoặc trigger) gán mỗi lần UPDATE, client không được truyền.
- Bảng chỉ thêm (`inventory_movements`) vẫn có đủ 4 cột; `updated_*` luôn bằng `created_*`.
- Thao tác tự động của hệ thống (ví dụ tạo RFID khi hoàn tất phiếu) ghi người dùng đã kích hoạt thao tác.

## Sơ đồ quan hệ

```mermaid
erDiagram
  warehouses ||--o{ receipts : "nhận hàng"
  receipts ||--|{ receipt_lines : "có"
  skus ||--o{ receipt_lines : "nhập"
  skus ||--o{ rfid_tags : "có"
  receipt_lines ||--o{ rfid_tags : "sinh ra"
  label_templates ||--o{ rfid_tags : "gắn cho"
  warehouses ||--o{ rfid_tags : "đang ở"
  warehouses ||--o{ inventory_balances : "tồn"
  skus ||--o{ inventory_balances : "tồn"
  warehouses ||--o{ inventory_movements : "biến động"
  skus ||--o{ inventory_movements : "biến động"
```

Mọi bảng đều có `created_by`/`updated_by` trỏ tới `users` (không vẽ cho gọn).

## Bảng của Hậu

| Chức năng | Bảng |
| --- | --- |
| 9. Quản lý RFID | `rfid_tags` |
| 10. Cấu hình tem | `label_templates` (+ cột `label_template_id` trên `rfid_tags`) |
| 11. Quản lý phiếu nhập | `receipts`, `receipt_lines`, `document_sequences` |
| 12. Cập nhật tồn kho | `inventory_balances`, `inventory_movements` |

### 1. `rfid_tags` — thẻ RFID

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `id` | uuid PK | |
| `epc` | varchar(64) NOT NULL UNIQUE | Mã RFID, duy nhất, không tái sử dụng |
| `sku_id` | uuid NOT NULL FK → `skus` | Không đổi sau khi tạo |
| `status` | varchar(20) NOT NULL | `created`, `in_stock`, `sold`, `lost`, `void` |
| `warehouse_id` | uuid FK → `warehouses`, null | Kho hiện tại, chỉ có khi `in_stock` |
| `receipt_line_id` | uuid FK → `receipt_lines`, null | Dòng phiếu nhập sinh ra RFID |
| `label_template_id` | uuid FK → `label_templates`, null | Mẫu tem đang gắn |
| `stocked_at` | timestamptz, null | Lúc vào kho |
| `void_reason` | varchar(500), null | Bắt buộc khi `void` |
| `created_at`, `created_by`, `updated_at`, `updated_by` | audit chuẩn | |

Chỉ mục: `(sku_id)`, `(warehouse_id, status)`, `(receipt_line_id)`.
Ràng buộc: `warehouse_id` NOT NULL khi `status = 'in_stock'`, null ở các trạng thái khác; `void_reason` NOT NULL khi `status = 'void'`.

### 2. `label_templates` — mẫu tem

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `id` | uuid PK | |
| `code` | varchar(30) NOT NULL | Duy nhất trong số bản ghi chưa xóa |
| `name` | varchar(150) NOT NULL | |
| `description` | varchar(500) NOT NULL DEFAULT '' | |
| `width_mm`, `height_mm` | numeric(6,1) NOT NULL CHECK (> 0) | Kích thước tem |
| `layout` | jsonb NOT NULL | Thành phần hiển thị (tên hàng, SKU, giá, mã vạch/EPC, logo) kèm vị trí `x`, `y`, cỡ chữ |
| `is_default` | boolean NOT NULL DEFAULT false | Mẫu mặc định cho RFID mới (tối đa một mẫu) |
| `active` | boolean NOT NULL DEFAULT true | Mẫu đã gắn RFID thì chỉ ngưng dùng |
| `created_at`, `created_by`, `updated_at`, `updated_by` | audit chuẩn | |
| `deleted_at`, `deleted_by` | xóa mềm | Chỉ xóa được mẫu chưa gắn RFID nào |

### 3. `receipts` — phiếu nhập

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `id` | uuid PK | |
| `code` | varchar(30) NOT NULL | Mã tự sinh, vd `PN-2611-0001`; duy nhất trong số bản ghi chưa xóa |
| `warehouse_id` | uuid NOT NULL FK → `warehouses` | Kho/cửa hàng nhận |
| `supplier_name` | varchar(150) NOT NULL | Nhà cung cấp (chưa có bảng riêng) |
| `receipt_date` | date NOT NULL | Ngày chứng từ |
| `invoice_no` | varchar(50), null | Số hóa đơn / tờ khai |
| `note` | varchar(500) NOT NULL DEFAULT '' | |
| `status` | varchar(20) NOT NULL | `draft`, `completed`, `cancelled` |
| `total_quantity` | integer NOT NULL DEFAULT 0 | Tính từ các dòng |
| `total_amount` | numeric(15,0) NOT NULL DEFAULT 0 | Tính từ các dòng (VND) |
| `completed_at`, `completed_by` | timestamptz / uuid FK → `users`, null | Lúc hoàn tất, nhập kho |
| `cancelled_at`, `cancelled_by` | timestamptz / uuid FK → `users`, null | Lúc hủy |
| `cancel_reason` | varchar(500), null | Bắt buộc khi `cancelled` |
| `created_at`, `created_by`, `updated_at`, `updated_by` | audit chuẩn | |
| `deleted_at`, `deleted_by` | xóa mềm | Chỉ phiếu `draft` |

Chỉ mục: `(warehouse_id, status)`, `(receipt_date)`, `(created_by)`.

### 4. `receipt_lines` — dòng sản phẩm của phiếu

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `id` | uuid PK | |
| `receipt_id` | uuid NOT NULL FK → `receipts` ON DELETE CASCADE | |
| `line_no` | integer NOT NULL | Thứ tự dòng |
| `sku_id` | uuid NOT NULL FK → `skus` | |
| `quantity` | integer NOT NULL CHECK (> 0) | |
| `unit_cost` | numeric(15,0), null CHECK (>= 0) | Giá nhập (VND) |
| `line_amount` | numeric(15,0), null | `quantity × unit_cost` |
| `lot_no` | varchar(50), null | Số lô |
| `expiry_date` | date, null | Hạn dùng |
| `created_at`, `created_by`, `updated_at`, `updated_by` | audit chuẩn | |

Ràng buộc: UNIQUE `(receipt_id, sku_id)`, UNIQUE `(receipt_id, line_no)`.

### 5. `document_sequences` — bộ đếm sinh mã phiếu

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `prefix` | varchar(20) NOT NULL | PK ghép, vd `PN` |
| `period` | varchar(6) NOT NULL | PK ghép, vd `2611` (năm-tháng) |
| `last_number` | integer NOT NULL DEFAULT 0 | Số đã cấp gần nhất; tăng trong cùng giao dịch tạo phiếu để không trùng khi nhiều người tạo cùng lúc |
| `created_at`, `created_by`, `updated_at`, `updated_by` | audit chuẩn | |

### 6. `inventory_balances` — tồn hiện tại

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `warehouse_id` | uuid NOT NULL FK → `warehouses` | PK ghép |
| `sku_id` | uuid NOT NULL FK → `skus` | PK ghép |
| `quantity` | integer NOT NULL CHECK (>= 0) | Tồn không âm |
| `last_movement_at` | timestamptz, null | Lần biến động gần nhất |
| `created_at`, `created_by`, `updated_at`, `updated_by` | audit chuẩn | `updated_*` đổi mỗi lần tồn thay đổi |

### 7. `inventory_movements` — lịch sử biến động tồn

| Cột | Kiểu | Ghi chú |
| --- | --- | --- |
| `id` | uuid PK | |
| `warehouse_id` | uuid NOT NULL FK → `warehouses` | |
| `sku_id` | uuid NOT NULL FK → `skus` | |
| `type` | varchar(20) NOT NULL | Hiện tại `receipt`; dành sẵn `issue`, `transfer`, `adjust` |
| `quantity_change` | integer NOT NULL CHECK (<> 0) | Dương = tăng, âm = giảm |
| `quantity_after` | integer NOT NULL | Tồn sau biến động, tiện đối soát |
| `ref_type` | varchar(30) NOT NULL | Loại chứng từ, vd `receipt` |
| `ref_id` | uuid NOT NULL | Id chứng từ |
| `note` | varchar(500), null | |
| `created_at`, `created_by`, `updated_at`, `updated_by` | audit chuẩn | Bảng chỉ thêm |

Chỉ mục: `(warehouse_id, sku_id, created_at)`, `(ref_type, ref_id)`.
Đối soát: `inventory_balances.quantity` = tổng `quantity_change` theo `(warehouse_id, sku_id)`.

## Bảng liên quan (không phải của Hậu)

| Bảng | Của ai | Hậu dùng để | Trạng thái |
| --- | --- | --- | --- |
| `skus` (và sản phẩm, danh mục, đơn vị tính) | Toàn | RFID thuộc SKU; dòng phiếu chọn SKU; tồn theo SKU; tem lấy tên hàng, giá | **Chưa có**, cần chốt tên bảng, khóa, quan hệ SKU – RFID |
| `warehouses` | Huy | Kho nhận, vị trí RFID, tồn theo kho | Đã có |
| `users` | Huy | Mọi cột audit, người tạo/hoàn tất phiếu | Đã có |
| `user_warehouses` | Huy | Giới hạn người dùng chỉ thao tác kho được gán | Đã có |
| `groups` (cột `permissions`) | Huy | Phân quyền `rfid.*`, `labels.*`, `receipts.*`, `inventory.read` | Đã có, cần thêm mã quyền |
| Bảng kiểm kê, phiên giao ca | Tú | Đọc `inventory_balances` và `rfid_tags.status` | Chưa có |

Lưu ý: các bảng Huy đã tạo (`users`, `warehouses`, `groups`, `shifts`…) hiện **chưa có cột audit**. Nếu cả dự án muốn mọi bảng đều có thì cần một migration riêng bổ sung, thống nhất với Huy.

## Việc cần thống nhất

1. **Toàn:** tên bảng SKU, khóa chính, quan hệ SKU – RFID, định dạng EPC, thời điểm tạo RFID.
2. **Tú:** bộ trạng thái RFID và dữ liệu tồn kiểm kê cần đọc.
3. **Huy:** bổ sung audit cho bảng quản trị hiện có, thêm mã quyền mới.
4. **Cả nhóm:** có làm bảng nhà cung cấp riêng không; số thứ tự file migration.
