"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { TrendingUp } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";
import { RoleLensHeader, AccessEndedGate } from "@/components/brain/lens/RoleLens";
import { endedAccessDecision } from "@/lib/ended-grants";

const SUBJECT_COLOR: Record<string, string> = {
  ela: "#0EA5E9", math: "#10B981", science: "#10B981", creative: "#D97706",
};

export default function CaregiverProgressPage() {
  const t = useTranslations("caregiver.progress");
  const ts = useTranslations("tutors.subjects");
  const tc = useTranslations("common");
  const scope = useCaregiverScope();
  const { activeLearnerId, activeLearner, invitingParentName, nameFor } = scope;
  const learnerId = activeLearnerId ?? "";
  // Resolved name, or a localized stand-in — an id fragment is not a child.
  const learnerName = (activeLearner ? nameFor(activeLearner.learnerId) : null) ?? tc("aLearner");
  const inviterName = invitingParentName ?? tc("aLearner");
  const mastery = useResult(() => api.getMasteryMap(learnerId), [learnerId]);

  // D04: a revoked grant must never read as a generic empty page. (After
  // the hooks — early returns above a hook break hook order.)
  const ended = endedAccessDecision({ learners: scope.learners, endedGrants: scope.endedGrants, selectedLearnerId: learnerId || null });
  if (ended.kind === "ended") {
    return <AccessEndedGate learnerId={ended.grant.learnerId} learnerName={nameFor(ended.grant.learnerId) ?? ""} endedAt={ended.grant.endedAt} />;
  }

  return (
    <div>
      <h1 className="font-heading text-[30px] font-bold text-ink">{t("title")}</h1>
      <p className="mt-1 text-[15px] text-muted">{t("subtitle", { learner: learnerName, inviter: inviterName })}</p>
      {/* D04: server lens projection drives the capability header. */}
      {learnerId ? <RoleLensHeader learnerId={learnerId} /> : null}

      <div className="mt-4">
        {mastery.status === "loading" && <Loading label={tc("states.loading")} />}
        {mastery.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={mastery.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {mastery.status === "success" && (mastery.data?.bySubject.length ?? 0) === 0 && <EmptyState title={t("empty")} variant="compact" />}
        {mastery.status === "success" && (mastery.data?.bySubject.length ?? 0) > 0 && (
          <>
            <div className="rounded-[18px] border border-default bg-card p-5 shadow-card">
              <div className="mb-4 font-heading text-base font-bold text-ink">{t("masteryTitle")}</div>
              <div className="flex flex-col gap-4">
                {mastery.data!.bySubject.map((x) => {
                  const color = SUBJECT_COLOR[x.subject] ?? "#0D9488";
                  return (
                    <div key={x.subject}>
                      <div className="mb-1.5 flex justify-between text-[13.5px]">
                        <span className="font-bold text-ink">{ts(x.subject)}</span>
                        <span className="font-extrabold" style={{ color }}>{x.pct}%</span>
                      </div>
                      <div className="h-[9px] overflow-hidden rounded-full bg-[#F1ECE2]">
                        <div className="h-full rounded-full" style={{ width: `${x.pct}%`, background: color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 rounded-[18px] border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 p-5">
              <div className="mb-1.5 flex items-center gap-2 font-heading text-[15px] font-bold text-teal-700">
                <TrendingUp className="size-[18px]" aria-hidden /> {t("winTitle")}
              </div>
              <p className="text-sm leading-relaxed text-ink-2">{t("winBody", { learner: learnerName })}</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
