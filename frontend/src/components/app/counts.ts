import { stock } from "@/data/mock";
export const alertStock = stock.filter((s) => s.status !== "Đủ hàng");
