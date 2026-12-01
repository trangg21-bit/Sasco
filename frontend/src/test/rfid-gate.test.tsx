import type { CarinaReport } from "@/lib/carina-reader";
import type { ReactNode } from "react";
import { GateMonitoringProvider } from "@/features/rfid-gate/GateMonitoringProvider";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render as testingRender, screen, waitFor } from "@testing-library/react";
import { RfidGatePage } from "@/features/rfid-gate/RfidGatePage";
import { parseCarinaReport } from "@/lib/carina-reader";
import { gateAlarm } from "@/lib/gate-alarm";
import * as adminApi from "@/lib/admin-api";

const render = (ui: ReactNode) => testingRender(<GateMonitoringProvider>{ui}</GateMonitoringProvider>);
vi.mock("@tanstack/react-router", () => ({ Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a> }));
vi.mock("@/components/app/workspace", () => ({ useWorkspace: () => ({ warehouse: "wh-1" }) }));

const serialFrames = vi.hoisted(() => ({ receive: null as null | ((report: CarinaReport) => void) }));
vi.mock("@/features/rfid-gate/hooks/useGateSerialReader", () => ({
  useGateSerialReader: ({ onFrame }: { onFrame: (report: CarinaReport) => void }) => {
    serialFrames.receive = onFrame;
    return { connected: false, connecting: false, error: null, lastRaw: "", lastReceivedAt: null, frameCount: 0, connect: vi.fn(), disconnect: vi.fn() };
  },
}));

// Mock Auth
vi.mock("@/components/app/AuthProvider", () => ({
  useAuth: () => ({
    user: { id: "user-1", name: "Admin", email: "admin@sasco.vn" },
    can: () => true,
  }),
}));

// Mock MyWarehouses hook
vi.mock("@/hooks/rfid.hooks", () => ({
  useMyWarehouses: () => ({
    data: [
      { id: "wh-1", code: "CH-T2", name: "Cửa hàng Miễn thuế T2" },
      { id: "wh-2", code: "KHO-TONG", name: "Kho Tổng Tân Sơn Nhất" },
    ],
    isLoading: false,
  }),
}));

