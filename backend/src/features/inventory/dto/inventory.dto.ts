import { z } from "zod";
import { optionalText, pageQuery, sortingQuery } from "../../../common/pagination";
import { MovementType } from "../entities/inventory.entity";

const id = z.string().uuid("Mã định danh không hợp lệ").optional().or(z.literal("").transform(() => undefined));
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày không hợp lệ (yyyy-MM-dd)").optional().or(z.literal("").transform(() => undefined));

export const balanceListQuery = z.object({
  warehouseId: id,
  skuId: id,
  /** true: chỉ hiện dòng còn tồn (> 0) */
  inStock: z.enum(["true", "false"]).optional().transform(v => v === "true"),
  sorting: sortingQuery,
  ...pageQuery,
});

export const movementListQuery = z.object({
  warehouseId: id,
  skuId: id,
  type: z.enum([MovementType.Receipt, MovementType.Issue, MovementType.Transfer, MovementType.Adjust]).optional().or(z.literal("").transform(() => undefined)),
  refType: optionalText(30),
  refId: id,
  dateFrom: isoDate,
  dateTo: isoDate,
  sorting: sortingQuery,
  ...pageQuery,
});

export type BalanceListQuery = z.infer<typeof balanceListQuery>;
export type MovementListQuery = z.infer<typeof movementListQuery>;
