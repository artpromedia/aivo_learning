"use client";

import { AssessmentFrame } from "@/components/assessment/AssessmentFrame";
import { useTranslations } from "next-intl";
import { RoleAssessmentRunner } from "@/components/assessment/RoleAssessmentRunner";
import type { AssessorRole } from "@/lib/assessment/constructs";

/**
 * Client wrapper: runs the ROLE instrument for an invited assessor
 * (teacher / caregiver / therapist — or a co-parent taking it here). The
 * runner owns the whole flow: sections → review → attest → submit → the
 * submitted panel with visible sync status. Answers carry provenance
 * ("Teacher observed", "Caregiver reported", …) end-to-end.
 */
export function AssessmentInvitee({
  learnerId,
  name,
  role,
  home,
  adultFlow = false,
}: {
  adultFlow?: boolean;
  learnerId: string;
  name: string;
  role: AssessorRole;
  home: string;
}) {
  if (adultFlow) {
    return (
      <AssessmentFrame variant="runner">
        <FramedRunner learnerId={learnerId} name={name} role={role} home={home} />
      </AssessmentFrame>
    );
  }
  return <RoleAssessmentRunner learnerId={learnerId} learnerName={name} role={role} saveExitHref={home} />;
}

function FramedRunner({ learnerId, name, role, home }: Parameters<typeof AssessmentInvitee>[0]) {
  const t = useTranslations("common");
  return (
    <RoleAssessmentRunner
      adultFlow
      learnerId={learnerId}
      learnerName={name || t("aLearner")}
      role={role}
      saveExitHref={home}
    />
  );
}
