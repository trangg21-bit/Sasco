import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SkuApi, skuCategoryPath } from "@/constants/sku.constants";
import { CategoryKind } from "@/types/category.types";
import { SkuPage } from "@/features/skus";

vi.mock("@/components/app/AuthProvider", () => ({ useAuth: () => ({ can: () => true, user: null }) }));

const sku = {
  id: "s1", productId: "p1", productCode: "AO", productName: "Áo thun", unit: "Cái", code: "AO-S-DO", name: "Áo thun - S, Đỏ",
  attributes: { Size: "S", Màu: "Đỏ" }, productTypeName: null, productGroupName: null, barcode: null, active: true, createdAt: "2026-11-12T03:00:00.000Z", updatedAt: "2026-11-12T03:00:00.000Z",
};

const calls: { path: string; method: string; body?: unknown }[] = [];

beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    calls.push({ path, method, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
    const json = (data: unknown) => ({ ok: true, status: 200, json: async () => data });
    if (path === SkuApi.Base && method === "GET") return json({ items: [sku], total: 1, page: 1, pageSize: 10 });
    if (path === SkuApi.Products) return json([{ id: "p1", code: "AO", name: "Áo thun", unit: "Cái", attributes: [] }]);
    if (path === skuCategoryPath(CategoryKind.ProductGroups)) return json([{ id: "g1", code: "RUOU", name: "Rượu", productTypeId: "t1", productTypeName: "Hàng miễn thuế" }]);
    if (path === skuCategoryPath(CategoryKind.Units)) return json([{ id: "u1", code: "CHAI", name: "Chai" }]);
    if (path === SkuApi.Generate) return json({ productId: "p1", created: 4, skipped: 0 });
    return { ok: false, status: 404, json: async () => ({ message: `unmocked ${method} ${path}` }) };
  }));
});
afterEach(() => vi.unstubAllGlobals());

const renderPage = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><SkuPage /></QueryClientProvider>);

describe("Quản lý SKU", () => {
  it("hiện danh sách SKU kèm sản phẩm và đặc tính", async () => {
    renderPage();
    expect(await screen.findByText("AO-S-DO")).toBeInTheDocument();
    expect(screen.getByText("Size: S, Màu: Đỏ")).toBeInTheDocument();
    expect(screen.getByText("Đang dùng")).toBeInTheDocument();
  });

  it("không hiển thị nút Tạo SKU tự động ở màn hình Quản lý SKU", async () => {
    renderPage();
    await screen.findByText("AO-S-DO");
    expect(screen.queryByRole("button", { name: /Tạo SKU tự động/ })).not.toBeInTheDocument();
  });
});
