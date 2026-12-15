"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import {
  ShieldCheck,
  Calendar,
  Search,
  ChevronDown,
  FileBarChart,
  ClipboardCheck,
  BookOpen,
  Mail,
  type LucideIcon,
} from "lucide-react";
import type { Report, MasteryMap, IEP, LessonRun } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/time";
import { downloadPdf } from "@/lib/download";
import { useToast } from "@/components/primitives/Toast";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { firstReadError } from "@/components/states/ReadAccess";
import { PartialDataState } from "@/components/home/HomeBits";
import { EmptyState } from "@/components/states/EmptyState";
import { useParentLearners } from "../ParentLearnerContext";

const ENTITLEMENT_LOSS_CODES = new Set([
  "SUBSCRIPTION_REQUIRED",
  "NOT_ENTITLED",
  "ENTITLEMENT_REQUIRED",
  "SVC_403",
  "FORBIDDEN",
]);

/** True when a paid product-report endpoint failed due to entitlement/subscription loss. */
export function isEntitlementError(error: { code?: string; ref?: string } | undefined): boolean {
  if (!error?.code) return false;
  return ENTITLEMENT_LOSS_CODES.has(error.code.toUpperCase());
}

type Tab = "all" | "progress" | "iep" | "custom";

const TYPE_ICON: Record<Report["type"], { icon: LucideIcon; tint: string }> = {
  progress: { icon: FileBarChart, tint: "bg-action/10 text-action" },
  iep: { icon: ClipboardCheck, tint: "bg-emerald-50 text-emerald-700" },
  subject: { icon: BookOpen, tint: "bg-sky-50 text-sky-700" },
  therapy: { icon: BookOpen, tint: "bg-pink-50 text-pink-700" },
  assessment: { icon: ClipboardCheck, tint: "bg-amber-50 text-amber-800" },
};

function tabOf(type: Report["type"]): Tab {
  if (type === "progress") return "progress";
  if (type === "iep") return "iep";
  return "custom";
}

export type ReportTypeFilter = "all" | Report["type"];
export type ReportRangeFilter = "30" | "90" | "365" | "all";

/**
 * Pure client-side filter over the loaded reports list. Applies the active tab,
 * the type dropdown, the date-range dropdown, and the free-text search (which
 * matches the report title plus its localized type/description). `label` maps a
 * report type to searchable localized text; `now` is injectable for tests.
 */
export function filterReports(
  reports: Report[],
  opts: {
    tab: Tab;
    typeFilter: ReportTypeFilter;
    rangeFilter: ReportRangeFilter;
    search: string;
    label: (r: Report) => string;
    now?: number;
  },
): Report[] {
  const now = opts.now ?? Date.now();
  const rangeCutoff =
    opts.rangeFilter === "all" ? null : now - Number(opts.rangeFilter) * 24 * 60 * 60 * 1000;
  const q = opts.search.trim().toLowerCase();
  return reports.filter((r) => {
    if (opts.tab !== "all" && tabOf(r.type) !== opts.tab) return false;
    if (opts.typeFilter !== "all" && r.type !== opts.typeFilter) return false;
    if (rangeCutoff !== null) {
      const at = new Date(r.generatedAt).getTime();
      if (Number.isFinite(at) && at < rangeCutoff) return false;
    }
    if (q && !opts.label(r).toLowerCase().includes(q)) return false;
    return true;
  });
}

/**
 * Build the downloadable report body from the learner's REAL data domains the
 * page already loads (mastery / IEP / lessons), tailored to the report type —
 * so "View" produces an actual report instead of a title-and-date stub.
 */
