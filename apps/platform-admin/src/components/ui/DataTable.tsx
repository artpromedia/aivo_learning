"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronUp, ChevronDown, ChevronsUpDown, MoreVertical, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export interface Column<Row> {
  key: string;
  label: string;
  align?: "left" | "right";
  /** Render the cell. */
  cell: (row: Row) => ReactNode;
  /** Value used for sorting (string|number). Omit to disable sort on this column. */
  sortValue?: (row: Row) => string | number;
}

export interface RowAction<Row> {
  label: string;
  onSelect: (row: Row) => void;
  danger?: boolean;
  /** Only show when the operator can manage this console. */
  manage?: boolean;
}

/**
 * @deprecated Migrate to `AdminDataGrid` (contract: @aivo/admin-contracts/grid).
 *
 * This table runs filter/sort/paginate over a FULL client-side array — fine for
 * an ops list of forty rows, wrong for anything district-scale (defects D1/D20:
 * the browser receives the entire dataset to render six rows). AdminDataGrid
 * holds one page and a server cursor. Consoles migrate one at a time (packet
 * A3); learners is done — this file is deleted when the last consumer moves.
 *
 * Two defects were fixed IN PLACE for the consoles still here:
 *   D2 — the bulk bar's Export button was inert; it now requires an
 *        `onBulkExport` handler and is absent otherwise (no inert controls).
 *   D7 — sortable headers were clickable `<th>`s with no `aria-sort` and no
 *        keyboard path; they are now real buttons with the sort state exposed.
 */
