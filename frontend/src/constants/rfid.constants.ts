import type { Tone } from "@/components/app/StatusBadge";
import { RfidStatus } from "@/types/rfid.types";


export const RFID_QUERY_KEY = "rfid";

/** Khóa ô lọc danh sách RFID, trùng tên tham số của API `/rfid`. */
export enum RfidFilterKey {
  Query = "q",
  Status = "status",
  Sku = "skuId",
  Warehouse = "warehouseId",
  LabelTemplate = "labelTemplateId",
}

/** Khóa field của form tạo RFID. */
export enum GenerateRfidField {
  Sku = "skuId",
  Epc = "epc",
  Epcs = "epcs",
  LabelTemplate = "labelTemplateId",
}

export const RFID_STATUS_LABEL: Record<RfidStatus, string> = {
  [RfidStatus.Created]: "Mới tạo",
  [RfidStatus.InStock]: "Trong kho",
  [RfidStatus.OnShelf]: "Trên kệ/Chưa bán",
  [RfidStatus.Sold]: "Đã bán",
  [RfidStatus.Lost]: "Thất lạc",
  [RfidStatus.Void]: "Ngưng sử dụng",
};

export const RFID_STATUS_TONE: Record<RfidStatus, Tone> = {
  [RfidStatus.Created]: "neutral",
  [RfidStatus.InStock]: "success",
  [RfidStatus.OnShelf]: "brand",
  [RfidStatus.Sold]: "brand",
  [RfidStatus.Lost]: "warning",
  [RfidStatus.Void]: "danger",
};

/** Dùng cho cột trạng thái của CommonTable / ViewDialog. */
export const RFID_STATUS_MAP = Object.fromEntries(
  Object.values(RfidStatus).map((s) => [s, { label: RFID_STATUS_LABEL[s], tone: RFID_STATUS_TONE[s] }]),
);

export const RFID_STATUS_OPTIONS = Object.values(RfidStatus).map((s) => ({ value: s, label: RFID_STATUS_LABEL[s] }));

/** Chuyển trạng thái RFID thủ công gồm 5 trạng thái: Mới tạo, Trong kho, Đã bán, Thất lạc, Ngưng sử dụng. */
export const RFID_TRANSITIONS: Record<RfidStatus, readonly RfidStatus[]> = {
  [RfidStatus.Created]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
  [RfidStatus.InStock]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
  [RfidStatus.OnShelf]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
  [RfidStatus.Lost]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
  [RfidStatus.Sold]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
  [RfidStatus.Void]: [RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void],
};

export const MAX_GENERATE = 5000;
export const MAX_LOOKUP = 100;
