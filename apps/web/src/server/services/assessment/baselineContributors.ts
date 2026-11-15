/**
 * Baseline-contributor composition saga (BFF) — ADR 0014.
 *
 * One parent action ("require a teacher assessment from ms.alvarez@school.org")
 * is TWO service writes:
 *   1. family-svc: create/reuse the care-team invitation (the relationship row)
 *      — POST /api/learners/:learnerId/team/{role}s/invite, idempotent upstream
 *      by (learner, role, email) for any still-active row;
 *   2. assessment-svc: anchor the baseline requirement to that relationship —
 *      PUT /api/assessments/baseline/:learnerId/requirements (replace-the-
 *      parent-slice semantics; identical content is an upstream no-op).
 *
 * Both legs run under the PARENT'S identity token so the upstream parent-owner
 * authorization stays authoritative — the BFF never widens authority with a
 * service token here. Each leg carries an `x-idempotency-key` derived from the
 * logical operation, and both legs are naturally idempotent, so a client retry
 * after a partial failure can never duplicate an invitation or a requirement.
 *
 * The composite result is HONEST: when one leg fails, the response names the
 * failed leg, carries `partial: true` and a `retryable` classification — it
 * never reports the saga as complete.
 *
 * Every partial composite also writes ONE structured server log line
 * (`baseline_contributors.leg_failed`, see `reportPartial`). The composite is
 * otherwise visible only in the 207 body sent to the browser, so without the
 * line a reported "one step didn't finish" could not be traced to a
 * requirements read, a requirements write or an invitation refusal after the
 * fact. The line carries the BFF's correlation id (the `x-correlation-id` the
 * response carries), and so does the route's audit row, which also names
 * each leg's outcome (`compositeAuditDetails`), so a support ticket quoting
 * the response header finds both (C7).
 */
import { logEvent } from "../../core/observability";

export type ContributorRole = "parent" | "teacher" | "caregiver" | "therapist";

export const EVIDENCE_TYPE_FOR_ROLE: Record<ContributorRole, string> = {
  parent: "parent_assessment",
  teacher: "teacher_assessment",
  caregiver: "caregiver_assessment",
  therapist: "therapist_assessment",
};

const CONTRIBUTOR_EVIDENCE_TYPES = new Set(Object.values(EVIDENCE_TYPE_FOR_ROLE));

/** Upstream calling context (parent identity token + service bases). */
export interface SagaContext {
  familyBase: string;
  assessmentBase: string;
  /** The parent's Bearer token (session access token or BFF-minted stand-in). */
  token: string;
  /** The BFF request's correlation id (core/http guard), joined to the diagnostic line. */
  correlationId?: string;
}

export interface LegOutcome {
  ok: boolean;
  /** HTTP status when the upstream answered. */
  status?: number;
  /** Machine reason on failure (never a fabricated success). */
  error?: string;
  /** Whether a retry of the SAME request can plausibly succeed. */
  retryable?: boolean;
  /** Leg-specific detail (invitation row / requirement row), PII-minimal. */
  [key: string]: unknown;
}

export interface CompositeResult {
  invitation: LegOutcome | null;
  requirement: LegOutcome | null;
  partial: boolean;
  failedLeg?: "invitation" | "requirement";
  retryable?: boolean;
}

/** Deterministic idempotency key for a logical operation (stable across retries). */
export async function idempotencyKeyFor(parts: string[]): Promise<string> {
  const data = new TextEncoder().encode(parts.join("|"));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return `web-bff-${Buffer.from(digest).toString("hex").slice(0, 32)}`;
}

