"use client";

/**
 * Spec 4 — the therapist "gentle" rendering of recent session summaries
 * (specs/05 §1: therapist audience = gentle roll-up only; graded academics
 * summarized, never itemized).
 *
 * The trim is enforced SERVER-SIDE (projectSummaryForAudience in both
 * summary read paths) — this component simply renders the reduced payload
 * honestly: time, hints, breaks, confidence check-ins, supports, per-session
 * scaffold counts and the independent-vs-supported split. It never reaches
 * for mastery numbers, stars, or itemized observations, and renders nothing
 * for absent fields — no placeholder, no fabricated zero.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { CloudSun, HeartHandshake, Lightbulb, Timer } from "lucide-react";
import type { SessionSummary } from "@aivo/lesson-shell";
import { listLessonShellSummaries } from "@/lib/api/lesson-shell";
import { cn } from "@/lib/cn";

export function GentleLessonShellSummariesSection({
  learnerId,
  className,
}: {
  learnerId: string;
  className?: string;
}) {
  const t = useTranslations("parent.lessonSummary");
  const [rows, setRows] = React.useState<Array<{ sessionId: string; summary: SessionSummary }> | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    setRows(null);
    setFailed(false);
    void listLessonShellSummaries(learnerId).then((res) => {
      if (cancelled) return;
      if (res.status === "success" && Array.isArray(res.data)) setRows(res.data);
      else setFailed(true);
    });
    return () => {
      cancelled = true;
    };
  }, [learnerId]);

  // No summaries yet is a normal state — render nothing rather than an empty
  // shout; failures also stay quiet because this section is additive.
  if (failed || !rows || rows.length === 0) return null;

  return (
    <section className={cn("mt-8", className)} aria-label={t("sectionTitle")}>
      <h2 className="font-heading text-[20px] font-bold text-ink">{t("sectionTitle")}</h2>
      <p className="mt-1 text-[12.5px] text-muted">{t("gentleNote")}</p>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        {rows.slice(0, 4).map((row) => (
          <GentleSummaryCard key={row.sessionId} summary={row.summary} />
        ))}
      </div>
    </section>
  );
}

function GentleSummaryCard({ summary }: { summary: SessionSummary }) {
  const t = useTranslations("parent.lessonSummary");
  const tr = useTranslations("parent.sessionReview");
  const dateMs = Date.parse(summary.date ?? "");
  const supports = summary.supportsActive ?? [];
  const scaffolds = summary.scaffoldsUsed ?? [];
  return (
    <article className="rounded-[16px] border border-slate-200 bg-white p-5 shadow-sm">
      <header>
        <h3 className="font-heading text-[15px] font-bold text-slate-900">
          {summary.learner && summary.lesson && summary.tutorName
            ? t("finished", { learner: summary.learner, lesson: summary.lesson, tutor: summary.tutorName })
            : summary.lesson}
        </h3>
        <p className="text-[12.5px] text-slate-500">
          {[summary.subject, Number.isFinite(dateMs) ? new Date(dateMs).toLocaleDateString() : null]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </header>

      <dl className="mt-3 grid grid-cols-3 gap-2">
        <GentleStat icon={Timer} label={t("statMinutes")} value={summary.mins} />
        <GentleStat icon={Lightbulb} label={t("statHints")} value={summary.hintsUsed} />
        <GentleStat icon={CloudSun} label={t("statBreaks")} value={summary.breaks} />
      </dl>

      {(summary.confidence?.start || summary.confidence?.end) && (
        <p className="mt-3 text-[13px] text-slate-600">
          <HeartHandshake className="mr-1 inline size-3.5 text-slate-400" aria-hidden />
          {t("confidence", {
            start: summary.confidence.start ?? "—",
            end: summary.confidence.end ?? "—",
          })}
        </p>
      )}

      {scaffolds.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {scaffolds.map((scaffold) => (
            <li key={scaffold.name} className="rounded-full bg-slate-100 px-2.5 py-1 text-[12px] font-bold text-slate-600">
              {gentleScaffoldLabel(tr, scaffold.name)} × {scaffold.count}
            </li>
          ))}
        </ul>
      )}

      {summary.independent && (
        <p className="mt-3 text-[12.5px] text-slate-600">
          {tr("independentSolo")}: {summary.independent.solo} · {tr("independentSupported")}: {summary.independent.supported}
        </p>
      )}

      {supports.length > 0 && (
        <p className="mt-3 text-[12.5px] text-slate-500">
          {t("supportsActive")}: {supports.join(" · ")}
        </p>
      )}
    </article>
  );
}

function gentleScaffoldLabel(tr: (key: string) => string, name: string): string {
  switch (name) {
    case "hint":
      return tr("scaffoldHint");
    case "solve_together":
      return tr("scaffoldSolveTogether");
    case "retaught_another_way":
      return tr("scaffoldReteach");
    default:
      return name;
  }
}

function GentleStat({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  value: number | undefined;
}) {
  if (typeof value !== "number") return null;
  return (
    <div className="rounded-[12px] bg-slate-50 px-3 py-2.5">
      <dt className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-500">
        <Icon className="size-3.5" aria-hidden /> {label}
      </dt>
      <dd className="mt-0.5 font-heading text-[18px] font-bold text-slate-900">{value}</dd>
    </div>
  );
}
