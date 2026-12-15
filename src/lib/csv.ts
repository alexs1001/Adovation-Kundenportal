/**
 * CSV for German Excel: semicolon separator, CRLF line ends, UTF-8 with BOM.
 * Cells that a spreadsheet would run as a formula are prefixed with an
 * apostrophe (CSV injection), because lead data comes from public forms.
 */
export type CsvCell = string | number | null | undefined;

const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  let text = typeof value === "number" ? value.toLocaleString("de-DE", { useGrouping: false }) : value;
  if (typeof value === "string" && FORMULA_START.test(text)) text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: CsvCell[][]): string {
  return "﻿" + rows.map((row) => row.map(csvCell).join(";")).join("\r\n") + "\r\n";
}
