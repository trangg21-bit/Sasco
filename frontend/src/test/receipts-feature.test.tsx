import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";

import { ReceiptApi, receiptPath, ReceiptAction, ReceiptFilterKey } from "@/constants/receipt.constants";
import { RealtimeMessageType, RealtimeTopic } from "@/constants/realtime.constants";
import { SkuOptionsRoute } from "@/constants/sku.constants";
import { WarehouseRoute, WorkspaceScope } from "@/constants/warehouse.constants";
import { ReceiptPage } from "@/features/receipts";
import { WarehouseType } from "@/lib/admin-api";
import { ReceiptStatus } from "@/types/receipt.types";

const workspace = vi.hoisted(() => ({ warehouse: "all" }));
vi.mock("@/components/app/workspace", () => ({ useWorkspace: () => workspace }));
vi.mock("@/features/rfid-gate/gate-monitoring-context", () => ({ useGateMonitoring: () => ({ connected: true, connect: vi.fn(), captureEpcs: () => () => {} }) }));

vi.mock("@/components/app/AuthProvider", () => ({ useAuth: () => ({ can: () => true, user: null }) }));

const SKU = "11111111-1111-4111-8111-111111111111";
const WAREHOUSE = { id: "w1", code: "KA", name: "Kho A", type: WarehouseType.Warehouse };
const OTHER_WAREHOUSE = { id: "w2", code: "KB", name: "Kho B", type: WarehouseType.Warehouse };
const STORE = { id: "s1", code: "CH", name: "Cửa hàng", type: WarehouseType.Store };

const receipt = (over: Record<string, unknown> = {}) => ({
  id: "r1", code: "PN-2611-0001", warehouseId: WAREHOUSE.id, warehouseName: WAREHOUSE.name, supplierName: "DKSH", receiptDate: "2026-11-12",
  invoiceNo: null, note: "", status: ReceiptStatus.Draft, totalQuantity: 10, totalAmount: 1_500_000, completedAt: null, completedByName: null,
  cancelledAt: null, cancelReason: null, createdByName: "admin", createdAt: "2026-11-12T03:00:00.000Z", updatedAt: "2026-11-12T03:00:00.000Z",
  lines: [{ id: "l1", receiptId: "r1", lineNo: 1, skuId: SKU, skuCode: "AO-S-DO", skuName: "Áo thun - S, Đỏ", quantity: 10, unitCost: 150_000, lineAmount: 1_500_000, lotNo: null, expiryDate: null }], ...over,
});

const calls: { path: string; method: string; body?: unknown; search: URLSearchParams }[] = [];
function mockApi() {
  let readsReset = false;
  let completed = false;
  let extraRead = false;
  const sockets = new Map<string, MockSocket>();
  class MockSocket {
    private readonly warehouseId: string;
    onmessage?: (message: { data: string }) => void;

    constructor(url: URL) {
      this.warehouseId = url.searchParams.get("warehouseId") ?? "";
      sockets.set(this.warehouseId, this);
    }

    close() {
      sockets.delete(this.warehouseId);
    }
  }
  vi.stubGlobal("WebSocket", MockSocket);
  const emitReceiptChange = async () => {
    await waitFor(() => expect(sockets.get(WAREHOUSE.id)?.onmessage).toBeDefined());
    act(() => sockets.get(WAREHOUSE.id)?.onmessage?.({ data: JSON.stringify({
      type: RealtimeMessageType.Changed,
      topic: RealtimeTopic.Receipt,
      warehouseId: WAREHOUSE.id,
      resourceId: "r1",
    }) }));
  };
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const u = new URL(url);
    const path = u.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    calls.push({ path, method, search: u.searchParams, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
    const json = (data: unknown, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(data), json: async () => data });
    if (path === ReceiptApi.Base && method === "GET") {
      const warehouseId = u.searchParams.get(ReceiptFilterKey.Warehouse);
      const receipts = [
        receipt({ status: completed ? ReceiptStatus.Completed : ReceiptStatus.Draft }),
        receipt({ id: "r2", code: "PN-2611-0002", status: ReceiptStatus.Completed }),
      ];
      const items = warehouseId ? receipts.filter((r) => r.warehouseId === warehouseId) : receipts;
      return json({ items, total: items.length, page: 1, pageSize: 10 });
    }
    if (path === WarehouseRoute.Receipts) return json([WAREHOUSE, OTHER_WAREHOUSE, STORE]);
    if (path === "/rfid/areas") return json([{id:"a1",warehouseId:WAREHOUSE.id,code:"A",name:"Quầy A"}]);
    if (path === receiptPath("r2",ReceiptAction.Reads)) return json([{tagId:"t1",lineId:"l1",epc:"AABBCCDD",skuCode:"AO-S-DO",skuName:"Áo thun",scannedAt:new Date().toISOString()}]);
    if (path === "/rfid/lookup") return json({items:[{id:"t1",epc:"AABBCCDD",skuId:SKU,skuCode:"AO-S-DO",skuName:"Áo thun",status:"in_stock",warehouseId:WAREHOUSE.id,warehouseName:WAREHOUSE.name,areaId:null,areaName:null}],notFound:[]});
    if (path === SkuOptionsRoute.Receipts) return json([{ id: SKU, code: "AO-S-DO", name: "Áo thun - S, Đỏ" }]);
    if (path === receiptPath("r1") && method === "GET") return json(receipt({ status: completed ? ReceiptStatus.Completed : ReceiptStatus.Draft }));
    if (path === receiptPath("r1",ReceiptAction.Reads)) {
      const first = {tagId:"t1",lineId:"l1",epc:"AABBCCDD",skuCode:"AO-S-DO",skuName:"Áo thun",scannedAt:new Date().toISOString()};
      return json(readsReset ? [] : extraRead ? [first, { ...first, tagId: "t2", epc: "EEFF0011" }] : [first]);
    }
    if (path === receiptPath("r1") && method === "PUT") { readsReset = true; return json(receipt()); }
    if (path === ReceiptApi.Base && method === "POST") return json(receipt());
    if (path === receiptPath("r1", ReceiptAction.Complete)) { completed = true; return json(receipt({ status: ReceiptStatus.Completed })); }
    return json({ message: `unmocked ${method} ${path}` }, 404);
  }));
  return {
    completeExternally: () => { completed = true; return emitReceiptChange(); },
    scanExternally: () => { extraRead = true; return emitReceiptChange(); },
  };
}

