import { createFileRoute } from "@tanstack/react-router";
import { SessionManagementPage } from "@/features/inventory-audits/sessions/SessionManagementPage";

export const Route = createFileRoute("/inventory-audit/sessions")({
  head: () => ({ meta: [{ title: "Quản lý phiên giao ca · SASCO Quản lý kho" }] }),
  component: SessionManagementPage,
});
