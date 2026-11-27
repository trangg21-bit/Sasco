import { createFileRoute } from "@tanstack/react-router";
import { LabelTemplatePage } from "@/features/label-templates";

export const Route = createFileRoute("/label-templates")({
  head: () => ({ meta: [{ title: "Cấu hình tem · SASCO Quản lý kho" }] }),
  component: LabelTemplatePage,
});
