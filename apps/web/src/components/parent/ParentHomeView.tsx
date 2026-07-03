"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  Shield,
  UserPlus,
  Flame,
  CheckCircle2,
  Clock,
  Award,
  Download,
  ClipboardCheck,
  BookCheck,
  TrendingUp,
  MessageSquare,
  Sparkles,
  Clock4,
  BarChart3,
  ChevronRight,
  Users,
  Calendar,
  FileBarChart,
  type LucideIcon,
} from "lucide-react";
import type {
  Learner,
  ActivityEvent,
  LearnerEngagement,
  MasteryMap,
  IEP,
  LessonRun,
  Recommendation,
  HomeworkAssignment,
} from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { weekdayNarrow, relativeTime } from "@/lib/time";
import { cn } from "@/lib/cn";
import { downloadPdf } from "@/lib/download";
import { Button } from "@/components/primitives/Button";
import { Skeleton } from "@/components/states/Skeleton";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useParentLearners } from "./ParentLearnerContext";

/* ------------------------------------------------------------------ */
/* Top-level: drives the learner-list states, then per-learner content */
/* ------------------------------------------------------------------ */
export function ParentHomeView({ parentName }: { parentName: string }) {
  const t = useTranslations("parent.home");
  const tc = useTranslations("common");
  const { status, activeLearner, reload } = useParentLearners();

  if (status === "loading") return <HomeSkeleton />;
  if (status === "error") {
    return (
      <ErrorState
        title={tc("states.errorTitle")}
        body={tc("states.errorBody")}
        retryLabel={tc("actions.tryAgain")}
        helpLabel={tc("actions.getHelp")}
        onRetry={reload}
      />
    );
  }
  if (!activeLearner) {
    return (
      <EmptyState
        title={t("emptyTitle")}
        body={t("emptyBody")}
        action={
          <Button leftIcon={<UserPlus className="size-[18px]" aria-hidden />} href="/onboarding/learner/new">
            {t("addFirstLearner")}
          </Button>
        }
      />
    );
  }
  return <ParentHomeContent key={activeLearner.id} parentName={parentName} learner={activeLearner} />;
}

/* ------------------------------------------------------------------ */
/* Per-learner content                                                 */
/* ------------------------------------------------------------------ */
function ParentHomeContent({ parentName, learner }: { parentName: string; learner: Learner }) {
  const t = useTranslations("parent.home");
  const tc = useTranslations("common");
  const id = learner.id;

  // One aggregated round-trip for the core dashboard (engagement + mastery +
  // lesson history); IEP and the live feed remain their own reads.
  const dash = useResult(() => api.getLearnerDashboard(id), [id]);
  const iep = useResult(() => api.getIEPForLearner(id), [id]);
  const feed = useResult(() => api.getActivityFeed(id), [id]);

  // Only the composite dashboard read is page-critical. The IEP read degrades to
  // a card-level state below — an unavailable IEP must never take down the whole
  // home (the AIVO-5XX-home failure class).
  const coreLoading = dash.status === "loading" || iep.status === "loading";
  const coreError = dash.status === "error";
  const reloadAll = () => {
    dash.reload();
    iep.reload();
    feed.reload();
  };

  if (coreLoading) return <HomeSkeleton />;
  if (coreError || !dash.data) {
    return (
      <ErrorState
        title={t("errorTitle", { learner: learner.firstName })}
        body={tc("states.errorBody")}
        retryLabel={tc("actions.tryAgain")}
        helpLabel={tc("actions.getHelp")}
        refText={tc("states.errorRef", { ref: "AIVO-5XX-home" })}
        onRetry={reloadAll}
      />
    );
  }

  const engagement = dash.data.engagement;
  const mastery = dash.data.mastery;
  const lessons = dash.data.lessonRuns;

  return (
    <div className="space-y-[22px]">
      <Hero parentName={parentName} learner={learner} engagement={engagement} />
      <GlanceMetrics engagement={engagement} mastery={mastery} />
      <TutorTimeCard learnerId={id} learnerName={learner.firstName} />
      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        {iep.status === "success" && iep.data ? (
          <IepCard learner={learner} iep={iep.data} mastery={mastery} />
        ) : (
          <IepUnavailableCard onRetry={iep.reload} />
        )}
        <LiveCard
          learner={learner}
          status={feed.status}
          events={feed.data}
          onRetry={feed.reload}
        />
      </div>
      <RecommendationsCard learnerId={id} />
      <HomeworkCard learnerId={id} />
      <DetailsGrid learner={learner} lessons={lessons ?? []} />
    </div>
  );
}

