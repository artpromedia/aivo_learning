"use client";

import { ParentPageSurface } from "@/components/parent/ParentPageSurface";
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Sparkles, CheckCircle2, NotebookPen, ChevronRight } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { firstReadError } from "@/components/states/ReadAccess";
import { PartialDataState } from "@/components/home/HomeBits";
import { RecommendationApprovalsCard } from "@/components/parent/RecommendationApprovalsCard";
import { AdaptationExplainabilityCard } from "@/components/parent/AdaptationExplainabilityCard";
import { LevelVsGradeStrip } from "@/components/parent/LevelVsGradeStrip";
import { OversightPanel } from "@/components/oversight/OversightPanel";
import { GuardianParticipationCard } from "@/components/measurement/GuardianParticipationCard";
import { LearnerSupportCasesCard } from "@/components/shared/LearnerSupportCasesCard";
import { KParentProgressMount } from "@/components/parent/KParentProgressMount";

export default function OverviewTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.overview");
  const tData = useTranslations("states.data");
  const tProgress = useTranslations("progress.align");
  const tContinuity = useTranslations("continuity");
  const tc = useTranslations("common");
  const profile = useTranslations("auth.profile");

  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const mastery = useResult(() => api.getMasteryMap(learnerId), [learnerId]);
  const iep = useResult(() => api.getIEPForLearner(learnerId), [learnerId]);
  const lessons = useResult(() => api.listLessonRuns(learnerId), [learnerId]);
  const team = useResult(() => api.listTeamMembers(learnerId), [learnerId]);
  const brain = useResult(() => api.getBrainProfile(learnerId), [learnerId]);

  // Mastery and IEP remain page-critical. Other sources can fail independently.
  const signInId = learner.status === "success" && learner.data?.id === learnerId ? (
    <p className="mt-2 text-sm text-muted">{profile("learnerIdLabel")} <code className="select-all break-all">{learnerId}</code></p>
  ) : null;
  const all = [learner, mastery, iep, lessons, team, brain];
  if (all.some((r) => r.status === "loading")) return <ParentPageSurface><Loading label={tc("states.loading")} /></ParentPageSurface>;
  if (mastery.status === "error" || iep.status === "error" || !mastery.data || !iep.data) {
    return <ParentPageSurface>{signInId}<ErrorState code={firstReadError(...all.map((read) => read.error?.code))} onRetry={() => all.forEach((r) => r.reload())} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} /></ParentPageSurface>;
  }

  const name = learner.data?.firstName ?? tc("aLearner");
  const brainProfile = brain.status === "success" ? brain.data : undefined;
  const superpowers = (brainProfile?.superpowers ?? []).slice(0, 3);
  const motivators = (brainProfile?.motivators ?? []).slice(0, 4);

  // A successful empty list has a count of zero. An unavailable list has no count.
  const failed = [lessons, team].filter((read) => read.status === "error" || !read.data);
  const retryPartial = () => {
    failed.forEach((read) => read.reload());
    if (learner.status === "error") learner.reload();
    if (iep.data?.degraded) iep.reload();
  };
  const kpis = [
    { label: t("overallMastery"), value: `${mastery.data.overallPct}%`, cls: "text-teal-700" },
    { label: t("activeGoals"), value: iep.data.degraded ? undefined : iep.data.goals.length, cls: "text-action" },
    { label: tProgress("colLessons"), value: lessons.status === "success" ? lessons.data?.length : undefined, cls: "text-sky-700" },
    { label: t("careTeam"), value: team.status === "success" ? team.data?.length : undefined, cls: "text-blue-600" },
  ];

  return (
    <ParentPageSurface><div className="space-y-5">
      <header className="border-b border-default pb-5">
        <h1 className="font-heading text-3xl font-bold text-ink">{t("title", { name })}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{t("purpose")}</p>
        {signInId}
      </header>
      <LevelVsGradeStrip learnerId={learnerId} name={name} recommendationsHref="#recommendations" />
      {brainProfile?.readingMasteryRecheck?.status === "pending" && (
        <div
          role="status"
          data-testid="reading-mastery-recheck-notice"
          className="rounded-card border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <div className="font-heading font-bold">{t("readingRecheckTitle")}</div>
          <p className="mt-1 text-xs leading-relaxed text-amber-900">{t("readingRecheckBody")}</p>
        </div>
      )}
      {/* K4: Kindergarten progress — renders only for a K learner (placement measuredBand === "K"). */}
      <KParentProgressMount learnerId={learnerId} learnerName={name} />
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-card border border-default bg-card p-4">
            <div className="text-xs font-extrabold text-muted">{k.label}</div>
            <div className={k.value === undefined ? "mt-1 break-words text-sm font-bold text-muted" : `mt-1 font-heading text-2xl font-bold ${k.cls}`}>
              {k.value ?? tData("unavailable")}
            </div>
          </div>
        ))}
      </div>
      {(failed.length > 0 || learner.status === "error" || iep.data.degraded) && (
        <PartialDataState message={tc("states.errorBody")} code={firstReadError(learner.error?.code, ...failed.map((read) => read.error?.code))} onRetry={retryPartial} />
      )}
      {/* Parent-approval-gated adaptive-learning candidates (recommendation-svc).
          Renders nothing when the service isn't wired in this topology. */}
      <div id="recommendations" className="scroll-mt-4">
        <RecommendationApprovalsCard learnerId={learnerId} />
      </div>
      <GuardianParticipationCard learnerId={learnerId} />
      <LearnerSupportCasesCard learnerId={learnerId} />
      {/* Quiet entry to the tutor-memories review surface (Design: AIVO
          Parent Educator Review spec §1) — the page itself explains and
          honestly empties when the service isn't wired. */}
      <Link
        href={`/parent/learners/${learnerId}/memories`}
        className="flex min-h-11 items-center gap-3 rounded-card border border-default bg-card px-4 py-3 text-sm font-extrabold text-ink-2 shadow-none hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
      >
        <NotebookPen className="size-[17px] shrink-0 text-action" aria-hidden />
        <span className="flex-1">{t("tutorMemoriesLink")}</span>
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
      </Link>
      <Link
        href={`/parent/learners/${learnerId}/continuity`}
        className="flex min-h-11 items-center gap-3 rounded-card border border-default bg-card px-4 py-3 text-sm font-extrabold text-ink-2 shadow-none hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action"
      >
        <span className="flex-1">{tContinuity("overview.entryLink")}</span>
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
      </Link>
      {/* Why lessons look the way they do: per-subject progress toward the
          enrolled grade + persisted adaptation decisions (learning-svc).
          Renders nothing when the service isn't wired in this topology. */}
      <OversightPanel learnerId={learnerId} />
      <AdaptationExplainabilityCard learnerId={learnerId} />
      {brain.status === "error" ? (
        <ErrorState code={brain.error?.code} onRetry={brain.reload} />
      ) : (
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-lg border border-action/20 bg-action/5 p-5">
          {brainProfile ? (
            <>
              <div className="mb-1.5 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
                <Sparkles className="size-[19px] text-action" aria-hidden />
                {t("persona", { persona: brainProfile.tutorPersona })}
              </div>
              {motivators.length > 0 && (
                <div className="mb-3.5">
                  <div className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-muted">{t("motivatedBy", { name })}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {motivators.map((m) => (
                      <span key={m} className="rounded-sm bg-action/10 px-2.5 py-1 text-xs font-extrabold text-action">{m}</span>
                    ))}
                  </div>
                </div>
              )}
              <Link href={`/parent/learners/${learnerId}/brain-profile`} className="inline-block rounded-md border border-action/60 bg-card px-4 py-2 text-sm font-extrabold text-action hover:bg-action/5">
                {t("viewBrain")}
              </Link>
            </>
          ) : (
            <>
              <div className="mb-1.5 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
                <Sparkles className="size-[19px] text-action" aria-hidden />
                {t("brainNotReadyTitle")}
              </div>
              <p className="mb-3.5 text-sm leading-relaxed text-muted">
                {t("brainNotReadyBody", { name })}
              </p>
              <Link href={`/parent/learners/${learnerId}/brain-profile`} className="inline-block rounded-md border border-action/60 bg-card px-4 py-2 text-sm font-extrabold text-action hover:bg-action/5">
                {t("viewBrain")}
              </Link>
            </>
          )}
        </div>
        <Card>
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("workingWell")}</div>
          {superpowers.length > 0 ? (
            <div className="flex flex-col gap-2.5">
              {superpowers.map((s) => (
                <div key={s} className="flex items-center gap-2.5 text-sm font-semibold text-ink-2">
                  <CheckCircle2 className="size-[17px] shrink-0 text-emerald-700" aria-hidden />
                  {s}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted">{t("wellEmpty", { name })}</p>
          )}
        </Card>
      </div>
      )}
    </div></ParentPageSurface>
  );
}
