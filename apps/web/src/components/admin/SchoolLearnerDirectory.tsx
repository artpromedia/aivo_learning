"use client";

/**
 * SchoolLearnerDirectory — the client island for /admin/school/learners.
 *
 * Three renderings of one data contract, chosen by CSS breakpoint so there is
 * no layout shift and no JS width probe:
 *   ≥1280 (xl)      data grid, 6 columns, sortable headers
 *   768–1279 (md)   compact list, two lines per learner
 *   <768            record cards, 44px targets
 *
 * Query state (search, view, sort, page) lives in the URL, so a filtered view
 * is a shareable link and a saved view is a named query rather than a
 * screenshot. Every state the read can be in is rendered explicitly: loading,
 * empty, no-results, dependency-unavailable and client-narrowed.
 *
 * There is deliberately no bulk-action bar. No school-scoped bulk learner
 * mutation exists server-side, and a bulk bar whose actions cannot be
 * performed is the dead-button pattern this redesign is removing.
 */
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronUp, ChevronDown, ChevronsUpDown, ChevronRight, RotateCw, TriangleAlert } from "lucide-react";
import type { AdminStateId, StateId } from "@aivo/state-contract";
import {
  EMPTY_LEARNER_QUERY,
  listSchoolLearners,
  type SchoolLearnerListRow,
  type SchoolLearnerPage,
  type SchoolLearnerQuery,
  type SchoolLearnerView,
} from "@/lib/api/school-learners";
import { SavedViewsMenu } from "@/components/admin/SavedViewsMenu";
import { cn } from "@/lib/cn";

const VIEWS: readonly SchoolLearnerView[] = ["all", "needsBaseline", "services"];
const SORTABLE: readonly SchoolLearnerQuery["sort"]["key"][] = ["name", "gradeLevel"];

function queryFromParams(params: URLSearchParams): SchoolLearnerQuery {
  const view = params.get("view");
  const sortKey = params.get("sort");
  return {
    search: params.get("q") ?? "",
    view: (VIEWS as string[]).includes(view ?? "") ? (view as SchoolLearnerView) : "all",
    sort: {
      key: (SORTABLE as string[]).includes(sortKey ?? "") ? (sortKey as "name" | "gradeLevel") : "name",
      dir: params.get("dir") === "desc" ? "desc" : "asc",
    },
    page: Math.max(1, Number(params.get("page") ?? 1) || 1),
    pageSize: EMPTY_LEARNER_QUERY.pageSize,
  };
}

function paramsFromQuery(query: SchoolLearnerQuery, school: string | null): string {
  const params = new URLSearchParams();
  if (school) params.set("school", school);
  if (query.search) params.set("q", query.search);
  if (query.view !== "all") params.set("view", query.view);
  if (query.sort.key !== "name") params.set("sort", query.sort.key);
  if (query.sort.dir !== "asc") params.set("dir", query.sort.dir);
  if (query.page > 1) params.set("page", String(query.page));
  const search = params.toString();
  return search ? `?${search}` : "";
}

type Status = "loading" | "ready" | "unavailable" | "denied";

