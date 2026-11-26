import { createFileRoute } from "@tanstack/react-router";
import { AuditWorkspacePage } from "@/features/inventory-audits/workspace/AuditWorkspacePage";

export const Route = createFileRoute("/inventory-audit/workspace")({
  head: () => ({ meta: [{ title: "Kiểm kê & đối chiếu · SASCO Quản lý kho" }] }),
  component: AuditWorkspacePage,
});

