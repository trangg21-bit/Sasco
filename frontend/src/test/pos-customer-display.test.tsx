import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PosCustomerDisplayPage } from "@/features/pos/PosCustomerDisplayPage";
import {
  formatProviderDisplayInfo,
  openCustomerDisplayWindow,
  publishCustomerDisplaySnapshot,
  resolveCustomerDisplayState,
} from "@/features/pos/customer-display-sync";
import {
  CustomerDisplayCheckoutMode,
  CustomerDisplayLanguage,
  CustomerDisplayStage,
  CustomerDisplaySyncKey,
  EpayProviderStatus,
} from "@/constants/pos.constants";
import {
  AppRoute,
  PosOrderStatus,
  PosPaymentMethod,
  PosPaymentStatus,
  type PaymentAttemptView,
  type SalesOrderView,
} from "@/lib/admin-api";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    search: _search,
    ...props
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    children?: ReactNode;
    to?: string;
    search?: unknown;
  }) => (
    <a href={to ?? "#"} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/app/workspace", () => ({
  useWorkspace: () => ({
    warehouse: "store-1",
    currentWarehouse: { id: "store-1", name: "Cửa hàng Miễn thuế T2" },
  }),
}));

vi.mock("qrcode", () => ({
  default: {
    toDataURL: vi.fn(async () => "data:image/png;base64,MOCKQRDATA"),
  },
}));

const baseDate = "2026-11-30T08:30:00.000Z";

function makeOrder(overrides: Partial<SalesOrderView> = {}): SalesOrderView {
  return {
    id: "order-1",
    code: "SO-CHMTT2-20261130-0002",
    warehouseId: "store-1",
    warehouseName: "Cửa hàng Miễn thuế T2",
    cashierId: "cashier-1",
    cashierName: "Thu ngân A",
    status: PosOrderStatus.Draft,
    currency: "VND",
    totalAmount: 587000,
    paidAt: null,
    passengerName: "TRAN THI BICH",
    passportNumber: "C9876543",
    passportExpiry: "2029-08-20",
    nationality: "Việt Nam",
    dateOfBirth: "1992-10-18",
    passengerType: "transit",
    flightNumber: "VN456",
    flightDestination: "Seoul Incheon (ICN)",
    purchaseCondition: null,
    sourceEventId: null,
    createdAt: baseDate,
    updatedAt: baseDate,
    lines: [
      {
        id: "line-1",
        orderId: "order-1",
        skuId: "sku-1",
        skuCode: "SKU-001",
        skuName: "Nước hoa Duty Free 100ml",
        unit: "Chai",
        quantity: 1,
        unitPrice: 587000,
        lineTotal: 587000,
        epcs: ["EPC-1"],
        rfidTags: [],
      },
    ],
    payments: [],
    ...overrides,
  };
}

class FakeBroadcastChannel {
  static instances = new Set<FakeBroadcastChannel>();
  private listeners = new Set<(event: MessageEvent) => void>();
  constructor(readonly name: string) {
    FakeBroadcastChannel.instances.add(this);
  }
  addEventListener(_type: string, cb: (event: MessageEvent) => void) {
    this.listeners.add(cb);
  }
  removeEventListener(_type: string, cb: (event: MessageEvent) => void) {
    this.listeners.delete(cb);
  }
  postMessage(data: unknown) {
    for (const peer of FakeBroadcastChannel.instances) {
      if (peer !== this && peer.name === this.name) {
        const event = { data } as MessageEvent;
        peer.listeners.forEach((cb) => cb(event));
      }
    }
  }
  close() {
    FakeBroadcastChannel.instances.delete(this);
    this.listeners.clear();
  }
}

