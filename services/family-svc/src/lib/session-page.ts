/**
 * Cursor paging for GET /api/family/learners/:learnerId/sessions.
 *
 * Wire contract (backward compatible: a client that sends none of these gets
 * exactly the pre-paging answer, the 20 most recent sessions):
 *   - `limit`    integer 1..51, default 20. 51 lets a client show 50 rows and
 *                over-fetch one to learn whether older rows exist.
 *   - `before`   ISO-8601 timestamp WITH an offset (`Z` or `±HH:MM`): the
 *                `startsAt` of the oldest row the client holds.
 *   - `beforeId` uuid: that row's `id`.
 * `before` and `beforeId` travel together; either alone, a duplicate key or a
 * malformed value is a typed 400.
 *
 * Ordering is a TOTAL order: (startedAt truncated to milliseconds) desc, then
 * id desc. The response carries startsAt at millisecond precision (JS Date),
 * while PostgreSQL keeps microseconds, so the server orders and compares at
 * the precision the client can echo back — otherwise rows inside one
 * millisecond could be skipped or repeated across pages (the same class of
 * bug lib/role-task-page.ts guards against).
 */
import { isUuid } from "../auth.js";

export const SESSION_PAGE_DEFAULT_LIMIT = 20;
export const SESSION_PAGE_MAX_LIMIT = 51;

export interface SessionPageCursor {
  /** Millisecond-precision instant of the cursor row's startedAt. */
  before: Date;
  beforeId: string;
}

export type SessionPageParse =
  | { ok: true; limit: number; cursor: SessionPageCursor | null }
  | { ok: false; code: "invalid_session_page_limit" | "invalid_session_page_cursor"; message: string };

const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;

function single(value: unknown): { present: boolean; value: string | null } {
  if (value === undefined) return { present: false, value: null };
  // A repeated key arrives as an array: ambiguous, so it is malformed.
  if (typeof value !== "string") return { present: true, value: null };
  return { present: true, value };
}

export function parseSessionPage(query: unknown): SessionPageParse {
  const q = (query && typeof query === "object" ? query : {}) as Record<string, unknown>;

  let limit = SESSION_PAGE_DEFAULT_LIMIT;
  const rawLimit = single(q.limit);
  if (rawLimit.present) {
    const v = rawLimit.value;
    if (v === null || !/^\d{1,3}$/.test(v) || Number(v) < 1 || Number(v) > SESSION_PAGE_MAX_LIMIT) {
      return { ok: false, code: "invalid_session_page_limit", message: `limit must be an integer from 1 to ${SESSION_PAGE_MAX_LIMIT}` };
    }
    limit = Number(v);
  }

  const rawBefore = single(q.before);
  const rawBeforeId = single(q.beforeId);
  if (!rawBefore.present && !rawBeforeId.present) return { ok: true, limit, cursor: null };
  if (!rawBefore.present || !rawBeforeId.present) {
    return { ok: false, code: "invalid_session_page_cursor", message: "before and beforeId must be sent together" };
  }
  const before = rawBefore.value;
  const at = before !== null && ISO_WITH_OFFSET.test(before) ? Date.parse(before) : Number.NaN;
  if (!Number.isFinite(at)) {
    return { ok: false, code: "invalid_session_page_cursor", message: "before must be an ISO-8601 timestamp with an offset" };
  }
  if (!isUuid(rawBeforeId.value)) {
    return { ok: false, code: "invalid_session_page_cursor", message: "beforeId must be a uuid" };
  }
  return { ok: true, limit, cursor: { before: new Date(at), beforeId: rawBeforeId.value.toLowerCase() } };
}
