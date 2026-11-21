"use client";

import * as React from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, ChevronUp, ChevronsUpDown, Lock, RotateCw, TriangleAlert } from "lucide-react";
import { useAdminSectionSource } from "@/components/admin/ui/AdminSectionState";
import {
  AdminEmptyPanel,
  AdminNotConfiguredPanel,
  AdminUnavailablePanel,
} from "@/components/admin/ui/AdminStatePanels";
import { cn } from "@/lib/cn";

export interface AdminGridColumn<Row> {
  key: string;
  label: string;
  align?: "start" | "end";
  cell: (row: Row) => React.ReactNode;
  /** Marks the header as sortable; sorting itself is the caller's (server) job. */
  sortable?: boolean;
  /** Card mode (<834px): the first column (or `title`) is the card title. */
  cardRole?: "title" | "meta" | "badge" | "hidden";
}

export interface AdminGridSort {
  columnKey: string;
  dir: "asc" | "desc";
}

/**
 * What the read returned. The grid never guesses: a failed read is not an
 * empty one, and "not configured" is not "no records".
 */
export type AdminGridState<Row> =
  | { status: "loading" }
  | { status: "error"; reason?: string; reference?: string }
  | { status: "notConfigured"; title?: string; body?: string; action?: { label: string; href: string } }
  | {
      status: "ready";
      rows: readonly Row[];
      /** Server total, when the endpoint returns one. Absent/null = not shown. */
      total?: number | null;
      /** Server as-of time (ISO) for the page of rows, when returned. */
      asOf?: string;
      /** Localized names of sources that failed inside a partial response. */
      missingSources?: readonly string[];
      /** Columns removed by the caller's access level, with the reason. */
      hiddenColumns?: readonly { label: string; reason: string }[];
    };

/**
 * AdminDataGrid — the customer-admin table (R4; the R5 control-plane grid's
 * twin in the warm system). Controlled: the page owns the read (existing
 * district/school clients return arrays, not cursor pages) and passes its
 * result as `state`.
 *
 *  · ≥834px: dense table — 36px rows, 14px text, sticky header semantics,
 *    sortable headers are real buttons with aria-sort.
 *  · <834px: card list with the same data and labels.
 *  · States: skeleton, Unavailable + Retry, not configured, confirmed empty
 *    (only on status "ready" with zero rows), partial (missing sources named),
 *    permission-limited columns (absence explained).
 *  · Reports into the page state under `sourceId`, so a StatStrip with the
 *    same id never shows figures while this list failed.
 */
