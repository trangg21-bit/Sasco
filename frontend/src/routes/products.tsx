import { createFileRoute } from "@tanstack/react-router";
import { ProductPage } from "@/features/products";

export const Route = createFileRoute("/products")({
  head: () => ({ meta: [{ title: "Quản lý sản phẩm · SASCO Quản lý kho" }] }),
  component: ProductPage,
});