async function upstream(
  ctx: SagaContext,
  base: string,
  path: string,
  init: { method: string; body?: unknown; idempotencyKey?: string },
): Promise<{ res: Response | null; body: Record<string, unknown> | null; error?: string }> {
  try {
    const res = await fetch(`${base}${path}`, {
      method: init.method,
      headers: {
        authorization: `Bearer ${ctx.token}`,
        accept: "application/json",
        ...(init.body !== undefined ? { "content-type": "application/json" } : {}),
        ...(init.idempotencyKey ? { "x-idempotency-key": init.idempotencyKey } : {}),
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { res, body };
  } catch (err) {
    return { res: null, body: null, error: err instanceof Error ? err.message : "unreachable" };
  }
}

/**
 * What the BFF knows about a failed upstream call beyond what the response
 * body carries. Kept BESIDE the leg outcome, never on it: the composite is
 * serialized to the browser as-is and its contract must not grow.
 */
interface LegDiagnostics {
  /** Which upstream call failed, in the BFF's own fixed vocabulary. */
  step: string;
  /** The `x-request-id` the upstream echoed: the id of its own log line. */
  requestId: string | null;
}
const legDiagnostics = new WeakMap<LegOutcome, LegDiagnostics>();

/** A machine token (code / request id) that is safe to log; anything else is dropped. */
const loggableToken = (value: unknown, maxLength: number): string | null =>
  typeof value === "string" && value.length <= maxLength && /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value)
    ? value
    : null;

function upstreamRequestId(res: Response | null): string | null {
  try {
    return loggableToken(res?.headers?.get("x-request-id"), 128);
  } catch {
    return null;
  }
}

function failedLeg(
  result: { res: Response | null; body: Record<string, unknown> | null; error?: string },
  reason: string,
): LegOutcome {
  const outcome = failedLegOutcome(result, reason);
  legDiagnostics.set(outcome, { step: reason, requestId: upstreamRequestId(result.res) });
  return outcome;
}

function failedLegOutcome(
  result: { res: Response | null; body: Record<string, unknown> | null; error?: string },
  reason: string,
): LegOutcome {
  if (!result.res) {
    return { ok: false, error: result.error ?? reason, retryable: true };
  }
  const status = result.res.status;
  const upstreamError =
    typeof result.body?.error === "string" ? (result.body.error as string) : reason;
  // A structured refusal (plan entitlement / policy / scope) keeps its code
  // and the upgrade the upstream recommends, so the caller can say WHY the
  // leg was refused instead of reporting a transient or half-done step.
  const code = typeof result.body?.code === "string" ? result.body.code : undefined;
  const recommendedPlanId =
    typeof result.body?.recommendedPlanId === "string" ? result.body.recommendedPlanId : undefined;
  return {
    ok: false,
    status,
    error: upstreamError,
    retryable: status >= 500 || status === 429,
    ...(code ? { code } : {}),
    ...(recommendedPlanId ? { recommendedPlanId } : {}),
  };
}

// ─────────────────────────────────────────────── requirement-set primitives ──

interface RequirementRow {
  id?: string;
  evidenceType?: string;
  relationshipRole?: string | null;
  relationshipId?: string | null;
  assessorUserId?: string | null;
  requirementScope?: string;
  discipline?: string | null;
  subject?: string | null;
  required?: boolean;
  dueAt?: string | null;
  source?: string;
  waiverAllowed?: boolean;
  waived?: boolean;
}

interface RequirementSpec {
  evidenceType: string;
  relationshipRole?: string | null;
  relationshipId?: string | null;
  assessorUserId?: string | null;
  requirementScope?: string;
  discipline?: string | null;
  subject?: string | null;
  required?: boolean;
  dueAt?: string | null;
  waiverAllowed?: boolean;
}

/** A stored requirement row → the PUT spec shape (parent-managed slice only). */
function toSpec(row: RequirementRow): RequirementSpec {
  return {
    evidenceType: row.evidenceType ?? "",
    relationshipRole: row.relationshipRole ?? null,
    relationshipId: row.relationshipId ?? null,
    assessorUserId: row.assessorUserId ?? null,
    requirementScope: row.requirementScope ?? "member_specific",
    discipline: row.discipline ?? null,
    subject: row.subject ?? null,
    required: row.required !== false,
    dueAt: row.dueAt ? new Date(row.dueAt).toISOString() : null,
    waiverAllowed: row.waiverAllowed !== false,
  };
}

async function readRequirements(
  ctx: SagaContext,
  learnerId: string,
): Promise<
  | { ok: true; rows: RequirementRow[] }
  | { ok: false; leg: LegOutcome }
> {
  const result = await upstream(ctx, ctx.assessmentBase, `/api/assessments/baseline/${encodeURIComponent(learnerId)}/requirements`, { method: "GET" });
  if (!result.res || !result.res.ok) {
    return { ok: false, leg: failedLeg(result, "requirements_read_failed") };
  }
  const rows = Array.isArray(result.body?.requirements)
    ? (result.body!.requirements as RequirementRow[])
    : [];
  return { ok: true, rows };
}

async function putParentRequirements(
  ctx: SagaContext,
  learnerId: string,
  specs: RequirementSpec[],
  idempotencyKey: string,
  match: (row: RequirementRow) => boolean,
): Promise<LegOutcome> {
  const result = await upstream(
    ctx,
    ctx.assessmentBase,
    `/api/assessments/baseline/${encodeURIComponent(learnerId)}/requirements`,
    { method: "PUT", body: { requirements: specs }, idempotencyKey },
  );
  if (!result.res || !result.res.ok) {
    return failedLeg(result, "requirements_write_failed");
  }
  const rows = Array.isArray(result.body?.requirements)
    ? (result.body!.requirements as RequirementRow[])
    : [];
  const written = rows.find(match) ?? null;
  const set = (result.body?.requirementSet ?? null) as Record<string, unknown> | null;
  return {
    ok: true,
    status: result.res.status,
    requirementId: written?.id ?? null,
    required: written?.required ?? null,
    dueAt: written?.dueAt ?? null,
    requirementSetId: set?.id ?? null,
    requirementSetVersion: set?.version ?? null,
    changed: result.body?.changed ?? null,
  };
}

/** Only the parent-managed slice may be sent back — org/system rows are
 * carried forward verbatim by assessment-svc and must NOT be re-submitted
 * (they would be duplicated as parent rows). */
const parentSlice = (rows: RequirementRow[]): RequirementRow[] =>
  rows.filter((r) => r.source === "parent");

// ─────────────────────────────────────────────────────────── invitation leg ──

async function inviteContributor(
  ctx: SagaContext,
  input: {
    learnerId: string;
    role: ContributorRole;
    email: string;
    relationship?: string;
    specialty?: string;
    idempotencyKey: string;
  },
): Promise<LegOutcome> {
  const body: Record<string, unknown> = { email: input.email };
  // Guardian invites carry a relationship SUB-TYPE (parent | legal_guardian |
  // step_parent | grandparent) — same passthrough as the caregiver kind.
  if ((input.role === "caregiver" || input.role === "parent") && input.relationship) body.relationship = input.relationship;
  if (input.role === "therapist" && input.specialty) body.specialty = input.specialty;
  // `${role}s` covers every kind, including "parent" → /team/parents/invite.
  const result = await upstream(
    ctx,
    ctx.familyBase,
    `/api/learners/${encodeURIComponent(input.learnerId)}/team/${input.role}s/invite`,
    { method: "POST", body, idempotencyKey: input.idempotencyKey },
  );
  if (!result.res || !(result.res.status === 200 || result.res.status === 201)) {
    return failedLeg(result, "invitation_failed");
  }
  const row = result.body ?? {};
  return {
    ok: true,
    status: result.res.status,
    invitationId: typeof row.id === "string" ? row.id : null,
    memberUserId: typeof row.userId === "string" ? row.userId : null,
    memberStatus: typeof row.status === "string" ? row.status : null,
    idempotent: row.idempotent === true,
    emailDelivery: row.emailDelivery ?? null,
  };
}

// ───────────────────────────────────────────────────────────── diagnostics ──

export type ContributorOperation = "invite" | "update" | "remind" | "replace";

/**
 * Failure reasons the BFF itself authors. A leg's `error` is logged only when
 * it is one of these: any other value is the upstream's own text, which may
 * quote what the caller sent, and never reaches the log.
 */
const BFF_FAILURE_STEPS: ReadonlySet<string> = new Set([
  "requirements_read_failed",
  "requirements_write_failed",
  "invitation_failed",
  "reminder_failed",
  "revoke_failed",
  "requirement_not_found",
  "requirement_not_parent_managed",
  "requirement_has_no_invitation",
  "requirement_not_replaceable",
]);

/**
 * One structured, PII-free log line per partial composite. It names the
 * operation, the leg the response reports as failed, the upstream call that
 * actually failed (`step` tells a requirements READ from a WRITE), the
 * upstream status and structured code, the retry classification the client
 * was given, and the upstream's request id.
 *
 * Deliberately absent: learner and user ids, the contributor's email, the
 * token, URLs, and the upstream's free-text error. The result is returned
 * untouched, and a logging failure never changes it.
 */
function reportPartial(operation: ContributorOperation, result: CompositeResult, ctx: SagaContext): CompositeResult {
  if (!result.partial) return result;
  try {
    const leg = result.failedLeg ? result[result.failedLeg] : null;
    const known = leg ? legDiagnostics.get(leg) : undefined;
    const authored = typeof leg?.error === "string" && BFF_FAILURE_STEPS.has(leg.error) ? leg.error : null;
    logEvent({
      level: "warn",
      msg: "baseline_contributors.leg_failed",
      operation,
      leg: result.failedLeg ?? null,
      step: known?.step ?? authored,
      status: typeof leg?.status === "number" ? leg.status : null,
      code: loggableToken(leg?.code, 80),
      retryable: typeof result.retryable === "boolean" ? result.retryable : null,
      requestId: known?.requestId ?? null,
      correlationId: loggableToken(ctx.correlationId, 64),
    });
  } catch {
    /* diagnostics are best-effort; the composite is returned regardless */
  }
  return result;
}

/** One leg of the audit row: its outcome in machine tokens only. */
export interface LegAuditSummary {
  ok: boolean;
  status: number | null;
  /** The upstream call that failed, in the BFF's fixed vocabulary (failed legs only). */
  step: string | null;
  code: string | null;
  retryable: boolean | null;
  /** The upstream's `x-request-id` (failed legs only). */
  requestId: string | null;
}

function legAuditSummary(leg: LegOutcome | null): LegAuditSummary | null {
  if (!leg) return null;
  const known = legDiagnostics.get(leg);
  const authored = typeof leg.error === "string" && BFF_FAILURE_STEPS.has(leg.error) ? leg.error : null;
  return {
    ok: leg.ok === true,
    status: typeof leg.status === "number" ? leg.status : null,
    step: leg.ok ? null : (known?.step ?? authored),
    code: loggableToken(leg.code, 80),
    retryable: typeof leg.retryable === "boolean" ? leg.retryable : null,
    requestId: known?.requestId ?? null,
  };
}

/**
 * The `details` of a baseline-contributor audit row (C7): `partial` and
 * `failedLeg` as before, plus the composite's retry classification, each
 * leg's outcome (`null` when the saga never reached that leg) and the BFF
 * correlation id, so the row joins to the response header and the
 * `baseline_contributors.leg_failed` line.
 *
 * The same PII rule as that line: statuses, fixed step names, machine codes
 * and ids only. No learner or user ids (the row's own subject columns carry
 * the learner), no email, no token, no URL, no upstream free text, and none
 * of a leg's row details (invitation id, member user id, due date).
 */
export function compositeAuditDetails(result: CompositeResult, correlationId?: string): Record<string, unknown> {
  return {
    partial: result.partial,
    failedLeg: result.failedLeg ?? null,
    retryable: typeof result.retryable === "boolean" ? result.retryable : null,
    legs: {
      invitation: legAuditSummary(result.invitation),
      requirement: legAuditSummary(result.requirement),
    },
    correlationId: loggableToken(correlationId, 64),
  };
}

// ─────────────────────────────────────────────────────────────────── sagas ──

export interface InviteAndRequireInput {
  learnerId: string;
  role: ContributorRole;
  email: string;
  /** Requirement is REQUIRED unless explicitly false (then it is optional). */
  required?: boolean;
  dueAt?: string | null;
  discipline?: string | null;
  relationship?: string;
  specialty?: string;
  /** Client-supplied idempotency key (else derived deterministically). */
  idempotencyKey?: string;
}

/** POST — invite (or reuse) the contributor AND anchor the baseline requirement. */
export async function inviteAndRequire(
  ctx: SagaContext,
  input: InviteAndRequireInput,
): Promise<CompositeResult> {
  return reportPartial("invite", await inviteAndRequireSaga(ctx, input), ctx);
}

async function inviteAndRequireSaga(
  ctx: SagaContext,
  input: InviteAndRequireInput,
): Promise<CompositeResult> {
  const evidenceType = EVIDENCE_TYPE_FOR_ROLE[input.role];
  const email = input.email.trim().toLowerCase();
  const key =
    input.idempotencyKey ??
    (await idempotencyKeyFor(["invite-require", input.learnerId, input.role, email, evidenceType]));

  const invitation = await inviteContributor(ctx, {
    learnerId: input.learnerId,
    role: input.role,
    email,
    relationship: input.relationship,
    specialty: input.specialty,
    idempotencyKey: key,
  });
  if (!invitation.ok) {
    return {
      invitation,
      // The requirement leg cannot anchor without the relationship — it is
      // reported as not-run, never as succeeded.
      requirement: { ok: false, error: "skipped_invitation_failed", retryable: true },
      partial: true,
      failedLeg: "invitation",
      retryable: invitation.retryable !== false,
    };
  }

  const relationshipId = invitation.invitationId as string | null;
  const read = await readRequirements(ctx, input.learnerId);
  if (!read.ok) {
    return { invitation, requirement: read.leg, partial: true, failedLeg: "requirement", retryable: read.leg.retryable !== false };
  }

  const specs = parentSlice(read.rows).map(toSpec);
  // Retry-idempotent merge: an existing parent requirement already anchored to
  // this relationship (or this evidence type with no anchor yet) is UPDATED,
  // never duplicated.
  const existing = specs.find(
    (s) => s.evidenceType === evidenceType && (s.relationshipId === relationshipId || (!s.relationshipId && !s.assessorUserId)),
  );
  const desired: RequirementSpec = {
    evidenceType,
    relationshipRole: input.role,
    relationshipId,
    assessorUserId: (invitation.memberUserId as string | null) ?? null,
    requirementScope: "member_specific",
    discipline: input.discipline ?? null,
    subject: null,
    required: input.required !== false,
    dueAt: input.dueAt ?? null,
    waiverAllowed: true,
  };
  if (existing) {
    Object.assign(existing, desired);
  } else {
    specs.push(desired);
  }

  const requirement = await putParentRequirements(
    ctx,
    input.learnerId,
    specs,
    key,
    (row) => row.evidenceType === evidenceType && row.relationshipId === relationshipId,
  );
  return {
    invitation,
    requirement,
    partial: !requirement.ok,
    ...(requirement.ok ? {} : { failedLeg: "requirement" as const, retryable: requirement.retryable !== false }),
  };
}

/** PATCH — toggle required/optional and/or move the due date of one parent-managed requirement. */
export async function patchRequirement(
  ctx: SagaContext,
  input: Parameters<typeof patchRequirementSaga>[1],
): Promise<CompositeResult> {
  return reportPartial("update", await patchRequirementSaga(ctx, input), ctx);
}

async function patchRequirementSaga(
  ctx: SagaContext,
  input: {
    learnerId: string;
    requirementId: string;
    required?: boolean;
    dueAt?: string | null;
    idempotencyKey?: string;
  },
): Promise<CompositeResult> {
  const read = await readRequirements(ctx, input.learnerId);
  if (!read.ok) {
    return { invitation: null, requirement: read.leg, partial: true, failedLeg: "requirement", retryable: read.leg.retryable !== false };
  }
  const target = read.rows.find((r) => r.id === input.requirementId);
  if (!target) {
    return {
      invitation: null,
      requirement: { ok: false, status: 404, error: "requirement_not_found", retryable: false },
      partial: true,
      failedLeg: "requirement",
      retryable: false,
    };
  }
  if (target.source !== "parent") {
    // Parents manage only their own slice; org/system mandates are read-only here.
    return {
      invitation: null,
      requirement: { ok: false, status: 403, error: "requirement_not_parent_managed", retryable: false },
      partial: true,
      failedLeg: "requirement",
      retryable: false,
    };
  }

  const key =
    input.idempotencyKey ??
    (await idempotencyKeyFor([
      "patch-requirement",
      input.learnerId,
      input.requirementId,
      String(input.required ?? ""),
      String(input.dueAt ?? ""),
    ]));

  const specs = parentSlice(read.rows).map((row) => {
    const spec = toSpec(row);
    if (row.id === input.requirementId) {
      if (input.required !== undefined) spec.required = input.required;
      if (input.dueAt !== undefined) spec.dueAt = input.dueAt;
    }
    return spec;
  });

  const requirement = await putParentRequirements(
    ctx,
    input.learnerId,
    specs,
    key,
    (row) =>
      row.evidenceType === target.evidenceType &&
      row.relationshipId === (target.relationshipId ?? null) &&
      (row.assessorUserId ?? null) === (target.assessorUserId ?? null),
  );
  return {
    invitation: null,
    requirement,
    partial: !requirement.ok,
    ...(requirement.ok ? {} : { failedLeg: "requirement" as const, retryable: requirement.retryable !== false }),
  };
}

/** POST …/remind — resend the pending family-svc invitation behind a requirement. */
export async function remindContributor(
  ctx: SagaContext,
  input: Parameters<typeof remindContributorSaga>[1],
): Promise<CompositeResult> {
  return reportPartial("remind", await remindContributorSaga(ctx, input), ctx);
}

async function remindContributorSaga(
  ctx: SagaContext,
  input: { learnerId: string; requirementId: string; idempotencyKey?: string },
): Promise<CompositeResult> {
  const read = await readRequirements(ctx, input.learnerId);
  if (!read.ok) {
    return { invitation: read.leg, requirement: null, partial: true, failedLeg: "invitation", retryable: read.leg.retryable !== false };
  }
  const target = read.rows.find((r) => r.id === input.requirementId);
  if (!target || !target.relationshipId) {
    return {
      invitation: { ok: false, status: 404, error: target ? "requirement_has_no_invitation" : "requirement_not_found", retryable: false },
      requirement: null,
      partial: true,
      failedLeg: "invitation",
      retryable: false,
    };
  }
  const key =
    input.idempotencyKey ??
    (await idempotencyKeyFor(["remind", input.learnerId, input.requirementId]));
  const result = await upstream(
    ctx,
    ctx.familyBase,
    `/api/learners/${encodeURIComponent(input.learnerId)}/team/invitations/${encodeURIComponent(target.relationshipId)}/resend`,
    { method: "POST", body: {}, idempotencyKey: key },
  );
  if (!result.res || !result.res.ok) {
    const leg = failedLeg(result, "reminder_failed");
    return { invitation: leg, requirement: null, partial: true, failedLeg: "invitation", retryable: leg.retryable !== false };
  }
  return {
    invitation: {
      ok: true,
      status: result.res.status,
      invitationId: target.relationshipId,
      emailDelivery: result.body?.emailDelivery ?? null,
    },
    requirement: null,
    partial: false,
  };
}

/** POST …/replace — revoke the old invitation, invite the new contributor, re-anchor the requirement. */
export async function replaceContributor(
  ctx: SagaContext,
  input: Parameters<typeof replaceContributorSaga>[1],
): Promise<CompositeResult> {
  return reportPartial("replace", await replaceContributorSaga(ctx, input), ctx);
}

async function replaceContributorSaga(
  ctx: SagaContext,
  input: { learnerId: string; requirementId: string; email: string; idempotencyKey?: string },
): Promise<CompositeResult> {
  const read = await readRequirements(ctx, input.learnerId);
  if (!read.ok) {
    return { invitation: read.leg, requirement: null, partial: true, failedLeg: "invitation", retryable: read.leg.retryable !== false };
  }
  const target = read.rows.find((r) => r.id === input.requirementId);
  if (!target) {
    return {
      invitation: { ok: false, status: 404, error: "requirement_not_found", retryable: false },
      requirement: null,
      partial: true,
      failedLeg: "invitation",
      retryable: false,
    };
  }
  if (target.source !== "parent") {
    return {
      invitation: null,
      requirement: { ok: false, status: 403, error: "requirement_not_parent_managed", retryable: false },
      partial: true,
      failedLeg: "requirement",
      retryable: false,
    };
  }
  const role = (target.relationshipRole ?? "") as ContributorRole;
  if (!CONTRIBUTOR_EVIDENCE_TYPES.has(target.evidenceType ?? "") || !EVIDENCE_TYPE_FOR_ROLE[role]) {
    return {
      invitation: { ok: false, status: 400, error: "requirement_not_replaceable", retryable: false },
      requirement: null,
      partial: true,
      failedLeg: "invitation",
      retryable: false,
    };
  }

  const email = input.email.trim().toLowerCase();
  const key =
    input.idempotencyKey ??
    (await idempotencyKeyFor(["replace", input.learnerId, input.requirementId, email]));

  // 1) Best-effort revoke of the OLD pending invitation. 404/409 (already
  // gone / no longer pending) are tolerated — the replace still proceeds; the
  // outcome is recorded honestly on the leg either way.
  let cancelOutcome: Record<string, unknown> = { attempted: false };
  if (target.relationshipId) {
    const cancel = await upstream(
      ctx,
      ctx.familyBase,
      `/api/learners/${encodeURIComponent(input.learnerId)}/team/invitations/${encodeURIComponent(target.relationshipId)}/cancel`,
      { method: "POST", body: {}, idempotencyKey: key },
    );
    if (!cancel.res) {
      const leg = failedLeg(cancel, "revoke_failed");
      return { invitation: leg, requirement: null, partial: true, failedLeg: "invitation", retryable: true };
    }
    const tolerated = cancel.res.ok || cancel.res.status === 404 || cancel.res.status === 409;
    if (!tolerated) {
      const leg = failedLeg(cancel, "revoke_failed");
      return { invitation: leg, requirement: null, partial: true, failedLeg: "invitation", retryable: leg.retryable !== false };
    }
    cancelOutcome = { attempted: true, status: cancel.res.status, cancelled: cancel.res.ok };
  }

  // 2) New invitation (idempotent upstream by learner+role+email).
  const invitation = await inviteContributor(ctx, {
    learnerId: input.learnerId,
    role,
    email,
    idempotencyKey: key,
  });
  const invitationWithRevoke = { ...invitation, revokedPrevious: cancelOutcome };
  // The copy is the object the composite carries: keep the failed call's diagnostics with it.
  const invitationDiagnostics = legDiagnostics.get(invitation);
  if (invitationDiagnostics) legDiagnostics.set(invitationWithRevoke, invitationDiagnostics);
  if (!invitation.ok) {
    return {
      invitation: invitationWithRevoke,
      requirement: { ok: false, error: "skipped_invitation_failed", retryable: true },
      partial: true,
      failedLeg: "invitation",
      retryable: invitation.retryable !== false,
    };
  }

  // 3) Re-anchor the requirement to the new relationship.
  const newRelationshipId = invitation.invitationId as string | null;
  const specs = parentSlice(read.rows).map((row) => {
    const spec = toSpec(row);
    if (row.id === input.requirementId) {
      spec.relationshipId = newRelationshipId;
      spec.assessorUserId = (invitation.memberUserId as string | null) ?? null;
    }
    return spec;
  });
  const requirement = await putParentRequirements(
    ctx,
    input.learnerId,
    specs,
    key,
    (row) => row.evidenceType === target.evidenceType && row.relationshipId === newRelationshipId,
  );
  return {
    invitation: invitationWithRevoke,
    requirement,
    partial: !requirement.ok,
    ...(requirement.ok ? {} : { failedLeg: "requirement" as const, retryable: requirement.retryable !== false }),
  };
}
