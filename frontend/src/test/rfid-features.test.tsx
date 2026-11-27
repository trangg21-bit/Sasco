import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LabelTemplatePage } from "@/features/label-templates";
import { RfidPage } from "@/features/rfid";
import { WorkspaceScope } from "@/constants/warehouse.constants";

const workspace = vi.hoisted(() => ({ warehouse: "all" }));
vi.mock("@/components/app/workspace", () => ({ useWorkspace: () => workspace }));

vi.mock("@/features/rfid-gate/gate-monitoring-context", () => ({ useGateMonitoring: () => ({ connected: true, connect: vi.fn(), captureEpcs: () => () => {} }) }));

vi.mock("@/components/app/AuthProvider", () => ({ useAuth: () => ({ can: () => true, user: null }) }));

const tag = (over: Record<string, unknown> = {}) => ({
  id: "t1", epc: "AAAA1111BBBB2222CCCC3333", skuId: "11111111-1111-4111-8111-111111111111", skuCode: "AO-S-DO", skuName: "Áo thun", status: "created",
  warehouseId: null, warehouseName: null, receiptLineId: null, labelTemplateId: null, labelTemplateName: null,
  stockedAt: null, voidReason: null, createdAt: "2026-11-01T03:00:00.000Z", updatedAt: "2026-11-01T03:00:00.000Z", ...over,
});
const template = {
  id: "l1", code: "TEM-50X30", name: "Tem 50 x 30", description: "", widthMm: 50, heightMm: 30, isDefault: true, active: true, rfidCount: 3,
  layout: { elements: [{ type: "epc", x: 2, y: 2, fontSize: 6, visible: true }] }, createdAt: "2026-11-01T03:00:00.000Z", updatedAt: "2026-11-01T03:00:00.000Z",
};

const calls: { url: string; method: string; body?: unknown }[] = [];
function mockApi() {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ url, method, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
    const path = new URL(url).pathname.replace(/^\/api/, "");
    const json = (data: unknown, status = 200) => ({ ok: status < 400, status, text: async () => JSON.stringify(data), json: async () => data });
    if (path === "/rfid" && method === "GET") return json({ items: [tag(), tag({ id: "t2", epc: "DDDD", status: "in_stock", warehouseName: "Kho A" })], total: 2, page: 1, pageSize: 10 });
    if (path === "/rfid/warehouses") return json([{ id: "w1", code: "KA", name: "Kho A" }]);
    if (path === "/rfid/skus") return json([{ id: "11111111-1111-4111-8111-111111111111", code: "AO-S-DO", name: "Áo thun - S, Đỏ" }]);
    if(path==="/rfid/print-jobs" && method==="GET")return json([]);
    if(path==="/rfid/print-jobs" && method==="POST")return json({id:"job1",skuId:"x",skuCode:"AO-S-DO",productName:"Áo thun",barcode:"001234",retailPrice:125000,template,items:[{id:"i1",epc:"AABBCCDD",status:"created",verifiedAt:null}]});
    if (path === "/rfid/generate") return json({ skuId: "x", quantity: 25, labelTemplateId: null, items: [{ id: "n1", epc: "NEWEPC" }] });
    if (path.startsWith("/rfid/") && method === "DELETE") return json({ success: true, id: path.slice(6) });
    if (path === "/label-templates") return json({ items: [template], total: 1, page: 1, pageSize: 20 });
    return json({ message: `unmocked ${method} ${path}` }, 404);
  }));
}

const wrap = (ui: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};

beforeEach(() => { workspace.warehouse = WorkspaceScope.Unselected; calls.length = 0; mockApi(); });
afterEach(() => vi.unstubAllGlobals());

