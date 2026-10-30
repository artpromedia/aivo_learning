"use client";

/**
 * Adult-facing lesson session summary (design handoff specs/05).
 *
 * One payload, five audiences: the same SessionSummary renders for parent,
 * teacher, caregiver (view-only), therapist and district surfaces — this
 * component is the shared card. Adult styling (slate, no playful chrome);
 * shows evidence (time, hints, breaks, confidence, in-session estimates,
 * observations, next step, homework tie) without transcripts or clinical
 * labels — the payload is learner-safe by construction.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Star, Timer, Lightbulb, CloudSun, HeartHandshake } from "lucide-react";
import type { SessionSummary } from "@aivo/lesson-shell";
import { listLessonShellSummaries } from "@/lib/api/lesson-shell";
import { readContentProvenance } from "@/lib/lesson/source-label";
import { SourceLabel } from "@/components/lesson/SourceLabel";
import { cn } from "@/lib/cn";
import { independentEvidence } from "@/lib/lesson-shell/redteamD03/engagementRecord";

export function LessonShellSummaryCard({ summary }: { summary: SessionSummary }) {
  const t = useTranslations("parent.lessonSummary");
  const td03 = useTranslations("redteamD03.parent");
  const te = useTranslations("redteamD03Engagement");
  // Spec 4: audience-trimmed payloads (server-side RBAC) may lack graded
  // numbers and itemized observation strings — absent fields render nothing,
  // never NaN or a crash. Full payloads render exactly as before.
  const hasEstimate = typeof summary.masteryFrom === "number" && typeof summary.masteryTo === "number";
  const estimateFrom = hasEstimate ? Math.round(summary.masteryFrom) : 0;
  const estimateTo = hasEstimate ? Math.round(summary.masteryTo) : 0;
  const flagsUsed = summary.flagsUsed ?? [];
  const supportsActive = summary.supportsActive ?? [];
  const evidence = independentEvidence(summary);
  const proposed = summary as SessionSummary & {
    attempted?: unknown;
    nextReview?: unknown;
    scaffoldsUsed?: unknown;
  };
  const scaffolds = Array.isArray(proposed.scaffoldsUsed) &&
    proposed.scaffoldsUsed.every((item) =>
      item && typeof item.name === "string" && item.name.length > 0 &&
      typeof item.count === "number" && Number.isInteger(item.count) && item.count >= 0)
    ? proposed.scaffoldsUsed as Array<{ name: string; count: number }>
    : null;
  const scaffoldsCount = scaffolds?.reduce((total, item) => total + item.count, 0) ?? null;
  const supportsCount = typeof summary.hintsUsed === "number" && Number.isInteger(summary.hintsUsed) && summary.hintsUsed >= 0 && scaffoldsCount !== null
    ? summary.hintsUsed + scaffoldsCount
    : null;
  const scaffoldsLabel = scaffolds === null
    ? te("scaffoldsNotReported")
    : scaffolds.length === 0
      ? te("scaffoldsNone")
      : te("scaffoldsItems", { items: scaffolds.map((item) => `${item.name} × ${item.count}`).join(" · ") });
  const attempted = typeof proposed.attempted === "number" && Number.isInteger(proposed.attempted) && proposed.attempted >= 0
    ? proposed.attempted
    : null;
  const nextReview = proposed.nextReview && typeof proposed.nextReview === "object"
    ? proposed.nextReview as { at?: unknown; reason?: unknown }
    : null;
  const nextReviewDate = typeof nextReview?.at === "string" && isIsoDateTime(nextReview.at)
    ? new Date(nextReview.at).toLocaleDateString()
    : null;
  // Honest lesson source (ADR 0014, phase 9): the persisted serve provenance
  // when the summary payload carries it. Older summaries (or deployments that
  // haven't propagated provenance into summaries yet) have none — the label
  // simply doesn't render; nothing is guessed.
  const provenance = readContentProvenance(summary as unknown as Record<string, unknown>);

  return (
    <article className="rounded-[16px] border border-slate-200 bg-white p-5 shadow-sm">
      <header className="flex flex-wrap items-center gap-3">
        <span aria-hidden className="grid size-10 place-items-center rounded-[12px] bg-slate-100 text-xl">
          {tutorEmoji(summary.tutorSlug)}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-heading text-[16px] font-bold text-slate-900">
            {t("finished", { learner: summary.learner, lesson: summary.lesson, tutor: summary.tutorName })}
          </h3>
          <p className="text-[12.5px] text-slate-500">
            {[summary.subject, summary.skillCode, new Date(summary.date).toLocaleDateString()].filter(Boolean).join(" · ")}
          </p>
        </div>
        {summary.completed && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[12px] font-bold text-emerald-700">
            <CheckCircle2 className="size-3.5" aria-hidden /> {t("completedPill")}
          </span>
        )}
      </header>

      <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat icon={Timer} label={te("elapsedLessonTime")} value={String(summary.mins)} />
        <Stat icon={Lightbulb} label={t("statHints")} value={String(summary.hintsUsed)} />
        <Stat icon={CloudSun} label={t("statBreaks")} value={String(summary.breaks)} />
        {typeof summary.stars === "number" && <Stat icon={Star} label={t("statStars")} value={String(summary.stars)} />}
      </dl>

      <section data-testid="parent-activity-facts" className="mt-4 rounded-[12px] border border-slate-200 bg-slate-50 px-4 py-3">
        <h4 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-600">{td03("heading")}</h4>
        <p className="mt-1 text-[12.5px] text-slate-700">
          {summary.completed ? td03("attemptedFinished") : td03("attemptedStarted")}
        </p>
        <p className="mt-1 text-[12.5px] text-slate-700">
          {attempted === null ? te("attemptedNotReported") : te("attemptedCount", { count: attempted })}
        </p>
        <p className="mt-1 text-[12.5px] text-slate-700">
          {evidence.kind === "independent"
            ? td03("independent", { solo: evidence.solo, total: evidence.total })
            : evidence.kind === "supported_only"
              ? td03("supportedOnly", { supported: evidence.supported })
              : evidence.kind === "unscored"
                ? td03("unscored")
                : td03("notReported")}
        </p>
        <p className="mt-1 text-[12.5px] text-slate-700">
          {supportsCount === null
            ? te("supportsWithScaffoldsNotReported", { hints: summary.hintsUsed })
            : te("supportsCount", { count: supportsCount })}
        </p>
        <p className="mt-1 text-[12.5px] text-slate-700">{scaffoldsLabel}</p>
        <p className="mt-1 text-[12.5px] text-slate-700">{td03("breaks", { count: summary.breaks })}</p>
        <p className="mt-1 text-[12.5px] text-slate-700">
          {nextReviewDate
            ? te("nextReview", { date: nextReviewDate })
            : te("nextReviewNotProvided")}
        </p>
      </section>

      {hasEstimate && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-[12.5px] font-semibold text-slate-600">
            <span>{t("inSessionEstimate")}</span>
            <span>
              {estimateFrom}% → {estimateTo}%
            </span>
          </div>
          <div
            className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={estimateTo}
            aria-label={t("inSessionEstimate")}
            aria-valuetext={`${estimateFrom}% → ${estimateTo}%`}
          >
            <div className="relative h-full rounded-full bg-slate-500 motion-safe:transition-all motion-safe:duration-700" style={{ width: `${Math.min(100, estimateTo)}%` }}>
              <span
                aria-hidden
                className="absolute top-[-2px] h-3.5 w-0.5 bg-slate-400"
                style={{ left: `${estimateTo > 0 ? Math.min(99, (estimateFrom / Math.max(estimateTo, 1)) * 100) : 0}%` }}
              />
            </div>
          </div>
          <p className="mt-1.5 text-[11.5px] text-slate-500">{t("estimateDisclaimer")}</p>
        </div>
      )}
      {summary.independent && (
        <p className={cn("text-[12.5px] font-semibold text-slate-600", hasEstimate ? "mt-1.5" : "mt-4")}>
          {t("independentSplit", {
            solo: summary.independent.solo,
            supported: summary.independent.supported,
          })}
        </p>
      )}

      {flagsUsed.length > 0 && (
        <div className="mt-4">
          <h4 className="text-[12.5px] font-bold uppercase tracking-wide text-slate-500">{t("noticed")}</h4>
          <ul className="mt-1.5 space-y-1">
            {flagsUsed.map((flag) => (
              <li key={flag} className="flex items-start gap-2 text-[13.5px] text-slate-700">
                <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-slate-400" aria-hidden />
                {flag}
              </li>
            ))}
          </ul>
        </div>
      )}

      {(summary.confidence.start || summary.confidence.end) && (
        <p className="mt-3 text-[13px] text-slate-600">
          <HeartHandshake className="mr-1 inline size-3.5 text-slate-400" aria-hidden />
          {t("confidence", {
            start: summary.confidence.start ?? "—",
            end: summary.confidence.end ?? "—",
          })}
        </p>
      )}

      {provenance && (
        <div className="mt-4">
          <SourceLabel provenance={provenance} expanded />
        </div>
      )}

      {summary.nextUp && (
        <div className="mt-4 rounded-[12px] border border-violet-100 bg-violet-50 px-4 py-3">
          <div className="text-[12px] font-bold uppercase tracking-wide text-violet-700">{t("nextStep")}</div>
          <p className="mt-0.5 text-[13.5px] font-semibold text-violet-900">{summary.nextUp}</p>
        </div>
      )}
      {summary.homeworkTie && (
        <div className="mt-2 rounded-[12px] border border-teal-100 bg-teal-50 px-4 py-3">
          <div className="text-[12px] font-bold uppercase tracking-wide text-teal-700">{t("homeworkTie")}</div>
          <p className="mt-0.5 text-[13.5px] font-semibold text-teal-900">{summary.homeworkTie}</p>
        </div>
      )}
      {supportsActive.length > 0 && (
        <p className="mt-3 text-[12.5px] text-slate-500">
          {t("supportsActive")}: {supportsActive.join(" · ")}
        </p>
      )}

      {/* Pre-lesson explainer context (ADR 0017, design §23): one quiet row,
          never a score. Skip is explicitly framed as a fine choice; nothing
          here links watching to mastery. Absent fields render nothing. */}
      {summary.explainerOffered && (
        <div className="mt-3 rounded-[12px] bg-slate-50 px-4 py-2.5">
          <p className="text-[12.5px] text-slate-600">
            <span aria-hidden>▶ </span>
            {t(explainerOutcomeKey(summary.explainerOutcome))}
            {(summary.explainerSupports?.length ?? 0) > 0 && <> · {summary.explainerSupports!.join(" · ")}</>}
          </p>
          <p className="mt-0.5 text-[11.5px] text-slate-400">
            {summary.explainerOutcome === "skipped" ? t("explainerSkipNote") : t("explainerNote")}
          </p>
        </div>
      )}
    </article>
  );
}

