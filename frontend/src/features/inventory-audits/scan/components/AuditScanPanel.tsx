import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { CommonTable, FilterBar, type FilterValues } from "@/components/common";
import { Panel } from "@/components/app/PageHeader";
import { Button } from "@/components/ui/button";
import {
  AuditQuery,
  AuditRead,
  AUDIT_READ_MAP,
} from "@/constants/inventory-audit.constants";
import type { AuditDetail } from "@/types/inventory-audit.types";

/**
 * Màn hình Quét tồn thực tế cuối ca:
 * Hiển thị bảng kết quả quét được đẩy lên từ thiết bị quét RFID và nút "Đồng bộ quét"
 * để lấy dữ liệu mới nhất từ máy quét.
 */
export function AuditScanPanel({ detail }: { detail: AuditDetail }) {
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<FilterValues>({});
  const [syncing, setSyncing] = useState(false);

  const a = detail.audit;
  const run = detail.runs.find((r) => r.id === a.selectedRunId) ?? detail.runs[0];
  const reads = run ? detail.reads.filter((r) => r.runId === run.id) : detail.reads;

  const getSkuName = (r: (typeof detail.reads)[number]) => {
    if (r.skuName) return r.skuName;
    if (r.productName) return r.productName;
    if (r.skuId) {
      const line = detail.lines.find((l) => l.skuId === r.skuId);
      if (line) return line.productName;
    }
    return "—";
  };

  const getWarehouse = (r: (typeof detail.reads)[number]) =>
    r.warehouseName ||
    (r.classification !== AuditRead.Unknown ? detail.audit.warehouseName : null) ||
    "—";

  const getArea = (r: (typeof detail.reads)[number]) => {
    if (r.areaName) return r.areaName;
    if (r.classification === AuditRead.Unknown) return "—";
    const tag = detail.tags.find((t) => t.epc === r.epc);
    if (tag?.lastSeenLocation) return tag.lastSeenLocation;
    if (detail.audit.areaName) return detail.audit.areaName;
    return "—";
  };

  const q = String(filters["q"] ?? "").toUpperCase();
  const rows = reads.filter(
    (r) =>
      (r.epc.includes(q) ||
        getSkuName(r).toUpperCase().includes(q) ||
        getWarehouse(r).toUpperCase().includes(q) ||
        getArea(r).toUpperCase().includes(q)) &&
      (!filters["classification"] || r.classification === filters["classification"]),
  );

  const handleSyncScan = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      await queryClient.refetchQueries({
        queryKey: [AuditQuery.Root, AuditQuery.Detail, a.id],
      });
      toast.success("Đã đồng bộ dữ liệu quét mới nhất từ máy quét.");
    } catch {
      toast.error("Không thể đồng bộ dữ liệu quét. Vui lòng thử lại.");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Panel>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold text-foreground">Kết quả quét kiểm kê RFID</span>
          {run && (
            <span className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs text-muted-foreground">
              Lượt {run.runNo} · {run.deviceCode} · {run.finishedAt ? "Đã kết thúc" : "Đang quét"}
            </span>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          disabled={syncing}
          onClick={() => {
            void handleSyncScan();
          }}
        >
          <RefreshCw className={syncing ? "animate-spin" : undefined} />
          {syncing ? "Đang đồng bộ…" : "Đồng bộ quét"}
        </Button>
      </div>
      <FilterBar
        filters={[
          { key: "q", type: "text", placeholder: "Tìm EPC, tên SKU, kho, quầy" },
          {
            key: "classification",
            type: "select",
            placeholder: "Loại kết quả",
            options: Object.entries(AUDIT_READ_MAP).map(([value, item]) => ({
              value,
              label: item.label,
            })),
          },
        ]}
        onSearch={setFilters}
      />
      <CommonTable
        data={rows}
        rowKey="id"
        minWidth={1050}
        minHeight={250}
        emptyText="Chưa nhận EPC trong lượt quét này."
        columns={[
          { key: "epc", title: "EPC", primary: true, allowCopy: true },
          {
            key: "skuName",
            title: "Tên SKU",
            render: (r) => {
              const name = getSkuName(r);
              return name === "—" ? <span className="text-muted-foreground">—</span> : name;
            },
          },
          { key: "warehouseName", title: "Kho", render: (r) => getWarehouse(r) },
          {
            key: "areaName",
            title: "Quầy",
            render: (r) => {
              const area = getArea(r);
              return area === "—" ? <span className="text-muted-foreground">—</span> : area;
            },
          },
          { key: "classification", title: "Kết quả", type: "status", statusMap: AUDIT_READ_MAP },
          {
            key: "saleId",
            title: "Nguồn đối chiếu",
            render: (r) => (r.saleId ? "Bán qua POS sau khi chụp tồn" : "Quét RFID"),
          },
          { key: "readCount", title: "Lần đọc", type: "number" },
          { key: "firstReadAt", title: "Ghi nhận lần đầu", type: "datetime" },
          { key: "lastReadAt", title: "Đọc gần nhất", type: "datetime" },
        ]}
      />
    </Panel>
  );
}
