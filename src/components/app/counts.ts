import { receipts, issues, stock } from "@/data/mock";
export const pendingCount = {
  nhap: receipts.filter((r) => r.status === "Chờ duyệt").length,
  xuat: issues.filter((r) => r.status === "Chờ duyệt").length,
};
export const alertStock = stock.filter((s) => s.status !== "Đủ hàng");
