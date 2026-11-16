import { createFileRoute } from "@tanstack/react-router";
import { ScanPage } from "@/features/inventory-audits/scan/ScanPage";

export const Route = createFileRoute("/inventory-audit/scan")({
  head: () => ({ meta: [{ title: "Quét tồn thực tế cuối ca · SASCO Quản lý kho" }] }),
  component: ScanPage,
});
