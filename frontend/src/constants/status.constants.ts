/** Bộ lọc / trạng thái "đang dùng – ngưng dùng" dùng chung cho SKU, danh mục… Giá trị trùng tham số `active` của API. */
export enum ActiveFilter {
  Active = "true",
  Inactive = "false",
}

export const ACTIVE_LABEL: Record<ActiveFilter, string> = {
  [ActiveFilter.Active]: "Đang dùng",
  [ActiveFilter.Inactive]: "Ngưng dùng",
};

export const ACTIVE_OPTIONS = Object.values(ActiveFilter).map((v) => ({ value: v, label: ACTIVE_LABEL[v] }));

/** Nhãn của cờ `active` (boolean) trả về từ API. */
export const activeLabel = (active: boolean) => ACTIVE_LABEL[active ? ActiveFilter.Active : ActiveFilter.Inactive];
