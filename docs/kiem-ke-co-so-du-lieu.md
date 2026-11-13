# Cơ sở dữ liệu kiểm kê và giao ca

Migration: [010-inventory-audits.sql](../backend/database/migrations/010-inventory-audits.sql).
Business keys: [inventory-audit.keys.ts](../backend/src/features/inventory-audits/inventory-audit.keys.ts).

Phạm vi tài liệu này: cấu trúc PostgreSQL cho 6 màn kiểm kê. API và giao diện đã triển khai:
xem [Chức năng và hướng dẫn sử dụng](kiem-ke-chuc-nang.md). Kết nối SDK thiết bị/POS/EAS thực tế vẫn cần adapter tương ứng.
Tái sử dụng `users`, `warehouses`, `shifts`, `rfid_tags`, `inventory_balances`, `inventory_movements`, `document_sequences`.
Không tạo dữ liệu demo và không tự chuyển trạng thái RFID hoặc thay đổi tồn khi tạo/lưu phiên.

## Ánh xạ 6 màn

| Màn | Nguồn dữ liệu |
| --- | --- |
| 1. Tồn đầu ca | `inventory_audit_lines.opening_quantity`; `inventory_audit_tags` loại `opening` |
| 2. Hàng bán trong ca | `inventory_audit_movements` loại `sale` và `inventory_audit_movement_tags` |
| 3. Tồn dự kiến | Các thành phần trên `inventory_audit_lines`; EPC loại `expected`; chứng từ snapshot trong `inventory_audit_movements` |
| 4. Quét thực tế | `inventory_audit_scan_runs`, `inventory_audit_scan_reads`; `selected_run_id` xác định kết quả sử dụng |
| 5. Xử lý sai lệch | `inventory_audit_discrepancies`, `inventory_audit_evidence`, `inventory_audit_adjustments` |
| 6. Chốt tồn, giao ca | `inventory_audits`, số `handover_quantity`, EPC loại `handover`, `inventory_audit_events` |

Ba màn đầu là dữ liệu của phiên, không truy vấn tồn hiện tại để thay thế số liệu lịch sử.
Mỗi snapshot EPC ứng với một đơn vị tồn theo đơn vị SKU; chưa hỗ trợ quy đổi thùng/cây/chiếc trong cùng SKU.

## Quan hệ

```mermaid
erDiagram
  warehouses ||--o{ warehouse_areas : contains
  warehouses ||--o{ inventory_audits : scopes
  shifts ||--o{ inventory_audits : identifies
  rfid_tags ||--o| inventory_tag_locations : last_location
  inventory_audits ||--o{ inventory_audit_lines : summarizes
  inventory_audit_lines ||--o{ inventory_audit_tags : snapshots
  inventory_audit_lines ||--o{ inventory_audit_movements : explains
  inventory_audit_movements ||--o{ inventory_audit_movement_tags : identifies
  inventory_audits ||--o{ inventory_audit_scan_runs : recounts
  inventory_audit_scan_runs ||--o{ inventory_audit_scan_reads : records
  inventory_audit_scan_runs ||--o{ inventory_audit_discrepancies : compares
  inventory_audit_discrepancies ||--o{ inventory_audit_evidence : supports
  inventory_audit_discrepancies ||--o{ inventory_audit_adjustments : proposes
  inventory_movements ||--o{ inventory_audit_adjustments : posts
  inventory_audits ||--o{ inventory_audit_events : logs
```

Các bảng mới có `created_at/by`, `updated_at/by`; các cột người dùng tham chiếu `users`.
UUID do ứng dụng cấp. Không xóa mềm chứng từ kiểm kê; hủy bằng trạng thái để giữ lịch sử.
`updated_at` được cập nhật bằng trigger, `updated_by` do backend lấy từ người dùng xác thực.

## Danh mục bảng và trường chính

### 1. `warehouse_areas` — khu vực trong kho/cửa hàng

- `id`, `warehouse_id`, `code`, `name`, `active`.
- Mã khu vực duy nhất trong kho, không phân biệt chữ hoa/thường.
- FK ghép `(warehouse_id, area_id)` ngăn phiên/vị trí tham chiếu khu vực của kho khác.
- `area_id IS NULL` trên phiên nghĩa là kiểm toàn kho/cửa hàng.

### 2. `inventory_tag_locations` — vị trí ghi nhận gần nhất

- Khóa chính `tag_id`; `warehouse_id`, `area_id`, `last_seen_at`, `device_code`.
- Đây là vị trí quan sát gần nhất, không phải bảng quyết định hàng còn tồn hay không.
- Tách khỏi `rfid_tags.warehouse_id` vì constraint hiện có yêu cầu bỏ kho khi RFID chuyển sang đã bán hoặc thất lạc.
- Chỉ cập nhật khi quan sát đáng tin cậy; tầng tích hợp phải tránh ghi đè quan sát mới bằng sự kiện cũ gửi chậm.
- Không backfill vị trí giả cho EPC cũ; phải phân khu thực tế trước khi kiểm một khu vực.

