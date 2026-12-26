import type { RawEmailInput } from "./types";

const REQUIRED_COLUMNS = [
  "message-id",
  "from",
  "date",
  "subject",
  "body",
] as const;

/**
 * RFC 4180 CSV parser supporting UTF-8 BOM stripping, multiline quoted bodies,
 * escaped double quotes, and CRLF or LF line endings.
 */
function parseCsvRecords(content: string): string[][] {
  const input = content.startsWith("\uFEFF") ? content.slice(1) : content;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (input[i + 1] === "\n") {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new Error("CSV parsing failed: unterminated quoted field.");
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((cells) => cells.some((cell) => cell.trim().length > 0));
}

export function normalizeContentType(raw: string | undefined): string {
  if (!raw || raw.trim().length === 0) {
    return "text/plain";
  }
  return raw.split(";")[0].trim().toLowerCase();
}

export function parseRawEmailCsv(content: string): RawEmailInput[] {
  const records = parseCsvRecords(content);
  if (records.length < 2) {
    throw new Error("CSV file must include a header row and at least one email row.");
  }

  const headers = records[0].map((header) => header.trim().toLowerCase());
  const indexByHeader = new Map<string, number>();
  headers.forEach((header, idx) => {
    indexByHeader.set(header, idx);
  });

  const missing = REQUIRED_COLUMNS.filter((col) => !indexByHeader.has(col));
  if (missing.length > 0) {
    throw new Error(`CSV file is missing required columns: ${missing.join(", ")}.`);
  }

  const getCell = (cells: string[], key: string): string => {
    const idx = indexByHeader.get(key);
    return idx !== undefined ? (cells[idx] ?? "") : "";
  };

  return records.slice(1).map((cells, offset) => ({
    sourceRowNumber: offset + 1,
    messageId: getCell(cells, "message-id").trim(),
    sender: getCell(cells, "from").trim(),
    recipient: getCell(cells, "to").trim(),
    emailDateRaw: getCell(cells, "date").trim(),
    subject: getCell(cells, "subject").trim(),
    contentType: normalizeContentType(getCell(cells, "content-type")),
    rawBody: getCell(cells, "body").replace(/\r\n/g, "\n").replace(/\r/g, "\n"),
  }));
}
