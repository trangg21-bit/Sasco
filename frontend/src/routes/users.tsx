import { createFileRoute } from "@tanstack/react-router";
import { AdminPage } from "@/components/app/AdminPage";
import { AdminResource } from "@/lib/admin-api";

export const Route = createFileRoute("/users")({
  head: () => ({
    meta: [
      { title: "Người dùng · SASCO Quản lý kho" },
      {
        name: "description",
        content: "Quản lý tài khoản, nhóm quyền, ca làm việc và phạm vi kho.",
      },
    ],
  }),
  component: () => <AdminPage resource={AdminResource.Users} />,
});
