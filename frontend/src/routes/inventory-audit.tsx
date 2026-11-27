import { createFileRoute, Outlet } from "@tanstack/react-router";
import { validateAuditSearch } from "@/constants/inventory-audit.constants";

export const Route = createFileRoute("/inventory-audit")({
  validateSearch: validateAuditSearch,
  component: Outlet,
});
