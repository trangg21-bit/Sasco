import { RfidStatus, type RfidTag } from "@/types/rfid.types";

export const LocationAction = { Save: "save-location", Shelf: "shelve-receipt" } as const;
export const LocationCheck = {
  Unknown: "unknown",
  NotInStock: "not-in-stock",
  WrongWarehouse: "wrong-warehouse",
  Ready: "ready",
  AlreadyPlaced: "already-placed",
} as const;
export const LocationLimit = { Batch: 500, Lookup: 100 } as const;
export interface LocationRow {
  epc: string;
  tag: RfidTag | null;
}
export interface LocationReceipt {
  id: string;
  code: string;
  warehouseId: string;
  status?: string;
}
export interface LocationArea {
  id: string;
  warehouseId: string;
  code: string;
  name: string;
}

export function checkLocation(row: LocationRow, warehouseId: string, areaId: string, sourceWarehouseId?: string) {
  if (!row.tag) return LocationCheck.Unknown;
  if (row.tag.status !== RfidStatus.InStock && row.tag.status !== RfidStatus.OnShelf) return LocationCheck.NotInStock;
  if (row.tag.warehouseId !== warehouseId) {
    return warehouseId && sourceWarehouseId && row.tag.warehouseId === sourceWarehouseId
      ? LocationCheck.Ready : LocationCheck.WrongWarehouse;
  }
  if (areaId && row.tag.areaId === areaId) return LocationCheck.AlreadyPlaced;
  return LocationCheck.Ready;
}

export function parseLocationEpcs(text: string) {
  const epcs = [
    ...new Set(
      text
        .trim()
        .toUpperCase()
        .split(/[\s,;]+/)
        .filter(Boolean),
    ),
  ];
  if (!epcs.length) throw new Error("Cần nhập hoặc quét ít nhất một EPC.");
  if (epcs.length > LocationLimit.Batch) throw new Error("Tối đa 500 EPC mỗi lần phân khu.");
  if (epcs.some((epc) => !/^[0-9A-Z]{1,64}$/.test(epc)))
    throw new Error(
      "EPC chỉ gồm chữ và số, tối đa 64 ký tự. Barcode không xác định được từng món hàng.",
    );
  return epcs;
}
