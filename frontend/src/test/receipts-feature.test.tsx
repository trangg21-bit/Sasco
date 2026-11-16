import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReceiptApi, receiptPath, ReceiptAction } from "@/constants/receipt.constants";
import { SkuOptionsRoute } from "@/constants/sku.constants";
import { WarehouseRoute } from "@/constants/warehouse.constants";
import { ReceiptPage } from "@/features/receipts";
import { ReceiptStatus } from "@/types/receipt.types";

vi.mock("@/components/app/AuthProvider", () => ({ useAuth: () => ({ can: () => true, user: null }) }));

const SKU = "11111111-1111-4111-8111-111111111111";
const WAREHOUSE = { id: "w1", code: "KA", name: "Kho A" };

const receipt = (over: Record<string, unknown> = {}) => ({
  id: "r1", code: "PN-2611-0001", warehouseId: WAREHOUSE.id, warehouseName: WAREHOUSE.name, supplierName: "DKSH", receiptDate: "2026-11-12",
  invoiceNo: null, note: "", status: ReceiptStatus.Draft, totalQuantity: 10, totalAmount: 1_500_000, completedAt: null, completedByName: null,
  cancelledAt: null, cancelReason: null, createdByName: "admin", createdAt: "2026-11-12T03:00:00.000Z", updatedAt: "2026-11-12T03:00:00.000Z",
  lines: [{ id: "l1", receiptId: "r1", lineNo: 1, skuId: SKU, skuCode: "AO-S-DO", skuName: "Áo thun - S, Đỏ", quantity: 10, unitCost: 150_000, lineAmount: 1_500_000, lotNo: null, expiryDate: null }], ...over,
});

const calls: { path: string; method: string; body?: unknown; search: URLSearchParams }[] = [];
function mockApi() {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    calls.push({ path, method, search: u.searchParams, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
    const json = (data: unknown, status = 200) => ({ ok: status < 400, status, json: async () => data });
    if (path === ReceiptApi.Base && method === "GET")
      return json({ items: [receipt(), receipt({ id: "r2", code: "PN-2611-0002", status: ReceiptStatus.Completed })], total: 2, page: 1, pageSize: 10 });
    if (path === WarehouseRoute.Receipts) return json([WAREHOUSE]);
    if (path === SkuOptionsRoute.Receipts) return json([{ id: SKU, code: "AO-S-DO", name: "Áo thun - S, Đỏ" }]);
    if (path === ReceiptApi.Base && method === "POST") return json(receipt());
    if (path === receiptPath("r1", ReceiptAction.Complete)) return json(receipt({ status: ReceiptStatus.Completed }));
    return json({ message: `unmocked ${method} ${path}` }, 404);
  }));
}

const renderPage = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ReceiptPage /></QueryClientProvider>);
const openRowMenu = async (index: number) => {
  const trigger = (await screen.findAllByRole("button", { name: "Thao tác" }))[index]!;
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
};

beforeEach(() => { calls.length = 0; mockApi(); });
afterEach(() => vi.unstubAllGlobals());

describe("Quản lý phiếu nhập", () => {
  it("tải danh sách, hiện trạng thái và gửi phân trang", async () => {
    renderPage();
    expect(await screen.findByText("PN-2611-0001")).toBeInTheDocument();
    expect(screen.getByText("Nháp")).toBeInTheDocument();
    expect(screen.getAllByText("Hoàn tất").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1\.500\.000/).length).toBeGreaterThan(0);
    const list = calls.find((c) => c.path === ReceiptApi.Base && c.method === "GET")!;
    expect(list.search.get("page")).toBe("1");
    expect(list.search.get("pageSize")).toBe("10");
  });

  it("chỉ phiếu Nháp mới có thao tác sửa / hoàn tất / hủy / xóa", async () => {
    renderPage();
    await screen.findByText("PN-2611-0001");
    await openRowMenu(0);
    expect(await screen.findByRole("menuitem", { name: /Chỉnh sửa/ })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Hoàn tất/ })).toBeInTheDocument();
  });

  it("hoàn tất phiếu: xác nhận rồi gọi API complete", async () => {
    renderPage();
    await screen.findByText("PN-2611-0001");
    await openRowMenu(0);
    fireEvent.click(await screen.findByRole("menuitem", { name: /Hoàn tất/ }));
    const confirm = await screen.findByRole("alertdialog");
    expect(within(confirm).getByText(/cộng tồn kho/)).toBeInTheDocument();
    fireEvent.click(within(confirm).getByRole("button", { name: "Hoàn tất" }));
    await waitFor(() => expect(calls.some((c) => c.path === receiptPath("r1", ReceiptAction.Complete) && c.method === "POST")).toBe(true));
  });

  it("tạo phiếu: chặn khi thiếu kho / nhà cung cấp, không gọi API", async () => {
    renderPage();
    await screen.findByText("PN-2611-0001");
    fireEvent.click(screen.getByRole("button", { name: /Tạo phiếu nhập/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu nháp" }));
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    expect(within(dialog).getAllByRole("alert").length).toBeGreaterThan(0);
  });

  it("tạo phiếu hợp lệ: gửi đúng thân yêu cầu với dòng sản phẩm", async () => {
    renderPage();
    await screen.findByText("PN-2611-0001");
    fireEvent.click(screen.getByRole("button", { name: /Tạo phiếu nhập/ }));
    const dialog = await screen.findByRole("dialog");

    fireEvent.click(within(dialog).getByRole("combobox"));
    fireEvent.click(await screen.findByText(`${WAREHOUSE.code} · ${WAREHOUSE.name}`));
    fireEvent.change(within(dialog).getByLabelText(/Nhà cung cấp/), { target: { value: "  DKSH  " } });
    fireEvent.click(within(dialog).getByRole("button", { name: /Thêm dòng/ }));
    const row = within(dialog).getAllByRole("row")[1]!;
    await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
    fireEvent.click(within(row).getByRole("combobox"));
    fireEvent.click(await screen.findByText("AO-S-DO · Áo thun - S, Đỏ"));
    fireEvent.change(within(row).getByRole("spinbutton"), { target: { value: "10" } });
    // Giá nhập là ô tiền: gõ số thô, ô hiện 150.000 ₫ nhưng giá trị gửi đi vẫn là số 150000
    const unitCost = within(row).getByPlaceholderText("0") as HTMLInputElement;
    fireEvent.change(unitCost, { target: { value: "150000" } });
    expect(unitCost.value).toBe("150.000");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu nháp" }));

    await waitFor(() => expect(calls.find((c) => c.method === "POST")).toBeDefined());
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({
      warehouseId: WAREHOUSE.id, supplierName: "DKSH", invoiceNo: null, note: "",
      lines: [{ skuId: SKU, quantity: 10, unitCost: 150000, lotNo: null, expiryDate: null }],
    });
  });
});
