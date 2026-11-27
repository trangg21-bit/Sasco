import { createFileRoute, redirect } from "@tanstack/react-router";
import { AppRoute } from "@/lib/admin-api";
import { SkuPage } from "@/features/skus";

export const Route = createFileRoute("/skus")({
  beforeLoad: () => {
    throw redirect({ to: AppRoute.Products, replace: true });
  },
  head: () => ({ meta: [{ title: "Quản lý SKU · SASCO Quản lý kho" }] }),
  component: SkuPage,
});
