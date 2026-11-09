"use client";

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
}: {
  learnerId: string;
  name: string;
  role: AssessorRole;
  home: string;
}) {
  return <RoleAssessmentRunner learnerId={learnerId} learnerName={name} role={role} saveExitHref={home} />;
}
