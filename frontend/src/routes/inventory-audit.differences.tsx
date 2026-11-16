import { createFileRoute } from "@tanstack/react-router";
import { DifferencesPage } from "@/features/inventory-audits/differences/DifferencesPage";

export const Route = createFileRoute("/inventory-audit/differences")({
  head: () => ({ meta: [{ title: "Xử lý sai lệch · SASCO Quản lý kho" }] }),
  component: DifferencesPage,
});
