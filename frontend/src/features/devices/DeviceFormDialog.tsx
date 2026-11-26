import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DeviceConnectionType,
  DeviceType,
  DeviceView,
  getErrorMessage,
} from "@/lib/admin-api";
import { useCreateDevice, useUpdateDevice } from "@/hooks/devices.hooks";
import { useMyWarehouses } from "@/hooks/rfid.hooks";

interface DeviceFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  device?: DeviceView | null;
}

export function DeviceFormDialog({
  open,
  onOpenChange,
  device,
}: DeviceFormDialogProps) {
  const isEdit = !!device;
  const { data: warehouses = [] } = useMyWarehouses();
  const createMutation = useCreateDevice();
  const updateMutation = useUpdateDevice();

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<string>(DeviceType.RfidDesktop);
  const [connectionType, setConnectionType] = useState<string>(DeviceConnectionType.Serial);
  const [warehouseId, setWarehouseId] = useState<string>("");
  const [locationName, setLocationName] = useState("");
  const [description, setDescription] = useState("");
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (device) {
      setCode(device.code);
      setName(device.name);
      setType(device.type);
      setConnectionType(device.connectionType);
      setWarehouseId(device.warehouseId ?? "");
      setLocationName(device.locationName);
      setDescription(device.description);
      setIsActive(device.isActive);
    } else {
      // Defaults for new device
      setCode("");
      setName("");
      setType(DeviceType.RfidDesktop);
      setConnectionType(DeviceConnectionType.Serial);
      setWarehouseId(warehouses[0]?.id ?? "");
      setLocationName("");
      setDescription("");
      setIsActive(true);
    }
  }, [device, open, warehouses]);

  // Auto-suggest connection type when device type changes
  const handleTypeChange = (newType: string) => {
    setType(newType);
    if (newType === DeviceType.RfidDesktop || newType === DeviceType.RfidGate || newType === DeviceType.ElectronicScale) {
      setConnectionType(DeviceConnectionType.Serial);
    } else if (newType === DeviceType.PassportReader) {
      setConnectionType(DeviceConnectionType.LocalAgent);
    } else if (newType === DeviceType.BarcodeScanner) {
      setConnectionType(DeviceConnectionType.UsbHid);
    } else if (newType === DeviceType.NetworkCamera || newType === DeviceType.PosEdc) {
      setConnectionType(DeviceConnectionType.NetworkIp);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      toast.error("Vui lòng nhập mã và tên thiết bị.");
      return;
    }

    try {
      if (isEdit) {
        await updateMutation.mutateAsync({
          id: device.id,
          body: {
            code: code.trim().toUpperCase(),
            name: name.trim(),
            type,
            connectionType,
            warehouseId: warehouseId || null,
            locationName: locationName.trim(),
            description: description.trim(),
            isActive,
          },
        });
        toast.success("Cập nhật thông tin thiết bị thành công!");
      } else {
        await createMutation.mutateAsync({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          type,
          connectionType,
          warehouseId: warehouseId || null,
          locationName: locationName.trim(),
          description: description.trim(),
          isActive,
        });
        toast.success("Thêm thiết bị mới vào hệ thống thành công!");
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] max-w-lg flex-col gap-0 overflow-hidden p-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl">
        <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12">
          <DialogTitle className="text-base font-bold text-slate-900 dark:text-slate-100">
            {isEdit ? "Chỉnh sửa thông tin thiết bị" : "Đăng ký thiết bị ngoại vi mới"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Mã thiết bị <span className="text-rose-500">*</span>
              </label>
              <Input
                placeholder="VD: RFID-POS-02"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="h-9 text-xs font-mono uppercase"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Loại thiết bị <span className="text-rose-500">*</span>
              </label>
              <Select value={type} onValueChange={handleTypeChange}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Chọn loại thiết bị" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={DeviceType.RfidDesktop} className="text-xs">
                    Đầu đọc RFID bàn (UHF)
                  </SelectItem>
                  <SelectItem value={DeviceType.RfidGate} className="text-xs">
                    Cổng an ninh RFID (Gate)
                  </SelectItem>
                  <SelectItem value={DeviceType.PassportReader} className="text-xs">
                    Máy đọc hộ chiếu (Passport)
                  </SelectItem>
                  <SelectItem value={DeviceType.BarcodeScanner} className="text-xs">
                    Máy quét mã vạch (Barcode)
                  </SelectItem>
                  <SelectItem value={DeviceType.ElectronicScale} className="text-xs">
                    Cân điện tử (Scale)
                  </SelectItem>
                  <SelectItem value={DeviceType.ThermalPrinter} className="text-xs">
                    Máy in hóa đơn / tem nhiệt
                  </SelectItem>
                  <SelectItem value={DeviceType.PosEdc} className="text-xs">
                    Máy POS thanh toán thẻ (EDC)
                  </SelectItem>
                  <SelectItem value={DeviceType.NetworkCamera} className="text-xs">
                    Camera giám sát mạng IP
                  </SelectItem>
                  <SelectItem value={DeviceType.Other} className="text-xs">
                    Thiết bị ngoại vi khác
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Tên thiết bị <span className="text-rose-500">*</span>
            </label>
            <Input
              placeholder="VD: Đầu đọc RFID tại Quầy thu ngân 2"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 text-xs"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Giao tiếp / Kết nối
              </label>
              <Select value={connectionType} onValueChange={setConnectionType}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Chọn kiểu kết nối" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={DeviceConnectionType.Serial} className="text-xs">
                    Cổng Serial / USB COM (WebSerial)
                  </SelectItem>
                  <SelectItem value={DeviceConnectionType.UsbHid} className="text-xs">
                    Cổng USB HID (Bàn phím tự nhận)
                  </SelectItem>
                  <SelectItem value={DeviceConnectionType.LocalAgent} className="text-xs">
                    Dịch vụ nền trên máy thu ngân
                  </SelectItem>
                  <SelectItem value={DeviceConnectionType.NetworkIp} className="text-xs">
                    Mạng nội bộ IP / LAN
                  </SelectItem>
                  <SelectItem value={DeviceConnectionType.Bluetooth} className="text-xs">
                    Bluetooth không dây
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Kho / Cửa hàng áp dụng
              </label>
              <Select value={warehouseId} onValueChange={setWarehouseId}>
                <SelectTrigger className="h-9 text-xs">
                  <SelectValue placeholder="Chọn kho/cửa hàng" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="" className="text-xs">
                    Tất cả / Dùng chung
                  </SelectItem>
                  {warehouses.map((w) => (
                    <SelectItem key={w.id} value={w.id} className="text-xs">
                      {w.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Vị trí lắp đặt / Quầy
            </label>
            <Input
              placeholder="VD: Quầy thu ngân số 2, Cửa T2"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="h-9 text-xs"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Mô tả / Ghi chú
            </label>
            <Textarea
              placeholder="Ghi chú thông tin model, số seri hoặc cổng cắm vật lý..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-16 text-xs resize-none"
            />
          </div>

          </div>

          <DialogFooter className="shrink-0 border-t border-border px-6 py-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="h-9 text-xs"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isPending}
              className="h-9 text-xs bg-blue-600 hover:bg-blue-700 text-white"
            >
              {isPending ? "Đang lưu..." : isEdit ? "Lưu thay đổi" : "Thêm thiết bị"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
