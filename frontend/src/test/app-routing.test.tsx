import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { navItems, inventoryAuditNav, pageTitle } from "@/components/app/nav";
import { AUDIT_SCREENS } from "@/constants/inventory-audit.constants";
import { AppRoute } from "@/lib/admin-api";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it.each(navItems)("matches the correct page for $label ($to)", (item) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    const matches = router.matchRoutes(item.to);
    expect(matches.at(-1)?.routeId).toBe(item.to);
    expect(pageTitle(item.to)).toBe(item.to === AppRoute.Overview ? "Tổng quan kho" : item.label);
  });

  it.each(AUDIT_SCREENS)("has a distinct route for $label", (item) => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes(item.to).at(-1)?.routeId).toBe(item.to);
    expect(pageTitle(item.to)).toBe(item.label);
    expect(inventoryAuditNav.map((child) => String(child.to))).not.toContain(item.to);
  });

  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });
});
