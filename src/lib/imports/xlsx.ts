import { readSheet, type SheetData } from "read-excel-file/browser";

/**
 * XLSX import limits. The parser runs in the user's own browser on their own file, so nothing
 * is uploaded and no server handles spreadsheet bytes. Limits bound memory and work per import.
 */
export const XLSX_LIMITS = {
  maxBytes: 5 * 1024 * 1024,
  maxRows: 5000,
  maxColumns: 40,
  maxCellChars: 500,
} as const;

export class XlsxImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "XlsxImportError";
  }
}

/** An .xlsx file is a ZIP archive, so it starts with the local file header signature "PK\x03\x04". */
export function hasZipSignature(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/**
 * Turn the first row into headers and every following row into a record of strings.
 * Enforces row, column, and cell-size limits. Pure, so it can be tested without a file.
 */
export function sheetToRecords(data: SheetData): Record<string, string>[] {
  if (data.length === 0) return [];
  if (data.length - 1 > XLSX_LIMITS.maxRows) {
    throw new XlsxImportError(`The sheet has more than ${XLSX_LIMITS.maxRows} rows. Split it and import again.`);
  }

  const headerRow = data[0] ?? [];
  if (headerRow.length > XLSX_LIMITS.maxColumns) {
    throw new XlsxImportError(`The sheet has more than ${XLSX_LIMITS.maxColumns} columns.`);
  }
  const headers = headerRow.map((cell, i) => {
    const text = cell == null ? "" : String(cell).trim();
    return text || `column_${i + 1}`;
  });

  const records: Record<string, string>[] = [];
  for (const row of data.slice(1)) {
    if (row.length > XLSX_LIMITS.maxColumns) {
      throw new XlsxImportError(`The sheet has more than ${XLSX_LIMITS.maxColumns} columns.`);
    }
    const record: Record<string, string> = {};
    let hasValue = false;
    headers.forEach((header, i) => {
      const cell = row[i];
      let text = cell == null ? "" : cell instanceof Date ? cell.toISOString().slice(0, 10) : String(cell);
      if (text.length > XLSX_LIMITS.maxCellChars) text = text.slice(0, XLSX_LIMITS.maxCellChars);
      if (text.trim()) hasValue = true;
      record[header] = text;
    });
    if (hasValue) records.push(record);
  }
  return records;
}

/** Parse the first sheet of an .xlsx file chosen by the user. Throws XlsxImportError on rejection. */
export async function parseXlsxFile(file: File): Promise<Record<string, string>[]> {
  if (file.size > XLSX_LIMITS.maxBytes) {
    throw new XlsxImportError(`Spreadsheet is larger than ${XLSX_LIMITS.maxBytes / (1024 * 1024)} MB.`);
  }
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (!hasZipSignature(head)) {
    throw new XlsxImportError("This is not a valid .xlsx file. Re-save it as .xlsx or export it as CSV.");
  }

  let data: SheetData;
  try {
    data = await readSheet(file);
  } catch {
    throw new XlsxImportError("Could not read this spreadsheet. Re-save it as .xlsx or export it as CSV.");
  }
  return sheetToRecords(data);
}
