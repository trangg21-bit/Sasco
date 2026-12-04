# Kiểm kê và giao ca — chức năng đã triển khai

Menu chỉ có một mục **Quản lý phiên giao ca** cho luồng kiểm kê/giao ca. Trong menu **Thao tác** của từng dòng phiên có **Kiểm kê & đối chiếu** và **Chốt tồn & giao ca**, mở giao diện tương ứng với đúng `auditId` của dòng đã chọn. Khi đang ở hai màn này, menu Quản lý phiên giao ca vẫn được đánh dấu đang chọn; nút **Danh sách phiên** quay về danh sách.
Trang quản lý phiên: `/inventory-audit/sessions`; URL cũ `/inventory-audit` tự chuyển hướng và giữ phiên đang chọn. Sáu chức năng có trang và URL riêng:

| Màn | URL |
| --- | --- |
| Tồn đầu ca | `/inventory-audit/opening` |
| Hàng bán trong ca | `/inventory-audit/sales` |
| Tồn dự kiến cuối ca | `/inventory-audit/expected` |
| Quét tồn thực tế cuối ca | `/inventory-audit/scan` |
| Xử lý sai lệch | `/inventory-audit/differences` |
| Chốt tồn & giao ca | `/inventory-audit/handover` |

Phiên được chọn bằng `?auditId=<UUID>` trên URL và giữ nguyên khi chuyển màn trong menu.
Có thể mở URL trực tiếp, tải lại hoặc dùng Back/Forward. Mỗi màn nghiệp vụ có bộ chọn phiên và hiển thị đúng trường của chức năng ngay khi mở. Khi chưa chọn phiên, bảng nghiệp vụ rỗng và thao tác ghi/xuất bị khóa; không thay bằng danh sách phiên. Chỉ màn Quản lý phiên giao ca hiển thị danh sách và các nút tạo/cấu hình phiên.
Các màn tiếp tục dùng cùng dữ liệu/API, không sao chép phiên.

Route chỉ khai báo trang; giao diện nằm trong
`frontend/src/features/inventory-audits/`, API NestJS trong `backend/src/features/inventory-audits/`.
Mỗi màn có thư mục và Page riêng trong feature; xem `frontend/src/features/inventory-audits/README.md`. Các route import trực tiếp Page, không qua file điều phối chung 6 màn. Service/hook/type/constant frontend theo cùng convention với RFID và mẫu tem.
Không dùng mock data trong luồng nghiệp vụ.

## Cách sử dụng

1. Gán người dùng vào kho và cấp các quyền kiểm kê phù hợp. Nhóm quản trị hệ thống nhận quyền qua migration 008.
2. Khai báo ca làm việc. Nếu kiểm theo khu vực, thêm khu vực rồi dùng **Phân khu RFID** gán EPC đang tồn;
   có thể kiểm toàn kho mà không cần phân khu.
3. Tạo lịch phiên: chọn ngày nghiệp vụ, kho/khu vực, ca, người giao/phụ trách và người nhận.
   Có thể chọn đến ngày để tạo cùng ca/phân công cho nhiều ngày liên tiếp (tối đa 31 ngày), ví dụ cả tuần.
   Mỗi ngày có một phiên riêng; trùng ngày/ca/phạm vi thì toàn bộ đợt tạo bị từ chối, không tạo một phần.
   Phiên ở trạng thái **Chưa bắt đầu**, chưa có tồn đầu ca, chưa chụp tồn và không khóa nhập/bán.
4. Đến ngày nghiệp vụ, mở phiên và bấm **Bắt đầu ca**. Không được bắt đầu ngày tương lai hoặc bỏ qua phiên trước
   trong cùng phạm vi chưa được xử lý. Tồn đầu ca lấy bàn giao gần nhất cùng phạm vi, hoặc tồn hiện tại nếu là phiên đầu.
   Trạng thái **Đang làm việc** cho phép nhập/bán. Ba màn tra cứu cập nhật số liệu dự kiến khi bấm Làm mới.
   Đầu kỳ biến động nối tiếp cutoff phiên trước để không bỏ sót phát sinh giữa hai ca; opened_at lưu giờ bắt đầu thực tế.
