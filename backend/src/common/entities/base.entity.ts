import { randomUUID } from "node:crypto";

/** Tạo khóa chính cho bản ghi mới. Các bảng dùng `uuid PRIMARY KEY` không có DEFAULT nên ứng dụng tự cấp. */
export const newEntityId = (): string => randomUUID();

/**
 * Entity gốc: khóa chính + 4 cột audit mà mọi bảng của ứng dụng đều có
 * (`created_at`, `created_by`, `updated_at`, `updated_by`).
 *
 * Tên thuộc tính là camelCase; tên cột trong database là snake_case.
 * Dùng `auditColumns()` ở `audit.sql.ts` khi SELECT để lấy đúng tên thuộc tính.
 */
export abstract class AuditEntity {
  id!: string;
  createdAt!: Date;
  /** Id người dùng (`sasco.users.id`) đã tạo bản ghi */
  createdBy!: string;
  updatedAt!: Date;
  /** Id người dùng đã sửa gần nhất; bản ghi mới tạo thì bằng `createdBy` */
  updatedBy!: string;
}

/**
 * Entity cho bảng xóa mềm: thêm `deleted_at` / `deleted_by`.
 * Bản ghi chưa xóa có cả hai bằng `null`.
 */
export abstract class SoftDeleteEntity extends AuditEntity {
  deletedAt!: Date | null;
  deletedBy!: string | null;
}

/** Entity của bảng khóa chính ghép (vd `inventory_balances`): chỉ có 4 cột audit, không có `id`. */
export abstract class CompositeKeyAuditEntity {
  createdAt!: Date;
  createdBy!: string;
  updatedAt!: Date;
  updatedBy!: string;
}
