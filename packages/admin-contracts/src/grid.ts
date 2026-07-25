/**
 * AdminDataGrid contract (admin design doc 14 §DataTable).
 *
 * The defect this replaces (D1/D20): every admin list was a client component
 * holding the FULL dataset in a React array, filtering with `Array.filter`,
 * sorting with `Array.sort` and paginating with `Array.slice(page…)`. That
 * works in a demo and collapses at a district's 48,000 learners — and worse, it
 * requires shipping the whole dataset to the browser to show six rows.
 *
 * The contract: the grid OWNS presentation and interaction; the SERVER owns the
 * data operations. Query state (cursor, sort, filters, search, density, view)
 * is serialisable, lives in the URL so a view is shareable and restorable, and
 * every change round-trips through a cursor endpoint. The grid never receives
 * more rows than one page.
 *
 * Both apps implement THIS file's types — the platform grid defaults dense, the
 * customer grid defaults comfortable, and nothing else may diverge (design
 * decision 04.4).
 */

/** Sort direction. Only ever one active sort column — matches `aria-sort`. */
export type SortDir = "asc" | "desc";

export interface GridSort {
  columnKey: string;
  dir: SortDir;
}

/** Typed filter — field/operator/value chips, executed server-side. */
export type FilterOp = "eq" | "neq" | "contains" | "gt" | "lt" | "gte" | "lte" | "in" | "between";

export interface GridFilter {
  field: string;
  op: FilterOp;
  /** Serialisable scalar(s); `in` and `between` carry arrays. */
  value: string | number | boolean | readonly (string | number)[];
}

/** The full serialisable query state. This is what a SavedView names. */
export interface GridQueryState {
  /** Opaque server cursor for the CURRENT page; null = first page. */
  cursor: string | null;
  pageSize: number;
  sort: GridSort | null;
  filters: readonly GridFilter[];
  /** Free-text search, server-executed. */
  search: string;
  /** Active tab key ("" = all) — tabs are named server filters, not client predicates. */
  tab: string;
}

export const DEFAULT_PAGE_SIZE = 50;
export const PAGE_SIZES = [25, 50, 100] as const;

export const EMPTY_QUERY: GridQueryState = {
  cursor: null,
  pageSize: DEFAULT_PAGE_SIZE,
  sort: null,
  filters: [],
  search: "",
  tab: "",
};

/**
 * One page of results, straight off the wire. `total` is nullable on purpose:
 * a COUNT over a large audit table can be more expensive than the page itself,
 * and the contract prefers an honest "many" over a stale or heroic number.
 */
export interface GridPage<Row> {
  rows: readonly Row[];
  /** Cursor for the next page; null = last page. */
  nextCursor: string | null;
  /** Cursor for the previous page; null = first page. */
  prevCursor: string | null;
  /** Exact total when the server can afford it; null renders as "of many". */
  total: number | null;
  /** 1-based index of the first row in this page (for "51–100 of …"). */
  offset: number;
  /**
   * Columns the caller's access level removed, WITH the reason named — the
   * grid renders an explanation row so absence is explained, not mysterious.
   */
  hiddenColumns: readonly { key: string; label: string; reason: string }[];
  /** Sources that failed while assembling this page → `data.partial` chrome. */
  missingSources: readonly string[];
  /** Server timestamp the page was assembled at (freshness display). */
  asOf: string;
}

/**
 * What a grid needs from its data source. Implementations wrap a BFF cursor
 * endpoint; the mock harness in tests implements the same signature.
 */
export type GridFetcher<Row> = (query: GridQueryState) => Promise<GridPage<Row>>;

/** A named, shareable query state (doc 14 §SavedView). */
export interface SavedView {
  id: string;
  label: string;
  query: Omit<GridQueryState, "cursor">;
}

// ── URL serialisation ────────────────────────────────────────────────────────
// Query state lives in the URL: a filtered view is a link, browser back
// restores the previous view, and a SavedView is just a stored URL fragment.
// The format is deliberately flat + human-legible (?sort=name:asc&f=status:eq:active).

const FILTER_SEP = ":";

export function serializeQuery(query: GridQueryState): URLSearchParams {
  const params = new URLSearchParams();
  if (query.cursor) params.set("cursor", query.cursor);
  if (query.pageSize !== DEFAULT_PAGE_SIZE) params.set("size", String(query.pageSize));
  if (query.sort) params.set("sort", `${query.sort.columnKey}${FILTER_SEP}${query.sort.dir}`);
  if (query.search) params.set("q", query.search);
  if (query.tab) params.set("tab", query.tab);
  for (const filter of query.filters) {
    const value = Array.isArray(filter.value) ? filter.value.join(",") : String(filter.value);
    params.append("f", [filter.field, filter.op, value].join(FILTER_SEP));
  }
  return params;
}

export function parseQuery(params: URLSearchParams): GridQueryState {
  const sortRaw = params.get("sort");
  let sort: GridSort | null = null;
  if (sortRaw) {
    const [columnKey, dir] = sortRaw.split(FILTER_SEP);
    if (columnKey && (dir === "asc" || dir === "desc")) sort = { columnKey, dir };
  }
  const filters: GridFilter[] = [];
  for (const raw of params.getAll("f")) {
    const [field, op, ...rest] = raw.split(FILTER_SEP);
    const value = rest.join(FILTER_SEP);
    if (!field || !isFilterOp(op) || value === "") continue;
    filters.push({
      field,
      op,
      value: op === "in" || op === "between" ? value.split(",") : value,
    });
  }
  const size = Number.parseInt(params.get("size") ?? "", 10);
  return {
    cursor: params.get("cursor"),
    pageSize: (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_PAGE_SIZE,
    sort,
    filters,
    search: params.get("q") ?? "",
    tab: params.get("tab") ?? "",
  };
}

export function isFilterOp(value: string | undefined): value is FilterOp {
  return value === "eq" || value === "neq" || value === "contains" || value === "gt"
    || value === "lt" || value === "gte" || value === "lte" || value === "in" || value === "between";
}

/** Any query-shape change invalidates the cursor — page position is not portable across queries. */
export function withQueryChange(
  query: GridQueryState,
  change: Partial<Omit<GridQueryState, "cursor">>,
): GridQueryState {
  return { ...query, ...change, cursor: null };
}

/**
 * Bulk actions are DEFINED or absent — never a button without an outcome
 * (defect D2: the old DataTable rendered an inert bulk "Export" button).
 * `kind` decides the confirmation path the grid enforces before invoking.
 */
export interface BulkAction {
  key: string;
  label: string;
  /**
   * plain    → runs after a standard confirm
   * destructive → typed-name ConfirmDialog + consequence copy
   * export   → routes into the ExportWizard with the current query as scope;
   *            the grid never generates a file itself
   */
  kind: "plain" | "destructive" | "export";
}

/** Grid display density. Defaults differ per app (04): platform dense, customer comfortable. */
export type GridDensity = "dense" | "comfortable";
