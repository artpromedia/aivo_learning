"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Lightbulb } from "lucide-react";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { useCaregiverScope } from "@/components/caregiver/CaregiverScope";
import { RoleLensHeader, AccessEndedGate } from "@/components/brain/lens/RoleLens";
import { endedAccessDecision } from "@/lib/ended-grants";
import { CarePage, CarePageHeader, CareSection } from "@/components/care-workspace/CarePage";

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
    return (
      <CarePage>
        <CarePageHeader title={t("title")} description={t("subtitle", { learner: learnerName, inviter: inviterName })} />
        <AccessEndedGate learnerId={ended.grant.learnerId} learnerName={nameFor(ended.grant.learnerId) ?? ""} endedAt={ended.grant.endedAt} />
      </CarePage>
    );
  }

  return (
    <CarePage>
      <CarePageHeader title={t("title")} description={t("subtitle", { learner: learnerName, inviter: inviterName })} />
      {/* D04: server lens projection drives the capability header. */}
      {learnerId ? (
        <CareSection title={t("title")}>
          <RoleLensHeader learnerId={learnerId} />
        </CareSection>
      ) : null}

      <div>
        {mastery.status === "loading" && <Loading label={tc("states.loading")} />}
        {mastery.status === "error" && (
          <ErrorState title={t("errorTitle")} onRetry={mastery.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        )}
        {mastery.status === "success" && (mastery.data?.bySubject.length ?? 0) === 0 && <EmptyState title={t("empty")} variant="compact" />}
        {mastery.status === "success" && (mastery.data?.bySubject.length ?? 0) > 0 && (
          <>
            <CareSection title={t("masteryTitle")}>
              <div className="flex flex-col gap-4">
                {mastery.data!.bySubject.map((x) => {
                  return (
                    <div key={x.subject}>
                      <div className="mb-1.5 flex justify-between text-sm">
                        <span className="font-bold text-ink">{ts(x.subject)}</span>
                        <span className="font-extrabold text-ink">{x.pct}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-sm bg-surface">
                        <div className="h-full rounded-sm bg-action" style={{ width: `${x.pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </CareSection>

            <CareSection title={t("winTitle")} icon={<Lightbulb className="size-[18px]" />}>
              <p className="text-sm leading-relaxed text-ink-2">{t("winBody", { learner: learnerName })}</p>
            </CareSection>
          </>
        )}
      </div>
    </CarePage>
  );
}
