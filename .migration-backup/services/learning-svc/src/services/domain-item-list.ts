/**
 * Admin item-bank list query (BK-F4 — docs/admin/bk-f4-item-bank-paging-design.md).
 *
 *   GET /api/learning/domain-items?size=&cursor=&sort=&q=&f=…&subject=&grade=…
 *
 * The admin grid contract (`@aivo/admin-contracts/grid`): one page per
 * request (default 50, at most 200 rows), an opaque cursor, one sort with a
 * TOTAL order, server-side search and typed filters, and an exact total. The
 * console's existing direct parameters (`schema`, `status`, `flagged`) keep
 * their meaning; the grid's `f=field:eq:value` names the same fields.
 *
 * Pure parsing + SQL building; the route (routes/domain-items.ts) runs the
 * two queries. A value outside a filter's vocabulary is a 400, never a
 * silently ignored filter: an unknown subject must not list the whole bank as
 * if it matched.
 */
import { createHash } from "node:crypto";
import { and, asc, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { domainItems } from "@aivo/db";
import { canonicalizeSubject, type SubjectId } from "@aivo/aivo-intelligence-contracts";

/** Rows per page when the caller names none (admin grid DEFAULT_PAGE_SIZE). */
export const DOMAIN_ITEM_PAGE_SIZE_DEFAULT = 50;
/** The largest page served; a larger request is clamped to it (admin-svc's grid cap). */
export const DOMAIN_ITEM_PAGE_SIZE_MAX = 200;
/** Longest accepted search term. */
export const DOMAIN_ITEM_SEARCH_MAX = 200;

/** domain_items.status — the review state. */
export const DOMAIN_ITEM_STATUSES = ["draft", "in_review", "approved", "retired"] as const;
export type DomainItemStatus = (typeof DOMAIN_ITEM_STATUSES)[number];

/** Skill-catalogue grade spellings (packages/skill-graphs catalogue `gradeBand`). */
export const DOMAIN_ITEM_GRADES = ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "ADULT"] as const;
export type DomainItemGrade = (typeof DOMAIN_ITEM_GRADES)[number];

/** Sorts, each a total order (ties broken down to the row id). The first is the default. */
export const DOMAIN_ITEM_SORTS = ["itemKey:asc", "itemKey:desc", "createdAt:asc", "createdAt:desc"] as const;
export type DomainItemSort = (typeof DOMAIN_ITEM_SORTS)[number];

/** Fields a filter (direct parameter or grid `f=field:eq:value`) may name. */
export const DOMAIN_ITEM_FILTER_FIELDS = ["subject", "grade", "subDomain", "status", "surface", "schema", "flagged"] as const;
export type DomainItemFilterField = (typeof DOMAIN_ITEM_FILTER_FIELDS)[number];

export interface DomainItemFilters {
  subject?: SubjectId;
  grade?: DomainItemGrade;
  subDomain?: string;
  status?: DomainItemStatus;
  surface?: string;
  schema?: string;
  /** Only items whose calibration stats carry a flag. */
  flagged?: true;
}

export interface DomainItemListQuery {
  pageSize: number;
  /** 0-based offset of the page's first row (decoded from the cursor). */
  offset: number;
  sort: DomainItemSort;
  search: string | null;
  filters: DomainItemFilters;
}

export type DomainItemListQueryResult =
  | { ok: true; query: DomainItemListQuery }
  | { ok: false; error: "invalid_query" | "invalid_cursor"; field: string; reason: string };

/* ------------------------------ Normalizers ------------------------------ */

const SUB_DOMAIN_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SURFACE_RE = /^[a-z][a-z0-9_]*$/;
const SLUG_MAX = 64;

/** Any spelling canonicalizeSubject knows → canonical SubjectId; null otherwise. */
export function normalizeDomainItemSubject(value: unknown): SubjectId | null {
  return typeof value === "string" ? canonicalizeSubject(value) : null;
}

