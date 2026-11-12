# Sasco Stockroom Compass

Thiết kế một giao diện web admin desktop-first để quản lý kho cho SASCO, lấy cảm hứng nhận diện trực tiếp từ:

- Website SASCO: https://www.sasco.com.vn/
- SASCO Shop: https://www.sasco.com.vn/en/SASCOShop

MỤC TIÊU
Tạo một mẫu giao diện quản lý kho doanh nghiệp có cảm giác đáng tin cậy, chỉn chu và tự nhiên như phần mềm nội bộ được thiết kế thật cho SASCO. Đây là hệ thống vận hành kho, vì vậy ưu tiên khả năng đọc dữ liệu, thao tác nhanh, kiểm soát tồn kho và xử lý nghiệp vụ; không biến giao diện thành landing page quảng cáo.

NHẬN DIỆN THƯƠNG HIỆU
- Dùng đúng logo SASCO từ website chính thức hoặc tài nguyên thương hiệu chính thức.
- Giữ nguyên tỷ lệ, hình dáng và màu của logo; không vẽ lại, biến dạng, thêm hiệu ứng hoặc tự tạo logo gần giống.
- Nếu không truy cập được file logo chính thức, đặt một vùng logo có kích thước hợp lý và ghi rõ “SASCO logo” để thay sau. Không tự chế logo.
- Lấy xanh dương SASCO làm màu nhận diện chính; dùng xanh dương nhạt hoặc xanh ngọc của logo làm điểm nhấn vừa phải. Có thể lấy màu trực tiếp từ logo nếu truy cập được.
- Nền trắng và xám rất nhạt; chữ màu than/xám đậm; đường viền và phân cách tinh tế. Dùng màu xanh lá, vàng, đỏ có tiết chế cho trạng thái tồn kho và cảnh báo.
- Cảm giác tổng thể: hiện đại, chuyên nghiệp, sáng sủa, đáng tin cậy, phù hợp với doanh nghiệp dịch vụ sân bay và bán lẻ.

PHONG CÁCH GIAO DIỆN
- Giao diện phần mềm vận hành nội bộ thực tế, có mật độ thông tin vừa phải.
- Bố cục rõ ràng, căn chỉnh nhất quán, khoảng trắng hợp lý; bảng dữ liệu là thành phần quan trọng.
- Sidebar trái màu trắng hoặc xanh đậm rất nhẹ, header gọn, vùng nội dung chính nền sáng.
- Dùng typography dễ đọc, hiện đại, không quá cách điệu. Ưu tiên cảm giác gần với nhận diện website SASCO.
- Icon đơn giản, đồng nhất; dùng thư viện icon phổ biến như Lucide.
- Dùng card phẳng, đường viền mảnh và bóng đổ rất nhẹ khi cần.
- Thiết kế responsive, nhưng ưu tiên màn hình desktop 1440px; bảng có thể cuộn ngang trên màn hình nhỏ.

TRÁNH TUYỆT ĐỐI
- Không dùng gradient nhiều màu, glassmorphism, nền phát sáng, neon hoặc hiệu ứng 3D.
- Không dùng bố cục dashboard mẫu đại trà với quá nhiều card màu sắc, biểu đồ trang trí hoặc vòng tròn phần trăm không có ý nghĩa.
- Không dùng chữ quá lớn, hero banner, hình minh họa AI, robot, hình khối trừu tượng hoặc ảnh stock không liên quan.
- Không làm giao diện giống trang thương mại điện tử cho khách mua hàng.
- Không tự ý thêm màu tím, hồng hoặc các màu ngoài nhận diện nếu không có lý do nghiệp vụ.
- Không để các nút, bộ lọc, số liệu hay biểu đồ chỉ mang tính trang trí. Mỗi thành phần phải phục vụ một thao tác hoặc thông tin cụ thể.

NGÔN NGỮ VÀ NỘI DUNG
- Toàn bộ giao diện dùng tiếng Việt.
- Dùng dữ liệu mẫu thực tế, thống nhất định dạng ngày dd/mm/yyyy và tiền VND khi cần.
- Tên hàng hóa có thể gắn với hoạt động bán lẻ và dịch vụ sân bay SASCO, ví dụ: hàng miễn thuế, đặc sản địa phương, đồ uống, thực phẩm đóng gói, vật tư vận hành.
- Dữ liệu mẫu phải có vẻ thật, tránh các tên chung chung kiểu “Product 1”, “Item A”.
- Không dùng lorem ipsum.

KHUNG GIAO DIỆN
1. Sidebar trái:
   - Logo SASCO ở trên cùng.
   - Tổng quan
   - Hàng hóa
   - Tồn kho
   - Nhập kho
   - Xuất kho
   - Điều chuyển kho
   - Kiểm kê
   - Nhà cung cấp
   - Báo cáo
   - Người dùng & phân quyền
   - Khu vực cuối sidebar có thông tin người đang đăng nhập và nút thu gọn menu.

