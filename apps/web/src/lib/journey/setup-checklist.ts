/**
 * The ONE setup checklist (design_handoff_family_journey Station 1 board A,
 * pin 1: "Stage stepper + task bar + groups read one server checklist. No
 * component computes its own progress; contradictions are structurally
 * impossible.").
 *
 * This module is that single checklist. It is a pure PROJECTION of the
 * canonical `AdaptiveOnboardingProjectionV1` (assessment-svc
 * `adaptive-onboarding-1.0`, which itself embeds `baseline-readiness-2.0`
 * verbatim) into the rows, groups, progress numbers and gate the setup home
 * renders. Three invariants hold, and are unit-tested:
 *
 *   1. NOTHING IS INVENTED. Every row comes from a server row — a projection
 *      stage, a readiness requirement entry, or the imported-official-record
 *      status. The design's artboard also shows an "Account & consent" row and
 *      a "device check" row; the projection carries neither, so they are NOT
 *      emitted here rather than faked. (Recorded in
 *      docs/design-implementation/family-journey-design-system.md.)
 *   2. THE GATE IS THE SERVER'S. `gate.locked` is exactly
 *      `!projection.canStartBaseline`. No local condition may open or close it.
 *   3. ONE PROGRESS NUMBER. `progress` is computed once, here, over the same
 *      item list the groups render — so the bar, the stepper and the groups
 *      cannot disagree.
 *
 * PURE. Shared verbatim with apps/mobile through the `@/` alias.
 */
import type {
  AdaptiveOnboardingProjectionV1,
  OnboardingNextAction,
  OnboardingReadinessEntry,
  OnboardingStageId,
} from "@/lib/api/onboarding-projection";
import { journeyRoleFor, type JourneyRole } from "./roles";
import {
  rowIconFor,
  statusForReadinessEntry,
  statusForStage,
  type ChecklistRowIcon,
  type JourneyStatus,
} from "./status-grammar";

/** Actions a checklist row may offer. The first is the row's primary button. */
export type ChecklistAction =
  | "resume"
  | "start"
  | "invite"
  | "remind"
  | "resend"
  | "review"
  | "make_required"
  | "remove_requirement"
  | "waive"
  | "replace"
  | "revoke"
  | "view"
  | "edit";

export type ChecklistGroup = "required" | "optional" | "complete";

export interface ChecklistItem {
  /** Stable id: `stage:<id>`, `req:<requirementId|evidenceType>`, `record`. */
  id: string;
  kind: "stage" | "requirement" | "official_record";
  group: ChecklistGroup;
  status: JourneyStatus;
  rowIcon: ChecklistRowIcon;
  /** i18n leaf under parent.journey.checklist.items.* — never a server string. */
  labelKey: string;
  /**
   * Set for a required document other than the support record: the evidence
   * type whose name is the row's title (parent.readiness.evidenceTypes.*).
   */
  documentTitleType?: "support_plan" | "other_authorized_evidence";
  /** Machine code for the row's status line; localized by the renderer. */
  statusKey: string;
  role: JourneyRole | null;
  /** Server-provided display name; rendered as-is, never used as a key. */
  memberName: string | null;
  required: boolean;
  dueAt: string | null;
  requirementId: string | null;
  evidenceType: string | null;
  /** How many undecided things this row is asking about (record claims). */
  pendingCount: number | null;
  actions: readonly ChecklistAction[];
}

export interface ChecklistBlocker {
  /** PII-safe machine code straight from the readiness projection. */
  code: string;
  requirementId: string | null;
  evidenceType: string | null;
  role: JourneyRole | null;
  /** The checklist row this blocker points at, when one exists. */
  itemId: string | null;
}

export interface SetupChecklist {
  learnerId: string;
  /** Exactly `projection.canStartBaseline` — never re-derived. */
  canStartBaseline: boolean;
  nextAction: OnboardingNextAction;
  progress: { complete: number; total: number };
  required: ChecklistItem[];
  optional: ChecklistItem[];
  complete: ChecklistItem[];
  stages: Array<{ id: OnboardingStageId; status: JourneyStatus; blockers: string[] }>;
  gate: {
    locked: boolean;
    /** Unmet REQUIRED rows the family is waiting on, for the gate copy count. */
    waitingOn: number;
    blockers: ChecklistBlocker[];
  };
}

/** Stages that are family tasks on the setup home (the others are downstream). */
const CHECKLIST_STAGES: readonly OnboardingStageId[] = [
  "add_learner",
  "parent_assessment",
  "contributors",
  "official_record",
];

const STAGE_LABEL_KEY: Record<string, string> = {
  add_learner: "learnerDetails",
  parent_assessment: "yourAssessment",
  contributors: "careTeam",
  official_record: "supportRecord",
  baseline: "baseline",
  profile_review: "profileReview",
  brain_approval: "brainApproval",
};

