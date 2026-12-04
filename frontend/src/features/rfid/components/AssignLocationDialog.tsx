import { useEffect, useRef, useState } from "react";
import { MapPin, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ComboSelect, ViewDialog } from "@/components/common";
import { DataTable, Th } from "@/components/app/table-kit";
import { EpcScanInput } from "@/components/app/EpcScanInput";
import { StatusBadge } from "@/components/app/StatusBadge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAssignLocation } from "@/hooks/rfid.hooks";
import { getErrorMessage, WarehouseType } from "@/lib/admin-api";
import { rfidService } from "@/services/rfid.service";
import { receiptService } from "@/services/receipt.service";
import { RFID_STATUS_LABEL } from "@/constants/rfid.constants";
import type { AssignedWarehouse } from "@/types/warehouse.types";
import { RfidStatus, type RfidTag } from "@/types/rfid.types";
import {
  checkLocation,
  parseLocationEpcs,
  LocationAction,
  LocationCheck,
  LocationLimit,
  LocationGroupFilter,
  filterLocationRows,
  locationGroupOptions,
  type LocationArea,
  type LocationReceipt,
  type LocationRow,
} from "../location-workflow";

interface Props {
  open: boolean;
  tags?: RfidTag[] | null;
  receipt?: LocationReceipt | null;
  defaultWarehouseId?: string;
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
  defaultWarehouseId,
  onClose,
  warehouses,
  areas,
  onDone,
  optionsError,
  optionsLoading = false,
}: Props) {
  const locations = receipt ? warehouses.filter((w) => w.type === WarehouseType.Store) : warehouses;
  const sourceWarehouse =
    receipt?.warehouseId ??
    (tags?.length && tags.every((t) => t.warehouseId === tags[0]?.warehouseId)
      ? tags[0]?.warehouseId
      : null);
  const preferredWarehouseId =
    locations.find((w) => w.id === defaultWarehouseId)?.id ??
    locations.find((w) => w.id === sourceWarehouse)?.id ??
    (!receipt && locations.length === 1 ? locations[0]!.id : "");
  const warehouseTouched = useRef(false);
  const [warehouseId, setWarehouseId] = useState(preferredWarehouseId);
  useEffect(() => {
    if (!warehouseTouched.current && !warehouseId && preferredWarehouseId) {
      setWarehouseId(preferredWarehouseId);
    }
  }, [preferredWarehouseId, warehouseId]);
  const [destinations, setDestinations] = useState<Map<string, string>>(() => new Map());
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [productGroupId, setProductGroupId] = useState<string>(LocationGroupFilter.All);
  const [rows, setRows] = useState<LocationRow[]>([]);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const [loading, setLoading] = useState(!!receipt || !!tags?.length);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [shelfModalOpen, setShelfModalOpen] = useState(false);
  const [pendingAreaId, setPendingAreaId] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [scanRevision, setScanRevision] = useState(0);
  const mounted = useRef(true);
  const queue = useRef(Promise.resolve());
  const source = useRef({ tags, receipt });
  const receiptEpcs = useRef(new Set<string>());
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
            "Phiếu chưa có danh sách EPC thực nhận. Hãy quét EPC trên các món hàng để đưa lên kệ.",
          );
        const parsed = parseLocationEpcs(epcs.join("\n"));
        const data = await lookupRows(parsed);
        if (!stale) {
          if (origin.receipt) receiptEpcs.current = new Set(parsed);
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
  const areaNames = new Map(availableAreas.map((area) => [area.id, area.name]));
  const warehouse = locations.find((w) => w.id === warehouseId);
  const checkPlacement = (row: LocationRow, areaId = "") =>
    checkLocation(row, warehouseId, areaId, receipt?.warehouseId);
  const staged = rows.filter((r) => {
    const areaId = destinations.get(r.epc);
    return !!areaId && checkPlacement(r, areaId) === LocationCheck.Ready;
  });
  const alreadyPlaced = rows.filter((r) => r.tag?.status === RfidStatus.OnShelf &&
    r.tag.warehouseId === warehouseId && !!r.tag.areaId);
  const assignedRows = [...staged, ...alreadyPlaced.filter((r) => !destinations.has(r.epc))];
  const assignedEpcs = new Set(assignedRows.map((r) => r.epc));
  const pendingRows = rows.filter((r) => !assignedEpcs.has(r.epc));
  const eligible = pendingRows.filter((r) => checkPlacement(r) === LocationCheck.Ready);
  const visibleRows = filterLocationRows(pendingRows, productGroupId);
  const visibleEligible = filterLocationRows(eligible, productGroupId);
  const invalid = pendingRows.filter((r) => checkPlacement(r) !== LocationCheck.Ready);
  const selected = new Set(eligible.filter((r) => selection?.has(r.epc) ?? true).map((r) => r.epc));
  const visibleSelected = visibleEligible.filter((r) => selected.has(r.epc));
  const ready = staged;
  const shelfCounts = new Map<string, number>();
  for (const row of ready) {
    const area = destinations.get(row.epc)!;
    shelfCounts.set(area, (shelfCounts.get(area) ?? 0) + 1);
  }
  const groups = new Map<string, LocationRow[]>();
  for (const row of visibleRows) {
    const key = row.tag?.skuId ?? row.epc;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  const blocked = loading || optionsLoading || busy || saving || assign.isPending;
  const selectRows = (epcs: string[], checked: boolean) => {
    const next = new Set(selected);
    for (const epc of epcs) {
      if (checked) next.add(epc);
      else next.delete(epc);
    }
    setSelection(next);
  };
  const chooseShelf = (area: string) => {
    if (!area || !selected.size) return;
    const next = new Map(destinations);
    for (const epc of selected) next.set(epc, area);
    setDestinations(next);
    setSelection(new Set());
  };
  const add = (raw: string) => {
    const task = queue.current.then(async () => {
      if (!mounted.current) return;
      const epcs = parseLocationEpcs(raw).filter(
        (epc) => !rowsRef.current.some((r) => r.epc === epc),
      );
      if (!epcs.length) return;
      if (receipt && epcs.some((epc) => !receiptEpcs.current.has(epc)))
        throw new Error("EPC không thuộc danh sách hàng thực nhận của phiếu nhập.");
      if (epcs.length + rowsRef.current.length > LocationLimit.Batch)
        throw new Error("Tối đa 500 EPC mỗi lần xếp kệ.");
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
    setDestinations((previous) => new Map([...previous].filter(([epc]) => !epcs.includes(epc))));
    if (selection) setSelection(new Set([...selection].filter((epc) => !epcs.includes(epc))));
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
            checkPlacement(r) !== LocationCheck.Ready,
        )
      )
        throw new Error(
          "Trạng thái hoặc kho của một số thẻ đã thay đổi. Kiểm tra và gỡ các dòng không hợp lệ.",
        );
      const byShelf = new Map<string, string[]>();
      for (const row of latest) {
        const areaId = destinations.get(row.epc);
        if (!areaId) continue;
        if (!areaNames.has(areaId)) throw new Error("Quầy/kệ đã đổi. Chọn lại vị trí trước khi lưu.");
        if (checkPlacement(row, areaId) !== LocationCheck.Ready) continue;
        const epcs = byShelf.get(areaId) ?? [];
        epcs.push(row.epc);
        byShelf.set(areaId, epcs);
      }
      const placements = [...byShelf].map(([areaId, epcs]) => ({ areaId, epcs }));
      if (!placements.length) {
        toast.info("Các món hàng đã ở quầy/kệ được chọn.");
        return;
      }
      sent = true;
      const target = { warehouseId, ...(receipt ? { receiptId: receipt.id } : {}) };
      await assign.mutateAsync(placements.length === 1
        ? { ...target, ...placements[0]! }
        : { ...target, placements });
    } catch (e) {
      if (!sent) toast.error(getErrorMessage(e));
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  return (
    <>
      <ViewDialog
        open
        onOpenChange={(value) => !value && !blocked && onClose()}
        className="max-w-5xl"
        config={{
          title: receipt ? "Đưa hàng lên kệ" : "Phân khu RFID",
          subtitle: receipt
            ? `Phiếu ${receipt.code}`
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
                [...shelfCounts.keys()].some((area) => !areaNames.has(area)) ||
                !ready.length ||
                invalid.length > 0 ||
                !!error,
              onClick: () => void submit(),
            },
          ],
          content: (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="location-warehouse" className="text-sm font-medium">
                  {receipt ? "Cửa hàng" : "Kho / cửa hàng"}
                </label>
                <ComboSelect
                  id="location-warehouse"
                  value={warehouseId}
                  disabled={blocked}
                  onChange={(v) => {
                    warehouseTouched.current = true;
                    setWarehouseId(String(v ?? ""));
                    setDestinations(new Map());
                    setSelection(null);
                  }}
                  options={locations.map((w) => ({ value: w.id, label: `${w.code} · ${w.name}` }))}
                  placeholder={receipt ? "Chọn cửa hàng" : "Chọn kho đang chứa hàng"}
                />
              </div>
              <p className="text-sm text-muted-foreground">
                Chọn các sản phẩm ở bảng dưới rồi bấm &quot;Gán vào kệ&quot; để chọn quầy/kệ đích tạm thời. Lặp lại cho từng kệ, sau đó bấm nút &quot;Xếp sản phẩm vào quầy/kệ&quot; để lưu vào hệ thống.
                {receipt && " Khi lưu, hàng đã chọn còn ở kho nhận sẽ được chuyển tồn sang cửa hàng."}
              </p>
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
                {receipt
                  ? "Cửa hàng này chưa có quầy/kệ hoạt động. Khai báo khu vực trong Quản lý kho/cửa hàng trước khi đưa hàng lên kệ."
                  : "Kho này chưa có quầy/kệ hoạt động. Khai báo khu vực trong Quản lý kho trước khi xếp kệ."}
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
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <StatusBadge status={`${rows.length} món trong danh sách`} tone="neutral" />
              <StatusBadge status={`${selected.size} đang chọn`} tone={selected.size > 0 ? "brand" : "neutral"} />
              <StatusBadge status={`${eligible.length} chờ chọn kệ`} tone="neutral" />
              <StatusBadge status={`${staged.length} chờ lưu kệ`} tone="brand" />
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
              {selected.size > 0 && (
                <div className="ml-auto flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={blocked}
                    onClick={() => setSelection(new Set())}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Bỏ chọn ({selected.size})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={blocked || !warehouseId || !availableAreas.length}
                    onClick={() => {
                      setPendingAreaId("");
                      setShelfModalOpen(true);
                    }}
                    className="gap-1.5"
                  >
                    <MapPin className="size-3.5" />
                    Gán vào kệ ({selected.size})
                  </Button>
                </div>
              )}
            </div>
            <section className="space-y-2.5">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold">
                      Chưa gán kệ ({visibleRows.length}/{pendingRows.length})
                    </h3>
                    {selected.size > 0 && (
                      <StatusBadge
                        status={
                          productGroupId !== LocationGroupFilter.All &&
                          visibleSelected.length !== selected.size
                            ? `Đang chọn ${selected.size} sản phẩm (${visibleSelected.length} trong nhóm này)`
                            : `Đang chọn ${selected.size} sản phẩm`
                        }
                        tone="brand"
                      />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Lọc nhóm để tìm và chọn nhiều sản phẩm từ các nhóm khác nhau — các sản phẩm đang chọn và kệ đã chọn đều được giữ lại khi đổi nhóm. Bấm &quot;Gán vào kệ&quot; để đưa toàn bộ sản phẩm đang chọn lên cùng 1 kệ.
                  </p>
                </div>
                <div className="flex w-full shrink-0 items-center gap-2.5 sm:w-[320px]">
                  <label
                    htmlFor="location-product-group"
                    className="shrink-0 whitespace-nowrap text-xs font-medium text-muted-foreground"
                  >
                    Nhóm hàng hóa
                  </label>
                  <ComboSelect
                    id="location-product-group"
                    size="sm"
                    className="min-w-0 flex-1"
                    value={productGroupId}
                    disabled={blocked}
                    onChange={(value) => {
                      const nextGroup = String(value ?? LocationGroupFilter.All);
                      setProductGroupId(nextGroup);
                      // Only reset untouched auto-selection (null) on first entry into a specific group so hidden groups aren't secretly pre-checked; preserve user-checked selections across all group switches.
                      if (nextGroup !== LocationGroupFilter.All) {
                        setSelection((prev) => prev ?? new Set());
                      }
                    }}
                    options={locationGroupOptions(rows)}
                    placeholder="Tất cả nhóm hàng hóa"
                    searchable
                  />
                </div>
              </div>
              <div className="overflow-hidden rounded-xl border border-border">
              <DataTable minWidth={640} maxHeight={288}>
                <thead>
                  <tr>
                    <Th>
                      <Checkbox aria-label="Chọn tất cả món hợp lệ"
                        disabled={blocked || !visibleEligible.length}
                        checked={
                          visibleSelected.length === visibleEligible.length && visibleEligible.length > 0
                            ? true
                            : visibleSelected.length > 0
                              ? "indeterminate"
                              : false
                        }
                        onCheckedChange={(checked) => selectRows(visibleEligible.map((row) => row.epc), checked === true)} />
                    </Th>
                    <Th>Sản phẩm / EPC</Th>
                    <Th>Vị trí hiện tại</Th>
                    <Th>Kệ đích / đối chiếu</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {!visibleRows.length && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-muted-foreground">
                        {pendingRows.length
                          ? "Không có món nào chưa gán kệ thuộc nhóm đã chọn."
                          : assignedRows.length
                          ? "Các món đã chọn kệ được chuyển xuống danh sách bên dưới."
                          : "Chọn hàng từ danh sách RFID hoặc quét EPC trên các món cần đưa lên kệ."}
                      </td>
                    </tr>
                  )}
                  {[...groups.values()].flatMap((group) => {
                    const groupEpcs = group.filter((item) =>
                      checkPlacement(item) === LocationCheck.Ready).map((item) => item.epc);
                    return group.map((row, index) => {
                      const areaId = destinations.get(row.epc) ?? "";
                      const check = checkPlacement(row, areaId);
                      const label = !warehouseId
                        ? (receipt ? "Chọn cửa hàng để đối chiếu" : "Chọn kho để đối chiếu")
                        : check === LocationCheck.Unknown
                          ? "Không tìm thấy EPC"
                          : check === LocationCheck.NotInStock
                            ? `Không thể xếp kệ · ${RFID_STATUS_LABEL[row.tag!.status]}`
                            : check === LocationCheck.WrongWarehouse
                              ? (receipt ? "Không thuộc kho nhận hoặc cửa hàng đã chọn" : "Không thuộc kho đã chọn")
                              : check === LocationCheck.AlreadyPlaced
                                ? "Đã đúng vị trí"
                                : areaId ? areaNames.get(areaId) ?? "Chọn lại kệ đích" : "Chưa chọn kệ";
                      return (
                        <tr key={row.epc}>
                          <td>
                            <Checkbox aria-label={`Chọn EPC ${row.epc}`} checked={selected.has(row.epc)}
                              disabled={blocked || (check !== LocationCheck.Ready && check !== LocationCheck.AlreadyPlaced)}
                              onCheckedChange={(checked) => selectRows([row.epc], checked === true)} />
                          </td>
                          <td>
                            <p className="text-sm font-semibold">
                              {row.tag?.skuName ?? "Thẻ chưa được nhận diện"}
                            </p>
                            {row.tag && (
                              <p className="text-xs text-muted-foreground">{row.tag.skuCode}</p>
                            )}
                            {row.tag?.productGroupName && (
                              <p className="text-xs text-muted-foreground">Nhóm: {row.tag.productGroupName}</p>
                            )}
                            {index === 0 && groupEpcs.length > 1 && (
                              <button type="button" className="text-xs font-medium text-primary underline underline-offset-2 disabled:opacity-50"
                                disabled={blocked} onClick={() => selectRows(groupEpcs, true)}>
                                Chọn cả {groupEpcs.length} món cùng SKU
                              </button>
                            )}
                            <p className="mt-1 font-mono text-xs">{row.epc}</p>
                          </td>
                          <td>
                            <p className="text-xs">{row.tag?.warehouseName ?? "—"}</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {row.tag?.areaName ?? "Chưa xếp kệ"}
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
                    });
                  })}
                </tbody>
              </DataTable>
            </div>
            </section>
            {assignedRows.length > 0 && (
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Đã xếp / chọn kệ ({assignedRows.length})</h3>
                </div>
                <p className="text-xs text-muted-foreground">Bỏ khỏi danh sách này để xóa món khỏi lượt đưa lên kệ hiện tại. Vị trí đã lưu trong kho không bị thay đổi.</p>
                <div className="overflow-hidden rounded-xl border border-border">
                  <DataTable minWidth={640} maxHeight={208}>
                    <thead>
                      <tr>
                        <Th>Sản phẩm / EPC</Th>
                        <Th>Kho</Th>
                        <Th>Kệ đích</Th>
                        <Th />
                      </tr>
                    </thead>
                    <tbody>
                      {assignedRows.map((row) => {
                        const areaId = destinations.get(row.epc);
                        const isStaged = destinations.has(row.epc);
                        return (
                        <tr key={row.epc}>
                          <td>
                            <p className="text-sm font-semibold">{row.tag?.skuName ?? "Thẻ chưa được nhận diện"}</p>
                            {row.tag && <p className="text-xs text-muted-foreground">{row.tag.skuCode}</p>}
                            <p className="mt-1 font-mono text-xs">{row.epc}</p>
                          </td>
                          <td className="text-xs">{row.tag?.warehouseName ?? warehouse?.name ?? "—"}</td>
                          <td>
                            <StatusBadge
                              status={isStaged
                                ? `Chờ lưu · ${areaNames.get(areaId!) ?? "Kệ không còn khả dụng"}`
                                : row.tag?.areaName ?? "Đã xếp kệ"}
                              tone={isStaged ? "brand" : "success"}
                            />
                          </td>
                          <td>
                            <Button size="sm" variant="ghost" aria-label={`Bỏ EPC ${row.epc} khỏi danh sách xếp kệ`}
                              disabled={blocked} onClick={() => remove([row.epc])}>
                              <Trash2 />
                            </Button>
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </DataTable>
                </div>
              </section>
            )}
            {shelfCounts.size > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm">
                <span className="font-medium">Sẽ xếp vào</span>
                {[...shelfCounts].map(([area, count]) => (
                  <StatusBadge key={area} status={`${areaNames.get(area) ?? "Kệ không còn khả dụng"} · ${count} món`} tone="brand" />
                ))}
              </div>
            )}
            {invalid.length > 0 && warehouseId && (
              <p role="alert" className="text-xs text-destructive">
                {receipt
                  ? "Gỡ thẻ không hợp lệ trước khi lưu. Hàng phải đang tồn ở kho nhận hoặc cửa hàng đã chọn."
                  : "Gỡ các thẻ không hợp lệ trước khi lưu. Chỉ xếp kệ hàng đang tồn tại kho đã chọn."}
              </p>
            )}
          </div>
        ),
      }}
      />
      <Dialog
        open={shelfModalOpen}
        onOpenChange={(v) => {
          setShelfModalOpen(v);
          if (!v) setPendingAreaId("");
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base font-semibold">
              <MapPin className="size-4 text-primary" />
              Chọn quầy / kệ đích
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Gán tạm {selected.size} sản phẩm đã chọn vào quầy / kệ đích. Bấm &quot;Xếp sản phẩm vào quầy/kệ&quot; sau đó để lưu chính thức.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <label htmlFor="popup-location-area" className="text-sm font-medium">
              Quầy / kệ đích <span className="text-destructive">*</span>
            </label>
            <ComboSelect
              id="popup-location-area"
              value={pendingAreaId}
              onChange={(v) => setPendingAreaId(String(v ?? ""))}
              options={availableAreas.map((a) => ({
                value: a.id,
                label: `${a.code} · ${a.name}`,
              }))}
              placeholder="Chọn vị trí đặt hàng"
            />
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => setShelfModalOpen(false)}>
              Hủy
            </Button>
            <Button
              type="button"
              disabled={!pendingAreaId}
              onClick={() => {
                chooseShelf(pendingAreaId);
                setPendingAreaId("");
                setShelfModalOpen(false);
              }}
            >
              Xác nhận
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
