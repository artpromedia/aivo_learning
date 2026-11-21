"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { subjectDisplayName } from "@/lib/subjects/canonical";
import { TrendingUp } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Card } from "@/components/primitives/Card";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { LatestSessionEvidence } from "@/components/adaptive/LatestSessionEvidence";
import { LevelVsGradeStrip } from "@/components/parent/LevelVsGradeStrip";
import { KParentProgressMount } from "@/components/parent/KParentProgressMount";
import { AdultStampComposer } from "@/components/learner/stage/AdultStampComposer";

const SUBJECT_COLOR: Record<string, string> = {
  ela: "#075985", math: "#166534", science: "#166534", creative: "#92400E",
};

/**
 * One progress panel, two entry points: the learner-profile Progress tab
 * (/parent/learners/[id]/progress) and the top-level /parent/progress route,
 * which scopes to the parent's persisted active learner. Mobile has carried
 * Progress as a top-level destination all along; this is the web half of that
 * parity gap.
 */
export function ParentProgressPanel({ learnerId }: { learnerId: string }) {
  const t = useTranslations("parent.learnerProfile.progress");
  const tsn = useTranslations("subjectNames");
  const tm = useTranslations("common.mastery");
  const tc = useTranslations("common");
  const mastery = useResult(() => api.getMasteryMap(learnerId), [learnerId]);
  const tl = useTranslations("levels");
  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);

  if (mastery.status === "loading") return <Loading label={tc("states.loading")} />;
  if (mastery.status === "error" || !mastery.data) {
    return <ErrorState onRetry={mastery.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  const m = mastery.data;
  const learnerName = learner.data?.firstName ?? tc("aLearner");
  // K4: a Kindergarten learner's progress is the K projection (renders only
  // for a K learner) — shown even when the mastery map has nothing yet.
  const kProgress = <KParentProgressMount learnerId={learnerId} learnerName={learnerName} />;
  if (m.bySubject.length === 0) {
    return (
      <div className="space-y-5">
        {kProgress}
        <AdultStampComposer learnerId={learnerId} />
        <EmptyState title={t("empty")} illustration="coach" variant="compact" />
      </div>
    );
  }

  const onGrade = m.skills.filter((s) => s.level === "on_grade" || s.level === "advanced").length;
  const stretching = m.skills.filter((s) => s.level === "new").length;
  const strongest = [...m.bySubject].sort((a, b) => b.pct - a.pct)[0];
  const deltaStr =
    m.deltaComparable === false || m.deltaPct == null
      ? "no prior comparable window"
      : `${m.deltaPct >= 0 ? "+" : ""}${m.deltaPct}%`;

  return (
    <div className="space-y-5">
    <header className="border-b border-default pb-5">
      <h1 className="font-heading text-3xl font-bold text-ink">{t("title")}</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">{t("purpose")}</p>
    </header>
    <LevelVsGradeStrip
      learnerId={learnerId}
      name={learnerName}
      recommendationsHref={`/parent/learners/${encodeURIComponent(learnerId)}#recommendations`}
    />
    {kProgress}
    <AdultStampComposer learnerId={learnerId} />
    {/* WS8 F — independent / supported / uncertain, what changes next, lasting
        vs done, three permission lanes: read from the latest completed session. */}
    <LatestSessionEvidence learnerId={learnerId} />
    <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
      <Card padding="lg">
        <div className="mb-4 font-heading text-base font-bold text-ink">{tl("skillMastery")}</div>
        <div className="flex flex-col gap-4">
          {m.bySubject.map((x) => {
            const color = SUBJECT_COLOR[x.subject] ?? "var(--fg-1)";
            return (
              <div key={x.subject}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span className="font-bold text-ink">{subjectDisplayName(x.subject, tsn)}</span>
                  <span className="font-extrabold" style={{ color }}>{x.pct}% · {tm(x.level)}</span>
                </div>
                <div className="h-[9px] overflow-hidden rounded-full bg-[#F1ECE2]">
                  <div className="h-full rounded-full" style={{ width: `${x.pct}%`, background: color }} />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="flex flex-col gap-3.5">
        <div className="rounded-lg border border-action/20 bg-action/5 p-5">
          <div className="mb-1.5 flex items-center gap-2 font-heading text-base font-bold text-teal-700">
            <TrendingUp className="size-[18px]" aria-hidden /> {t("growthTitle")}
          </div>
          <p className="text-sm leading-relaxed text-ink-2">
            {t("growthBody", { subject: subjectDisplayName(strongest.subject, tsn), pct: m.overallPct, delta: deltaStr })}
          </p>
        </div>
        <Card>
          <div className="mb-3 font-heading text-base font-bold text-ink">{t("skills")}</div>
          <div className="flex gap-5">
            {[
              { v: onGrade, l: t("onGrade"), c: "text-emerald-700" },
              { v: m.skills.length, l: t("tracked"), c: "text-action" },
              { v: stretching, l: t("stretching"), c: "text-sky-700" },
            ].map((s) => (
              <div key={s.l}>
                <div className={`font-heading text-2xl font-bold ${s.c}`}>{s.v}</div>
                <div className="text-xs text-muted">{s.l}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
    </div>
  );
}