describe("Quản lý RFID", () => {
  it("lọc theo kho/cửa hàng đang làm việc trên thanh đầu trang", async () => {
    workspace.warehouse = "w1";
    wrap(<RfidPage />);
    await screen.findByText("AAAA1111BBBB2222CCCC3333");
    const list = calls.find(c => new URL(c.url).pathname === "/api/rfid");
    expect(new URL(list!.url).searchParams.get("warehouseId")).toBe("w1");
  });
  it("tải danh sách từ API, hiện nhãn trạng thái và gửi phân trang", async () => {
    wrap(<RfidPage />);
    expect(await screen.findByText("AAAA1111BBBB2222CCCC3333")).toBeInTheDocument();
    expect(screen.getByText("Mới tạo")).toBeInTheDocument();
    expect(screen.getByText("Trong kho")).toBeInTheDocument();
    const list = calls.find((c) => new URL(c.url).pathname.endsWith("/rfid") && c.method === "GET")!;
    expect(new URL(list.url).searchParams.get("page")).toBe("1");
    expect(new URL(list.url).searchParams.get("pageSize")).toBe("10");
  });

  it("mọi cột đều sắp xếp được: bấm tiêu đề gửi tham số sorting lên API", async () => {
    wrap(<RfidPage />);
    await screen.findByText("AAAA1111BBBB2222CCCC3333");
    fireEvent.click(screen.getByRole("button", { name: /Mã RFID/ }));
    await waitFor(() => expect(calls.some((c) => new URL(c.url).searchParams.get("sorting") === "epc asc")).toBe(true));
    fireEvent.click(screen.getByRole("button", { name: /Trạng thái/ }));
    await waitFor(() => expect(calls.some((c) => new URL(c.url).searchParams.get("sorting") === "status asc")).toBe(true));
  });

  it("thanh tiêu đề hiển thị tiêu đề và không có các nút hành động bị loại bỏ", async () => {
    wrap(<RfidPage />);
    await screen.findByText("AAAA1111BBBB2222CCCC3333");
    expect(screen.getByText("Quản lý RFID")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Tra cứu RFID/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Gán mã RFID/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Tạo mới/ })).not.toBeInTheDocument();
  });

  it("in tem theo từng sản phẩm trực tiếp từ dòng RFID chỉ cần số lượng và mẫu tem", async () => {
    wrap(<RfidPage />);
    await screen.findByText("AAAA1111BBBB2222CCCC3333");
    const actions = screen.getAllByRole("button", { name: "Thao tác" })[0]!;
    actions.focus();
    fireEvent.keyDown(actions, { key: "Enter" });
    const printItem = await screen.findByRole("menuitem", { name: "In tem" });
    fireEvent.click(printItem);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/In tem RFID · Áo thun/)).toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/Giá bán trên tem/)).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "In tem" }));
    await waitFor(() => expect(calls.find((c) => c.method === "POST")?.body).toEqual({
      skuId: "11111111-1111-4111-8111-111111111111",
      quantity: 1,
      labelTemplateId: "l1",
    }));
  });

  it("chỉ cho đổi trạng thái khi có chuyển hợp lệ và mở hộp thoại đổi trạng thái", async () => {
    wrap(<RfidPage />);
    await screen.findByText("DDDD");
    const trigger = screen.getAllByRole("button", { name: "Thao tác" })[1]!;
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: /Đổi trạng thái/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/DDDD · hiện tại: Trong kho/)).toBeInTheDocument();
    expect(within(dialog).getByRole("combobox", { name: /Trạng thái mới/ })).toHaveTextContent("Trong kho");
    fireEvent.click(within(dialog).getByRole("combobox", { name: /Trạng thái mới/ }));
    const listbox = await screen.findByRole("listbox");
    expect(within(listbox).getByText("Trong kho")).toBeInTheDocument();
    expect(within(listbox).getByText("Mới tạo")).toBeInTheDocument();
  });

  it("mở hộp thoại Sửa thẻ RFID khi bấm thao tác Sửa trên dòng", async () => {
    wrap(<RfidPage />);
    await screen.findByText("DDDD");
    const trigger = screen.getAllByRole("button", { name: "Thao tác" })[0]!;
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });
    const editItem = await screen.findByRole("menuitem", { name: /^Sửa$/ });
    fireEvent.click(editItem);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Sửa thẻ RFID/)).toBeInTheDocument();
    expect(within(dialog).getByDisplayValue("AAAA1111BBBB2222CCCC3333")).toBeInTheDocument();
    expect(within(dialog).getByText(/Áo thun/)).toBeInTheDocument();
    expect(within(dialog).queryByText("11111111-1111-4111-8111-111111111111")).not.toBeInTheDocument();
  });

  it("mở hộp thoại xác nhận xóa khi bấm thao tác Xóa trên dòng", async () => {
    wrap(<RfidPage />);
    await screen.findByText("DDDD");
    const trigger = screen.getAllByRole("button", { name: "Thao tác" })[0]!;
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });
    const deleteItem = await screen.findByRole("menuitem", { name: /^Xóa$/ });
    fireEvent.click(deleteItem);
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/Xóa thẻ RFID AAAA1111BBBB2222CCCC3333\?/)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Xóa thẻ" }));
    await waitFor(() => {
      expect(calls.some((c) => c.method === "DELETE" && c.url.includes("/rfid/t1"))).toBe(true);
    });
  });
});

describe("Cấu hình tem", () => {
  it("hiện danh sách mẫu tem với kích thước và số RFID đang dùng", async () => {
    wrap(<LabelTemplatePage />);
    expect(await screen.findByText("TEM-50X30")).toBeInTheDocument();
    expect(screen.getByText("50 × 30 mm")).toBeInTheDocument();
    expect(screen.getAllByText("Mặc định").length).toBe(2);
  });

  it("mở hộp thoại thêm mới với bố cục mặc định và chặn khi thiếu mã/tên", async () => {
    wrap(<LabelTemplatePage />);
    await screen.findByText("TEM-50X30");
    fireEvent.click(screen.getByRole("button", { name: /Thêm mẫu tem/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Thành phần trên tem")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Thêm mẫu tem" }));
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    expect(within(dialog).getAllByRole("alert").length).toBeGreaterThan(0);
  });
});
