import { CameraView } from "@/lib/admin-api";
import { CameraPlayer } from "./CameraPlayer";

export function CameraGrid({
  cameras,
  onEnlarge,
}: {
  cameras: CameraView[];
  onEnlarge: (cam: CameraView) => void;
}) {
  if (cameras.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200/80 bg-white p-12 text-center text-sm text-slate-500">
        Không có camera nào thuộc cửa hàng/khu vực đã chọn.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {cameras.map((cam) => (
        <CameraPlayer
          key={cam.id}
          camera={cam}
          onEnlarge={onEnlarge}
        />
      ))}
    </div>
  );
}
