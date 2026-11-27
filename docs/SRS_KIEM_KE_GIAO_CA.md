# TÀI LIỆU ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS)
## PHÂN HỆ KIỂM KÊ & GIAO CA BẰNG CÔNG NGHỆ RFID (SASCO WMS)

---

## 1. GIỚI THIỆU & MỤC TIÊU HỆ THỐNG

### 1.1. Bối cảnh
Tại hệ thống cửa hàng miễn thuế (Duty Free), phòng chờ thương gia và quầy bán lẻ của SASCO tại Cảng hàng không Quốc tế Tân Sơn Nhất, việc quản lý và kiểm đếm hàng tồn kho theo từng ca làm việc là nghiệp vụ tối quan trọng. Hàng hóa có giá trị cao (rượu ngoại, nước hoa, mỹ phẩm, socola, bánh kẹo, đồ lưu niệm), đòi hỏi sự chính xác tuyệt đối, tốc độ giao ca nhanh chóng để không gián đoạn phục vụ hành khách chuyến bay.

### 1.2. Mục tiêu phân hệ
Phân hệ **Kiểm kê & Giao ca (RFID Inventory Audit & Shift Handover)** số hóa toàn diện quy trình giao nhận ca thông qua công nghệ nhận dạng tần số sóng vô tuyến (RFID):
- **Tốc độ:** Rút ngắn thời gian kiểm đếm từ 30–45 phút xuống dưới 3–5 phút thông qua việc đọc hàng loạt (bulk scan) mã thẻ RFID (EPC) bằng thiết bị cầm tay (Handheld/PDA).
- **Chính xác theo đơn chiếc:** Quản lý hàng hóa tới từng cá thể (item-level serialization), không chỉ kiểm tra số lượng SKU mà định danh chính xác từng sản phẩm thông qua EPC duy nhất.
- **Minh bạch trách nhiệm:** Tự động đối chiếu biến động bán hàng POS, nhập/xuất kho phát sinh trong ca; hỗ trợ ký số/xác nhận điện tử hai chiều (Người giao - Người nhận).
- **Audit Trail toàn diện:** Ghi nhận nhật ký sự kiện bất biến (Event Log) cho toàn bộ chu trình phiên giao ca.

---

## 2. PHẠM VI HỆ THỐNG & ĐỐI TƯỢNG NGƯỜI DÙNG

### 2.1. Ma trận phân quyền (Actor & Permissions)
Hệ thống áp dụng cơ chế kiểm soát truy cập dựa trên vai trò (RBAC) kết hợp phạm vi kho/cửa hàng được phân công:

| Mã quyền (`Permission`) | Vai trò áp dụng | Mô tả phạm vi quyền hạn |
| :--- | :--- | :--- |
| `audits.read` | Mọi nhân viên trong ca, Cửa hàng trưởng, Kiểm toán nội bộ | Xem danh sách phiên, tra cứu chi tiết tồn đầu ca, hàng bán, tồn dự kiến, kết quả quét, chênh lệch và xuất báo cáo CSV. |
| `audits.write` | Nhân viên giao ca, Nhân viên nhận ca | Tạo mới phiên, khởi tạo lượt quét RFID, ghi nhận dữ liệu EPC quét thực tế, ghi nhận nguyên nhân chênh lệch, đính kèm chứng cứ, lập đề nghị điều chỉnh tồn, xác nhận kiểm đếm, hủy phiên. |
| `audits.approve` | Cửa hàng trưởng, Quản lý kho, Giám sát ca | Xem xét, Phê duyệt & Áp dụng hoặc Từ chối các đề nghị điều chỉnh tồn kho phát sinh từ chênh lệch kiểm kê. |
| `audits.close` | Nhân viên giao ca (Bên giao) & Nhân viên nhận ca (Bên nhận) | Ký xác nhận vai trò bàn giao của chính mình; chốt căn cứ tồn và đóng phiên kiểm kê. |
| `audits.integrate` | Hệ thống tích hợp (POS, RFID Gate, Background Worker) | Đồng bộ dữ liệu hóa đơn bán hàng, phiếu xuất nhập kho tự động vào phiên giao ca. |

### 2.2. Quy tắc giới hạn phạm vi truy cập dữ liệu
- Người dùng chỉ được thao tác trên các phiên giao ca thuộc Kho/Cửa hàng mà tài khoản của họ được liên kết (`user_warehouses`).
- Nhân viên nhận ca (`receiver_id`) bắt buộc phải là người dùng đang hoạt động và đã được gán quyền tại kho tương ứng.
- Chỉ người được chỉ định là Người giao (`giver_id`) mới được ký xác nhận vai trò Bên giao; chỉ Người nhận (`receiver_id`) mới được ký xác nhận vai trò Bên nhận.

