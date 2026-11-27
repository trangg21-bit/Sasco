import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { InventoryApi, INVENTORY_TAB_LABEL, InventoryTab } from "@/constants/inventory.constants";
import { WarehouseRoute, WorkspaceScope } from "@/constants/warehouse.constants";
import { InventoryPage } from "@/features/inventory";
import { MovementType } from "@/types/inventory.types";

const workspace = vi.hoisted(() => ({ warehouse: WorkspaceScope.Unselected as string }));
vi.mock("@/components/app/workspace", () => ({ useWorkspace: () => workspace }));
vi.mock("@/components/app/AuthProvider", () => ({ useAuth: () => ({ can: () => true, user: null }) }));

const SKU = "11111111-1111-4111-8111-111111111111";
const calls: { path: string; search: URLSearchParams }[] = [];

beforeEach(() => {
  workspace.warehouse = WorkspaceScope.Unselected;
  calls.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/api/, "");
    calls.push({ path, search: u.searchParams });
    const json = (data: unknown) => ({ ok: true, status: 200, json: async () => data });
    if (path === WarehouseRoute.Inventory) return json([{ id: "w1", code: "KA", name: "Kho A" }]);
    if (path === InventoryApi.Balances)
      return json({ items: [{ warehouseId: "w1", warehouseName: "Kho A", skuId: SKU, skuCode: "AO-S-DO", skuName: "Áo thun", quantity: 120, lastMovementAt: "2026-11-12T03:00:00.000Z", updatedAt: "2026-11-12T03:00:00.000Z" }], total: 1, page: 1, pageSize: 10 });
    if (path === InventoryApi.Movements)
      return json({ items: [{ id: "m1", warehouseId: "w1", warehouseName: "Kho A", skuId: SKU, skuCode: "AO-S-DO", skuName: "Áo thun", type: MovementType.Receipt, quantityChange: 120, quantityAfter: 120, refType: "receipt", refId: "r1", refCode: "PN-2611-0001", note: null, createdByName: "admin", createdAt: "2026-11-12T03:00:00.000Z" }], total: 1, page: 1, pageSize: 10 });
    return { ok: false, status: 404, json: async () => ({ message: `unmocked ${path}` }) };
  }));
});
afterEach(() => vi.unstubAllGlobals());

const renderPage = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><InventoryPage /></QueryClientProvider>);

describe("Theo dõi tồn kho", () => {
  it("hiện tồn hiện tại theo kho và SKU", async () => {
    renderPage();
    expect(await screen.findByText("Kho A")).toBeInTheDocument();
    expect(screen.getByText("120")).toBeInTheDocument();
    expect(calls.some((c) => c.path === InventoryApi.Balances)).toBe(true);
  });

  it("tab lịch sử hiện biến động kèm dấu và mã chứng từ", async () => {
    renderPage();
    await screen.findByText("Kho A");
    fireEvent.mouseDown(screen.getByRole("tab", { name: INVENTORY_TAB_LABEL[InventoryTab.Movements] }), { button: 0 });
    fireEvent.click(screen.getByRole("tab", { name: INVENTORY_TAB_LABEL[InventoryTab.Movements] }));
    expect(await screen.findByText("PN-2611-0001")).toBeInTheDocument();
    expect(screen.getByText("+120")).toBeInTheDocument();
    await waitFor(() => expect(calls.some((c) => c.path === InventoryApi.Movements)).toBe(true));
  });

  it("ẩn bộ lọc chọn kho, ẩn cột Kho và tự lọc theo kho đang làm việc", async () => {
    workspace.warehouse = "w1";
    renderPage();
    expect(await screen.findByText("AO-S-DO")).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /^Kho/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Tất cả kho")).not.toBeInTheDocument();
    expect(
      calls.find((c) => c.path === InventoryApi.Balances)?.search.get("warehouseId"),
    ).toBe("w1");
  });
});
