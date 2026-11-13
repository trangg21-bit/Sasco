import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/components/app/AdminPage";
import { AdminResource } from "@/lib/admin-api";

export const Route = createFileRoute("/ca-lam-viec")({
  head: () => ({ meta: [{ title: "Ca làm việc · SASCO Quản lý kho" }] }),
  component: () => <AdminPage resource={AdminResource.Shifts} />,
});
