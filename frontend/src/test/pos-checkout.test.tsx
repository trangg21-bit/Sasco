import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PosPage } from "@/features/pos";
import { readCustomerDisplaySnapshot } from "@/features/pos/customer-display-sync";
import { CustomerDisplayCheckoutMode, CustomerDisplayMessageType } from "@/constants/pos.constants";
import { PosOrderStatus, PosPaymentMethod, PosPaymentStatus, type SalesOrderView } from "@/lib/admin-api";

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  workspace: { warehouse: "store-1", setWarehouse: vi.fn(), setLockReason: vi.fn() },
  devices: { rfidDesktop: { connected: false }, openDeviceManager: vi.fn(), subscribeEpcs: vi.fn(() => () => {}) },
}));

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => mocks.navigate,
  useSearch: () => ({ orderId: "order-1" }),
}));
vi.mock("@/components/app/workspace", () => ({ useWorkspace: () => mocks.workspace }));
vi.mock("@/features/devices", () => ({ useDeviceManager: () => mocks.devices }));
vi.mock("qrcode", () => ({
  default: {
    toDataURL: vi.fn(async () => "data:image/png;base64,MOCKPOSQR"),
  },
}));

const date = "2026-11-27T08:00:00.000Z";
const draft: SalesOrderView = {
  id: "order-1", code: "SO-T2-0001", warehouseId: "store-1", warehouseName: "Cửa hàng T2",
  cashierId: "cashier-1", cashierName: "Thu ngân A", status: PosOrderStatus.Draft, currency: "VND",
  totalAmount: 150000, paidAt: null, passengerName: "Khách A", passportNumber: "P123456",
  passportExpiry: null, nationality: null, dateOfBirth: null, passengerType: null, flightNumber: "VN123",
  flightDestination: "Singapore", purchaseCondition: null, sourceEventId: null, createdAt: date, updatedAt: date,
  lines: [{
    id: "line-1", orderId: "order-1", skuId: "sku-1", skuCode: "SP-001", skuName: "Sản phẩm mẫu",
    unit: "Cái", quantity: 1, unitPrice: 150000, lineTotal: 150000, epcs: [], rfidTags: [],
  }],
  payments: [],
};

