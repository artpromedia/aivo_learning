/**
 * D15 B1.B1 (IA-13): Optimistic version check on IEP section edits.
 *
 * Zero-migration design (`proposal-d15-iep-section-version.md`):
 * - Accepts an optional `expectedVersion` in the PATCH body (ISO timestamp,
 *   epoch ms number, or matching string) OR an HTTP `If-Match` header.
 * - Compares against the row's current `updatedAt` (and optional `contentHash`).
 * - When supplied and stale, returns HTTP 409 with:
 *     { code: "STALE_VERSION", error, currentVersion, updatedBy, updatedAt }
 * - When omitted, preserves backward compatibility for existing callers.
 */

import type { FastifyRequest } from "fastify";

export interface SectionVersionRow {
  updatedAt: Date | string;
  updatedBy?: string | null;
}

export interface StaleSectionVersionPayload {
  code: "STALE_VERSION";
  error: string;
  currentVersion: string;
  updatedBy: string | null;
  updatedAt: string;
}

function normalizeToken(raw: unknown): string | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return new Date(raw).toISOString();
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().replace(/^W\//i, "").replace(/^"|"$/g, "").trim();
  if (!trimmed || trimmed === "*") return null;
  if (/^\d+$/.test(trimmed)) {
    const ms = Number(trimmed);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : trimmed;
  }
  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : trimmed;
}

export function extractExpectedSectionVersion(req: FastifyRequest): string | null {
  const body = req.body as { expectedVersion?: unknown } | null | undefined;
  const fromBody = normalizeToken(body?.expectedVersion);
  if (fromBody !== null) return fromBody;
  const ifMatch = req.headers["if-match"];
  const rawHeader = Array.isArray(ifMatch) ? ifMatch[0] : ifMatch;
  return normalizeToken(rawHeader);
}

export function checkSectionExpectedVersion(
  req: FastifyRequest,
  row: SectionVersionRow,
  currentContentHash?: string | null,
): StaleSectionVersionPayload | null {
  const expected = extractExpectedSectionVersion(req);
  if (expected === null) return null;

  const currentDate = row.updatedAt instanceof Date ? row.updatedAt : new Date(row.updatedAt);
  const currentIso = currentDate.toISOString();

  if (expected === currentIso) return null;
  if (currentContentHash && expected === currentContentHash) return null;

  return {
    code: "STALE_VERSION",
    error: "This IEP section changed since it was loaded. Reload the latest version before saving.",
    currentVersion: currentIso,
    updatedBy: row.updatedBy ?? null,
    updatedAt: currentIso,
  };
}

/**
 * Returns a timestamp strictly newer than `previous` so two back-to-back
 * serialized saves within the same millisecond never share the same
 * `updatedAt` version token.
 */
export function nextSectionUpdatedAt(previous: Date | string): Date {
  const prevMs = previous instanceof Date ? previous.getTime() : Date.parse(previous);
  const nowMs = Date.now();
  return new Date(Number.isFinite(prevMs) && nowMs <= prevMs ? prevMs + 1 : nowMs);
}
