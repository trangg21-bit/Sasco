# TÀI LIỆU HƯỚNG DẪN SỬ DỤNG
## PHÂN HỆ KIỂM KÊ & GIAO CA BẰNG CÔNG NGHỆ RFID (SASCO WMS)

---

## 1. TỔNG QUAN & CHUẨN BỊ BAN ĐẦU

Phân hệ **Kiểm kê & Giao ca** giúp nhân viên ca trước và ca sau bàn giao hàng hóa nhanh chóng, minh bạch và chính xác bằng cách quét hàng loạt thẻ RFID gắn trên từng sản phẩm.

### 1.1. Yêu cầu thiết bị & tài khoản
- **Thiết bị:** Máy tính/máy tính bảng hoặc thiết bị cầm tay RFID (Handheld/PDA) có kết nối mạng nội bộ SASCO.
- **Tài khoản:** Đã được cấp quyền truy cập vào phân hệ kiểm kê (`audits.read`, `audits.write`, `audits.close`) và đã được liên kết với Kho/Cửa hàng làm việc.

### 1.2. Chuẩn bị dữ liệu danh mục (Thực hiện trước ca)
1. **Ca làm việc:** Đảm bảo ca làm việc (Ca 1, Ca 2, Ca 3...) đã được tạo tại menu `Quản lý > Ca làm việc` (`/shifts`).
2. **Khu vực kiểm kê:** Nếu cửa hàng chia theo quầy (ví dụ: Quầy Bánh kẹo, Quầy Rượu, Quầy Nước hoa...), hãy tạo các khu vực này tại menu `Quản lý > Kho/cửa hàng` (`/warehouses`).
3. **Phân khu RFID:** Tại menu `Nghiệp vụ > RFID` (`/rfid`), sử dụng tính năng **"Phân khu RFID"** để định vị các mã thẻ đang nằm tại quầy/khu vực tương ứng.

---

## 2. QUY TRÌNH 7 BƯỚC THỰC HIỆN GIAO CA

```mermaid
flowchart LR
    B1["Bước 1: Tạo phiên"] --> B2["Bước 2: Xem tồn đầu & bán"]
    B2 --> B3["Bước 3: Xem tồn dự kiến"]
    B3 --> B4["Bước 4: Quét thực tế RFID"]
    B4 --> B5["Bước 5: Xử lý sai lệch"]
    B5 --> B6["Bước 6: Duyệt điều chỉnh"]
    B6 --> B7["Bước 7: Ký & Đóng phiên"]
```

---

### BƯỚC 1: TẠO MỚI PHIÊN GIAO CA
- **Truy cập:** Menu `Kiểm kê & Giao ca > Quản lý phiên giao ca` (`/inventory-audit/sessions`).
- **Thao tác:**
  1. Bấm nút màu xanh **`+ Tạo phiên giao ca`** ở góc trên bên phải.
  2. Điền các thông tin trong hộp thoại:
     - **Kho / Cửa hàng (*):** Chọn cửa hàng của bạn (ví dụ: *Cửa hàng Miễn thuế T2*).
     - **Khu vực:** Chọn quầy kiểm đếm (ví dụ: *Quầy Bánh Kẹo*) hoặc để trống nếu kiểm toàn bộ kho.
     - **Ca làm việc (*):** Chọn ca hiện tại (ví dụ: *Ca Sáng (06:00 - 14:00)*).
     - **Người nhận ca (*):** Chọn nhân viên ca sau sẽ tiếp nhận bàn giao.
     - **Ghi chú:** Nhập ghi chú bàn giao (nếu có).
  3. Bấm **"Lưu"**. Hệ thống sẽ tạo phiên với mã số duy nhất (ví dụ: `KK-20261113-71A1FDAE`) và tự động chuyển trạng thái thành **Chưa quét**.

---

### BƯỚC 2: TRA CỨU TỒN ĐẦU CA & HÀNG BÁN TRONG CA

Sau khi tạo phiên, thanh menu bên trái sẽ tự động lưu phiên này (tham số `?auditId=...` trên thanh địa chỉ):

1. **Xem Tồn đầu ca (`/inventory-audit/opening`):**
   - Màn hình hiển thị danh sách các SKU được bàn giao vào đầu ca.
   - Nhấp chuột vào bất kỳ dòng sản phẩm nào để xem danh sách chi tiết các mã thẻ RFID (EPC) tương ứng ở bảng bên phải.
   - Bấm **"Xuất danh sách"** để tải file CSV nếu cần lưu trữ đối chiếu.