### 3. `inventory_audits` — phiên kiểm kê và biên bản giao ca

| Nhóm | Trường |
| --- | --- |
| Định danh/phạm vi | `id`, `code`, `warehouse_id`, `area_id`, `shift_id`, `business_date` |
| Thời gian nghiệp vụ | `started_at`, `cutoff_at`, `snapshot_at` |
| Nguồn đầu ca | `opening_source`, `previous_audit_id` |
| Kiểm đếm | `status`, `selected_run_id`, `counted_at/by` |
| Bàn giao | `giver_id`, `receiver_id`, `handover_basis`, `giver_confirmed_at`, `receiver_confirmed_at`, `closed_at/by` |
| Hủy | `cancelled_at/by`, `cancel_reason` |

`business_date` là ngày nghiệp vụ theo Asia/Bangkok; `timestamptz` lưu thời điểm tuyệt đối, hỗ trợ ca qua đêm.
Khoảng giao dịch của ca là **[started_at, cutoff_at)**: giao dịch đúng cutoff thuộc ca tiếp theo.
Nguồn đầu ca: `initial_snapshot` cho phiên đầu tiên hoặc `previous_handover` cho phiên kế tiếp.
Phiên trước phải đã đóng, cùng kho/khu vực, `previous.cutoff_at = current.started_at`.
Một phiên đã chốt chỉ có một phiên kế tiếp chưa hủy để tránh phân nhánh bàn giao.

Trạng thái:

```text
draft → counting → reconciling → counted → closed
          ↑            ↓          ↓
          └────────────┘     reconciling
draft/counting/reconciling/counted → cancelled
```

- Phiên mới chỉ được tạo ở `draft`.
- Không đổi phạm vi, ngày ca, nguồn đầu ca hoặc cutoff sau khi tạo; cần hủy và tạo phiên khác.
- Tối đa một phiên đang mở trên cùng phạm vi. Phiên toàn kho không đồng thời với phiên khu vực;
  hai khu vực khác nhau được phép có hai phiên riêng. Trigger khóa hàng kho để serialize việc tạo phiên.
- `counted` xác nhận kết quả kiểm đếm, chưa phải hoàn tất bàn giao.
- `closed`/`cancelled` khóa sửa header và các bảng con nghiệp vụ.

### 4. `inventory_audit_lines` — snapshot theo SKU

- Một dòng duy nhất `(audit_id, sku_id)`.
- Snapshot `sku_code`, `product_name`, `group_name`, `unit_name` giữ nhãn trên biên bản cũ.
- `opening_quantity`, `receipt_quantity`, `return_quantity`, `sold_quantity`, `issue_quantity`, `adjustment_quantity`.
- `expected_quantity` là generated column:
  `opening + receipt + return - sold - issue + adjustment`.
- `actual_quantity` để NULL khi chưa kiểm đếm; 0 là đã kiểm và không còn hàng.
- `difference_quantity` là generated column `actual - expected`, NULL khi chưa kiểm đếm.
- `handover_quantity` là số bàn giao, tách biệt expected và actual.
- `adjustment_quantity` chỉ gồm điều chỉnh có hiệu lực trong ca trước cutoff;
  điều chỉnh do kết quả phiên này nằm ở bảng adjustments, không cộng lại vào expected.
- Tồn dự kiến, thực tế và bàn giao không âm.

### 5. `inventory_audit_tags` — EPC tại từng mốc

- `audit_id`, `sku_id`, `tag_id`, `epc`, `snapshot_kind`, `tag_status`.
- `snapshot_kind`: `opening`, `expected`, `handover`.
- `last_seen_at`, `last_seen_location`, `last_seen_device` lưu thông tin tra cứu tại mốc chụp.
- Unique theo `(audit_id, snapshot_kind, epc)` và tương tự với `tag_id`.
- FK ghép tag/SKU/EPC ngăn gắn nhầm danh tính RFID; không dùng trạng thái hiện tại thay cho trạng thái snapshot.

### 6–7. `inventory_audit_movements` và `inventory_audit_movement_tags`

- Snapshot một dòng SKU của chứng từ đã có hiệu lực; `bucket`: receipt, return, sale, issue, adjustment.
- Nhập/trả lại có `quantity_change > 0`; bán/xuất < 0; điều chỉnh có dấu.
- `effective_at` dùng thời gian nghiệp vụ, không dùng thời gian nhận API thay thế.
- `source_system`, `source_type`, `source_id`, `source_line_id` định danh nguồn và chống nạp trùng trong phiên.
- `document_code`, `operator_name`, `counter_code` phục vụ màn hàng bán và drill-down.
- `movement_id` liên kết sổ tồn nội bộ nếu đã có; không bắt buộc khi nguồn POS chưa tích hợp.
- Bảng con lưu SKU, tag/EPC cho từng dòng biến động. Một EPC có thể xuất hiện trên các chứng từ khác nhau
  (ví dụ bán rồi trả); không đặt unique EPC trên toàn phiên.
