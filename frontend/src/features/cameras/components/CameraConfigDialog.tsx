import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { KeyRound, Network, User, Video, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, ApiRoute, CameraView } from "@/lib/admin-api";

export function CameraConfigDialog({
  camera,
  warehouseId,
  open,
  onClose,
  onSaved,
}: {
  camera: CameraView | null;
  warehouseId: string;
  open: boolean;
  onClose: () => void;
  onSaved: (item: CameraView) => void;
}) {
  const isCreate = !camera;
  const [mounted, setMounted] = useState(false);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [locationType, setLocationType] = useState("gate");
  const [ipAddress, setIpAddress] = useState("");
  const [port, setPort] = useState<number>(554);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (camera) {
      setCode(camera.code);
      setName(camera.name);
      setLocationType(camera.locationType);
      setIpAddress(camera.ipAddress || "");
      setPort(camera.port ?? 554);
      setUsername(camera.username || "");
      setPassword(""); // Mật khẩu bảo mật không gửi về client, chỉ nhập khi cần cập nhật
    } else {
      setCode(`CAM-0${Math.floor(1 + Math.random() * 9)}`);
      setName("Camera mới");
      setLocationType("gate");
      setIpAddress("");
      setPort(554);
      setUsername("admin");
      setPassword("");
    }
  }, [camera, open]);

  if (!open || !mounted) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      if (isCreate) {
        const cleanIp = ipAddress.trim();
        const created = await api<CameraView>(ApiRoute.Cameras, "POST", {
          warehouseId,
          code: code.trim().toUpperCase(),
          name: name.trim(),
          locationType,
          ipAddress: cleanIp || undefined,
          port: port || 554,
          username: username.trim() || undefined,
          password: password.trim() || undefined,
          streamType: cleanIp ? "webrtc" : "unconfigured",
          streamUrl: cleanIp ? `rtsp://${cleanIp}:${port || 554}` : "",
        });
        toast.success(`Đã thêm camera ${created.name}`);
        onSaved(created);
        onClose();
      } else {
        const cleanIp = ipAddress.trim();
        const updated = await api<CameraView>(
          `${ApiRoute.Cameras}/${camera.id}`,
          "PATCH",
          {
            name: name.trim(),
            locationType,
            ipAddress: cleanIp || null,
            port: port || 554,
            username: username.trim() || null,
            password: password.trim() || undefined,
            streamType: cleanIp ? "webrtc" : "unconfigured",
            streamUrl: cleanIp ? `rtsp://${cleanIp}:${port || 554}` : "",
          },
        );
        toast.success(`Đã lưu cấu hình camera ${updated.name}`);
        onSaved(updated);
        onClose();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Không thể lưu cấu hình");
    } finally {
      setSaving(false);
    }
  }

  const dialogContent = (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="relative flex flex-col w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-50 shrink-0">
          <div className="flex items-center gap-2">
            <Video className="size-4.5 text-primary" />
            <h3 className="text-sm font-bold text-slate-800">
              {isCreate ? "Thêm mới camera" : "Cấu hình camera"}
            </h3>
            {!isCreate && (
              <span className="font-mono text-xs text-slate-500">({camera.code})</span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-200 hover:text-slate-700 transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {/* Tên camera */}
          <div className="space-y-1">
            <label className="font-semibold text-slate-700">Tên camera *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Camera Cổng chính..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-2xs focus:border-primary focus:outline-none"
            />
          </div>

          {/* Vị trí */}
          <div className="space-y-1">
            <label className="font-semibold text-slate-700">Vị trí *</label>
            <select
              value={locationType}
              onChange={(e) => setLocationType(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-2xs focus:border-primary focus:outline-none"
            >
              <option value="gate">Cổng vào & lối ra</option>
              <option value="cashier">Quầy thu ngân (POS)</option>
              <option value="transaction">Quầy giao dịch</option>
              <option value="shelf">Kệ hàng trưng bày</option>
              <option value="other">Khu vực khác</option>
            </select>
          </div>

          {/* Khối IP & Port & User / Pass */}
          <div className="rounded-xl border border-primary/20 bg-blue-50/30 p-3.5 space-y-3">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <Network className="size-3.5 text-primary" /> Thông số kết nối mạng & xác thực
            </div>

            {/* Hàng 1: IP & Port */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2 space-y-1">
                <label className="font-semibold text-slate-700">Địa chỉ IP Camera</label>
                <input
                  type="text"
                  value={ipAddress}
                  onChange={(e) => setIpAddress(e.target.value)}
                  placeholder="VD: 192.168.1.100"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-800 shadow-2xs focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700">Cổng (Port)</label>
                <input
                  type="number"
                  value={port}
                  onChange={(e) => setPort(Number(e.target.value))}
                  placeholder="554"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-800 shadow-2xs focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            {/* Hàng 2: Username & Password */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="space-y-1">
                <label className="font-semibold text-slate-700 flex items-center gap-1">
                  <User className="size-3 text-slate-400" /> Tài khoản (User)
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-800 shadow-2xs focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="font-semibold text-slate-700 flex items-center gap-1">
                  <KeyRound className="size-3 text-slate-400" /> Mật khẩu (Pass)
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={camera?.hasPassword ? "•••••••• (Đã lưu)" : "Nhập mật khẩu"}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono text-slate-800 shadow-2xs focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Footer nút hành động: Ngắn gọn, đúng chuẩn */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="text-xs h-8"
            >
              Hủy
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              className="text-xs h-8 bg-primary text-white hover:bg-primary/90 font-medium"
            >
              {saving ? "Đang lưu..." : isCreate ? "Thêm mới" : "Lưu"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );

  return createPortal(dialogContent, document.body);
}
