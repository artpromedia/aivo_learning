/**
 * Shared helpers for the platform console reads (redesign addendum C6,
 * WS2): typed 422/503 bodies, bounded `limit` parsing, opaque keyset
 * cursors and ISO range parsing.
 *
 * The rules these helpers encode:
 *  - a read that cannot reach its source answers
 *    503 {code:"temporarily_unavailable", retryable:true}, never 200 + [];
 *  - validation failures are 422 {error:"validation", code:"invalid_<field>"};
 *  - cursors are opaque base64url JSON; a cursor that does not decode to the
 *    expected keyset shape is 422 invalid_cursor (never silently page 1).
 */
import type { FastifyReply } from "fastify";

export function sendUnavailable(
  reply: FastifyReply,
  extra: Record<string, unknown> = {},
): FastifyReply {
  return reply.code(503).send({
    error: "temporarily_unavailable",
    code: "temporarily_unavailable",
    retryable: true,
    ...extra,
  });
}

export function sendInvalid(
  reply: FastifyReply,
  code: string,
  extra: Record<string, unknown> = {},
): FastifyReply {
  return reply.code(422).send({ error: "validation", code, ...extra });
}

/** `limit` in [1, max]; absent → `def`; anything else → null (caller 422s). */
export function parseLimit(raw: unknown, def: number, max: number): number | null {
  if (raw === undefined || raw === null || raw === "") return def;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > max) return null;
  return n;
}

export function encodeKeyset(payload: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

/**
 * Decode an opaque keyset cursor. Returns `undefined` when no cursor was
 * sent, `null` when one was sent but is malformed (→ 422), else the payload.
 * `validate` checks the payload's shape for the route's keyset.
 */
export function decodeKeyset<T>(
  raw: unknown,
  validate: (v: Record<string, unknown>) => T | null,
): T | null | undefined {
  if (raw === undefined || raw === null || raw === "") return undefined;
  if (typeof raw !== "string" || raw.length > 512) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return validate(parsed as Record<string, unknown>);
  } catch {
    return null;
  }
}

/** ISO timestamp string → Date, or null when unparseable. */
export function parseIso(raw: unknown): Date | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 64) return null;
  const t = Date.parse(raw);
  return Number.isNaN(t) ? null : new Date(t);
}

/** A search needle: trimmed, 1–200 chars; LIKE metacharacters escaped. */
export function parseSearch(raw: unknown): { ok: true; value: string | null } | { ok: false } {
  if (raw === undefined || raw === null || raw === "") return { ok: true, value: null };
  if (typeof raw !== "string") return { ok: false };
  const v = raw.trim();
  if (v.length === 0) return { ok: true, value: null };
  if (v.length > 200) return { ok: false };
  return { ok: true, value: v };
}

/** Escape `%`, `_` and `\` for an ILIKE pattern used with the default escape. */
export function likePattern(needle: string): string {
  return `%${needle.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Rows from `db.execute(sql…)` across drivers (postgres-js array vs pg {rows}). */
export function rowsOf<T = Record<string, unknown>>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  const rows = (result as { rows?: unknown } | null)?.rows;
  return Array.isArray(rows) ? (rows as T[]) : [];
}

export function iso(v: unknown): string | null {
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "string" && v) {
    const t = Date.parse(v);
    return Number.isNaN(t) ? v : new Date(t).toISOString();
  }
  return null;
}