- Đây là bản chụp phục vụ đối chiếu, không phải một sổ tồn thứ hai. Nạp snapshot không tự trừ tồn.

### 8–9. `inventory_audit_scan_runs` và `inventory_audit_scan_reads`

- Một phiên có nhiều lượt; `(audit_id, run_no)` duy nhất. Chỉ một lượt `scanning`/`paused` đồng thời.
- Lượt có trạng thái `scanning`, `paused`, `completed`, `discarded`; lưu thiết bị, giờ bắt đầu/kết thúc,
  `manual_count` tùy chọn để so kết quả RFID với đếm tay.
- Phiên chọn một lượt bằng FK ghép, không thể chọn lượt của phiên khác.
- Mỗi lượt chỉ có một dòng/EPC; `read_count`, `first_read_at`, `last_read_at` ghi việc đọc lặp.
- Kết quả chuẩn hóa EPC thành chữ hoa trước INSERT/UPSERT; bảng kiểm tra chuỗi không rỗng, không có khoảng trắng hai đầu.
- `classification`: `valid`, `sold`, `unknown`, `wrong_location`, `invalid_status`.
- Chỉ `valid` được cộng thực tế và phải có trạng thái tem `in_stock`.
- EPC lạ vẫn lưu được, nhưng tag/SKU/trạng thái phải NULL. Hàng đã bán có nhóm riêng.
- Quét bổ sung: UPSERT cùng lượt đang quét. Quét lại toàn bộ: tạo lượt mới và chọn lượt mới;
  không cộng các lượt kiểm toàn bộ với nhau, giữ nguyên lượt cũ để truy vết.
- Nếu cần quét lại một phần, ứng dụng tạo kết quả hợp nhất trong lượt mới và lưu cách hợp nhất vào event/note.

### 10–12. Chênh lệch, chứng cứ và điều chỉnh

`inventory_audit_discrepancies`:

- Một dòng cho `(audit_id, run_id, epc)`; loại `missing`, `unexpected`, `wrong_location`, `unknown`, `invalid_status`.
- `open` → `recount` → `resolved` hoặc `accepted`. `accepted` là xác nhận chênh lệch còn tồn tại,
  không phải đã tự sửa sổ tồn.
- Có `reason_code`, `reason_note`, `resolved_at/by`, snapshot lần cuối đọc được.
- Đóng xử lý cần nguyên nhân và người/thời điểm xác nhận. Nguyên nhân `other` cần mô tả.
- Khi chọn lượt quét mới phải đối chiếu lại; chênh lệch lượt cũ được giữ lịch sử.

`inventory_audit_evidence`:

- Tham chiếu chênh lệch cùng phiên; `source_system`, `source_type`, `source_id`, `occurred_at`.
- Loại chứng cứ: gate_alert, sale, receipt, note. `details` JSON object giữ bản chụp thông tin nguồn.
- Chưa tạo bảng POS/EAS đầy đủ; chứng cứ cổng không tự kết luận thất thoát.

`inventory_audit_adjustments`:

- Đề nghị theo từng EPC, `quantity_change` ±1; pending → approved/rejected → applied.
- Tối đa một đề nghị chưa bị từ chối cho mỗi chênh lệch.
- Duyệt phải có `reviewed_at/by`; áp dụng phải có `applied_at/by` và `movement_id`.
- Có thể gom nhiều EPC cùng SKU vào một bút toán tồn; lúc chốt, tổng đề nghị phải khớp quantity_change của bút toán.
- Bút toán phải cùng kho/SKU, loại `adjust`, `ref_type = inventory_audit`, `ref_id = audit.id`.
- Thiếu dùng -1, thừa hợp lệ dùng +1. Không điều chỉnh từ EPC chưa xác định hoặc chênh lệch lượt cũ.
- DB không tự thực hiện approval workflow, không tự ghi sổ tồn hay chuyển RFID khi INSERT đề nghị.

### 13. `inventory_audit_events` — lịch sử chỉ thêm

- `audit_id`, `event_type`, `details`, thời điểm/người tạo.
- Ghi tạo phiên, chụp dữ liệu, quét, đối chiếu, xử lý chênh lệch, duyệt/áp dụng điều chỉnh, chốt/hủy.
- Trigger cấm UPDATE/DELETE. Cho phép INSERT event sau khi header đã đóng để ghi event chốt trong cùng transaction.
- Ứng dụng phải ghi event trong cùng transaction với thao tác; DB chưa tự sinh toàn bộ event.

