import { useEffect, useRef, useState } from "react";
import { ArrowRight, MapPin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ComboSelect, ViewDialog } from "@/components/common";
import { DataTable, Th } from "@/components/app/table-kit";
import { EpcScanInput } from "@/components/app/EpcScanInput";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAssignLocation } from "@/hooks/rfid.hooks";
import { getErrorMessage } from "@/lib/admin-api";
import { rfidService } from "@/services/rfid.service";
import { receiptService } from "@/services/receipt.service";
import { RFID_STATUS_LABEL } from "@/constants/rfid.constants";
import type { AssignedWarehouse } from "@/types/warehouse.types";
import type { RfidTag } from "@/types/rfid.types";
import {
  checkLocation,
  parseLocationEpcs,
  LocationAction,
  LocationCheck,
  LocationLimit,
  type LocationArea,
  type LocationReceipt,
  type LocationRow,
} from "../location-workflow";

interface Props {
  open: boolean;
  tags?: RfidTag[] | null;
  receipt?: LocationReceipt | null;
  onClose: () => void;
  warehouses: AssignedWarehouse[];
  areas: LocationArea[];
  onDone: () => void;
  optionsError?: unknown;
  optionsLoading?: boolean;
}

export function AssignLocationDialog(props: Props) {
  if (!props.open && !props.tags?.length && !props.receipt) return null;
  const sourceKey = props.receipt?.id ?? props.tags?.map((t) => t.epc).join(",") ?? "";
  return <LocationWorkspace key={sourceKey} {...props} />;
}

async function lookupRows(epcs: string[]): Promise<LocationRow[]> {
  const tags: RfidTag[] = [];
  for (let i = 0; i < epcs.length; i += LocationLimit.Lookup) {
    const result = await rfidService.lookup(epcs.slice(i, i + LocationLimit.Lookup));
    tags.push(...result.items);
  }
  const found = new Map(tags.map((t) => [t.epc, t]));
  return epcs.map((epc) => ({ epc, tag: found.get(epc) ?? null }));
}

