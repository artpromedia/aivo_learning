/**
 * F2 — learner continuity: pure state machine, party model and request
 * validation. No I/O here: every function takes rows / claims and returns a
 * decision, so the route file and the tests can reason about the machine
 * without a database.
 *
 * Contract: docs/product-success/feature-contracts.md § F2.
 */
import {
  LEARNER_CONTINUITY_TRANSITIONS,
  LEARNER_CONTINUITY_TRANSITION_KINDS,
  LEARNER_RECORD_LINK_NEVER_SHARED,
  LEARNER_RECORD_LINK_SCOPES,
  type LearnerContinuityTransitionKind,
  type LearnerContinuityTransitionStatus,
  type LearnerRecordLinkScope,
} from "@aivo/db";

export const CONTINUITY_CONTRACT = "product-success/v1";
export const CONTINUITY_SOURCE = { service: "family-svc", contract: CONTINUITY_CONTRACT } as const;

export type ContinuityParty =
  | "source_guardian"
  | "source_admin"
  | "destination_admin"
  | "destination_guardian"
  | "platform_reviewer"
  | "second_guardian";

export const CONTINUITY_ERROR_CODES = [
  "TRANSITION_IN_FLIGHT",
  "STALE_PREVIEW",
  "STALE_VERSION",
  "ILLEGAL_TRANSITION",
  "PARTY_NOT_REQUIRED",
  "DECISION_ALREADY_RECORDED",
  "VERIFICATION_REQUIRED",
  "SCOPE_NOT_ALLOWED",
  "CROSS_TENANT_DENIED",
  "NOT_COMPENSABLE",
  "AUTHORITY_REVOKED",
  "IDEMPOTENCY_KEY_REUSED",
  "VALIDATION_FAILED",
  "NOT_FOUND",
  "FORBIDDEN",
] as const;
export type ContinuityErrorCode = (typeof CONTINUITY_ERROR_CODES)[number];

export class ContinuityError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ContinuityErrorCode,
    message: string,
    public readonly retryable = false,
    public readonly fields?: Array<{ field: string; message: string }>,
  ) {
    super(message);
  }
  toBody() {
    return {
      error: {
        code: this.code,
        message: this.message,
        retryable: this.retryable,
        ...(this.fields ? { fields: this.fields } : {}),
      },
    };
  }
}

export const ADMIN_ROLES = new Set(["DISTRICT_ADMIN", "SCHOOL_ADMIN"]);
export const PLATFORM_ROLES = new Set(["PLATFORM_ADMIN"]);

export function normalizeRole(role: string | null | undefined): string {
  return String(role ?? "").toUpperCase();
}

/** The decision verification methods the contract names. */
export const VERIFICATION_METHODS = ["jwt", "step_up", "guardian_verification", "admin_review"] as const;
export type VerificationMethod = (typeof VERIFICATION_METHODS)[number];
/** Methods strong enough for an account-manager recovery decision. */
export const RECOVERY_VERIFICATION_METHODS: readonly VerificationMethod[] = [
  "guardian_verification",
  "admin_review",
];

export type LinkScope = LearnerRecordLinkScope;
export const LINKABLE_SCOPES: readonly LinkScope[] = LEARNER_RECORD_LINK_SCOPES.filter(
  (s) => !LEARNER_RECORD_LINK_NEVER_SHARED.includes(s),
);
export const DEFAULT_LINK_SCOPE: readonly LinkScope[] = [
  "profile_basics",
  "progress_summary",
  "mastery_estimates",
  "accommodations_active",
];
export const DEFAULT_DUPLICATE_LINK_SCOPE: readonly LinkScope[] = ["profile_basics", "progress_summary"];

export function isTransitionKind(value: unknown): value is LearnerContinuityTransitionKind {
  return (
    typeof value === "string" &&
    (LEARNER_CONTINUITY_TRANSITION_KINDS as readonly string[]).includes(value)
  );
}

/** Throws `409 ILLEGAL_TRANSITION` when `from → to` is not in the frozen table. */
export function assertTransition(
  from: string,
  to: LearnerContinuityTransitionStatus,
): void {
  const allowed = LEARNER_CONTINUITY_TRANSITIONS[from as LearnerContinuityTransitionStatus];
  if (!allowed || !allowed.includes(to)) {
    throw new ContinuityError(
      409,
      "ILLEGAL_TRANSITION",
      `A transition in state ${from} cannot move to ${to}`,
    );
  }
}

export const CANCELLABLE_STATUSES: readonly string[] = [
  "drafted",
  "previewed",
  "awaiting_decisions",
  "authorized",
  "failed",
];

/**
 * Validate a requested link scope against the closed list. `conversations`
 * (and anything else in LEARNER_RECORD_LINK_NEVER_SHARED) is
 * `SCOPE_NOT_ALLOWED`; unknown names are a validation failure.
 */
export function validateLinkScope(raw: unknown, fallback: readonly LinkScope[]): LinkScope[] {
  if (raw === undefined || raw === null) return [...fallback];
  if (!Array.isArray(raw) || raw.some((s) => typeof s !== "string")) {
    throw new ContinuityError(400, "VALIDATION_FAILED", "scope must be an array of scope names", false, [
      { field: "request.scope", message: "array of strings required" },
    ]);
  }
  const unique = [...new Set(raw as string[])];
  for (const s of unique) {
    if (!(LEARNER_RECORD_LINK_SCOPES as readonly string[]).includes(s)) {
      throw new ContinuityError(400, "VALIDATION_FAILED", `Unknown scope ${s}`, false, [
        { field: "request.scope", message: `unknown scope ${s}` },
      ]);
    }
    if ((LEARNER_RECORD_LINK_NEVER_SHARED as readonly string[]).includes(s)) {
      throw new ContinuityError(409, "SCOPE_NOT_ALLOWED", `${s} is never linkable`);
    }
  }
  if (unique.length === 0) {
    throw new ContinuityError(400, "VALIDATION_FAILED", "scope must name at least one record class", false, [
      { field: "request.scope", message: "empty" },
    ]);
  }
  return unique as LinkScope[];
}