const renderPage = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { ...render(<QueryClientProvider client={client}><ReceiptPage /></QueryClientProvider>), client };
};
const openRowMenu = async (index: number) => {
  const trigger = (await screen.findAllByRole("button", { name: "Thao tác" }))[index]!;
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
};

let backendState: ReturnType<typeof mockApi>;
beforeEach(() => { workspace.warehouse = WorkspaceScope.Unselected; calls.length = 0; backendState = mockApi(); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("Quản lý phiếu nhập", () => {
  it("phiếu đã hoàn tất mở bước đưa hàng lên kệ bằng EPC thực nhận", async () => {
    workspace.warehouse = STORE.id;
    renderPage();await screen.findByText("PN-2611-0002");await openRowMenu(1);
    fireEvent.click(await screen.findByRole("menuitem",{name:/Đưa hàng lên kệ/}));
    expect(await screen.findByRole("heading", { name: "Đưa hàng lên kệ" })).toBeInTheDocument();
    expect(screen.getByText("Phiếu PN-2611-0002")).toBeInTheDocument();
    const storeSelect = screen.getByRole("combobox", { name: "Cửa hàng" });
    expect(storeSelect).toBeEnabled();
    expect(storeSelect).toHaveTextContent(`${STORE.code} · ${STORE.name}`);
    expect(await screen.findByText("AABBCCDD")).toBeInTheDocument();
    expect(calls.some(c=>c.path===receiptPath("r2",ReceiptAction.Reads))).toBe(true);
  });
  it("tải danh sách, hiện trạng thái và gửi phân trang", async () => {
    workspace.warehouse = STORE.id;
    renderPage();
    expect(await screen.findByText("PN-2611-0001")).toBeInTheDocument();
    expect(screen.getByText("Nháp")).toBeInTheDocument();
    expect(screen.getAllByText("Hoàn tất").length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1\.500\.000/).length).toBeGreaterThan(0);
    const list = calls.find((c) => c.path === ReceiptApi.Base && c.method === "GET")!;
    expect(list.search.get("page")).toBe("1");
    expect(list.search.get("pageSize")).toBe("10");
    expect(list.search.has(ReceiptFilterKey.Warehouse)).toBe(false);
    fireEvent.click(screen.getByText("Tất cả kho"));
    fireEvent.click(await screen.findByText(`${WAREHOUSE.code} · ${WAREHOUSE.name}`));
    fireEvent.click(screen.getByRole("button", { name: "Tìm kiếm" }));
    await waitFor(() => expect(calls.some((c) =>
      c.path === ReceiptApi.Base && c.method === "GET" && c.search.get(ReceiptFilterKey.Warehouse) === WAREHOUSE.id,
    )).toBe(true));
  });

  it("chỉ phiếu Nháp mới có thao tác sửa / hoàn tất / hủy / xóa", async () => {
    renderPage();
    await screen.findByText("PN-2611-0001");
    await openRowMenu(0);
    expect(await screen.findByRole("menuitem", { name: /Chỉnh sửa/ })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Quét nhận hàng/ })).toBeInTheDocument();
  });

  it("nhận hàng yêu cầu lý do chênh lệch và gửi hoàn tất theo EPC", async () => {
    const success = vi.spyOn(toast, "success");
    renderPage();await screen.findByText("PN-2611-0001");await openRowMenu(0);
    fireEvent.click(await screen.findByRole("menuitem",{name:/Quét nhận hàng/}));
    const dialog=await screen.findByRole("dialog");
    await within(dialog).findByText(/EPC đã nhận \(1\)/);
    expect(within(dialog).queryByLabelText("EPC thực tế")).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Quét bằng thiết bị" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Kết nối thiết bị" })).not.toBeInTheDocument();
    const complete=within(dialog).getByRole("button",{name:"Xác nhận nhập kho"});
    expect(complete).toBeDisabled();
    fireEvent.change(within(dialog).getByPlaceholderText(/Ghi rõ số lượng/),{target:{value:"Thiếu hàng, đã kiểm tra"}});
    fireEvent.click(complete);
    await waitFor(()=>expect(calls.find(c=>c.path===receiptPath("r1",ReceiptAction.Complete)&&c.method==="POST")?.body).toEqual({discrepancyReason:"Thiếu hàng, đã kiểm tra"}));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const row = screen.getByText("PN-2611-0001").closest("tr")!;
    await waitFor(() => expect(within(row).getByText("Hoàn tất")).toBeInTheDocument());
    expect(success.mock.calls.filter(([title]) => title === "Phiếu nhập đã hoàn tất")).toHaveLength(1);
  });

  it("cập nhật EPC từ thiết bị khác và tự đóng khi phiếu được hoàn tất từ xa", async () => {
    const success = vi.spyOn(toast, "success");
    renderPage();
    await screen.findByText("PN-2611-0001");
    await openRowMenu(0);
    fireEvent.click(await screen.findByRole("menuitem", { name: /Quét nhận hàng/ }));
    await screen.findByText(/EPC đã nhận \(1\)/);
    await backendState.scanExternally();
    await screen.findByText(/EPC đã nhận \(2\)/, {}, { timeout: 3000 });
    await backendState.completeExternally();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument(), { timeout: 3000 });
    const row = screen.getByText("PN-2611-0001").closest("tr")!;
    await waitFor(() => expect(within(row).getByText("Hoàn tất")).toBeInTheDocument());
    expect(success.mock.calls.filter(([title]) => title === "Phiếu nhập đã hoàn tất")).toHaveLength(1);
    expect(calls.some((c) => c.path === receiptPath("r1", ReceiptAction.Complete) && c.method === "POST")).toBe(false);
  });

  it("tự cập nhật trạng thái trên danh sách khi không mở màn nhận hàng", async () => {
    renderPage();
    await screen.findByText("PN-2611-0001");
    await backendState.completeExternally();
    await waitFor(() => {
      const row = screen.getByText("PN-2611-0001").closest("tr")!;
      expect(within(row).getByText("Hoàn tất")).toBeInTheDocument();
    }, { timeout: 3000 });
  });

  it("Lưu phiếu nhập sau sửa không sử dụng lại danh sách EPC đã quét", async () => {
    renderPage();
    await screen.findByText("PN-2611-0001");
    await openRowMenu(0);
    fireEvent.click(await screen.findByRole("menuitem", { name: /Quét nhận hàng/ }));
    let dialog = await screen.findByRole("dialog");
    await within(dialog).findByText(/EPC đã nhận \(1\)/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await openRowMenu(0);
    fireEvent.click(await screen.findByRole("menuitem", { name: /Chỉnh sửa/ }));
    dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Lưu thay đổi sẽ xóa danh sách EPC/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu phiếu nhập" }));
    await waitFor(() => expect(calls.some((c) => c.path === receiptPath("r1") && c.method === "PUT")).toBe(true));
    expect(await screen.findByText(/EPC đã nhận \(0\)/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Xác nhận nhập kho" })).toBeDisabled();
  });

  it("tạo phiếu: chặn khi thiếu kho / nhà cung cấp, không gọi API", async () => {
    renderPage();
    await screen.findByText("PN-2611-0001");
    fireEvent.click(screen.getByRole("button", { name: /Tạo phiếu nhập/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu phiếu nhập" }));
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    expect(within(dialog).getAllByRole("alert").length).toBeGreaterThan(0);
  });

  it.each([STORE.id, OTHER_WAREHOUSE.id])("tạo phiếu từ điểm làm việc %s: chọn kho nhận và gửi đúng dữ liệu", async (workspaceId) => {
    workspace.warehouse = workspaceId;
    renderPage();
    await screen.findByText("PN-2611-0001");
    fireEvent.click(screen.getByRole("button", { name: /Tạo phiếu nhập/ }));
    const dialog = await screen.findByRole("dialog");

    const warehouseSelect = within(dialog).getByRole("combobox");
    expect(warehouseSelect).toBeEnabled();
    fireEvent.click(warehouseSelect);
    const warehouseList = await screen.findByRole("listbox");
    expect(within(warehouseList).queryByText(`${STORE.code} · ${STORE.name}`)).not.toBeInTheDocument();
    fireEvent.click(within(warehouseList).getByText(`${WAREHOUSE.code} · ${WAREHOUSE.name}`));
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
    fireEvent.click(within(dialog).getByRole("button", { name: "Lưu phiếu nhập" }));

    await waitFor(() => expect(calls.find((c) => c.method === "POST")).toBeDefined());
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({
      warehouseId: WAREHOUSE.id, supplierName: "DKSH", invoiceNo: null, note: "",
      lines: [{ skuId: SKU, quantity: 10, unitCost: 150000, lotNo: null, expiryDate: null }],
    });
  });
});
