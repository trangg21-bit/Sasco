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
import { useEchonixReader } from "@/features/pos/hooks/useEchonixReader";
import { checkPassportReader, PassportServiceStatus } from "@/features/pos/passport-reader-connection";
import { useGateMonitoring } from "@/features/rfid-gate/gate-monitoring-context";

export interface DeviceScanLog {
  id: string;
  epc: string;
  timestamp: Date;
}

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
    check: () => Promise<PassportServiceStatus | undefined>;
    connect: () => Promise<PassportServiceStatus | undefined>;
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

  const [passportStatus, setPassportStatus] = useState<PassportServiceStatus>(PassportServiceStatus.Checking);
  const passportRequest = useRef<{
    controller: AbortController;
    connect: boolean;
    result: Promise<PassportServiceStatus | undefined>;
  } | null>(null);

  const checkPassport = useCallback((connect = false) => {
    if (passportRequest.current) {
      if (!connect || passportRequest.current.connect) return passportRequest.current.result;
      passportRequest.current.controller.abort();
    }
    const controller = new AbortController();
    const result = checkPassportReader(controller.signal, connect)
      .then((status) => {
        if (controller.signal.aborted) return;
        setPassportStatus(status);
        return status;
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) throw error;
        return undefined;
      })
      .finally(() => {
        if (passportRequest.current?.controller === controller) passportRequest.current = null;
      });
    passportRequest.current = { controller, connect, result };
    return result;
  }, []);

  useEffect(() => {
    const checkWhenVisible = () => {
      if (document.visibilityState !== "hidden") void checkPassport();
    };
    checkWhenVisible();
    const interval = window.setInterval(checkWhenVisible, 2000);
    document.addEventListener("visibilitychange", checkWhenVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", checkWhenVisible);
      passportRequest.current?.controller.abort();
      passportRequest.current = null;
    };
  }, [checkPassport]);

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
  const [activeTab, setActiveTab] = useState("rfid-desktop");

  const openDeviceManager = useCallback((tab = "rfid-desktop") => {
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
    void checkCameraPermission();
  }, [checkCameraPermission]);

  // Overall counts
  const totalDevices = 4;
  const connectedCount = useMemo(() => {
    let count = 0;
    if (echonix.connected) count++;
    if (gateMonitoring.connected) count++;
    if (passportStatus === PassportServiceStatus.Connected) count++;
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
      check: checkPassport,
      connect: () => checkPassport(true),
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
