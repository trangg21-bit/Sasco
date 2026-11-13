import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CategoryAction, categoryPath } from "@/constants/category.constants";
import { ProductGroupsPage, UnitsPage } from "@/features/categories";
import { CategoryKind } from "@/types/category.types";

vi.mock("@/components/app/AuthProvider", () => ({ useAuth: () => ({ can: () => true, user: null }) }));

const unit = { id: "u1", code: "CHAI", name: "Chai", symbol: null, description: "", active: true, usageCount: 3, createdAt: "2026-11-12T03:00:00.000Z", updatedAt: "2026-11-12T03:00:00.000Z" };
const group = { id: "g1", code: "RUOU", name: "Rượu", description: "", active: false, sortOrder: 1, productTypeId: "t1", productTypeCode: "MIEN-THUE", productTypeName: "Hàng miễn thuế", usageCount: 0, createdAt: "2026-11-12T03:00:00.000Z", updatedAt: "2026-11-12T03:00:00.000Z" };

const calls: { path: string; method: string; search: URLSearchParams; body?: unknown }[] = [];

beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    calls.push({ path, method, search: u.searchParams, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
    const json = (data: unknown) => ({ ok: true, status: 200, json: async () => data });
    if (path === categoryPath(CategoryKind.Units) && method === "GET") return json({ items: [unit], total: 1, page: 1, pageSize: 10 });
    if (path === categoryPath(CategoryKind.Units) && method === "POST") return json({ ...unit, code: "HOP" });
    if (path === categoryPath(CategoryKind.ProductGroups) && method === "GET") return json({ items: [group], total: 1, page: 1, pageSize: 10 });
    if (path === categoryPath(CategoryKind.ProductTypes, undefined, CategoryAction.Options)) return json([{ id: "t1", code: "MIEN-THUE", name: "Hàng miễn thuế" }]);
    if (path === categoryPath(CategoryKind.ProductGroups, "g1", CategoryAction.Active)) return json({ ...group, active: true });
    return { ok: false, status: 404, json: async () => ({ message: `unmocked ${method} ${path}` }) };
  }));
});
afterEach(() => vi.unstubAllGlobals());

const wrap = (ui: React.ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

describe("Quản lý danh mục", () => {
  it("đơn vị tính: hiện danh sách kèm số sản phẩm đang dùng", async () => {
    wrap(<UnitsPage />);
    expect(await screen.findByText("CHAI")).toBeInTheDocument();
    expect(screen.getByText("Đơn vị tính", { selector: "h1" })).toBeInTheDocument();
    expect(screen.getByText("Đang dùng", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("đơn vị tính: thêm mới chặn khi thiếu mã/tên, rồi gửi đúng thân yêu cầu (có mã, ký hiệu rỗng thành null)", async () => {
    wrap(<UnitsPage />);
    await screen.findByText("CHAI");
    fireEvent.click(screen.getByRole("button", { name: /Thêm đơn vị tính/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm đơn vị tính" }));
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    expect(within(dialog).getAllByRole("alert").length).toBeGreaterThan(0);

    fireEvent.change(within(dialog).getByLabelText(/Mã/), { target: { value: "HOP" } });
    fireEvent.change(within(dialog).getByLabelText(/^Tên/), { target: { value: "Hộp" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm đơn vị tính" }));
    await waitFor(() => expect(calls.find((c) => c.method === "POST")).toBeDefined());
    expect(calls.find((c) => c.method === "POST")?.body).toEqual({ code: "HOP", name: "Hộp", description: "", active: true, symbol: null });
  });

  it("nhóm hàng hóa: hiện loại của nhóm và kích hoạt lại nhóm đã ngưng dùng", async () => {
    wrap(<ProductGroupsPage />);
    expect(await screen.findByText("RUOU")).toBeInTheDocument();
    expect(screen.getByText("Hàng miễn thuế", { selector: "td span" })).toBeInTheDocument();

    const trigger = (await screen.findAllByRole("button", { name: "Thao tác" }))[0]!;
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: /Kích hoạt/ }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH" && c.path === categoryPath(CategoryKind.ProductGroups, "g1", CategoryAction.Active))).toBe(true));
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ active: true });
  });
});