---

## 3. KIẾN TRÚC DỮ LIỆU & QUAN HỆ THỰC THỂ (ERD)

### 3.1. Sơ đồ thực thể logic

```mermaid
erDiagram
    warehouses ||--o{ warehouse_areas : "chứa"
    warehouses ||--o{ inventory_audits : "thuộc kho"
    warehouse_areas ||--o{ inventory_audits : "thuộc phân khu"
    shifts ||--o{ inventory_audits : "thuộc ca"
    users ||--o{ inventory_audits : "giver / receiver"
    
    inventory_audits ||--o{ inventory_audit_lines : "chứa các SKU"
    inventory_audits ||--o{ inventory_audit_tags : "chụp danh sách EPC"
    inventory_audits ||--o{ inventory_audit_movements : "chứa biến động trong ca"
    inventory_audit_movements ||--o{ inventory_audit_movement_tags : "chi tiết EPC đã bán"
    
    inventory_audits ||--o{ inventory_audit_scan_runs : "có các lượt quét"
    inventory_audit_scan_runs ||--o{ inventory_audit_scan_reads : "đọc các EPC"
    
    inventory_audits ||--o{ inventory_audit_discrepancies : "phát hiện sai lệch"
    inventory_audit_discrepancies ||--o{ inventory_audit_evidence : "chứng cứ đính kèm"
    inventory_audit_discrepancies ||--o{ inventory_audit_adjustments : "đề nghị điều chỉnh"
    
    inventory_audits ||--o{ inventory_audit_events : "nhật ký sự kiện"
```

### 3.2. Chi tiết các bảng dữ liệu chuyên biệt (`sasco.*`)

1. **`inventory_audits` (Phiên giao ca):**
   - Khóa chính: `id` (UUID).
   - Mã phiên: `code` (e.g. `KK-20261113-71A1FDAE`).
   - Khóa ngoại: `warehouse_id`, `area_id` (NULL nếu kiểm toàn kho), `shift_id`, `giver_id`, `receiver_id`, `previous_audit_id`.
   - Trạng thái: `status` (`draft`, `counting`, `reconciling`, `counted`, `closed`, `cancelled`).
   - Mốc thời gian: `started_at`, `cutoff_at`, `snapshot_at`, `counted_at`, `closed_at`, `giver_confirmed_at`, `receiver_confirmed_at`.
   - Căn cứ bàn giao: `handover_basis` (`system` - theo sổ sách hoặc `adjusted_actual` - theo thực tế sau điều chỉnh).

2. **`inventory_audit_lines` (Tổng hợp mặt hàng trong phiên):**
   - Lưu trữ số liệu SKU tại phiên: `opening_quantity`, `receipt_quantity`, `return_quantity`, `sold_quantity`, `issue_quantity`, `adjustment_quantity`, `expected_quantity` (tồn dự kiến = đầu + nhập + trả - bán - xuất ± điều chỉnh), `actual_quantity` (số lượng quét thực tế), `handover_quantity` (số chốt bàn giao).

3. **`inventory_audit_tags` (Danh sách EPC đóng băng theo snapshot):**
   - Lưu snapshot EPC: `snapshot_kind` (`opening` - đầu ca, `expected` - dự kiến cuối ca, `handover` - bàn giao ca).

4. **`inventory_audit_movements` & `movement_tags` (Biến động trong ca):**
   - Ghi nhận hóa đơn bán hàng POS (`bucket = 'sale'`), phiếu nhập kho (`receipt`), phiếu điều chuyển xuất (`issue`). Liên kết chi tiết các thẻ EPC cụ thể của từng hóa đơn.

5. **`inventory_audit_scan_runs` & `scan_reads` (Lượt quét thực tế):**
   - `scan_runs`: Quản lý các lần quét (lần 1, quét lại lần 2...).
   - `scan_reads`: Lưu từng EPC được đầu đọc RFID ghi nhận, phân loại ngay lập tức (`valid` - hợp lệ, `sold` - đã bán, `unknown` - EPC lạ ngoài hệ thống, `wrong_location` - sai khu vực, `invalid_status` - tem lỗi/mất).