function mockApi({ alreadyPaid = false, failFirstCardConfirmation = false, firstQrStatus }: {
  alreadyPaid?: boolean;
  failFirstCardConfirmation?: boolean;
  firstQrStatus?: Promise<void>;
} = {}) {
  let method: string = PosPaymentMethod.Qr;
  const paid = (): SalesOrderView => ({
    ...draft, status: PosOrderStatus.Paid, paidAt: date,
    payments: [{
      id: "p1", orderId: draft.id, method, amount: draft.totalAmount, status: PosPaymentStatus.Success,
      referenceCode: "REF-001", failureReason: null, attemptedAt: date,
    }],
  });
  let order = alreadyPaid ? paid() : draft;
  let failCard = failFirstCardConfirmation;
  let qrChecks = 0;
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace(/^\/api/, "");
    const json = (value: unknown, status = 200) => ({
      status, ok: status < 400, text: async () => JSON.stringify(value), json: async () => value,
    });
    if (path === "/cameras") return json([]);
    if (path === "/pos/orders") return json({ items: [], total: 0 });
    if (path === "/pos/orders/order-1") return json(order);
    if (path === "/pos/orders/order-1/payments") {
      ({ method } = JSON.parse(String(init?.body)));
      order = { ...draft, status: PosOrderStatus.PendingPayment };
      return json({
        attemptId: "p1",
        amount: draft.totalAmount,
        method,
        ...(method === PosPaymentMethod.Qr
          ? { qrData: "000201010212MOCKQR", paymentUrl: "https://epay.example/qr" }
          : {}),
      });
    }
    if (path === "/pos/orders/order-1/payments/p1/status") {
      if (++qrChecks === 1 && firstQrStatus) {
        const pending = order;
        await firstQrStatus;
        return json(pending);
      }
      order = paid();
      return json(order);
    }
    if (path === "/pos/orders/order-1/payments/p1/simulate") {
      if (failCard) {
        failCard = false;
        return json({ message: "Lỗi xác nhận" }, 500);
      }
      order = paid();
      return json(order);
    }
    return json({ message: "unexpected request" }, 404);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const openCheckout = async () => {
  fireEvent.click(await screen.findByRole("button", { name: "Thanh toán đơn hàng" }));
};

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

it("shows a success popup after QR confirmation, then offers both documents and a new transaction", async () => {
  let releaseFirstStatus = () => {};
  const firstQrStatus = new Promise<void>((resolve) => { releaseFirstStatus = () => resolve(); });
  const fetch = mockApi({ firstQrStatus });
  render(<PosPage />);
  await openCheckout();
  fireEvent.click(screen.getByRole("button", { name: /Ví điện tử/ }));
  const checkStatus = await screen.findByRole("button", { name: "Kiểm tra thanh toán" });
  expect(screen.getByText("Quét mã QR")).toBeInTheDocument();
  expect(screen.getByText("Đang chờ khách hàng quét mã QR")).toBeInTheDocument();
  expect(screen.getByText("Mã QR đã hiển thị trên màn hình khách hàng")).toBeInTheDocument();
  expect(await screen.findByAltText("Mã QR thanh toán")).toHaveAttribute(
    "src",
    "data:image/png;base64,MOCKPOSQR",
  );
  fireEvent.click(checkStatus);
  fireEvent.click(checkStatus);
  const success = await screen.findByRole("dialog", { name: "Thanh toán thành công" });
  await act(async () => releaseFirstStatus());
  expect(within(success).queryByRole("button", { name: /In hóa đơn|In biên lai/ })).not.toBeInTheDocument();
  fireEvent.click(within(success).getByRole("button", { name: "Hoàn tất" }));
  expect(await screen.findByText("Kết quả giao dịch")).toBeInTheDocument();
  expect(screen.getByText("REF-001")).toBeInTheDocument();
  expect(screen.getByText("Sản phẩm mẫu")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Thanh toán đơn hàng" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "In hóa đơn" }));
  const invoice = await screen.findByRole("dialog", { name: "Hóa đơn bán hàng miễn thuế" });
  expect(within(invoice).getByAltText("EPAY")).toBeInTheDocument();
  expect(within(invoice).queryByAltText("SASCO")).not.toBeInTheDocument();
  expect(within(invoice).queryByText("Hợp lệ")).not.toBeInTheDocument();
  expect(within(invoice).getByRole("button", { name: "In hóa đơn" })).toBeInTheDocument();
  fireEvent.click(within(invoice).getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("button", { name: "In biên lai" }));
  const receipt = await screen.findByRole("dialog", { name: "Biên lai bán hàng miễn thuế" });
  expect(within(receipt).getByAltText("EPAY")).toBeInTheDocument();
  expect(within(receipt).getByText("EPAY")).toBeInTheDocument();
  expect(within(receipt).queryByAltText("SASCO")).not.toBeInTheDocument();
  expect(within(receipt).queryByText("Hợp lệ")).not.toBeInTheDocument();
  expect(within(receipt).getByRole("button", { name: "In biên lai" })).toBeInTheDocument();
  fireEvent.click(within(receipt).getByRole("button", { name: "Close" }));
  fireEvent.click(screen.getByRole("button", { name: "Tạo giao dịch mới" }));
  expect(await screen.findByText(/Tiếp nhận khách & Thông tin chuyến bay/)).toBeInTheDocument();
  expect(mocks.navigate).toHaveBeenCalledWith({ search: {}, replace: true });
  expect(fetch.mock.calls.some(([url]) => url.endsWith("/cancel"))).toBe(false);
});

it("opens the result directly when restoring a paid order", async () => {
  mockApi({ alreadyPaid: true });
  render(<PosPage />);
  expect(await screen.findByText("Kết quả giao dịch")).toBeInTheDocument();
  expect(screen.queryByRole("dialog", { name: "Thanh toán thành công" })).not.toBeInTheDocument();
  expect(mocks.devices.subscribeEpcs).not.toHaveBeenCalled();
});

it("keeps the card dialog open after a failed API request and shows success after retry", async () => {
  const fetch = mockApi({ failFirstCardConfirmation: true });
  render(<PosPage />);
  await openCheckout();
  fireEvent.click(screen.getByRole("button", { name: /Thẻ ngân hàng/ }));
  fireEvent.change(await screen.findByLabelText(/Số thẻ thanh toán/), { target: { value: "4111 1111 1111 1111" } });
  const confirm = screen.getByRole("button", { name: "Xác nhận quẹt thẻ" });
  fireEvent.click(confirm);
  await waitFor(() => {
    expect(fetch.mock.calls.filter(([url]) => url.endsWith("/simulate"))).toHaveLength(1);
    expect(confirm).toBeEnabled();
  });
  expect(screen.queryByRole("dialog", { name: "Thanh toán thành công" })).not.toBeInTheDocument();
  fireEvent.click(confirm);
  expect(await screen.findByRole("dialog", { name: "Thanh toán thành công" })).toBeInTheDocument();
});

it("resets the customer display to default standby state when cashier navigates away from POS", async () => {
  mockApi();
  const posted: unknown[] = [];
  class SpyChannel {
    constructor(public name: string) {}
    addEventListener() {}
    removeEventListener() {}
    postMessage(data: unknown) {
      posted.push(data);
    }
    close() {}
  }
  vi.stubGlobal("BroadcastChannel", SpyChannel);

  const view = render(<PosPage />);
  await openCheckout();
  fireEvent.click(screen.getByRole("button", { name: /Ví điện tử/ }));

  await waitFor(() => {
    expect(readCustomerDisplaySnapshot()).toMatchObject({
      orderId: "order-1",
      checkoutMode: CustomerDisplayCheckoutMode.Qr,
    });
  });

  view.unmount();

  expect(readCustomerDisplaySnapshot()).toMatchObject({
    orderId: null,
    order: null,
    checkoutMode: CustomerDisplayCheckoutMode.None,
    qrSession: null,
  });
  expect(posted.at(-1)).toMatchObject({
    type: CustomerDisplayMessageType.Snapshot,
    payload: {
      orderId: null,
      order: null,
      checkoutMode: CustomerDisplayCheckoutMode.None,
      qrSession: null,
    },
  });
});