2. Header:
   - Breadcrumb thể hiện vị trí hiện tại.
   - Bộ chọn kho hoặc chi nhánh đang làm việc.
   - Tìm kiếm nhanh.
   - Thông báo.
   - Tên và avatar người dùng.
   - Các thành phần nhỏ gọn, không chiếm nhiều chiều cao.

3. Trang mặc định: “Tổng quan kho”
   - Tiêu đề “Tổng quan kho” và ngày cập nhật dữ liệu.
   - Bộ lọc thời gian và kho.
   - 4 chỉ số thiết thực: Tổng mã hàng, Tổng giá trị tồn, Sắp hết hàng, Phiếu chờ xử lý.
   - Một biểu đồ đơn giản thể hiện biến động nhập/xuất theo thời gian, có nhãn và chú giải rõ ràng.
   - Bảng “Hàng hóa cần chú ý” gồm mã hàng, tên hàng, kho, tồn hiện tại, tồn tối thiểu và trạng thái.
   - Danh sách hoạt động gần đây như phiếu nhập đã duyệt, phiếu xuất đang chờ, điều chuyển hoàn tất.
   - Chỉ dùng màu cảnh báo khi có vấn đề cần người dùng xử lý.

4. Trang “Tồn kho”:
   - Bảng dữ liệu có các cột: Mã hàng, Tên hàng, Nhóm hàng, Kho, Đơn vị tính, Tồn hiện tại, Tồn tối thiểu, Giá trị tồn, Trạng thái.
   - Có tìm kiếm, lọc theo kho, nhóm hàng, trạng thái; sắp xếp cột và phân trang.
   - Có nút “Nhập kho”, “Xuất kho”, “Điều chuyển” và “Xuất Excel”.
   - Trạng thái gồm: Đủ hàng, Sắp hết, Hết hàng.
   - Tạo một panel xem nhanh chi tiết hàng hóa khi bấm vào một dòng.

5. Các màn hình nghiệp vụ:
   - Nhập kho: danh sách phiếu, trạng thái, nhà cung cấp, ngày tạo, người tạo, tổng số lượng; có thao tác tạo phiếu.
   - Xuất kho: lý do xuất, bộ phận/đơn vị nhận, kho xuất, người tạo, trạng thái.
   - Điều chuyển kho: kho đi, kho đến, ngày điều chuyển, trạng thái và người phụ trách.
   - Kiểm kê: kỳ kiểm kê, kho, số mã hàng cần kiểm, chênh lệch và trạng thái.
   - Hàng hóa: mã SKU, tên, nhóm, đơn vị tính, barcode, tồn tối thiểu và trạng thái kinh doanh.
   Mỗi màn hình cần có tiêu đề, bộ lọc, bảng phù hợp và nút hành động chính. Không cần triển khai nghiệp vụ backend, nhưng các nút và chuyển trang trong prototype cần có phản hồi UI hợp lý.

TƯƠNG TÁC PROTOTYPE
- Sidebar chuyển được giữa các trang.
- Tìm kiếm và bộ lọc có thể thao tác được ở mức giao diện.
- Nút “Tạo phiếu nhập”, “Tạo phiếu xuất”, “Điều chuyển”, “Kiểm kê” mở modal hoặc trang biểu mẫu phù hợp.
- Có thể mở chi tiết từ một dòng bảng.
- Có thông báo toast sau khi lưu hoặc thực hiện thao tác mẫu.
- Trạng thái phiếu hiển thị rõ bằng nhãn màu nhẹ.
- Dùng dữ liệu mẫu có tình huống đa dạng: phiếu nháp, chờ duyệt, đã duyệt, đã hoàn tất; hàng đủ, sắp hết và hết hàng.

YÊU CẦU KỸ THUẬT
- Xây dựng bằng React và Tailwind CSS, chia component rõ ràng.
- Dùng dữ liệu mẫu tập trung để dễ thay bằng API sau này.
- Đảm bảo các bảng, biểu mẫu, modal và sidebar có thể sử dụng được trong prototype.
- Chú ý trạng thái hover, focus, disabled và empty state.
- Bảo đảm độ tương phản và cỡ chữ dễ đọc.
- Trước khi hoàn thành, kiểm tra lại sự nhất quán của màu sắc, spacing, tên trường và trạng thái trên tất cả màn hình.

KẾT QUẢ MONG MUỐN
Một admin template quản lý kho SASCO có giao diện tự nhiên, có tính ứng dụng và gắn với nhận diện thương hiệu. Khi xem, người dùng nên cảm thấy đây là sản phẩm phần mềm nội bộ được thiết kế riêng cho SASCO, không phải dashboard AI dựng theo mẫu chung.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/81d6ad51-d00e-4f18-a6ac-130eda097856).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
