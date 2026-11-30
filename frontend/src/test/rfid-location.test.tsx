import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { AssignLocationDialog } from "@/features/rfid/components/AssignLocationDialog";
import { WarehouseType } from "@/lib/admin-api";
import { RfidStatus, type RfidTag } from "@/types/rfid.types";

const device=vi.hoisted(()=>({captureEpcs:vi.fn()}));
let emit:(report:{raw:string;pc:string;epc:string})=>void;
vi.mock("@/features/rfid-gate/gate-monitoring-context", () => ({
  useGateMonitoring: () => ({ connected: true, captureEpcs: device.captureEpcs, connect: vi.fn() }),
}));
const warehouses = [
  { id: "w1", code: "T2", name: "Cửa hàng T2", type: WarehouseType.Store },
  { id: "w2", code: "K2", name: "Kho khác", type: WarehouseType.Warehouse },
];
const areas = [
  { id: "a1", warehouseId: "w1", code: "BK", name: "Quầy bánh kẹo" },
  { id: "a2", warehouseId: "w1", code: "NH", name: "Quầy nước hoa" },
  { id: "b1", warehouseId: "w2", code: "B1", name: "Kệ kho khác" },
];
const tag = (epc: string, overrides: Partial<RfidTag> = {}): RfidTag => ({
  id: epc,
  epc,
  skuId: "s1",
  skuCode: "BANH",
  skuName: "Bánh hộp",
  productName: "Bánh",
  unit: "hộp",
  status: RfidStatus.InStock,
  warehouseId: "w1",
  warehouseName: "Cửa hàng T2",
  areaId: null,
  areaName: null,
  areaCode: null,
  receiptLineId: "l1",
  labelTemplateId: null,
  labelTemplateName: null,
  stockedAt: null,
  voidReason: null,
  createdAt: "",
  updatedAt: "",
  ...overrides,
});
let records: Record<string, RfidTag>;
const posts: { warehouseId: string; areaId: string; epcs: string[] }[] = [];
const done = vi.fn(),
  close = vi.fn();
beforeEach(() => {
  device.captureEpcs.mockImplementation(fn=>{emit=fn;return ()=>{};});
  records = {
    AABB: tag("AABB"),
    CCDD: tag("CCDD", { status: RfidStatus.Sold, warehouseId: null, warehouseName: null }),
  };
  posts.length = 0;
  done.mockReset();
  close.mockReset();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = new URL(url);
      let data: unknown;
      if (u.pathname.endsWith("/rfid/lookup")) {
        const epcs = u.searchParams.get("epc")!.split(",");
        data = {
          items: epcs.flatMap((e) => (records[e] ? [records[e]] : [])),
          notFound: epcs.filter((e) => !records[e]),
        };
      } else if (u.pathname.endsWith("/inventory-audits/locations")) {
        const body = JSON.parse(String(init!.body));
        posts.push(body);
        data = { assigned: body.epcs?.length ?? body.placements.reduce(
          (total: number, placement: { epcs: string[] }) => total + placement.epcs.length, 0,
        ) };
      } else if (u.pathname.endsWith("/receipts/r1/reads"))
        data = [{ tagId: "t1", epc: "AABB", lineId: "l1" }];
      else throw new Error(`Unexpected API ${url}`);
      return { ok: true, status: 200, text: async () => JSON.stringify(data) };
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());
const show = (tags: RfidTag[] | null = null, receipt = false, defaultWarehouseId?: string) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <AssignLocationDialog
        open
        tags={tags}
        receipt={receipt ? { id: "r1", code: "PN-001", warehouseId: "w2" } : null}
        {...(defaultWarehouseId !== undefined ? { defaultWarehouseId } : {})}
        warehouses={warehouses}
        areas={areas}
        onDone={done}
        onClose={close}
      />
    </QueryClientProvider>,
  );
const chooseArea = async (name = "BK · Quầy bánh kẹo") => {
  fireEvent.click(screen.getByRole("button", { name: /Gán vào kệ/ }));
  fireEvent.click(await screen.findByRole("combobox", { name: /Quầy \/ kệ đích/ }));
  fireEvent.click(await screen.findByText(name));
  fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }));
};