5. Cuối ca, đồng bộ đủ giao dịch rồi bấm **Bắt đầu kiểm kê cuối ca** và xác nhận popup.
   Hệ thống chụp tồn và cố định cutoff. POS tiếp tục bán, còn các biến động khác tuân theo quy tắc khóa tồn đến khi chốt/hủy kiểm kê.
   Từ đây mới cho bắt đầu lượt quét. Các phiên đã lên lịch khác không bị coi là đang kiểm kê.
6. Xem ba màn tra cứu: tồn đầu, giao dịch bán đã thành công và tồn dự kiến. Có tìm kiếm và xuất CSV mở được bằng Excel.
   Bấm dòng SKU để xem EPC tại mốc tương ứng.
7. Màn quét: nhập tên thiết bị, bắt đầu lượt, nhận EPC từ đầu đọc dạng bàn phím hoặc dán danh sách;
   tối đa 500 mã mỗi batch. Bấm **Ghi nhận EPC** để lưu. EPC lặp tăng số lần đọc, không tăng tồn.
8. Kết thúc lượt để đối chiếu. Hàng đã bán được liệt kê riêng và không tính tồn. Có đếm tay đối chứng tùy chọn.
   Quét lại toàn bộ tạo lượt mới; giữ lịch sử và thay kết quả được chọn, không cộng gộp hai lần kiểm toàn bộ.
9. Màn xử lý sai lệch: xem EPC thiếu/thừa/ngoại lệ, lần đọc cuối; ghi nguyên nhân, thêm tham chiếu chứng cứ POS/cổng.
   Có thể chấp nhận chênh lệch vào biên bản hoặc lập đề nghị điều chỉnh EPC thiếu/thừa hợp lệ.
10. Người có quyền duyệt chọn **Duyệt & áp dụng** hoặc **Từ chối**. Áp dụng ghi sổ biến động, cập nhật số dư và RFID
   trong một transaction; không được duyệt lặp. Sau khi đã áp dụng điều chỉnh không hủy hoặc quét lại phiên.
11. Màn chốt tồn & giao ca: xác nhận kiểm đếm, người giao/nhận đăng nhập bằng tài khoản được chỉ định và xác nhận phần mình.
   Người có quyền chốt chọn chính sách bàn giao, xác nhận chốt. Biên bản đã chốt khóa sửa.
12. Phiên tiếp theo cùng phạm vi lấy EPC bàn giao ca trước và các biến động từ lần cutoff trước.

Phiên đầu tiên xác lập tồn tại lúc **Bắt đầu ca**, không phải lúc tạo lịch. Ví dụ tạo lịch trước một tuần,
nhập kho 38 sản phẩm rồi bắt đầu ca: tồn đầu là 38. Trong ca bán 14, bấm chụp tồn cuối ca: dự kiến còn 24.
Không cần tạo và chốt một phiên baseline riêng trước khi bán như luồng cũ.

Trạng thái mới: `scheduled → working → draft → counting → reconciling → counted → closed`.
`draft` là đã chụp tồn và chờ quét; dữ liệu các phiên cũ đã chụp được giữ nguyên.

Màn Quản lý phiên giao ca hỗ trợ tạo mới bằng popup, danh sách lịch sử có tìm kiếm/phân trang/lọc kho và trạng thái. Bấm dòng hoặc “Xem chi tiết” mở sidebar chỉ đọc: thông tin phiên, các mốc xác nhận/chốt, số liệu tổng hợp và lịch sử thao tác. Nút “Mở tồn đầu ca” trong sidebar chuyển sang màn nghiệp vụ với cùng phiên.

## Phạm vi từng màn

| Màn | Chức năng |
| --- | --- |
| Tồn đầu ca | Lọc SKU/tên/EPC/nhóm; xem EPC chi tiết; xuất dữ liệu đã lọc |
| Hàng bán trong ca | Đơn bán, thời điểm hiệu lực, SKU, số lượng, quầy/nguồn, EPC; tìm kiếm và xuất |
| Tồn dự kiến | Hiển thị đủ đầu ca, nhập, trả lại, bán, xuất, điều chỉnh; xem EPC, tìm kiếm và xuất |
| Quét thực tế | Mở lượt, nhận batch EPC, loại trùng, phân loại hợp lệ/đã bán/lạ/sai khu vực/tem không hợp lệ, kết thúc, quét lại, xem lịch sử |
| Xử lý sai lệch | Đối chiếu tập EPC; lưu nguyên nhân/chứng cứ; đề nghị và duyệt điều chỉnh có phân quyền |
| Chốt và giao ca | Tổng hợp số liệu, kiểm tra điều kiện, xác nhận hai vai trò, lựa chọn cơ sở bàn giao, chốt khóa sửa, xuất CSV biên bản, lịch sử |

