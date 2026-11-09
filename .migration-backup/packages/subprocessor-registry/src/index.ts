/**
 * @aivo/subprocessor-registry — typed access to the governed subprocessor register.
 *
 * registry.json is the single source of truth, entered and approved by
 * authorized operators through code review — never inferred from environment
 * variables. Public surfaces render only records with an approved approval
 * status; the public Trust Center table is verified against `publicRows()` by
 * the public-claims gate, so a drifted table fails the build. History is
 * append-only; every material change adds a history entry and bumps
 * registerVersion, and schools receive `changeNoticeDays` notice before a new
 * or materially changed subprocessor activates.
 */
import raw from "./registry.json" with { type: "json" };

export type SubprocessorContractStatus = "verified" | "verification_pending" | "pending" | "terminated";

/**
 * Whether an adult (guardian) permission record must exist before this
 * processor receives learner-derived data.
 *
 * `undetermined` is a real, deliberate state — not a placeholder. It is the
 * value a newly added processor carries until product + legal decide, and the
 * AI-permission audit (scripts/ci/check-ai-processor-permission.mjs) reports
 * it as an open decision rather than letting an unanswered question default to
 * "no permission needed". A boolean here would have forced a guess.
 */
export type ParentalPermissionRequirement = "required" | "not_required" | "undetermined";

export interface SubprocessorRecord {
  id: string;
  legalName: string;
  service: string;
  dataCategories: string[];
  dataSubjects: string[];
  regions: string[];
  transferMechanism: string;
  retention: string;
  learnerContent: boolean;
  promptContent: boolean;
  modelTrainingAllowed: boolean;
  /** Does a versioned adult permission gate this processor's transfers? */
  parentalPermission: ParentalPermissionRequirement;
  /**
   * What the product does when permission is DECLINED or revoked — the
   * compliant first-party or reduced-functionality path. Required whenever
   * `parentalPermission` is "required": a permission with no defined decline
   * path is not a real choice, it is a paywall on the feature.
   */
  declineFallback: string | null;
  contractStatus: SubprocessorContractStatus;
  securityReviewDate: string | null;
  attestations: string[];
  effectiveDate: string;
  notificationDate: string;
  active: boolean;
  approval: { status: "approved" | "proposed"; via: string; approvedAt: string };
  note?: string;
}

export interface SubprocessorHistoryEntry {
  date: string;
  registerVersion: string;
  change: string;
  approvedVia: string;
}

export interface SubprocessorRegister {
  registerVersion: string;
  changeNoticeDays: number;
  sourceSha: string;
  records: SubprocessorRecord[];
  history: SubprocessorHistoryEntry[];
}

export const SUBPROCESSOR_REGISTER = raw as unknown as SubprocessorRegister;

/** Records approved for public display (active vendors plus announced pending ones). */
export function publicRows(): SubprocessorRecord[] {
  return SUBPROCESSOR_REGISTER.records.filter((r) => r.approval.status === "approved");
}

/** The AI-training column value for the public table — never softer than the record. */
export function aiTrainingLabel(r: SubprocessorRecord): string {
  if (r.modelTrainingAllowed) return "Model training permitted";
  return r.promptContent ? "Training prohibited by contract" : "Not used for AI";
}

export function registerProblems(): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const r of SUBPROCESSOR_REGISTER.records) {
    if (seen.has(r.id)) problems.push(`duplicate id ${r.id}`);
    seen.add(r.id);
    if (r.active && r.approval.status !== "approved") problems.push(`${r.id}: active without approval`);
    if (r.modelTrainingAllowed) problems.push(`${r.id}: modelTrainingAllowed=true contradicts the no-third-party-model-training claim; remove the claim before activating such a vendor`);
    if (!r.legalName || !r.service || !r.retention) problems.push(`${r.id}: missing required field`);
    if (r.dataCategories.length === 0 || r.regions.length === 0) problems.push(`${r.id}: empty data categories or regions`);
    // STRUCTURAL coherence only — whether a given processor NEEDS parental
    // permission is a product/legal determination, reported as an open
    // decision by the AI-permission audit rather than decided here. What this
    // gate refuses is an INCOHERENT record: a declared requirement with no
    // decline path, or a decline path implying a requirement that is absent.
    if (!["required", "not_required", "undetermined"].includes(r.parentalPermission)) {
      problems.push(
        `${r.id}: parentalPermission must be "required" | "not_required" | "undetermined" ` +
          `(got ${JSON.stringify(r.parentalPermission)})`,
      );
    }
    if (r.parentalPermission === "required" && !r.declineFallback) {
      problems.push(
        `${r.id}: parentalPermission="required" without a declineFallback — a permission with no ` +
          "defined decline path is not a real choice. State the first-party or reduced-functionality " +
          "path the product takes when an adult declines or revokes.",
      );
    }
    if (r.parentalPermission === "not_required" && r.declineFallback) {
      problems.push(
        `${r.id}: declineFallback is set but parentalPermission="not_required" — there is nothing ` +
          "to decline. Either the requirement is wrong or the fallback is leftover.",
      );
    }
  }
  if (SUBPROCESSOR_REGISTER.history.length === 0) problems.push("history must not be empty");
  return problems;
}

/**
 * Processors that receive learner-derived data — the set an adult permission
 * decision must cover.
 *
 * `promptContent` (tutor dialogue, lesson context) counts as much as
 * `learnerContent`: a prompt built from a learner's work is learner-derived
 * even when it carries no name, which is exactly the distinction a
 * "pseudonymized, so it doesn't count" reading would miss.
 */
export function learnerDataProcessors(): SubprocessorRecord[] {
  return SUBPROCESSOR_REGISTER.records.filter(
    (r) => r.active && (r.learnerContent || r.promptContent),
  );
}

/** Active third-party AI processors — those receiving prompt content. */
export function thirdPartyAiProcessors(): SubprocessorRecord[] {
  return SUBPROCESSOR_REGISTER.records.filter((r) => r.active && r.promptContent);
}

/**
 * Is every inference path for this release first-party (AIVO-hosted)?
 *
 * WS6 of the store-remediation brief allows a simpler disclosure when it is —
 * so the answer must be DERIVED from the register, never asserted. Today it is
 * false: `anthropic` is active with promptContent=true.
 */
export function allInferenceIsFirstParty(): boolean {
  return thirdPartyAiProcessors().length === 0;
}