## Chốt tồn và chính sách bàn giao

Schema hỗ trợ hai lựa chọn, **chưa mặc định chọn thay nghiệp vụ**:

| handover_basis | Tồn bàn giao | Điều kiện |
| --- | --- | --- |
| system | Bằng expected | Ghi nhận/chấp nhận chênh lệch; không có điều chỉnh đã áp dụng của phiên |
| adjusted_actual | Bằng actual | Bằng expected cộng các điều chỉnh đã áp dụng, có liên kết bút toán hợp lệ |

Ví dụ expected 24, actual 22: có thể bàn giao theo sổ 24 và giữ hồ sơ thiếu,
hoặc bàn giao 22 sau khi duyệt và áp dụng -2. Không được chỉ gán 22 rồi bỏ qua điều chỉnh.
Ca kế tiếp lấy đúng EPC và số bàn giao, không lấy số actual một cách mặc định.

Trigger chốt kiểm tra: lượt quét đã hoàn tất; số người/thời điểm xác nhận đầy đủ;
không còn chênh lệch chưa xử lý của lượt được chọn; không còn đề nghị pending/approved;
các tổng biến động khớp snapshot và cutoff; tổng theo SKU khớp EPC;
EPC thiếu/thừa/ngoại lệ đều có hồ sơ xử lý; EPC bàn giao đúng chính sách;
EPC đầu ca kế tiếp khớp biên bản trước. Phiên kiểm kho rỗng vẫn có thể chốt với snapshot/lượt quét rỗng hợp lệ.

## Trách nhiệm tầng API khi triển khai tiếp

1. Kiểm tra quyền và kho được gán; tách người duyệt/chốt theo phân quyền. FK người dùng không thay thế kiểm tra quyền.
2. Khóa phiên bằng `FOR UPDATE`, dùng transaction cho chụp số liệu, chọn lượt, đối chiếu và chốt.
3. Chụp đầu ca và biến động từ nguồn đáng tin cậy; chỉ đơn thành công, phiếu nhập hoàn tất và điều chỉnh có hiệu lực.
   Không nạp một giao dịch hai lần từ cả POS và sổ nội bộ.
4. Giới hạn phân khu bằng dữ liệu vị trí đáng tin cậy; EPC chưa phân khu phải được xử lý rõ trước kiểm khu vực.
5. Đồng bộ SKU/nhãn và EPC snapshot; lập chênh lệch bằng phép so tập EPC, không chỉ so số lượng SKU.
6. Chỉ nhận dữ liệu đầu đọc khi lượt đang quét, gộp EPC trùng bằng UPSERT; không cho client tự gán classification hoặc số đếm.
7. Quy định tạm dừng giao dịch lúc quét cho POC, hoặc quy đổi kết quả về cutoff. Schema chưa tự xử lý việc bán trong lúc quét.
8. Áp dụng điều chỉnh phải đồng thời cập nhật sổ tồn, balances, RFID và trạng thái đề nghị; DB kiểm liên kết khi chốt
   nhưng không thay thế transaction ghi sổ. Theo constraint RFID cũ, `lost` không giữ warehouse_id.
9. Chỉ đóng phiên sau khi nguồn POS đã đồng bộ đủ đến cutoff; timestamp snapshot không tự chứng minh dữ liệu đầy đủ.
10. Xuất Excel từ dữ liệu phiên và filter; không cần bảng file export cho POC.

## Tương thích migration và kiểm thử

- Dùng số 007 vì DB dùng chung đã có lịch sử 004–006 từ các checkout khác.
- Không sửa migration đã áp dụng; runner giữ nguyên lịch sử remote không có file local.
- Checkout hiện chưa có migration SKU. Các uuid SKU mới chưa thêm FK trực tiếp đến `skus` để chạy được
  trên DB chỉ có migration local; các chi tiết RFID vẫn có FK ghép đúng SKU/EPC.
  Khi đồng bộ migration SKU, bổ sung FK trực tiếp cho lines/movements/reads/discrepancies bằng migration mới.
- Không sửa/xóa bảng dữ liệu cũ; chỉ thêm unique constraint danh tính tag và các bảng mới.
- Kiểm thử `backend/test/inventory-audits.integration.cjs` chạy trong transaction rollback, không để lại fixtures;
  khi migration chưa áp dụng, thử DDL trong chính transaction kiểm thử.
- Chạy `npm run db:migrate` ở root; kiểm thử bằng `npm --prefix backend run test:integration`.
  Nếu máy thiếu npm nhưng có Node, chạy tương đương `node backend/scripts/migrate.cjs`;
  build test bằng TypeScript như script `test:integration` trước khi gọi `node --test`.