function buildReportLines(
  r: Report,
  ctx: {
    name: string;
    typeLabel: string;
    typeDesc: string;
    generatedLabel: string;
    masteryUnavailableLabel: string;
    iepUnavailableLabel: string;
    mastery?: MasteryMap;
    iep?: IEP;
    lessons?: LessonRun[];
  },
): string[] {
  const asOf = r.sourceAsOf ?? r.generatedAt;
  const lines: string[] = [
    `${ctx.typeLabel} — ${ctx.name}`,
    ctx.typeDesc,
    `${ctx.generatedLabel}: ${formatDate(asOf)}`,
    ...(r.datasetVersion ? [`Snapshot version: ${r.datasetVersion}`] : []),
    "",
  ];

  if (r.summary) {
    lines.push(r.summary, "");
  }

  const showsMastery = r.type === "progress" || r.type === "subject" || r.type === "assessment";
  if (showsMastery) {
    if (ctx.mastery) {
      const m = ctx.mastery;
      const deltaLabel =
        m.deltaComparable === false || m.deltaPct == null
          ? "no prior comparable period"
          : `${m.deltaPct >= 0 ? "+" : ""}${m.deltaPct}% vs prior period`;
      const masteryWatermark = m.sourceAsOf ? ` (as of ${formatDate(m.sourceAsOf)})` : "";
      lines.push(
        `Overall mastery${masteryWatermark}: ${m.overallPct}% (${deltaLabel})`,
        `Skills tracked: ${m.skills.length}`,
        "",
        "By subject:",
        ...(m.bySubject.length
          ? m.bySubject.map((s) => `  - ${s.subject}: ${s.pct}% (${s.level})`)
          : ["  (no subject data yet)"]),
      );
    } else if (Array.isArray(r.domainLines) && r.domainLines.length > 0) {
      lines.push("Recorded domain evidence:", ...r.domainLines.map((line) => `  - ${line}`));
    } else {
      lines.push(ctx.masteryUnavailableLabel);
    }
  }

  if (r.type === "progress" && ctx.lessons) {
    const done = ctx.lessons.filter((l) => l.status === "completed").length;
    lines.push("", `Lessons completed: ${done} of ${ctx.lessons.length}`);
    const recent = ctx.lessons.slice(0, 5).map((l) => `  - ${l.title} (${l.status.replace(/_/g, " ")})`);
    if (recent.length) lines.push("Recent lessons:", ...recent);
  }

  if (r.type === "iep" || r.type === "therapy") {
    if (ctx.iep) {
      const iep = ctx.iep;
      lines.push(
        `Active accommodations: ${iep.acceptedAccommodations.length}`,
        ...iep.acceptedAccommodations.map((a) => `  - ${a}`),
        "",
        "Goals:",
        ...(iep.goals.length
          ? iep.goals.map(
              (g) =>
                `  - ${g.title}: ${g.progressPct}% (${g.status.replace(/_/g, " ")}), ${g.sessionsDone}/${g.sessionsTotal} sessions`,
            )
          : ["  (no goals on file)"]),
      );
    } else if (Array.isArray(r.domainLines) && r.domainLines.length > 0) {
      lines.push("Recorded summary:", ...r.domainLines.map((line) => `  - ${line}`));
    } else {
      lines.push(ctx.iepUnavailableLabel);
    }
  }

  return lines;
}

