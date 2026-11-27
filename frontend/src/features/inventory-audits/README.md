# Kiểm kê & Giao ca

Điểm vào trên sidebar là **Quản lý phiên giao ca**. Hai action **Kiểm kê & đối chiếu** và **Báo cáo bàn giao ca** trong menu thao tác của mỗi phiên mở các giao diện hiện có với `auditId` tương ứng. Các URL nghiệp vụ vẫn hỗ trợ truy cập trực tiếp và Back/Forward.

Trong báo cáo bàn giao, bấm quầy/khu vực để mở popup bảng SKU. Số lượng và EPC được phân bổ theo riêng quầy đã chọn; dữ liệu chưa đủ vị trí được nhóm riêng. Bảng **Sản phẩm sai lệch** tổng hợp toàn phiên, gồm thiếu/thừa và ngoại lệ RFID của lượt quét được chọn; bấm dòng để xem EPC, nguyên nhân và trạng thái xử lý.

Mỗi màn có thư mục và entry page riêng. Route import trực tiếp page tương ứng;
không có page tổng dùng switch/điều kiện để quyết định hiển thị cả 6 màn.

```text
inventory-audits/
  sessions/SessionManagementPage.tsx
    components/CreateAuditForm.tsx
    components/SessionDetailSidebar.tsx
  opening/OpeningStockPage.tsx
  sales/SalesPage.tsx
    components/AuditSalesPanel.tsx
  expected/ExpectedStockPage.tsx
  scan/ScanPage.tsx
    components/AuditScanPanel.tsx
    components/ScanEmptyState.tsx
  differences/DifferencesPage.tsx
    components/AuditDifferencesPanel.tsx
    components/DifferencesEmptyState.tsx
  handover/HandoverPage.tsx
    components/AuditHandoverPanel.tsx
    components/HandoverEmptyState.tsx
  shared/
    AuditPageBoundary.tsx
    AuditScreenLayout.tsx
    AuditScreenEntry.tsx
    AuditSessionLayout.tsx
    AuditStockPanel.tsx
    audit-export.ts
```

- Màn tự sở hữu nội dung, form thao tác và trạng thái chưa chọn phiên.
- `shared` chỉ chứa kiểm tra quyền/kho, bố cục, chọn phiên, tổng quan phiên và tiện ích dùng chung.
  `AuditStockPanel` dùng lại cho hai mốc tồn đầu/dự kiến.
- Form thêm mới/thao tác dùng `FormDialog`; chỉ xem chi tiết dùng `ViewSidebar`.
- Hook, service, type, business key tiếp tục nằm tại các thư mục chung tương ứng của frontend,
  theo convention các feature RFID/mẫu tem. Không nhân bản API hoặc dữ liệu phiên theo từng màn.

## Vòng đời phiên

- Tạo lịch theo ngày hoặc khoảng tối đa 31 ngày, cùng ca và người giao/nhận; mỗi ngày một phiên `scheduled`.
- Mở phiên, **Bắt đầu ca**: `working`, nhận tồn đầu. Trong ca nhập/bán bình thường; Làm mới để xem biến động.
- **Bắt đầu kiểm kê cuối ca**: chụp tồn, `draft`, khóa ghi biến động toàn kho; sau đó quét/đối chiếu/chốt như trước.
- Trước khi bắt đầu ca, không hiển thị số 0 như một kết quả tồn đã xác lập.
