import { createFileRoute } from "@tanstack/react-router";
import { HandoverPage } from "@/features/inventory-audits/handover/HandoverPage";

export const Route = createFileRoute("/inventory-audit/handover")({
  head: () => ({ meta: [{ title: "Chốt tồn & giao ca · SASCO" }] }),
  component: HandoverPage,
});
