"use client";

/**
 * SchoolLearnerDirectory — the client island for /admin/school/learners.
 *
 * The desktop grid and mobile record cards use the same scoped roster and
 * billing data.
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
import type { AdminStateId } from "@aivo/state-contract";
import { AdminDataGrid, type AdminGridColumn, type AdminGridState } from "@/components/admin/ui/AdminDataGrid";
import { AdminPermissionDeniedPanel, AdminUnavailablePanel } from "@/components/admin/ui/AdminStatePanels";
import { ADMIN_INPUT, ADMIN_SECONDARY_BUTTON } from "@/components/admin/ui/admin-console-classes";
import {
  EMPTY_LEARNER_QUERY,
  listSchoolLearners,
  readSchoolLearnerPlan,
  type SchoolLearnerListRow,
  type SchoolLearnerPage,
  type SchoolLearnerPlan,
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
  const [planReads, setPlanReads] = React.useState<{
    page: SchoolLearnerPage;
    byLearner: Record<string, SchoolLearnerPlan | null>;
  } | null>(null);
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

  React.useEffect(() => {
    if (status !== "ready" || !page) return;
    const controller = new AbortController();
    const unresolved = page.rows.filter(row => !row.seat?.planId);
    let next = 0;

    const read = async () => {
      while (!controller.signal.aborted && next < unresolved.length) {
        const row = unresolved[next++];
        const plan = await readSchoolLearnerPlan(row, controller.signal).catch(() => null);
        if (controller.signal.aborted) return;
        setPlanReads(current => ({
          page,
          byLearner: { ...(current?.page === page ? current.byLearner : {}), [row.id]: plan },
        }));
      }
    };
    // Only fetch the roster page in view and keep the service load bounded.
    for (let worker = 0; worker < Math.min(unresolved.length, 8); worker++) void read();
    return () => controller.abort();
  }, [page, status]);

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
  const plansForPage = planReads?.page === page ? planReads?.byLearner : undefined;
  const filtered = query.search.length > 0 || query.view !== "all";

  const gridState: AdminGridState<SchoolLearnerListRow> =
    status === "loading" && !page
      ? { status: "loading" }
      : status === "unavailable"
        ? { status: "error", reason: t("unavailableBody") }
        : {
            status: "ready",
            rows,
            total: page?.total ?? null,
          };
  const columns: AdminGridColumn<SchoolLearnerListRow>[] = [
    { key: "name", label: t("columns.name"), cell: (row) => row.name, sortable: true, cardRole: "title" },
    { key: "id", label: t("columns.id"), cell: (row) => <span className="font-mono text-xs">{row.id}</span> },
    { key: "gradeLevel", label: t("columns.gradeLevel"), cell: (row) => row.gradeLevel ?? t("notServed"), sortable: true },
    { key: "enrollment", label: t("columns.enrollment"), cell: (row) => <NotServed value={row.enrollment} /> },
    { key: "baseline", label: t("columns.baseline"), cell: (row) => <NotServed value={row.baseline} /> },
    {
      key: "plan",
      label: t("planLabel"),
      cell: (row) => <ContractPlanCell seat={row.seat} plan={plansForPage?.[row.id]} />,
    },
  ];

  return (
    <section aria-labelledby="school-learners-heading" className="flex flex-col gap-3">
      <div ref={live} aria-live="polite" className="sr-only" />

      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 id="school-learners-heading" className="font-heading text-3xl font-bold text-ink">
          {t("heading")}
        </h1>
        {page ? (
          <span className="text-sm font-bold text-ink-2">{t("count", { count: page.total })}</span>
        ) : null}
      </header>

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
                  "min-h-[44px] rounded-sm border px-3.5 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
                  on ? "border-primary bg-ws-panel text-ink" : "border-default bg-card text-ink-2 hover:bg-surface-hover",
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
          className="ms-auto flex flex-wrap items-center gap-2"
          onSubmit={(event) => { event.preventDefault(); push({ search: draft }); }}
        >
          <label className="sr-only" htmlFor="school-learner-search">{t("searchLabel")}</label>
          <input
            id="school-learner-search"
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className={`${ADMIN_INPUT} w-[220px]`}
          />
          <button
            type="submit"
            className={ADMIN_SECONDARY_BUTTON}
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
          className="rounded-card border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-900"
        >
          {t("clientNarrowed", { count: page.total })}
        </p>
      ) : null}

      {status === "unavailable" && dependency ? (
        <p data-dependency={dependency} className="font-mono text-xs text-ink-2">{dependency}</p>
      ) : null}
      {status === "denied" ? (
        <AdminPermissionDeniedPanel backHref="/admin/school" />
      ) : status === "unavailable" ? (
        <AdminUnavailablePanel reason={t("unavailableBody")} onRetry={() => load(query)} />
      ) : (
        <AdminDataGrid<SchoolLearnerListRow>
          heading={t("tableCaption")}
          columns={columns}
          state={gridState}
          onRetry={() => load(query)}
          rowName={(row) => t("openNamed", { name: row.name })}
          rowHref={(row) => `/admin/school/learners/${encodeURIComponent(row.id)}`}
          sort={{ columnKey: query.sort.key, dir: query.sort.dir }}
          onSortChange={(next) => push({ sort: { key: next.columnKey === "gradeLevel" ? "gradeLevel" : "name", dir: next.dir } })}
          emptyTitle={filtered ? t("noResultsTitle") : t("emptyTitle")}
          emptyBody={filtered ? t("noResultsBody") : t("emptyBody")}
          footer={
            page && page.pageCount > 1 ? (
              <nav className="flex flex-wrap items-center gap-2" aria-label={t("pagination")}>
                <span className="text-xs font-bold text-ink-2">
                  {t("pageOf", { page: page.page, pageCount: page.pageCount })}
                </span>
                <div className="ms-auto flex gap-2">
                  <button
                    type="button"
                    disabled={page.page <= 1}
                    onClick={() => push({ page: page.page - 1 })}
                    className={ADMIN_SECONDARY_BUTTON}
                  >
                    {t("previous")}
                  </button>
                  <button
                    type="button"
                    disabled={page.page >= page.pageCount}
                    onClick={() => push({ page: page.page + 1 })}
                    className={ADMIN_SECONDARY_BUTTON}
                  >
                    {t("next")}
                  </button>
                </div>
              </nav>
            ) : null
          }
        />
      )}
      {filtered && status === "ready" && rows.length === 0 ? (
        <button type="button" onClick={() => push({ search: "", view: "all" })} className={`${ADMIN_SECONDARY_BUTTON} self-start`}>
          {t("clearFilters")}
        </button>
      ) : null}
    </section>
  );
}

function ContractPlanCell({ seat, plan }: {
  seat: SchoolLearnerListRow["seat"];
  plan: SchoolLearnerPlan | null | undefined;
}) {
  const t = useTranslations("admin.schoolLearners.plans");
  const planId = seat?.planId ?? plan?.planId;
  const assigned = seat?.assigned ?? plan?.seatAssigned;
  const tier = planId ? t(`tiers.${planId}`) : null;
  return (
    <div
      data-testid="school-learner-plan"
      data-plan-id={planId}
      data-contract-seat={assigned === true ? "assigned" : assigned === false ? "unassigned" : undefined}
      className="flex flex-col items-start gap-1"
    >
      <span className="font-bold text-ink-2">
        {tier ? (assigned === true ? t("covered", { tier }) : tier) : t(plan === null ? "unavailable" : "loading")}
      </span>
      {assigned === false ? (
        <span
          data-testid="school-learner-seat-warning"
          className="rounded-sm border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900"
        >
          {t("unassigned")}
        </span>
      ) : null}
    </div>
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
    <span data-state-id={"data.unavailable" satisfies AdminStateId} className="text-xs font-bold text-ink-2" title={t("notServedHint")}>
      {t("notServed")}
    </span>
  );
}
