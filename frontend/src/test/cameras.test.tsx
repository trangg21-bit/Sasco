import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CamerasPage } from "@/features/cameras/CamerasPage";
import { CameraPlaybackModal } from "@/features/cameras/components/CameraPlaybackModal";
import * as adminApi from "@/lib/admin-api";
import { RfidGateAlertView, RfidGateResolutionStatus, RfidGateStatus } from "@/lib/admin-api";

// Mock Auth
vi.mock("@/components/app/AuthProvider", () => ({
  useAuth: () => ({
    user: { id: "user-1", name: "Admin", email: "admin@sasco.vn" },
    can: () => true,
  }),
}));

// Mock Warehouses
vi.mock("@/hooks/rfid.hooks", () => ({
  useMyWarehouses: () => ({
    data: [
      { id: "wh-1", code: "CHMTT2", name: "Cửa hàng Miễn thuế T2" },
    ],
    isLoading: false,
  }),
}));

describe("Camera Monitoring & RFID Gate Integration (POC SASCO)", () => {
  it("chỉ hiển thị các camera đã cấu hình trên màn hình giám sát trực tiếp", async () => {
    const mockCameras = [
      {
        id: "cam-1",
        warehouseId: "wh-1",
        code: "CAM-CASHIER-CHMTT2",
        name: "Camera giám sát thu ngân",
        locationType: "cashier",
        locationName: "Quầy thu ngân / POS",
        streamType: "sample",
        streamUrl: "https://example.com/cashier.mp4",
        playbackSupport: true,
        isActive: true,
        sortOrder: 1,
      },
      {
        id: "cam-2",
        warehouseId: "wh-1",
        code: "CAM-TRANS-CHMTT2",
        name: "Camera giám sát giao dịch (ghi âm)",
        locationType: "transaction",
        locationName: "Quầy giao dịch & thanh toán",
        streamType: "unconfigured",
        streamUrl: "",
        playbackSupport: false,
        isActive: true,
        sortOrder: 2,
      },
      {
        id: "cam-3",
        warehouseId: "wh-1",
        code: "CAM-SHELF-CHMTT2",
        name: "Camera giám sát khu vực trưng bày / kệ hàng",
        locationType: "shelf",
        locationName: "Khu vực kệ hàng trưng bày",
        streamType: "unconfigured",
        streamUrl: "",
        playbackSupport: false,
        isActive: true,
        sortOrder: 3,
      },
      {
        id: "cam-4",
        warehouseId: "wh-1",
        code: "CAM-GATE-CHMTT2",
        name: "Camera giám sát cổng vào và lối ra",
        locationType: "gate",
        locationName: "Cổng chính - Lối ra cửa hàng",
        streamType: "webrtc",
        streamUrl: "webrtc://gateway/gate",
        playbackSupport: true,
        isActive: true,
        sortOrder: 4,
      },
    ];

    const apiSpy = vi.spyOn(adminApi, "api").mockImplementation(async (route) => {
      if (route.startsWith(adminApi.ApiRoute.Cameras)) {
        return mockCameras;
      }
      return [];
    });

    render(<CamerasPage />);

    expect(screen.getByText("Giám sát camera an ninh")).toBeInTheDocument();
    expect(screen.getByText(/Hệ thống quản lý video đa kênh/i)).toBeInTheDocument();

    // 1. Màn hình giám sát (Live): Chỉ hiện 2 camera đã cấu hình (cam-1 và cam-4)
    await waitFor(() => {
      expect(screen.getByText("Camera giám sát thu ngân")).toBeInTheDocument();
      expect(screen.getByText("Camera giám sát cổng vào và lối ra")).toBeInTheDocument();
      // 2 camera chưa cấu hình KHÔNG được render ở Live Grid
      expect(screen.queryByText("Camera giám sát giao dịch (ghi âm)")).not.toBeInTheDocument();
      expect(screen.queryByText("Camera giám sát khu vực trưng bày / kệ hàng")).not.toBeInTheDocument();
    });

    // 2. Chuyển sang tab "Danh sách Camera" -> Phải hiện đầy đủ cả 4 camera
    const configTab = screen.getByRole("button", { name: /Danh sách Camera/i });
    fireEvent.click(configTab);

    await waitFor(() => {
      expect(screen.getByText("Camera giám sát giao dịch (ghi âm)")).toBeInTheDocument();
      expect(screen.getByText("Camera giám sát khu vực trưng bày / kệ hàng")).toBeInTheDocument();
      expect(screen.getByText("CAM-CASHIER-CHMTT2")).toBeInTheDocument();
    });

    apiSpy.mockRestore();
  });

  it("hiển thị camera trực tiếp của cảnh báo và phân biệt với video xem lại", async () => {
    const mockAlert: RfidGateAlertView = {
      id: "alert-123",
      warehouseId: "wh-1",
      warehouseName: "Cửa hàng Miễn thuế T2",
      gateName: "Cổng chính - Cửa hàng T2",
      epc: "E280689400005022BDC3494C",
      tagId: "tag-1",
      skuId: "sku-1",
      skuCode: "SKU-FERRERO",
      skuName: "Socola Ferrero Rocher",
      productName: "Socola Ferrero Rocher 16 viên",
      unit: "Hộp",
      status: RfidGateStatus.Unpaid,
      alertLevel: "warning" as any,
      readCount: 2,
      firstReadAt: "2026-11-17T06:40:00.000Z",
      lastReadAt: "2026-11-17T06:40:10.000Z",
      resolutionStatus: RfidGateResolutionStatus.Open,
      resolvedAt: null,
      resolvedBy: null,
      resolvedByName: null,
      resolutionAction: null,
      resolutionNote: "",
      rawFrame: ">T3000E280689400005022BDC3494C",
      cameraId: "cam-4",
      cameraName: "Camera giám sát cổng vào và lối ra",
      cameraCode: "CAM-GATE-CHMTT2",
      playbackRef: null,
      snapshotUrl: null,
      createdAt: "2026-11-17T06:40:00.000Z",
      updatedAt: "2026-11-17T06:40:10.000Z",
    };

    const apiSpy = vi.spyOn(adminApi, "api").mockImplementation(async (route) => {
      if (route.startsWith(adminApi.ApiRoute.CamerasByGate)) return [];
      if (route.startsWith(adminApi.ApiRoute.Cameras)) return [{
        id: "cam-4", warehouseId: "wh-1", code: "CAM-GATE", name: "Camera cổng ra",
        locationType: "gate", locationName: "Cổng ra", streamType: "unconfigured",
        streamUrl: "", playbackSupport: false, isActive: true, sortOrder: 0,
      }];
      throw new Error("Unexpected API " + route);
    });
    render(<CameraPlaybackModal alert={mockAlert} open={true} onClose={() => {}} />);
    expect(screen.getByText("Camera trực tiếp tại cổng")).toBeInTheDocument();
    expect(screen.getByText(/chưa có video xem lại thời điểm cảnh báo/)).toBeInTheDocument();
    expect(screen.getByText("Socola Ferrero Rocher 16 viên")).toBeInTheDocument();
    expect(screen.getByText(/E280689400005022BDC3494C/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Camera")).toHaveValue("cam-4"));
    expect(apiSpy.mock.calls.some(([route]) => route.startsWith(adminApi.ApiRoute.CameraPlayback))).toBe(false);

    apiSpy.mockRestore();
  });
});