/**
 * The canonical service names an adult's instrument `<role>_assessment`
 * (packages/db BASELINE_EVIDENCE_TYPES); this model was written against the
 * `<role>_report` names the brain-clone surfaces use. The projection is read
 * as the service sends it, so with real data none of the comparisons below
 * matched: the signed-in parent's own row read "Contributor assessment", a
 * teacher's row lost its role label, and the parent assessment was listed
 * twice (its stage row was never recognised as covered). Every comparison
 * goes through this one normalizer, and both spellings are accepted.
 */
const CANONICAL_EVIDENCE: Record<string, string> = {
  parent_assessment: "parent_report",
  teacher_assessment: "teacher_report",
  caregiver_assessment: "caregiver_report",
  therapist_assessment: "therapist_report",
};
export function evidenceKind(evidenceType: string): string {
  return CANONICAL_EVIDENCE[evidenceType] ?? evidenceType;
}

/** Evidence type → i18n leaf for a requirement row's title. */
const EVIDENCE_LABEL_KEY: Record<string, string> = {
  parent_report: "parentAssessment",
  teacher_report: "teacherAssessment",
  caregiver_report: "caregiverAssessment",
  therapist_report: "therapistAssessment",
  iep_document: "supportRecord",
  learner_baseline: "baseline",
};

function evidenceLabelKey(evidenceType: string): string {
  return EVIDENCE_LABEL_KEY[evidenceKind(evidenceType)] ?? "contributorAssessment";
}

/**
 * Required documents that are NOT the support record itself. Each is its own
 * requirement with its own state, so each needs its own name: they used to
 * fall through to "Contributor assessment". The renderer reads the title from
 * the readiness catalogue (parent.readiness.evidenceTypes.*), which already
 * names every evidence type in every locale.
 */
const DOCUMENT_TITLE_TYPES: ReadonlySet<string> = new Set(["support_plan", "other_authorized_evidence"]);

/**
 * Status line leaf for a requirement row. Machine codes only — the renderer
 * localizes; nothing here builds a sentence.
 */
function statusKeyFor(entry: OnboardingReadinessEntry, status: JourneyStatus): string {
  if (status === "complete") return "submitted";
  if (status === "waived") return "waived";
  if (status === "failure") return "syncFailed";
  if (status === "expired") return "inviteExpired";
  if (status === "progress") return "inProgress";
  if (status === "blocked") return "policyBlocked";
  if (status === "decision") {
    if (entry.relationshipStatus === "suspended") return "accessPaused";
    if (entry.relationshipStatus === "revoked") return "accessRevoked";
    if (entry.assessmentStatus === "declined") return "declined";
    if (entry.completionStatus === "invalid") return "notRequirementGrade";
    return "needsDecision";
  }
  if (entry.assessmentStatus === "submitted_sync_pending") return "confirming";
  if (entry.assessmentStatus === "not_invited") return "notInvited";
  if (entry.assessmentStatus === "accepted") return "acceptedNotStarted";
  return "waitingOnPerson";
}

/**
 * Row actions from the CANONICAL row state. Waive is offered only where the
 * server says a waiver is allowed and the requirement is family-owned; an
 * org-policy row routes to its owner instead of showing an action the family
 * cannot complete.
 */
function actionsFor(entry: OnboardingReadinessEntry, status: JourneyStatus, isSelf: boolean): ChecklistAction[] {
  const familyOwned = entry.source !== "district" && entry.source !== "school" && entry.source !== "programme";
  const waivable = entry.waiverAllowed && familyOwned && Boolean(entry.requirementId);

  if (status === "complete") return ["view"];
  if (status === "waived") return ["make_required"];
  if (status === "blocked") return [];

  if (isSelf) {
    return status === "progress" ? ["resume"] : ["start"];
  }

  const actions: ChecklistAction[] = [];
  switch (status) {
    case "decision":
      if (waivable) actions.push("waive");
      actions.push("replace", "resend");
      break;
    case "expired":
      actions.push("resend");
      if (waivable) actions.push("waive");
      actions.push("replace");
      break;
    case "failure":
      actions.push("resend");
      break;
    default:
      if (entry.assessmentStatus === "not_invited") actions.push("invite");
      else actions.push("remind", "resend");
      break;
  }
  if (entry.requirementId) actions.push(entry.completionStatus === "waived" ? "make_required" : "remove_requirement");
  return actions;
}

/** Rows the signed-in adult owns themselves (their own instrument). */
/**
 * The signed-in adult's OWN obligations, as the canonical service lists them
 * (GET …/next-action). When this is known it decides which rows are the
 * adult's own; nothing is inferred from scope names or display data.
 */
export interface OwnObligations {
  requirementIds: ReadonlySet<string>;
  /** For obligations the service lists without a requirement id. */
  evidenceTypes: ReadonlySet<string>;
}