/** `K`, `k`, `PRE_K`, `pre-k`, `prek`, `1`…`12`, `adult` → the catalogue spelling; null otherwise. */
export function normalizeDomainItemGrade(value: unknown): DomainItemGrade | null {
  if (typeof value !== "string") return null;
  const upper = value.trim().toUpperCase().replace(/-/g, "_");
  const spelled = upper === "PREK" ? "PRE_K" : upper;
  return (DOMAIN_ITEM_GRADES as readonly string[]).includes(spelled) ? (spelled as DomainItemGrade) : null;
}

/** A catalogue sub-domain slug (kebab-case, ≤ 64); null otherwise. */
export function normalizeDomainItemSubDomain(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v.length > 0 && v.length <= SLUG_MAX && SUB_DOMAIN_RE.test(v) ? v : null;
}

/** An item surface slug (snake_case, ≤ 64); null otherwise. */
export function normalizeDomainItemSurface(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v.length > 0 && v.length <= SLUG_MAX && SURFACE_RE.test(v) ? v : null;
}

export function normalizeDomainItemStatus(value: unknown): DomainItemStatus | null {
  return typeof value === "string" && (DOMAIN_ITEM_STATUSES as readonly string[]).includes(value)
    ? (value as DomainItemStatus)
    : null;
}

/* -------------------------------- Cursor --------------------------------- */

interface CursorBody {
  /** 0-based offset of the page's first row. */
  o: number;
  /** The query signature the cursor was minted under. */
  q: string;
}

/** Stable signature of everything a cursor's position depends on (sort, search, filters). */
export function domainItemQuerySignature(query: Pick<DomainItemListQuery, "sort" | "search" | "filters">): string {
  const filters = Object.fromEntries(
    DOMAIN_ITEM_FILTER_FIELDS.filter((f) => query.filters[f] !== undefined).map((f) => [f, query.filters[f]]),
  );
  return createHash("sha256")
    .update(JSON.stringify({ sort: query.sort, search: query.search, filters }))
    .digest("hex")
    .slice(0, 16);
}

export function encodeDomainItemCursor(offset: number, signature: string): string {
  return Buffer.from(JSON.stringify({ o: offset, q: signature } satisfies CursorBody), "utf8").toString("base64url");
}

/** The cursor's offset, or null when it is malformed or was minted for another query. */
export function decodeDomainItemCursor(raw: string, signature: string): number | null {
  try {
    const body = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<CursorBody>;
    if (!body || typeof body !== "object" || body.q !== signature) return null;
    return Number.isSafeInteger(body.o) && (body.o as number) >= 0 ? (body.o as number) : null;
  } catch {
    return null;
  }
}

/* --------------------------------- Parse --------------------------------- */

type RawQuery = Record<string, unknown>;

/** A single-valued parameter; a repeated one is ambiguous (`multiple`). */
function single(raw: RawQuery, key: string): { value?: string; multiple?: true } {
  const v = raw[key];
  if (v === undefined) return {};
  if (Array.isArray(v)) return v.length === 1 && typeof v[0] === "string" ? { value: v[0] } : { multiple: true };
  return typeof v === "string" ? { value: v } : { multiple: true };
}

const fail = (field: string, reason: string, error: "invalid_query" | "invalid_cursor" = "invalid_query") =>
  ({ ok: false, error, field, reason }) as const;

