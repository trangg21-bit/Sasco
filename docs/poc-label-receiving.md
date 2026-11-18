# POC: in tem và nhận hàng RFID

Luồng demo: **RFID → In tem RFID → Quản lý phiếu nhập → Quét nhận hàng → Đưa hàng lên kệ / Phân khu RFID → Kiểm kê theo khu vực**.

## Chuẩn bị tem

1. Khai báo barcode chính xác cho SKU, gồm cả số 0 đầu. Chuẩn bị mẫu tem trong Cấu hình tem.
2. Vào In tem RFID → Tạo đợt tem. Chọn SKU, số tem, giá bán VND và mẫu tem. Giá bán này là nội dung in, không lấy từ giá nhập.
3. Nếu dùng tem đã có EPC, nhập EPC thực tế, mỗi mã một dòng; số mã phải bằng số tem. Khi chưa có máy ghi chip, dùng cách này để thử với tem thật.
4. Nếu bỏ trống EPC, phần mềm cấp EPC dự kiến riêng cho từng món. Các EPC này chưa được ghi vào chip.
5. Xem trước, chọn các tem cần in, bấm In và chọn driver máy in USB trong hộp thoại hệ điều hành. Có thể xuất PDF để duyệt nội dung khi chưa có máy. Kích thước trang dùng mm của mẫu; khi có máy cần kiểm tra khổ tem và tỷ lệ 100%.
6. Đưa tem thật vào vùng đọc, bật Quét bằng thiết bị để xác minh EPC. Nhập EPC thủ công cũng được hỗ trợ. Mở hoặc đóng hộp thoại in không chuyển tem thành đã in/đã ghi chip/đã xác minh.
7. Với tem lỗi, chọn Thay tem lỗi, nhập lý do. EPC cũ bị hủy; tem thay thế có EPC riêng. Tem đang được nhận trên phiếu hoặc đã nhập kho không được thay theo luồng này.

## Lập phiếu và nhận hàng

1. Tạo phiếu nhập, chọn kho/cửa hàng, nhà cung cấp. Có thể quét barcode bằng máy quét USB kiểu bàn phím kết thúc bằng Enter để thêm SKU dự kiến. Mỗi lần quét tăng một món, kể cả quét lại cùng barcode.
2. Lưu nháp hoặc Lưu và nhận hàng. Từ danh sách phiếu, chọn Quét nhận hàng để tiếp tục phiên đã lưu.
3. Quét EPC thực tế. Barcode chỉ xác định SKU; EPC xác định từng món. EPC chưa gán, sai SKU, đã nhập kho/bán/hủy hoặc đang được nhận trên phiếu khác không được tính.
4. Quét lặp một EPC chỉ tính một lần. So sánh Dự kiến / Thực nhận / Chênh lệch; gỡ EPC nhập nhầm trước khi chốt. Cần gỡ hết EPC đã nhận nếu muốn sửa nội dung phiếu nháp.
5. Nếu thiếu/thừa hàng, kiểm tra lại và nhập lý do chênh lệch. Xác nhận nhập kho cộng tồn theo EPC hợp lệ thực nhận; lưu EPC, SKU, phiếu, người và thời điểm nhận. Gọi hoàn tất lần nữa không cộng tồn thêm.
6. Với phiếu đã hoàn tất, chọn **Đưa hàng lên kệ** ở menu phiếu hoặc trong chi tiết để mở Phân khu RFID với đúng EPC thực nhận. Hủy phiếu đã hoàn tất dùng luồng đảo tồn có quyền riêng và trừ đúng số thực nhận.

## Đưa hàng lên kệ và phân khu (KB1.8)

1. Mở từ phiếu đã hoàn tất, hoặc chọn hàng Trong kho tại màn RFID → Phân khu. Màn phân khu tự nhận EPC từ thiết bị đã kết nối khi mở, không cần bật quét hoặc bấm Ghi nhận. Khung nhập/quét thủ công được ẩn; vẫn có mục dán danh sách EPC nếu cần. Quét trùng chỉ giữ một món, tối đa 500 món mỗi lần.
2. Chọn đúng kho/cửa hàng đang chứa hàng và quầy/kệ đích đã khai báo. Đổi kho sẽ xóa lựa chọn kệ cũ. Phân khu không thay thế phiếu chuyển kho.
3. Kiểm tra sản phẩm, EPC và vị trí hiện tại. Thẻ chưa nhập kho, đã bán/hủy/thất lạc, không tồn tại hoặc thuộc kho khác bị chặn; gỡ các thẻ này trước khi lưu. Hàng đã đúng vị trí được đánh dấu và không gán lại.
4. Đưa hàng vào đúng quầy/kệ trên thực tế, sau đó xác nhận vị trí trong phần mềm. Phần mềm ghi nhận vị trí do nhân viên chọn, không tự xác định kệ từ tín hiệu đầu đọc.
5. Thao tác giữ nguyên số lượng tồn, cập nhật vị trí từng EPC để các phiên kiểm kê/giao ca theo khu vực lấy đúng danh sách hàng. Không thay đổi phân khu khi kho đang có phiên kiểm kê chưa chốt.

## Dùng thiết bị trong POC

Kết nối Serial hiện có được dùng chung, không mở hai lần một cổng COM. Mở Phân khu RFID sẽ tự chuyển EPC vào màn phân khu và tạm dừng đối chiếu cổng ra; đóng màn thì trở lại giám sát cổng. Màn xác minh tem và nhận hàng vẫn có nút bật/dừng quét riêng. Khi vận hành thực tế, đầu đọc cố định tại cổng cần dành riêng cho giám sát; nhận hàng dùng đầu đọc riêng.

## Giới hạn hiện tại

- Chưa có máy in RFID: chưa tích hợp lệnh ghi chip USB, đọc lại sau ghi hoặc phản hồi lỗi từ máy in. Không có trạng thái báo in/ghi chip thành công giả lập.
- Barcode in bằng CODE128 từ barcode thật của SKU. Mẫu tem phải đủ chỗ để in và quét được; cần kiểm tra trên máy và tem thật khi có thiết bị.
- Theo workbook POC, bước in ghi 44 tem trong khi bước nhận hàng ghi 38 món. Phần mềm không tự cân bằng hai số này; chọn đúng số lượng của từng bước khi demo.

## Kiểm tra đã chạy

- Migration 023 đã được kiểm tra trên database local.
- Backend integration test chạy trong transaction rollback: đợt tem, hủy/thay, xác minh, EPC trùng/sai SKU/không tồn tại, giữ chỗ theo phiếu, chênh lệch, chốt lặp và đảo số thực nhận.
- Frontend unit test: tạo đợt tem, quét barcode, chốt với lý do chênh lệch, chuyển EPC vào màn nhận hàng và khôi phục giám sát mà không mở lại COM.
- Chưa thử in hoặc ghi chip trên thiết bị thật. Không dùng trình duyệt để kiểm tra giao diện theo yêu cầu người dùng.
