"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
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
import { EmptyState } from "@/components/states/EmptyState";
import { useParentLearners } from "../ParentLearnerContext";

type Tab = "all" | "progress" | "iep" | "custom";

const TYPE_ICON: Record<Report["type"], { icon: LucideIcon; tint: string }> = {
  progress: { icon: FileBarChart, tint: "bg-primary/10 text-primary" },
  iep: { icon: ClipboardCheck, tint: "bg-emerald-50 text-emerald-500" },
  subject: { icon: BookOpen, tint: "bg-sky-50 text-sky-500" },
  therapy: { icon: BookOpen, tint: "bg-pink-50 text-pink-500" },
  assessment: { icon: ClipboardCheck, tint: "bg-amber-50 text-amber-500" },
};

function tabOf(type: Report["type"]): Tab {
  if (type === "progress") return "progress";
  if (type === "iep") return "iep";
  return "custom";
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
  const lines: string[] = [
    `${ctx.typeLabel} — ${ctx.name}`,
    ctx.typeDesc,
    `${ctx.generatedLabel}: ${formatDate(r.generatedAt)}`,
    "",
  ];

  const showsMastery = r.type === "progress" || r.type === "subject" || r.type === "assessment";
  if (showsMastery) {
    if (ctx.mastery) {
      const m = ctx.mastery;
      const delta = `${m.deltaPct >= 0 ? "+" : ""}${m.deltaPct}%`;
      lines.push(
        `Overall mastery: ${m.overallPct}% (${delta} vs prior period)`,
        `Skills tracked: ${m.skills.length}`,
        "",
        "By subject:",
        ...(m.bySubject.length
          ? m.bySubject.map((s) => `  - ${s.subject}: ${s.pct}% (${s.level})`)
          : ["  (no subject data yet)"]),
      );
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
    } else {
      lines.push(ctx.iepUnavailableLabel);
    }
  }

  return lines;
}

