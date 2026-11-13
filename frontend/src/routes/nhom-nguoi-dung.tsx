import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/components/app/AdminPage";
import { AdminResource } from "@/lib/admin-api";

export const Route = createFileRoute("/nhom-nguoi-dung")({
  head: () => ({ meta: [{ title: "Nhóm người dùng · SASCO Quản lý kho" }] }),
  component: () => <AdminPage resource={AdminResource.Groups} />,
});