export function ownObligationsFrom(
  obligations: ReadonlyArray<{ requirementId: string | null; evidenceType: string }> | null | undefined,
): OwnObligations | null {
  if (!obligations) return null;
  return {
    requirementIds: new Set(obligations.flatMap((o) => (o.requirementId ? [o.requirementId] : []))),
    evidenceTypes: new Set(obligations.filter((o) => !o.requirementId).map((o) => o.evidenceType)),
  };
}

function isSelfRow(entry: OnboardingReadinessEntry, selfUserId: string | null, own: OwnObligations | null): boolean {
  if (entry.evidenceType === "iep_document" || entry.evidenceType === "learner_baseline") return false;
  // The canonical answer wins. Without it the parent's own requirement was
  // never recognised on real data: the service anchors it to the parent, or
  // leaves it unanchored with scope `role_any`, and this page had neither the
  // viewer's id nor a scope called "primary_parent" to match on. The parent
  // saw their own assessment as somebody else's, with no Start or Resume.
  if (own) {
    return entry.requirementId ? own.requirementIds.has(entry.requirementId) : own.evidenceTypes.has(entry.evidenceType);
  }
  if (!entry.member) return entry.scope === "primary_parent";
  return selfUserId != null && entry.member.id === selfUserId;
}

function itemFromEntry(
  entry: OnboardingReadinessEntry,
  required: boolean,
  selfUserId: string | null,
  own: OwnObligations | null,
): ChecklistItem {
  const status = statusForReadinessEntry(entry);
  const isSelf = isSelfRow(entry, selfUserId, own);
  const done = status === "complete" || status === "waived";
  // The signed-in adult's own instrument reads "Your parent assessment", not
  // "<their own name>'s parent assessment".
  const kind = evidenceKind(entry.evidenceType);
  const labelKey = isSelf && kind === "parent_report" ? "yourParentAssessment" : evidenceLabelKey(entry.evidenceType);
  return {
    id: `req:${entry.requirementId ?? entry.evidenceType}:${entry.member?.id ?? entry.scope}`,
    kind: "requirement",
    group: done ? "complete" : required ? "required" : "optional",
    status,
    rowIcon: rowIconFor(entry, { awaitingSelf: isSelf }),
    labelKey,
    ...(DOCUMENT_TITLE_TYPES.has(entry.evidenceType)
      ? { documentTitleType: entry.evidenceType as "support_plan" | "other_authorized_evidence" }
      : {}),
    statusKey: statusKeyFor(entry, status),
    role: journeyRoleFor(entry.member?.role ?? null) ?? (kind === "parent_report" ? "parent" : null),
    // Suppressed for the signed-in adult's own row so the title stays "Your
    // parent assessment" rather than the family reading their own name back.
    memberName: isSelf ? null : (entry.member?.displayName ?? null),
    required,
    dueAt: entry.dueAt,
    requirementId: entry.requirementId,
    evidenceType: entry.evidenceType,
    pendingCount: null,
    actions: actionsFor(entry, status, isSelf),
  };
}

/**
 * Build the checklist. `selfUserId` lets rows the signed-in adult owns read
 * "Resume"/"Start" instead of "Waiting on them"; passing null degrades to the
 * primary-parent heuristic (scope === "primary_parent") rather than guessing.
 */