export function DataTable<Row extends { id: string }>({
  heading,
  rows,
  columns,
  filter = "",
  tabs,
  rowActions,
  canManage = false,
  selectable = false,
  onRowClick,
  onBulkExport,
  pageSize = 6,
}: {
  heading: string;
  rows: Row[];
  columns: Column<Row>[];
  filter?: string;
  tabs?: { label: string; predicate: (row: Row) => boolean }[];
  rowActions?: (row: Row) => RowAction<Row>[];
  canManage?: boolean;
  selectable?: boolean;
  onRowClick?: (row: Row) => void;
  /** Bulk Export handler. Without one the button does not render (D2 — a
   *  control is a real operation or it is absent, never inert). */
  onBulkExport?: (selectedIds: string[]) => void;
  pageSize?: number;
}) {
  const [tab, setTab] = useState("All");
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [page, setPage] = useState(1);
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const [menuFor, setMenuFor] = useState<string | null>(null);

  // Honor a `?tab=<label>` deep-link ONCE on mount (case-insensitive), so KPI
  // cards and command-palette links can land the operator on a pre-filtered
  // view (e.g. /platform/emails?tab=Failed). Applied via effect (not initial
  // state) to stay hydration-safe; the ref guard lets the operator freely
  // switch tabs afterward.
  const urlTabApplied = useRef(false);
  useEffect(() => {
    if (urlTabApplied.current || !tabs || typeof window === "undefined") return;
    urlTabApplied.current = true;
    const want = new URLSearchParams(window.location.search).get("tab");
    if (!want) return;
    const match = ["All", ...tabs.map((t) => t.label)].find(
      (l) => l.toLowerCase() === want.trim().toLowerCase(),
    );
    if (match) {
      setTab(match);
      setPage(1);
    }
  }, [tabs]);

  const filtered = useMemo(() => {
    let r = rows;
    if (tabs && tab !== "All") r = r.filter(tabs.find((t) => t.label === tab)!.predicate);
    const q = filter.trim().toLowerCase();
    if (q) r = r.filter((row) => columns.some((c) => String(c.sortValue?.(row) ?? "").toLowerCase().includes(q) || JSON.stringify(row).toLowerCase().includes(q)));
    if (sortKey) {
      const col = columns.find((c) => c.key === sortKey);
      if (col?.sortValue) r = [...r].sort((a, b) => {
        const x = col.sortValue!(a), y = col.sortValue!(b);
        return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sortDir;
      });
    }
    return r;
  }, [rows, tabs, tab, filter, sortKey, sortDir, columns]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pg = Math.min(page, pages);
  const view = filtered.slice((pg - 1) * pageSize, pg * pageSize);
  const selCount = Object.keys(sel).length;

  function toggleSort(key: string) {
    if (sortKey === key) setSortDir((d) => (d === 1 ? -1 : 1));
    else { setSortKey(key); setSortDir(1); }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-plane-200 bg-white shadow-sm">
      <div className="flex items-center gap-2.5 px-5 pb-3 pt-[15px]">
        <h2 className="font-heading text-[15.5px] font-semibold text-ink">{heading}</h2>
        <span className="rounded-full border border-plane-200 bg-plane-100 px-2 py-0.5 text-[11.5px] font-bold text-slate-600">
          {filtered.length}
        </span>
        {selCount > 0 ? (
          <div className="ml-1.5 flex items-center gap-2 rounded-full border border-aivo-primary/30 bg-aivo-primary/5 py-[3px] pl-3 pr-1">
            <span className="text-xs font-bold text-aivo-primary-dark">{selCount} selected</span>
            {onBulkExport ? (
              <button
                onClick={() => onBulkExport(Object.keys(sel))}
                className="h-6 rounded-full border border-aivo-primary/30 bg-white px-2.5 text-[11.5px] font-bold text-aivo-primary-dark"
              >
                Export…
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {tabs ? (
        <div className="flex items-center gap-1 border-b border-plane-100 px-5">
          {["All", ...tabs.map((t) => t.label)].map((label) => {
            const on = label === tab;
            const count = label === "All" ? rows.length : rows.filter(tabs.find((t) => t.label === label)!.predicate).length;
            return (
              <button
                key={label}
                onClick={() => { setTab(label); setPage(1); }}
                className={cn(
                  "-mb-px flex items-center gap-1.5 border-b-2 px-1 py-2.5 text-[12.5px] font-bold",
                  on ? "border-aivo-primary text-aivo-primary" : "border-transparent text-slate-400",
                )}
              >
                {label}
                <span className={cn("rounded-full px-1.5 text-[10px] font-extrabold", on ? "bg-aivo-primary/5 text-aivo-primary-dark" : "bg-plane-100 text-slate-400")}>{count}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead>
            <tr className="border-b border-plane-100 bg-plane-50">
              {selectable ? <th className="w-10 py-[11px] pl-5" /> : null}
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={
                    c.sortValue
                      ? sortKey === c.key
                        ? sortDir === 1 ? "ascending" : "descending"
                        : "none"
                      : undefined
                  }
                  className={cn(
                    "px-4 py-[11px] text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-slate-400",
                    c.align === "right" ? "text-right" : "text-left",
                  )}
                >
                  {c.sortValue ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(c.key)}
                      className="inline-flex items-center gap-1.5 uppercase tracking-[0.07em] outline-offset-2"
                    >
                      {c.label}
                      {sortKey === c.key ? (
                        sortDir === 1 ? <ChevronUp className="h-3 w-3 text-aivo-primary" aria-hidden /> : <ChevronDown className="h-3 w-3 text-aivo-primary" aria-hidden />
                      ) : <ChevronsUpDown className="h-3 w-3 text-plane-300" aria-hidden />}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5">{c.label}</span>
                  )}
                </th>
              ))}
              <th className="w-11" />
            </tr>
          </thead>
          <tbody>
            {view.map((row) => {
              const actions = (rowActions?.(row) ?? []).filter((a) => !a.manage || canManage);
              return (
                <tr key={row.id} className="border-t border-plane-100 transition hover:bg-aivo-primary/[0.03]">
                  {selectable ? (
                    <td className="pl-5">
                      <input
                        type="checkbox"
                        checked={!!sel[row.id]}
                        onChange={() => setSel((s) => { const n = { ...s }; if (n[row.id]) delete n[row.id]; else n[row.id] = true; return n; })}
                        className="h-[17px] w-[17px] accent-aivo-primary"
                      />
                    </td>
                  ) : null}
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      onClick={() => onRowClick?.(row)}
                      className={cn("px-4 py-[13px] align-middle text-slate-700", c.align === "right" ? "text-right" : "text-left", onRowClick ? "cursor-pointer" : "")}
                    >
                      {c.cell(row)}
                    </td>
                  ))}
                  <td className="relative pr-3.5 text-right">
                    {actions.length ? (
                      <button onClick={() => setMenuFor((m) => (m === row.id ? null : row.id))} className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-lg text-slate-400 hover:bg-plane-100 hover:text-slate-600">
                        <MoreVertical className="h-[17px] w-[17px]" />
                      </button>
                    ) : null}
                    {menuFor === row.id ? (
                      <>
                        <div className="fixed inset-0 z-[110]" onClick={() => setMenuFor(null)} />
                        <div className="absolute right-3 z-[111] mt-1 min-w-[184px] rounded-2xl border border-plane-200 bg-white p-1.5 text-left shadow-xl">
                          {actions.map((a) => (
                            <button
                              key={a.label}
                              onClick={() => { setMenuFor(null); a.onSelect(row); }}
                              className={cn("flex w-full rounded-lg px-2.5 py-2 text-[13px] font-semibold", a.danger ? "text-red-700 hover:bg-red-50" : "text-slate-700 hover:bg-aivo-primary/5")}
                            >
                              {a.label}
                            </button>
                          ))}
                        </div>
                      </>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 ? (
        <div className="p-9 text-center text-[13px] text-slate-400">No records match your filters.</div>
      ) : (
        <div className="flex items-center justify-between border-t border-plane-100 px-5 py-3">
          <span className="text-[12.5px] font-semibold text-slate-400">
            {(pg - 1) * pageSize + 1}–{Math.min(pg * pageSize, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button disabled={pg <= 1} onClick={() => setPage((p) => p - 1)} className="flex h-[30px] w-[30px] items-center justify-center rounded-lg border border-plane-200 bg-white text-slate-600 disabled:text-plane-300" aria-label="Previous"><ChevronLeft className="h-[15px] w-[15px]" /></button>
            <span className="px-1 text-[12.5px] font-bold text-slate-600">{pg} / {pages}</span>
            <button disabled={pg >= pages} onClick={() => setPage((p) => p + 1)} className="flex h-[30px] w-[30px] items-center justify-center rounded-lg border border-plane-200 bg-white text-slate-600 disabled:text-plane-300" aria-label="Next"><ChevronRight className="h-[15px] w-[15px]" /></button>
          </div>
        </div>
      )}
    </div>
  );
}
