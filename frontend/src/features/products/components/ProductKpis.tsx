import { CheckCircle2, Layers, Package, PauseCircle } from "lucide-react";
import { KpiCard, KpiRow } from "@/components/app/KpiCard";
import { fmtNum } from "@/lib/format";
import type { ProductSummary } from "@/types/product.types";

/** Bốn thẻ số liệu đầu trang, theo bộ lọc đang áp dụng. `summary` chưa tải xong thì hiện dấu gạch. */
export function ProductKpis({ summary }: { summary: ProductSummary | undefined }) {
  const value = (pick: (s: ProductSummary) => number) => (summary ? fmtNum(pick(summary)) : "—");
  return (
    <KpiRow>
      <KpiCard icon={Package} label="Sản phẩm" value={value((s) => s.total)} hint="theo bộ lọc hiện tại" />
      <KpiCard icon={CheckCircle2} label="Kích hoạt" value={value((s) => s.active)} hint="đang kinh doanh" tone="success" />
      <KpiCard icon={PauseCircle} label="Ngừng bán" value={value((s) => s.discontinued)} hint="SKU cũng ngưng dùng" tone="warning" />
      <KpiCard icon={Layers} label="Tổng số SKU" value={value((s) => s.skuCount)} hint="của các sản phẩm trên" />
    </KpiRow>
  );
}
