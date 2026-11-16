# Màn hình Tổng quan kho

Trang mặc định (`/`) cho người dùng có quyền `inventory.read`. Mọi số liệu lấy từ database qua API `dashboard`, **không còn dữ liệu mẫu**. Dữ liệu chỉ gồm các kho/cửa hàng người dùng được gán (`user_warehouses`).

## Nguyên tắc thống kê

Dự án **không có bước duyệt**, nên màn hình **không có "Phiếu chờ duyệt" / "chờ xử lý" / "phiếu nháp"**. Phiếu nhập chỉ được thống kê khi đã **hoàn tất** (`completed`), tức là tồn kho đã được cộng; phiếu chưa hoàn tất hoặc đã hủy không được tính vào bất kỳ số liệu nào. Hệ thống chưa có phiếu xuất và điều chuyển nên các loại này chưa xuất hiện ở đây.

Số lượng phiếu nhập, biểu đồ nhập kho và tồn kho dùng cùng một mốc: **ngày phiếu hoàn tất** (giờ Việt Nam), nên các con số khớp nhau.

## Bộ lọc

| Bộ lọc | Giá trị | Ảnh hưởng |
| --- | --- | --- |
| Khoảng thời gian | 7 ngày gần nhất (mặc định), 14 ngày gần nhất, theo tháng, theo năm, tùy chọn từ ngày – đến ngày | Chỉ biểu đồ nhập / xuất và tổng nhập / xuất |
| Kho | Tất cả kho được gán, hoặc một kho | Mọi số liệu |

- Tháng và năm hiện tại được cắt tại hôm nay; không chọn tháng/năm tương lai.
- Khoảng tùy chọn tối đa 366 ngày, từ ngày không sau đến ngày.
- Biểu đồ gom theo **ngày** khi khoảng không quá 92 ngày, dài hơn gom theo **tháng**.
- Ngày tính theo giờ Việt Nam (`Asia/Ho_Chi_Minh`).

## Các khối trên màn hình

| Khối | Nội dung | Cách tính |
| --- | --- | --- |
| Tổng mã hàng | Tổng số SKU trong danh mục; chú thích gồm số sản phẩm và số mã đang có tồn | SKU (kể cả ngừng bán) và sản phẩm chưa xóa, **không phụ thuộc bộ lọc kho**; mã đang có tồn = số SKU có tồn > 0 trong phạm vi kho |
| Tổng giá trị tồn | Giá trị tồn hiện tại | Σ tồn × giá vốn bình quân của SKU |
| Mã hàng sắp hết / đã hết | Hai số cạnh nhau | Đã hết = tồn 0. Sắp hết = `0 < tồn < min_stock` (chỉ khi `min_stock > 0`), tính theo từng cặp mã hàng – kho |
| Tem RFID trong kho | Số tem "Trong kho"; chú thích: mới tạo · đã bán · thất lạc · hủy | Đếm `rfid_tags` theo trạng thái. Chỉ tem "Trong kho" gắn với kho nên theo kho đang chọn; các trạng thái còn lại không gắn kho nên tính toàn hệ thống |
| Biến động nhập / xuất | Cột Nhập và Xuất theo ngày hoặc tháng | `inventory_movements`: nhập = `quantity_change > 0`, xuất = `< 0`, theo `effective_at` |
| Phiếu nhập gần đây | 5 phiếu mới tạo nhất: mã, nhà cung cấp, kho nhận, thời điểm tạo, số lượng (hiện dạng "+N đơn vị"); dòng chỉ để xem, không bấm vào được | Phiếu `completed`, chưa xóa, trong kho được gán, xếp theo `created_at` giảm dần; **không phụ thuộc kỳ thống kê**. Liên kết "Xem tất cả" sang Quản lý phiếu nhập |
| Cơ cấu giá trị tồn theo nhóm hàng | Biểu đồ tròn | Σ giá trị tồn theo `product_groups`; SKU chưa có nhóm gom vào "Chưa phân nhóm"; nhóm giá trị 0 bị bỏ |
| Hàng hóa cần chú ý | Tối đa 20 dòng: mã, tên, kho, tồn hiện tại, tồn tối thiểu ("Chưa đặt" nếu chưa có), trạng thái (Hết hàng / Sắp hết) | Dòng tồn hết hoặc dưới tối thiểu; nặng nhất lên đầu. Chỉ xét cặp mã hàng – kho đã từng có dòng tồn; mã chưa từng nhập kho thì chưa có dòng nào nên không xuất hiện |

**Giá vốn bình quân** của một SKU là bình quân gia quyền `unit_cost` trên các dòng phiếu nhập `completed` có đơn giá. SKU chưa có giá nhập thì giá trị tồn tính 0.

**Tồn tối thiểu** là cột `skus.min_stock` (migration `013`), áp dụng cho mọi kho, mặc định 0 (không đặt ngưỡng). **[Giả định]** Chưa có màn hình nhập tồn tối thiểu; cần bổ sung ở Quản lý SKU nếu muốn dùng cảnh báo "Sắp hết".

## Thông báo (biểu tượng chuông)

Suy ra tức thời từ dữ liệu, không lưu bảng thông báo; trạng thái "đã đọc" chỉ lưu trong trình duyệt.

| Loại | Điều kiện | Liên kết |
| --- | --- | --- |
| Hết hàng | SKU có tồn 0 tại một kho được gán (tối đa 10) | Cập nhật tồn kho |

## API

Quyền `inventory.read`, trả dữ liệu theo kho được gán.

| Method | Đường dẫn | Mô tả |
| --- | --- | --- |
| GET | `/api/dashboard/overview` | Toàn bộ số liệu màn hình |
| GET | `/api/dashboard/notifications` | Danh sách cảnh báo cho chuông |

Tham số của `overview`:

| Tham số | Ý nghĩa |
| --- | --- |
| `warehouseId` | Lọc một kho (bỏ trống = tất cả kho được gán) |
| `days` | `7` hoặc `14` ngày gần nhất |
| `dateFrom`, `dateTo` | Khoảng ngày `yyyy-MM-dd`, phải truyền cả hai; không dùng chung với `days` |

Bỏ trống cả ba thì dùng 7 ngày gần nhất.

Kết quả chính: `updatedAt`, `dateFrom`, `dateTo`, `granularity` (`day` / `month`), `kpis` (`skuInStock`, `skuTotal`, `productTotal`, `stockValue`, `lowCount`, `outCount`), `rfid` (`created`, `inStock`, `sold`, `lost`, `void`), `movements[]` (`date`, `inbound`, `outbound`), `inboundTotal`, `outboundTotal`, `recentReceipts[]` (`code`, `party`, `warehouseName`, `createdAt`, `quantity`), `valueByGroup[]`, `attention` (`total`, `items[]`).

## Chưa có

- Phiếu xuất kho, điều chuyển: chưa có bảng hay API, nên chưa tính.
- Giá vốn thật theo từng lần xuất: chỉ có giá bình quân từ phiếu nhập.