describe("RFID Exit Gate Monitoring (Giám sát cổng ra)", () => {
  it("trích xuất mã EPC từ bản tin Carina chuẩn >T3000...", () => {
    const raw = ">T3000E280689400005022BDC3494C";
    const report = parseCarinaReport(raw);
    expect(report).not.toBeNull();
    expect(report?.pc).toBe("3000");
    expect(report?.epc).toBe("E280689400005022BDC3494C");
  });

  it("hiển thị đúng giao diện Giám sát cổng ra với các thông số kết nối", () => {
    render(<RfidGatePage />);

    expect(screen.getByText("Giám sát cổng ra RFID")).toBeInTheDocument();
    expect(screen.getByText(/Cửa hàng \/ Kho giám sát/)).toBeInTheDocument();
    expect(screen.getByDisplayValue("Cổng chính - Cửa hàng T2")).toBeInTheDocument();
    expect(screen.getByText("CHƯA KẾT NỐI")).toBeInTheDocument();
    expect(screen.getByText("Mở Quản lý thiết bị ngoại vi để kết nối")).toBeInTheDocument();
  });

  it("chuyển đổi qua lại giữa Tab Nhật ký trực tiếp và Lịch sử cảnh báo cổng", () => {
    render(<RfidGatePage />);

    const historyTab = screen.getByRole("button", { name: /Lịch sử cảnh báo cổng/i });
    fireEvent.click(historyTab);

    expect(
      screen.getByText(/Lịch sử cảnh báo cổng an ninh/i),
    ).toBeInTheDocument();

    const realtimeTab = screen.getByRole("button", { name: /Nhật ký quét trực tiếp/i });
    fireEvent.click(realtimeTab);

    expect(
      screen.getByText(/Nhật ký đọc thẻ theo thời gian thực/i),
    ).toBeInTheDocument();
  });

  it("bật tắt âm báo qua GateAlarmAudio", () => {
    gateAlarm.setMuted(false);
    expect(gateAlarm.isMuted()).toBe(false);

    gateAlarm.toggleMute();
    expect(gateAlarm.isMuted()).toBe(true);
    expect(gateAlarm.isPlaying()).toBe(false);

    gateAlarm.setMuted(false);
    expect(gateAlarm.isMuted()).toBe(false);
  });

  it("hiển thị nhắc nhở khi phát hiện hàng chưa thanh toán", async () => {
    const apiSpy = vi.spyOn(adminApi, "api").mockImplementation(async (route, method, body: any) => {
      if (route === adminApi.ApiRoute.RfidGateVerify) {
        return {
          epc: body.epc,
          status: "unpaid",
          alertLevel: "warning",
          shouldAlarm: true,
          message: "CẢNH BÁO: Hàng chưa thanh toán (Socola Ferrero Rocher)!",
          tag: {
            id: "tag-1",
            skuCode: "SKU-FERRERO",
            skuName: "Socola Ferrero Rocher",
            productName: "Socola Ferrero Rocher 16 viên",
            unit: "Hộp",
            status: "in_stock",
            warehouseId: "wh-1",
            warehouseName: "Cửa hàng Miễn thuế T2",
          },
          alert: {
            id: "alert-1",
            warehouseId: "wh-1",
            warehouseName: "Cửa hàng Miễn thuế T2",
            gateName: "Cổng chính - Cửa hàng T2",
            epc: body.epc,
            skuCode: "SKU-FERRERO",
            skuName: "Socola Ferrero Rocher",
            productName: "Socola Ferrero Rocher 16 viên",
            status: "unpaid",
            alertLevel: "warning",
            readCount: 1,
            firstReadAt: new Date().toISOString(),
            lastReadAt: new Date().toISOString(),
            resolutionStatus: "open",
            resolvedAt: null,
            resolvedBy: null,
            resolvedByName: null,
            resolutionAction: null,
            resolutionNote: "",
            rawFrame: `>T3000${body.epc}`,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        };
      }
      if (route.startsWith(adminApi.ApiRoute.Cameras)) return [];
      return {};
    });

    render(<RfidGatePage />);

    await act(async () => { serialFrames.receive?.({ raw: ">T3000E280689400005022BDC3494C", pc: "3000", epc: "E280689400005022BDC3494C" }); });

    await waitFor(() => {
      expect(apiSpy).toHaveBeenCalledWith(
        adminApi.ApiRoute.RfidGateVerify,
        "POST",
        expect.objectContaining({ epc: "E280689400005022BDC3494C" }),
      );
    });

    expect(
      await screen.findByRole("region", { name: "Cảnh báo an ninh cổng ra" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Socola Ferrero Rocher 16 viên")[0]).toBeInTheDocument();

    apiSpy.mockRestore();
  });

  it("xử lý hàng đã thanh toán: phân loại Đã thanh toán, không tạo cảnh báo đỏ", async () => {
    const apiSpy = vi.spyOn(adminApi, "api").mockImplementation(async (route, method, body: any) => {
      if (route === adminApi.ApiRoute.RfidGateVerify) {
        return {
          epc: body.epc,
          status: "paid",
          alertLevel: "normal",
          shouldAlarm: false,
          message: "Hàng đã thanh toán hợp lệ - Không báo động.",
          tag: {
            id: "tag-2",
            skuCode: "SKU-COFFEE",
            skuName: "Cà phê Trung Nguyên",
            productName: "Cà phê Trung Nguyên Legend",
            unit: "Hộp",
            status: "sold",
            warehouseId: null,
            warehouseName: null,
          },
          alert: null,
        };
      }
      if (route.startsWith(adminApi.ApiRoute.Cameras)) return [];
      return {};
    });

    render(<RfidGatePage />);

    await act(async () => { serialFrames.receive?.({ raw: ">T3000E280PAID0000000000000001", pc: "3000", epc: "E280PAID0000000000000001" }); });

    await waitFor(() => {
      expect(apiSpy).toHaveBeenCalledWith(
        adminApi.ApiRoute.RfidGateVerify,
        "POST",
        expect.objectContaining({ epc: "E280PAID0000000000000001" }),
      );
    });

    // Phân loại "Đã thanh toán" xuất hiện trong bảng Realtime
    expect(await screen.findByText("Đã thanh toán")).toBeInTheDocument();
    // Không có banner đỏ
    expect(screen.queryByText(/Cảnh báo an ninh cổng ra/i)).toBeNull();

    apiSpy.mockRestore();
  });
});
