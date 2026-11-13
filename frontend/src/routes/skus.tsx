import { createFileRoute } from "@tanstack/react-router";
import { SkuPage } from "@/features/skus";

export const Route = createFileRoute("/skus")({
  head: () => ({ meta: [{ title: "Quản lý SKU · SASCO Quản lý kho" }] }),
  component: SkuPage,
});