beforeEach(() => {
  window.localStorage.clear();
  FakeBroadcastChannel.instances.clear();
  vi.stubGlobal("BroadcastChannel", FakeBroadcastChannel);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Customer display sync helpers", () => {
  it("resolves welcome, order, qr_waiting, qr_processing, and paid stages accurately", () => {
    expect(resolveCustomerDisplayState(null, CustomerDisplayCheckoutMode.None, null).stage).toBe(
      CustomerDisplayStage.Welcome,
    );

    const draftOrder = makeOrder();
    expect(
      resolveCustomerDisplayState(draftOrder, CustomerDisplayCheckoutMode.None, null).stage,
    ).toBe(CustomerDisplayStage.Order);

    const qrSession = {
      attemptId: "att-1",
      amount: 587000,
      qrData: "000201010212",
      expiresAt: "2026-11-30T09:00:00.000Z",
      providerStatus: EpayProviderStatus.Unpaid,
    };
    expect(
      resolveCustomerDisplayState(draftOrder, CustomerDisplayCheckoutMode.Qr, qrSession).stage,
    ).toBe(CustomerDisplayStage.QrWaiting);

    const processingOrder = makeOrder({
      status: PosOrderStatus.PendingPayment,
      payments: [
        {
          id: "att-1",
          orderId: "order-1",
          method: PosPaymentMethod.Qr,
          amount: 587000,
          status: PosPaymentStatus.Pending,
          referenceCode: "EPAY-001",
          failureReason: null,
          attemptedAt: baseDate,
          providerStatus: EpayProviderStatus.Processing,
        },
      ],
    });
    expect(
      resolveCustomerDisplayState(processingOrder, CustomerDisplayCheckoutMode.Qr, qrSession).stage,
    ).toBe(CustomerDisplayStage.QrProcessing);

    const paidOrder = makeOrder({
      status: PosOrderStatus.Paid,
      paidAt: baseDate,
      payments: [
        {
          id: "att-1",
          orderId: "order-1",
          method: PosPaymentMethod.Qr,
          amount: 587000,
          status: PosPaymentStatus.Success,
          referenceCode: "EPAY-TX-123",
          failureReason: null,
          attemptedAt: baseDate,
          provider: "epay",
          bankCode: "VCB",
        },
      ],
    });
    expect(
      resolveCustomerDisplayState(paidOrder, CustomerDisplayCheckoutMode.None, null).stage,
    ).toBe(CustomerDisplayStage.Paid);

    const failedQrOrder = makeOrder({
      status: PosOrderStatus.PendingPayment,
      payments: [
        {
          id: "att-1",
          orderId: "order-1",
          method: PosPaymentMethod.Qr,
          amount: 587000,
          status: PosPaymentStatus.Failed,
          referenceCode: "EPAY-ERR-1",
          failureReason: "Hết thời gian quét QR",
          attemptedAt: baseDate,
          provider: "epay",
          providerStatus: EpayProviderStatus.Failed,
        },
      ],
    });
    expect(
      resolveCustomerDisplayState(failedQrOrder, CustomerDisplayCheckoutMode.Qr, qrSession).stage,
    ).toBe(CustomerDisplayStage.Failed);
    expect(
      resolveCustomerDisplayState(failedQrOrder, CustomerDisplayCheckoutMode.None, null).stage,
    ).toBe(CustomerDisplayStage.Failed);

    const failedCardOrder = makeOrder({
      status: PosOrderStatus.PendingPayment,
      payments: [
        {
          id: "att-card-1",
          orderId: "order-1",
          method: PosPaymentMethod.Card,
          amount: 587000,
          status: PosPaymentStatus.Failed,
          referenceCode: "CARD-ERR-1",
          failureReason: "Thẻ không đủ số dư",
          attemptedAt: baseDate,
        },
      ],
    });
    expect(
      resolveCustomerDisplayState(failedCardOrder, CustomerDisplayCheckoutMode.Card, null).stage,
    ).toBe(CustomerDisplayStage.Failed);

    const cancelledOrder = makeOrder({ status: PosOrderStatus.Cancelled });
    expect(
      resolveCustomerDisplayState(cancelledOrder, CustomerDisplayCheckoutMode.None, null).stage,
    ).toBe(CustomerDisplayStage.Cancelled);
  });

  it("opens the persistent customer display route without locking an orderId in the URL", () => {
    const openSpy = vi.fn(() => ({ focus: vi.fn() }) as unknown as Window);
    vi.stubGlobal("open", openSpy);

    openCustomerDisplayWindow();

    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy).toHaveBeenCalledWith(AppRoute.PosCustomer, CustomerDisplaySyncKey.WindowName);
  });

  it("maps known bank code and payment channel for display", () => {
    const attempt: PaymentAttemptView = {
      id: "att-1",
      orderId: "order-1",
      method: PosPaymentMethod.Qr,
      amount: 587000,
      status: PosPaymentStatus.Success,
      referenceCode: "EPAY-REF-99",
      failureReason: null,
      attemptedAt: baseDate,
      provider: "epay",
      bankCode: "vcb",
      paymentChannel: "04",
      accountMasked: "****6789",
    };

    const info = formatProviderDisplayInfo(attempt, CustomerDisplayLanguage.Vi, baseDate);
    expect(info.bankDisplayName).toBe("Vietcombank");
    expect(info.bankCode).toBe("VCB");
    expect(info.channelLabel).toBe("Mobile Banking QR (EPAY)");
    expect(info.referenceCode).toBe("EPAY-REF-99");
    expect(info.accountMasked).toBe("****6789");
  });
});

