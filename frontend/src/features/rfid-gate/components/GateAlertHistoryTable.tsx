import { useRef } from "react";
import { Camera, CheckCircle2, RotateCw, Video } from "lucide-react";
import { Panel } from "@/components/app/PageHeader";
import {
  CommonTable,
  type CommonTableHandle,
  type RowAction,
  type TableColumn,
} from "@/components/common";
import { Button } from "@/components/ui/button";
import { api, ApiRoute, RfidGateResolutionStatus, type RfidGateAlertView } from "@/lib/admin-api";
import { pageOf, type Page } from "@/lib/paged";
import { keyOf } from "@/lib/typed-key";
import { RESOLUTION_ACTION_LABEL, RESOLUTION_STATUS_LABEL, RESOLUTION_STATUS_TONE } from "../types";

const key = keyOf<RfidGateAlertView>();

const ALERT_STATUS_MAP = {
  open: { label: RESOLUTION_STATUS_LABEL.open, tone: RESOLUTION_STATUS_TONE.open },
  acknowledged: { label: RESOLUTION_STATUS_LABEL.acknowledged, tone: RESOLUTION_STATUS_TONE.acknowledged },
  resolved: { label: RESOLUTION_STATUS_LABEL.resolved, tone: RESOLUTION_STATUS_TONE.resolved },
};

export function GateAlertHistoryTable({
  warehouseId,
  onResolve,
  onViewVideo,
  onOpenSnapshot,
}: {
  warehouseId?: string;
  onResolve: (alert: RfidGateAlertView) => void;
  onViewVideo?: (alert: RfidGateAlertView) => void;
  onOpenSnapshot?: (alert: RfidGateAlertView) => void;
}) {
  const tableRef = useRef<CommonTableHandle<RfidGateAlertView>>(null);

  const columns: TableColumn<RfidGateAlertView>[] = [
    {
      key: key("snapshotUrl"),
      title: "Ảnh camera",
      render: (r) => {
        const url =
          r.snapshotUrl ||
          `/api/rfid-gate/snapshot?epc=${encodeURIComponent(r.epc)}&warehouseId=${encodeURIComponent(r.warehouseId)}&gateName=${encodeURIComponent(r.gateName)}&status=${encodeURIComponent(r.status)}&time=${encodeURIComponent(r.lastReadAt)}`;
        return (
          <button
            type="button"
            onClick={() => onOpenSnapshot?.(r)}
            className="group relative inline-flex items-center justify-center w-14 h-9 rounded-md overflow-hidden border border-slate-200 bg-slate-950 shadow-2xs transition-transform hover:scale-105 hover:ring-2 hover:ring-sky-500 cursor-pointer"
            title="Bấm để xem chi tiết ảnh chụp camera"
          >
            <img
              src={url}
              alt="CCTV"
              className="w-full h-full object-cover"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
              <Camera className="size-3.5 text-sky-300" />
            </div>
          </button>
        );
      },
    },
    { key: key("epc"), title: "Mã EPC", allowCopy: true, primary: true },
    {
      key: key("productName"),
      title: "Hàng hóa",
      render: (r) => (
        <div>
          <p className="font-semibold text-slate-900 text-xs">
            {r.productName || r.skuName || r.epc}
          </p>
          {r.skuCode && (
            <p className="font-mono text-[11px] text-slate-500">{r.skuCode}</p>
          )}
        </div>
      ),
    },
    { key: key("gateName"), title: "Cổng giám sát" },
    { key: key("lastReadAt"), title: "Thời điểm cuối", type: "datetime" },
    {
      key: key("resolutionStatus"),
      title: "Trạng thái",
      type: "status",
      statusMap: ALERT_STATUS_MAP,
    },
    {
      key: key("resolutionAction"),
      title: "Kết quả xử lý",
      render: (r) =>
        r.resolutionAction ? (
          <span className="text-xs font-semibold text-slate-800">
            {RESOLUTION_ACTION_LABEL[r.resolutionAction]}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
    },
    {
      key: key("resolvedByName"),
      title: "Người xử lý",
      render: (r) => r.resolvedByName ?? <span className="text-slate-400">—</span>,
    },
    {
      key: key("resolutionNote"),
      title: "Biên bản / Ghi chú",
      maxLength: 35,
      render: (r) => r.resolutionNote || <span className="text-slate-400">—</span>,
    },
  ];

  const actions: RowAction<RfidGateAlertView>[] = [
    {
      label: "Xem ảnh camera",
      icon: <Camera />,
      onClick: (r) => onOpenSnapshot?.(r),
      hide: () => !onOpenSnapshot,
    },
    {
      label: "Xem video cảnh báo",
      icon: <Video />,
      onClick: (r) => onViewVideo?.(r),
      hide: () => !onViewVideo,
    },
    {
      label: "Xử lý cảnh báo",
      icon: <CheckCircle2 />,
      onClick: (r) => onResolve(r),
      hide: (r) => r.resolutionStatus === RfidGateResolutionStatus.Resolved,
    },
  ];

  return (
    <Panel
      title={
        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3">
          <span className="font-semibold text-slate-800">
            Lịch sử cảnh báo cổng an ninh (Cơ sở dữ liệu SASCO)
          </span>
          <span className="text-xs font-normal text-slate-500">
            (Dữ liệu cảnh báo lưu trữ trực tiếp trên cơ sở dữ liệu SASCO, phục vụ đối chiếu sai lệch chốt ca KB6)
          </span>
        </div>
      }
      action={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => tableRef.current?.reloadCurrentPage()}
          className="text-xs gap-1.5"
        >
          <RotateCw className="size-3.5" /> Làm mới
        </Button>
      }
    >
      <CommonTable<RfidGateAlertView>
        ref={tableRef}
        rowKey="id"
        columns={columns}
        params={{ warehouseId }}
        minWidth={980}
        actions={actions}
        actionsAsMenu={false}
        fetcher={async (req) => {
          const queryParams = new URLSearchParams({
            ...pageOf(req),
            ...(req.sorting ? { sorting: req.sorting } : {}),
            ...(warehouseId ? { warehouseId } : {}),
          });
          const res = await api<Page<RfidGateAlertView>>(
            `${ApiRoute.RfidGateAlerts}?${queryParams.toString()}`,
          );
          return { totalCount: res.total, items: res.items };
        }}
      />
    </Panel>
  );
}