function LocationWorkspace({
  tags,
  receipt,
  onClose,
  warehouses,
  areas,
  onDone,
  optionsError,
  optionsLoading = false,
}: Props) {
  const sourceWarehouse =
    receipt?.warehouseId ??
    (tags?.length && tags.every((t) => t.warehouseId === tags[0]?.warehouseId)
      ? tags[0]?.warehouseId
      : null);
  const [warehouseId, setWarehouseId] = useState(
    sourceWarehouse ?? (warehouses.length === 1 ? warehouses[0]!.id : ""),
  );
  const [areaId, setAreaId] = useState("");
  const [rows, setRows] = useState<LocationRow[]>([]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const [manual, setManual] = useState("");
  const [loading, setLoading] = useState(!!receipt || !!tags?.length);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [scanRevision, setScanRevision] = useState(0);
  const mounted = useRef(true);
  const queue = useRef(Promise.resolve());
  const source = useRef({ tags, receipt });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    let stale = false;
    const load = async () => {
      setError("");
      const origin = source.current;
      if (!origin.receipt && !origin.tags?.length) return;
      setLoading(true);
      try {
        const epcs = origin.receipt
          ? (await receiptService.reads(origin.receipt.id)).map((r) => r.epc)
          : origin.tags!.map((t) => t.epc);
        if (!epcs.length)
          throw new Error(
            "Phiếu chưa có danh sách EPC thực nhận. Hãy quét EPC trên các món hàng để phân khu.",
          );
        const data = await lookupRows(parseLocationEpcs(epcs.join("\n")));
        if (!stale) {
          setRows(data);
          rowsRef.current = data;
        }
      } catch (e) {
        if (!stale) setError(getErrorMessage(e));
      } finally {
        if (!stale) setLoading(false);
      }
    };
    void load();
    return () => {
      stale = true;
    };
  }, [revision]);

  const assign = useAssignLocation(() => {
    onDone();
    onClose();
  });
  const availableAreas = areas.filter((a) => a.warehouseId === warehouseId);
  const target = availableAreas.find((a) => a.id === areaId);
  const warehouse = warehouses.find((w) => w.id === warehouseId);
  const ready = rows.filter((r) => checkLocation(r, warehouseId, areaId) === LocationCheck.Ready);
  const already = rows.filter(
    (r) => checkLocation(r, warehouseId, areaId) === LocationCheck.AlreadyPlaced,
  );
  const invalid = rows.filter(
    (r) =>
      ![LocationCheck.Ready, LocationCheck.AlreadyPlaced].some(
        (status) => status === checkLocation(r, warehouseId, areaId),
      ),
  );
  const blocked = loading || optionsLoading || busy || saving || assign.isPending;
  const add = (raw: string) => {
    const task = queue.current.then(async () => {
      if (!mounted.current) return;
      const epcs = parseLocationEpcs(raw).filter(
        (epc) => !rowsRef.current.some((r) => r.epc === epc),
      );
      if (!epcs.length) return;
      if (epcs.length + rowsRef.current.length > LocationLimit.Batch)
        throw new Error("Tối đa 500 EPC mỗi lần phân khu.");
      setBusy(true);
      try {
        const added = await lookupRows(epcs);
        if (!mounted.current) return;
        const next = [...rowsRef.current, ...added];
        setError("");
        rowsRef.current = next;
        setRows(next);
      } finally {
        if (mounted.current) setBusy(false);
      }
    });
    queue.current = task.catch(() => {});
    return task;
  };
  const remove = (epcs: string[]) => {
    const next = rowsRef.current.filter((r) => !epcs.includes(r.epc));
    rowsRef.current = next;
    setRows(next);
    setScanRevision((n) => n + 1);
  };
  const submit = async () => {
    setSaving(true);
    let sent = false;
    try {
      const latest = await lookupRows(rows.map((r) => r.epc));
      setRows(latest);
      rowsRef.current = latest;
      if (
        latest.some(
          (r) =>
            ![LocationCheck.Ready, LocationCheck.AlreadyPlaced].some(
              (status) => status === checkLocation(r, warehouseId, areaId),
            ),
        )
      )
        throw new Error(
          "Trạng thái hoặc kho của một số thẻ đã thay đổi. Kiểm tra và gỡ các dòng không hợp lệ.",
        );
      const epcs = latest
        .filter((r) => checkLocation(r, warehouseId, areaId) === LocationCheck.Ready)
        .map((r) => r.epc);
      if (!epcs.length) {
        toast.info("Các món hàng đã ở quầy/kệ được chọn.");
        return;
      }
      sent = true;
      await assign.mutateAsync({ warehouseId, areaId, epcs });
    } catch (e) {
      if (!sent) toast.error(getErrorMessage(e));
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  return (
    <ViewDialog
      open
      onOpenChange={(value) => !value && !blocked && onClose()}
      className="max-w-4xl"
      config={{
        title: "Phân khu RFID",
        subtitle: receipt
          ? `Đưa hàng lên kệ · Phiếu ${receipt.code}`
          : "Đưa hàng đã nhập kho vào quầy/kệ để kiểm kê theo khu vực",
        data: {},
        actions: [
          {
            key: LocationAction.Save,
            label: `Xếp ${ready.length} sản phẩm vào quầy/kệ`,
            icon: <MapPin />,
            disabled: () =>
              blocked ||
              !!optionsError ||
              !warehouse ||
              !target ||
              !ready.length ||
              invalid.length > 0 ||
              !!error,
            onClick: () => void submit(),
          },
        ],
        content: (
          <div className="space-y-4">
            <div className="rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm">
              <p className="font-semibold">
                Nhập kho <ArrowRight className="mx-1 inline size-3" /> Đưa hàng lên kệ{" "}
                <ArrowRight className="mx-1 inline size-3" /> Kiểm kê theo khu vực
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Mỗi EPC tương ứng một món hàng. Phân khu cập nhật vị trí, không cộng hoặc trừ tồn
                kho. Đưa hàng đến đúng quầy/kệ thực tế trước khi xác nhận.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="location-warehouse" className="text-sm font-medium">
                  Kho / cửa hàng
                </label>
                <ComboSelect
                  id="location-warehouse"
                  value={warehouseId}
                  disabled={blocked || !!receipt}
                  onChange={(v) => {
                    setWarehouseId(String(v ?? ""));
                    setAreaId("");
                  }}
                  options={warehouses.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` }))}
                  placeholder="Chọn kho đang chứa hàng"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="location-area" className="text-sm font-medium">
                  Quầy / kệ đích
                </label>
                <ComboSelect
                  id="location-area"
                  value={areaId}
                  disabled={blocked || !warehouseId}
                  onChange={(v) => setAreaId(String(v ?? ""))}
                  options={availableAreas.map((a) => ({
                    value: a.id,
                    label: `${a.code} · ${a.name}`,
                  }))}
                  placeholder="Chọn vị trí đặt hàng"
                />
              </div>
            </div>
            {!!optionsError && (
              <p role="alert" className="text-sm text-destructive">
                Không tải được danh sách kho/quầy/kệ: {getErrorMessage(optionsError)}
              </p>
            )}
            {optionsLoading && (
              <p className="text-sm text-muted-foreground">Đang tải kho và quầy/kệ…</p>
            )}
            {!optionsError && !optionsLoading && warehouseId && !availableAreas.length && (
              <p className="text-sm text-amber-700">
                Kho này chưa có quầy/kệ hoạt động. Khai báo khu vực trong Quản lý kho trước khi phân
                khu.
              </p>
            )}
            {loading && (
              <p className="text-sm text-muted-foreground">Đang đối chiếu EPC thực nhận…</p>
            )}
            {error && (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-red-50 p-3">
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
                <Button size="sm" variant="outline" onClick={() => setRevision((n) => n + 1)}>
                  Thử lại
                </Button>
              </div>
            )}
            <EpcScanInput
              autoScan
              hideControls
              key={scanRevision}
              onScan={(epc) => add(epc)}
              disabled={loading || saving || assign.isPending}
            />
            <details className="rounded-xl border border-border px-3 py-2">
              <summary className="cursor-pointer text-sm font-medium">Thêm danh sách EPC</summary>
              <div className="mt-3 space-y-2">
                <Textarea
                  aria-label="Danh sách EPC phân khu"
                  value={manual}
                  onChange={(e) => setManual(e.target.value)}
                  disabled={blocked}
                  placeholder="Dán EPC, mỗi mã một dòng; tối đa 500 món. Barcode SKU không thay thế được EPC."
                  rows={3}
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={blocked || !manual.trim()}
                  onClick={() => {
                    void add(manual)
                      .then(() => setManual(""))
                      .catch((e) => toast.error(getErrorMessage(e)));
                  }}
                >
                  Đối chiếu và thêm
                </Button>
              </div>
            </details>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <StatusBadge status={`${rows.length} món đã chọn`} tone="neutral" />
              <StatusBadge status={`${ready.length} chờ xếp kệ`} tone="brand" />
              {already.length > 0 && (
                <StatusBadge status={`${already.length} đã đúng vị trí`} tone="success" />
              )}
              {invalid.length > 0 && warehouseId && (
                <>
                  <StatusBadge status={`${invalid.length} không hợp lệ`} tone="danger" />
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={blocked}
                    onClick={() => remove(invalid.map((r) => r.epc))}
                  >
                    Gỡ thẻ không hợp lệ
                  </Button>
                </>
              )}
              {busy && <span className="text-muted-foreground">Đang đối chiếu…</span>}
            </div>
            <div className="max-h-72 overflow-auto rounded-xl border border-border">
              <DataTable minWidth={640}>
                <thead>
                  <tr>
                    <Th>Sản phẩm / EPC</Th>
                    <Th>Vị trí hiện tại</Th>
                    <Th>Đối chiếu</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {!rows.length && (
                    <tr>
                      <td colSpan={4} className="py-8 text-center text-muted-foreground">
                        Chọn hàng từ danh sách RFID hoặc quét EPC trên các món cần đưa lên kệ.
                      </td>
                    </tr>
                  )}
                  {rows.map((row) => {
                    const check = checkLocation(row, warehouseId, areaId);
                    const label = !warehouseId
                      ? "Chọn kho để đối chiếu"
                      : check === LocationCheck.Unknown
                        ? "Không tìm thấy EPC"
                        : check === LocationCheck.NotInStock
                          ? `Không thể xếp kệ · ${RFID_STATUS_LABEL[row.tag!.status]}`
                          : check === LocationCheck.WrongWarehouse
                            ? "Không thuộc kho đã chọn"
                            : check === LocationCheck.AlreadyPlaced
                              ? "Đã đúng vị trí"
                              : "Sẵn sàng xếp kệ";
                    return (
                      <tr key={row.epc}>
                        <td>
                          <p className="text-sm font-semibold">
                            {row.tag?.skuName ?? "Thẻ chưa được nhận diện"}
                          </p>
                          {row.tag && (
                            <p className="text-xs text-muted-foreground">{row.tag.skuCode}</p>
                          )}
                          <p className="mt-1 font-mono text-xs">{row.epc}</p>
                        </td>
                        <td>
                          <p className="text-xs">{row.tag?.warehouseName ?? "—"}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {row.tag?.areaName ?? "Chưa phân khu"}
                          </p>
                        </td>
                        <td>
                          <StatusBadge
                            status={label}
                            tone={
                              !warehouseId
                                ? "neutral"
                                : check === LocationCheck.Ready
                                  ? "brand"
                                  : check === LocationCheck.AlreadyPlaced
                                    ? "success"
                                    : "danger"
                            }
                          />
                        </td>
                        <td>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Gỡ EPC ${row.epc}`}
                            disabled={blocked}
                            onClick={() => remove([row.epc])}
                          >
                            <Trash2 />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataTable>
            </div>
            {target && warehouse && (
              <p className="text-sm text-muted-foreground">
                Vị trí sau khi lưu:{" "}
                <strong className="text-foreground">
                  {warehouse.name} / {target.name}
                </strong>
              </p>
            )}
            {invalid.length > 0 && warehouseId && (
              <p role="alert" className="text-xs text-destructive">
                Gỡ các thẻ không hợp lệ trước khi lưu. Chỉ phân khu hàng đang tồn tại kho đã chọn.
              </p>
            )}
          </div>
        ),
      }}
    />
  );
}
