import { useState } from "react";

/** Bản ghi đang xem chi tiết trong một danh sách (theo `id`, luôn lấy bản mới nhất của dòng đang hiển thị). */
export function useActiveRecord<T extends { id: string }>(rows: T[]) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = rows.find((r) => r.id === activeId) ?? null;
  return { active, open: (row: T) => setActiveId(row.id), close: () => setActiveId(null) };
}