/** Normalize one filter value; undefined = the field's "no filter" value (flagged=false). */
function filterValue(field: DomainItemFilterField, value: string): { ok: true; value: unknown } | { ok: false } {
  switch (field) {
    case "subject": {
      const v = normalizeDomainItemSubject(value);
      return v ? { ok: true, value: v } : { ok: false };
    }
    case "grade": {
      const v = normalizeDomainItemGrade(value);
      return v ? { ok: true, value: v } : { ok: false };
    }
    case "subDomain": {
      const v = normalizeDomainItemSubDomain(value);
      return v ? { ok: true, value: v } : { ok: false };
    }
    case "surface": {
      const v = normalizeDomainItemSurface(value);
      return v ? { ok: true, value: v } : { ok: false };
    }
    case "status": {
      const v = normalizeDomainItemStatus(value);
      return v ? { ok: true, value: v } : { ok: false };
    }
    case "schema":
      return value.length > 0 && value.length <= 128 ? { ok: true, value } : { ok: false };
    case "flagged":
      // The console sends `true`; `false` / empty mean "no filter", as before.
      if (value === "true") return { ok: true, value: true };
      if (value === "false" || value === "") return { ok: true, value: undefined };
      return { ok: false };
  }
}

function isFilterField(value: string): value is DomainItemFilterField {
  return (DOMAIN_ITEM_FILTER_FIELDS as readonly string[]).includes(value);
}

/** Parse a list request's query (Fastify's parsed querystring: repeated keys are arrays). */
export function parseDomainItemListQuery(raw: RawQuery): DomainItemListQueryResult {
  // Page size: `size` (grid) or `pageSize`; integer ≥ 1; above the maximum it is clamped.
  const size = single(raw, "size");
  const pageSizeParam = single(raw, "pageSize");
  if (size.multiple || pageSizeParam.multiple) return fail("size", "repeated");
  if (size.value !== undefined && pageSizeParam.value !== undefined && size.value !== pageSizeParam.value) {
    return fail("size", "size_and_pageSize_differ");
  }
  const sizeRaw = size.value ?? pageSizeParam.value;
  let pageSize = DOMAIN_ITEM_PAGE_SIZE_DEFAULT;
  if (sizeRaw !== undefined) {
    if (!/^\d{1,9}$/.test(sizeRaw)) return fail("size", "not_a_positive_integer");
    const n = Number(sizeRaw);
    if (n < 1) return fail("size", "not_a_positive_integer");
    pageSize = Math.min(n, DOMAIN_ITEM_PAGE_SIZE_MAX);
  }

  // Sort: one of the total orders (a bare column means ascending).
  const sortParam = single(raw, "sort");
  if (sortParam.multiple) return fail("sort", "repeated");
  let sort: DomainItemSort = DOMAIN_ITEM_SORTS[0];
  if (sortParam.value !== undefined && sortParam.value !== "") {
    const spelled = sortParam.value.includes(":") ? sortParam.value : `${sortParam.value}:asc`;
    if (!(DOMAIN_ITEM_SORTS as readonly string[]).includes(spelled)) return fail("sort", "unknown_sort");
    sort = spelled as DomainItemSort;
  }

  // Search: `q` (grid) or `search`, trimmed, matched literally.
  const q = single(raw, "q");
  const searchParam = single(raw, "search");
  if (q.multiple || searchParam.multiple) return fail("q", "repeated");
  const searchRaw = (q.value ?? searchParam.value ?? "").trim();
  if (q.value !== undefined && searchParam.value !== undefined && q.value.trim() !== searchParam.value.trim()) {
    return fail("q", "q_and_search_differ");
  }
  if (searchRaw.length > DOMAIN_ITEM_SEARCH_MAX) return fail("q", "too_long");
  const search = searchRaw.length > 0 ? searchRaw : null;

  // Filters: direct parameters, then grid `f=field:eq:value`; one value per field.
  const filters: DomainItemFilters = {};
  const seen = new Map<DomainItemFilterField, unknown>();
  const apply = (field: DomainItemFilterField, value: string): DomainItemListQueryResult | null => {
    const parsed = filterValue(field, value);
    if (!parsed.ok) return fail(field, "unknown_value");
    if (seen.has(field) && seen.get(field) !== parsed.value) return fail(field, "conflicting_values");
    seen.set(field, parsed.value);
    if (parsed.value === undefined) delete (filters as Record<string, unknown>)[field];
    else (filters as Record<string, unknown>)[field] = parsed.value;
    return null;
  };
  for (const field of DOMAIN_ITEM_FILTER_FIELDS) {
    const direct = single(raw, field);
    if (direct.multiple) return fail(field, "repeated");
    if (direct.value === undefined) continue;
    // An empty direct parameter is "no filter" (the console sends `?status=` for all statuses).
    if (direct.value === "" && field !== "flagged") continue;
    const problem = apply(field, direct.value);
    if (problem) return problem;
  }
  const grid = raw.f === undefined ? [] : Array.isArray(raw.f) ? raw.f : [raw.f];
  for (const entry of grid) {
    if (typeof entry !== "string") return fail("f", "malformed");
    const [field, op, ...rest] = entry.split(":");
    const value = rest.join(":");
    if (!field || !isFilterField(field)) return fail("f", "unknown_field");
    if (op !== "eq") return fail("f", "unsupported_operator");
    const problem = apply(field, value);
    if (problem) return problem;
  }

  // Cursor: an offset for exactly this sort, search and filter set.
  const cursorParam = single(raw, "cursor");
  if (cursorParam.multiple) return fail("cursor", "repeated", "invalid_cursor");
  let offset = 0;
  if (cursorParam.value !== undefined && cursorParam.value !== "") {
    const decoded = decodeDomainItemCursor(cursorParam.value, domainItemQuerySignature({ sort, search, filters }));
    if (decoded === null) return fail("cursor", "malformed_or_foreign", "invalid_cursor");
    offset = decoded;
  }

  return { ok: true, query: { pageSize, offset, sort, search, filters } };
}

