# Tài liệu dự án SASCO WMS

### Phân hệ Kiểm kê & Giao ca bằng RFID:
- **Tài liệu Đặc tả Yêu cầu Phần mềm (SRS):**
  - Bản Word (.docx): [SRS_KIEM_KE_GIAO_CA.docx](SRS_KIEM_KE_GIAO_CA.docx)
  - Bản Markdown (.md): [SRS_KIEM_KE_GIAO_CA.md](SRS_KIEM_KE_GIAO_CA.md)
- **Tài liệu Hướng dẫn Sử dụng (User Guide):**
  - Bản Word (.docx): [HUONG_DAN_SU_DUNG_KIEM_KE_GIAO_CA.docx](HUONG_DAN_SU_DUNG_KIEM_KE_GIAO_CA.docx)
  - Bản Markdown (.md): [HUONG_DAN_SU_DUNG_KIEM_KE_GIAO_CA.md](HUONG_DAN_SU_DUNG_KIEM_KE_GIAO_CA.md)
- [Cơ sở dữ liệu kiểm kê](kiem-ke-co-so-du-lieu.md): Ánh xạ 6 màn, bảng/quan hệ, quy tắc chốt và ranh giới tích hợp.
- [Chức năng kiểm kê đã triển khai](kiem-ke-chuc-nang.md): Hướng dẫn 6 màn, API, phân quyền, xuất danh sách và biên tích hợp POS/RFID.

---

Tài liệu tổng quan cho các chức năng do **Hậu** phụ trách trong bảng phân công (phần "Phụ trách" = Hậu).

| Tài liệu | Nội dung |
| --- | --- |
| [chuc-nang.md](chuc-nang.md) | Chi tiết 4 chức năng: quyền, thao tác, trạng thái, quy tắc, mẫu import, API đề xuất |
| [co-so-du-lieu.md](co-so-du-lieu.md) | 7 bảng của Hậu (đều có trường audit), sơ đồ quan hệ, các bảng liên quan |

## Tài liệu bổ sung: phần của Toàn

| Tài liệu | Nội dung |
| --- | --- |
| [danh-muc.md](danh-muc.md) | Quản lý danh mục: Loại hàng hóa, Nhóm hàng hóa, Đơn vị tính (menu cha "Danh mục" có 3 mục con, mỗi danh mục một màn hình) |
| [san-pham.md](san-pham.md) | Quản lý sản phẩm: danh sách, tạo tay, import Excel, chi tiết, cập nhật, kích hoạt / ngừng bán, xuất danh sách; liên kết với danh mục và SKU |

| [tong-quan.md](tong-quan.md) | Màn hình Tổng quan kho: bộ lọc thời gian / kho, cách tính từng khối, thông báo, API `dashboard` (không có trạng thái "chờ duyệt"; chỉ thống kê phiếu nhập đã hoàn tất) |

Thứ tự làm: danh mục trước, sản phẩm sau (sản phẩm chọn danh mục), SKU đã có.

## Phạm vi

| # | Nhóm | Chức năng | Ghi chú phối hợp |
| --- | --- | --- | --- |
| 9 | II. Sản phẩm/Hàng hóa | **Quản lý RFID** | Toàn: dữ liệu SKU. Tú: trạng thái RFID dùng cho kiểm kê |
| 10 | II. Sản phẩm/Hàng hóa | **Cấu hình tem** | Cấu hình tem cho từng RFID |
| 11 | III. Nhập hàng | **Quản lý phiếu nhập** | Tạo phiếu, thêm/import sản phẩm, xem danh sách/chi tiết, cập nhật, quản lý trạng thái, xuất danh sách |
| 12 | III. Nhập hàng | **Cập nhật tồn kho** | Tự động khi phiếu nhập hoàn tất. Tú dùng dữ liệu này để kiểm kê, đối soát |

Chức năng 8 (Quản lý SKU, Toàn) cần thống nhất với Hậu về liên kết **SKU – RFID**.

## Bức tranh chung

```text
SKU (Toàn) ──► RFID (Hậu) ──► Tem (Hậu)
                  ▲
Phiếu nhập (Hậu) ─┴─► Tồn kho (Hậu) ──► Kiểm kê (Tú)
```

1. Mỗi **SKU** có nhiều **RFID** (mỗi RFID là một sản phẩm vật lý, có tem riêng).
2. **Phiếu nhập** đưa hàng vào kho/cửa hàng. Khi phiếu **Hoàn tất** thì **tồn kho** tăng và RFID của hàng nhập chuyển sang "Trong kho" (không có bước duyệt, xem giả định bên dưới).
3. **Kiểm kê** (của Tú) đọc tồn kho và trạng thái RFID để đối soát.

## Giả định cần xác nhận

Yêu cầu chưa nói rõ các điểm sau, tài liệu đang đề xuất tạm (chi tiết ở cuối [chuc-nang.md](chuc-nang.md)):

1. Phiếu nhập chỉ có Nháp → Hoàn tất / Đã hủy, **không có bước duyệt**.
2. RFID tạo khi phiếu nhập hoàn tất (1 đơn vị = 1 RFID).
3. Bộ trạng thái RFID: Mới tạo, Trong kho, Đã bán, Thất lạc, Ngưng sử dụng (Tú xác nhận).
4. Cấu hình tem gồm mẫu tem + gán cho RFID, **không gồm in tem**.

## Phụ thuộc vào phần của người khác

| Cần | Của ai | Hiện trạng |
| --- | --- | --- |
| Bảng sản phẩm / SKU | Toàn | Chưa có trong database |
| Kho/cửa hàng, người dùng, phân quyền | Huy | Đã có (`sasco.warehouses`, `sasco.users`, `sasco.groups`) |
| Kiểm kê dùng tồn kho + trạng thái RFID | Tú | Chưa làm |

## Quy ước

- Mọi bảng nằm trong schema `sasco`. Migration viết trong `backend/database/migrations/`, mỗi thay đổi một file SQL mới. Hiện đã có `001`, vì vậy **thống nhất số thứ tự tiếp theo với cả nhóm trước khi merge** (gợi ý: RFID + tem, phiếu nhập, tồn kho mỗi nhóm một file).
- Tên bảng/cột đề xuất trong tài liệu này là **bản thiết kế ban đầu**, chưa tạo migration. Cần thống nhất với Toàn (SKU) và Tú (kiểm kê) rồi mới chốt.
