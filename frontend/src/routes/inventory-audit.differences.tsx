import { createFileRoute, redirect } from "@tanstack/react-router";
import { AuditTab } from "@/constants/inventory-audit.constants";
import { AppRoute } from "@/lib/admin-api";

export const Route = createFileRoute("/inventory-audit/differences")({
  beforeLoad: ({ search }) => {
    throw redirect({
      to: AppRoute.InventoryAuditWorkspace,
      search: { ...search, tab: AuditTab.Differences },
      replace: true,
    });
  },
});
