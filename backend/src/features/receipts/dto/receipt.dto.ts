import { z } from "zod";
import { optionalText, pageQuery, sortingQuery } from "../../../common/pagination";
import { ReceiptStatus } from "../entities/receipt.entity";

export const ReceiptReceivingRoute = { Reads: ":id/reads", RemoveRead: ":id/reads/:tagId" } as const;
export const receiptReadSchema = z.object({ epc: z.string().trim().toUpperCase().regex(/^[0-9A-Z]{1,64}$/) }).strict();
export const completeReceiptSchema = z.object({ discrepancyReason: z.string().trim().max(1000).optional() }).strict();

export const MAX_LINES = 1000;

const id = z.string().uuid("Mã định danh không hợp lệ");
const optionalId = id.optional().or(z.literal("").transform(() => undefined));

const validDate = (v: string) => { const d = new Date(`${v}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v); };
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ (yyyy-MM-dd)").refine(validDate, "Ngày không hợp lệ");
const optionalDate = isoDate.optional().or(z.literal("").transform(() => undefined));
const nullableText = (max: number) => z.string().trim().max(max).nullish().transform(v => v || null);

/** Một dòng sản phẩm của phiếu. `skuId` chưa kiểm tra tồn tại vì bảng SKU chưa có trong database. */
export const receiptLineSchema = z.object({
  skuId: id,
  quantity: z.number().int("Số lượng phải là số nguyên").min(1, "Số lượng phải lớn hơn 0").max(1_000_000, "Số lượng quá lớn"),
  unitCost: z.number().int("Giá nhập phải là số nguyên").min(0, "Giá nhập không được âm").max(1_000_000_000_000).nullish().transform(v => v ?? null),
  lotNo: nullableText(50),
  expiryDate: isoDate.nullish().transform(v => v ?? null),
}).strict();

/** Thân yêu cầu tạo / sửa phiếu nhập (PUT thay toàn bộ, gồm cả danh sách dòng). */
export const receiptSchema = z.object({
  warehouseId: id,
  supplierName: z.string().trim().min(1, "Nhập nhà cung cấp").max(150),
  receiptDate: isoDate,
  invoiceNo: nullableText(50),
  note: z.string().trim().max(500).default(""),
  lines: z.array(receiptLineSchema).max(MAX_LINES, `Phiếu tối đa ${MAX_LINES} dòng`),
}).strict()
  .refine(v => new Set(v.lines.map(l => l.skuId)).size === v.lines.length, { message: "Mỗi SKU chỉ xuất hiện một dòng trong phiếu", path: ["lines"] })
  .refine(v => v.lines.every(l => !l.expiryDate || l.expiryDate > v.receiptDate), { message: "Hạn dùng phải sau ngày chứng từ", path: ["lines"] });

export const cancelReceiptSchema = z.object({ reason: z.string().trim().min(1, "Nhập lý do hủy").max(500) }).strict();

export const receiptListQuery = z.object({
  q: optionalText(),
  status: z.enum([ReceiptStatus.Draft, ReceiptStatus.Completed, ReceiptStatus.Cancelled]).optional().or(z.literal("").transform(() => undefined)),
  warehouseId: optionalId,
  dateFrom: optionalDate,
  dateTo: optionalDate,
  sorting: sortingQuery,
  ...pageQuery,
});

/** Lọc khi xuất danh sách: giống danh sách nhưng không phân trang. */
export const receiptExportQuery = receiptListQuery.omit({ page: true, pageSize: true });

export const importQuery = z.object({
  /** "error": báo lỗi khi trùng SKU; "merge": cộng gộp số lượng */
  duplicates: z.enum(["error", "merge"]).default("error"),
  receiptDate: optionalDate,
}).strict();

export const receiptIdSchema = id;
export type ReceiptInput = z.infer<typeof receiptSchema>;
export type ReceiptLineInput = z.infer<typeof receiptLineSchema>;
export type ReceiptListQuery = z.infer<typeof receiptListQuery>;
export type ReceiptExportQuery = z.infer<typeof receiptExportQuery>;
export type ImportQuery = z.infer<typeof importQuery>;
