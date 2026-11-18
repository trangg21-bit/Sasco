# Kế hoạch thực hiện phân hệ Bán hàng miễn thuế và Thanh toán

## 1. Mục tiêu và phạm vi

Bổ sung phân hệ **Bán hàng miễn thuế** ngay trong ứng dụng SASCO theo yêu cầu KB3 (bước 3.1–3.8). Giai đoạn đầu hỗ trợ luồng quét EPC, thanh toán QR/thẻ và biểu mẫu biên lai/hóa đơn giả lập; tích hợp đầu đọc RFID vật lý, ví/cổng thanh toán thật và hóa đơn điện tử được thực hiện sau.

Trong phạm vi: tiếp nhận khách, đọc/nhập giấy tờ, VND, nhận EPC, kiểm tra điều kiện mua, tạo đơn, thanh toán, xử lý thành công/thất bại/thử lại/hủy, lưu giao dịch, cập nhật RFID/tồn sau thanh toán thành công, và xem/in biểu mẫu giả lập.

Ngoài phạm vi: báo cáo bán hàng, đối soát, trả hàng, hoàn tiền và quản trị bán hàng ngoài kịch bản.

## 2. Màn hình và thành phần

| Màn hình / thành phần | Chức năng |
|---|---|
| **POS bán hàng miễn thuế** | Màn hình chính cho các bước 3.1–3.5: tiếp nhận khách, giấy tờ, quét EPC, kiểm tra mua, đơn hàng |
| **Thanh toán trên POS** | Chọn QR hoặc thẻ; QR hiển thị ngay trên POS |
| **Form giả lập thanh toán** | Mô phỏng kết quả thành công/thất bại cho QR và thẻ |
| **Form biên lai/hóa đơn giả lập** | Xem trước/in sau khi thanh toán thành công; có dòng “GIẢ LẬP – KHÔNG CÓ GIÁ TRỊ THANH TOÁN” |

Thu ngân thao tác trên ứng dụng SASCO; không cần một phần mềm/máy POS thứ hai. Đầu đọc RFID là thiết bị ngoại vi, tích hợp ở giai đoạn sau.

### Nội dung hiển thị trên giao diện

- Tên menu và tiêu đề trang: **Bán hàng miễn thuế**.
- Mô tả dưới tiêu đề: **Tạo đơn, quét sản phẩm và thanh toán cho khách xuất cảnh, quá cảnh.**
- Không đưa mã KB3, số bước quy trình, hoặc nhãn “POC”/“demo” vào tiêu đề hay mô tả trang.
- Các helper nạp dữ liệu và kết quả thanh toán thử chỉ xuất hiện trong chế độ demo/kiểm thử; không làm thành nội dung chính của trang bán hàng.

## 3. Giai đoạn 1 — Chốt nghiệp vụ và dữ liệu

### Công việc

- Chốt trường thông tin khách và chuyến bay cần lưu, cách đối chiếu họ tên, kiểm tra hạn hộ chiếu, xác định loại khách và tính tuổi.
- Chốt hạn mức khách nhập cảnh và nhóm hàng áp dụng điều kiện tuổi.
- Chốt quy tắc EPC: phải được khai báo trong SASCO, chưa bán, đang tồn tại tại đúng cửa hàng.
- Chốt trạng thái đơn, lần thử thanh toán, thử lại, hủy và thời điểm ghi nhận bán thành công.
- Chốt thông tin khách nào cần lưu lâu dài; giới hạn người được xem và thời hạn lưu dữ liệu hộ chiếu.
- Giữ giao dịch POS hoạt động trong ca có phiên kiểm kê mở; cập nhật phần tồn dự kiến của đúng ca mà không thay đổi snapshot đầu ca (xem mục 8).

### Đầu ra

- Đặc tả luồng nghiệp vụ và trạng thái đơn/thanh toán.
- Danh sách trường dữ liệu, quy tắc kiểm tra và thông báo lỗi.
- Tiêu chí nghiệm thu theo các bước 3.1–3.8.

## 4. Giai đoạn 2 — Mô hình dữ liệu đơn hàng và giá bán

### 4.1 Đơn hàng POS

Hiện `inventory_source_events` phục vụ đồng bộ biến động kho/kiểm kê; nó không lưu đầy đủ hồ sơ đơn hàng bán lẻ. Bổ sung schema nghiệp vụ POS, dự kiến:

