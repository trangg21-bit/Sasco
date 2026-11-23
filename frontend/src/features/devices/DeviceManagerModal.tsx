import { useState } from "react";
import {
  Radio,
  ScanLine,
  FileText,
  Camera,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  Trash2,
  Cpu,
  ShieldAlert,
  ArrowRight,
  Plus,
  Edit2,
  Scale,
  Printer,
  CreditCard,
  MapPin,
  Store,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AppRoute,
  DeviceConnectionType,
  DeviceType,
  DeviceView,
  getErrorMessage,
} from "@/lib/admin-api";
import { cn } from "@/lib/utils";
import { useDevices, useDeleteDevice } from "@/hooks/devices.hooks";
import { useDeviceManager } from "./device-manager-context";
import { DeviceFormDialog } from "./DeviceFormDialog";

export function DeviceManagerModal() {
  const {
    isModalOpen,
    closeDeviceManager,
    activeTab,
    setActiveTab,
    rfidDesktop,
    rfidGate,
    passport,
    cameraScanner,
    connectedCount,
    totalDevices,
  } = useDeviceManager();

  const { data: dbDevices = [], refetch: refetchDevices, isLoading } = useDevices();
  const deleteMutation = useDeleteDevice();

  const [formOpen, setFormOpen] = useState(false);
  const [editingDevice, setEditingDevice] = useState<DeviceView | null>(null);
  const [testManualEpc, setTestManualEpc] = useState("");

  const formatTime = (d: Date) => {
    return d.toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  };

  const handleDeleteDevice = async (device: DeviceView) => {
    if (confirm(`Bạn có chắc muốn xóa thiết bị '${device.name}' (${device.code}) khỏi hệ thống?`)) {
      try {
        await deleteMutation.mutateAsync(device.id);
        toast.success(`Đã xóa thiết bị ${device.code}`);
      } catch (err) {
        toast.error(getErrorMessage(err));
      }
    }
  };

  const getDeviceIcon = (type: string) => {
    switch (type) {
      case DeviceType.RfidDesktop:
        return <Radio className="size-5" />;
      case DeviceType.RfidGate:
        return <ShieldAlert className="size-5" />;
      case DeviceType.PassportReader:
        return <FileText className="size-5" />;
      case DeviceType.BarcodeScanner:
        return <ScanLine className="size-5" />;
      case DeviceType.ElectronicScale:
        return <Scale className="size-5" />;
      case DeviceType.ThermalPrinter:
        return <Printer className="size-5" />;
      case DeviceType.PosEdc:
        return <CreditCard className="size-5" />;
      case DeviceType.NetworkCamera:
        return <Camera className="size-5" />;
      default:
        return <Cpu className="size-5" />;
    }
  };

  const getDeviceTypeName = (type: string) => {
    switch (type) {
      case DeviceType.RfidDesktop:
        return "Đầu đọc RFID bàn (UHF)";
      case DeviceType.RfidGate:
        return "Cổng an ninh RFID";
      case DeviceType.PassportReader:
        return "Máy đọc hộ chiếu";
      case DeviceType.BarcodeScanner:
        return "Máy quét mã vạch";
      case DeviceType.ElectronicScale:
        return "Cân điện tử";
      case DeviceType.ThermalPrinter:
        return "Máy in hóa đơn / tem";
      case DeviceType.PosEdc:
        return "Máy quẹt thẻ POS EDC";
      case DeviceType.NetworkCamera:
        return "Camera giám sát IP";
      default:
        return "Thiết bị ngoại vi";
    }
  };

  const getConnectionTypeName = (conn: string) => {
    switch (conn) {
      case DeviceConnectionType.Serial:
        return "WebSerial (Cổng COM/USB)";
      case DeviceConnectionType.UsbHid:
        return "USB HID (Bàn phím tự nhận)";
      case DeviceConnectionType.LocalAgent:
        return "Local Agent (127.0.0.1:18765)";
      case DeviceConnectionType.NetworkIp:
        return "Mạng IP / LAN";
      case DeviceConnectionType.Bluetooth:
        return "Bluetooth không dây";
      default:
        return conn;
    }
  };

  return (
    <>
      <Dialog open={isModalOpen} onOpenChange={(open) => !open && closeDeviceManager()}>
        <DialogContent className="w-[960px] max-w-[95vw] h-[680px] max-h-[90vh] overflow-hidden flex flex-col p-0 gap-0 rounded-2xl bg-slate-50/90 dark:bg-slate-900/90 backdrop-blur-xl border border-slate-200 dark:border-slate-800 shadow-2xl">
          {/* Header */}
          <DialogHeader className="p-6 pb-4 bg-white dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="grid size-11 place-items-center rounded-xl bg-blue-600 text-white shadow-md shadow-blue-500/20">
                  <Cpu className="size-6" />
                </div>
                <div>
                  <DialogTitle className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
                    Quản lý thiết bị ngoại vi
                    <Badge
                      variant="outline"
                      className={cn(
                        "text-xs font-semibold px-2.5 py-0.5 rounded-full border",
                        connectedCount > 0
                          ? "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800"
                          : "bg-slate-100 text-slate-600 border-slate-300 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
                      )}
                    >
                      {dbDevices.length} thiết bị trong hệ thống
                    </Badge>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Cấu hình lưu Database, hỗ trợ thêm mới linh hoạt và kết nối phần cứng thời gian thực.
                  </DialogDescription>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingDevice(null);
                    setFormOpen(true);
                  }}
                  className="h-8 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs"
                >
                  <Plus className="size-3.5 mr-1.5" />
                  Thêm thiết bị mới
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    void refetchDevices();
                    void passport.check();
                    void rfidDesktop.connect();
                  }}
                  className="h-8 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  <RefreshCw className="size-3.5 mr-1.5" />
                  Làm mới
                </Button>
              </div>
            </div>
          </DialogHeader>

          {/* Tabs & Content */}
          <Tabs
            value={activeTab}
            onValueChange={setActiveTab}
            className="flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            <div className="px-6 pt-3 pb-3 bg-white dark:bg-slate-950 border-b border-slate-200/80 dark:border-slate-800 shrink-0">
              <TabsList className="bg-slate-100/80 dark:bg-slate-900 p-1 rounded-xl h-auto flex flex-wrap gap-1">
                <TabsTrigger
                  value="all"
                  className="text-xs font-medium px-3.5 py-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-xs"
                >
                  Tất cả thiết bị ({dbDevices.length})
                </TabsTrigger>
                <TabsTrigger
                  value="rfid-desktop"
                  className="text-xs font-medium px-3.5 py-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-xs flex items-center gap-1.5"
                >
                  <Radio className="size-3.5 text-blue-600" />
                  Đầu đọc RFID bàn
                  {rfidDesktop.connected && (
                    <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="rfid-gate"
                  className="text-xs font-medium px-3.5 py-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-xs flex items-center gap-1.5"
                >
                  <ShieldAlert className="size-3.5 text-indigo-600" />
                  Cổng an ninh RFID
                  {rfidGate.connected && (
                    <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="passport"
                  className="text-xs font-medium px-3.5 py-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-xs flex items-center gap-1.5"
                >
                  <FileText className="size-3.5 text-amber-600" />
                  Máy đọc hộ chiếu
                  {passport.status === "connected" && (
                    <span className="size-2 rounded-full bg-emerald-500" />
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="scanner"
                  className="text-xs font-medium px-3.5 py-1.5 rounded-lg data-[state=active]:bg-white dark:data-[state=active]:bg-slate-800 data-[state=active]:shadow-xs flex items-center gap-1.5"
                >
                  <ScanLine className="size-3.5 text-rose-600" />
                  Máy quét & Camera
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-6 space-y-6">
              {/* TAB 1: TỔNG QUAN TẤT CẢ THIẾT BỊ (DATABASE DYNAMIC REGISTRY) */}
              <TabsContent value="all" className="m-0 space-y-4">
                {isLoading ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    Đang tải danh sách thiết bị...
                  </div>
                ) : dbDevices.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500 bg-white dark:bg-slate-950 rounded-xl border border-dashed border-slate-300 dark:border-slate-800">
                    <Cpu className="size-8 mx-auto mb-2 text-slate-400" />
                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                      Chưa có thiết bị nào trong danh mục
                    </p>
                    <p className="mt-1">
                      Bấm nút <strong>“+ Thêm thiết bị mới”</strong> để đăng ký thiết bị vào hệ thống.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {dbDevices.map((dev) => {
                      // Compute device live status
                      let isConnected = false;
                      let isConnecting = false;
                      let statusText = dev.isActive ? "Sẵn sàng" : "Ngưng dùng";
                      let badgeTone = dev.isActive ? "emerald" : "slate";

                      if (dev.type === DeviceType.RfidDesktop) {
                        isConnected = rfidDesktop.connected;
                        isConnecting = rfidDesktop.connecting;
                        statusText = isConnected
                          ? "Đã kết nối"
                          : isConnecting
                            ? "Đang mở cổng..."
                            : "Chưa kết nối";
                        badgeTone = isConnected ? "emerald" : isConnecting ? "blue" : "slate";
                      } else if (dev.type === DeviceType.RfidGate) {
                        isConnected = rfidGate.connected;
                        isConnecting = rfidGate.connecting;
                        statusText = isConnected
                          ? "Đang giám sát"
                          : isConnecting
                            ? "Đang mở..."
                            : "Chưa kết nối";
                        badgeTone = isConnected ? "emerald" : isConnecting ? "indigo" : "slate";
                      } else if (dev.type === DeviceType.PassportReader) {
                        isConnected = passport.status === "connected";
                        isConnecting = passport.status === "checking";
                        statusText =
                          passport.status === "connected"
                            ? "Sẵn sàng"
                            : passport.status === "checking"
                              ? "Đang kiểm tra..."
                              : passport.status === "update_required"
                                ? "Cần cập nhật"
                                : "Chưa mở ứng dụng";
                        badgeTone =
                          passport.status === "connected"
                            ? "emerald"
                            : passport.status === "update_required"
                              ? "rose"
                              : "slate";
                      } else if (dev.type === DeviceType.BarcodeScanner) {
                        isConnected = cameraScanner.status === "granted";
                        statusText =
                          cameraScanner.status === "granted"
                            ? "Camera sẵn sàng"
                            : "USB Keyboard sẵn sàng";
                        badgeTone = "emerald";
                      }

                      return (
                        <div
                          key={dev.id}
                          className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 shadow-xs transition-all hover:border-blue-400 group"
                        >
                          <div className="space-y-3">
                            <div className="flex items-start justify-between gap-3">
                              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400 mt-0.5">
                                  {getDeviceIcon(dev.type)}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <h4
                                    className="text-sm font-semibold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2"
                                    title={dev.name}
                                  >
                                    {dev.name}
                                  </h4>
                                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                                    Loại: {getDeviceTypeName(dev.type)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                                <span className="inline-flex items-center justify-center h-6 px-2 rounded-md font-mono text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/90 dark:border-slate-700 whitespace-nowrap shrink-0">
                                  {dev.code}
                                </span>
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "h-6 px-2.5 text-[11px] font-medium rounded-md whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 border shadow-none",
                                    badgeTone === "emerald" &&
                                      "bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-800",
                                    badgeTone === "blue" &&
                                      "bg-blue-50 text-blue-700 border-blue-300 animate-pulse dark:bg-blue-950 dark:text-blue-400",
                                    badgeTone === "indigo" &&
                                      "bg-indigo-50 text-indigo-700 border-indigo-300 animate-pulse dark:bg-indigo-950 dark:text-indigo-400",
                                    badgeTone === "rose" &&
                                      "bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950 dark:text-rose-400",
                                    badgeTone === "slate" &&
                                      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400",
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "size-1.5 rounded-full shrink-0",
                                      badgeTone === "emerald" && "bg-emerald-500",
                                      badgeTone === "blue" && "bg-blue-500",
                                      badgeTone === "indigo" && "bg-indigo-500",
                                      badgeTone === "rose" && "bg-rose-500",
                                      badgeTone === "slate" && "bg-slate-400",
                                    )}
                                  />
                                  {statusText}
                                </Badge>
                              </div>
                            </div>

                            {dev.description && (
                              <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                                {dev.description}
                              </p>
                            )}

                            <div className="text-[11px] text-slate-500 bg-slate-50 dark:bg-slate-900 rounded-md p-2 space-y-1 border border-slate-100 dark:border-slate-800">
                              <div className="flex items-center gap-1.5">
                                <span className="font-semibold text-slate-600 dark:text-slate-400">
                                  Kết nối:
                                </span>
                                <span className="font-mono text-slate-700 dark:text-slate-300">
                                  {getConnectionTypeName(dev.connectionType)}
                                </span>
                              </div>
                              {dev.warehouseName && (
                                <div className="flex items-center gap-1.5">
                                  <Store className="size-3 text-slate-400" />
                                  <span>Kho: {dev.warehouseName}</span>
                                </div>
                              )}
                              {dev.locationName && (
                                <div className="flex items-center gap-1.5">
                                  <MapPin className="size-3 text-slate-400" />
                                  <span>Vị trí: {dev.locationName}</span>
                                </div>
                              )}
                            </div>

                            {dev.type === DeviceType.RfidDesktop && rfidDesktop.error && !isConnected && (
                              <div className="mt-2 p-2 rounded bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
                                <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
                                <span>{rfidDesktop.error}</span>
                              </div>
                            )}

                            {dev.type === DeviceType.RfidGate && rfidGate.serialError && !isConnected && (
                              <div className="mt-2 p-2 rounded bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
                                <AlertCircle className="size-3.5 shrink-0 mt-0.5" />
                                <span>{rfidGate.serialError}</span>
                              </div>
                            )}
                          </div>

                          <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setEditingDevice(dev);
                                  setFormOpen(true);
                                }}
                                className="h-7 px-2 text-xs text-slate-600 hover:text-slate-900"
                                title="Sửa thông tin thiết bị"
                              >
                                <Edit2 className="size-3 mr-1" /> Sửa
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => void handleDeleteDevice(dev)}
                                className="h-7 px-2 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                                title="Xóa thiết bị"
                              >
                                <Trash2 className="size-3" />
                              </Button>
                            </div>

                            {/* Device specific quick actions */}
                            {dev.type === DeviceType.RfidDesktop ? (
                              isConnected ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void rfidDesktop.disconnect(true, true)}
                                  className="h-7 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                                >
                                  Ngắt kết nối
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  onClick={() => void rfidDesktop.connect()}
                                  disabled={isConnecting}
                                  className="h-7 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                                >
                                  {isConnecting ? "Đang mở..." : "Kết nối ngay"}
                                </Button>
                              )
                            ) : dev.type === DeviceType.RfidGate ? (
                              isConnected ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={rfidGate.disconnect}
                                  className="h-7 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                                >
                                  Ngắt cổng
                                </Button>
                              ) : (
                                <Button
                                  size="sm"
                                  onClick={rfidGate.connect}
                                  disabled={isConnecting}
                                  className="h-7 text-xs bg-indigo-600 hover:bg-indigo-700 text-white"
                                >
                                  {isConnecting ? "Đang mở..." : "Mở cổng Serial"}
                                </Button>
                              )
                            ) : dev.type === DeviceType.PassportReader ? (
                              <div className="flex items-center gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => void passport.check()}
                                  className="h-7 text-xs"
                                >
                                  Kiểm tra
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={passport.launch}
                                  className="h-7 text-xs bg-amber-600 hover:bg-amber-700 text-white"
                                >
                                  Mở app
                                </Button>
                              </div>
                            ) : dev.type === DeviceType.BarcodeScanner ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void cameraScanner.requestPermission()}
                                className="h-7 text-xs"
                              >
                                Cấp quyền Camera
                              </Button>
                            ) : (
                              <Badge variant="outline" className="text-xs text-slate-500">
                                Đã đăng ký
                              </Badge>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </TabsContent>

              {/* TAB 2: ĐẦU ĐỌC RFID BÀN (CHI TIẾT VÀ TEST QUÉT) */}
              <TabsContent value="rfid-desktop" className="m-0 space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <Radio className="size-5 text-blue-600" />
                        Đầu đọc RFID bàn (Echonix WebSerial)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Được sử dụng tại màn hình Bán hàng miễn thuế (POS) và Kiểm kê hàng hóa.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {rfidDesktop.connected ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => void rfidDesktop.disconnect(true, true)}
                          className="text-xs h-8"
                        >
                          Ngắt kết nối
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          onClick={() => void rfidDesktop.connect()}
                          disabled={rfidDesktop.connecting}
                          className="text-xs h-8 bg-blue-600 hover:bg-blue-700 text-white"
                        >
                          {rfidDesktop.connecting ? "Đang mở cổng..." : "Kết nối cổng Serial (USB)"}
                        </Button>
                      )}
                    </div>
                  </div>

                  {rfidDesktop.error && (
                    <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                      <AlertCircle className="size-4 shrink-0" />
                      <span>{rfidDesktop.error}</span>
                    </div>
                  )}

                  {/* Live Test Scanner Console */}
                  <div className="mt-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                          Khu vực quét thử nghiệm (Live Test)
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Đặt thẻ RFID lên bàn đọc, các mã nhận diện sẽ tự động xuất hiện bên dưới theo thời gian thực.
                        </p>
                      </div>
                      {rfidDesktop.recentScans.length > 0 && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={rfidDesktop.clearScans}
                          className="h-7 text-xs text-slate-500 hover:text-slate-800"
                        >
                          <Trash2 className="size-3.5 mr-1" />
                          Xóa lịch sử test
                        </Button>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 text-slate-100 p-4 font-mono text-xs max-h-56 overflow-y-auto space-y-1.5 shadow-inner">
                      {rfidDesktop.recentScans.length === 0 ? (
                        <div className="py-8 text-center text-slate-500">
                          <Radio className="size-8 mx-auto mb-2 opacity-40 animate-pulse" />
                          <p>Chưa có dữ liệu quét.</p>
                          <p className="text-[10px] text-slate-600">
                            {rfidDesktop.connected
                              ? "Đầu đọc đang mở. Hãy quẹt thẻ RFID qua đầu đọc để kiểm tra."
                              : "Vui lòng bấm 'Kết nối cổng Serial' ở trên trước khi quét."}
                          </p>
                        </div>
                      ) : (
                        rfidDesktop.recentScans.map((log) => (
                          <div
                            key={log.id}
                            className="flex items-center justify-between py-1 px-2 rounded bg-slate-800/60 border border-slate-700/50 hover:bg-slate-800 transition-colors"
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-emerald-400 font-bold">✓ EPC:</span>
                              <span className="text-slate-100 font-semibold">{log.epc}</span>
                            </div>
                            <span className="text-[10px] text-slate-400">
                              {formatTime(log.timestamp)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>

                    {/* Manual test inject */}
                    <div className="flex items-center gap-2 pt-2">
                      <input
                        type="text"
                        placeholder="Nhập mã EPC để mô phỏng quét thử..."
                        value={testManualEpc}
                        onChange={(e) => setTestManualEpc(e.target.value)}
                        className="flex-1 h-8 rounded-lg border border-slate-200 dark:border-slate-800 px-3 text-xs font-mono uppercase bg-white dark:bg-slate-900"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!testManualEpc.trim()}
                        onClick={() => {
                          if (!testManualEpc.trim()) return;
                          const epc = testManualEpc.trim().toUpperCase();
                          rfidDesktop.recentScans.unshift({
                            id: `manual-${Date.now()}`,
                            epc,
                            timestamp: new Date(),
                          });
                          setTestManualEpc("");
                        }}
                        className="h-8 text-xs"
                      >
                        Thêm mã thử
                      </Button>
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* TAB 3: CỔNG AN NINH RFID */}
              <TabsContent value="rfid-gate" className="m-0 space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <ShieldAlert className="size-5 text-indigo-600" />
                        Cổng an ninh RFID (Carina Gate)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Giám sát dòng hàng di chuyển qua cửa khẩu, phát hiện vi phạm chưa thanh toán.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        asChild
                        className="text-xs h-8"
                      >
                        <Link to={AppRoute.RfidGate} onClick={closeDeviceManager}>
                          <ExternalLink className="size-3.5 mr-1" />
                          Đến trang Giám sát cổng
                        </Link>
                      </Button>
                      {rfidGate.connected ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={rfidGate.disconnect}
                          className="text-xs h-8"
                        >
                          Ngắt cổng
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          onClick={rfidGate.connect}
                          disabled={rfidGate.connecting}
                          className="text-xs h-8 bg-indigo-600 hover:bg-indigo-700 text-white"
                        >
                          {rfidGate.connecting ? "Đang mở..." : "Mở kết nối cổng"}
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4 text-xs">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 block mb-1">Tên cổng giám sát:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{rfidGate.gateName}</span>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 block mb-1">Kho áp dụng:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {rfidGate.selectedWarehouse?.name ?? "Chưa chỉ định"}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <span className="text-slate-500 block mb-1">Tổng bản tin nhận:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">
                        {rfidGate.frameCount} frames
                      </span>
                    </div>
                  </div>

                  {rfidGate.lastRaw && (
                    <div className="mt-4 p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] border border-slate-800">
                      <div className="text-slate-400 text-[10px] mb-1">Bản tin Hex gần nhất từ Carina:</div>
                      <div className="break-all text-amber-300">{rfidGate.lastRaw}</div>
                    </div>
                  )}
                </div>
              </TabsContent>

              {/* TAB 4: MÁY ĐỌC HỘ CHIẾU */}
              <TabsContent value="passport" className="m-0 space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                        <FileText className="size-5 text-amber-600" />
                        Máy đọc hộ chiếu (Passport Reader Agent)
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Dịch vụ nền cục bộ trích xuất thông tin khách hàng từ máy quét hộ chiếu quang học/chip.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void passport.check()}
                        className="text-xs h-8"
                      >
                        <RefreshCw className="size-3 mr-1" />
                        Kiểm tra dịch vụ
                      </Button>
                      <Button
                        size="sm"
                        onClick={passport.launch}
                        className="text-xs h-8 bg-amber-600 hover:bg-amber-700 text-white"
                      >
                        Khởi chạy ứng dụng
                      </Button>
                    </div>
                  </div>

                  <div className="mt-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 space-y-3">
                    <div className="flex items-center gap-3">
                      {passport.status === "connected" ? (
                        <CheckCircle2 className="size-5 text-emerald-600" />
                      ) : passport.status === "update_required" ? (
                        <AlertCircle className="size-5 text-rose-600" />
                      ) : (
                        <XCircle className="size-5 text-slate-400" />
                      )}
                      <div>
                        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          {passport.status === "connected"
                            ? "Ứng dụng SASCO Passport Reader đang chạy và sẵn sàng"
                            : passport.status === "update_required"
                              ? "Ứng dụng cũ cần cập nhật"
                              : "Không tìm thấy dịch vụ máy đọc hộ chiếu trên máy tính"}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Địa chỉ endpoint: http://127.0.0.1:18765/health · Giao thức: sasco-passport://start
                        </p>
                      </div>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                      <p className="font-semibold">Hướng dẫn sử dụng:</p>
                      <ol className="list-decimal pl-5 space-y-1 text-slate-500">
                        <li>Cắm máy đọc hộ chiếu vào cổng USB máy tính thu ngân.</li>
                        <li>
                          Nhấn nút <strong>“Khởi chạy ứng dụng”</strong> bên trên (hoặc mở phần mềm SASCO Passport Reader từ màn hình Desktop).
                        </li>
                        <li>
                          Khi vào màn hình Bán hàng (POS), mở form thông tin hành khách và bấm “Quét hộ chiếu”.
                        </li>
                      </ol>
                    </div>
                  </div>
                </div>
              </TabsContent>

              {/* TAB 5: MÁY QUÉT MÃ VẠCH & CAMERA */}
              <TabsContent value="scanner" className="m-0 space-y-4">
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 shadow-xs space-y-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <ScanLine className="size-5 text-rose-600" />
                      Máy quét mã vạch & Camera trình duyệt
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Hỗ trợ quét thẻ lên máy bay (Boarding pass PDF417) và mã vạch hàng hóa (Barcode 1D).
                    </p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* USB HID Barcode Scanner */}
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                        <CheckCircle2 className="size-4 text-emerald-600" />
                        Máy quét USB cầm tay (HID Keyboard)
                      </div>
                      <p className="text-xs text-slate-500">
                        Tất cả các máy quét mã vạch USB cầm tay (Zebra, Honeywell, Datalogic...) chuẩn Keyboard Wedge được hỗ trợ tự động không cần cài driver.
                      </p>
                      <div className="text-[11px] font-mono text-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 p-2 rounded border border-emerald-200 dark:border-emerald-900">
                        Trạng thái: Luôn sẵn sàng nhận phím
                      </div>
                    </div>

                    {/* Camera Scanner */}
                    <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 space-y-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                        <Camera className="size-4 text-rose-600" />
                        Camera quét mã (Webcam)
                      </div>
                      <p className="text-xs text-slate-500">
                        Sử dụng camera của laptop hoặc webcam ngoài để quét mã thẻ lên tàu hoặc mã sản phẩm.
                      </p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs text-slate-500">
                          Quyền: <strong className="uppercase">{cameraScanner.status}</strong>
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void cameraScanner.requestPermission()}
                          className="h-7 text-xs"
                        >
                          Kiểm tra Camera
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </DialogContent>
      </Dialog>

      <DeviceFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        device={editingDevice}
      />
    </>
  );
}