it("filters product groups, selects all visible items or a subset, and keeps staged shelves across filters", async () => {
  records = {
    AABB: tag("AABB", { productGroupId: "beauty", productGroupName: "Mỹ phẩm" }),
    EEFF: tag("EEFF", { skuId: "s2", productGroupId: "beauty", productGroupName: "Mỹ phẩm" }),
    FFAA: tag("FFAA", { skuId: "s3", productGroupId: "drinks", productGroupName: "Đồ uống" }),
  };
  show(Object.values(records), false, "w1");
  await screen.findByText("AABB");
  const filter = screen.getByRole("combobox", { name: "Nhóm hàng hóa" });
  fireEvent.click(filter);
  fireEvent.click(await screen.findByText("Mỹ phẩm (2)"));
  expect(screen.queryByRole("checkbox", { name: "Chọn EPC FFAA" })).not.toBeInTheDocument();
  const all = screen.getByRole("checkbox", { name: "Chọn tất cả món hợp lệ" });
  fireEvent.click(all);
  expect(screen.getByRole("button", { name: "Gán vào kệ (2)" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "Chọn EPC EEFF" }));
  await chooseArea();
  expect(screen.getByText("Quầy bánh kẹo · 1 món")).toBeInTheDocument();
  fireEvent.click(filter);
  fireEvent.click(await screen.findByText("Đồ uống (1)"));
  expect(screen.queryByRole("button", { name: /Gán vào kệ/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "Chọn EPC FFAA" }));
  await chooseArea("NH · Quầy nước hoa");
  expect(screen.getByText("Quầy bánh kẹo · 1 món")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Xếp 2 sản phẩm/ }));
  await waitFor(() => expect(posts).toEqual([{
    warehouseId: "w1",
    placements: [{ areaId: "a1", epcs: ["AABB"] }, { areaId: "a2", epcs: ["FFAA"] }],
  }]));
});

it("keeps selected items across group filters and assigns selections from multiple groups onto one shelf", async () => {
  records = {
    AABB: tag("AABB", { productGroupId: "beauty", productGroupName: "Mỹ phẩm" }),
    EEFF: tag("EEFF", { skuId: "s2", productGroupId: "beauty", productGroupName: "Mỹ phẩm" }),
    FFAA: tag("FFAA", { skuId: "s3", productGroupId: "drinks", productGroupName: "Đồ uống" }),
  };
  show(Object.values(records), false, "w1");
  await screen.findByText("AABB");

  const filter = screen.getByRole("combobox", { name: "Nhóm hàng hóa" });
  fireEvent.click(filter);
  fireEvent.click(await screen.findByText("Mỹ phẩm (2)"));
  fireEvent.click(screen.getByRole("checkbox", { name: "Chọn EPC AABB" }));
  expect(screen.getByText("1 đang chọn")).toBeInTheDocument();
  expect(screen.getByText("Đang chọn 1 sản phẩm")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Gán vào kệ (1)" })).toBeInTheDocument();

  // Switch to another group: AABB from Mỹ phẩm MUST remain checked
  fireEvent.click(filter);
  fireEvent.click(await screen.findByText("Đồ uống (1)"));
  expect(screen.getByText("1 đang chọn")).toBeInTheDocument();
  expect(screen.getByText("Đang chọn 1 sản phẩm (0 trong nhóm này)")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Gán vào kệ (1)" })).toBeInTheDocument();
  expect(screen.getByRole("checkbox", { name: "Chọn tất cả món hợp lệ" })).not.toBeChecked();

  // Pick FFAA in Đồ uống too -> both AABB + FFAA are staged together onto 1 shelf
  fireEvent.click(screen.getByRole("checkbox", { name: "Chọn EPC FFAA" }));
  expect(screen.getByText("2 đang chọn")).toBeInTheDocument();
  expect(screen.getByText("Đang chọn 2 sản phẩm (1 trong nhóm này)")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Gán vào kệ (2)" })).toBeInTheDocument();
  await chooseArea("BK · Quầy bánh kẹo");
  expect(screen.getByText("Quầy bánh kẹo · 2 món")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: /Xếp 2 sản phẩm/ }));
  await waitFor(() => expect(posts).toEqual([{
    warehouseId: "w1",
    areaId: "a1",
    epcs: ["AABB", "FFAA"],
  }]));
});

it("deduplicates item EPCs, blocks sold tags and submits valid shelf placement", async () => {
  show([records["AABB"]!, records["AABB"]!, records["CCDD"]!]);
  await screen.findByText("AABB");
  fireEvent.click(screen.getByRole("combobox", { name: "Kho / cửa hàng" }));
  fireEvent.click(await screen.findByText("T2 · Cửa hàng T2"));
  await screen.findByText(/Không thể xếp kệ · Đã bán/);
  await chooseArea();
  const save = screen.getByRole("button", { name: /Xếp 1 sản phẩm/ });
  expect(save).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Gỡ thẻ không hợp lệ" }));
  expect(save).toBeEnabled();
  fireEvent.click(save);
  await waitFor(() => expect(posts).toEqual([{ warehouseId: "w1", areaId: "a1", epcs: ["AABB"] }]));
  expect(done).toHaveBeenCalledOnce();
  expect(close).toHaveBeenCalledOnce();
});

it("recognizes goods already on the target shelf without submitting again", async () => {
  records["AABB"] = tag("AABB", { status: RfidStatus.OnShelf, areaId: "a1", areaName: "Quầy bánh kẹo" });
  show([records["AABB"]]);
  await screen.findByText("AABB");
  expect(screen.getByText("Quầy bánh kẹo")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Xếp 0 sản phẩm/ })).toBeDisabled();
  expect(posts).toHaveLength(0);
});