| Bảng | Dữ liệu chính |
|---|---|
| `sales_orders` | Mã đơn, cửa hàng, thu ngân, trạng thái, tiền tệ VND, tổng tiền, thời điểm thanh toán; thông tin khách/chuyến bay tối thiểu đã chốt |
| `sales_order_lines` | SKU và bản chụp tên/mã hàng, số lượng, đơn giá tại thời điểm bán, thành tiền |
| `sales_order_line_tags` | Quan hệ EPC với dòng hàng để truy vết từng sản phẩm vật lý |
| `sales_payment_attempts` | Phương thức, số tiền, trạng thái từng lần thử, mã tham chiếu giả lập, thời điểm và lý do thất bại |

Trạng thái đơn dự kiến: Nháp/Chờ thanh toán → Đã thanh toán; đơn có thể chuyển sang Đã hủy khi chưa thanh toán thành công. Mỗi lần thử thanh toán được lưu riêng để thể hiện thất bại rồi thử lại.

Migration `023-pos-sales-orders.sql` là phù hợp vì migration hiện tại mới nhất là `022-camera-credentials.sql`. Cần giữ `sales_orders` làm hồ sơ đơn nghiệp vụ và `inventory_source_events` làm bản ghi tích hợp/kho; không dùng một bảng thay cho bảng kia.

Không lưu đầy đủ số thẻ thanh toán. Trong môi trường mô phỏng, số thẻ kiểm thử chỉ dùng tức thời để quyết định kết quả; chỉ lưu mã tham chiếu/kết quả và thông tin tối thiểu cần truy vết. Với số hộ chiếu, chỉ lưu trường thực sự cần cho nghiệp vụ và áp dụng quyền truy cập phù hợp.

### 4.2 Giá bán SKU

Backend hiện chưa có giá bán trên SKU/Product; `unit_cost` thuộc dòng phiếu nhập, còn `min_stock` là ngưỡng tồn tối thiểu. Bổ sung giá bán VND tại SKU và thêm trường này vào màn/bảng Quản lý SKU.

- POS hiển thị đơn giá, thành tiền theo dòng và tổng tiền.
- Lưu bản chụp đơn giá trên dòng đơn để hóa đơn cũ không đổi khi giá SKU được cập nhật.
- Không mặc định giá chưa khai báo về 0 vì có thể dẫn tới bán nhầm giá 0. SKU chưa có giá cần bị chặn khỏi đơn cho đến khi được cấu hình.
- Ưu tiên kiểu tiền VND không có phần lẻ, thống nhất với cách lưu tiền nhập kho hiện có; kiểu cột cụ thể được xác nhận khi thiết kế migration.

Dự kiến migration giá bán riêng tiếp theo `024-sku-sale-price.sql` để tách biệt thay đổi giá với schema đơn hàng.

## 5. Giai đoạn 3 — Phân quyền thu ngân

- Thêm quyền nghiệp vụ riêng, dự kiến `pos.sell` (hoặc chốt tên tương đương), không cấp `audits.integrate` trực tiếp cho thu ngân.
- Khai báo business key ở backend/frontend và thêm quyền qua migration tiếp theo, dự kiến `025-grant-pos-permissions.sql`.
- Backend POS kiểm tra quyền bán và phạm vi cửa hàng được gán cho người dùng.
- POS gọi service nội bộ để ghi đơn và xử lý tồn; giữ nguyên danh tính thu ngân trong audit trail, không bỏ qua phân quyền bằng system context chung.
- Giữ `audits.integrate` cho endpoint/tác nhân tích hợp nguồn theo thiết kế hiện tại.

## 6. Giai đoạn 4 — POS và mô phỏng quét EPC

### POS

Các khu vực trên màn hình:

1. Tiếp nhận khách và bắt đầu giao dịch.
2. Thông tin hộ chiếu/boarding pass; kết quả đọc, đối chiếu, loại khách, tuổi.
3. Trạng thái nhận EPC và kết quả kiểm tra từng tem.
4. Đơn hàng: SKU, tên hàng, EPC, số lượng, đơn giá, thành tiền, tổng VND.
5. Cảnh báo điều kiện mua.
6. Chọn phương thức thanh toán.