6. **`inventory_audit_discrepancies` (Chênh lệch kiểm kê):**
   - Ghi nhận mã EPC bị lệch: `kind` (`missing` - thiếu, `unexpected` - thừa ngoài dự kiến, `wrong_location`, `unknown`).
   - Trạng thái xử lý: `status` (`open` - chưa xử lý, `recount` - cần quét lại, `accepted` - xác nhận nguyên nhân, `resolved` - đã giải quyết).

7. **`inventory_audit_adjustments` (Đề nghị điều chỉnh tồn):**
   - Lập phiếu điều chỉnh kho gắn liền với sai lệch: `quantity_change` (+1 hoặc -1), lý do `reason`, trạng thái phê duyệt (`pending`, `approved`, `rejected`, `applied`).

8. **`inventory_audit_events` (Nhật ký hành động):**
   - Lưu trữ vết toàn bộ thao tác: Tạo phiên, bắt đầu quét, hoàn thành quét, đối chiếu, giải trình sai lệch, ký bàn giao, đóng phiên, hủy phiên.

---

## 4. ĐẶC TẢ CHI TIẾT CÁC MÀN HÌNH CHỨC NĂNG

### Màn hình 0: Quản lý phiên giao ca (`/inventory-audit/sessions`)
- **Mục tiêu:** Quản lý danh mục lịch sử các phiên giao ca, tìm kiếm, lọc theo kho/trạng thái và tạo phiên mới.
- **Tính năng chính:**
  1. **Tạo mới phiên giao ca (`CreateAuditDialog`):**
     - Cho phép chọn: Kho/Cửa hàng (*), Phân khu kiểm kê (tùy chọn), Ca làm việc (*), Người nhận ca (*), Ghi chú.
     - Kiểm tra điều kiện: Kho không được có phiên nào đang mở (chưa `closed` hoặc `cancelled`).
     - Hệ thống tự động snapshot số dư tồn kho và các thẻ RFID đang ở trạng thái `in_stock` tại thời điểm tạo.
  2. **Bảng danh sách lịch sử phiên:**
     - Cột: Mã phiên, Kho/Cửa hàng, Khu vực, Ca làm việc, Thời điểm chốt, Người giao ca, Người nhận ca, Trạng thái.
     - Lọc theo từ khóa, lọc theo Kho, lọc theo Trạng thái phiên (`Chưa quét`, `Đang quét`, `Đang đối chiếu`, `Đã kiểm đếm`, `Đã giao ca`, `Đã hủy`).
  3. **Sidebar xem chi tiết phiên (`SessionDetailSidebar`):**
     - Hiển thị thông tin tổng hợp số lượng (Đầu ca, Đã bán, Dự kiến, Thực tế, Chênh lệch).
     - Timeline nhật ký sự kiện (`events`).
     - Nút điều hướng nhanh: "Mở tồn đầu ca" để đi vào chu trình kiểm đếm.

---

### Màn hình 1: Tồn đầu ca (`/inventory-audit/opening`)
- **Mục tiêu:** Tra cứu danh mục và danh sách mã thẻ EPC hàng hóa được bàn giao tại thời điểm bắt đầu ca.
- **Đặc tả logic:**
  - Nếu là **phiên khởi tạo đầu tiên**: Tồn đầu ca = Tồn thực tế snapshot tại kho/phân khu.
  - Nếu là **phiên kế thừa**: Tồn đầu ca = Tồn bàn giao (`handover`) của phiên ca trước liền kề.
- **Tính năng UI:**
  - Thẻ tóm tắt chỉ số KPI: Tổng số lượng tồn đầu ca.
  - Bộ lọc: Tìm theo SKU, tên hàng hoặc mã thẻ EPC; Lọc theo Nhóm hàng.
  - Nút **"Xuất danh sách"**: Xuất file CSV danh mục tồn đầu ca (hỗ trợ tiếng Việt UTF-8 BOM mở bằng Microsoft Excel).
  - Bảng dữ liệu: Bấm vào dòng hàng hóa sẽ mở bảng bên cạnh hiển thị đầy đủ danh sách mã EPC đóng băng của SKU đó.

---

### Màn hình 2: Hàng bán trong ca (`/inventory-audit/sales`)
- **Mục tiêu:** Liệt kê minh bạch toàn bộ các giao dịch xuất bán hàng hóa thành công qua hệ thống POS phát sinh trong khoảng thời gian của ca.
- **Đặc tả logic:**
  - Chỉ bao gồm các giao dịch có trạng thái thành công và có thời điểm hiệu lực trước mốc chốt kiểm kê (`cutoff_at`).
  - Mỗi hóa đơn bán hàng hiển thị: Mã hóa đơn POS (`documentCode`), Quầy bán (`counterCode`), Thu ngân (`operatorName`), Thời điểm thanh toán (`effectiveAt`), SKU, Tên hàng, Số lượng bán, và danh sách mã thẻ EPC đã bán.
