import { createFileRoute } from "@tanstack/react-router";
import { OpeningStockPage } from "@/features/inventory-audits/opening/OpeningStockPage";

export const Route = createFileRoute("/inventory-audit/opening")({
  head: () => ({ meta: [{ title: "Tồn đầu ca · SASCO Quản lý kho" }] }),
  component: OpeningStockPage,
});
