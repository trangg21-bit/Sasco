import { createFileRoute } from "@tanstack/react-router";
import { ExpectedStockPage } from "@/features/inventory-audits/expected/ExpectedStockPage";

export const Route = createFileRoute("/inventory-audit/expected")({
  head: () => ({ meta: [{ title: "Tồn dự kiến cuối ca · SASCO Quản lý kho" }] }),
  component: ExpectedStockPage,
});