export function AdminDataGrid<Row extends { id: string }>({
  heading,
  columns,
  state,
  rowName,
  onRetry,
  sourceId,
  emptyTitle,
  emptyBody,
  emptyAction,
  toolbar,
  footer,
  sort,
  onSortChange,
  rowHref,
  rowActions,
  className,
}: {
  heading: string;
  columns: readonly AdminGridColumn<Row>[];
  state: AdminGridState<Row>;
  /** Accessible name for a row ("Open {name}"). */
  rowName: (row: Row) => string;
  /** Re-runs the read. Required for a Retry to render. */
  onRetry?: () => void;
  /** Section-state key shared with a StatStrip over the same read. */
  sourceId?: string;
  /** Confirmed-empty copy (the server said there are no records). */
  emptyTitle: string;
  emptyBody?: string;
  emptyAction?: { label: string; href: string };
  /** Search / filter controls rendered in the header row. */
  toolbar?: React.ReactNode;
  /** Pagination or notes under the rows (e.g. DistrictPager). */
  footer?: React.ReactNode;
  sort?: AdminGridSort | null;
  onSortChange?: (sort: AdminGridSort) => void;
  /** Real destination for a row; renders the first cell as a link. */
  rowHref?: (row: Row) => string | null;
  /** Per-row action slot (real buttons/links only). */
  rowActions?: (row: Row) => React.ReactNode;
  className?: string;
}) {
  const t = useTranslations("admin.dataGrid");
  const locale = useLocale();
  const numberFormat = React.useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const headingId = React.useId();

  useAdminSectionSource(
    sourceId,
    {
      kind: "list",
      status: state.status === "error" ? "failed" : state.status === "loading" ? "loading" : "ready",
      freshness: state.status === "ready" && state.missingSources?.length ? "partial" : "live",
    },
    onRetry,
  );

  const ready = state.status === "ready" ? state : null;
  const rows = ready?.rows ?? [];
  const total = ready?.total;

  const toggleSort = (key: string) => {
    if (!onSortChange) return;
    const dir = sort?.columnKey === key && sort.dir === "asc" ? "desc" : "asc";
    onSortChange({ columnKey: key, dir });
  };

  const title = columns.find((c) => c.cardRole === "title") ?? columns[0];
  const badges = columns.filter((c) => c.cardRole === "badge");
  const meta = columns.filter((c) => c !== title && c.cardRole !== "badge" && c.cardRole !== "hidden");

  return (
    <section
      aria-labelledby={headingId}
      data-e2e="admin-data-grid"
      className={cn("overflow-hidden rounded-md border border-default bg-card", className)}
    >
      <div className="flex flex-wrap items-center gap-2.5 border-b border-default px-3.5 py-2.5">
        <h2 id={headingId} className="font-heading text-base font-bold text-ink">
          {heading}
        </h2>
        {typeof total === "number" ? (
          <span className="rounded-sm bg-ws-panel px-2 py-0.5 text-xs font-bold text-ink">
            {t("total", { count: numberFormat.format(total) })}
          </span>
        ) : null}
        {ready?.asOf ? (
          <span className="text-xs text-muted">
            {t("updated", {
              date: new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ready.asOf)),
            })}
          </span>
        ) : null}
        {toolbar ? <div className="ms-auto flex flex-wrap items-end gap-2">{toolbar}</div> : null}
      </div>

      {ready?.missingSources?.length ? (
        <div className="flex items-center gap-1.5 border-b border-default bg-amber-50 px-3.5 py-1.5 text-xs font-bold text-amber-900">
          <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
          {t("partial", { sources: ready.missingSources.join(", ") })}
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              className="admin-grid-control ms-auto inline-flex items-center gap-1 underline underline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <RotateCw className="size-3" aria-hidden />
              {t("retry")}
            </button>
          ) : null}
        </div>
      ) : null}

      {state.status === "loading" ? (
        <div role="status" aria-label={t("loading")} className="flex flex-col gap-2 p-3.5">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-9 animate-pulse rounded-sm bg-ws-panel" />
          ))}
        </div>
      ) : state.status === "error" ? (
        <AdminUnavailablePanel
          reason={state.reason}
          reference={state.reference}
          onRetry={onRetry}
          className="rounded-none border-0"
        />
      ) : state.status === "notConfigured" ? (
        <AdminNotConfiguredPanel
          title={state.title}
          body={state.body}
          action={state.action}
          className="rounded-none border-0"
        />
      ) : rows.length === 0 ? (
        <AdminEmptyPanel title={emptyTitle} body={emptyBody} action={emptyAction} className="rounded-none border-0" />
      ) : (
        <>
          {/* ≥834: dense table */}
          <div
            className="hidden overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary min-[834px]:block"
            tabIndex={0}
            role="region"
            aria-label={t("scrollRegion", { heading })}
          >
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  {columns.map((c) => {
                    const sorted = sort?.columnKey === c.key ? sort.dir : null;
                    return (
                      <th
                        key={c.key}
                        scope="col"
                        aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : c.sortable && onSortChange ? "none" : undefined}
                        className={cn(
                          "h-9 whitespace-nowrap border-b border-default bg-ws-panel px-3 text-xs font-bold uppercase tracking-wide text-ink-2",
                          c.align === "end" ? "text-end" : "text-start",
                        )}
                      >
                        {c.sortable && onSortChange ? (
                          <button
                            type="button"
                            onClick={() => toggleSort(c.key)}
                            aria-label={t("sortBy", { column: c.label })}
                            className="admin-grid-control inline-flex items-center gap-1 uppercase focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            {c.label}
                            {sorted === "asc" ? (
                              <ChevronUp className="size-3" aria-hidden />
                            ) : sorted === "desc" ? (
                              <ChevronDown className="size-3" aria-hidden />
                            ) : (
                              <ChevronsUpDown className="size-3" aria-hidden />
                            )}
                          </button>
                        ) : (
                          c.label
                        )}
                      </th>
                    );
                  })}
                  {rowActions ? (
                    <th scope="col" className="h-9 w-11 border-b border-default bg-ws-panel px-3">
                      <span className="sr-only">{t("actionsHeading")}</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const href = rowHref?.(row) ?? null;
                  return (
                    <tr key={row.id} data-e2e="admin-grid-row" className="hover:bg-ws-canvas">
                      {columns.map((c, ci) => (
                        <td
                          key={c.key}
                          className={cn(
                            "h-9 border-b border-subtle px-3 py-1 align-middle text-ink",
                            c.align === "end" ? "text-end tabular-nums" : "text-start",
                          )}
                        >
                          {ci === 0 && href ? (
                            <Link
                              href={href}
                              aria-label={t("openRow", { name: rowName(row) })}
                              className="admin-grid-control font-semibold text-ink underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                            >
                              {c.cell(row)}
                            </Link>
                          ) : (
                            c.cell(row)
                          )}
                        </td>
                      ))}
                      {rowActions ? (
                        <td className="h-9 border-b border-subtle px-3 py-1 text-end">{rowActions(row)}</td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* <834: card list, same data and labels */}
          <ul className="flex flex-col gap-2 p-3 min-[834px]:hidden" aria-label={heading}>
            {rows.map((row) => {
              const href = rowHref?.(row) ?? null;
              return (
                <li key={row.id} data-e2e="admin-grid-card" className="rounded-md border border-default bg-card p-3">
                  <div className="flex items-start gap-2">
                    <span className="min-w-0 text-sm font-bold text-ink">
                      {href ? (
                        <Link
                          href={href}
                          aria-label={t("openRow", { name: rowName(row) })}
                          className="admin-grid-control underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          {title.cell(row)}
                        </Link>
                      ) : (
                        title.cell(row)
                      )}
                    </span>
                    {badges.length ? (
                      <span className="ms-auto flex flex-wrap items-center gap-1.5">
                        {badges.map((b) => (
                          <span key={b.key}>{b.cell(row)}</span>
                        ))}
                      </span>
                    ) : null}
                  </div>
                  {meta.length ? (
                    <dl className="mt-1.5 flex flex-col gap-0.5">
                      {meta.map((c) => (
                        <div key={c.key} className="flex flex-wrap gap-1.5 text-sm text-ink-2">
                          <dt className="text-xs font-bold text-muted">{c.label}</dt>
                          <dd className="min-w-0">{c.cell(row)}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : null}
                  {rowActions ? <div className="mt-2 flex flex-wrap gap-2">{rowActions(row)}</div> : null}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {ready?.hiddenColumns?.length ? (
        <p className="flex items-center gap-1.5 border-t border-default bg-ws-panel px-3.5 py-2 text-xs text-ink-2">
          <Lock className="size-3.5 shrink-0" aria-hidden />
          {t("hiddenColumns", {
            columns: ready.hiddenColumns.map((c) => c.label).join(", "),
            reason: ready.hiddenColumns[0]?.reason ?? "",
          })}
        </p>
      ) : null}

      {footer && ready && rows.length > 0 ? <div className="border-t border-default px-3.5 py-2">{footer}</div> : null}
    </section>
  );
}