export function ReportsView() {
  const t = useTranslations("parent.reports");
  const tc = useTranslations("common");
  const tsn = useTranslations("subjectNames");
  const roster = useTranslations("parent.learners");
  const tData = useTranslations("states.data");
  const { activeLearner, status, errorCode, reload } = useParentLearners();
  const { toast } = useToast();
  const id = activeLearner?.id ?? "";
  const name = activeLearner?.firstName ?? tc("aLearner");

  // Stay in "loading" until the parent's active learner resolves — otherwise we'd fire fetches
  // with an empty learnerId and the URL would collapse to /api/family/learners//reports, which
  // family-svc 404s because the :learnerId param is missing.
  const reports = useResult(
    () => api.listReports(id),
    [id],
    { enabled: Boolean(id), identity: id },
  );
  const mastery = useResult(
    () => api.getMasteryMap(id),
    [id],
    { enabled: Boolean(id), identity: id },
  );
  const iep = useResult(
    () => api.getIEPForLearner(id),
    [id],
    { enabled: Boolean(id), identity: id },
  );
  const lessons = useResult(
    () => api.listLessonRuns(id),
    [id],
    { enabled: Boolean(id), identity: id },
  );
  const [tab, setTab] = React.useState<Tab>("all");

  // Real, client-side filter controls over the loaded reports list.
  const [typeFilter, setTypeFilter] = React.useState<ReportTypeFilter>("all");
  const [rangeFilter, setRangeFilter] = React.useState<ReportRangeFilter>("90");
  const [search, setSearch] = React.useState("");

  const tabs: Tab[] = ["all", "progress", "iep", "custom"];

  const typeOptions: ReportTypeFilter[] = ["all", "progress", "iep", "subject", "therapy", "assessment"];
  const rangeOptions: ReportRangeFilter[] = ["30", "90", "365", "all"];

  const searchLabel = React.useCallback(
    (r: Report) => `${r.title} ${t(`reportType.${r.type}`)} ${t(`reportDesc.${r.type}`)}`,
    [t],
  );

  const [requestingCustom, setRequestingCustom] = React.useState(false);
  const [customEntitlementLost, setCustomEntitlementLost] = React.useState(false);

  React.useEffect(() => {
    setCustomEntitlementLost(false);
    setRequestingCustom(false);
  }, [id]);

  const reportsEntitlementLost = reports.status === "error" && isEntitlementError(reports.error);

  const requestCustom = async () => {
    if (!id) return;
    setRequestingCustom(true);
    const r = await api.requestReport(id, "custom");
    setRequestingCustom(false);
    if (r.status === "success") {
      toast(t("requested"));
    } else if (isEntitlementError(r.error)) {
      setCustomEntitlementLost(true);
      toast("Custom product reports are not included on your current plan. District-authorized IEP records remain available.", {
        tone: "error",
      });
    } else {
      toast(tc("states.errorToast"), { tone: "error" });
    }
  };

  const visibleReports = React.useMemo(
    () =>
      filterReports(reports.data ?? [], { tab, typeFilter, rangeFilter, search, label: searchLabel }),
    [reports.data, tab, typeFilter, rangeFilter, search, searchLabel],
  );

  // Real lesson data for the plain-language section + "Lessons completed" KPI.
  const completedLessons = (lessons.data ?? []).filter((l) => l.status === "completed").length;
  const recentLessons = React.useMemo(() => {
    const at = (l: LessonRun) => {
      const parsed = Date.parse(l.completedAt ?? l.startedAt ?? "");
      return Number.isNaN(parsed) ? 0 : parsed;
    };
    return [...(lessons.data ?? [])].sort((a, b) => at(b) - at(a)).slice(0, 4);
  }, [lessons.data]);
  const subjectLabel = (s: string) => subjectDisplayName(s, tsn);
  const plainCopy = (l: LessonRun): { title: string; body: string } => {
    if (l.status === "completed") {
      return {
        title: t("plainCompletedTitle", { learner: name, title: l.title }),
        body: l.completedAt ? t("plainCompletedBody", { date: formatDate(l.completedAt) }) : "",
      };
    }
    if (l.status === "in_progress") {
      return {
        title: t("plainInProgressTitle", { learner: name, title: l.title }),
        body: l.startedAt ? t("plainInProgressBody", { date: formatDate(l.startedAt) }) : "",
      };
    }
    return {
      title: t("plainReadyTitle", { learner: name, title: l.title }),
      body: t("plainReadyBody"),
    };
  };

  if (status === "error") return <ErrorState code={errorCode} title={roster("errorTitle")} onRetry={reload} />;
  if (status === "success" && !activeLearner) return <EmptyState title={roster("empty")} />;

  const plan = iep.status === "success" && !iep.data?.degraded ? iep.data : undefined;
  const unavailable = tData("unavailable");
  const masteryUnavailable = mastery.status === "error";
  const masteryFallback = masteryUnavailable ? unavailable : "—";
  const planUnavailable = iep.status === "error" || iep.data?.degraded;
  const retryStats = () => {
    if (masteryUnavailable) mastery.reload();
    if (planUnavailable) iep.reload();
  };

  return (
    <div>
      <header className="mb-6 border-b border-default pb-5">
      <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-base text-muted">{t("subtitle", { learner: name })}</p>
      </header>

      {/* tab strip */}
      <div className="mt-4 flex gap-6 border-b border-default">
        {tabs.map((tb) => (
          <button
            key={tb}
            type="button"
            onClick={() => setTab(tb)}
            aria-current={tab === tb ? "true" : undefined}
            className={cn(
              "-mb-px border-b-2 px-0.5 pb-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action",
              tab === tb ? "border-action text-action" : "border-transparent text-muted hover:text-muted",
            )}
          >
            {t(`tabs.${tb}`)}
          </button>
        ))}
      </div>

      {/* trust banner */}
      <div className="parent-hero mt-5 flex items-center gap-[18px] rounded-lg border border-[var(--parent-hero-border)] px-[22px] py-5">
        <span className="grid size-[52px] shrink-0 place-items-center  bg-white shadow-[0_4px_12px_rgb(var(--brand-600-rgb)/0.12)]">
          <ShieldCheck className="size-[26px] text-action" aria-hidden />
        </span>
        <div>
          <div className="font-heading text-lg font-bold text-ink">{t("trustTitle")}</div>
          <p className="mt-0.5  leading-relaxed text-muted">{t("trustBody", { learner: name })}</p>
        </div>
      </div>

      {/* KPI strip — wired to mastery/iep/lessons */}
      <div className="mt-5 grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <Kpi
          label={t("kpis.mastery")}
          value={mastery.data ? `${mastery.data.overallPct}%` : masteryFallback}
          sub={mastery.data ? t("deltaPct", { pct: mastery.data.deltaPct }) : ""}
          valueClass="text-teal-700"
          subClass="text-emerald-700"
        />
        <Kpi
          label={t("kpis.lessons")}
          value={lessons.data ? String(completedLessons) : lessons.status === "error" ? unavailable : "—"}
          sub={lessons.data ? t("allTime") : ""}
          valueClass="text-action"
          subClass="text-muted"
        />
        <Kpi
          label={t("kpis.skills")}
          value={mastery.data ? String(mastery.data.skills.length) : masteryFallback}
          sub={mastery.data ? t("allTime") : ""}
          valueClass="text-sky-700"
          subClass="text-muted"
        />
        <Kpi
          label={t("kpis.supports")}
          value={plan ? t("supportsOn", { count: plan.acceptedAccommodations.length }) : planUnavailable ? unavailable : "—"}
          sub={plan ? t("active") : ""}
          valueClass="text-teal-700"
          subClass="text-muted"
        />
      </div>
      {(masteryUnavailable || planUnavailable) && (
        <PartialDataState className="mt-3" message={tc("states.errorBody")} code={firstReadError(mastery.error?.code, iep.error?.code)} onRetry={retryStats} />
      )}

      {/* district-authorized IEP records access card — always available regardless of paid subscription */}
      {id && (
        <section
          aria-label="District-authorized IEP records"
          data-iep-records-access="true"
          className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-emerald-200 bg-emerald-50/70 px-[18px] py-4"
        >
          <div className="min-w-[220px] flex-1">
            <div className="text-sm font-extrabold text-emerald-950">District-authorized IEP records</div>
            <p className="mt-0.5 text-xs font-semibold leading-relaxed text-emerald-900">
              Your child&apos;s official IEP plan and school-released IEP progress reports are provided by your school district and remain available regardless of paid Aivo subscription status.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={`/family/${encodeURIComponent(id)}`}
              className="inline-flex min-h-[40px] items-center rounded-md border border-emerald-700/30 bg-card px-3.5 text-xs font-extrabold text-emerald-900 hover:bg-emerald-100/60"
            >
              Open IEP plan
            </Link>
            <Link
              href={`/family/${encodeURIComponent(id)}/reports`}
              className="inline-flex min-h-[40px] items-center rounded-md bg-emerald-800 px-3.5 text-xs font-extrabold text-white hover:bg-emerald-900"
            >
              IEP progress reports
            </Link>
          </div>
        </section>
      )}

      {/* filter row — gated when paid product reports are not entitled */}
      {!reportsEntitlementLost && (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <div className="relative flex items-center rounded-card border border-default bg-card">
            <select
              aria-label={t("filters.typeLabel")}
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
              className="appearance-none rounded-card bg-transparent py-2.5 pl-3.5 pr-8  font-bold text-muted-strong outline-none focus-visible:ring-2 focus-visible:ring-action"
            >
              {typeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === "all" ? t("filters.allTypes") : t(`reportType.${opt}`)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 size-3.5 text-muted" aria-hidden />
          </div>
          <div className="relative flex items-center rounded-card border border-default bg-card">
            <Calendar className="pointer-events-none absolute left-3.5 size-3.5 text-muted" aria-hidden />
            <select
              aria-label={t("filters.dateLabel")}
              value={rangeFilter}
              onChange={(e) => setRangeFilter(e.target.value as typeof rangeFilter)}
              className="appearance-none rounded-card bg-transparent py-2.5 pl-9 pr-8  font-bold text-muted-strong outline-none focus-visible:ring-2 focus-visible:ring-action"
            >
              {rangeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {t(`filters.range.${opt}`)}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 size-3.5 text-muted" aria-hidden />
          </div>
          <div className="flex min-w-[180px] flex-1 items-center gap-2 rounded-card border border-default bg-card px-3.5 py-2.5 focus-within:ring-2 focus-within:ring-action">
            <Search className="size-[15px] shrink-0 text-muted" aria-hidden />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("filters.search")}
              aria-label={t("filters.search")}
              className="w-full bg-transparent  text-ink outline-none placeholder:text-muted"
            />
          </div>
        </div>
      )}

      {/* report list with states */}
      <div className="mt-3.5">
        {reports.status === "loading" && <Loading label={tc("states.loading")} />}
        {reportsEntitlementLost && (
          <div
            role="status"
            data-entitlement-notice="reports"
            className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-amber-950"
          >
            <div className="text-sm font-extrabold">Paid product reports are not included on your current plan</div>
            <p className="mt-1 text-xs font-semibold leading-relaxed text-amber-900">
              Aivo product progress reports and custom report requests require an active subscription. Your child&apos;s district-authorized IEP plan and school-released IEP progress reports are unaffected and available above.
            </p>
          </div>
        )}
        {reports.status === "error" && !reportsEntitlementLost && (
          <ErrorState
            title={t("errorTitle")}
            code={reports.error?.code}
            onRetry={reports.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {reports.status === "success" && (reports.data?.length ?? 0) === 0 && (
          <EmptyState title={t("empty")} body={t("emptyBody", { learner: name })} variant="compact" />
        )}
        {reports.status === "success" && (reports.data?.length ?? 0) > 0 && visibleReports.length === 0 && (
          <EmptyState title={t("noMatches")} body={t("noMatchesBody")} variant="compact" />
        )}
        {reports.status === "success" && visibleReports.length > 0 && (
          <ul className="flex flex-col gap-2.5">
            {visibleReports
              .map((r) => {
                const { icon: Icon, tint } = TYPE_ICON[r.type];
                return (
                  <li
                    key={r.id}
                    className="flex items-center gap-4  border border-default bg-card px-[18px] py-4 shadow-none"
                  >
                    <span className={cn("grid size-[42px] shrink-0 place-items-center rounded-md", tint)}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-extrabold text-ink">{r.title}</div>
                      <div className="text-xs text-muted">{t(`reportDesc.${r.type}`)}</div>
                      <span className="mt-1 inline-block rounded-sm bg-action/10 px-2.5 py-0.5 text-xs font-extrabold text-action">
                        {t(`reportType.${r.type}`)}
                      </span>
                    </div>
                    <div className="hidden text-right sm:block">
                      <div className="text-xs font-bold text-muted-strong">{formatDate(r.generatedAt)}</div>
                      {/* M05: a live derived report has no stored artifact —
                          its date is when the SOURCE data was last true. */}
                      <div className="text-xs text-muted">{r.derivedLive ? t("dataAsOf") : t("generated")}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        downloadPdf(
                          `${r.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.pdf`,
                          r.title,
                          buildReportLines(r, {
                            name,
                            typeLabel: t(`reportType.${r.type}`),
                            typeDesc: t(`reportDesc.${r.type}`),
                            generatedLabel: r.derivedLive ? t("dataAsOf") : t("generated"),
                            masteryUnavailableLabel: mastery.status === "success" ? t("pdf.masteryUnavailable") : unavailable,
                            iepUnavailableLabel: iep.status === "success" && !planUnavailable ? t("pdf.iepUnavailable") : unavailable,
                            mastery: mastery.data,
                            iep: plan,
                            lessons: lessons.data,
                          }),
                        )
                      }
                      className="shrink-0 rounded-md border border-subtle bg-card px-[18px] py-2.5  font-extrabold text-action hover:bg-action/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
                    >
                      {t("view")}
                    </button>
                  </li>
                );
              })}
          </ul>
        )}
      </div>

      {/* Automated parent IEP progress report schedule & boundary note */}
      <div
        data-testid="iep-report-cadence-banner"
        className="mt-5 rounded-xl border border-subtle bg-surface px-4 py-3.5 text-xs leading-relaxed text-ink-2"
      >
        <p className="font-bold text-ink">
          Parent IEP progress report &amp; recommendations schedule
        </p>
        <p className="mt-1">
          Aivo Pro delivers one automated bundle each subscription month; Aivo Premium delivers one bundle every 7 days (including a 5th delivery in months with 5 due dates). When a period has limited recent evidence or no linked IEP goals yet, the summary notes what is missing rather than fabricating scores.
        </p>
        <p className="mt-1 text-muted">
          Supplements your child&apos;s official school IEP; does not replace school IEP team decisions.
        </p>
      </div>

      {/* recent lessons, plain language — derived from the learner's REAL lesson runs */}
      <div className="mt-6 font-heading text-base font-bold text-ink">{t("plainTitle")}</div>
      <div className="mt-3">
        {lessons.status === "loading" && <Loading label={tc("states.loading")} />}
        {lessons.status === "error" && (
          <PartialDataState message={tc("states.errorBody")} code={lessons.error?.code} onRetry={lessons.reload} />
        )}
        {lessons.status === "success" && recentLessons.length === 0 && (
          <EmptyState title={t("empty")} body={t("plainEmpty", { learner: name })} variant="compact" />
        )}
        {lessons.status === "success" && recentLessons.length > 0 && (
          <div className="grid gap-3.5 md:grid-cols-2">
            {recentLessons.map((l, i) => {
              const copy = plainCopy(l);
              return (
                <PlainCard
                  key={l.id}
                  title={copy.title}
                  tag={subjectLabel(l.subject)}
                  body={copy.body}
                  tagClass={i % 2 === 0 ? "bg-action/10 text-action" : "bg-teal-50 text-teal-700"}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* custom report CTA — gated when paid custom reports are not entitled */}
      {reportsEntitlementLost || customEntitlementLost ? (
        !reportsEntitlementLost && (
          <div
            role="status"
            data-entitlement-notice="custom"
            className="mt-5 rounded-lg border border-amber-300 bg-amber-50 px-[18px] py-4 text-amber-950"
          >
            <div className="text-sm font-extrabold">Custom report requests are not included on your current plan</div>
            <p className="mt-1 text-xs font-semibold leading-relaxed text-amber-900">
              Your existing reports and district-authorized IEP records remain available.
            </p>
          </div>
        )
      ) : (
        <div className="mt-5 flex flex-wrap items-center gap-3.5 rounded-lg border border-sky-200 bg-sky-50/60 px-[18px] py-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-md bg-white">
            <Mail className="size-5 text-action" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-extrabold text-slate-900">{t("customTitle")}</div>
            <div className="text-xs text-muted">{t("customBody")}</div>
          </div>
          <button
            type="button"
            onClick={requestCustom}
            disabled={requestingCustom || !id}
            className="rounded-md border border-action/60 bg-card px-4 py-2.5 text-sm font-extrabold text-action hover:bg-action/5 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
          >
            {t("requestCustom")}
          </button>
        </div>
      )}
    </div>
  );
}

function Kpi({ label, value, sub, valueClass, subClass }: { label: string; value: string; sub: string; valueClass: string; subClass: string }) {
  return (
    <div className="rounded-lg border border-default bg-card p-4">
      <div className="text-xs font-extrabold text-muted">{label}</div>
      <div className={cn("mt-1 break-words font-heading text-2xl font-bold", valueClass)}>{value}</div>
      {sub && <div className={cn("text-xs font-bold", subClass)}>{sub}</div>}
    </div>
  );
}

function PlainCard({ title, tag, body, tagClass }: { title: string; tag: string; body: string; tagClass: string }) {
  return (
    <div className="rounded-lg border border-default bg-card p-[18px] shadow-none">
      <div className="flex items-start justify-between gap-2.5">
        <div className="text-sm font-extrabold leading-snug text-ink">{title}</div>
        <span className={cn("shrink-0 rounded-sm px-2.5 py-1 text-xs font-extrabold", tagClass)}>{tag}</span>
      </div>
      {body && <p className="mt-2.5 text-sm leading-relaxed text-muted">{body}</p>}
    </div>
  );
}