2. **Xem Hàng bán trong ca (`/inventory-audit/sales`):**
   - Màn hình tự động tổng hợp các hóa đơn bán hàng thành công qua POS trong ca.
   - Bạn sẽ nhìn thấy: Số hóa đơn, giờ thanh toán, quầy thu ngân, nhân viên thu ngân và các mã thẻ EPC cụ thể của từng món hàng đã xuất bán.

---

### BƯỚC 3: XEM TỒN DỰ KIẾN CUỐI CA (`/inventory-audit/expected`)
- **Mục tiêu:** Nắm được chính xác số lượng hàng hóa bắt buộc phải còn lại tại quầy trước khi bắt đầu quét.
- **Công thức:**
  $$\text{Tồn dự kiến} = \text{Tồn đầu ca} - \text{Đã bán qua POS} + \text{Nhập/Trả} - \text{Xuất điều chuyển}$$
- Màn hình hiển thị bảng đối chiếu từng SKU, cột **"Tồn dự kiến"** được in đậm để nhân viên dễ dàng theo dõi.

---

### BƯỚC 4: QUÉT TỒN THỰC TẾ CUỐI CA BẰNG THIẾT BỊ RFID (`/inventory-audit/scan`)

Đây là bước quan trọng nhất để thu thập số lượng thực tế:

1. **Bắt đầu quét:**
   - Bấm nút **"Bắt đầu quét"**.
   - Nhập tên hoặc mã thiết bị cầm tay (mặc định e.g. `HANDHELD-01`).
   - Phiên chuyển sang trạng thái **Đang quét**.
2. **Ghi nhận mã thẻ RFID:**
   - Dùng đầu đọc RFID quét quanh các kệ hàng và quầy trưng bày. Thiết bị sẽ tự động điền danh sách mã thẻ EPC vào ô nhập liệu.
   - Bạn cũng có thể dán danh sách mã thẻ vào ô này (hỗ trợ tối đa 500 mã/lần).
   - Bấm **"Ghi nhận EPC"**. Hệ thống sẽ phân loại tức thời:
     - **Màu xanh lá (Hợp lệ):** Đúng hàng hóa thuộc quầy.
     - **Màu đỏ (EPC lạ):** Thẻ chưa khai báo trong hệ thống.
     - **Màu cam (Sai khu vực):** Hàng hóa của quầy khác mang sang.
     - **Màu xám (Đã bán):** Hàng đã thanh toán tiền nhưng tem vẫn còn tại quầy (cần thu hồi tem ngay).
3. **Hoàn tất lượt quét:**
   - Nhập số lượng đếm tay kiểm chứng (tùy chọn).
   - Bấm **"Hoàn tất quét"**. Hệ thống chuyển trạng thái phiên sang **Đang đối chiếu**.

> [!TIP]
> **Quét lại:** Nếu trong quá trình quét phát hiện góc kệ bị sót hoặc đầu đọc bị ngắt kết nối, bạn có thể bấm **"Quét lại"** để bắt đầu lượt quét mới. Kết quả lượt mới sẽ thay thế cho lượt cũ mà không làm mất lịch sử các lần quét trước.

---

### BƯỚC 5: XỬ LÝ SAI LỆCH & LẬP ĐỀ NGHỊ ĐIỀU CHỈNH (`/inventory-audit/differences`)

Màn hình này tự động liệt kê các mã thẻ EPC bị lệch giữa số dự kiến và số quét thực tế:

1. **Kiểm tra danh sách chênh lệch:**
   - **Thiếu (Missing):** Sổ sách dự kiến có nhưng quét không thấy tại quầy.
   - **Ngoài dự kiến (Unexpected):** Quét thấy tại quầy nhưng sổ sách dự kiến không có.
   - **Sai khu vực (Wrong Location):** Quét thấy hàng thuộc quầy khác.
2. **Giải trình nguyên nhân:**
   - Bấm nút **"Xác nhận nguyên nhân"** tại từng mã thẻ.
   - Chọn mã lý do phù hợp: *Tem hỏng/rơi rớt, Thất thoát chưa thanh toán, Để quên ở quầy khác, Giao dịch POS bị chậm...*
   - Nhập ghi chú giải trình chi tiết và bấm **"Lưu"**.
3. **Đính kèm chứng cứ (nếu có):**
   - Bấm nút **"Chứng cứ"** để nhập số biên bản cảnh báo cổng từ RFID Gate hoặc số hóa đơn POS liên quan.
4. **Lập đề nghị điều chỉnh tồn:**
   - Đối với các mặt hàng xác định mất/hỏng hoặc thừa thực tế, bấm **"Đề nghị điều chỉnh"** để gửi yêu cầu lên Cửa hàng trưởng phê duyệt.