## Quyền

| Key | Phạm vi |
| --- | --- |
| `audits.read` | Danh sách, chi tiết, tùy chọn và xuất |
| `audits.write` | Tạo phiên/khu vực, phân khu, quét, đối chiếu, chứng cứ, đề nghị điều chỉnh, xác nhận kiểm đếm và hủy |
| `audits.approve` | Duyệt/từ chối và áp dụng điều chỉnh |
| `audits.close` | Xác nhận vai trò giao/nhận của chính mình và chốt phiên |
| `audits.integrate` | Ghi nhận sự kiện tồn đã hoàn tất từ nguồn POS/RFID |

Luôn cấp `audits.read` cùng các quyền thao tác nếu muốn người dùng sử dụng giao diện.
Tầng service tự kiểm tra quyền và kho, ngoài guard tại controller. Không cho chọn người nhận chưa được gán kho.

## API

Base URL `/api/inventory-audits`, xác thực cookie hiện có, có OriginGuard và SessionGuard.
Mọi ID dùng UUID. Payload không chấp nhận trường ngoài schema; danh sách có phân trang/sắp xếp.

| Method / path | Nội dung chính |
| --- | --- |
| GET `/` | `q`, `warehouseId`, `status`, `page`, `pageSize`, `sorting`; trả Page |
| GET `/options` | Kho được gán, khu vực, ca, người nhận hợp lệ |
| POST `/` | `businessDate`, `endDate` tùy chọn, `warehouseId`, `areaId` nullable, `shiftId`, `giverId`, `receiverId`, `note`; trả `id`, `ids` |
| GET `/:id` | Snapshot nhất quán của header, SKU/EPC, biến động, lượt đọc, chênh lệch, chứng cứ, điều chỉnh, events |
| POST `/areas` | `warehouseId`, `code`, `name` |
| POST `/locations` | `warehouseId`, `areaId`, `epcs[]`; chỉ gán RFID đang tồn trước kiểm kê |
| POST `/:id/scan-runs` | `deviceCode`; trả `runId` mới |
| POST `/:id/reads` | `runId`, `epcs[]` |
| POST `/:id/complete-scan` | `runId`, `manualCount` nullable; kết thúc và đối chiếu |
| POST `/:id/resolve` | `discrepancyId`, `reasonCode`, `reasonNote` |
| POST `/:id/evidence` | `discrepancyId`, `sourceSystem`, `sourceType`, `sourceId`, `occurredAt`, `note` |
| POST `/:id/adjustments` | `discrepancyId`, `reason` |
| POST `/:id/review-adjustment` | `adjustmentId`, `decision`: approve/reject; duyệt áp dụng ngay trong transaction |
| POST `/:id/count` | Xác nhận kiểm đếm sau khi hết hồ sơ chưa xử lý/đề nghị chờ duyệt |
| POST `/:id/confirm` | `role`: giver/receiver; phải đúng người được chỉ định |
| POST `/:id/start-shift` | Bắt đầu ca, nhận tồn đầu |
| POST `/:id/snapshot` | Chụp tồn cuối ca, cố định mốc đối chiếu và áp dụng quy tắc khóa tồn |
| POST `/:id/close` | `basis`: system/adjusted_actual |
| POST `/:id/cancel` | `reason`; cấm hủy khi đã áp dụng điều chỉnh |
| POST `/source-events` | Biên tích hợp nguồn tồn đã hoàn tất, mô tả bên dưới |

## Biên tích hợp POS/RFID

`POST /source-events` nhận:

