import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createRootRoute,
  createRoute,
  createRouter,
  createMemoryHistory,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { AppSidebar } from "@/components/app/AppSidebar";
import { NAV_SECTION_LABEL, NavSection } from "@/components/app/nav-groups";
import { TooltipProvider } from "@/components/ui/tooltip";
import {
  SessionManagementPage,
  OpeningStockPage,
  SalesPage,
  ExpectedStockPage,
  ScanPage,
  DifferencesPage,
  HandoverPage,
} from "@/features/inventory-audits";
import {
  AUDIT_SCREENS,
  validateAuditSearch,
  AuditAction,
  AuditApi,
  AuditRead,
  AuditSnapshot,
  AuditStatus,
  AuditTab,
  AuditDifferenceKind,
  AuditDifferenceStatus,
  AuditReason,
} from "@/constants/inventory-audit.constants";
import { AppRoute, Permission } from "@/lib/admin-api";
import type { AuditDetail, AuditOptions } from "@/types/inventory-audit.types";

const access = vi.hoisted(() => ({ permissions: [] as string[] }));
vi.mock("@/components/app/AuthProvider", () => ({
  userInitials: () => "NV",
  useAuth: () => ({
    user: { id: "u1", name: "Nhân viên POC", email: "poc@test.invalid" },
    can: (...permissions: string[]) => permissions.some((p) => access.permissions.includes(p)),
  }),
}));
vi.mock("@/components/app/workspace", () => ({ useWorkspace: () => ({ warehouse: "all" }) }));
const calls: { path: string; body: Record<string, unknown> }[] = [];
const options: AuditOptions = {
  warehouses: [{ id: "w1", code: "W1", name: "Cửa hàng POC" }],
  areas: [],
  shifts: [{ id: "s1", code: "CA1", name: "Ca sáng" }],
  users: [{ id: "u1", name: "Nhân viên POC", warehouseIds: ["w1"] }],
};
let detail: AuditDetail;
let hasSessions = true;
function initial(): AuditDetail {
  return {
    audit: {
      id: "a1",
      code: "KK-TEST",
      warehouseId: "w1",
      warehouseName: "Cửa hàng POC",
      warehouseCode: "W1",
      areaId: null,
      areaName: null,
      shiftId: "s1",
      shiftName: "Ca sáng",
      businessDate: "2026-11-13",
      startedAt: "2026-11-13T01:00Z",
      cutoffAt: "2026-11-13T09:00Z",
      snapshotAt: "2026-11-13T09:00Z",
      openingSource: "previous_handover",
      previousAuditId: "prev",
      selectedRunId: null,
      status: AuditStatus.Draft,
      giverId: "u1",
      giverName: "Nhân viên POC",
      receiverId: "u1",
      receiverName: "Nhân viên POC",
      giverConfirmedAt: null,
      receiverConfirmedAt: null,
      handoverBasis: null,
      countedAt: null,
      closedAt: null,
      note: "",
    },
    lines: [
      {
        id: "l1",
        skuId: "sku1",
        skuCode: "SKU-01",
        productName: "Nước hoa POC",
        groupName: "Nước hoa",
        unitName: "Chai",
        openingQuantity: 2,
        receiptQuantity: 0,
        returnQuantity: 0,
        soldQuantity: 0,
        issueQuantity: 0,
        adjustmentQuantity: 0,
        expectedQuantity: 2,
        actualQuantity: null,
        differenceQuantity: null,
        handoverQuantity: null,
      },
    ],
    tags: Object.values(AuditSnapshot)
      .filter((k) => k !== AuditSnapshot.Handover)
      .flatMap((kind) =>
        ["AAA", "BBB"].map((epc) => ({
          id: `${kind}-${epc}`,
          skuId: "sku1",
          tagId: epc,
          epc,
          snapshotKind: kind,
          lastSeenAt: null,
          lastSeenLocation: null,
          lastSeenDevice: null,
        })),
      ),
    movements: [],
    movementTags: [],
    runs: [],
    reads: [],
    differences: [],
    adjustments: [],
    evidence: [],
    events: [],
  };
}
const json = (data: unknown) => ({
  ok: true,
  status: 200,
  json: async () => structuredClone(data),
});
beforeEach(() => {
  hasSessions = true;
  access.permissions = Object.values(Permission);
  calls.length = 0;
  detail = initial();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname.replace(/^\/api/, "");
      if (!init?.method) {
        if (path.endsWith(`/${AuditApi.Options}`)) return json(options);
        if (path === AuditApi.Root)
          return json({
            items: hasSessions ? [detail.audit] : [],
            total: hasSessions ? 1 : 0,
            page: 1,
            pageSize: 10,
          });
        if (path === `${AuditApi.Root}/a1`) return json(detail);
        // Ảnh đại diện ở thanh trên / thanh bên lấy từ hồ sơ cá nhân
        if (path === "/auth/profile")
          return json({
            name: "Tester",
            email: "tester@test.invalid",
            active: true,
            lastLogin: null,
            createdAt: "2026-11-01T00:00Z",
            avatar: null,
            shift: null,
            groups: [],
            warehouses: [],
          });
      }
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      calls.push({ path, body });
      if (path.endsWith(`/${AuditAction.StartShift}`)) {
        detail.audit.status = AuditStatus.Working;
        detail.audit.startedAt = "2026-11-13T01:00Z";
        detail.audit.openedAt = "2026-11-13T01:00Z";
      }
      if (path.endsWith(`/${AuditAction.Snapshot}`)) {
        detail.audit.status = AuditStatus.Draft;
        detail.audit.cutoffAt = "2026-11-13T09:00Z";
        detail.audit.snapshotAt = "2026-11-13T09:00Z";
      }
      if (path.endsWith(`/${AuditAction.StartScan}`)) {
        detail.audit.status = AuditStatus.Counting;
        detail.audit.selectedRunId = "r1";
        detail.runs = [
          {
            id: "r1",
            runNo: 1,
            status: "scanning",
            deviceCode: "RFID-POC",
            startedAt: "2026-11-13T09:00Z",
            finishedAt: null,
            manualCount: null,
          },
        ];
      }
      if (path.endsWith(`/${AuditAction.Reads}`))
        detail.reads = [
          {
            id: "read1",
            runId: "r1",
            epc: "AAA",
            skuId: "sku1",
            classification: AuditRead.Valid,
            readCount: 2,
            firstReadAt: "2026-11-13T09:00Z",
            lastReadAt: "2026-11-13T09:00Z",
          },
        ];
      if (path.endsWith(`/${AuditAction.Complete}`)) {
        detail.audit.status = AuditStatus.Reconciling;
        detail.runs[0]!.status = "completed";
        detail.runs[0]!.finishedAt = "2026-11-13T09:01Z";
        detail.lines[0]!.actualQuantity = 1;
        detail.lines[0]!.differenceQuantity = -1;
        detail.differences = [
          {
            id: "d1",
            runId: "r1",
            epc: "BBB",
            skuId: "sku1",
            kind: AuditDifferenceKind.Missing,
            status: AuditDifferenceStatus.Open,
            reasonCode: null,
            reasonNote: "",
            lastSeenAt: null,
            lastSeenLocation: null,
            lastSeenDevice: null,
          },
        ];
      }
      if (path.endsWith(`/${AuditAction.Resolve}`)) {
        detail.differences[0]!.status = AuditDifferenceStatus.Accepted;
        detail.differences[0]!.reasonCode = AuditReason.UnpaidExit;
      }
      return json({ id: "a1" });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const auditPages = {
  [AuditTab.Opening]: OpeningStockPage,
  [AuditTab.Sales]: SalesPage,
  [AuditTab.Expected]: ExpectedStockPage,
  [AuditTab.Scan]: ScanPage,
  [AuditTab.Differences]: DifferencesPage,
  [AuditTab.Handover]: HandoverPage,
};
function mount(entry: string = AppRoute.InventoryAuditSessions, collapsed = false) {
  const root = createRootRoute({
    component: () => (
      <>
        <TooltipProvider>
          <AppSidebar collapsed={collapsed} onToggle={() => {}} />
        </TooltipProvider>
        <Outlet />
      </>
    ),
  });
  const parent = createRoute({
    getParentRoute: () => root,
    path: AppRoute.InventoryAudit,
    validateSearch: validateAuditSearch,
    component: Outlet,
  });
  const index = createRoute({
    getParentRoute: () => parent,
    path: "sessions",
    component: SessionManagementPage,
  });
  const children = AUDIT_SCREENS.map((item) =>
    createRoute({
      getParentRoute: () => parent,
      path: item.screen,
      component: auditPages[item.screen],
    }),
  );
  const router = createRouter({
    routeTree: root.addChildren([parent.addChildren([index, ...children])]),
    history: createMemoryHistory({ initialEntries: [entry] }),
    defaultPendingMinMs: 0,
  });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
async function openSession() {
  const router = mount();
  fireEvent.click(await screen.findByText("KK-TEST"));
  await screen.findByRole("dialog", { name: "Chi tiết phiên giao ca" });
  fireEvent.click(await screen.findByRole("button", { name: "Mở tồn đầu ca" }));
  await screen.findByRole("heading", { name: "Tồn đầu ca", level: 1 });
  return router;
}
async function visit(label: string) {
  fireEvent.click(screen.getByRole("link", { name: label }));
  await screen.findByRole("heading", { name: label, level: 1 });
}

describe("Kiểm kê và giao ca", () => {
  it("starts a scheduled shift before taking the final stock snapshot", async () => {
    detail.audit.status = AuditStatus.Scheduled;
    detail.audit.startedAt = null;
    detail.audit.cutoffAt = null;
    detail.audit.snapshotAt = null;
    detail.audit.openingSource = null;
    detail.lines = [];
    detail.tags = [];
    mount(`${AppRoute.InventoryAuditOpening}?auditId=a1`);
    const start = await screen.findByRole("button", { name: "Bắt đầu ca" });
    expect(
      screen.queryByRole("button", { name: "Bắt đầu kiểm kê cuối ca" }),
    ).not.toBeInTheDocument();
    fireEvent.click(start);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Bắt đầu ca" }));
    const snapshot = await screen.findByRole("button", { name: "Bắt đầu kiểm kê cuối ca" });
    expect(calls.some((c) => c.path.endsWith(`/${AuditAction.StartShift}`))).toBe(true);
    expect(calls.some((c) => c.path.endsWith(`/${AuditAction.Snapshot}`))).toBe(false);
    fireEvent.click(snapshot);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Bắt đầu kiểm kê cuối ca" }));
    await waitFor(() =>
      expect(calls.some((c) => c.path.endsWith(`/${AuditAction.Snapshot}`))).toBe(true),
    );
  });
  it("opens read-only session details in a sidebar and stays on the session list", async () => {
    const router = mount();
    fireEvent.click(await screen.findByText("KK-TEST"));
    const sidebar = await screen.findByRole("dialog", { name: "Chi tiết phiên giao ca" });
    expect(await screen.findByText("Tổng hợp hàng hóa")).toBeInTheDocument();
    expect(screen.getByText("Bên giao xác nhận")).toBeInTheDocument();
    expect(screen.getByText("Bên nhận xác nhận")).toBeInTheDocument();
    expect(screen.getByText("Lịch sử thao tác")).toBeInTheDocument();
    expect(sidebar.querySelector("input,textarea")).toBeNull();
    expect(router.state.location.pathname).toBe(AppRoute.InventoryAuditSessions);
    expect(calls).toHaveLength(0);
  });
  it.each([
    { to: AppRoute.InventoryAuditOpening, column: /Tồn đầu ca/ },
    { to: AppRoute.InventoryAuditSales, column: /Đơn bán/ },
    { to: AppRoute.InventoryAuditExpected, column: /Trả lại/ },
    { to: AppRoute.InventoryAuditScan, column: /Đọc lần đầu/ },
    { to: AppRoute.InventoryAuditDifferences, column: /Sai lệch/ },
    { to: AppRoute.InventoryAuditHandover, column: /Đã bàn giao/ },
  ])("shows the screen's own fields at $to even without sessions", async ({ to, column }) => {
    hasSessions = false;
    mount(to);
    await screen.findByText(/Chưa có phiên giao ca trong phạm vi kho này/);
    expect(screen.getByRole("columnheader", { name: column })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /Phiên kiểm kê/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Tạo phiên giao ca" })).not.toBeInTheDocument();
    expect(screen.queryByText("SKU-01")).not.toBeInTheDocument();
  });
  it.each(AUDIT_SCREENS)(
    "opens $label directly from its own URL with the chosen session",
    async (item) => {
      const router = mount(`${item.to}?auditId=a1`);
      await screen.findByRole("heading", { name: item.label, level: 1 });
      expect(router.state.location.pathname).toBe(item.to);
      expect(router.state.location.search).toMatchObject({ auditId: "a1" });
      expect(await screen.findByLabelText("Phiên giao ca")).toBeInTheDocument();
      expect(screen.queryByRole("tab")).not.toBeInTheDocument();
      expect(screen.getByRole("link", { name: item.label })).toHaveAttribute(
        "aria-current",
        "page",
      );
    },
  );
  it("keeps the session across menu navigation and browser Back/Forward", async () => {
    const router = await openSession();
    await visit("Hàng bán trong ca");
    expect(router.state.location.pathname).toBe(AppRoute.InventoryAuditSales);
    expect(router.state.location.search).toMatchObject({ auditId: "a1" });
    await act(async () => {
      router.history.back();
    });
    await screen.findByRole("heading", { name: "Tồn đầu ca", level: 1 });
    expect(router.state.location.search).toMatchObject({ auditId: "a1" });
    await act(async () => {
      router.history.forward();
    });
    await screen.findByRole("heading", { name: "Hàng bán trong ca", level: 1 });
    expect(router.state.location.search).toMatchObject({ auditId: "a1" });
  });
  it("choosing a session on a screen stays on that screen", async () => {
    const router = mount(AppRoute.InventoryAuditExpected);
    fireEvent.click(await screen.findByLabelText("Phiên giao ca"));
    fireEvent.click(await screen.findByRole("option", { name: /KK-TEST/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ auditId: "a1" }));
    expect(await screen.findByText("SKU-01")).toBeInTheDocument();
    expect(screen.getByText(/Dự kiến = Đầu ca/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(AppRoute.InventoryAuditExpected);
  });
  it("renders a static section heading with peer navigation links", async () => {
    await openSession();
    expect(
      screen.getByText(NAV_SECTION_LABEL[NavSection.Stocktake], { selector: "p" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: NAV_SECTION_LABEL[NavSection.Stocktake] }),
    ).not.toBeInTheDocument();
    const sessionLink = screen.getByRole("link", { name: "Quản lý phiên giao ca" });
    for (const item of AUDIT_SCREENS) {
      const link = screen.getByRole("link", { name: item.label });
      expect(link.querySelector("svg")).not.toBeNull();
      expect(link.closest("li")?.parentElement).toBe(sessionLink.closest("li")?.parentElement);
    }
  });
  it("keeps every screen accessible as an icon link when the sidebar is collapsed", async () => {
    mount(`${AppRoute.InventoryAuditOpening}?auditId=a1`, true);
    await screen.findByRole("heading", { name: "Tồn đầu ca", level: 1 });
    for (const item of AUDIT_SCREENS)
      expect(screen.getByRole("link", { name: item.label })).toHaveAttribute(
        "href",
        `${item.to}?auditId=a1`,
      );
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
  it("opens real API session data and presents all six screens", async () => {
    await openSession();
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    for (const item of AUDIT_SCREENS)
      expect(screen.getByRole("link", { name: item.label })).toHaveAttribute(
        "href",
        `${item.to}?auditId=a1`,
      );
    expect(await screen.findByText("SKU-01")).toBeInTheDocument();
    await visit("Hàng bán trong ca");
    expect(await screen.findByText(/Chưa có giao dịch bán thành công/)).toBeInTheDocument();
    await visit("Tồn dự kiến cuối ca");
    expect(await screen.findByText(/Dự kiến = Đầu ca/)).toBeInTheDocument();
  });
  it("starts a scan, submits normalized EPCs and requires unsent input to be handled before completing", async () => {
    await openSession();
    await visit("Quét tồn thực tế cuối ca");
    fireEvent.click(screen.getByRole("button", { name: "Bắt đầu quét" }));
    const input = await screen.findByLabelText("EPC nhận được");
    fireEvent.change(input, { target: { value: "aaa\naaa" } });
    expect(screen.getByRole("button", { name: /Kết thúc & đối chiếu/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Ghi nhận EPC \(2\)/ }));
    await waitFor(() =>
      expect(calls.find((c) => c.path.endsWith(`/${AuditAction.Reads}`))?.body["epcs"]).toEqual([
        "AAA",
        "AAA",
      ]),
    );
    await waitFor(() => expect(screen.getByLabelText("EPC nhận được")).toHaveValue(""));
    fireEvent.click(screen.getByRole("button", { name: /Kết thúc & đối chiếu/ }));
    await waitFor(() =>
      expect(calls.some((c) => c.path.endsWith(`/${AuditAction.Complete}`))).toBe(true),
    );
    await visit("Xử lý sai lệch");
    expect(await screen.findByText("BBB")).toBeInTheDocument();
    await visit("Chốt tồn & giao ca");
    expect(await screen.findByRole("button", { name: /Xác nhận kiểm đếm/ })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Chốt tồn & giao ca/ })).toBeDisabled();
  });
  it("read permission alone hides creation and scan mutation controls", async () => {
    access.permissions = [Permission.AuditsRead];
    await openSession();
    expect(screen.queryByRole("button", { name: /Hủy phiên/ })).not.toBeInTheDocument();
    await visit("Quét tồn thực tế cuối ca");
    expect(screen.queryByRole("button", { name: "Bắt đầu quét" })).not.toBeInTheDocument();
  });
  it("closed sessions show the result without editing controls", async () => {
    detail.audit.status = AuditStatus.Closed;
    detail.audit.closedAt = "2026-11-13T09:01Z";
    await openSession();
    await visit("Chốt tồn & giao ca");
    expect(await screen.findByText(/Đã hoàn tất bàn giao lúc/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Chốt tồn & giao ca/ })).not.toBeInTheDocument();
  });
});