5. **Xác nhận kết quả kiểm đếm:**
   - Sau khi tất cả các dòng chênh lệch đã được giải trình hoặc đề nghị điều chỉnh, bấm nút **"Xác nhận kết quả kiểm đếm"**.
   - Phiên chuyển sang trạng thái **Đã kiểm đếm**.

---

### BƯỚC 6: PHÊ DUYỆT ĐIỀU CHỈNH (DÀNH CHO QUẢN LÝ / CỬA HÀNG TRƯỞNG)
- Người có quyền `audits.approve` (Quản lý cửa hàng) truy cập màn hình **Xử lý sai lệch**.
- Xem danh sách các đề nghị điều chỉnh tại tab hoặc danh sách điều chỉnh:
  - Bấm **"Duyệt & áp dụng"**: Hệ thống tự động ghi sổ biến động kho, trừ/cộng tồn kho và cập nhật trạng thái thẻ RFID ngay lập tức.
  - Bấm **"Từ chối"**: Nếu lý do giải trình chưa thỏa đáng.

---

### BƯỚC 7: KÝ BIÊN BẢN GIAO CA & ĐÓNG PHIÊN (`/inventory-audit/handover`)

1. **Xem bảng tổng hợp số liệu:**
   - Xem tổng số tồn đầu ca, đã bán, dự kiến, thực tế kiểm đếm, số lượng lệch và số lượng sau điều chỉnh.
2. **Ký biên bản điện tử:**
   - **Nhân viên giao ca:** Đăng nhập tài khoản của mình, bấm nút **"Ký xác nhận (Bên giao)"**.
   - **Nhân viên nhận ca:** Đăng nhập tài khoản của mình, bấm nút **"Ký xác nhận (Bên nhận)"**.
3. **Chọn căn cứ chốt tồn bàn giao:**
   - *Theo số dự kiến hệ thống:* Bàn giao theo đúng số sách ban đầu.
   - *Theo số thực tế kiểm đếm:* Bàn giao theo số lượng thực tế đã qua điều chỉnh.
4. **Đóng phiên:**
   - Bấm **"Hoàn tất & Đóng phiên giao ca"**.
   - Phiên chuyển trạng thái **Đã giao ca (Closed)**. Toàn bộ số liệu được đóng băng vĩnh viễn và sẵn sàng trở thành Tồn đầu ca cho phiên tiếp theo.
   - Bấm **"Xuất biên bản"** để tải file CSV lưu trữ hồ sơ ca làm việc.

---

## 3. CÁC TÌNH HUỐNG THƯỜNG GẶP & CÁCH XỬ LÝ (FAQ)

### 1. Tại sao hệ thống báo "Chưa có hàng hóa phù hợp trong phiên này"?
- **Nguyên nhân:** Các thẻ RFID tại quầy chưa được phân bổ vị trí vào quầy đó, hoặc kho này chưa có hàng hóa tồn.
- **Cách xử lý:** Vào menu `Nghiệp vụ > RFID`, chọn các thẻ RFID và bấm nút **"Phân khu RFID"** để gán thẻ vào đúng quầy kiểm kê của bạn.

### 2. Quét phát hiện mã thẻ báo "Đã bán"?
- **Nguyên nhân:** Khách hàng đã thanh toán tại quầy thu ngân POS, nhưng nhân viên thu ngân hoặc nhân viên phục vụ chưa thu hồi tem / để sót hàng hóa tại quầy.
- **Cách xử lý:** Thu hồi sản phẩm hoặc kiểm tra lại với thu ngân ca đó. Hệ thống tự động không cộng dồn thẻ này vào số tồn thực tế.

### 3. Có thể Hủy phiên giao ca được không?
- **Được phép:** Bấm nút **"Hủy phiên"** ở góc trên bên phải khi phiên ở trạng thái *Chưa quét*, *Đang quét* hoặc *Đang đối chiếu*.
- **Không được phép:** Khi phiên đã có **đề nghị điều chỉnh kho được Quản lý duyệt và áp dụng**, hệ thống sẽ khóa nút Hủy nhằm bảo vệ tính toàn vẹn của sổ cái kế toán kho. Lúc này bắt buộc phải hoàn tất quy trình giao ca.

### 4. Đang quét thì súng đọc RFID bị hết pin hoặc mất mạng?
- Dữ liệu các đợt đã bấm **"Ghi nhận EPC"** vẫn được lưu an toàn trên máy chủ.
- Sau khi sạc pin hoặc đổi thiết bị, bạn chỉ cần mở lại màn hình Quét, bấm **"Quét lại"** hoặc tiếp tục quét các đợt tiếp theo.

