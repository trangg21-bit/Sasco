import { createFileRoute } from "@tanstack/react-router";
import { UnitsPage } from "@/features/categories";

export const Route = createFileRoute("/categories/units")({
  head: () => ({ meta: [{ title: "Đơn vị tính · SASCO Quản lý kho" }] }),
  component: UnitsPage,
});
