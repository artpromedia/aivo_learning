import type { GridFetcher } from "@aivo/admin-contracts/grid";
import { bffGet } from "./client";
import { cursorFetcher } from "./grid";
import type { Result } from "./types";

/**
 * Domain item bank reads (abc-design §A; paging BK-F4 —
 * docs/admin/bk-f4-item-bank-paging-design.md). learning-svc owns the list,
 * admin-svc proxies it with the caller's exact query string:
 *
 *   GET /api/admin-svc/domain-items?size=&cursor=&sort=&q=&f=field:eq:value
 *       &subject=&grade=&subDomain=&status=&surface=&schema=&flagged=true
 *   → { rows, items (same rows), total, offset, pageSize, sort, filters,
 *       nextCursor, prevCursor, hiddenColumns, missingSources, asOf }
 *
 * `domainItemsFetcher` is the AdminDataGrid fetcher FE-S6 switches the
 * console to. `listDomainItems` keeps the console's current behaviour
 * exactly: it follows the cursors up to the 500 rows the flat list used to
 * return, in the same order, so ItemBankClient renders what it always did
 * until FE-S6 moves it to one page at a time.
 */

/** Rows per page when none is asked for (admin grid DEFAULT_PAGE_SIZE). */
export const DOMAIN_ITEM_PAGE_SIZE_DEFAULT = 50;
/** The largest page the server returns; a larger request is clamped to it. */
export const DOMAIN_ITEM_PAGE_SIZE_MAX = 200;
/** The flat list's row cap before paging existed; `listDomainItems` keeps it. */
export const DOMAIN_ITEM_LEGACY_LIST_CAP = 500;

/** Filter fields (direct parameters, or grid `f=<field>:eq:<value>`). `status` is the review state. */
export const DOMAIN_ITEM_FILTER_FIELDS = ["subject", "grade", "subDomain", "status", "surface", "schema", "flagged"] as const;
export type DomainItemFilterField = (typeof DOMAIN_ITEM_FILTER_FIELDS)[number];

/** Server sorts (each a total order); the first is the default. */
export const DOMAIN_ITEM_SORTS = ["itemKey:asc", "itemKey:desc", "createdAt:asc", "createdAt:desc"] as const;
export type DomainItemSort = (typeof DOMAIN_ITEM_SORTS)[number];

/** Review states (domain_items.status). */
export const DOMAIN_ITEM_STATUSES = ["draft", "in_review", "approved", "retired"] as const;

/** Grade spellings the filter accepts (skill-catalogue grades). */
export const DOMAIN_ITEM_GRADES = ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "ADULT"] as const;

export interface DomainItemRow {
  itemId: string; itemKey: string; version: number; schema: string; construct: string;
  scoringMode: string; status: string; authoredBy: string | null; reviewedBy: string | null;
  hasAnswerKey: boolean; payload?: unknown;
  /** Catalogue metadata (BK-F4); null when the item does not record it. */
  subject?: string | null;
  grade?: string | null;
  subDomain?: string | null;
  surface?: string | null;
  createdAt?: string | null;
}

/** One page as the server sends it. */
export interface DomainItemPageWire {
  rows?: DomainItemRow[];
  items?: DomainItemRow[];
  total?: number;
  offset?: number;
  pageSize?: number;
  sort?: string;
  filters?: Record<string, unknown>;
  nextCursor?: string | null;
  prevCursor?: string | null;
}

const PATH = "admin/api/admin-svc/domain-items";

/** Wire row → console row (unknown keys dropped; required fields checked). */
export function adaptDomainItemRow(wire: unknown): DomainItemRow {
  const r = (wire ?? {}) as Record<string, unknown>;
  if (typeof r.itemId !== "string" || typeof r.itemKey !== "string") throw new Error("INVALID_DOMAIN_ITEM");
  const str = (v: unknown): string => (typeof v === "string" ? v : "");
  const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);
  return {
    itemId: r.itemId, itemKey: r.itemKey, version: typeof r.version === "number" ? r.version : 0,
    schema: str(r.schema), construct: str(r.construct), scoringMode: str(r.scoringMode), status: str(r.status),
    authoredBy: strOrNull(r.authoredBy), reviewedBy: strOrNull(r.reviewedBy), hasAnswerKey: r.hasAnswerKey === true,
    ...(r.payload !== undefined ? { payload: r.payload } : {}),
    subject: strOrNull(r.subject), grade: strOrNull(r.grade), subDomain: strOrNull(r.subDomain),
    surface: strOrNull(r.surface), createdAt: strOrNull(r.createdAt),
  };
}

/** AdminDataGrid fetcher over the paged item bank (FE-S6). */
export const domainItemsFetcher: GridFetcher<DomainItemRow> = cursorFetcher(PATH, adaptDomainItemRow);

/**
 * The console's current list call, unchanged in signature and result: every
 * item matching `schema` / `status` / `flagged`, in item-key order, up to the
 * 500 rows the flat list returned — fetched page by page.
 */
export async function listDomainItems(
  filter: { schema?: string; status?: string; flagged?: boolean } = {},
): Promise<Result<{ items: DomainItemRow[] }>> {
  const base = new URLSearchParams();
  if (filter.schema) base.set("schema", filter.schema);
  if (filter.status) base.set("status", filter.status);
  if (filter.flagged) base.set("flagged", "true");
  const items: DomainItemRow[] = [];
  let cursor: string | null = null;
  while (items.length < DOMAIN_ITEM_LEGACY_LIST_CAP) {
    const qs = new URLSearchParams(base);
    qs.set("size", String(Math.min(DOMAIN_ITEM_PAGE_SIZE_MAX, DOMAIN_ITEM_LEGACY_LIST_CAP - items.length)));
    if (cursor) qs.set("cursor", cursor);
    const page: Result<DomainItemPageWire> = await bffGet<DomainItemPageWire>(`${PATH}?${qs}`, () => ({ items: [] }));
    if (page.status === "error") return page;
    if (page.status !== "success") break;
    const rows = Array.isArray(page.data.rows) ? page.data.rows : Array.isArray(page.data.items) ? page.data.items : [];
    items.push(...rows);
    cursor = typeof page.data.nextCursor === "string" ? page.data.nextCursor : null;
    if (!cursor || rows.length === 0) break;
  }
  return { status: "success", data: { items: items.slice(0, DOMAIN_ITEM_LEGACY_LIST_CAP) } };
}
