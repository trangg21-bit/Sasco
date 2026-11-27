import { useState } from "react";
import {
  DoorClosed,
  Network,
  Pencil,
  Plus,
  RotateCw,
  Trash2,
  Video,
  VideoOff,
} from "lucide-react";
import { toast } from "sonner";
import { Panel } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import { api, ApiRoute, CameraView } from "@/lib/admin-api";
import { CAMERA_LOCATION_LABEL } from "../types";
import { CameraConfigDialog } from "./CameraConfigDialog";

export function CameraConfigTable({
  warehouseId,
  cameras,
  onRefresh,
}: {
  warehouseId: string;
  cameras: CameraView[];
  onRefresh: () => void;
}) {
  const [editingCam, setEditingCam] = useState<CameraView | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function handleDelete(cam: CameraView) {
    if (!window.confirm(`Xác nhận xóa camera "${cam.name}"?`)) {
      return;
    }
    setDeletingId(cam.id);
    try {
      await api(`${ApiRoute.Cameras}/${cam.id}`, "DELETE");
      toast.success(`Đã xóa camera ${cam.name}`);
      onRefresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Không thể xóa camera");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <>
      <Panel
        title={
          <div className="flex items-center gap-2">
            <Video className="size-4 text-primary" />
            <span className="font-semibold text-slate-800">
              Danh sách Camera
            </span>
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
              {cameras.length}
            </span>
          </div>
        }
        action={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => setIsCreating(true)}
              className="text-xs gap-1.5 h-8 bg-primary text-white hover:bg-primary/90 font-medium"
            >
              <Plus className="size-3.5" /> Thêm mới
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onRefresh}
              className="text-xs gap-1.5 h-8"
            >
              <RotateCw className="size-3.5" /> Làm mới
            </Button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200/80 bg-slate-50/80 font-bold uppercase tracking-wider text-slate-600">
              <tr>
                <th className="w-12 px-4 py-3 text-center">STT</th>
                <th className="px-4 py-3">Mã camera</th>
                <th className="px-4 py-3">Tên camera</th>
                <th className="px-4 py-3">Vị trí</th>
                <th className="px-4 py-3">Địa chỉ IP</th>
                <th className="px-4 py-3 text-center">Cổng (Port)</th>
                <th className="px-4 py-3 text-center">Trạng thái</th>
                <th className="w-28 px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cameras.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <VideoOff className="size-8 text-slate-300" />
                      <p className="font-semibold text-slate-700">Chưa có camera</p>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setIsCreating(true)}
                        className="mt-1 text-xs gap-1.5 h-8 bg-primary text-white hover:bg-primary/90"
                      >
                        <Plus className="size-3.5" /> Thêm mới
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : (
                cameras.map((cam, idx) => {
                  const hasIp = Boolean(cam.ipAddress && cam.ipAddress.trim());

                  return (
                    <tr key={cam.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="px-4 py-3 text-center font-mono text-slate-400">
                        {idx + 1}
                      </td>

                      <td className="px-4 py-3 font-mono font-bold text-slate-800">
                        {cam.code}
                      </td>

                      <td className="px-4 py-3 font-semibold text-slate-800">
                        {cam.name}
                      </td>

                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium text-slate-700">
                          {CAMERA_LOCATION_LABEL[cam.locationType] || cam.locationType}
                        </span>
                      </td>

                      {/* Địa chỉ IP */}
                      <td className="px-4 py-3 font-mono">
                        {hasIp ? (
                          <span className="font-semibold text-slate-800 flex items-center gap-1">
                            <Network className="size-3 text-primary shrink-0" />
                            {cam.ipAddress}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">Chưa nhập IP</span>
                        )}
                      </td>

                      {/* Port */}
                      <td className="px-4 py-3 text-center font-mono text-slate-700">
                        {cam.port ?? 554}
                      </td>

                      {/* Trạng thái */}
                      <td className="px-4 py-3 text-center">
                        {hasIp ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold">
                            <span className="size-1.5 rounded-full bg-emerald-500" />
                            Đã kết nối
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 border border-slate-200 text-slate-500 px-2.5 py-0.5 text-[11px] font-semibold">
                            Chờ nhập IP
                          </span>
                        )}
                      </td>

                      {/* Thao tác */}
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingCam(cam)}
                            className="h-7 text-xs px-2 gap-1"
                            title="Nhập IP và cấu hình"
                          >
                            <Pencil className="size-3" /> Cấu hình
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={deletingId === cam.id}
                            onClick={() => handleDelete(cam)}
                            className="h-7 text-[11px] px-1.5 text-slate-400 hover:text-destructive hover:bg-red-50"
                            title="Xóa camera"
                          >
                            <Trash2 className="size-3 text-destructive" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Modal Cấu hình camera */}
      <CameraConfigDialog
        camera={editingCam}
        warehouseId={warehouseId}
        open={Boolean(editingCam || isCreating)}
        onClose={() => {
          setEditingCam(null);
          setIsCreating(false);
        }}
        onSaved={onRefresh}
      />
    </>
  );
}
