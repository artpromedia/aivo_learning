"use client";

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { UserPlus, Sparkles } from "lucide-react";
import type { Learner } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { learnerGradeText, unknownPlacementText } from "@/lib/family/learner-placement-text";
import { Button } from "@/components/primitives/Button";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { firstReadError } from "@/components/states/ReadAccess";
import { PartialDataState } from "@/components/home/HomeBits";
import { EmptyState } from "@/components/states/EmptyState";
import { useParentLearners } from "../ParentLearnerContext";

const AVATAR: Record<string, string> = {
  liam: "/assets/avatar-noah.png",
  maya: "/assets/avatar-maya.png",
};
const avatarFor = (l: Learner) => l.avatarUrl ?? AVATAR[l.id] ?? "/assets/cloud-coach/icon.svg";

export function LearnersView() {
  const t = useTranslations("parent.learners");
  const tc = useTranslations("common");
  const { status, errorCode, learners, reload } = useParentLearners();

  return (
    <div>
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-default pb-5">
        <div>
          <h1 className="font-heading text-2xl font-bold text-ink">{t("title")}</h1>
          <p className="mt-1 text-base text-muted">{t("subtitle")}</p>
        </div>
        {status === "success" && learners.length > 0 && (
          <Button href="/onboarding/learner/new" shape="rounded" leftIcon={<UserPlus className="size-4" aria-hidden />}>
            {t("addLearner")}
          </Button>
        )}
      </header>

      <div className="mt-5">
        {status === "loading" && <Loading label={tc("states.loading")} />}
        {status === "error" && (
          <ErrorState
            title={t("errorTitle")}
            code={errorCode}
            onRetry={reload}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
        )}
        {status === "success" && learners.length === 0 && (
          <EmptyState
            title={t("empty")}
            body={t("emptyBody")}
            action={
              <Button href="/onboarding/learner/new" leftIcon={<UserPlus className="size-[18px]" aria-hidden />}>
                {t("addLearner")}
              </Button>
            }
          />
        )}
        {status === "success" && learners.length > 0 && (
          <div className="grid items-start gap-4 xl:grid-cols-2">
            {learners.map((l) => (
              <LearnerCard key={l.id} learner={l} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function LearnerCard({ learner }: { learner: Learner }) {
  const t = useTranslations("parent.learners");
  const tMeta = useTranslations("mobile.components.learnerMeta");
  const setup = learner.status === "setup_needed";
  // D12: an unknown status (no service answered for setup) gets no badge.
  const showStatus = learner.status !== "unknown";

  return (
    <div className="rounded-lg border border-default bg-card p-[22px] shadow-none">
      <div className="mb-4 flex items-center gap-4">
        <img src={avatarFor(learner)} alt="" className="size-[58px] shrink-0 rounded-full object-cover" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-heading text-lg font-bold text-ink">
              {learner.firstName} {learner.lastName}
            </span>
            {showStatus && (
              <span
                data-testid="learner-status-badge"
                className={cn(
                  "rounded-sm px-2.5 py-1 text-xs font-extrabold",
                  setup ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700",
                )}
              >
                {setup ? t("assessmentNeeded") : t("activeLearning")}
              </span>
            )}
          </div>
          <div className="mt-0.5 text-sm text-muted">
            {/* An unknown age or grade is said as unknown, never as "Age 0"; a
                known band is worded through the grade vocabulary, never "3-5". */}
            {unknownPlacementText(tMeta, learner) ??
              t("ageGrade", { age: learner.age, grade: learnerGradeText(tMeta, learner) ?? "" })}
            {" · "}
            {setup ? t("setupInProgress") : t("streak", { count: learner.streakDays })}
          </div>
        </div>
      </div>

      {setup ? (
        <>
          <div className="mb-4 flex items-center gap-3 rounded-card border border-action/20 bg-action/5 px-4 py-3.5">
            <Sparkles className="size-[18px] shrink-0 text-action" aria-hidden />
            <div className="flex-1 text-sm font-semibold text-action">
              {t("finishAssessment", { learner: learner.firstName })}
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button href={`/onboarding/assessment?learnerId=${encodeURIComponent(learner.id)}`} shape="rounded" size="sm">
              {t("startAssessment")} →
            </Button>
            <Button href={`/parent/learners/${learner.id}/team`} variant="ghost" shape="rounded" size="sm">
              {t("careTeam")}
            </Button>
          </div>
        </>
      ) : (
        <>
          <LearnerStats learner={learner} />
          <div className="flex flex-wrap gap-2.5">
            <Button href={`/parent/learners/${learner.id}`} shape="rounded" size="sm">
              {t("openLearning")}
            </Button>
            <Button href={`/onboarding/assessment?learnerId=${encodeURIComponent(learner.id)}`} variant="ghost" shape="rounded" size="sm">
              {t("assessment")}
            </Button>
            <Button href={`/parent/learners/${learner.id}/iep`} variant="ghost" shape="rounded" size="sm">
              {t("goalsIep")}
            </Button>
            <Button href={`/parent/learners/${learner.id}/progress`} variant="ghost" shape="rounded" size="sm">
              {t("progress")}
            </Button>
            <Button href={`/parent/learners/${learner.id}/team`} variant="ghost" shape="rounded" size="sm">
              {t("careTeam")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function LearnerStats({ learner }: { learner: Learner }) {
  const t = useTranslations("parent.learners");
  const tc = useTranslations("common");
  const tData = useTranslations("states.data");
  const mastery = useResult(() => api.getMasteryMap(learner.id), [learner.id]);
  const iep = useResult(() => api.getIEPForLearner(learner.id), [learner.id]);
  const team = useResult(() => api.listTeamMembers(learner.id), [learner.id]);

  const failed = [mastery, iep, team].filter((read) =>
    read.status === "error" || (read.status === "success" && (!read.data || (read === iep && iep.data?.degraded))),
  );
  const plan = iep.data?.degraded ? undefined : iep.data;
  const cards = [
    { label: t("stats.mastery"), read: mastery, value: mastery.data && `${mastery.data.overallPct}%`, c: "text-teal-700" },
    { label: t("stats.goals"), read: iep, value: plan?.goals.length, c: "text-action" },
    { label: t("stats.supports"), read: iep, value: plan?.acceptedAccommodations.length, c: "text-teal-700" },
    { label: t("stats.team"), read: team, value: team.data?.length, c: "text-sky-700" },
  ];

  return (
    <div className="mb-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      {cards.map((s) => (
        <div key={s.label} className="rounded-md border border-subtle bg-surface px-3 py-2.5">
          <div className="text-xs font-bold text-muted">{s.label}</div>
          {failed.includes(s.read) ? (
            <div className="break-words text-sm font-bold text-muted">{tData("unavailable")}</div>
          ) : (
            <div className={cn("font-heading text-lg font-bold", s.c)}>{s.value ?? "—"}</div>
          )}
        </div>
      ))}
      {failed.length > 0 && (
        <PartialDataState className="col-span-full" message={tc("states.errorBody")} code={firstReadError(...failed.map((read) => read.error?.code))} onRetry={() => failed.forEach((read) => read.reload())} />
      )}
    </div>
  );
}
