/** Excel-readable UTF-8 CSV. Neutralize spreadsheet formulas in source text. */
export function downloadAuditCsv(name: string, headers: string[], rows: unknown[][]) {
  const cell = (value: unknown) => {
    let text = value == null ? "" : String(value);
    if (/^[=+@\-\t\r]/.test(text) && typeof value !== "number") text = `'${text}`;
    return `"${text.replaceAll('"', '""')}"`;
  };
  const csv = "\uFEFF" + [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
