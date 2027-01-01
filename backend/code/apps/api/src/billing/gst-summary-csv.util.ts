/**
 * RFC 4180 CSV serialization for the GST summary export. Mirrors the accounting/reporting CSV
 * utils (kept local to the billing domain rather than promoted to a shared platform lib, per
 * Development-Standards.md §131 — domain-to-domain imports would need an ESLint boundary edge).
 * Fields containing a comma, quote, or newline are quoted, and embedded quotes are doubled.
 */
export function escapeCsvField(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function toCsv(rows: Record<string, unknown>[], columns: string[]): string {
  const header = columns.map(escapeCsvField).join(',');
  const body = rows.map((row) => columns.map((c) => escapeCsvField(row[c])).join(','));
  return [header, ...body].join('\r\n') + '\r\n';
}
