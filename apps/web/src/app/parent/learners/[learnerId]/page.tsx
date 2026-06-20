"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Sparkles, CheckCircle2 } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";

export default function OverviewTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.overview");
  const tc = useTranslations("common");

  const mastery = useResult(() => api.getMasteryMap(learnerId), [learnerId]);
  const iep = useResult(() => api.getIEPForLearner(learnerId), [learnerId]);
  const lessons = useResult(() => api.listLessonRuns(learnerId), [learnerId]);
  const team = useResult(() => api.listTeamMembers(learnerId), [learnerId]);
  const brain = useResult(() => api.getBrainProfile(learnerId), [learnerId]);

  const all = [mastery, iep, lessons, team, brain];
  if (all.some((r) => r.status === "loading")) return <Loading label={tc("states.loading")} />;
  if (all.some((r) => r.status === "error") || !mastery.data || !iep.data || !brain.data) {
    return <ErrorState onRetry={() => all.forEach((r) => r.reload())} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />;
  }

  const kpis = [
    { label: t("overallMastery"), value: `${mastery.data.overallPct}%`, cls: "text-teal-600" },
    { label: t("activeGoals"), value: String(iep.data.goals.length), cls: "text-primary" },
    { label: t("lessons30d"), value: String(lessons.data?.length ?? 0), cls: "text-sky-500" },
    { label: t("careTeam"), value: String(team.data?.length ?? 0), cls: "text-blue-600" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl border border-default bg-card p-4">
            <div className="text-xs font-extrabold text-muted">{k.label}</div>
            <div className={`mt-1 font-heading text-[26px] font-bold ${k.cls}`}>{k.value}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-[18px] border border-[var(--parent-hero-border)] bg-gradient-to-br from-[#F3EEFE] to-[#FBF4EA] p-[22px]">
          <div className="mb-1.5 flex items-center gap-2.5 font-heading text-base font-bold text-ink">
            <Sparkles className="size-[19px] text-primary" aria-hidden />
            {t("persona", { persona: brain.data.tutorPersona })}
          </div>
          <p className="mb-3.5 text-[13.5px] leading-relaxed text-muted">
            {t("personaBody", { name: "Liam" })}
          </p>
          <Link href={`/parent/learners/${learnerId}/brain-profile`} className="inline-block rounded-[11px] border border-primary-light/60 bg-card px-4 py-2 text-[13px] font-extrabold text-primary hover:bg-primary/5">
            {t("viewBrain")}
          </Link>
        </div>
        <Card>
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("workingWell")}</div>
          <div className="flex flex-col gap-2.5">
            {(["one", "two", "three"] as const).map((k) => (
              <div key={k} className="flex items-center gap-2.5 text-[13.5px] font-semibold text-ink-2">
                <CheckCircle2 className="size-[17px] shrink-0 text-emerald-500" aria-hidden />
                {t(`well.${k}`)}
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
