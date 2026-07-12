/**
 * Real downloadable export artifacts.
 *
 * Export endpoints stream ACTUAL bytes from the authenticated route with a
 * correct Content-Type and an attachment Content-Disposition — never an
 * `export://` placeholder or a bare JSON `{ url }` the client can't fetch
 * (RS-P1-01). Services build an `ExportArtifact`; routes hand it to
 * `fileResponse`, which sets the download headers.
 */
import { NextResponse } from "next/server";

export interface ExportArtifact {
  /** Download filename, e.g. `audit-acme-2026-07-12.csv`. */
  filename: string;
  /** MIME type, e.g. `text/csv; charset=utf-8`. */
  contentType: string;
  /** UTF-8 document body (CSV / JSON / Markdown). Must be non-empty. */
  body: string;
}

/** RFC 4180 CSV cell escaping (objects are JSON-encoded, then quoted). */
function csvCell(v: unknown): string {
  const str = v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

/** Build a CSV document — UTF-8 BOM (Excel-friendly) + CRLF rows. */
export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers, ...rows].map((r) => r.map(csvCell).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}

/** Filesystem/URL-safe slug for filename segments. */
export function slug(s: string): string {
  return (
    String(s)
      .replace(/[^A-Za-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || "export"
  );
}

/** YYYY-MM-DD date stamp for filenames. */
export function stampDate(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Stream a real downloadable artifact from an authenticated route: correct
 * Content-Type, an attachment Content-Disposition (with an RFC 5987
 * `filename*` for non-ASCII), a Content-Length, and no-store caching.
 */
export function fileResponse(a: ExportArtifact): NextResponse {
  const bytes = Buffer.from(a.body, "utf8");
  const asciiName = a.filename.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": a.contentType,
      "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(a.filename)}`,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
