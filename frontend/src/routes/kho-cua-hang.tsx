import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/components/app/AdminPage";
import { AdminResource } from "@/lib/admin-api";

export const Route = createFileRoute("/kho-cua-hang")({
  head: () => ({ meta: [{ title: "Kho/cửa hàng · SASCO Quản lý kho" }] }),
  component: () => <AdminPage resource={AdminResource.Warehouses} />,
});
