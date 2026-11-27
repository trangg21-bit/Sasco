import { createFileRoute, redirect } from "@tanstack/react-router";
import { AppRoute } from "@/lib/admin-api";

export const Route = createFileRoute("/inventory-audit/")({
  beforeLoad: ({ search }) => {
    throw redirect({ to: AppRoute.InventoryAuditSessions, search, replace: true });
  },
});
