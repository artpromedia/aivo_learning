import {
  serializeQuery,
  type GridFetcher, type GridPage, type GridQueryState,
} from "@aivo/admin-contracts/grid";

/**
 * Browser → BFF cursor fetcher factory for AdminDataGrid.
 *
 * The grid's contract is strict: it receives ONE page and a pair of opaque
 * cursors, and every data operation (sort, filter, search, tab, page) is a
 * server round-trip. This factory turns a BFF list path into that fetcher.
 *
 * Wire format the backend speaks (admin-svc pagination contract, packet A3):
 *
 *   GET /api/admin-svc/<list>?cursor=&size=&sort=&q=&tab=&f=…
 *   → { rows|items|data: [...], nextCursor, prevCursor, total|null,
 *       offset, hiddenColumns?: [{key,label,reason}], missingSources?: [] }
 *
 * BACKEND REQUIREMENT (flagged, not invented): endpoints that today return a
 * bare full array (learners, tenants, coupons, audit, support) need the cursor
 * envelope server-side. Until a list gains it, the adapter treats a bare-array
 * response as a SINGLE page and says so via `total = rows.length` — it never
 * fakes cursors and never re-implements paging in the browser, so the moment
 * the backend paginates, the console is already correct.
 */
export function cursorFetcher<Row>(
  path: string,
  adaptRow: (wire: unknown) => Row,
): GridFetcher<Row> {
  return async (query: GridQueryState): Promise<GridPage<Row>> => {
    const params = serializeQuery(query);
    const search = params.toString();
    const res = await fetch(`/api/bff/${path}${search ? `?${search}` : ""}`, {
      headers: { accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    const wire: unknown = await res.json();
    return adaptPage(wire, adaptRow);
  };
}

/** Exported for tests; tolerant of the two shapes the fleet returns today. */
export function adaptPage<Row>(wire: unknown, adaptRow: (w: unknown) => Row): GridPage<Row> {
  const w = wire as Record<string, unknown>;
  const list = Array.isArray(wire)
    ? (wire as unknown[])
    : firstArray(w, "rows", "items", "accounts", "jobs", "staff", "learners", "tenants", "data");
  const rows = list.map(adaptRow);
  const paginated = !Array.isArray(wire) && ("nextCursor" in w || "prevCursor" in w || "offset" in w);
  return {
    rows,
    nextCursor: paginated && typeof w.nextCursor === "string" ? w.nextCursor : null,
    prevCursor: paginated && typeof w.prevCursor === "string" ? w.prevCursor : null,
    total: paginated
      ? (typeof w.total === "number" ? w.total : null)
      : rows.length, // single-page response: the honest total IS the page
    offset: paginated && typeof w.offset === "number" ? w.offset : 1,
    hiddenColumns: Array.isArray(w?.hiddenColumns)
      ? (w.hiddenColumns as GridPage<Row>["hiddenColumns"])
      : [],
    missingSources: Array.isArray(w?.missingSources) ? (w.missingSources as string[]) : [],
    asOf: typeof w?.asOf === "string" ? w.asOf : new Date().toISOString(),
  };
}

function firstArray(w: Record<string, unknown> | undefined, ...keys: string[]): unknown[] {
  for (const key of keys) {
    const v = w?.[key];
    if (Array.isArray(v)) return v;
  }
  // F2: a successful response with no recognised list is a contract
  // mismatch — surface it as a grid error, never as "no results".
  throw new Error("INCOMPATIBLE_PAYLOAD");
}