function isIsoDateTime(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

function explainerOutcomeKey(outcome: SessionSummary["explainerOutcome"]): string {
  switch (outcome) {
    case "watched":
      return "explainerWatched";
    case "partial":
      return "explainerPartial";
    case "skipped":
      return "explainerSkipped";
    case "fallback":
      return "explainerFallback";
    case "unavailable":
      return "explainerUnavailable";
    default:
      return "explainerOffered";
  }
}

function Stat({ icon: Icon, label, value }: { icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>; label: string; value: string }) {
  return (
    <div className="rounded-[12px] bg-slate-50 px-3 py-2.5">
      <dt className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide text-slate-500">
        <Icon className="size-3.5" aria-hidden /> {label}
      </dt>
      <dd className="mt-0.5 font-heading text-[18px] font-bold text-slate-900">{value}</dd>
    </div>
  );
}

const TUTOR_EMOJI: Record<string, string> = {
  nova: "🔢", sage: "📚", spark: "🔬", chrono: "🏛️", pixel: "💻", echo: "🗣️", harmony: "💜",
  atlas: "🌍", cadence: "🎵", vigor: "🏃", lingua: "🌐", forge: "⚙️", compass: "🧭", muse: "🎨",
};
function tutorEmoji(slug: string): string {
  return TUTOR_EMOJI[slug] ?? "⭐";
}

/**
 * Recent lesson summaries section for adult session views. Fetches through
 * the shared lesson-shell client (learning-svc → in-process fallback).
 *
 * `sessionHref` (optional) links each card to a per-session review page —
 * the parent surface passes its /parent/learners/:id/sessions/:sessionId
 * route (Design: AIVO Parent Educator Review spec §1); other audiences omit
 * it and render exactly as before.
 */
export function LessonShellSummariesSection({
  learnerId,
  className,
  sessionHref,
}: {
  learnerId: string;
  className?: string;
  sessionHref?: (sessionId: string) => string;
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

  // No summaries yet is a normal state (new learner) — render nothing rather
  // than an empty shout; failures also stay quiet here because the page has
  // its own primary content and this section is additive.
  if (failed || !rows || rows.length === 0) return null;

  return (
    <section className={cn("mt-8", className)} aria-label={t("sectionTitle")}>
      <h2 className="font-heading text-[20px] font-bold text-ink">{t("sectionTitle")}</h2>
      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        {rows.slice(0, 4).map((row) => (
          <div key={row.sessionId}>
            <LessonShellSummaryCard summary={row.summary} />
            {sessionHref && (
              <a
                href={sessionHref(row.sessionId)}
                className="mt-2 inline-flex min-h-11 items-center gap-1 px-1 text-[13px] font-extrabold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {t("viewSession")} →
              </a>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
