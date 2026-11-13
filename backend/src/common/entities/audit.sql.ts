/**
 * Mảnh SQL cho các cột audit, dùng cùng `AuditEntity` / `SoftDeleteEntity`.
 *
 * `created_at` và `updated_at` do database lo (DEFAULT now() và trigger `touch_updated_at`),
 * ứng dụng chỉ cần truyền `created_by` / `updated_by` / `deleted_by` = id người đang thao tác.
 *
 * Ví dụ:
 * ```ts
 * // Thêm
 * const audit = insertAudit(4);   // $4 là id người thao tác
 * await client.query(
 *   `INSERT INTO sasco.label_templates (id, code, name, ${audit.columns}) VALUES ($1, $2, $3, ${audit.values})`,
 *   [newEntityId(), code, name, actor.id],
 * );
 * // Sửa
 * await client.query(`UPDATE sasco.label_templates SET name = $2, ${updateAudit(3)} WHERE id = $1`, [id, name, actor.id]);
 * // Xóa mềm
 * await client.query(`UPDATE sasco.receipts SET ${softDelete(2)} WHERE id = $1 AND ${notDeleted()}`, [id, actor.id]);
 * // Đọc
 * await pool.query(`SELECT r.id, r.code, ${auditColumns("r")}, ${softDeleteColumns("r")} FROM sasco.receipts r WHERE ${notDeleted("r")}`);
 * ```
 */

const prefix = (alias?: string) => {
  if (alias !== undefined && !/^[a-z_][a-z0-9_]*$/i.test(alias)) throw new Error(`Alias SQL không hợp lệ: ${alias}`);
  return alias ? `${alias}.` : "";
};

const param = (index: number) => {
  if (!Number.isInteger(index) || index < 1) throw new Error(`Chỉ số tham số SQL không hợp lệ: ${index}`);
  return `$${index}`;
};

/** SELECT 4 cột audit, đặt tên theo thuộc tính của `AuditEntity`. */
export const auditColumns = (alias?: string) => {
  const p = prefix(alias);
  return `${p}created_at AS "createdAt", ${p}created_by AS "createdBy", ${p}updated_at AS "updatedAt", ${p}updated_by AS "updatedBy"`;
};

/** SELECT 2 cột xóa mềm, đặt tên theo thuộc tính của `SoftDeleteEntity`. */
export const softDeleteColumns = (alias?: string) => {
  const p = prefix(alias);
  return `${p}deleted_at AS "deletedAt", ${p}deleted_by AS "deletedBy"`;
};

/** Điều kiện loại bản ghi đã xóa mềm. */
export const notDeleted = (alias?: string) => `${prefix(alias)}deleted_at IS NULL`;

/** INSERT: cột và giá trị audit; `paramIndex` là vị trí tham số chứa id người thao tác. */
export const insertAudit = (paramIndex: number) => ({
  columns: "created_by, updated_by",
  values: `${param(paramIndex)}, ${param(paramIndex)}`,
});

/** UPDATE: gán `updated_by` (`updated_at` do trigger cập nhật). */
export const updateAudit = (paramIndex: number) => `updated_by = ${param(paramIndex)}`;

/** UPDATE xóa mềm: gán `deleted_at`, `deleted_by` và `updated_by`. */
export const softDelete = (paramIndex: number) =>
  `deleted_at = now(), deleted_by = ${param(paramIndex)}, updated_by = ${param(paramIndex)}`;