```json
{
  "warehouseId": "<UUID kho được gán>",
  "areaId": null,
  "sourceSystem": "pos",
  "sourceId": "order-0001",
  "bucket": "sale",
  "documentCode": "HD-0001",
  "effectiveAt": "2026-11-13T08:00:00.000Z",
  "counterCode": "QUAY-01",
  "epcs": ["<EPC đã đăng ký>"]
}
```

- Chỉ gọi khi chứng từ **đã hoàn tất**, ví dụ nhận kết quả thanh toán thành công; không gọi khi chờ/thất bại/hủy.
- Bucket hỗ trợ `receipt`, `return`, `sale`, `issue`. Dùng SKU đã gắn trên tem, không nhận SKU/số dư do client tự gán.
- Nhập nhận tem `created`; trả lại nhận tem `sold` đã xác định kho bán; bán/xuất nhận tem `in_stock` tại kho.
- Khóa giao dịch nguồn duy nhất `(sourceSystem, sourceId)`. Gửi lại cùng payload (không phụ thuộc thứ tự EPC) trả duplicate;
  đổi nội dung của mã cũ trả conflict. Số dư và RFID không đổi lần nữa.
- Transaction ghi sự kiện, bút toán, EPC tương ứng, số dư và trạng thái RFID; từ chối khi số dư hiện tại không khớp EPC.
- Khi đã chụp tồn cuối ca (draft/counting/reconciling/counted), trigger sổ tồn vẫn cho ghi bán từ POS. Phiếu nhập và API nguồn tiếp tục tuân theo khóa tồn. Phiên scheduled/working cho phép nhập và bán.
- EPC có trong ảnh chụp tồn được đối chiếu bằng lượt quét hợp lệ hoặc bằng giao dịch POS hoàn tất từ cutoff đến cuối lượt quét. Mỗi EPC chỉ tính một lần. Giao dịch POS từ cutoff được trừ khi so tồn bàn giao với tồn hiện tại và được ghi vào kỳ biến động của ca sau.
  Sự kiện lặp đã xử lý vẫn nhận idempotently. Giao dịch đến muộn trước cutoff đã đóng bị từ chối, cần đối soát riêng.
- Thiếu ánh xạ EPC cho biến động cũ: từ chối tạo phiên kế tiếp, không tạo snapshot sai.
- Điều chỉnh được chốt trong bàn giao trước không bị tính trừ thêm ở ca kế tiếp.

Đây là API để nối nguồn ngoài, **chưa có SDK kết nối đầu đọc chuyên dụng, callback POS cụ thể hoặc truy vấn trực tiếp hệ thống EAS**.
Giao diện hiện nhận đầu đọc dạng bàn phím/dán EPC; chứng cứ cổng được tra ở hệ thống nguồn rồi nhập tham chiếu.
Không tạo đơn bán/thanh toán giả trong màn kiểm kê.

## Migration và xác minh

- 007: cấu trúc kiểm kê, đã áp dụng từ bước DB.
- 008: effective_at, sự kiện nguồn, ánh xạ bút toán–EPC, quyền kiểm kê; startup đã tự áp dụng.
- 010: hash idempotency, vị trí tại thời điểm biến động, event xác nhận giao/nhận.
  Dùng 010 vì DB dùng chung đã có 009 của thành viên khác; không sửa checksum migration cũ.
- Sự kiện nguồn cũ chưa có hash được giữ lại, không giả tạo hash từ payload không biết. Muốn gửi lại phải đối soát nguồn.
- Kiểm thử service PostgreSQL chạy trong transaction rollback: khởi tạo → bán → kiểm lại → thiếu → duyệt → chốt → ca tiếp;
  phân khu, quyền kho/người nhận, trùng giao dịch, trùng EPC và ca rỗng.
- Kiểm thử UI xác minh 6 route riêng, tiêu đề nhóm và các mục ngang cấp, giữ phiên qua chuyển màn và Back/Forward, API quét, chuẩn hóa EPC, chặn kết thúc khi còn batch chưa gửi, khóa chốt khi chưa xử lý và chế độ chỉ đọc.

Chạy `npm run db:migrate`, `npm --prefix backend run test:integration`, `npm --prefix frontend test`,
`npm --prefix frontend run build`. Trên máy không có npm trong PATH có thể gọi trực tiếp Node vào script CLI tương ứng.