export function ReportsView() {
  const t = useTranslations("parent.reports");
  const tc = useTranslations("common");
  const { activeLearner } = useParentLearners();
  const { toast } = useToast();
  const id = activeLearner?.id ?? "";
  const name = activeLearner?.firstName ?? tc("aLearner");

  // Stay in "loading" until the parent's active learner resolves — otherwise we'd fire fetches
  // with an empty learnerId and the URL would collapse to /api/family/learners//reports, which
  // family-svc 404s because the :learnerId param is missing.
  const reports = useResult(
    () => (id ? api.listReports(id) : new Promise<never>(() => {})),
    [id],
  );
  const mastery = useResult(
    () => (id ? api.getMasteryMap(id) : new Promise<never>(() => {})),
    [id],
  );
  const iep = useResult(
    () => (id ? api.getIEPForLearner(id) : new Promise<never>(() => {})),
    [id],
  );
  const lessons = useResult(
    () => (id ? api.listLessonRuns(id) : new Promise<never>(() => {})),
    [id],
  );
  const [tab, setTab] = React.useState<Tab>("all");

  const tabs: Tab[] = ["all", "progress", "iep", "custom"];

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle", { learner: name })}</p>

      {/* tab strip */}
      <div className="mt-4 flex gap-6 border-b border-default">
        {tabs.map((tb) => (
          <button
            key={tb}
            type="button"
            onClick={() => setTab(tb)}
            aria-current={tab === tb ? "true" : undefined}
            className={cn(
              "-mb-px border-b-[2.5px] px-0.5 pb-3 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              tab === tb ? "border-primary text-primary" : "border-transparent text-muted-faint hover:text-muted",
            )}
          >
            {t(`tabs.${tb}`)}
          </button>
        ))}
      </div>

      {/* trust banner */}
      <div className="parent-hero mt-5 flex items-center gap-[18px] rounded-[18px] border border-[var(--parent-hero-border)] px-[22px] py-5">
        <span className="grid size-[52px] shrink-0 place-items-center rounded-[14px] bg-white shadow-[0_4px_12px_rgba(124,58,237,0.12)]">
          <ShieldCheck className="size-[26px] text-primary" aria-hidden />
        </span>
        <div>
          <div className="font-heading text-[17px] font-bold text-ink">{t("trustTitle")}</div>
          <p className="mt-0.5 text-[13.5px] leading-relaxed text-muted">{t("trustBody", { learner: name })}</p>
        </div>
      </div>

      {/* KPI strip — wired to mastery/iep/lessons */}
      <div className="mt-5 grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        <Kpi
          label={t("kpis.mastery")}
          value={mastery.data ? `${mastery.data.overallPct}%` : "—"}
          sub={mastery.data ? t("deltaPct", { pct: mastery.data.deltaPct }) : ""}
          valueClass="text-teal-600"
          subClass="text-emerald-500"
        />
        <Kpi
          label={t("kpis.lessons")}
          value={lessons.data ? String(lessons.data.length) : "—"}
          sub={lessons.data ? t("deltaCount", { count: lessons.data.length }) : ""}
          valueClass="text-primary"
          subClass="text-emerald-500"
        />
        <Kpi
          label={t("kpis.skills")}
          value={mastery.data ? String(mastery.data.skills.length) : "—"}
          sub={t("allTime")}
          valueClass="text-sky-500"
          subClass="text-muted-faint"
        />
        <Kpi
          label={t("kpis.supports")}
          value={iep.data ? t("supportsOn", { count: iep.data.acceptedAccommodations.length }) : "—"}
          sub={t("active")}
          valueClass="text-teal-600"
          subClass="text-muted-faint"
        />
      </div>

      {/* filter row (visual; non-interactive placeholders per design) */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 rounded-xl border border-default bg-card px-3.5 py-2.5 text-[13px] font-bold text-muted-strong">
          {t("filters.allTypes")} <ChevronDown className="size-3.5 text-muted-faint" aria-hidden />
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-default bg-card px-3.5 py-2.5 text-[13px] font-bold text-muted-strong">
          <Calendar className="size-3.5 text-muted-faint" aria-hidden /> {t("filters.last90")}
        </div>
        <div className="flex min-w-[180px] flex-1 items-center gap-2 rounded-xl border border-default bg-card px-3.5 py-2.5 text-[13px] text-muted-faint">
          <Search className="size-[15px]" aria-hidden /> {t("filters.search")}
        </div>
      </div>

      {/* report list with states */}
      <div className="mt-3.5">
        {reports.status === "loading" && <Loading label={tc("states.loading")} />}
        {reports.status === "error" && (
          <ErrorState
            title={t("errorTitle")}
            onRetry={reports.reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {reports.status === "success" && (reports.data?.length ?? 0) === 0 && (
          <EmptyState title={t("empty")} body={t("emptyBody", { learner: name })} variant="compact" />
        )}
        {reports.status === "success" && (reports.data?.length ?? 0) > 0 && (
          <ul className="flex flex-col gap-2.5">
            {reports.data!
              .filter((r) => tab === "all" || tabOf(r.type) === tab)
              .map((r) => {
                const { icon: Icon, tint } = TYPE_ICON[r.type];
                return (
                  <li
                    key={r.id}
                    className="flex items-center gap-4 rounded-[16px] border border-default bg-card px-[18px] py-4 shadow-card"
                  >
                    <span className={cn("grid size-[42px] shrink-0 place-items-center rounded-[11px]", tint)}>
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14.5px] font-extrabold text-ink">{r.title}</div>
                      <div className="text-[12.5px] text-muted">{t(`reportDesc.${r.type}`)}</div>
                      <span className="mt-1 inline-block rounded-pill bg-primary/10 px-2.5 py-0.5 text-[11px] font-extrabold text-primary-dark">
                        {t(`reportType.${r.type}`)}
                      </span>
                    </div>
                    <div className="hidden text-right sm:block">
                      <div className="text-[12.5px] font-bold text-muted-strong">{formatDate(r.generatedAt)}</div>
                      <div className="text-[11px] text-muted-faint">{t("generated")}</div>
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
                            generatedLabel: t("generated"),
                            masteryUnavailableLabel: t("pdf.masteryUnavailable"),
                            iepUnavailableLabel: t("pdf.iepUnavailable"),
                            mastery: mastery.data,
                            iep: iep.data,
                            lessons: lessons.data,
                          }),
                        )
                      }
                      className="shrink-0 rounded-[10px] border border-subtle bg-card px-[18px] py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {t("view")}
                    </button>
                  </li>
                );
              })}
          </ul>
        )}
      </div>

      {/* recent lessons, plain language */}
      <div className="mt-6 font-heading text-base font-bold text-ink">{t("plainTitle")}</div>
      <div className="mt-3 grid gap-3.5 md:grid-cols-2">
        <PlainCard title={t("plain1Title", { learner: name })} tag={t("plain1Tag")} body={t("plain1Body")} tagClass="bg-primary/10 text-primary-dark" />
        <PlainCard title={t("plain2Title")} tag={t("plain2Tag")} body={t("plain2Body")} tagClass="bg-teal-50 text-teal-700" />
      </div>

      {/* custom report CTA */}
      <div className="mt-5 flex flex-wrap items-center gap-3.5 rounded-[16px] border border-sky-200 bg-sky-50/60 px-[18px] py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-white">
          <Mail className="size-5 text-primary" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-extrabold text-slate-900">{t("customTitle")}</div>
          <div className="text-[12.5px] text-muted">{t("customBody")}</div>
        </div>
        <button
          type="button"
          onClick={() => api.requestReport(id, "custom").then(() => toast(t("requested")))}
          className="rounded-[11px] border border-primary-light/60 bg-card px-4 py-2.5 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("requestCustom")}
        </button>
      </div>
    </div>
  );
}

function Kpi({ label, value, sub, valueClass, subClass }: { label: string; value: string; sub: string; valueClass: string; subClass: string }) {
  return (
    <div className="rounded-[16px] border border-default bg-card p-4">
      <div className="text-xs font-extrabold text-muted">{label}</div>
      <div className={cn("mt-1 font-heading text-[26px] font-bold", valueClass)}>{value}</div>
      {sub && <div className={cn("text-[11.5px] font-bold", subClass)}>{sub}</div>}
    </div>
  );
}

function PlainCard({ title, tag, body, tagClass }: { title: string; tag: string; body: string; tagClass: string }) {
  return (
    <div className="rounded-[16px] border border-default bg-card p-[18px] shadow-card">
      <div className="flex items-start justify-between gap-2.5">
        <div className="text-sm font-extrabold leading-snug text-ink">{title}</div>
        <span className={cn("shrink-0 rounded-pill px-2.5 py-1 text-[11px] font-extrabold", tagClass)}>{tag}</span>
      </div>
      <p className="mt-2.5 text-[13px] leading-relaxed text-muted">{body}</p>
    </div>
  );
}