it("clears target shelf when changing warehouse and blocks cross-warehouse placement", async () => {
  show([records["AABB"]!]);
  await screen.findByText("AABB");
  await chooseArea();
  fireEvent.click(screen.getByRole("combobox", { name: "Kho / cửa hàng" }));
  fireEvent.click(await screen.findByText("K2 · Kho khác"));
  expect(screen.queryByRole("button", { name: /Gán vào kệ/ })).not.toBeInTheDocument();
  expect(screen.getByText("Không thuộc kho đã chọn")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Xếp 0 sản phẩm/ })).toBeDisabled();
  expect(posts).toHaveLength(0);
});

it("refreshes tag state before saving and refuses a tag sold since the dialog opened", async () => {
  show([records["AABB"]!]);
  await screen.findByText("AABB");
  await chooseArea();
  records["AABB"] = tag("AABB", { status: RfidStatus.Sold, warehouseId: null });
  fireEvent.click(screen.getByRole("button", { name: /Xếp 1 sản phẩm/ }));
  expect(await screen.findByText(/Không thể xếp kệ · Đã bán/)).toBeInTheDocument();
  expect(posts).toHaveLength(0);
});

it("moves a received EPC from the receipt warehouse to a selected store shelf", async () => {
  records["AABB"] = tag("AABB", { warehouseId: "w2", warehouseName: "Kho khác" });
  show(null, true);
  await screen.findByText("AABB");
  expect(screen.getByRole("heading", { name: "Đưa hàng lên kệ" })).toBeInTheDocument();
  expect(screen.getByText("Phiếu PN-001")).toBeInTheDocument();
  const store = screen.getByRole("combobox", { name: "Cửa hàng" });
  expect(store).toBeEnabled();
  expect(store).toHaveTextContent("Chọn cửa hàng");
  fireEvent.click(store);
  expect(screen.queryByText("K2 · Kho khác")).not.toBeInTheDocument();
  fireEvent.click(await screen.findByText("T2 · Cửa hàng T2"));
  await chooseArea();
  fireEvent.click(screen.getByRole("button", { name: /Xếp 1 sản phẩm/ }));
  await waitFor(() => expect(posts[0]).toEqual({ receiptId: "r1", warehouseId: "w1", areaId: "a1", epcs: ["AABB"] }));
});

it("pre-selects the active header store for receipt putaway while keeping it editable", async () => {
  records["AABB"] = tag("AABB", { warehouseId: "w2", warehouseName: "Kho khác" });
  show(null, true, "w1");
  await screen.findByText("AABB");
  const store = screen.getByRole("combobox", { name: "Cửa hàng" });
  expect(store).toBeEnabled();
  expect(store).toHaveTextContent("T2 · Cửa hàng T2");
  await chooseArea();
  fireEvent.click(screen.getByRole("button", { name: /Xếp 1 sản phẩm/ }));
  await waitFor(() => expect(posts[0]).toEqual({ receiptId: "r1", warehouseId: "w1", areaId: "a1", epcs: ["AABB"] }));
});

it("accepts a scanned EPC once and identifies an unregistered EPC before saving", async () => {
  show();
  fireEvent.click(screen.getByRole("combobox", { name: "Kho / cửa hàng" }));
  fireEvent.click(await screen.findByText("T2 · Cửa hàng T2"));
  expect(screen.queryByLabelText("EPC thực tế")).not.toBeInTheDocument();
  await act(async()=>emit({raw:"",pc:"",epc:"AABB"}));
  await screen.findByText("AABB");
  await act(async()=>{emit({raw:"",pc:"",epc:"AABB"});emit({raw:"",pc:"",epc:"FFFF"});});
  await screen.findByText("Không tìm thấy EPC");
  await chooseArea();
  expect(screen.getByText("2 món trong danh sách")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Xếp 1 sản phẩm/ })).toBeDisabled();
});

it("assigns three EPCs of one SKU to one shelf and the fourth to another in one request", async () => {
  const epcs = ["AABB", "BBDD", "EEFF", "FFAA"];
  for (const epc of epcs) records[epc] = tag(epc);
  show(epcs.map((epc) => records[epc]!));
  const fourth = await screen.findByRole("checkbox", { name: "Chọn EPC FFAA" });
  fireEvent.click(fourth);
  await chooseArea();
  fireEvent.click(fourth);
  await chooseArea("NH · Quầy nước hoa");
  expect(screen.getByText("Quầy bánh kẹo · 3 món")).toBeInTheDocument();
  expect(screen.getByText("Quầy nước hoa · 1 món")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Xếp 4 sản phẩm/ }));
  await waitFor(() => expect(posts).toEqual([{
    warehouseId: "w1",
    placements: [
      { areaId: "a1", epcs: epcs.slice(0, 3) },
      { areaId: "a2", epcs: epcs.slice(3) },
    ],
  }]));
});