export function buildSetupChecklist(
  projection: AdaptiveOnboardingProjectionV1,
  selfUserId: string | null = null,
  own: OwnObligations | null = null,
): SetupChecklist {
  const items: ChecklistItem[] = [];

  // ── 1. Stage rows that no requirement already covers ──────────────────────
  // parent_assessment and official_record are represented by their requirement
  // rows whenever a requirement exists; the stage row is the fallback so the
  // family still sees the task when the policy carries no requirement for it.
  const allInputs = [...projection.requiredInputs, ...projection.optionalInputs];
  const requirementEvidence = new Set(allInputs.map((e) => evidenceKind(e.evidenceType)));
  // A contributor is any requirement anchored to somebody other than the
  // primary parent. When there are none, the care-team stage row is what keeps
  // "invite someone" reachable from the setup home — without it a family who
  // has invited nobody sees an empty Optional group and no way in.
  // The server's `contributors` list is that set: every contributor entry
  // except the primary parent's own requirement. Reading it here, rather than
  // guessing from scope and member, matters because the server names the
  // primary parent on their own requirement (`member_specific`, member set),
  // which the guess counted as a contributor and so hid the care team.
  const hasContributorRows = projection.contributors.length > 0;
  for (const stageId of CHECKLIST_STAGES) {
    const stage = projection.stages.find((s) => s.id === stageId);
    if (!stage) continue;
    if (stageId === "parent_assessment" && requirementEvidence.has("parent_report")) continue;
    if (stageId === "official_record" && requirementEvidence.has("iep_document")) continue;
    if (stageId === "contributors" && hasContributorRows) continue;
    const status = statusForStage(stage);
    const done = status === "complete";
    // The care team is never required: "just you is enough" is a product
    // promise, not a default the server happens to carry today.
    const optionalStage = stage.status === "optional" || stageId === "contributors";
    items.push({
      id: `stage:${stageId}`,
      kind: "stage",
      group: done ? "complete" : optionalStage ? "optional" : "required",
      status,
      rowIcon: done ? "complete" : status === "progress" ? "progress" : "not_started",
      labelKey: STAGE_LABEL_KEY[stageId] ?? "generic",
      statusKey: done ? "done" : status === "progress" ? "inProgress" : "notStarted",
      role: stageId === "parent_assessment" ? "parent" : null,
      memberName: null,
      required: !optionalStage,
      dueAt: null,
      requirementId: null,
      evidenceType: null,
      pendingCount: null,
      // The care-team row only exists while nobody is on the team, so its
      // one action is to invite someone.
      actions: done ? ["edit"] : stageId === "contributors" ? ["invite"] : status === "progress" ? ["resume"] : ["start"],
    });
  }

  // ── 2. Requirement rows (the readiness ladder, verbatim) ──────────────────
  for (const entry of projection.requiredInputs) items.push(itemFromEntry(entry, true, selfUserId, own));
  for (const entry of projection.optionalInputs) items.push(itemFromEntry(entry, false, selfUserId, own));

  // ── 3. Imported official record awaiting the guardian's claim decisions ───
  // `in_review` is a decision the family owns, not a wait on anybody else.
  if (projection.importedOfficialRecord.status === "in_review") {
    items.push({
      id: "record",
      kind: "official_record",
      group: "required",
      status: "decision",
      rowIcon: "decision",
      labelKey: "reviewSupportRecord",
      statusKey: "claimsAwaitingReview",
      role: null,
      memberName: null,
      required: false,
      dueAt: null,
      requirementId: null,
      evidenceType: "iep_document",
      pendingCount: null,
      actions: ["review"],
    });
  }

  // ── 4. Groups, progress, gate ─────────────────────────────────────────────
  const required = items.filter((i) => i.group === "required");
  const optional = items.filter((i) => i.group === "optional");
  const complete = items.filter((i) => i.group === "complete");

  const blockers: ChecklistBlocker[] = projection.readiness.blockers.map((b) => {
    const match =
      items.find((i) => b.requirementId != null && i.requirementId === b.requirementId) ??
      items.find((i) => b.evidenceType != null && i.evidenceType === b.evidenceType) ??
      null;
    return {
      code: b.code,
      requirementId: b.requirementId ?? null,
      evidenceType: b.evidenceType ?? null,
      role: journeyRoleFor(b.role ?? null),
      itemId: match?.id ?? null,
    };
  });

  return {
    learnerId: projection.learnerId,
    canStartBaseline: projection.canStartBaseline,
    nextAction: projection.nextAction,
    progress: { complete: complete.length, total: items.length },
    required,
    optional,
    complete,
    stages: projection.stages.map((s) => ({
      id: s.id,
      status: statusForStage(s),
      blockers: s.blockers,
    })),
    gate: {
      locked: !projection.canStartBaseline,
      waitingOn: projection.requiredInputs.filter(
        (e) => e.completionStatus !== "completed" && e.completionStatus !== "waived",
      ).length,
      blockers,
    },
  };
}

/**
 * The optional group, split by when the family meets it. Invitations nobody
 * has sent yet (the empty care team, a contributor not invited) are shown
 * openly, because inviting someone is a decision made during setup. Every
 * other optional row stays under "later". Both lists keep the group's order,
 * and together they are exactly `checklist.optional`.
 */
export function splitOptionalItems(checklist: Pick<SetupChecklist, "optional">): {
  invite: ChecklistItem[];
  later: ChecklistItem[];
} {
  const invite = checklist.optional.filter((i) => i.actions[0] === "invite");
  const later = checklist.optional.filter((i) => i.actions[0] !== "invite");
  return { invite, later };
}

/**
 * The single resume affordance: the top-most actionable required row (Station
 * 1 pin 8, "Resume CTA mirrors the top-most actionable required item"). Falls
 * back to the first optional row the family can act on, then to nothing —
 * never to a fabricated destination.
 */
export function resumeItemFor(checklist: SetupChecklist): ChecklistItem | null {
  const actionable = (i: ChecklistItem) => i.actions.length > 0 && i.status !== "blocked";
  return (
    checklist.required.find((i) => (i.actions[0] === "resume" || i.actions[0] === "start") && actionable(i)) ??
    checklist.required.find(actionable) ??
    checklist.optional.find(actionable) ??
    null
  );
}