### Mô phỏng quét RFID

- Cho phép nạp preset demo hoặc nhập/dán danh sách EPC để mô phỏng việc đầu đọc gửi nhiều mã cùng lúc.
- Boarding pass có thể được đọc bằng QR/Barcode giả lập: mã quét tra bộ dữ liệu hành khách mẫu và tự điền thông tin khách/chuyến bay. Ô nhận mã hỗ trợ đầu đọc gửi dữ liệu dạng bàn phím; có nút quét mẫu xuất cảnh/quá cảnh để trình diễn khi chưa có đầu đọc.
- Tra EPC đã khai báo trong SASCO; chỉ nhận tem còn `in_stock` và thuộc đúng cửa hàng.
- Loại EPC trùng trong cùng đơn.
- Từ chối EPC không tìm thấy, đã bán, sai cửa hàng hoặc trạng thái không hợp lệ; hiển thị lý do.
- Chưa giả định thiết bị nhận diện vị trí vật lý hay phân vùng anten.

Model, SDK/driver và giao thức của đầu đọc thật sẽ được xác định khi có thiết bị để tích hợp.

### Preset dữ liệu demo

Thêm helper trên POS để demo nhanh kịch bản, đánh dấu rõ dữ liệu mẫu:

- **Nạp dữ liệu mẫu GD1:** khách xuất cảnh, chuyến bay VN123, EPC hợp lệ thuộc cửa hàng, luồng QR.
- **Nạp dữ liệu mẫu GD2:** khách quá cảnh và giỏ hàng mẫu, luồng thẻ.
- Chỉ dùng EPC đã được chuẩn bị trong dữ liệu demo SASCO; preset không tự tạo giao dịch đã thanh toán.
- Chỉ bật helper trong môi trường demo/kiểm thử; tránh trộn giao dịch và thông tin khách mẫu với dữ liệu thật.

## 7. Giai đoạn 5 — Thanh toán giả lập và biên lai/hóa đơn

### Thanh toán

- QR và thẻ đều giả lập; không kết nối cổng thanh toán thật.
- QR hiển thị mã/số tiền và có thao tác mô phỏng ví phản hồi thành công hoặc thất bại.
- Form thẻ hỗ trợ số thẻ kiểm thử trong môi trường mô phỏng và hiển thị kết quả chấp nhận/từ chối.
- Có helper **Test thẻ thành công (4111...)** và **Test thẻ từ chối (4000...)** trên form.
- Thất bại: lưu lần thử, đơn vẫn chưa thanh toán; không đổi trạng thái RFID hoặc tồn; cho thử lại hoặc hủy.
- Thành công: chỉ xử lý ghi nhận bán một lần; lần thử lặp/callback trùng không được bán trùng EPC.

### Biên lai/hóa đơn

- Sau thanh toán thành công, mở form xem trước/in biểu mẫu giả lập.
- Hiển thị mã đơn, thời điểm, thu ngân, thông tin chuyến bay cần thiết, mặt hàng, số lượng, đơn giá, tổng tiền và phương thức.
- Ghi rõ **“GIẢ LẬP – KHÔNG CÓ GIÁ TRỊ THANH TOÁN”**.
- Chưa kết nối hóa đơn điện tử trong giai đoạn này.

## 8. Giai đoạn 6 — Tích hợp tồn kho và kiểm kê

### Hiện trạng SASCO

- Tồn hiện tại được quản lý theo cặp kho/cửa hàng – SKU trong `inventory_balances`.
- `inventory_movements` là lịch sử biến động; số dư được cập nhật cùng lúc với biến động.
- RFID được quản lý theo EPC; bán thành công chuyển trạng thái tem sang `sold`.
- `InventorySourceService.record` hiện có thể nhận giao dịch nguồn hoàn tất, kiểm tra EPC/trạng thái/kho và tính khớp số EPC với tồn SKU; sau đó cập nhật biến động, số dư, liên kết EPC và trạng thái RFID trong một transaction. Có chống trùng theo mã giao dịch nguồn.
- Màn “Hàng bán trong ca” của kiểm kê đọc các bản ghi biến động bán và EPC liên quan.

### Quy tắc đã chốt và yêu cầu triển khai

