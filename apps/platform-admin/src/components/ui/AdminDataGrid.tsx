"use client";

import {
  useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition, type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  ChevronUp, ChevronDown, ChevronsUpDown, MoreVertical, ChevronLeft, ChevronRight,
  Lock, RotateCw, AlertTriangle, X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import {
  PAGE_SIZES, parseQuery, serializeQuery, withQueryChange,
  type BulkAction, type GridDensity, type GridFetcher, type GridFilter, type GridPage,
  type GridQueryState, type SavedView,
} from "@aivo/admin-contracts/grid";
import { preserveNavParams } from "@aivo/admin-contracts/record-links";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { useControlPlane } from "./ControlPlaneMode";
import { useSectionSource } from "@/components/ui/SectionState";

export interface GridColumn<Row> {
  key: string;
  label: string;
  align?: "left" | "right";
  cell: (row: Row) => ReactNode;
  /** Sortable columns are sorted SERVER-side; this only marks the header. */
  sortable?: boolean;
  /** Shown in card mode (<768px); the first column is always the card title. */
  cardRole?: "title" | "meta" | "badge" | "hidden";
}

export interface GridRowAction<Row> {
  label: string;
  onSelect: (row: Row) => void;
  danger?: boolean;
  /** Only rendered when the operator can manage this console. */
  manage?: boolean;
}

type GridStatus = "loading" | "ready" | "error";

/**
 * AdminDataGrid — the server-cursor replacement for ui/DataTable.tsx
 * (contract: @aivo/admin-contracts/grid; board 2a).
 *
 * What changed and why:
 *  · Data ops moved server-side. The old table held the full dataset in a
 *    prop and ran filter/sort/slice in the browser — six visible rows cost the
 *    whole table (D1/D20). This grid holds ONE page and a cursor.
 *  · Query state lives in the URL, so a filtered view is a shareable link and
 *    a SavedView is a named query, not a screenshot.
 *  · Bulk actions are defined or absent. The old bulk bar rendered an inert
 *    Export button (D2); here every action carries a handler, and `export`
 *    actions route into the ExportWizard rather than generating anything.
 *  · Sortable headers are real buttons with `aria-sort` + Enter/Space (D7).
 *  · Absence is explained: columns removed by the caller's access level render
 *    an explanation row naming what is hidden and why.
 *  · States are the contract's: skeleton, empty, error + retry, partial
 *    (missing sources named), permission-limited. A failed page is never an
 *    empty one.
 */
export function AdminDataGrid<Row extends { id: string }>({
  heading,
  columns: suppliedColumns,
  fetcher,
  rowName,
  tabs,
  savedViews,
  bulkActions,
  onBulkAction,
  rowActions,
  canManage = false,
  selectable = false,
  onRowClick,
  emptyTitle,
  emptyBody,
  defaultDensity = "dense",
  reloadKey,
  queryControls = true,
  renderFilters,
  formatUpdated,
  hidePreviousPage = false,
  sourceId,
}: {
  heading: string;
  columns: GridColumn<Row>[];
  /** The server-cursor data source — the ONLY place rows come from. */
  fetcher: GridFetcher<Row>;
  /** Accessible name for a row ("Select {name}" / "Actions for {name}"). */
  rowName: (row: Row) => string;
  /** Named server filters rendered as tabs. Counts come from the server page. */
  tabs?: readonly { key: string; label: string }[];
  savedViews?: readonly SavedView[];
  /** Every bulk action is defined here or the bulk bar does not render it. */
  bulkActions?: readonly BulkAction[];
  onBulkAction?: (action: BulkAction, selectedIds: readonly string[]) => void;
  rowActions?: (row: Row) => GridRowAction<Row>[];
  canManage?: boolean;
  selectable?: boolean;
  onRowClick?: (row: Row) => void;
  emptyTitle?: string;
  emptyBody?: string;
  defaultDensity?: GridDensity;
  /** Change to re-fetch the current page (e.g. after a mutation succeeds). */
  reloadKey?: unknown;
  /** False for full-list endpoints without server query/pagination support. */
  queryControls?: boolean;
  /** A domain filter form replaces the raw filter chips, retaining the grid's URL and cursor handling. */
  renderFilters?: (filters: readonly GridFilter[], apply: (next: readonly GridFilter[]) => void) => ReactNode;
  formatUpdated?: (asOf: string) => string;
  /** Do not present a previous query's rows, totals, or cursors as current. */
  hidePreviousPage?: boolean;
  /**
   * Provenance label of the read behind this list (SOURCE_IDS). A StatStrip
   * with the same id shows Unavailable when this list fails; omit for
   * page-level behaviour.
   */
  sourceId?: string;
}) {
  const v2 = useControlPlane();
  const [hidden, setHidden] = useState<readonly string[]>([]);
  // Choose only among columns the server supplied. The row activation target
  // and card title must remain visible if a view changes.
  const optional = suppliedColumns.filter((c, index) => index > 0 && c.cardRole !== "title");
  const columns = v2
    ? suppliedColumns.filter((c) => !optional.includes(c) || !hidden.includes(c.key))
    : suppliedColumns;
  const t = useTranslations("adminDataGrid");
  const common = useTranslations("platformB.common");
  const locale = useLocale();
  const numberFormat = new Intl.NumberFormat(locale);
  // ── query state ⇄ URL ──────────────────────────────────────────────────────
  // Client-side navigation renders the new page before window.location
  // updates, so the router's search params are the source of truth.
  const urlSearch = useSearchParams()?.toString() ?? "";
  const [query, setQueryRaw] = useState<GridQueryState>(() =>
    parseQuery(new URLSearchParams(urlSearch)),
  );
  useEffect(() => {
    const fromUrl = parseQuery(new URLSearchParams(urlSearch));
    setQueryRaw((cur) =>
      serializeQuery(cur).toString() === serializeQuery(fromUrl).toString() ? cur : fromUrl,
    );
  }, [urlSearch]);
  const setQuery = useCallback((next: GridQueryState) => {
    setQueryRaw(next);
    if (typeof window !== "undefined") {
      // Keep the navigation context (?from=) a dashboard deep link brought
      // in — rewriting the grid query must not strand the operator without
      // their way back (UX pack A-1).
      const params = preserveNavParams(serializeQuery(next), window.location.search);
      const search = params.toString();
      const url = `${window.location.pathname}${search ? `?${search}` : ""}`;
      // null state: Next syncs useSearchParams (breadcrumb URL) only for
      // replaceState calls that don't carry its own router state.
      window.history.replaceState(null, "", url);
    }
  }, []);

  // ── data ───────────────────────────────────────────────────────────────────
  const [lastPage, setPage] = useState<GridPage<Row> | null>(null);
  const [status, setStatus] = useState<GridStatus>("loading");
  const page = hidePreviousPage && status !== "ready" ? null : lastPage;
  const [, startTransition] = useTransition();
  const requestSeq = useRef(0);

  const load = useCallback(
    (q: GridQueryState) => {
      const seq = ++requestSeq.current;
      setStatus("loading");
      fetcher(q).then(
        (result) => {
          if (seq !== requestSeq.current) return; // a newer query superseded this one
          startTransition(() => {
            setPage(result);
            setStatus("ready");
          });
        },
        () => {
          if (seq !== requestSeq.current) return;
          setStatus("error");
        },
      );
    },
    [fetcher],
  );
  // F12: the list reports into the page's section state, so KPIs read from
  // the same source never render while this list failed to load.
  const sectionRetry = useCallback(() => load(query), [load, query]);
  useSectionSource(
    sourceId,
    {
      kind: "list",
      status: status === "error" ? "failed" : status === "ready" ? "ready" : "loading",
      freshness: page?.missingSources?.length ? "partial" : "live",
    },
    sectionRetry,
  );
  useEffect(() => {
    load(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load re-runs on query identity or an external reload signal
  }, [query, load, reloadKey]);

  // ── selection / menus / density ────────────────────────────────────────────
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const menuAnchor = useRef<HTMLButtonElement | null>(null);
  const [density, setDensity] = useState<GridDensity>(defaultDensity);
  const selIds = useMemo(() => Object.keys(sel), [sel]);
  const liveRef = useRef<HTMLDivElement>(null);

  const change = (patch: Partial<Omit<GridQueryState, "cursor">>) => {
    setSel({});
    setQuery(withQueryChange(query, patch));
  };

  function toggleSort(key: string) {
    const dir = query.sort?.columnKey === key && query.sort.dir === "asc" ? "desc" : "asc";
    change({ sort: { columnKey: key, dir } });
  }

  const rows = page?.rows ?? [];
  const rowPad = density === "dense" ? "h-9 py-1.5" : "h-11 py-2.5";
  const announce = (text: string) => {
    if (liveRef.current) liveRef.current.textContent = text;
  };

  return (
    <div data-cp-grid={v2 ? "inherit" : undefined} className="overflow-hidden rounded-xl border border-plane-200 bg-white">
      {/* Live region: selection + lifecycle announcements for screen readers. */}
      <div ref={liveRef} aria-live="polite" className="sr-only" />

      {/* ── header row ── */}
      <div className="flex flex-wrap items-center gap-2.5 px-5 pb-3 pt-[15px]">
        <h2 className="font-heading text-base font-semibold text-ink">{heading}</h2>
        <span className="rounded-md border border-plane-200 bg-plane-100 px-2 py-0.5 text-xs font-bold text-slate-600">
          {page?.total === null || page === null ? "…" : numberFormat.format(page.total)}
        </span>
        {page?.asOf ? (
          <span className="text-xs font-semibold text-slate-500">
            {t("updated", { date: formatUpdated ? formatUpdated(page.asOf) : new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(page.asOf)) })}
          </span>
        ) : null}

        <div className={cn("ms-auto flex items-center gap-1.5", v2 && "w-full flex-wrap sm:w-auto")}>
          {queryControls && <><label className="sr-only" htmlFor={`grid-search-${heading}`}>{t("searchLabel", { heading })}</label>
          <input
            id={`grid-search-${heading}`}
            value={query.search}
            onChange={(e) => change({ search: e.target.value })}
            placeholder={t("searchPlaceholder", { heading: heading.toLowerCase() })}
            className="h-8 w-[190px] rounded-lg border border-plane-200 px-2.5 text-xs text-ink outline-none placeholder:text-slate-500 focus:border-aivo-primary-light"
          /></>}
          {queryControls && savedViews?.length ? (
            <select
              aria-label={t("savedView")}
              className="h-8 rounded-lg border border-plane-200 bg-white px-2 text-xs font-bold text-slate-600"
              value=""
              onChange={(e) => {
                const view = savedViews.find((v) => v.id === e.target.value);
                if (view) change(view.query);
              }}
            >
              <option value="">{t("savedView")}</option>
              {savedViews.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select>
          ) : null}
          {v2 && optional.length > 0 ? (
            <details className="basis-full sm:basis-auto">
              <summary className="flex min-h-11 cursor-pointer items-center rounded-md border border-plane-200 px-3 text-xs font-bold">
                {t("columnsLabel")} <ChevronDown className="ms-2 h-4 w-4" aria-hidden />
              </summary>
              <fieldset className="max-w-xs py-2">
                <legend className="text-xs text-slate-600">{t("chooseColumns")}</legend>
                {optional.map((column) => (
                  <label key={column.key} className="flex min-h-11 items-center gap-2 text-sm">
                    <input type="checkbox" checked={!hidden.includes(column.key)}
                      onChange={(event) => {
                        const show = event.currentTarget.checked;
                        setHidden((keys) => show ? keys.filter((key) => key !== column.key) : [...keys, column.key]);
                      }} />
                    {column.label}
                  </label>
                ))}
              </fieldset>
            </details>
          ) : null}
          {!v2 ? (
            <button
              type="button"
              onClick={() => setDensity((d) => (d === "dense" ? "comfortable" : "dense"))}
              className="h-8 rounded-lg border border-plane-200 bg-white px-2.5 text-xs font-bold text-slate-600 hover:bg-plane-50"
            >
              {density === "dense" ? t("comfortable") : t("dense")}
            </button>
          ) : null}
        </div>
      </div>

      {/* ── active filter chips ── */}
      {queryControls && renderFilters
        ? renderFilters(query.filters, (filters) => change({ filters }))
        : queryControls && query.filters.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 px-5 pb-2.5">
          {query.filters.map((filter, i) => (
            <button
              key={`${filter.field}-${i}`}
              type="button"
              onClick={() => change({ filters: query.filters.filter((_, j) => j !== i) })}
              className="inline-flex items-center gap-1 rounded-md border border-perm-narrowed-fg/20 bg-perm-narrowed-bg px-2.5 py-[3px] text-xs font-extrabold text-perm-narrowed-fg"
            >
              {filterLabel(filter)}
              <X className="h-3 w-3" aria-hidden />
              <span className="sr-only">{t("removeFilter", { filter: filterLabel(filter) })}</span>
            </button>
          ))}
          <button
            type="button"
            onClick={() => change({ filters: [] })}
            className="text-xs font-bold text-slate-500 underline-offset-2 hover:underline"
          >
            {t("clearFilters")}
          </button>
        </div>
      ) : null}

      {/* ── bulk bar: every action defined + confirmed, export → wizard ── */}
      {selIds.length > 0 && bulkActions?.length ? (
        <div className="flex items-center gap-2 border-y border-perm-narrowed-fg/15 bg-perm-narrowed-bg px-5 py-2">
          <span className="text-xs font-extrabold text-perm-narrowed-fg">{t("selected", { count: selIds.length })}</span>
          {bulkActions.map((action) => (
            <button
              key={action.key}
              type="button"
              onClick={() => onBulkAction?.(action, selIds)}
              className={cn(
                "rounded-md border bg-white px-2.5 py-[3px] text-xs font-extrabold",
                action.kind === "destructive"
                  ? "border-danger-border text-danger-confirm hover:bg-danger-wash"
                  : "border-perm-narrowed-fg/20 text-perm-narrowed-fg hover:bg-white/60",
              )}
            >
              {action.kind === "export" ? t("exportToWizard") : action.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => { setSel({}); announce(t("selectionCleared")); }}
            className="ms-auto text-xs font-bold text-slate-500 underline-offset-2 hover:underline"
          >
            {t("clearSelection")}
          </button>
        </div>
      ) : null}

      {/* ── tabs = named server filters ── */}
      {queryControls && tabs?.length ? (
        <div className="flex items-center gap-1 border-b border-plane-100 px-5" role="tablist">
          {[{ key: "", label: t("all") }, ...tabs].map((tab) => {
            const on = tab.key === query.tab;
            return (
              <button
                key={tab.key || "all"}
                role="tab"
                aria-selected={on}
                onClick={() => change({ tab: tab.key })}
                className={cn(
                  "-mb-px border-b-2 px-1 py-2.5 text-xs font-bold",
                  on ? "border-action text-ink" : "border-transparent text-slate-600",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      ) : null}

      {/* ── partial-data banner: sources that failed are named, not zeroed ── */}
      {page && page.missingSources.length > 0 ? (
        <div className="flex items-center gap-2 border-b border-plane-100 bg-freshness-partial/10 px-5 py-2 text-xs font-bold text-freshness-stale">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {t("partial", { sources: page.missingSources.join(", ") })}
          <button type="button" onClick={() => load(query)} className="ms-auto inline-flex items-center gap-1 underline-offset-2 hover:underline">
            <RotateCw className="h-3 w-3" aria-hidden /> {t("retry")}
          </button>
        </div>
      ) : null}

      {/* ── table (≥834) / cards (<834). Same DOM order, same labels. ── */}
      {status === "error" ? (
        <div className="flex flex-col items-center gap-3 p-10 text-center">
          <AlertTriangle className="h-6 w-6 text-freshness-stale" aria-hidden />
          <p className="text-sm font-bold text-slate-600">{t("errorTitle")}</p>
          <button
            type="button"
            onClick={() => load(query)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-plane-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-plane-50"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden /> {t("retry")}
          </button>
        </div>
      ) : status === "loading" && !page ? (
        <div role="status" aria-label={t("loading")} className="space-y-2 p-5">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-9 animate-pulse rounded-md bg-plane-100" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="p-9 text-center">
          <p className="text-sm font-bold text-slate-600">
            {query.search || query.filters.length ? t("emptyFiltered") : emptyTitle ?? t("emptyTitle")}
          </p>
          {emptyBody && !query.search && !query.filters.length ? (
            <p className="mt-1 text-xs text-slate-500">{emptyBody}</p>
          ) : null}
          {query.search || query.filters.length ? (
            <button
              type="button"
              onClick={() => change({ search: "", filters: [], tab: "" })}
              className="mt-2 text-xs font-bold text-aivo-primary underline-offset-2 hover:underline"
            >
              {t("clearFilters")}
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* desktop table */}
          <div
            tabIndex={0}
            role="region"
            aria-label={common("tableRegion")}
            className={cn("relative hidden overflow-x-auto rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action plane-compact:block", status === "loading" && "opacity-60")}
          >
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-plane-100 bg-plane-50">
                  {selectable ? <th scope="col" className="w-10 py-[11px] ps-5"><span className="sr-only">{t("select")}</span></th> : null}
                  {columns.map((c) => {
                    const sorted = queryControls && query.sort?.columnKey === c.key ? query.sort.dir : null;
                    return (
                      <th
                        key={c.key}
                        scope="col"
                        aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : queryControls && c.sortable ? "none" : undefined}
                        className={cn(
                          "px-4 py-[11px] text-xs font-extrabold text-slate-500",
                          c.align === "right" ? "text-end" : "text-start",
                        )}
                      >
                        {queryControls && c.sortable ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(c.key)}
                            aria-label={t("sortBy", { column: c.label })}
                            className="inline-flex items-center gap-1.5 outline-offset-2"
                          >
                            {c.label}
                            {sorted === "asc" ? <ChevronUp className="h-3 w-3 text-aivo-primary" aria-hidden />
                              : sorted === "desc" ? <ChevronDown className="h-3 w-3 text-aivo-primary" aria-hidden />
                              : <ChevronsUpDown className="h-3 w-3 text-plane-300" aria-hidden />}
                          </button>
                        ) : (
                          c.label
                        )}
                      </th>
                    );
                  })}
                  {rowActions ? <th scope="col" className="w-11"><span className="sr-only">{t("rowActionsHeading")}</span></th> : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const actions = (rowActions?.(row) ?? []).filter((a) => !a.manage || canManage);
                  const name = rowName(row);
                  // Pointer activation lives on the <tr>; keyboard and
                  // screen-reader operators get a real "Open <row>" button
                  // overlaying the first cell (a role="button" row would nest
                  // the checkbox/menu controls — axe nested-interactive).
                  // Clicks originating in interactive children (checkbox,
                  // row-actions menu, links) never activate the row.
                  const fromInteractive = (target: EventTarget | null) =>
                    (target as HTMLElement | null)?.closest?.("button, a, input, select, [role='menu']") != null;
                  return (
                    <tr
                      key={row.id}
                      className={cn(
                        "border-t border-plane-100 transition hover:bg-aivo-primary/[0.03]",
                        onRowClick ? "cursor-pointer focus-within:bg-aivo-primary/[0.03]" : "",
                      )}
                      {...(onRowClick
                        ? {
                            onClick: (e: React.MouseEvent) => {
                              if (fromInteractive(e.target)) return;
                              onRowClick(row);
                            },
                          }
                        : {})}
                    >
                      {selectable ? (
                        <td className="ps-5">
                            <input
                              type="checkbox"
                              aria-label={t("selectRow", { name })}
                            checked={!!sel[row.id]}
                            onChange={() => {
                              setSel((s) => {
                                const n = { ...s };
                                if (n[row.id]) delete n[row.id]; else n[row.id] = true;
                                announce(t("selected", { count: Object.keys(n).length }));
                                return n;
                              });
                            }}
                            className="h-[17px] w-[17px] accent-aivo-primary"
                          />
                        </td>
                      ) : null}
                      {columns.map((c, ci) => (
                        <td
                          key={c.key}
                          className={cn(
                            "px-4 align-middle text-slate-700", rowPad,
                            c.align === "right" ? "text-end" : "text-start",
                            onRowClick && ci === 0 && "relative",
                          )}
                        >
                          {onRowClick && ci === 0 ? (
                            <button
                              type="button"
                              aria-label={t("openRow", { name })}
                              onClick={(e) => {
                                e.stopPropagation();
                                onRowClick(row);
                              }}
                              className="absolute inset-0 rounded-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action"
                            />
                          ) : null}
                          <div className={onRowClick && ci === 0 ? "relative" : undefined}>{c.cell(row)}</div>
                        </td>
                      ))}
                      {rowActions ? (
                        <td className="relative pe-3.5 text-end">
                          {actions.length ? (
                            <button
                              type="button"
                              aria-label={t("rowActions", { name })}
                              aria-haspopup="menu"
                              aria-expanded={menuFor === row.id}
                              onClick={(event) => {
                                menuAnchor.current = event.currentTarget;
                                setMenuFor((m) => (m === row.id ? null : row.id));
                              }}
                              className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-lg text-slate-500 hover:bg-plane-100 hover:text-slate-600"
                            >
                              <MoreVertical className="h-[17px] w-[17px]" aria-hidden />
                            </button>
                          ) : null}
                          {menuFor === row.id ? (
                            <GridActionMenu anchor={menuAnchor.current} label={t("rowActions", { name })} onClose={() => setMenuFor(null)}>
                                {actions.map((a) => (
                                  <button
                                    key={a.label}
                                    role="menuitem"
                                    onClick={() => { setMenuFor(null); a.onSelect(row); }}
                                    className={cn(
                                      "flex w-full rounded-lg px-2.5 py-2 text-sm font-semibold",
                                      a.danger ? "text-danger-confirm hover:bg-danger-wash" : "text-slate-700 hover:bg-aivo-primary/5",
                                    )}
                                  >
                                    {a.label}
                                  </button>
                                ))}
                            </GridActionMenu>
                          ) : null}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* card list <768 — same data contract, same query state */}
          <ul className={cn("space-y-2 p-4 plane-compact:hidden", status === "loading" && "opacity-60")}>
            {rows.map((row) => {
              const name = rowName(row);
              // Same authorized action set as the table's row menu (PD-01):
              // a compact layout never drops an operator's actions.
              const actions = (rowActions?.(row) ?? []).filter((a) => !a.manage || canManage);
              const title = columns.find((c) => c.cardRole === "title") ?? columns[0];
              const badges = columns.filter((c) => c.cardRole === "badge");
              const meta = columns.filter(
                (c) => c !== title && c.cardRole !== "badge" && c.cardRole !== "hidden",
              );
              return (
                <li key={row.id} className="rounded-md border border-plane-200 bg-white p-3">
                  <div className="flex items-center gap-2">
                    {selectable ? (
                        <input
                          type="checkbox"
                          aria-label={t("selectRow", { name })}
                        checked={!!sel[row.id]}
                        onChange={() => setSel((s) => {
                          const n = { ...s };
                          if (n[row.id]) delete n[row.id]; else n[row.id] = true;
                          return n;
                        })}
                        className="h-[17px] w-[17px] accent-aivo-primary"
                      />
                    ) : null}
                    <span className="text-sm font-extrabold text-ink">{title.cell(row)}</span>
                    <span className="ms-auto flex items-center gap-1.5">{badges.map((b) => <span key={b.key}>{b.cell(row)}</span>)}</span>
                  </div>
                  <dl className="mt-1.5 space-y-0.5">
                    {meta.map((c) => (
                      <div key={c.key} className="flex gap-1.5 text-xs text-slate-500">
                        <dt className="font-bold">{c.label}:</dt>
                        <dd>{c.cell(row)}</dd>
                      </div>
                    ))}
                  </dl>
                  {onRowClick || actions.length ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label={t("rowActions", { name })}>
                      {onRowClick ? (
                        <button
                          type="button"
                          onClick={() => onRowClick(row)}
                          className="text-xs font-extrabold text-aivo-primary underline-offset-2 hover:underline"
                        >
                          {t("openRow", { name })}
                        </button>
                      ) : null}
                      {actions.map((a) => (
                        <button
                          key={a.label}
                          type="button"
                          onClick={() => a.onSelect(row)}
                          className={cn(
                            "min-h-[32px] rounded-md border px-2.5 text-xs font-bold",
                            a.danger
                              ? "border-danger-confirm/40 text-danger-confirm hover:bg-danger-wash"
                              : "border-plane-200 text-slate-700 hover:bg-aivo-primary/5",
                          )}
                        >
                          {a.label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {/* ── permission-limited columns: absence explained, not mysterious ── */}
      {page && page.hiddenColumns.length > 0 ? (
        <div className="flex items-center gap-2 border-t border-plane-100 bg-perm-denied-bg px-5 py-2">
          <Lock className="h-3.5 w-3.5 shrink-0 text-perm-denied-fg" aria-hidden />
          <span className="text-xs font-bold text-perm-denied-fg">
            {t("hiddenColumns", { columns: page.hiddenColumns.map((c) => c.label).join(", ") })}{" "}
            {page.hiddenColumns[0]?.reason}
          </span>
        </div>
      ) : null}

      {/* ── footer: server-cursor pagination ── */}
      {queryControls && rows.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-plane-100 px-5 py-3">
          <span className="text-xs font-semibold text-slate-500">
            {page ? t("range", {
              start: numberFormat.format(page.offset),
              end: numberFormat.format(page.offset + rows.length - 1),
              total: page.total === null ? t("unknownTotal") : numberFormat.format(page.total),
            }) : ""}
            <span className="ms-2 hidden text-xs sm:inline">· {t("serverNote")}</span>
          </span>
          <div className="flex items-center gap-1.5">
            <select
              aria-label={t("rowsPerPage")}
              value={query.pageSize}
              onChange={(e) => change({ pageSize: Number(e.target.value) })}
              className="h-8 rounded-lg border border-plane-200 bg-white px-1.5 text-xs font-bold text-slate-600"
            >
              {PAGE_SIZES.map((n) => <option key={n} value={n}>{t("perPage", { count: n })}</option>)}
            </select>
            <button
              type="button"
              disabled={!page?.prevCursor && (page?.offset ?? 1) <= 1}
              onClick={() => setQuery({ ...query, cursor: page?.prevCursor ?? null })}
              aria-label={t("previous")}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-plane-200 bg-white text-slate-600 disabled:text-plane-300"
            >
              <ChevronLeft className="h-[15px] w-[15px]" aria-hidden />
            </button>
            <button
              type="button"
              disabled={!page?.nextCursor}
              onClick={() => setQuery({ ...query, cursor: page?.nextCursor ?? null })}
              aria-label={t("next")}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-plane-200 bg-white text-slate-600 disabled:text-plane-300"
            >
              <ChevronRight className="h-[15px] w-[15px]" aria-hidden />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function GridActionMenu({ anchor, label, onClose, children }: {
  anchor: HTMLButtonElement | null;
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const menu = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = menu.current;
    if (!node || !anchor) return;
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const width = node.offsetWidth;
      const height = node.offsetHeight;
      const below = rect.bottom + 4;
      node.style.left = `${Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))}px`;
      node.style.top = `${Math.max(8, below + height <= window.innerHeight - 8 ? below : rect.top - height - 4)}px`;
      node.style.maxHeight = `${window.innerHeight - 16}px`;
    };
    position();
    node.querySelector<HTMLButtonElement>("[role=menuitem]")?.focus();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [anchor]);
  const close = () => { onClose(); anchor?.focus(); };
  return createPortal(
    <>
      <div className="fixed inset-0 z-[110]" onClick={(event) => { event.stopPropagation(); close(); }} />
      <div
        ref={menu}
        role="menu"
        aria-label={label}
        onClick={(event) => event.stopPropagation()}
        className="fixed z-[111] min-w-[184px] overflow-y-auto rounded-xl border border-plane-200 bg-white p-1.5 text-start shadow-xl"
        onKeyDown={(event) => {
          if (event.key === "Escape") { event.preventDefault(); close(); return; }
          if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const items = Array.from(menu.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]") ?? []);
          const index = items.indexOf(document.activeElement as HTMLButtonElement);
          const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
          items[next]?.focus();
        }}
      >{children}</div>
    </>,
    document.body,
  );
}

function filterLabel(filter: GridFilter): string {
  const value = Array.isArray(filter.value) ? filter.value.join(", ") : String(filter.value);
  const op = filter.op === "eq" ? "" : ` ${filter.op}`;
  return `${filter.field}${op}: ${value}`;
}
