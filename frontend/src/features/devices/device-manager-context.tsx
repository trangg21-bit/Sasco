import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { useEchonixReader } from "@/features/pos/hooks/useEchonixReader";
import { PassportReaderConnection } from "@/features/pos/passport-reader-connection";
import { useGateMonitoring } from "@/features/rfid-gate/gate-monitoring-context";

export interface DeviceScanLog {
  id: string;
  epc: string;
  timestamp: Date;
}

export type PassportServiceStatus = "unknown" | "checking" | "connected" | "disconnected" | "update_required";
export type CameraAccessStatus = "unknown" | "prompt" | "granted" | "denied";

export interface DeviceManagerContextValue {
  // Desktop RFID Reader (Echonix)
  rfidDesktop: {
    connected: boolean;
    connecting: boolean;
    error: string | null;
    connect: () => Promise<void>;
    disconnect: (forget?: boolean, manual?: boolean) => Promise<void>;
    recentScans: DeviceScanLog[];
    clearScans: () => void;
  };
  subscribeEpcs: (callback: (epcs: string[]) => void) => () => void;

  // Gate RFID Reader (Carina)
  rfidGate: ReturnType<typeof useGateMonitoring>;

  // Passport Reader
  passport: {
    status: PassportServiceStatus;
    version?: string | undefined;
    check: (showNotification?: boolean | undefined) => Promise<void>;
    launch: () => void;
  };

  // Barcode / Camera
  cameraScanner: {
    status: CameraAccessStatus;
    requestPermission: () => Promise<void>;
  };

  // Modal controls
  isModalOpen: boolean;
  activeTab: string;
  openDeviceManager: (tab?: string) => void;
  closeDeviceManager: () => void;
  setActiveTab: (tab: string) => void;

  // Overall status summary
  connectedCount: number;
  totalDevices: number;
}

const DeviceManagerContext = createContext<DeviceManagerContextValue | null>(null);

