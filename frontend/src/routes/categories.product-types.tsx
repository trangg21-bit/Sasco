import { createFileRoute } from "@tanstack/react-router";
import { ProductTypesPage } from "@/features/categories";

export const Route = createFileRoute("/categories/product-types")({
  head: () => ({ meta: [{ title: "Loại hàng hóa · SASCO Quản lý kho" }] }),
  component: ProductTypesPage,
});