- **Tính năng UI:**
  - Tìm kiếm theo mã hóa đơn, mã SKU, tên hàng hoặc mã thẻ EPC.
  - Nút **"Xuất hàng bán"**: Xuất báo cáo CSV giao dịch bán hàng trong ca.

---

### Màn hình 3: Tồn dự kiến cuối ca (`/inventory-audit/expected`)
- **Mục tiêu:** Xác định số lượng hàng hóa và tập hợp mã thẻ EPC chuẩn mực bắt buộc phải còn lại tại quầy trước khi tiến hành quét thực tế.
- **Công thức tính toán:**
  $$\text{Tồn dự kiến} = \text{Tồn đầu ca} + \text{Nhập trong ca} + \text{Khách trả lại} - \text{Đã bán qua POS} - \text{Xuất điều chuyển} \pm \text{Điều chỉnh kho đã duyệt}$$
- **Tính năng UI:**
  - Bảng tổng hợp cân đối: Cột Đầu ca, Nhập, Trả lại, Đã bán, Xuất, Điều chỉnh, Tồn dự kiến (in đậm).
  - Xem chi tiết danh sách EPC dự kiến khi nhấp chuột vào dòng hàng.
  - Xuất báo cáo CSV số liệu dự kiến.

---

### Màn hình 4: Quét tồn thực tế cuối ca (`/inventory-audit/scan`)
- **Mục tiêu:** Thu thập dữ liệu mã thẻ RFID thực tế hiện diện tại quầy/kho bằng thiết bị đọc RFID và phân loại tức thời.
- **Đặc tả luồng hoạt động:**
  1. Người dùng bấm **"Bắt đầu quét"** $\rightarrow$ Hệ thống chuyển trạng thái phiên thành `Đang quét` (`counting`), tạo một `scan_run` mới.
  2. Thu thập dữ liệu: Nhận mã EPC từ đầu đọc RFID (hỗ trợ nhập theo luồng bàn phím ảo hoặc dán hàng loạt danh sách EPC, tối đa 500 mã/lần).
  3. Bấm **"Ghi nhận EPC"**: Backend phân loại tự động từng mã thẻ:
     - `Hợp lệ (Valid)`: EPC tồn tại trong danh sách dự kiến của quầy.
     - `Đã bán (Sold)`: EPC đã bán qua POS nhưng vẫn nằm trong quầy (cảnh báo thu hồi tem).
     - `Sai khu vực (Wrong Location)`: EPC thuộc kho nhưng được phân bổ ở khu vực khác.
     - `EPC lạ (Unknown)`: EPC không có trong danh mục sản phẩm của hệ thống.
     - `Trạng thái không hợp lệ (Invalid Status)`: Thẻ đã báo mất, hủy hoặc hỏng.
  4. Cơ chế chống trùng (Deduplication): Quét 1 thẻ nhiều lần chỉ tăng số lần đọc (`read_count`), không làm tăng số lượng tồn.
  5. Người dùng bấm **"Hoàn tất quét"** (kèm nhập số lượng đếm tay kiểm chứng tùy chọn) $\rightarrow$ Hệ thống chuyển sang trạng thái `Đang đối chiếu` (`reconciling`).
  6. Cho phép **"Quét lại"**: Tạo lượt quét mới, kết quả mới sẽ thay thế lượt quét cũ mà vẫn lưu vết toàn bộ lịch sử các lượt quét trước.

---

### Màn hình 5: Xử lý sai lệch (`/inventory-audit/differences`)
- **Mục tiêu:** Tự động phát hiện và cung cấp công cụ đối soát, giải trình nguyên nhân cho các mã hàng chênh lệch giữa Tồn dự kiến và Quét thực tế.
- **Phân loại sai lệch:**
  - **Thiếu (Missing):** Có trong danh sách dự kiến nhưng không quét thấy.
  - **Thừa / Ngoài dự kiến (Unexpected):** Quét thấy tại quầy nhưng không có trong danh sách dự kiến.
  - **Sai khu vực (Wrong Location):** Quét thấy hàng thuộc quầy/khu vực khác.
