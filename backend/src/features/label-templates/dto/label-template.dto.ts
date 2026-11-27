import { z } from "zod";
import { optionalText, pageQuery, sortingQuery } from "../../../common/pagination";
import { LabelElementType } from "../entities/label-template.entity";

const elementSchema = z.object({
  type: z.enum([LabelElementType.Name, LabelElementType.Sku, LabelElementType.Price, LabelElementType.Barcode, LabelElementType.Epc, LabelElementType.Logo]),
  x: z.number().min(0).max(1000),
  y: z.number().min(0).max(1000),
  fontSize: z.number().min(4).max(72).optional(),
  maxChars: z.number().int().min(1).max(200).optional(),
  visible: z.boolean().default(true),
}).strict();

const layoutSchema = z.object({ elements: z.array(elementSchema).min(1, "Tem cần ít nhất một thành phần").max(20) }).strict()
  .refine(v => new Set(v.elements.map(e => e.type)).size === v.elements.length, "Mỗi loại thành phần chỉ xuất hiện một lần")
  .refine(v => v.elements.some(e => e.type === LabelElementType.Epc && e.visible), "Tem phải hiển thị mã RFID (EPC)");

const code = z.string().trim()
  .transform(s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9_-]{0,29}$/, "Mã chỉ gồm A–Z, 0–9, gạch ngang hoặc gạch dưới"));

/** Thân yêu cầu thêm mới / cập nhật (PUT thay toàn bộ) mẫu tem. */
export const labelTemplateSchema = z.object({
  code,
  name: z.string().trim().min(1, "Tên không được để trống").max(150),
  description: z.string().trim().max(500).default(""),
  widthMm: z.number().min(10, "Chiều rộng tối thiểu 10 mm").max(300),
  heightMm: z.number().min(10, "Chiều cao tối thiểu 10 mm").max(300),
  layout: layoutSchema,
  isDefault: z.boolean().default(false),
  active: z.boolean().default(true),
}).strict()
  .refine(v => !v.isDefault || v.active, "Mẫu mặc định phải đang hoạt động")
  .refine(v => v.layout.elements.every(e => e.x <= v.widthMm && e.y <= v.heightMm), "Có thành phần nằm ngoài khung tem");

export const labelTemplateActiveSchema = z.object({ active: z.boolean() }).strict();

export const labelTemplateListQuery = z.object({
  q: optionalText(),
  active: z.enum(["true", "false"]).optional().transform(v => (v === undefined ? undefined : v === "true")),
  sorting: sortingQuery,
  ...pageQuery,
});

export type LabelTemplateInput = z.infer<typeof labelTemplateSchema>;
export type LabelTemplateListQuery = z.infer<typeof labelTemplateListQuery>;