export function SchoolLearnerDirectory({
  schoolId,
  role,
}: {
  schoolId: string | null;
  role: string;
}) {
  const t = useTranslations("admin.schoolLearners");
  const router = useRouter();
  const params = useSearchParams();
  const query = React.useMemo(() => queryFromParams(new URLSearchParams(params.toString())), [params]);

  const [page, setPage] = React.useState<SchoolLearnerPage | null>(null);
  const [status, setStatus] = React.useState<Status>("loading");
  const [dependency, setDependency] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState(query.search);
  const seq = React.useRef(0);
  const live = React.useRef<HTMLDivElement>(null);

  const load = React.useCallback(
    (q: SchoolLearnerQuery) => {
      const mine = ++seq.current;
      setStatus("loading");
      listSchoolLearners(schoolId, q).then((read) => {
        if (mine !== seq.current) return; // a newer query superseded this one
        if (read.status === "success") {
          setPage(read.data);
          setStatus("ready");
          if (live.current) live.current.textContent = t("announceCount", { count: read.data.total });
          return;
        }
        setPage(null);
        setDependency(read.status === "unavailable" ? read.dependency : null);
        setStatus(read.status === "unavailable" ? "unavailable" : "denied");
      });
    },
    [schoolId, t],
  );

  React.useEffect(() => { load(query); }, [query, load]);
  React.useEffect(() => { setDraft(query.search); }, [query.search]);

  const push = (next: Partial<SchoolLearnerQuery>) => {
    const merged: SchoolLearnerQuery = { ...query, ...next };
    // Any change other than paging returns to page 1: page 4 of a different
    // filter is a different set of rows.
    if (!("page" in next)) merged.page = 1;
    router.replace(`/admin/school/learners${paramsFromQuery(merged, schoolId)}`, { scroll: false });
  };

  // Type-ahead: typing narrows the directory after a 300ms pause — no Enter
  // required (the submit button still works for keyboard users who prefer it).
  // `push` closes over the current query and is recreated each render, so the
  // timer reads the latest one through a ref rather than resetting on renders
  // unrelated to the draft text.
  const pushRef = React.useRef(push);
  pushRef.current = push;
  React.useEffect(() => {
    if (draft === query.search) return;
    const timer = window.setTimeout(() => pushRef.current({ search: draft }), 300);
    return () => window.clearTimeout(timer);
  }, [draft, query.search]);

  const toggleSort = (key: "name" | "gradeLevel") =>
    push({ sort: { key, dir: query.sort.key === key && query.sort.dir === "asc" ? "desc" : "asc" } });

  // Saved views speak the directory's URL-param language: saving captures
  // the current params (minus school + page — a view names a QUERY, and it
  // always opens on page 1); applying replays stored params through
  // queryFromParams, so a stale stored view degrades to defaults exactly
  // like a mangled URL would.
  const savedViewQuery = React.useMemo(() => {
    const params = new URLSearchParams(paramsFromQuery(query, null));
    params.delete("page");
    return Object.fromEntries(params.entries());
  }, [query]);
  const applySavedView = (stored: Record<string, string>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(stored)) params.set(key, value);
    const next = queryFromParams(params);
    push({ search: next.search, view: next.view, sort: next.sort, page: 1 });
  };

  const rows = page?.rows ?? [];
  const filtered = query.search.length > 0 || query.view !== "all";

  return (
    <section aria-labelledby="school-learners-heading" className="space-y-3">
      <div ref={live} aria-live="polite" className="sr-only" />

      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 id="school-learners-heading" className="font-heading text-[22px] font-bold text-ink">
          {t("heading")}
        </h1>
        {page ? (
          <span className="text-[12.5px] font-bold text-muted">{t("count", { count: page.total })}</span>
        ) : null}
      </div>

      {/* Saved views = named queries in the URL. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("viewsLabel")}>
          {VIEWS.map((view) => {
            const on = query.view === view;
            return (
              <button
                key={view}
                type="button"
                aria-pressed={on}
                onClick={() => push({ view })}
                className={cn(
                  "min-h-[38px] rounded-pill border px-3.5 text-[12px] font-extrabold",
                  on ? "border-primary bg-primary/10 text-primary" : "border-default bg-card text-muted-strong hover:bg-surface",
                )}
              >
                {t(`views.${view}`)}
              </button>
            );
          })}
        </div>

        <SavedViewsMenu
          schoolId={schoolId}
          surface="school-learners"
          currentQuery={savedViewQuery}
          onApply={applySavedView}
        />

        <form
          className="ml-auto flex items-center gap-2"
          onSubmit={(event) => { event.preventDefault(); push({ search: draft }); }}
        >
          <label className="sr-only" htmlFor="school-learner-search">{t("searchLabel")}</label>
          <input
            id="school-learner-search"
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className="min-h-[40px] w-[220px] rounded-input border border-default bg-surface px-3 text-[13px] font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          />
          <button
            type="submit"
            className="min-h-[40px] rounded-input border border-default bg-card px-3.5 text-[12.5px] font-extrabold text-muted-strong hover:bg-surface"
          >
            {t("searchSubmit")}
          </button>
        </form>
      </div>

      {/* The search is narrowed in this browser until contract C-1 lands. Say
          so rather than implying the server authoritatively searched. */}
      {status === "ready" && page && !page.serverSearched && filtered ? (
        <p
          data-state-id={"data.estimated" satisfies AdminStateId}
          className="rounded-card border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] font-bold text-amber-900"
        >
          {t("clientNarrowed", { count: page.total })}
        </p>
      ) : null}

      {status === "unavailable" ? (
        <div
          role="status"
          data-state-id={"data.unavailable" satisfies AdminStateId}
          className="flex flex-col items-center gap-3 rounded-card border border-default bg-card p-10 text-center"
        >
          <TriangleAlert className="size-6 text-amber-700" aria-hidden />
          <p className="text-[14px] font-extrabold text-ink">{t("unavailableTitle")}</p>
          <p className="max-w-md text-[12.5px] text-muted">{t("unavailableBody")}</p>
          {dependency ? <p data-dependency={dependency} className="font-mono text-[11px] text-muted">{dependency}</p> : null}
          <button
            type="button"
            onClick={() => load(query)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-pill border border-default px-4 text-[12.5px] font-extrabold text-ink-2 hover:bg-surface"
          >
            <RotateCw className="size-3.5" aria-hidden /> {t("retry")}
          </button>
        </div>
      ) : null}

      {status === "loading" && !page ? (
        <div role="status" aria-label={t("loading")} className="space-y-2">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="h-11 animate-pulse rounded-input bg-surface" />
          ))}
        </div>
      ) : null}

      {status === "ready" && rows.length === 0 ? (
        <div
          data-state-id={(filtered ? "empty" : "empty.noLearners") satisfies StateId}
          className="rounded-card border border-default bg-card p-10 text-center"
        >
          <p className="text-[14px] font-extrabold text-ink">
            {filtered ? t("noResultsTitle") : t("emptyTitle")}
          </p>
          <p className="mx-auto mt-1.5 max-w-md text-[12.5px] text-muted">
            {filtered ? t("noResultsBody") : t("emptyBody")}
          </p>
          {filtered ? (
            <button
              type="button"
              onClick={() => push({ search: "", view: "all" })}
              className="mt-3 min-h-[40px] rounded-pill border border-default px-4 text-[12.5px] font-extrabold text-primary hover:bg-surface"
            >
              {t("clearFilters")}
            </button>
          ) : null}
        </div>
      ) : null}

      {rows.length > 0 ? (
        <>
          {/* ≥1280: data grid */}
          <div className={cn("hidden overflow-hidden rounded-card border border-default bg-card xl:block", status === "loading" && "opacity-60")}>
            <table className="w-full border-collapse text-[13px]">
              <caption className="sr-only">{t("tableCaption")}</caption>
              <thead>
                <tr className="border-b border-subtle bg-surface">
                  {(["name", "id", "gradeLevel", "enrollment", "baseline", "open"] as const).map((key) => {
                    const sortable = (SORTABLE as string[]).includes(key);
                    const sorted = query.sort.key === key ? query.sort.dir : null;
                    return (
                      <th
                        key={key}
                        scope="col"
                        aria-sort={sorted ? (sorted === "asc" ? "ascending" : "descending") : sortable ? "none" : undefined}
                        className="px-4 py-3 text-left text-[10.5px] font-extrabold uppercase tracking-[0.07em] text-muted"
                      >
                        {sortable ? (
                          <button type="button" onClick={() => toggleSort(key as "name" | "gradeLevel")} className="inline-flex items-center gap-1.5">
                            {t(`columns.${key}`)}
                            {sorted === "asc" ? <ChevronUp className="size-3 text-primary" aria-hidden />
                              : sorted === "desc" ? <ChevronDown className="size-3 text-primary" aria-hidden />
                              : <ChevronsUpDown className="size-3 text-muted-faint" aria-hidden />}
                          </button>
                        ) : key === "open" ? <span className="sr-only">{t("columns.open")}</span> : t(`columns.${key}`)}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-subtle hover:bg-primary/[0.03]">
                    <td className="px-4 py-2.5">
                      <a href={`/admin/school/learners/${encodeURIComponent(row.id)}`} className="font-extrabold text-primary underline-offset-2 hover:underline">
                        {row.name}
                      </a>
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11.5px] text-muted">{row.id}</td>
                    <td className="px-4 py-2.5 font-bold text-ink-2">{row.gradeLevel ?? "—"}</td>
                    <td className="px-4 py-2.5"><NotServed value={row.enrollment} /></td>
                    <td className="px-4 py-2.5"><NotServed value={row.baseline} /></td>
                    <td className="px-4 py-2.5 text-right">
                      <a href={`/admin/school/learners/${encodeURIComponent(row.id)}`} aria-label={t("openNamed", { name: row.name })} className="text-muted hover:text-primary">
                        <ChevronRight className="size-4" aria-hidden />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 768–1279: compact list */}
          <ul className={cn("hidden overflow-hidden rounded-card border border-default bg-card md:block xl:hidden", status === "loading" && "opacity-60")}>
            {rows.map((row) => (
              <li key={row.id} className="border-t border-subtle first:border-t-0">
                <a href={`/admin/school/learners/${encodeURIComponent(row.id)}`} className="flex min-h-[68px] items-center gap-3 px-4 py-3 hover:bg-surface">
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13.5px] font-extrabold text-primary">{row.name}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-[11.5px] font-bold text-muted">
                      <span className="font-mono">{row.id}</span>
                      <span>{row.gradeLevel ?? "—"}</span>
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                </a>
              </li>
            ))}
          </ul>

          {/* <768: record cards */}
          <ul className={cn("space-y-2.5 md:hidden", status === "loading" && "opacity-60")}>
            {rows.map((row) => (
              <li key={row.id} className="rounded-card border border-default bg-card p-4">
                <p className="text-[15px] font-extrabold leading-tight text-primary">{row.name}</p>
                <p className="mt-1 font-mono text-[11.5px] text-muted">
                  {row.id} · {row.gradeLevel ?? "—"}
                </p>
                <a
                  href={`/admin/school/learners/${encodeURIComponent(row.id)}`}
                  className="mt-3 flex min-h-[44px] items-center justify-center rounded-input border border-primary/25 bg-primary/10 text-[12.5px] font-extrabold text-primary"
                >
                  {t("openLearner")}
                </a>
              </li>
            ))}
          </ul>

          {page && page.pageCount > 1 ? (
            <nav className="flex flex-wrap items-center gap-2" aria-label={t("pagination")}>
              <span className="text-[12px] font-bold text-muted">
                {t("pageOf", { page: page.page, pageCount: page.pageCount })}
              </span>
              <div className="ml-auto flex gap-2">
                <button
                  type="button"
                  disabled={page.page <= 1}
                  onClick={() => push({ page: page.page - 1 })}
                  className="min-h-[44px] min-w-[44px] rounded-input border border-default bg-card px-3.5 text-[12.5px] font-extrabold text-ink-2 disabled:text-muted-faint"
                >
                  {t("previous")}
                </button>
                <button
                  type="button"
                  disabled={page.page >= page.pageCount}
                  onClick={() => push({ page: page.page + 1 })}
                  className="min-h-[44px] min-w-[44px] rounded-input border border-default bg-card px-3.5 text-[12.5px] font-extrabold text-ink-2 disabled:text-muted-faint"
                >
                  {t("next")}
                </button>
              </div>
            </nav>
          ) : null}
        </>
      ) : null}
    </section>
  );
}

/**
 * A field the endpoint does not serve. Rendered as an explicit gap, never as
 * an empty cell (which reads as "no services") and never as a zero.
 */
function NotServed({ value }: { value: string | null }) {
  const t = useTranslations("admin.schoolLearners");
  if (value) return <span className="font-bold text-ink-2">{value}</span>;
  return (
    <span data-state-id={"data.unavailable" satisfies AdminStateId} className="text-[11.5px] font-bold text-muted" title={t("notServedHint")}>
      {t("notServed")}
    </span>
  );
}
