/** Một bảng dữ liệu xuất ra sheet Excel. */
export interface AuditExcelTable {
  title?: string;
  headers: string[];
  rows: unknown[][];
}

/** Cấu hình một worksheet Excel gồm tiêu đề, khối thông tin và các bảng dữ liệu. */
export interface AuditExcelSheet {
  name: string;
  title?: string;
  metadata?: [string, unknown][];
  tables: AuditExcelTable[];
  freezeRow?: number;
}

const EXCEL_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const CellStyle = {
  Banner: 1,
  Section: 2,
  MetaLabel: 3,
  MetaValue: 4,
  TableHeader: 5,
  CellTextEven: 6,
  CellNumEven: 7,
  CellTextOdd: 8,
  CellNumOdd: 9,
} as const;
type CellStyleValue = (typeof CellStyle)[keyof typeof CellStyle];

const utf8 = new TextEncoder();

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function columnName(colIndex1Based: number): string {
  let n = colIndex1Based;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function stripInvalidXmlChars(text: string): string {
  return [...text]
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code === 0x09 || code === 0x0a || code === 0x0d || code >= 0x20;
    })
    .join("");
}

function escapeXml(value: unknown): string {
  let text = stripInvalidXmlChars(value == null ? "" : String(value));
  if (/^[=+@\-\t\r]/.test(text) && typeof value !== "number") {
    text = `'${text}`;
  }
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function sanitizeSheetNames(sheets: AuditExcelSheet[]): string[] {
  const used = new Set<string>();
  return sheets.map((sheet, index) => {
    const base =
      sheet.name
        .replace(/[:\\/?*[\]]/g, " ")
        .trim()
        .slice(0, 31) || `Sheet${index + 1}`;
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate.toLowerCase())) {
      const tag = ` (${suffix++})`;
      candidate = `${base.slice(0, 31 - tag.length)}${tag}`;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

function renderCellXml(ref: string, value: unknown, style: CellStyleValue): string {
  if (typeof value === "number" && Number.isFinite(value)) {
    return `<c r="${ref}" s="${style}" t="n"><v>${value}</v></c>`;
  }
  const text = value == null ? "" : String(value);
  if (!text) {
    return `<c r="${ref}" s="${style}"/>`;
  }
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function buildSheetXml(sheet: AuditExcelSheet): string {
  const rowsXml: string[] = [];
  const merges: string[] = [];
  const colWidths = new Map<number, number>();
  let rowNum = 1;

  const trackWidth = (col: number, value: unknown) => {
    const text = value == null ? "" : String(value);
    const width = Math.min(48, Math.max(10, text.length + 4));
    colWidths.set(col, Math.max(colWidths.get(col) ?? 10, width));
  };

  const maxCols = Math.max(
    1,
    sheet.metadata?.length ? 3 : 1,
    ...sheet.tables.map((t) => t.headers.length),
  );

  if (sheet.title) {
    const cells = [renderCellXml(`A${rowNum}`, sheet.title, CellStyle.Banner)];
    for (let c = 2; c <= maxCols; c += 1) {
      cells.push(renderCellXml(`${columnName(c)}${rowNum}`, "", CellStyle.Banner));
    }
    rowsXml.push(`<row r="${rowNum}" ht="28" customHeight="1">${cells.join("")}</row>`);
    if (maxCols > 1) merges.push(`A${rowNum}:${columnName(maxCols)}${rowNum}`);
    rowNum += 2;
  }

  if (sheet.metadata?.length) {
    for (const [label, val] of sheet.metadata) {
      trackWidth(1, label);
      trackWidth(2, val);
      const cells = [
        renderCellXml(`A${rowNum}`, label, CellStyle.MetaLabel),
        renderCellXml(`B${rowNum}`, val ?? "—", CellStyle.MetaValue),
      ];
      rowsXml.push(`<row r="${rowNum}" ht="21" customHeight="1">${cells.join("")}</row>`);
      if (maxCols > 2) merges.push(`B${rowNum}:${columnName(maxCols)}${rowNum}`);
      rowNum += 1;
    }
    rowNum += 1;
  }

  let autoFreezeRow = sheet.freezeRow ?? 0;

  for (const table of sheet.tables) {
    const colCount = Math.max(1, table.headers.length);
    if (table.title) {
      const cells = [renderCellXml(`A${rowNum}`, table.title, CellStyle.Section)];
      for (let c = 2; c <= colCount; c += 1) {
        cells.push(renderCellXml(`${columnName(c)}${rowNum}`, "", CellStyle.Section));
      }
      rowsXml.push(`<row r="${rowNum}" ht="24" customHeight="1">${cells.join("")}</row>`);
      if (colCount > 1) merges.push(`A${rowNum}:${columnName(colCount)}${rowNum}`);
      rowNum += 1;
    }

    const headerCells = table.headers.map((header, idx) => {
      const col = idx + 1;
      trackWidth(col, header);
      return renderCellXml(`${columnName(col)}${rowNum}`, header, CellStyle.TableHeader);
    });
    rowsXml.push(`<row r="${rowNum}" ht="24" customHeight="1">${headerCells.join("")}</row>`);
    if (!autoFreezeRow && sheet.tables.length === 1) {
      autoFreezeRow = rowNum;
    }
    rowNum += 1;

    table.rows.forEach((row, rIndex) => {
      const isOdd = rIndex % 2 === 1;
      const cells = table.headers.map((_, cIndex) => {
        const col = cIndex + 1;
        const val = row[cIndex] ?? null;
        trackWidth(col, val);
        const isNum = typeof val === "number" && Number.isFinite(val);
        const style = isNum
          ? isOdd
            ? CellStyle.CellNumOdd
            : CellStyle.CellNumEven
          : isOdd
            ? CellStyle.CellTextOdd
            : CellStyle.CellTextEven;
        return renderCellXml(`${columnName(col)}${rowNum}`, val, style);
      });
      rowsXml.push(`<row r="${rowNum}" ht="20" customHeight="1">${cells.join("")}</row>`);
      rowNum += 1;
    });

    rowNum += 1;
  }

  const colsXml = Array.from({ length: maxCols }, (_, i) => {
    const col = i + 1;
    const width = colWidths.get(col) ?? 14;
    return `<col min="${col}" max="${col}" width="${width}" customWidth="1"/>`;
  }).join("");

  const sheetViews =
    autoFreezeRow > 0
      ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${autoFreezeRow}" topLeftCell="A${autoFreezeRow + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

  const mergesXml = merges.length
    ? `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetViews}
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml.join("")}</sheetData>
  ${mergesXml}
  <pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
</worksheet>`;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="#,##0"/>
  </numFmts>
  <fonts count="5">
    <font><sz val="11"/><color rgb="FF0F172A"/><name val="Arial"/></font>
    <font><b/><sz val="13"/><color rgb="FF0F254A"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FF1E3A8A"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FF0F254A"/><name val="Arial"/></font>
    <font><b/><sz val="11"/><color rgb="FF334155"/><name val="Arial"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEEF3FA"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCE8FD"/></patternFill></fill>
  </fills>
  <borders count="5">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border><left style="thin"><color rgb="FFCBD5E1"/></left><right style="thin"><color rgb="FFCBD5E1"/></right><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>
    <border><left style="thin"><color rgb="FF94A3B8"/></left><right style="thin"><color rgb="FF94A3B8"/></right><top style="thin"><color rgb="FF94A3B8"/></top><bottom style="thin"><color rgb="FF94A3B8"/></bottom><diagonal/></border>
    <border><left style="thin"><color rgb="FFE2E8F0"/></left><right style="thin"><color rgb="FFE2E8F0"/></right><top style="thin"><color rgb="FFE2E8F0"/></top><bottom style="thin"><color rgb="FFE2E8F0"/></bottom><diagonal/></border>
    <border><left/><right/><top/><bottom style="thin"><color rgb="FF94A3B8"/></bottom><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="10">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="left"/></xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="4" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="left"/></xf>
    <xf numFmtId="0" fontId="4" fillId="3" borderId="3" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="left"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="3" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="left" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="left" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="left" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="right"/></xf>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="left" wrapText="1"/></xf>
    <xf numFmtId="164" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" horizontal="right"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
</styleSheet>`;
}

interface ZipEntryInput {
  path: string;
  content: string;
}

function buildZipStore(entries: ZipEntryInput[]): Uint8Array {
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = utf8.encode(entry.path);
    const dataBytes = utf8.encode(entry.content);
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    localChunks.push(local, dataBytes);
    centralChunks.push(central);
    offset += local.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const archive = new Uint8Array(totalSize);
  let pos = 0;
  for (const chunk of [...localChunks, ...centralChunks, eocd]) {
    archive.set(chunk, pos);
    pos += chunk.length;
  }
  return archive;
}

/** Tạo binary file `.xlsx` (OOXML) nhiều sheet có định dạng tiêu đề, khung viền và số liệu. */
export function buildAuditWorkbookBytes(sheets: AuditExcelSheet[]): Uint8Array {
  const names = sanitizeSheetNames(sheets);
  const sheetOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
    )
    .join("");
  const sheetRefs = names
    .map((name, i) => `<sheet name="${escapeXml(name)}" sheetId="${i + 1}" r:id="rId${i + 2}"/>`)
    .join("");
  const sheetRels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 2}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`,
    )
    .join("");

  const entries: ZipEntryInput[] = [
    {
      path: "[Content_Types].xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheetOverrides}
</Types>`,
    },
    {
      path: "_rels/.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      path: "xl/workbook.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${sheetRefs}</sheets>
</workbook>`,
    },
    {
      path: "xl/_rels/workbook.xml.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  ${sheetRels}
</Relationships>`,
    },
    {
      path: "xl/styles.xml",
      content: buildStylesXml(),
    },
    ...sheets.map((sheet, i) => ({
      path: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildSheetXml(sheet),
    })),
  ];

  return buildZipStore(entries);
}

/** Tải xuống workbook Excel `.xlsx` được tạo trực tiếp ở client. */
export function downloadAuditExcel(name: string, sheets: AuditExcelSheet[]) {
  const bytes = buildAuditWorkbookBytes(sheets);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: EXCEL_MIME });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Tải xuống file Excel `.xlsx` gồm một bảng dữ liệu có tiêu đề định dạng sẵn. */
export function downloadAuditTableExcel(
  name: string,
  sheetName: string,
  title: string,
  headers: string[],
  rows: unknown[][],
) {
  downloadAuditExcel(name, [{ name: sheetName, title, tables: [{ headers, rows }] }]);
}