**Giao dịch POS thành công vẫn được ghi nhận trong ca; EPC và tồn chỉ cập nhật một lần; dữ liệu kiểm kê nhận giao dịch vào đúng ca mà không làm sai snapshot.** Đây là yêu cầu nghiệp vụ đã chốt, không còn là câu hỏi mở.

Hiện `InventorySourceService.record` từ chối ghi nhận giao dịch khi kho đang có phiên kiểm kê mở. Backend cần điều chỉnh cách tích hợp để đáp ứng quy tắc trên:

- Giao dịch đã thanh toán được ghi vào đơn bán, inventory source event, movement, số dư và trạng thái EPC trong một transaction nhất quán.
- Chống ghi nhận trùng theo mã đơn/giao dịch nguồn; không để POS và service tồn cùng trừ số lượng hai lần.
- Xác định ca theo thời điểm hiệu lực của giao dịch và khoảng thời gian ca `[started_at, cutoff_at)`, không theo thời điểm request đến.
- Giữ nguyên snapshot `opening` (tồn đầu ca) đã chụp khi tạo phiên.
- Cập nhật dữ liệu bán và tập EPC `expected` của phiên có thời gian hiệu lực chứa giao dịch; cập nhật các số tổng hợp tồn dự kiến tương ứng.
- Giao dịch sau `cutoff_at` thuộc ca kế tiếp; giao dịch đến trễ cần theo đúng quy tắc xử lý dữ liệu của phiên đã chốt, không âm thầm sửa snapshot lịch sử.
- Giao dịch thất bại/hủy không tạo biến động bán và không đổi EPC/tồn.

Backend POS kiểm tra quyền bán và phạm vi cửa hàng, sau đó gọi service nghiệp vụ nội bộ với actor thu ngân. Thu ngân không cần quyền `audits.integrate`; endpoint tích hợp bên ngoài vẫn giữ quyền riêng.

## 9. Giai đoạn 7 — Nghiệm thu theo kịch bản

- Giấy tờ đọc/nhập thành công; không đọc được; tên không khớp; hộ chiếu hết hạn.
- EPC hợp lệ, trùng, đã bán, không khai báo, sai cửa hàng và trạng thái không hợp lệ.
- Hiển thị đúng SKU, số lượng, giá từng dòng và tổng tiền VND; chặn SKU chưa có giá.
- GD1/GD2 preset nạp đúng dữ liệu mẫu.
- QR/thẻ thành công, thất bại, thử lại, hủy; thẻ test thành công/từ chối cho kết quả đúng.
- Chỉ giao dịch thành công cập nhật đơn, trạng thái RFID, tồn và dữ liệu kiểm kê.
- Bán khi phiên kiểm kê đang mở: tồn đầu ca không đổi; giao dịch vào đúng ca; tồn dự kiến/EPC `expected` cập nhật đúng một lần.
- Giao dịch tại thời điểm cutoff được gán đúng ca theo khoảng `[started_at, cutoff_at)`; kiểm tra trùng giao dịch và xử lý sự kiện đến trễ.
- Biên lai/hóa đơn giả lập có đầy đủ giá và cảnh báo không có giá trị thanh toán.

## 10. Thứ tự triển khai và mốc hoàn thành

| Mốc | Nội dung hoàn tất |
|---|---|
| 1 | Chốt nghiệp vụ, dữ liệu khách, điều kiện mua; quy tắc bán trong ca đã được xác nhận |
| 2 | Migration đơn hàng `023`, giá SKU `024`, quyền POS `025` (thứ tự/số thứ tự xác nhận trước khi tạo migration) |
| 3 | Form quản lý giá SKU và POS với EPC/preset demo |
| 4 | Phân quyền thu ngân và backend lưu đơn/lần thử thanh toán |
| 5 | Giả lập QR/thẻ và kết quả thành công/thất bại |
| 6 | Điều chỉnh tích hợp tồn/RFID/kiểm kê để hỗ trợ giao dịch trong phiên mở mà giữ nguyên snapshot đầu ca |
| 7 | Form biên lai/hóa đơn giả lập và nghiệm thu KB3 |

## 11. Ngoài phạm vi đợt này

- Tích hợp đầu đọc RFID vật lý.
- Thanh toán thật.
- Hóa đơn điện tử.
- Báo cáo bán hàng, đối soát, trả hàng và hoàn tiền.
