# Tài liệu dự án SASCO WMS

## Tra cứu mã nguồn hiện tại

Chọn phân hệ, tìm symbol bằng `rg -n` trong thư mục tương ứng rồi đọc đoạn mã liên quan. Chỉ mở tài liệu nghiệp vụ cần cho yêu cầu.

Đường dẫn tính từ gốc repo. Với module `<module>`, frontend ở `frontend/src/features/<module>/`, backend ở `backend/src/features/<module>/`. Bắt đầu từ trang chính hoặc `index.ts` phía frontend, `*.controller.ts` / `*.service.ts` phía backend. Module backend được đăng ký tại [app.module.ts](../backend/src/app.module.ts).

| Phân hệ | Module / điểm bắt đầu | Tài liệu hoặc test liên quan |
| --- | --- | --- |
| Kiểm kê, giao ca | `inventory-audits`; FE `sessions/SessionManagementPage.tsx`; BE `inventory-audit.service.ts` | [Chức năng](kiem-ke-chuc-nang.md), [database](kiem-ke-co-so-du-lieu.md), [README module](../frontend/src/features/inventory-audits/README.md); FE `inventory-audits.test.tsx`; BE `inventory-audits.integration.cjs`, `inventory-audit-workflow.integration.cjs` |
| Phiếu nhập | `receipts`; hook `frontend/src/hooks/receipt.hooks.ts` | [Nhận hàng và in tem](poc-label-receiving.md); FE `receipts-feature.test.tsx`; BE `receipts-reverse.integration.cjs`, `label-print-receiving.integration.cjs` |
| Tồn kho | `inventory`; FE `InventoryPage.tsx` | FE `inventory-feature.test.tsx`; [quy tắc liên quan kiểm kê](kiem-ke-chuc-nang.md) |
| Danh mục, sản phẩm, SKU | `categories`, `products`, `skus` | [Danh mục](danh-muc.md), [sản phẩm](san-pham.md); FE `category-feature.test.tsx`, `product-feature.test.tsx`, `sku-feature.test.tsx` |
| RFID, mẫu tem | `rfid`, `label-templates` | [Nhận hàng và in tem](poc-label-receiving.md); FE `rfid-features.test.tsx`, `rfid-location.test.tsx`; BE `label-print-receiving.integration.cjs` |
| Cổng RFID, camera | `rfid-gate`, `cameras` | FE `rfid-gate.test.tsx`, `gate-monitoring-global.test.tsx`, `cameras.test.tsx` |
| Bán hàng, thanh toán | `pos`; FE `PosPage.tsx`, `hooks/usePosOrder.ts`; BE `pos.service.ts`, `epay.gateway.ts` | [Kế hoạch POS](plan-ban-hang-mien-thue.md), [EPAY UAT](epay-qr-uat.md), [Đọc hộ chiếu](../backend/scripts/passport-reader/README.md); FE `passport-reader*.test.*` kiểm tra phần đọc hộ chiếu |
| Thiết bị, đầu đọc | `devices`; FE `DeviceManagerModal.tsx`; BE `devices.service.ts`; thư viện FE `frontend/src/lib/echonix-reader.ts`, `carina-reader.ts`; công cụ trong `tools/` | FE `carina-reader.test.ts`; xem thêm nơi dùng đầu đọc trong POS, kiểm kê và cổng RFID |
| Tổng quan | `dashboard`; hook `frontend/src/hooks/dashboard.hooks.ts` | [Tổng quan](tong-quan.md); BE `dashboard.integration.cjs` |
| Quản trị, đăng nhập | BE `backend/src/admin/`; FE `frontend/src/components/app/AdminPage.tsx`, `AuthProvider.tsx` | BE `admin.integration.cjs`; FE `auth-retry.test.tsx`; E2E `auth.spec.ts`, `users.spec.ts`, `groups.spec.ts`, `warehouses.spec.ts`, `shifts.spec.ts` |
| Hồ sơ, hướng dẫn ban đầu | FE `profile`, `onboarding`; hook `frontend/src/hooks/profile.hooks.ts` | FE `onboarding-tour.test.tsx` |

Hạ tầng dùng chung: API frontend ở [admin-api.ts](../frontend/src/lib/admin-api.ts), hooks ở `frontend/src/hooks/`, constants/types ở `frontend/src/constants/` và `frontend/src/types/`; PostgreSQL và migration startup ở [database.service.ts](../backend/src/database.service.ts). Quy tắc sửa mã và migration: [AGENTS.md](../AGENTS.md).

## Kiểm tra theo phạm vi

App **SASCO S90 Test** (`com.sasco.s90bridge`) đã tách sang project riêng tại `D:\sasco-s90-test`. Source Android, công cụ build và module/API POC `/api/pos/s90-test` không còn nằm trong project SASCO. Khi làm việc với app Test, dùng hướng dẫn trong project riêng. Phần POS nhận/lưu metadata thẻ của **SASCO Payment** vẫn thuộc `backend/src/features/pos/`.

Tài liệu Newland/Cybersource, công cụ ADB, cấu hình NAPAS thử nghiệm và cache của app Test đã chuyển sang project riêng. APK/báo cáo thử nghiệm được lưu trong `artifacts/device-research/` và `artifacts/sasco-payment/` ở đó; các bản xuất thử nghiệm không đưa vào Git của SASCO. SDK Android dùng chung vẫn được giữ tại `.local/android-tools/`.

Giữ nguyên [migration 054](../backend/database/migrations/054-s90-bridge-test-jobs.sql) vì đã áp dụng vào database; file được lưu trong Git để bảo toàn lịch sử/checksum. Migration này không đăng ký module/API test. Không xóa bảng hoặc dữ liệu lịch sử khi dọn source.

Tên test FE trong bảng thuộc `frontend/src/test/`, BE thuộc `backend/test/`, E2E thuộc `e2e/tests/`. Đây là điểm bắt đầu, không khẳng định bao phủ toàn bộ module.

- FE, từ gốc repo: `npm --prefix frontend test -- src/test/inventory-audits.test.tsx` (thay tên file; thêm `-t "tên test"` để lọc).
- BE, kiểm tra kiểu: `npm --prefix backend run typecheck`.
- BE, chạy một integration test: từ `backend/`, biên dịch bằng `npx tsc -p tsconfig.build.json --outDir .test-build --tsBuildInfoFile .test-build/tsconfig.tsbuildinfo`, sau đó `node --test test/inventory-audits.integration.cjs` (thay tên file). Kiểm tra cấu hình database và điều kiện của test trước khi chạy; không mặc định chạy toàn bộ suite.
- E2E: đọc [hướng dẫn](../e2e/README.md), dùng dịch vụ đang chạy. Khởi động server phải được người dùng xác nhận theo `AGENTS.md`.
- Chỉ sửa tài liệu: kiểm tra đường dẫn/liên kết và `git diff --check`; không cần build ứng dụng.

## Tài liệu nghiệp vụ và thiết kế ban đầu

Phần phân công, giả định và trạng thái phụ thuộc bên dưới ghi lại thiết kế ban đầu. Các dòng “chưa có database” hoặc “chưa làm” không mô tả trạng thái hiện tại: SKU và kiểm kê đã có module backend và migration. Khi sửa chức năng, đối chiếu mã nguồn, migration và tài liệu phân hệ ở bảng trên.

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