describe("PosCustomerDisplayPage", () => {
  it("renders welcome screen initially and transitions live through order, QR, processing, and paid bank result", async () => {
    render(<PosCustomerDisplayPage />);

    expect(screen.getByText(/Kính chào Quý khách đến với SASCO Duty Free/)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Quay lại POS nhân viên|Back to Cashier POS/i }),
    ).not.toBeInTheDocument();

    // 1. Cashier opens order & scans product
    const draftOrder = makeOrder();
    act(() => {
      publishCustomerDisplaySnapshot({
        warehouseId: "store-1",
        warehouseName: "Cửa hàng Miễn thuế T2",
        orderId: draftOrder.id,
        order: draftOrder,
        checkoutMode: CustomerDisplayCheckoutMode.None,
        qrSession: null,
        updatedAt: Date.now(),
      });
    });

    expect(await screen.findByText("Nước hoa Duty Free 100ml")).toBeInTheDocument();
    expect(screen.getAllByText("TRAN THI BICH").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("VN456").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Seoul Incheon (ICN)").length).toBeGreaterThanOrEqual(1);
    // Passport and flight details must be visible for customer verification
    expect(screen.getByText("C9876543")).toBeInTheDocument();
    expect(screen.getByText("20/08/2029")).toBeInTheDocument();

    // 2. Cashier chooses QR payment (Ảnh 2)
    act(() => {
      publishCustomerDisplaySnapshot({
        warehouseId: "store-1",
        warehouseName: "Cửa hàng Miễn thuế T2",
        orderId: draftOrder.id,
        order: { ...draftOrder, status: PosOrderStatus.PendingPayment },
        checkoutMode: CustomerDisplayCheckoutMode.Qr,
        qrSession: {
          attemptId: "att-1",
          amount: 587000,
          qrData: "00020101021226380010A000000727",
          expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
          providerStatus: EpayProviderStatus.Unpaid,
        },
        updatedAt: Date.now(),
      });
    });

    expect(await screen.findByText("Quét mã QR")).toBeInTheDocument();
    expect(await screen.findByAltText("Mã QR thanh toán EPAY")).toHaveAttribute(
      "src",
      "data:image/png;base64,MOCKQRDATA",
    );
    expect(screen.getByText("Chờ phản hồi...")).toBeInTheDocument();

    // 3. Customer scans QR -> EPAY returns Processing (Ảnh 3)
    const processingOrder = makeOrder({
      status: PosOrderStatus.PendingPayment,
      payments: [
        {
          id: "att-1",
          orderId: "order-1",
          method: PosPaymentMethod.Qr,
          amount: 587000,
          status: PosPaymentStatus.Pending,
          referenceCode: "EPAY-TX-999",
          failureReason: null,
          attemptedAt: baseDate,
          provider: "epay",
          providerStatus: EpayProviderStatus.Processing,
        },
      ],
    });
    act(() => {
      publishCustomerDisplaySnapshot({
        warehouseId: "store-1",
        warehouseName: "Cửa hàng Miễn thuế T2",
        orderId: processingOrder.id,
        order: processingOrder,
        checkoutMode: CustomerDisplayCheckoutMode.Qr,
        qrSession: {
          attemptId: "att-1",
          amount: 587000,
          qrData: "00020101021226380010A000000727",
          providerStatus: EpayProviderStatus.Processing,
        },
        updatedAt: Date.now(),
      });
    });

    expect(await screen.findByText("Đang xử lý...")).toBeInTheDocument();

    // 4. EPAY returns Paid + bank info (Ảnh 4)
    const paidOrder = makeOrder({
      status: PosOrderStatus.Paid,
      paidAt: baseDate,
      payments: [
        {
          id: "att-1",
          orderId: "order-1",
          method: PosPaymentMethod.Qr,
          amount: 587000,
          status: PosPaymentStatus.Success,
          referenceCode: "EPAY-TX-999",
          failureReason: null,
          attemptedAt: baseDate,
          provider: "epay",
          providerStatus: EpayProviderStatus.Paid,
          bankCode: "VCB",
          bankName: "Vietcombank",
          paymentChannel: "04",
          accountMasked: "****4321",
          providerPaidAt: baseDate,
        },
      ],
    });
    act(() => {
      publishCustomerDisplaySnapshot({
        warehouseId: "store-1",
        warehouseName: "Cửa hàng Miễn thuế T2",
        orderId: paidOrder.id,
        order: paidOrder,
        checkoutMode: CustomerDisplayCheckoutMode.None,
        qrSession: null,
        updatedAt: Date.now(),
      });
    });

    expect(
      await screen.findByRole("heading", { name: "Thanh Toán Hoàn Tất", level: 2 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Đừng quên mang theo điện thoại và biên lai của bạn"),
    ).toBeInTheDocument();
    expect(screen.getByText("Vietcombank (VCB)")).toBeInTheDocument();
    expect(screen.getByText("EPAY-TX-999")).toBeInTheDocument();
    expect(screen.getByText("****4321")).toBeInTheDocument();

    // Switch language to EN
    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(screen.getByRole("heading", { name: "Payment Complete", level: 2 })).toBeInTheDocument();

    // Clicking Done returns customer screen to Welcome locally
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(await screen.findByText(/Welcome to SASCO Duty Free/)).toBeInTheDocument();
    expect(window.localStorage.getItem(CustomerDisplaySyncKey.Storage)).toBeTruthy();
  });

  it("loads an order directly when opened standalone with orderId", async () => {
    const order = makeOrder({
      status: PosOrderStatus.PendingPayment,
      payments: [
        {
          id: "att-standalone",
          orderId: "order-1",
          method: PosPaymentMethod.Qr,
          amount: 587000,
          status: PosPaymentStatus.Pending,
          referenceCode: null,
          failureReason: null,
          attemptedAt: baseDate,
          provider: "epay",
          providerStatus: EpayProviderStatus.Unpaid,
          qrCode: "000201010212STANDALONE",
          qrExpiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
        },
      ],
    });

    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      status: 200,
      text: async () => (url.includes("/pos/orders/order-1") ? JSON.stringify(order) : "{}"),
      json: async () => order,
    }));
    vi.stubGlobal("fetch", fetchMock);

    render(<PosCustomerDisplayPage orderId="order-1" />);

    await waitFor(() => {
      expect(screen.getByText("Quét mã QR")).toBeInTheDocument();
    });
    expect(await screen.findByAltText("Mã QR thanh toán EPAY")).toHaveAttribute(
      "src",
      "data:image/png;base64,MOCKQRDATA",
    );

    // Live cashier BroadcastChannel reset returns customer screen to standby background
    act(() => {
      publishCustomerDisplaySnapshot({
        warehouseId: "store-1",
        warehouseName: "Cửa hàng Miễn thuế T2",
        orderId: null,
        order: null,
        checkoutMode: CustomerDisplayCheckoutMode.None,
        qrSession: null,
        updatedAt: Date.now(),
      });
    });

    expect(
      await screen.findByText(/Kính chào Quý khách đến với SASCO Duty Free/),
    ).toBeInTheDocument();
  });

  it("displays payment failed state and returns to standby background when cashier clears transaction", async () => {
    render(<PosCustomerDisplayPage />);

    const failedOrder = makeOrder({
      status: PosOrderStatus.PendingPayment,
      payments: [
        {
          id: "att-fail-1",
          orderId: "order-1",
          method: PosPaymentMethod.Qr,
          amount: 587000,
          status: PosPaymentStatus.Failed,
          referenceCode: "EPAY-FAIL-001",
          failureReason: "Giao dịch quá hạn thanh toán",
          attemptedAt: baseDate,
          provider: "epay",
          providerStatus: EpayProviderStatus.Failed,
          paymentChannel: "04",
        },
      ],
    });

    act(() => {
      publishCustomerDisplaySnapshot({
        warehouseId: "store-1",
        warehouseName: "Cửa hàng Miễn thuế T2",
        orderId: failedOrder.id,
        order: failedOrder,
        checkoutMode: CustomerDisplayCheckoutMode.Qr,
        qrSession: {
          attemptId: "att-fail-1",
          amount: 587000,
          qrData: "000201010212",
          providerStatus: EpayProviderStatus.Failed,
        },
        updatedAt: Date.now(),
      });
    });

    expect(
      await screen.findByRole("heading", { name: "Thanh toán thất bại", level: 2 }),
    ).toBeInTheDocument();
    expect(screen.getByText("Giao dịch quá hạn thanh toán")).toBeInTheDocument();

    act(() => {
      publishCustomerDisplaySnapshot({
        warehouseId: "store-1",
        warehouseName: "Cửa hàng Miễn thuế T2",
        orderId: null,
        order: null,
        checkoutMode: CustomerDisplayCheckoutMode.None,
        qrSession: null,
        updatedAt: Date.now() + 1000,
      });
    });

    expect(
      await screen.findByText(/Kính chào Quý khách đến với SASCO Duty Free/),
    ).toBeInTheDocument();
  });
});
