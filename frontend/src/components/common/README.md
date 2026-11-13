# Common UI

Bộ component dùng chung cho các trang feature, viết lại từ các component Angular cũ
(`common-table`, `table-filter` + `table-filter-custom`, `sub-header`, `dynamic-form-sidebar`, `dynamic-view-sidebar`)
trên nền Tailwind + Radix/shadcn (`components/ui`) + lucide, dùng đúng token màu / font của dự án.
Trang feature **ghép** các component này, không tự style lại.

```ts
import { CommonTable, FilterBar, FormSidebar, ViewSidebar, SubHeader } from "@/components/common";
```

| Angular cũ | React | Ghi chú |
| --- | --- | --- |
| `sub-header` | `SubHeader` | breadcrumb + tiêu đề + mô tả + `actions` khai báo; `children` = slot `div[role=actions]` |
| `table-filter`, `table-filter-custom` | `FilterBar` | mặc định `variant="toolbar"`: một hàng gọn trong `Panel` ngay trên bảng (giống màn Xuất kho); còn `"stacked"` / `"inline"` là thẻ riêng có nhãn |
| `common-table` | `CommonTable` | chế độ client (`data`) hoặc server (`fetcher`) |
| `dynamic-form-sidebar` | `FormSidebar` | form theo cấu hình trong `Sheet` |
| `dynamic-view-sidebar` | `ViewSidebar` | xem chi tiết chỉ đọc trong `Sheet` |
| p-dropdown / p-multiSelect / p-calendar | `ComboSelect`, `DateField` | dùng lại ở nơi khác được |

## SubHeader

```tsx
<SubHeader
  title="Điều chuyển kho"
  description="Chuyển hàng giữa các kho."
  breadcrumbs={[{ text: "Kho hàng", to: "/" }, { text: "Điều chuyển kho" }]}
  actions={[{ label: "Điều chuyển", icon: <Plus />, onClick: openCreate }]}
/>
```

## FilterBar + CommonTable

Bố cục chuẩn của một màn hình danh sách (giống Xuất kho): `SubHeader` → `Panel` chứa `FilterBar` (toolbar) rồi `CommonTable`. Bảng mặc định có cột STT (`showIndex={false}` để ẩn), cột định danh dùng `primary: true`, ngày tháng tự làm mờ.

```tsx
const [applied, setApplied] = useState<FilterValues>({});

<Panel>
<FilterBar
  filters={[
    { key: "q", label: "Tìm kiếm", type: "text", placeholder: "Số phiếu, người phụ trách" },
    { key: "from", label: "Kho đi", type: "select", options: warehouses.map((w) => ({ value: w.code, label: w.short })) },
    { key: "date", label: "Ngày", type: "dateRange" },            // → minDate / maxDate
    { key: "qty", label: "Số lượng", type: "numberRange" },       // → minQty / maxQty
    { key: "owner", label: "Người phụ trách", type: "select", loadOptions: searchUsers, isAdvanced: true },
  ]}
  onSearch={setApplied}                                         // toolbar: lọc khi bấm "Tìm kiếm"
/>

<CommonTable<Transfer>
  rowKey="code"
  columns={[
    { key: "code", title: "Số phiếu", allowCopy: true },
    { key: "date", title: "Ngày điều chuyển", type: "date" },
    { key: "qty", title: "Số lượng", type: "number" },
    { key: "status", title: "Trạng thái", type: "status" },        // màu theo StatusBadge
  ]}
  data={filteredRows}                                            // client
  // hoặc: fetcher={(req) => api.search(req, applied)} params={applied}   // server
  actions={[{ label: "Xem", onClick: view }, { label: "Xóa", variant: "destructive", onClick: remove }]}
/>
```

- Giá trị ngày luôn là chuỗi ISO `yyyy-MM-dd`; hiển thị `dd/MM/yyyy`.
- Server mode: `fetcher({ maxResultCount, skipCount, sorting: "field asc|desc" })` trả `{ totalCount, items }`. Đổi `params` (so sánh theo JSON) → về trang 1 và tải lại.
- `ref` của `CommonTable` (`CommonTableHandle`): `reload`, `reloadCurrentPage`, `getSelection`, `setSelection`, `clearSelection`, `getData`. `ref` của `FilterBar`: `getValues`, `setValue`, `reset`, `search`.
- Trạng thái mới: thêm vào `statusTone` trong `components/app/StatusBadge.tsx`, hoặc truyền `statusMap` cho cột.

## FormSidebar / ViewSidebar

```tsx
<FormSidebar
  open={open} onOpenChange={setOpen} saving={saving}
  config={{
    title: "Thêm nhà cung cấp", editTitle: "Sửa nhà cung cấp", isEdit: !!editing, data: editing,
    fields: [
      { key: "name", label: "Tên", type: "text", required: true, layout: { columns: 6 } },
      { key: "email", label: "Email", type: "email", layout: { columns: 6 } },
      { key: "category", label: "Nhóm", type: "select", options },
    ],
  }}
  onSave={(values) => save(values)}
/>

<ViewSidebar
  open={!!selected} onOpenChange={() => setSelected(null)}
  navigation={{ index, total, onPrevious, onNext }}
  config={{ title: selected.code, badge: <StatusBadge status={selected.status} />, data: selected,
    fields: [{ key: "qty", label: "Số lượng", type: "number" }, { key: "date", label: "Ngày", type: "date" }],
    actions: [{ key: "print", label: "In phiếu", variant: "outline", onClick: print }] }}
/>
```

- Field form: `text, email, password, number, textarea, select, multiselect, radio, checkbox, date, datetime, time, file, array, tabs, title, template`.
- Field view: `text, number, money, date, datetime, status, link, toggle, image, file, array, title, tabs, template`.
- Bố cục lưới 12 cột: `layout.columns` (mặc định 12 ở form, 6 ở view); `layout.row`/`order` chỉ quyết định thứ tự; `layout.responsive.md` ghi đè số cột từ breakpoint `md`. Dưới `md` luôn full-width.
- Form kiểm tra khi bấm Lưu (bắt buộc, email, độ dài, min/max, pattern, `validation.custom`); `onSave` nhận giá trị đã cắt khoảng trắng, field ẩn bị loại. File chọn trả về `File` — tự upload ở `onSave`.

## Khác biệt so với bản Angular

- Không có i18n (`l()` / `localize`): chữ tiếng Việt viết thẳng, truyền qua props khi cần đổi.
- Không còn `serviceProvider.searchAsync`: dùng `fetcher` + `params`. Không có `pFrozenColumn`: cột STT và hành động tự cố định khi cuộn ngang.
- Không port: lazy-load kiểu virtual-scroll của dropdown (thay bằng `loadOptions` tìm theo từ khóa), `p-tableRadioButton` (dùng `selection="single"`), `dvs-proxy`/`ngComponentOutlet` (dùng `render` / `template`).
