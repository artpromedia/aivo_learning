/**
 * Read-state contract for district/school list reads (redesign addendum C1 +
 * C5, workstream WS4).
 *
 * Every list read answers ONE of three truthful states, additively next to
 * its existing payload (the payload shapes are unchanged):
 *
 *   - `ready`          — rows exist;
 *   - `empty`          — the query was answered and found nothing (`filtered`
 *                        says whether a filter/search narrowed it);
 *   - `not_configured` — a prerequisite the list depends on is not set up
 *                        (`reason` names it), e.g. classrooms before any
 *                        school exists.
 *
 * A read that FAILED is none of these: it is `503 temporarily_unavailable`,
 * never `200` with an empty list. `readAt` is when the server answered;
 * `sourceAsOf` (derived data only) is how fresh the underlying source is —
 * for live SQL aggregates it equals readAt.
 */

export type ListReadState = "ready" | "empty" | "not_configured";

export interface ListReadMeta {
  state: ListReadState;
  /** Present only for `not_configured`. */
  reason?: string;
  filtered: boolean;
  readAt: string;
}

export function listReadMeta(
  count: number,
  opts: { filtered?: boolean; notConfiguredReason?: string | null; readAt?: Date } = {},
): ListReadMeta {
  const readAt = (opts.readAt ?? new Date()).toISOString();
  const filtered = Boolean(opts.filtered);
  if (count > 0) return { state: "ready", filtered, readAt };
  if (opts.notConfiguredReason) {
    return { state: "not_configured", reason: opts.notConfiguredReason, filtered, readAt };
  }
  return { state: "empty", filtered, readAt };
}

export const TEMPORARILY_UNAVAILABLE = {
  error: "temporarily_unavailable",
  code: "temporarily_unavailable",
  retryable: true,
} as const;

/**
 * Wrap a read handler so a thrown dependency failure answers
 * `503 { code: "temporarily_unavailable", source }` instead of a generic 500
 * (and never an empty success). Errors that already carry a 4xx status pass
 * through untouched; a handler that already replied is left alone.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function failClosedRead(
  source: string,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  handler: (req: any, reply: any) => Promise<unknown>,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
): (req: any, reply: any) => Promise<unknown> {
  return async (req, reply) => {
    try {
      return await handler(req, reply);
    } catch (err) {
      const status = (err as { statusCode?: unknown })?.statusCode;
      if (typeof status === "number" && status >= 400 && status < 500) throw err;
      if (reply.sent) throw err;
      (req as { log?: { warn?: (o: object, m?: string) => void } })?.log?.warn?.(
        { err: String(err), source },
        "district/school read failed; answering 503",
      );
      return reply.status(503).send({ ...TEMPORARILY_UNAVAILABLE, source });
    }
  };
}

/** Opaque keyset cursor over (createdAt, id), newest first. */
export function encodeKeysetCursor(last: { createdAt: Date | string; id: string }): string {
  const t = new Date(last.createdAt).toISOString();
  return Buffer.from(JSON.stringify({ t, id: last.id }), "utf8").toString("base64url");
}

export function decodeKeysetCursor(raw: string): { createdAt: Date; id: string } | null {
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { t?: unknown; id?: unknown };
    if (typeof v.t !== "string" || typeof v.id !== "string" || !v.id) return null;
    const at = new Date(v.t);
    return Number.isNaN(at.getTime()) ? null : { createdAt: at, id: v.id };
  } catch {
    return null;
  }
}

/** Opaque keyset cursor over (name, id), ascending — for name-sorted lists. */
export function encodeNameCursor(last: { name: string; id: string }): string {
  return Buffer.from(JSON.stringify({ n: last.name, id: last.id }), "utf8").toString("base64url");
}

export function decodeNameCursor(raw: string): { name: string; id: string } | null {
  try {
    const v = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as { n?: unknown; id?: unknown };
    if (typeof v.n !== "string" || typeof v.id !== "string" || !v.id) return null;
    return { name: v.n, id: v.id };
  } catch {
    return null;
  }
}

const UUID_RE =/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A person's label, never an opaque id: null for empty, id-equal or uuid-shaped values. */
export function personLabel(candidate: unknown, id?: string | null): string | null {
  if (typeof candidate !== "string") return null;
  const v = candidate.trim();
  if (!v || (id && v === id) || UUID_RE.test(v)) return null;
  return v;
}

/** Staff dormancy rule echoed on every staff read so the UI never guesses it. */
export const STAFF_DORMANT_THRESHOLD_DAYS = 90;

export function isDormant(
  lastActiveAt: Date | string | null | undefined,
  createdAt: Date | string | null | undefined,
  now: Date = new Date(),
  thresholdDays = STAFF_DORMANT_THRESHOLD_DAYS,
): boolean {
  const basis = lastActiveAt ?? createdAt;
  if (!basis) return false;
  const t = new Date(basis).getTime();
  if (Number.isNaN(t)) return false;
  return now.getTime() - t > thresholdDays * 24 * 3600 * 1000;
}