/* ----------------------- Weekly tutor time (Free) ------------------ */
/**
 * Free-plan weekly tutor-time meter: minutes used / remaining of the pooled
 * weekly allowance, the next reset date, the included tutors, and an upgrade
 * CTA. Backed by the REAL usage + entitlement reads:
 *   - unlimited plans (Pro/Premium/Enterprise) render nothing;
 *   - when usage is unavailable but the learner is known to be on Free, an
 *     honest "usage unavailable" hint renders instead of fabricated numbers.
 */
function TutorTimeCard({ learnerId, learnerName }: { learnerId: string; learnerName: string }) {
  const usage = useResult(() => api.getLearnerUsage(learnerId), [learnerId]);
  const ents = useResult(() => api.getLearnerEntitlements(learnerId), [learnerId]);

  // Still resolving — stay quiet (non-critical surface).
  if (usage.status === "loading") return null;

  const metered =
    usage.status === "success" &&
    usage.data?.usageLimited === true &&
    usage.data.weeklyLimitSeconds != null;
  const freeByEntitlements = ents.status === "success" && ents.data?.planId === "free";

  // Unlimited plan (or plan unknown AND usage unknown) — nothing to meter.
  if (!metered && !(usage.status === "error" && freeByEntitlements)) return null;

  const upgradeHref = `/parent/billing/upgrade?learnerId=${encodeURIComponent(learnerId)}`;

  // Included tutors from the entitlement snapshot (e.g. Sage — English
  // Language Arts, Nova — Mathematics on Free).
  const includedTutors: { key: string; label: string }[] = [];
  if (ents.status === "success" && ents.data) {
    const seen = new Set<string>();
    for (const s of ents.data.subjects) {
      if (!s.allowed || seen.has(s.tutorKey)) continue;
      seen.add(s.tutorKey);
      const tutorName = s.tutorKey.charAt(0).toUpperCase() + s.tutorKey.slice(1);
      includedTutors.push({ key: s.tutorKey, label: `${tutorName} — ${s.subjectName}` });
    }
  }

  const limitMins = metered ? Math.round((usage.data!.weeklyLimitSeconds ?? 0) / 60) : null;
  const usedMins = metered
    ? Math.round((usage.data!.usedSeconds + usage.data!.reservedSeconds) / 60)
    : null;
  const remainingMins =
    metered && usage.data!.remainingSeconds != null
      ? Math.max(0, Math.floor(usage.data!.remainingSeconds / 60))
      : null;
  const pct =
    limitMins && usedMins != null ? Math.min(100, Math.round((usedMins / limitMins) * 100)) : 0;
  const resetDate =
    metered && usage.data!.resetsAt ? new Date(usage.data!.resetsAt).toLocaleDateString() : null;

  return (
    <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
          <Clock4 className="size-[17px] text-primary" aria-hidden />
          Weekly tutor time
        </div>
        <Link
          href={upgradeHref}
          className="rounded-[10px] bg-primary px-3.5 py-2 text-[12.5px] font-extrabold text-white hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          Upgrade for unlimited time
        </Link>
      </div>

      {metered ? (
        <>
          <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
            <span className="font-bold text-ink">
              {usedMins} of {limitMins} min used this week
            </span>
            <span className="text-muted">
              {remainingMins != null ? `${remainingMins} min left` : ""}
              {resetDate ? ` · resets ${resetDate}` : ""}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-surface">
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
        </>
      ) : (
        // The learner is on Free but the usage ledger can't be read right now —
        // say so honestly instead of showing fabricated minutes.
        <p className="text-[13px] text-muted">
          {learnerName} is on the Free plan. Weekly usage isn&apos;t available right now — check back
          shortly.
        </p>
      )}

      {includedTutors.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">
            Included tutors
          </span>
          {includedTutors.map((t) => (
            <span
              key={t.key}
              className="rounded-pill border border-subtle bg-surface px-2.5 py-1 text-[12px] font-bold text-muted-strong"
            >
              {t.label}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------------------------- Homework ---------------------------- */
function HomeworkCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.home");
  const hw = useResult(() => api.listHomework(learnerId), [learnerId]);
  if (hw.status !== "success") return null; // non-critical: stay quiet otherwise
  const items: HomeworkAssignment[] = (hw.data ?? []).slice(0, 4);

  return (
    <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
          <BookCheck className="size-[17px] text-teal-600" aria-hidden />
          {t("homework")}
        </div>
        <Link
          href={`/parent/learners/${learnerId}/homework`}
          className="text-[13px] font-extrabold text-primary hover:underline"
        >
          {t("homeworkViewAll")} →
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="text-[13px] text-muted">{t("homeworkEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((h) => (
            <li key={h.id} className="flex justify-between gap-2.5 text-[13px]">
              <span className="font-semibold capitalize text-ink">{h.subject}</span>
              <span className="text-xs text-muted">{t("homeworkMeta", { count: h.problemCount })}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------- Recommendations ------------------------ */
function RecommendationsCard({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.home");
  const recs = useResult(() => api.listRecommendations(learnerId), [learnerId]);
  // Non-critical surface: stay quiet while loading and on error rather than
  // disrupting the dashboard.
  if (recs.status !== "success") return null;
  const pending = (recs.data ?? []).filter((r: Recommendation) => r.status === "pending");

  return (
    <section className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-2.5 flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
        <Sparkles className="size-[17px] text-primary" aria-hidden />
        {t("recommendations")}
      </div>
      {pending.length === 0 ? (
        <p className="text-[13px] text-muted">{t("recommendationsEmpty")}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {pending.map((r) => (
            <li key={r.id} className="rounded-xl border border-default bg-surface px-3.5 py-2.5">
              <div className="text-[13.5px] font-extrabold text-ink">{r.title}</div>
              <div className="mt-0.5 text-[13px] text-muted">{r.summary}</div>
              <div className="mt-1 text-xs font-semibold text-primary">
                {t("recommendationsProposed", { from: r.proposedChange.from, to: r.proposedChange.to })}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------- Hero ----------------------------- */
function Hero({
  parentName,
  learner,
  engagement,
}: {
  parentName: string;
  learner: Learner;
  engagement: LearnerEngagement;
}) {
  const t = useTranslations("parent.home");
  const { learners, activeLearner, setActiveLearnerId } = useParentLearners();

  return (
    <section className="parent-hero relative overflow-hidden rounded-3xl px-6 py-7 sm:px-8 sm:py-8">
      <div className="flex flex-wrap items-center justify-between gap-6">
        <div className="max-w-xl">
          <h1 className="font-heading text-[34px] font-bold leading-tight text-ink">
            {t("greeting", { name: parentName })}
          </h1>
          <div className="font-heading text-2xl font-bold text-[#6B5E52]">
            {t("subgreeting", { learner: learner.firstName })}
          </div>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">{t("subtitle")}</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              shape="rounded"
              href="/onboarding/pin-gate"
              leftIcon={<Shield className="size-[18px]" aria-hidden />}
            >
              {t("openLearning", { learner: learner.firstName })}
            </Button>
            <Button
              variant="secondary"
              shape="rounded"
              href="/onboarding/learner/new"
              leftIcon={<UserPlus className="size-[18px]" aria-hidden />}
            >
              {t("addLearner")}
            </Button>
          </div>
        </div>

        {/* snapshot */}
        <div className="w-[300px] rounded-[22px] border border-[var(--parent-hero-border)] bg-white/85 p-5 shadow-lg backdrop-blur">
          <div className="flex items-center gap-3">
            <img
              src={learner.avatarUrl ?? "/assets/avatar-noah.png"}
              alt=""
              className="size-12 shrink-0 rounded-full object-cover"
            />
            <div>
              <div className="text-[15px] font-extrabold text-ink">
                {learner.firstName} {learner.lastName}
              </div>
              <div className="text-[13px] text-muted">
                {t("ageGrade", { age: learner.age, grade: learner.gradeBand })}
              </div>
            </div>
          </div>
          <div className="mt-3.5 flex items-center gap-2 text-sm font-extrabold text-teal-600">
            <Flame className="size-[17px]" aria-hidden />
            {t("streak", { count: engagement.currentStreakDays })}
          </div>
          <div className="mt-3.5">
            <div className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-muted-faint">
              {t("thisWeek")}
            </div>
            <div className="mt-2 flex items-center justify-between">
              {engagement.week.map((d, i) => (
                <div key={i} className="flex flex-col items-center gap-1">
                  <span
                    className={cn(
                      "size-2.5 rounded-full",
                      d.active ? "bg-primary" : "bg-[var(--border-default)]",
                    )}
                  />
                  <span className="text-[10px] text-muted-faint">{weekdayNarrow(d.date)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* learner chips */}
      {learners.length > 0 && (
        <div className="mt-5 flex flex-wrap gap-2">
          {learners.map((l) => {
            const on = l.id === activeLearner?.id;
            return (
              <button
                key={l.id}
                type="button"
                aria-pressed={on}
                onClick={() => setActiveLearnerId(l.id)}
                className={cn(
                  "rounded-pill px-4 py-1.5 text-[13.5px] font-extrabold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  on
                    ? "bg-teal-600 text-white"
                    : "border border-default bg-white text-ink hover:bg-surface",
                )}
              >
                {l.firstName}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* --------------------------- Glance metrics ----------------------- */
function GlanceMetrics({
  engagement,
  mastery,
}: {
  engagement: LearnerEngagement;
  mastery: MasteryMap;
}) {
  const t = useTranslations("parent.home");
  const mastered = mastery.skills.filter((s) => s.level === "on_grade" || s.level === "advanced").length;

  const items: { key: string; value: string; icon: LucideIcon; tint: string }[] = [
    { key: "dayStreak", value: String(engagement.currentStreakDays), icon: Flame, tint: "bg-amber-50 text-amber-500" },
    { key: "lessonsToday", value: String(engagement.lessonsToday), icon: CheckCircle2, tint: "bg-primary/10 text-primary" },
    { key: "timeToday", value: t("minutes", { count: engagement.minutesToday }), icon: Clock, tint: "bg-sky-50 text-sky-500" },
    { key: "skillsMastered", value: String(mastered), icon: Award, tint: "bg-emerald-50 text-emerald-500" },
  ];

  return (
    <section>
      <h2 className="mb-3 text-xs font-extrabold uppercase tracking-[0.1em] text-muted-faint">
        {t("glance")}
      </h2>
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {items.map(({ key, value, icon: Icon, tint }) => (
          <div key={key} className="rounded-[18px] border border-default bg-card p-[18px] shadow-card">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-extrabold text-muted">{t(`metrics.${key}`)}</span>
              <span className={cn("grid size-7 place-items-center rounded-lg", tint)}>
                <Icon className="size-4" aria-hidden />
              </span>
            </div>
            <div className="font-heading text-[30px] font-bold leading-none text-ink">{value}</div>
            <div className="mt-1.5 text-xs leading-snug text-muted">{t(`metricDesc.${key}`)}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ------------------------------ IEP card -------------------------- */
const GOAL_BAR = ["bg-emerald-500", "bg-sky-500", "bg-violet-500"];
const GOAL_TEXT = ["text-emerald-500", "text-sky-500", "text-violet-500"];

/** Card-level degraded state when the IEP read fails — the rest of the home stays usable. */
function IepUnavailableCard({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("parent.home");
  const tc = useTranslations("common");
  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-3.5 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
        <span className="grid size-[30px] place-items-center rounded-[9px] bg-emerald-50">
          <ClipboardCheck className="size-[17px] text-emerald-500" aria-hidden />
        </span>
        {t("iepReports")}
      </div>
      <p className="text-[13px] text-muted">{t("iepUnavailableBody")}</p>
      <div className="mt-3">
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {tc("actions.tryAgain")}
        </Button>
      </div>
    </div>
  );
}

function IepCard({ learner, iep, mastery }: { learner: Learner; iep: IEP; mastery: MasteryMap }) {
  const t = useTranslations("parent.home");
  const lessonsDone = iep.goals.reduce((a, g) => a + g.sessionsDone, 0);
  const deltaStr = `${mastery.deltaPct >= 0 ? "↑" : "↓"} ${Math.abs(mastery.deltaPct)}%`;

  const downloadIep = () =>
    downloadPdf(
      `${learner.firstName.toLowerCase()}-iep-report.pdf`,
      `${learner.firstName} ${learner.lastName} — ${t("iepReports")}`,
      [
        `${t("iep.overallMastery")}: ${mastery.overallPct}%`,
        `${t("iep.lessonsDone")}: ${lessonsDone}`,
        `${t("iep.supports")}: ${iep.acceptedAccommodations.length}`,
        ...iep.goals.slice(0, 3).map((g) => `${g.title} — ${g.progressPct}%`),
      ],
    );

  const stats = [
    { label: t("iep.overallMastery"), value: `${mastery.overallPct}%`, sub: t("iep.delta30d", { delta: deltaStr }), subClass: "text-emerald-500", valueClass: "text-teal-600" },
    { label: t("iep.lessonsDone"), value: String(lessonsDone), sub: t("iep.active"), subClass: "text-muted", valueClass: "text-primary" },
    { label: t("iep.supports"), value: t("iep.supportsValue", { count: iep.acceptedAccommodations.length }), sub: t("iep.active"), subClass: "text-muted", valueClass: "text-teal-600" },
  ];

  return (
    <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-3.5 flex items-center justify-between">
        <div className="flex items-center gap-2.5 font-heading text-base font-bold text-ink">
          <span className="grid size-[30px] place-items-center rounded-[9px] bg-emerald-50">
            <ClipboardCheck className="size-[17px] text-emerald-500" aria-hidden />
          </span>
          {t("iepReports")}
        </div>
        <button
          type="button"
          onClick={downloadIep}
          className="flex items-center gap-1.5 rounded-xl border-[1.5px] border-primary-light/60 bg-card px-3.5 py-2 text-[13px] font-extrabold text-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <Download className="size-[15px]" aria-hidden />
          {t("downloadPdf")}
        </button>
      </div>

      <div className="mb-4 grid grid-cols-3 gap-2.5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border border-subtle bg-surface px-3 py-2.5">
            <div className="text-[11px] font-bold text-muted">{s.label}</div>
            <div className={cn("font-heading text-[21px] font-bold", s.valueClass)}>{s.value}</div>
            <div className={cn("text-[11px] font-bold", s.subClass)}>{s.sub}</div>
          </div>
        ))}
      </div>

      <div className="mb-3.5 flex flex-col gap-3">
        {iep.goals.slice(0, 3).map((g, i) => (
          <div key={g.id}>
            <div className="mb-1.5 flex justify-between text-[13px]">
              <span className="font-bold text-ink">{g.title}</span>
              <span className={cn("font-extrabold", GOAL_TEXT[i % 3])}>{g.progressPct}%</span>
            </div>
            <div className="h-[7px] overflow-hidden rounded-full bg-[#F1ECE2]">
              <div className={cn("h-full rounded-full", GOAL_BAR[i % 3])} style={{ width: `${g.progressPct}%` }} />
            </div>
          </div>
        ))}
      </div>

      <Link
        href={`/parent/learners/${learner.id}/iep`}
        className="text-[13px] font-extrabold text-primary hover:underline"
      >
        {t("viewFullIep")} →
      </Link>
    </div>
  );
}

/* ----------------------------- Live card -------------------------- */
const FEED_ICON: Record<ActivityEvent["kind"], { icon: LucideIcon; tint: string }> = {
  lesson: { icon: BookCheck, tint: "bg-emerald-50 text-emerald-500" },
  mastery: { icon: TrendingUp, tint: "bg-primary/10 text-primary" },
  message: { icon: MessageSquare, tint: "bg-sky-50 text-sky-500" },
  streak: { icon: Flame, tint: "bg-amber-50 text-amber-500" },
  iep: { icon: ClipboardCheck, tint: "bg-teal-50 text-teal-600" },
  tutor: { icon: Sparkles, tint: "bg-pink-50 text-pink-500" },
};

function LiveCard({
  learner,
  status,
  events,
  onRetry,
}: {
  learner: Learner;
  status: "loading" | "error" | "success";
  events?: ActivityEvent[];
  onRetry: () => void;
}) {
  const t = useTranslations("parent.home");
  const tc = useTranslations("common");

  return (
    <div className="flex flex-col rounded-[18px] border border-default bg-card p-5 shadow-card">
      <div className="mb-1 flex items-center justify-between">
        <div className="font-heading text-base font-bold text-ink">{t("liveUpdates")}</div>
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-emerald-500">
          <span className="size-2 animate-pulse-soft rounded-full bg-emerald-500" />
          {t("live")}
        </span>
      </div>
      <p className="mb-1.5 text-[12.5px] text-muted">{t("liveSubtitle", { learner: learner.firstName })}</p>

      <div className="flex-1">
        {status === "loading" && (
          <div className="space-y-3 pt-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-3">
                <div className="size-8 shrink-0 rounded-lg bg-surface" />
                <div className="flex-1 pt-1">
                  <Skeleton className="mb-1.5 w-4/5" />
                  <Skeleton className="h-2.5 w-1/4" />
                </div>
              </div>
            ))}
          </div>
        )}
        {status === "error" && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 text-[13px] font-extrabold text-primary hover:underline"
          >
            {tc("actions.tryAgain")}
          </button>
        )}
        {status === "success" && (events?.length ?? 0) === 0 && (
          <p className="pt-3 text-[13px] text-muted">{t("liveEmpty")}</p>
        )}
        {status === "success" &&
          events?.map((f) => {
            const { icon: Icon, tint } = FEED_ICON[f.kind];
            return (
              <div
                key={f.id}
                className="flex animate-slide-in-up items-start gap-3 border-b border-subtle py-3 last:border-0"
              >
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", tint)}>
                  <Icon className="size-[15px]" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold leading-snug text-ink">{f.text}</div>
                  <div className="mt-0.5 text-[11px] text-muted-faint">{relativeTime(f.occurredAt)}</div>
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );
}

/* ---------------------------- Details grid ------------------------ */
function DetailsGrid({ learner, lessons }: { learner: Learner; lessons: LessonRun[] }) {
  const t = useTranslations("parent.home");
  const next = lessons.find((l) => l.status === "ready") ?? lessons[0];

  const quick: { key: string; href: string; icon: LucideIcon }[] = [
    { key: "viewReports", href: "/parent/reports", icon: FileBarChart },
    { key: "schedule", href: "/parent/calendar", icon: Calendar },
    { key: "messageTeam", href: "/parent/messages", icon: MessageSquare },
    { key: "careTeam", href: `/parent/learners/${learner.id}/team`, icon: Users },
  ];

  return (
    <section className="grid gap-4 lg:grid-cols-3">
      {/* Next session */}
      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
          <Clock4 className="size-[17px] text-primary" aria-hidden />
          {t("nextSession")}
        </div>
        {next ? (
          <>
            <div className="mt-2 text-sm font-extrabold text-ink">{next.title}</div>
            <div className="text-[13px] text-muted">
              {t("nextSessionMeta", {
                tutor: next.tutorId.charAt(0).toUpperCase() + next.tutorId.slice(1),
                status: t("readyNow"),
              })}
            </div>
            <Link
              href="/onboarding/pin-gate"
              className="mt-2.5 inline-block text-[13px] font-extrabold text-primary hover:underline"
            >
              {t("continue")} →
            </Link>
          </>
        ) : (
          <p className="mt-2 text-[13px] text-muted">{t("noNextSession")}</p>
        )}
      </div>

      {/* Recent activity */}
      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-2.5 flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
          <BarChart3 className="size-[17px] text-sky-500" aria-hidden />
          {t("recentActivity")}
        </div>
        {lessons.length === 0 ? (
          <p className="text-[13px] text-muted">{t("noRecentActivity")}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {lessons.map((l) => (
              <li key={l.id} className="flex justify-between gap-2.5 text-[13px]">
                <span className="font-semibold text-ink">{l.title}</span>
                <span className="text-xs capitalize text-muted">{l.status.replace("_", " ")}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Quick actions */}
      <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
        <div className="mb-2.5 flex items-center gap-2.5 font-heading text-[15px] font-bold text-ink">
          <Shield className="size-[17px] text-primary" aria-hidden />
          {t("quickActions")}
        </div>
        <div className="flex flex-col gap-2">
          {quick.map(({ key, href, icon: Icon }) => (
            <Link
              key={key}
              href={href}
              className="flex items-center justify-between gap-2 rounded-xl border border-default bg-card px-3 py-2.5 text-[13px] font-extrabold text-ink hover:bg-surface"
            >
              <span className="flex items-center gap-2.5">
                <Icon className="size-4 text-muted" aria-hidden />
                {t(`qa.${key}`)}
              </span>
              <ChevronRight className="size-3.5 text-muted-faint" aria-hidden />
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------- Skeleton --------------------------- */
function HomeSkeleton() {
  return (
    <div className="space-y-[22px]" role="status" aria-busy="true">
      <div className="parent-hero rounded-3xl px-8 py-8">
        <Skeleton className="mb-3 h-8 w-56" />
        <Skeleton className="mb-2 h-6 w-72" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-[108px] rounded-[18px] border border-default bg-card shadow-card" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.45fr_1fr]">
        <div className="h-[280px] rounded-[18px] border border-default bg-card shadow-card" />
        <div className="h-[280px] rounded-[18px] border border-default bg-card shadow-card" />
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[150px] rounded-[18px] border border-default bg-card shadow-card" />
        ))}
      </div>
    </div>
  );
}
