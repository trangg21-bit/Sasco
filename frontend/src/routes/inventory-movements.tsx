import { createFileRoute } from "@tanstack/react-router";
import { InventoryPage } from "@/features/inventory";

export const Route = createFileRoute("/inventory-movements")({
  head: () => ({ meta: [{ title: "Cập nhật tồn kho · SASCO Quản lý kho" }] }),
  component: InventoryPage,
});