/** One entry of `learner_continuity_transitions.required_decisions`. */
export interface RequiredDecision {
  party: ContinuityParty;
  /** Alternative parties any ONE of which satisfies this requirement (e.g. exit: guardian OR admin). */
  alternatives?: ContinuityParty[];
  satisfiedBy?: ContinuityParty;
}

export interface RequiredDecisionContext {
  kind: LearnerContinuityTransitionKind;
  /** payer_change: the provider ownership target. */
  toProviderOwnership?: string | null;
  /** duplicate_review: whether the resolution is a link (guardians must agree). */
  duplicateResolution?: "link" | "dismiss" | "escalate" | null;
  /** account_manager_recovery: whether a non-primary ACCEPTED/ACTIVE co-parent seat exists. */
  secondGuardianSeatExists?: boolean;
}

/** The parties a transition kind needs, computed from the REAL rows (never caller-supplied). */
export function requiredDecisionsFor(ctx: RequiredDecisionContext): RequiredDecision[] {
  switch (ctx.kind) {
    case "family_to_school_link":
    case "school_change":
      return [{ party: "source_guardian" }, { party: "destination_admin" }];
    case "school_programme_exit":
      return [{ party: "source_guardian", alternatives: ["destination_admin"] }];
    case "payer_change":
      return String(ctx.toProviderOwnership ?? "").startsWith("sponsor:")
        ? [{ party: "source_guardian" }, { party: "destination_admin" }]
        : [{ party: "source_guardian" }];
    case "duplicate_review":
      return ctx.duplicateResolution === "link"
        ? [
            { party: "platform_reviewer" },
            { party: "source_guardian" },
            { party: "destination_guardian" },
          ]
        : [{ party: "platform_reviewer" }];
    case "account_manager_recovery":
      return ctx.secondGuardianSeatExists
        ? [{ party: "platform_reviewer" }, { party: "second_guardian" }]
        : [{ party: "platform_reviewer" }];
  }
}

/** Every party that may record a decision on this transition. */
export function partiesRequired(required: RequiredDecision[]): Set<ContinuityParty> {
  const out = new Set<ContinuityParty>();
  for (const r of required) {
    out.add(r.party);
    for (const a of r.alternatives ?? []) out.add(a);
  }
  return out;
}

export interface DecisionRow {
  party: string;
  decision: string;
  previewVersion: number;
}

/**
 * Evaluate the recorded decisions for the CURRENT preview version.
 *  - any reject ⇒ `cancelled`
 *  - every requirement satisfied by an approval ⇒ `authorized`
 *  - otherwise ⇒ `awaiting_decisions`
 */
export function evaluateDecisions(
  required: RequiredDecision[],
  decisions: DecisionRow[],
  previewVersion: number,
): { status: "authorized" | "awaiting_decisions" | "cancelled"; required: RequiredDecision[] } {
  const current = decisions.filter((d) => d.previewVersion === previewVersion);
  if (current.some((d) => d.decision === "reject")) {
    return { status: "cancelled", required };
  }
  const approved = new Set(current.filter((d) => d.decision === "approve").map((d) => d.party));
  const next = required.map((r) => {
    const candidates: ContinuityParty[] = [r.party, ...(r.alternatives ?? [])];
    const by = candidates.find((p) => approved.has(p));
    return { ...r, satisfiedBy: by };
  });
  const all = next.every((r) => r.satisfiedBy !== undefined);
  return { status: all ? "authorized" : "awaiting_decisions", required: next };
}

/** The verification the contract demands for a decision by `party` on `kind`. */
export function assertDecisionVerification(
  kind: LearnerContinuityTransitionKind,
  verification: { method?: unknown; ref?: unknown } | undefined,
): { method: VerificationMethod; ref: string | null } {
  const method = (verification?.method ?? "jwt") as string;
  if (!(VERIFICATION_METHODS as readonly string[]).includes(method)) {
    throw new ContinuityError(400, "VALIDATION_FAILED", `Unknown verification method ${method}`, false, [
      { field: "verification.method", message: `one of ${VERIFICATION_METHODS.join(", ")}` },
    ]);
  }
  const ref = typeof verification?.ref === "string" && verification.ref.trim() ? verification.ref.trim() : null;
  if (kind === "account_manager_recovery") {
    if (!RECOVERY_VERIFICATION_METHODS.includes(method as VerificationMethod) || !ref) {
      throw new ContinuityError(
        409,
        "VERIFICATION_REQUIRED",
        "account_manager_recovery decisions require verification { method: guardian_verification | admin_review, ref }",
      );
    }
  }
  return { method: method as VerificationMethod, ref };
}

/** Deterministic per-effect receipt key (`<transitionId>:<effectKind>:<target>`). */
export function effectKey(transitionId: string, effectKind: string, target: string): string {
  return `${transitionId}:${effectKind}:${target}`;
}

/** Deterministic pair key for a duplicate candidate: sorted ids joined by ':'. */
export function duplicatePairKey(a: string, b: string): string {
  return [a, b].sort().join(":");
}
