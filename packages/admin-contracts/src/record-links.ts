/**
 * Record deep links + return context (UX pack 2026-10-19, A-1 / UX-08).
 * Shared by both admin surfaces.
 *
 * A dashboard queue row may carry a link to the record it names, and the
 * destination must be able to send the operator back to the dashboard they
 * came from WITH their scope/period intact. Two URL parameters carry that:
 *
 *   ?record=<id>  — which record the owning console should open. The console
 *                   still authorizes the read server-side; the parameter only
 *                   says WHICH record, never WHETHER the caller may see it.
 *   ?from=<path>  — where "back" returns to. Untrusted input: it is accepted
 *                   only as a same-origin relative path under an allowed
 *                   prefix, so it can never become an open redirect.
 *
 * Doctrine: a visible link is not permission. Builders emit a record link
 * only when the role can reach the owning console AND the console can open
 * that record by id; the console and its backend re-check both.
 */

export const RECORD_PARAM = "record";
export const RETURN_PARAM = "from";

/** Max length of a return path we will carry or honor. */
export const MAX_RETURN_PATH_LENGTH = 512;

/**
 * Record ids are opaque but shape-checked so a crafted value cannot smuggle
 * path segments, query syntax or markup into a destination URL.
 */
const RECORD_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

export function isSafeRecordId(id: unknown): id is string {
  return typeof id === "string" && RECORD_ID_RE.test(id);
}

/** Read and shape-check `?record=` from untrusted search params. */
export function readRecordParam(
  params: URLSearchParams | Record<string, string | string[] | undefined> | null | undefined,
): string | null {
  const raw = firstParam(params, RECORD_PARAM);
  return isSafeRecordId(raw) ? raw : null;
}

/**
 * Validate an untrusted return path. Returns the normalized
 * `pathname + search` when it is a same-origin relative path under one of
 * `allowedPrefixes`, else null. Rejects scheme-relative (`//host`),
 * backslash tricks (`/\host`), absolute URLs, control characters, encoded
 * traversal and over-long input. The hash is dropped.
 */
export function safeReturnPath(raw: unknown, allowedPrefixes: readonly string[]): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_RETURN_PATH_LENGTH) return null;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  // Control characters / whitespace never belong in a return path.
  if (/[\u0000-\u001f\u007f\s\\]/.test(raw)) return null;
  let url: URL;
  try {
    url = new URL(raw, "http://return.invalid");
  } catch {
    return null;
  }
  if (url.origin !== "http://return.invalid") return null;
  const path = url.pathname;
  // Dot segments are resolved by URL(); refuse inputs that relied on them
  // (including percent-encoded ones) rather than silently re-targeting.
  if (path !== raw.split(/[?#]/)[0] || /%2e|%2f|%5c/i.test(raw.split(/[?#]/)[0])) return null;
  const allowed = allowedPrefixes.some((prefix) => path === prefix || path.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`));
  if (!allowed) return null;
  // Never chain return context: a `from` inside `from` is dropped.
  url.searchParams.delete(RETURN_PARAM);
  const search = url.searchParams.toString();
  return `${path}${search ? `?${search}` : ""}`;
}

/** Read + validate `?from=` from untrusted search params. */
export function readReturnParam(
  params: URLSearchParams | Record<string, string | string[] | undefined> | null | undefined,
  allowedPrefixes: readonly string[],
): string | null {
  return safeReturnPath(firstParam(params, RETURN_PARAM), allowedPrefixes);
}

/**
 * Append (or replace) query parameters on a relative href, keeping its
 * existing query and hash. `null`/`undefined` values are skipped.
 */
export function withParams(href: string, params: Record<string, string | null | undefined>): string {
  const hashAt = href.indexOf("#");
  const hash = hashAt >= 0 ? href.slice(hashAt) : "";
  const beforeHash = hashAt >= 0 ? href.slice(0, hashAt) : href;
  const qAt = beforeHash.indexOf("?");
  const path = qAt >= 0 ? beforeHash.slice(0, qAt) : beforeHash;
  const search = new URLSearchParams(qAt >= 0 ? beforeHash.slice(qAt + 1) : "");
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || v === "") continue;
    search.set(k, v);
  }
  const qs = search.toString();
  return `${path}${qs ? `?${qs}` : ""}${hash}`;
}

/**
 * Build a record deep link into an owning console: `consoleHref` plus
 * `?record=<id>` and, when given, a validated `?from=` return path. Returns
 * null when the id fails the shape check — the caller then renders the row
 * WITHOUT a link rather than a guessed URL.
 */
export function recordHref(
  consoleHref: string,
  recordId: unknown,
  opts: { returnTo?: string | null } = {},
): string | null {
  if (!isSafeRecordId(recordId)) return null;
  return withParams(consoleHref, { [RECORD_PARAM]: recordId, [RETURN_PARAM]: opts.returnTo ?? null });
}

/**
 * Merge a grid's own serialized query with the navigation parameters that
 * must survive grid interaction. A console grid that rewrites the URL on
 * sort/filter/tab would otherwise drop `?from=` and strand the operator
 * without their way back.
 */
export function preserveNavParams(
  gridParams: URLSearchParams,
  currentSearch: string,
  keys: readonly string[] = [RETURN_PARAM],
): URLSearchParams {
  const current = new URLSearchParams(currentSearch);
  const merged = new URLSearchParams(gridParams);
  for (const key of keys) {
    const value = current.get(key);
    if (value !== null && !merged.has(key)) merged.set(key, value);
  }
  return merged;
}

function firstParam(
  params: URLSearchParams | Record<string, string | string[] | undefined> | null | undefined,
  key: string,
): string | null {
  if (!params) return null;
  if (params instanceof URLSearchParams) return params.get(key);
  const v = params[key];
  if (Array.isArray(v)) return v[0] ?? null;
  return typeof v === "string" ? v : null;
}
