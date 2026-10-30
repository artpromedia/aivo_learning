"use client";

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
import { RecommendationApprovalsCard } from "@/components/parent/RecommendationApprovalsCard";
import { AdaptationExplainabilityCard } from "@/components/parent/AdaptationExplainabilityCard";
import { LevelVsGradeStrip } from "@/components/parent/LevelVsGradeStrip";
import { OversightPanel } from "@/components/oversight/OversightPanel";
import { GuardianParticipationCard } from "@/components/measurement/GuardianParticipationCard";
import { LearnerSupportCasesCard } from "@/components/shared/LearnerSupportCasesCard";

export default function OverviewTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.overview");
  const tContinuity = useTranslations("continuity");
  const tc = useTranslations("common");

  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const mastery = useResult(() => api.getMasteryMap(learnerId), [learnerId]);
  const iep = useResult(() => api.getIEPForLearner(learnerId), [learnerId]);
  const lessons = useResult(() => api.listLessonRuns(learnerId), [learnerId]);
  const team = useResult(() => api.listTeamMembers(learnerId), [learnerId]);
  const brain = useResult(() => api.getBrainProfile(learnerId), [learnerId]);

  // mastery + IEP are the page-critical reads; the learner name and the brain
  // card degrade gracefully (a learner without an approved brain profile is a
  // normal setup state, not an error).
  const all = [learner, mastery, iep, lessons, team, brain];
  if (all.some((r) => r.status === "loading")) return <Loading label={tc("states.loading")} />;
  if (mastery.status === "error" || iep.status === "error" || !mastery.data || !iep.data) {
    return <ErrorState onRetry={() => all.forEach((r) => r.reload())} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }

  const name = learner.data?.firstName ?? tc("aLearner");
  const brainProfile = brain.status === "success" ? brain.data : undefined;
  const superpowers = (brainProfile?.superpowers ?? []).slice(0, 3);
  const motivators = (brainProfile?.motivators ?? []).slice(0, 4);

  const kpis = [
    { label: t("overallMastery"), value: `${mastery.data.overallPct}%`, cls: "text-teal-600" },
    { label: t("activeGoals"), value: String(iep.data.goals.length), cls: "text-primary" },
    { label: t("lessons30d"), value: String(lessons.data?.length ?? 0), cls: "text-sky-500" },
    { label: t("careTeam"), value: String(team.data?.length ?? 0), cls: "text-blue-600" },
  ];

  return (
    <div className="space-y-4">
      <LevelVsGradeStrip learnerId={learnerId} name={name} recommendationsHref="#recommendations" />
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl border border-default bg-card p-4">
            <div className="text-xs font-extrabold text-muted">{k.label}</div>
            <div className={`mt-1 font-heading text-[26px] font-bold ${k.cls}`}>{k.value}</div>
          </div>
        ))}
      </div>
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
        className="flex min-h-11 items-center gap-3 rounded-2xl border border-default bg-card px-4 py-3 text-[13.5px] font-extrabold text-ink-2 shadow-card hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <NotebookPen className="size-[17px] shrink-0 text-primary" aria-hidden />
        <span className="flex-1">{t("tutorMemoriesLink")}</span>
        <ChevronRight className="size-4 shrink-0 text-muted-faint" aria-hidden />
      </Link>
      <Link
        href={`/parent/learners/${learnerId}/continuity`}
        className="flex min-h-11 items-center gap-3 rounded-2xl border border-default bg-card px-4 py-3 text-[13.5px] font-extrabold text-ink-2 shadow-card hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="flex-1">{tContinuity("overview.entryLink")}</span>
        <ChevronRight className="size-4 shrink-0 text-muted-faint" aria-hidden />
      </Link>
      {/* Why lessons look the way they do: per-subject progress toward the
          enrolled grade + persisted adaptation decisions (learning-svc).
          Renders nothing when the service isn't wired in this topology. */}
      <OversightPanel learnerId={learnerId} />
      <AdaptationExplainabilityCard learnerId={learnerId} />
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-[18px] border border-[var(--parent-hero-border)] bg-gradient-to-br from-brand-wash to-[#FBF4EA] p-[22px]">
          {brainProfile ? (
            <>
              <div className="mb-1.5 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
                <Sparkles className="size-[19px] text-primary" aria-hidden />
                {t("persona", { persona: brainProfile.tutorPersona })}
              </div>
              {motivators.length > 0 && (
                <div className="mb-3.5">
                  <div className="mb-1.5 text-xs font-extrabold uppercase tracking-wide text-muted">{t("motivatedBy", { name })}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {motivators.map((m) => (
                      <span key={m} className="rounded-full bg-primary/10 px-2.5 py-1 text-[12px] font-extrabold text-primary-dark">{m}</span>
                    ))}
                  </div>
                </div>
              )}
              <Link href={`/parent/learners/${learnerId}/brain-profile`} className="inline-block rounded-[11px] border border-primary-light/60 bg-card px-4 py-2 text-[13px] font-extrabold text-primary hover:bg-primary/5">
                {t("viewBrain")}
              </Link>
            </>
          ) : (
            <>
              <div className="mb-1.5 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
                <Sparkles className="size-[19px] text-primary" aria-hidden />
                {t("brainNotReadyTitle")}
              </div>
              <p className="mb-3.5 text-[13.5px] leading-relaxed text-muted">
                {t("brainNotReadyBody", { name })}
              </p>
              <Link href={`/parent/learners/${learnerId}/brain-profile`} className="inline-block rounded-[11px] border border-primary-light/60 bg-card px-4 py-2 text-[13px] font-extrabold text-primary hover:bg-primary/5">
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
                <div key={s} className="flex items-center gap-2.5 text-[13.5px] font-semibold text-ink-2">
                  <CheckCircle2 className="size-[17px] shrink-0 text-emerald-500" aria-hidden />
                  {s}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-muted">{t("wellEmpty", { name })}</p>
          )}
        </Card>
      </div>
    </div>
  );
}