export function DeviceManagerProvider({ children }: { children: ReactNode }) {
  const [recentScans, setRecentScans] = useState<DeviceScanLog[]>([]);
  const subscribersRef = useRef<Set<(epcs: string[]) => void>>(new Set());

  // Subscribe callback for pages (e.g. POS page)
  const subscribeEpcs = useCallback((callback: (epcs: string[]) => void) => {
    subscribersRef.current.add(callback);
    return () => {
      subscribersRef.current.delete(callback);
    };
  }, []);

  // Handler when Echonix reader detects EPCs
  const handleEpcs = useCallback((epcs: string[]) => {
    const now = new Date();
    const newLogs: DeviceScanLog[] = epcs.map((epc, i) => ({
      id: `${Date.now()}-${i}-${epc}`,
      epc,
      timestamp: now,
    }));
    setRecentScans((prev) => [...newLogs, ...prev].slice(0, 50));

    // Notify all active page subscribers
    for (const sub of subscribersRef.current) {
      try {
        sub(epcs);
      } catch (err) {
        console.error("Lỗi khi chuyển mã quét cho subscriber:", err);
      }
    }
  }, []);

  // Echonix Desktop RFID reader hook
  const echonix = useEchonixReader(handleEpcs);

  const clearScans = useCallback(() => {
    setRecentScans([]);
  }, []);

  // Gate RFID monitoring
  const gateMonitoring = useGateMonitoring();

  // Passport reader service state
  const [passportStatus, setPassportStatus] = useState<PassportServiceStatus>("unknown");
  const [passportVersion, setPassportVersion] = useState<string | undefined>(undefined);

  const checkPassport = useCallback(async (showNotification = false) => {
    setPassportStatus("checking");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    try {
      const response = await fetch(
        PassportReaderConnection.BaseUrl + PassportReaderConnection.HealthRoute,
        {
          signal: controller.signal,
          cache: "no-store",
          credentials: "omit",
        },
      );
      if (!response.ok) {
        setPassportStatus("disconnected");
        if (showNotification) {
          toast.error("Không thể kết nối máy đọc hộ chiếu (chưa cắm thiết bị hoặc ứng dụng chưa chạy).");
        }
        return;
      }
      const body = (await response.json()) as { available?: boolean; version?: string };
      if (body && body.available === true) {
        if (body.version !== PassportReaderConnection.Version) {
          setPassportStatus("update_required");
          setPassportVersion(body.version);
          if (showNotification) {
            toast.warning(`Máy đọc hộ chiếu đang chạy phiên bản cũ (${body.version}). Vui lòng cập nhật.`);
          }
        } else {
          setPassportStatus("connected");
          setPassportVersion(body.version);
          if (showNotification) {
            toast.success("Máy đọc hộ chiếu đang hoạt động và sẵn sàng.");
          }
        }
      } else {
        setPassportStatus("disconnected");
        if (showNotification) {
          toast.error("Không tìm thấy máy đọc hộ chiếu (thiết bị chưa sẵn sàng).");
        }
      }
    } catch {
      setPassportStatus("disconnected");
      if (showNotification) {
        toast.error("Không tìm thấy máy đọc hộ chiếu (chưa cắm thiết bị hoặc dịch vụ local chưa khởi chạy).");
      }
    } finally {
      clearTimeout(timer);
    }
  }, []);

  const launchPassport = useCallback(() => {
    toast.info("Đang khởi động ứng dụng đọc hộ chiếu...", { id: "passport-launch" });
    try {
      window.location.assign(PassportReaderConnection.LaunchUrl);
    } catch (err) {
      console.warn("Không thể mở sasco-passport://", err);
    }

    // Sau khi mở protocol, kiểm tra lại trạng thái kết nối
    setTimeout(async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1500);
      try {
        const response = await fetch(
          PassportReaderConnection.BaseUrl + PassportReaderConnection.HealthRoute,
          {
            signal: controller.signal,
            cache: "no-store",
            credentials: "omit",
          },
        );
        if (response.ok) {
          const body = (await response.json()) as { available?: boolean; version?: string };
          if (body?.available) {
            setPassportStatus("connected");
            setPassportVersion(body.version);
            toast.success("Đã khởi động và kết nối máy đọc hộ chiếu thành công!", { id: "passport-launch" });
            return;
          }
        }
        setPassportStatus("disconnected");
        toast.error(
          "Không thể mở ứng dụng máy đọc hộ chiếu (chưa cắm thiết bị phần cứng hoặc chưa cài đặt ứng dụng).",
          { id: "passport-launch", duration: 5000 },
        );
      } catch {
        setPassportStatus("disconnected");
        toast.error(
          "Không thể mở ứng dụng máy đọc hộ chiếu (chưa cắm thiết bị phần cứng hoặc chưa cài đặt ứng dụng).",
          { id: "passport-launch", duration: 5000 },
        );
      } finally {
        clearTimeout(timer);
      }
    }, 2500);
  }, []);

  // Camera permission check
  const [cameraStatus, setCameraStatus] = useState<CameraAccessStatus>("unknown");
  const checkCameraPermission = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.permissions) {
      setCameraStatus("prompt");
      return;
    }
    try {
      const status = await navigator.permissions.query({ name: "camera" });
      setCameraStatus(status.state as CameraAccessStatus);
      status.onchange = () => {
        setCameraStatus(status.state as CameraAccessStatus);
      };
    } catch {
      setCameraStatus("prompt");
    }
  }, []);

  const requestCameraPermission = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setCameraStatus("denied");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      // Release stream immediately
      for (const track of stream.getTracks()) {
        track.stop();
      }
      setCameraStatus("granted");
    } catch {
      setCameraStatus("denied");
    }
  }, []);

  // Modal UI state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("all");

  const openDeviceManager = useCallback((tab = "all") => {
    setActiveTab(tab);
    setIsModalOpen(true);
    void checkPassport();
    void checkCameraPermission();
  }, [checkPassport, checkCameraPermission]);

  const closeDeviceManager = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  // Initial check on mount
  useEffect(() => {
    void checkPassport();
    void checkCameraPermission();
  }, [checkPassport, checkCameraPermission]);

  // Overall counts
  const totalDevices = 4;
  const connectedCount = useMemo(() => {
    let count = 0;
    if (echonix.connected) count++;
    if (gateMonitoring.connected) count++;
    if (passportStatus === "connected") count++;
    if (cameraStatus === "granted") count++;
    return count;
  }, [echonix.connected, gateMonitoring.connected, passportStatus, cameraStatus]);

  const value: DeviceManagerContextValue = {
    rfidDesktop: {
      connected: echonix.connected,
      connecting: echonix.connecting,
      error: echonix.error,
      connect: echonix.connect,
      disconnect: echonix.disconnect,
      recentScans,
      clearScans,
    },
    subscribeEpcs,
    rfidGate: gateMonitoring,
    passport: {
      status: passportStatus,
      version: passportVersion,
      check: checkPassport,
      launch: launchPassport,
    },
    cameraScanner: {
      status: cameraStatus,
      requestPermission: requestCameraPermission,
    },
    isModalOpen,
    activeTab,
    openDeviceManager,
    closeDeviceManager,
    setActiveTab,
    connectedCount,
    totalDevices,
  };

  return (
    <DeviceManagerContext.Provider value={value}>
      {children}
    </DeviceManagerContext.Provider>
  );
}

export function useDeviceManager() {
  const ctx = useContext(DeviceManagerContext);
  if (!ctx) {
    throw new Error("useDeviceManager must be used within a DeviceManagerProvider");
  }
  return ctx;
}
