import { createFileRoute } from "@tanstack/react-router";
import { SalesPage } from "@/features/inventory-audits/sales/SalesPage";

export const Route = createFileRoute("/inventory-audit/sales")({
  head: () => ({ meta: [{ title: "Hàng bán trong ca · SASCO Quản lý kho" }] }),
  component: SalesPage,
});
