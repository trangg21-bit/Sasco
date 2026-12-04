import { z } from "zod";
import { optionalText, pageQuery, sortingQuery } from "../../../common/pagination";
import { RfidStatus } from "../entities/rfid-tag.entity";

const id = z.string().uuid("Mã định danh không hợp lệ");
const status = z.enum([RfidStatus.Created, RfidStatus.InStock, RfidStatus.OnShelf, RfidStatus.Sold, RfidStatus.Lost, RfidStatus.Void]);
const epc = z.string().trim().toUpperCase().regex(/^[0-9A-Z]{1,64}$/, "Mã RFID chỉ gồm chữ và số, tối đa 64 ký tự");

export const MAX_GENERATE = 5000;
export const MAX_LOOKUP = 100;
export const MAX_ASSIGN = 1000;
export const MAX_RFID_IMPORT_ROWS = 500;

export const RfidImportRoute = { Template: "import-template", Check: "import", Commit: "import/commit" } as const;
export const rfidImportRowSchema = z.object({
  row: z.number().int().min(2),
  epc,
  skuCode: z.string().trim().min(1, "Thiếu mã SKU.").max(80).toUpperCase(),
}).strict();
export const rfidImportCommitSchema = z.object({
  rows: z.array(rfidImportRowSchema).min(1).max(MAX_RFID_IMPORT_ROWS),
}).strict();
export type RfidImportRow = z.infer<typeof rfidImportRowSchema>;

/** Mỗi đơn vị hàng mang một EPC riêng, một SKU có thể có nhiều EPC. */
export const generateRfidSchema = z.object({
  skuId: id.optional(),
  epc: epc.optional(),
  epcs: z.array(epc).min(1).max(MAX_GENERATE).refine(v=>new Set(v).size===v.length,"EPC không được trùng nhau").optional(),
  quantity: z.number().int().min(1).max(MAX_GENERATE).optional(),
  labelTemplateId: id.optional(),
  warehouseId: id.optional(),
  override: z.boolean().optional(),
}).strict().refine(v => !!v.epc || (v.epcs && v.epcs.length > 0) || !!v.quantity, {
  message: "Vui lòng nhập mã RFID hoặc số lượng cần tạo",
}).refine(v => !v.epc || !v.epcs, { message: "Chỉ truyền EPC đơn hoặc danh sách EPC." })
.superRefine((v, ctx) => {
  if (v.quantity && v.epcs && v.epcs.length > 0 && v.epcs.length !== v.quantity) {
    const diff = v.quantity - v.epcs.length;
    if (diff > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Thiếu ${diff} mã RFID (đã nhập ${v.epcs.length}/${v.quantity}).`,
        path: ["epcs"],
      });
    } else {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Thừa ${Math.abs(diff)} mã RFID (đã nhập ${v.epcs.length}/${v.quantity}).`,
        path: ["epcs"],
      });
    }
  }
});

export const rfidListQuery = z.object({
  q: optionalText(64),
  skuId: id.optional().or(z.literal("").transform(() => undefined)),
  status: status.optional().or(z.literal("").transform(() => undefined)),
  warehouseId: id.optional().or(z.literal("").transform(() => undefined)),
  labelTemplateId: id.optional().or(z.literal("").transform(() => undefined)),
  sorting: sortingQuery,
  ...pageQuery,
});

export const assignmentCatalogQuery = z.object({ q: optionalText(), ...pageQuery });
export type AssignmentCatalogQuery = z.infer<typeof assignmentCatalogQuery>;

/** `?epc=A1,B2` hoặc mỗi mã một dòng; tối đa 100 mã. */
export const lookupQuery = z.object({
  epc: z.string().min(1, "Nhập mã RFID cần tra cứu").max(8000)
    .transform(v => [...new Set(v.split(/[\s,;]+/).map(s => s.trim()).filter(Boolean))])
    .pipe(z.array(epc).min(1, "Nhập mã RFID cần tra cứu").max(MAX_LOOKUP, `Tra cứu tối đa ${MAX_LOOKUP} mã mỗi lần`)),
}).strict();

export const changeStatusSchema = z.object({
  status,
  /** Bắt buộc khi chuyển sang `in_stock` */
  warehouseId: id.optional(),
  /** Bắt buộc khi chuyển sang `void` */
  reason: z.string().trim().max(500).optional(),
}).strict()
  .refine(v => (v.status !== RfidStatus.InStock && v.status !== RfidStatus.OnShelf) || !!v.warehouseId, { message: "Chọn kho khi chuyển sang Trong kho hoặc Trên kệ/Chưa bán", path: ["warehouseId"] })
  .refine(v => v.status !== RfidStatus.Void || !!v.reason, { message: "Nhập lý do khi ngưng sử dụng RFID", path: ["reason"] });

/** Gán (hoặc bỏ, khi `labelTemplateId = null`) mẫu tem cho danh sách RFID hoặc cho mọi RFID của một SKU. */
export const assignLabelSchema = z.object({
  rfidIds: z.array(id).min(1).max(MAX_ASSIGN, `Mỗi lần gán tối đa ${MAX_ASSIGN} RFID`).optional(),
  skuId: id.optional(),
  labelTemplateId: id.nullable(),
}).strict().refine(v => (v.rfidIds === undefined) !== (v.skuId === undefined), "Truyền danh sách RFID hoặc SKU, không truyền cả hai");

export const rfidIdSchema = id;
export const scanTagSchema = z.object({
  epc: z.string().trim().min(1, "Nhập hoặc quét mã RFID/EPC cần kiểm tra").max(128),
  warehouseId: id.optional().or(z.literal("").transform(() => undefined)),
  epcOnly: z.boolean().optional(),
});

export const scanTagsSchema = z.object({
  epcs: z.array(epc).min(1, "Nhập ít nhất một mã RFID cần tra cứu").max(100, "Tra cứu tối đa 100 mã mỗi lần"),
  warehouseId: id.optional().or(z.literal("").transform(() => undefined)),
}).strict();

export const updateRfidSchema = z.object({
  epc: epc.optional(),
  skuId: id.optional(),
  labelTemplateId: id.nullable().optional(),
  status: status.optional(),
  warehouseId: id.nullable().optional(),
  voidReason: z.string().trim().max(500).nullable().optional(),
}).strict();

export const deleteBatchRfidSchema = z.object({
  ids: z.array(id).min(1, "Chọn ít nhất 1 thẻ RFID để xóa").max(MAX_ASSIGN),
}).strict();

export type ScanTagInput = z.infer<typeof scanTagSchema>;
export type ScanTagsInput = z.infer<typeof scanTagsSchema>;
export type GenerateRfidInput = z.infer<typeof generateRfidSchema>;
export type RfidListQuery = z.infer<typeof rfidListQuery>;
export type ChangeStatusInput = z.infer<typeof changeStatusSchema>;
export type AssignLabelInput = z.infer<typeof assignLabelSchema>;
export type UpdateRfidInput = z.infer<typeof updateRfidSchema>;
export type DeleteBatchRfidInput = z.infer<typeof deleteBatchRfidSchema>;
