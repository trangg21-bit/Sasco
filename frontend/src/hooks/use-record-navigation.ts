import { useState } from "react";
import type { ViewNavigation } from "@/components/common";

/**
 * Bản ghi đang xem chi tiết trong một danh sách và nút ‹ › chuyển qua lại giữa các dòng đang hiển thị.
 * Truyền `navigation` thẳng vào `ViewSidebar`.
 */
export function useRecordNavigation<T extends { id: string }>(rows: T[]) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const index = rows.findIndex((r) => r.id === activeId);
  const active = index >= 0 ? rows[index]! : null;
  const go = (offset: number) => setActiveId(rows[index + offset]?.id ?? activeId);
  const navigation: ViewNavigation | undefined = active
    ? { index, total: rows.length, onPrevious: () => go(-1), onNext: () => go(1) }
    : undefined;
  return { active, open: (row: T) => setActiveId(row.id), close: () => setActiveId(null), navigation };
}
