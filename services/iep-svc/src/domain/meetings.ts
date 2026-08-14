/**
 * Meeting-process domain rules (pure core): excusal validation and
 * parent-participation-attempt-backed proceeding checks.
 *
 * Excusal rule (34 C.F.R. §300.321(e)): a required team member may be
 * excused ONLY with written parent agreement, and — when the member's area
 * of the curriculum/service is being discussed — written input submitted
 * before the meeting. The parent's own required-role seat (`parent_guardian`)
 * is NEVER excusable; that is enforced here as a hard rule independent of
 * the compliance-pack data (`FEDERAL_BASELINE_PACK.requiredRoles` also
 * carries `excusable: false` for it — this is defense in depth, not the only
 * gate).
 */

export interface ExcusalRequestInput {
  role: string;
  areaDiscussed: boolean;
}

/** Reject an excusal request outright before any row is written. */
export function excusalRequestIssues(input: ExcusalRequestInput): string[] {
  const issues: string[] = [];
  if (input.role === "parent_guardian") {
    issues.push("excusal-not-permitted:parent_guardian");
  }
  return issues;
}

export interface ExcusalGrantInput {
  role: string;
  areaDiscussed: boolean;
  parentAgreementDocumentId?: string | null;
  parentConsentId?: string | null;
  writtenInputDocumentId?: string | null;
}

/**
 * Issues blocking a transition to `parent_agreed`. Written parent agreement
 * is required in every case (a document id or a linked granted consent);
 * when the excused member's area is discussed, written input from that
 * member is additionally required.
 */
export function excusalGrantIssues(input: ExcusalGrantInput): string[] {
  const issues = excusalRequestIssues(input);
  if (!input.parentAgreementDocumentId && !input.parentConsentId) {
    issues.push("excusal-missing:parent-agreement");
  }
  if (input.areaDiscussed && !input.writtenInputDocumentId) {
    issues.push("excusal-missing:written-input");
  }
  return issues;
}

export interface MeetingParticipantFact {
  displayRole: string;
  attendance: string;
}

export interface MeetingExcusalFact {
  role: string;
  state: string;
}

/**
 * Role -> satisfied (attended OR validly/parent-agreed excused). Roles with
 * neither an attending participant nor a `parent_agreed` excusal are
 * unsatisfied; a role with no participant row at all is also unsatisfied
 * (never silently assumed present).
 */
export function computeMeetingRoleSatisfaction(
  participants: MeetingParticipantFact[],
  excusals: MeetingExcusalFact[],
): Record<string, boolean> {
  const attendedRoles = new Set(
    participants.filter((p) => p.attendance === "attended").map((p) => p.displayRole),
  );
  const excusedRoles = new Set(excusals.filter((e) => e.state === "parent_agreed").map((e) => e.role));
  const allRoles = new Set(participants.map((p) => p.displayRole));
  const satisfaction: Record<string, boolean> = {};
  for (const role of allRoles) {
    satisfaction[role] = attendedRoles.has(role) || excusedRoles.has(role);
  }
  return satisfaction;
}