/* ---------------------------------- SQL ---------------------------------- */

/** ILIKE pattern for a literal substring (`\`, `%`, `_` escaped; Postgres's default escape is `\`). */
export function containsPattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** The WHERE clause for a query's filters and search (undefined = every row). */
export function domainItemWhere(query: Pick<DomainItemListQuery, "filters" | "search">): SQL | undefined {
  const f = query.filters;
  const conds: SQL[] = [];
  if (f.subject) conds.push(eq(domainItems.subject, f.subject));
  if (f.grade) conds.push(eq(domainItems.grade, f.grade));
  if (f.subDomain) conds.push(eq(domainItems.subDomain, f.subDomain));
  if (f.surface) conds.push(eq(domainItems.surface, f.surface));
  if (f.status) conds.push(eq(domainItems.status, f.status));
  if (f.schema) conds.push(eq(domainItems.schema, f.schema));
  if (f.flagged) {
    conds.push(
      sql`exists (select 1 from domain_item_stats s where s.item_id = ${domainItems.id} and s.flagged_at is not null)`,
    );
  }
  if (query.search) {
    const pattern = containsPattern(query.search);
    conds.push(or(ilike(domainItems.itemKey, pattern), ilike(domainItems.construct, pattern), ilike(domainItems.schema, pattern))!);
  }
  return conds.length === 0 ? undefined : conds.length === 1 ? conds[0] : and(...conds);
}

/** ORDER BY for a sort — always a total order down to the row id. */
export function domainItemOrderBy(sort: DomainItemSort): SQL[] {
  const dir = sort.endsWith(":desc") ? desc : asc;
  return sort.startsWith("itemKey")
    ? [dir(domainItems.itemKey), dir(domainItems.version), dir(domainItems.id)]
    : [dir(domainItems.createdAt), dir(domainItems.id)];
}

/** The page envelope's cursors (null at either end). */
export function domainItemCursors(
  query: DomainItemListQuery,
  rows: number,
  total: number,
): { nextCursor: string | null; prevCursor: string | null } {
  const signature = domainItemQuerySignature(query);
  return {
    nextCursor: query.offset + rows < total ? encodeDomainItemCursor(query.offset + rows, signature) : null,
    prevCursor: query.offset > 0 ? encodeDomainItemCursor(Math.max(0, query.offset - query.pageSize), signature) : null,
  };
}