- **Tính năng xử lý chênh lệch:**
  1. **Xác nhận nguyên nhân (`Resolve`):** Chọn mã lý do (Tem hỏng/rơi rớt, Bỏ quên ở quầy khác, Thất thoát chưa thanh toán, Giao dịch trễ...) kèm ghi chú giải trình.
  2. **Đính kèm chứng cứ (`Evidence`):** Nhập mã đối chiếu từ hệ thống ngoài (Mã cảnh báo cổng từ RFID Gate, Mã hóa đơn POS, Mã phiếu nhập...).
  3. **Lập đề nghị điều chỉnh tồn (`Request Adjustment`):** Dành cho các EPC thiếu (giảm 1) hoặc thừa (tăng 1) đã xác định rõ nguyên nhân.
  4. **Phê duyệt điều chỉnh (`Review Adjustment` - Quyền Quản lý):** Bấm "Duyệt & Áp dụng" (hệ thống tự động ghi sổ cái `ledger`, cập nhật số dư tồn kho `balances` và trạng thái thẻ RFID trong 1 transaction an toàn) hoặc "Từ chối".
  5. **Xác nhận kết quả kiểm đếm (`Confirm Count`):** Khi toàn bộ sai lệch đã được xử lý hoặc chấp nhận $\rightarrow$ Chuyển trạng thái phiên thành `Đã kiểm đếm` (`counted`).

---

### Màn hình 6: Chốt tồn & giao ca (`/inventory-audit/handover`)
- **Mục tiêu:** Ký biên bản bàn giao điện tử hai chiều và đóng phiên kiểm kê.
- **Điều kiện tiên quyết:**
  - Phiên phải ở trạng thái `Đã kiểm đếm` (`counted`).
  - Không còn đề nghị điều chỉnh nào ở trạng thái chờ duyệt.
- **Đặc tả nghiệp vụ bàn giao:**
  1. **Ký xác nhận bên giao:** Nhân viên giao ca đăng nhập tài khoản và bấm "Ký xác nhận (Bên giao)".
  2. **Ký xác nhận bên nhận:** Nhân viên nhận ca đăng nhập tài khoản và bấm "Ký xác nhận (Bên nhận)".
  3. **Lựa chọn căn cứ chốt tồn (`Handover Basis`):**
     - *Theo số dự kiến sổ sách (`system`):* Lấy danh sách EPC dự kiến ban đầu làm số tồn bàn giao sang ca sau.
     - *Theo số thực tế kiểm đếm (`adjusted_actual`):* Lấy danh sách EPC quét thực tế (đã điều chỉnh) làm căn cứ bàn giao.
  4. **Hoàn tất & Đóng phiên giao ca (`Close Audit`):**
     - Đóng băng toàn bộ biên bản bàn giao, khóa vĩnh viễn quyền chỉnh sửa.
     - Phiên chuyển trạng thái `Đã giao ca` (`closed`).
     - Danh sách thẻ EPC bàn giao tại phiên này trở thành **Tồn đầu ca** cho phiên giao ca tiếp theo của quầy/khu vực.
  5. **Xuất biên bản bàn giao:** Hỗ trợ xuất file CSV chi tiết biên bản bàn giao có đầy đủ chữ ký điện tử và mốc thời gian.

---

## 5. YÊU CẦU PHI CHỨC NĂNG & AN TOÀN HỆ THỐNG

1. **Hiệu năng xử lý:**
   - Hỗ trợ tải dữ liệu theo lô (Batch Processing): Tiếp nhận và xử lý đến 500 mã EPC/lần gửi từ thiết bị cầm tay với thời gian phản hồi dưới 1 giây.
   - Cơ chế Transaction Isolation Level `REPEATABLE READ`: Đảm bảo snapshot dữ liệu đóng băng không bị xung đột dữ liệu khi có nhiều giao dịch bán hàng đồng thời.
2. **Kiểm soát toàn vẹn (Integrity Constraints):**
   - Không cho phép hủy hoặc quét lại phiên sau khi đã có điều chỉnh tồn kho được phê duyệt và áp dụng.
   - Không cho phép chỉnh sửa danh sách phân khu khi kho đang có phiên kiểm kê mở.
3. **Bảo mật & Nhật ký vết (Audit Logging):**
   - Mọi thay đổi trạng thái, thao tác quét, duyệt điều chỉnh, ký nhận đều được ghi vào bảng `inventory_audit_events` kèm User ID, thời gian chính xác tới millisecond và payload chi tiết.
   - Cookie xác thực `HttpOnly`, `SameSite=Lax`, kiểm tra `OriginGuard` và `SessionGuard` trên 100% API endpoints.

