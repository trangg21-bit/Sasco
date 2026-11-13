import { createFileRoute } from "@tanstack/react-router";
import { ProductGroupsPage } from "@/features/categories";

export const Route = createFileRoute("/categories/product-groups")({
  head: () => ({ meta: [{ title: "Nhóm hàng hóa · SASCO Quản lý kho" }] }),
  component: ProductGroupsPage,
});
