/**
 * F5 — the case state machine (docs/product-success/feature-contracts.md#f5).
 *
 * Every mutation:
 *   1. loads the case, compares `expectedVersion` (409 STALE_VERSION),
 *   2. checks the move against `SUPPORT_CASE_TRANSITIONS` (409
 *      ILLEGAL_TRANSITION) — status changes only, a merge or an outcome
 *      record is not a transition,
 *   3. writes the row with the version CAS AND the append-only event in one
 *      transaction.
 *
 * Truth rules enforced here (not in the UI):
 *   * one open case per (learner, dedupKey): repeated signals MERGE; a
 *     signal on a CLOSED case reopens it only with materially new evidence
 *     (a finding/observation/recommendation id the case does not hold);
 *   * assignment / handoff require the assignee to ALREADY hold access
 *     (the injected `hasAccess`, backed by resolveLearnerAccess) — else
 *     409 ASSIGNEE_HAS_NO_ACCESS; assignment itself grants nothing;
 *   * an action needs a REAL receipt (recommendation id / session ref /
 *     request id) — else 400 RECEIPT_REQUIRED; a `recommendation_applied`
 *     action additionally needs that recommendation to be APPLIED;
 *   * acknowledging, assigning and notification delivery never resolve;
 *     `resolve` and `close(resolved_with_evidence)` need an applied-action
 *     receipt AND a recorded outcome check (409 CLOSURE_CRITERIA_UNMET
 *     lists what is missing);
 *   * notifications fan out ONLY on create/reopen and on escalation.
 */
import {
  SUPPORT_CASE_ACTION_KINDS,
  SUPPORT_CASE_CATEGORIES,
  SUPPORT_CASE_TRANSITIONS,
  SUPPORT_CASE_URGENCIES,
  type SupportCaseCategory,
  type SupportCaseStatus,
} from "@aivo/db";
import {
  ACCEPTED_CLOSURE_REASONS,
  daysFrom,
  hoursFrom,
  normalizeEscalationRoute,
  resolveSupportCasePolicy,
  type ClosureReason,
  type SupportCasePolicy,
} from "./policy.js";
import type { CasePatch, SupportCaseStore, SupportCaseTx } from "./store.js";
import {
  SAFE_INSTRUCTIONAL_POLICY,
  SupportCaseError,
  evidenceCount,
  newEvidence,
  normalizeEvidence,
  unionEvidence,
  type ActionOutcome,
  type CaseActor,
  type EvidenceRefs,
  type SupportCaseActionRecord,
  type SupportCaseRecord,
} from "./types.js";

export const ACTIVE_STATUSES: readonly SupportCaseStatus[] = [
  "open",
  "assigned",
  "acknowledged",
  "in_progress",
  "awaiting_outcome",
  "escalated",
];

const URGENCY_RANK: Record<string, number> = { routine: 0, elevated: 1, urgent: 2 };

export function isLegalTransition(from: SupportCaseStatus, to: SupportCaseStatus): boolean {
  return (SUPPORT_CASE_TRANSITIONS[from] ?? []).includes(to);
}

export function assertTransition(c: SupportCaseRecord, to: SupportCaseStatus): void {
  if (!isLegalTransition(c.status, to)) {
    throw new SupportCaseError(
      "ILLEGAL_TRANSITION",
      `support case ${c.id} cannot move from ${c.status} to ${to}`,
      { fields: [{ field: "status", code: `${c.status}->${to}` }] },
    );
  }
}

export function buildDedupKey(category: string, subjectKey?: string | null, skillId?: string | null): string {
  return `${category}:${subjectKey && subjectKey.length > 0 ? subjectKey : "*"}:${skillId && skillId.length > 0 ? skillId : "*"}`;
}

/** Closure criteria evaluation — the unmet list is what the 409 carries. */
export function unmetClosureCriteria(
  c: SupportCaseRecord,
  actions: SupportCaseActionRecord[],
): string[] {
  const unmet: string[] = [];
  if (c.closureCriteria.requiresAppliedAction && actions.length === 0) unmet.push("applied_action_receipt");
  if (c.closureCriteria.requiresOutcomeCheck && !actions.some((a) => a.outcome)) unmet.push("outcome_check");
  return unmet;
}

/** A receipt must point at something real: a recommendation, a session or a request. */
export function receiptReference(receipt: unknown): { recommendationId?: string; sessionRef?: string; requestId?: string } | null {
  if (!receipt || typeof receipt !== "object") return null;
  const r = receipt as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined);
  const ref = { recommendationId: str(r.recommendationId), sessionRef: str(r.sessionRef), requestId: str(r.requestId) };
  return ref.recommendationId || ref.sessionRef || ref.requestId ? ref : null;
}

export interface SignalInput {
  tenantId: string;
  learnerId: string;
  schoolId?: string | null;
  category: SupportCaseCategory;
  subjectKey?: string | null;
  skillId?: string | null;
  evidence: Partial<EvidenceRefs>;
  urgency?: string;
  safeguardingRef?: string | null;
  /** Verified source (service name) recorded on the event. */
  source: string;
}

export type SignalResult =
  | { case: SupportCaseRecord; created: true }
  | { case: SupportCaseRecord; created: false; merged: true }
  | { case: SupportCaseRecord; created: false; reopened: true }
  | { case: SupportCaseRecord; created: false; merged: false; ignored: true; reason: "no_new_evidence" };

export interface AccessProbe {
  userId: string;
  role: string;
  tenantId: string;
  learnerId: string;
  caseId: string;
}

export interface SupportCaseServiceDeps {
  store: SupportCaseStore;
  /** Does this user ALREADY hold an active relationship / admin scope with the learner? */
  hasAccess: (probe: AccessProbe) => Promise<boolean>;
  /** Existing recommendation lookup so a `recommendation_applied` receipt is real. */
  lookupRecommendation?: (id: string) => Promise<{ status: string; appliedReceipt?: unknown } | null | undefined>;
  now?: () => Date;
}

export class SupportCaseService {
  readonly store: SupportCaseStore;
  /** The ONLY access question the service asks: does the user already hold it? */
  readonly hasAccess: SupportCaseServiceDeps["hasAccess"];
  private readonly lookupRecommendation: SupportCaseServiceDeps["lookupRecommendation"];
  private readonly clock: () => Date;

  constructor(deps: SupportCaseServiceDeps) {
    this.store = deps.store;
    this.hasAccess = deps.hasAccess;
    this.lookupRecommendation = deps.lookupRecommendation;
    this.clock = deps.now ?? (() => new Date());
  }

  async policyFor(tx: SupportCaseTx, tenantId: string): Promise<SupportCasePolicy> {
    return resolveSupportCasePolicy(await tx.loadPolicyOverrides(tenantId));
  }

  /* ---------------------------------------------------------------- */
  /* Reads                                                             */
  /* ---------------------------------------------------------------- */

  async get(id: string): Promise<SupportCaseRecord | null> {
    return this.store.getCase(id);
  }

  async getWithHistory(id: string) {
    const c = await this.store.getCase(id);
    if (!c) return null;
    const [events, actions] = await Promise.all([this.store.listEvents(id), this.store.listActions(id)]);
    return { case: c, events, actions };
  }

  /* ---------------------------------------------------------------- */
  /* Signals                                                           */
  /* ---------------------------------------------------------------- */

  async ingestSignal(input: SignalInput, now: Date = this.clock()): Promise<SignalResult> {
    if (!(SUPPORT_CASE_CATEGORIES as readonly string[]).includes(input.category)) {
      throw new SupportCaseError("VALIDATION_FAILED", `unknown category ${String(input.category)}`, {
        fields: [{ field: "category", code: "invalid" }],
      });
    }
    const urgency =
      input.urgency && (SUPPORT_CASE_URGENCIES as readonly string[]).includes(input.urgency)
        ? input.urgency
        : "routine";
    const evidence = normalizeEvidence(input.evidence);
    const dedupKey = buildDedupKey(input.category, input.subjectKey, input.skillId);
    const actor: CaseActor = { actorId: `service:${input.source}`, actorRole: "service" };

    const attempt = async (tx: SupportCaseTx, retry: boolean): Promise<SignalResult> => {
      const open = await tx.findOpenCase(input.learnerId, dedupKey);
      if (open) {
        // MERGE — never a sibling, never a notification per attempt.
        const added = newEvidence(open.evidenceRefs, evidence);
        const updated = await tx.updateCase(
          open.id,
          open.version,
          {
            evidenceRefs: unionEvidence(open.evidenceRefs, evidence),
            signalCount: open.signalCount + 1,
            lastSignalAt: now,
            urgency: URGENCY_RANK[urgency] > URGENCY_RANK[open.urgency] ? urgency : open.urgency,
            safeguardingRef: open.safeguardingRef ?? input.safeguardingRef ?? null,
          },
          now,
        );
        if (!updated) throw new SupportCaseError("STALE_VERSION", "concurrent signal merge; retry", { retryable: true });
        await tx.appendEvent({
          caseId: open.id,
          kind: "signal_merged",
          ...actor,
          detail: { source: input.source, signalCount: updated.signalCount, newEvidence: added, urgency },
          createdAt: now,
        });
        return { case: updated, created: false, merged: true };
      }

      const closed = await tx.findLatestClosedCase(input.learnerId, dedupKey);
      if (closed) {
        const added = newEvidence(closed.evidenceRefs, evidence);
        if (evidenceCount(added) === 0) {
          // Nothing the case has not already weighed — record nothing.
          return { case: closed, created: false, merged: false, ignored: true, reason: "no_new_evidence" };
        }
        assertTransition(closed, "open");
        const policy = await this.policyFor(tx, closed.tenantId);
        const reopened = await tx.updateCase(
          closed.id,
          closed.version,
          {
            ...reopenPatch(now, policy),
            evidenceRefs: unionEvidence(closed.evidenceRefs, evidence),
            signalCount: closed.signalCount + 1,
            lastSignalAt: now,
            urgency,
            reopenCount: closed.reopenCount + 1,
          },
          now,
        );
        if (!reopened) throw new SupportCaseError("STALE_VERSION", "concurrent reopen; retry", { retryable: true });
        await tx.appendEvent({
          caseId: closed.id,
          kind: "reopened",
          ...actor,
          detail: { reason: "new_evidence", source: input.source, newEvidence: added, reopenCount: reopened.reopenCount },
          createdAt: now,
        });
        await this.notifyRouteStep(tx, reopened, "support_case_reopened", `case:${reopened.id}:reopened:${reopened.reopenCount}`);
        return { case: reopened, created: false, reopened: true };
      }

      const policy = await this.policyFor(tx, input.tenantId);
      const inserted = await tx.insertCase(
        {
          tenantId: input.tenantId,
          schoolId: input.schoolId ?? null,
          learnerId: input.learnerId,
          category: input.category,
          dedupKey,
          status: "open",
          urgency,
          safeguardingRef: input.safeguardingRef ?? null,
          subjectKey: input.subjectKey ?? null,
          skillId: input.skillId ?? null,
          evidenceRefs: evidence,
          signalCount: 1,
          lastSignalAt: now,
          ownerUserId: null,
          ownerRole: null,
          assignedAt: null,
          acknowledgedAt: null,
          nextAction: null,
          nextActionDueAt: null,
          reviewDeadlineAt: hoursFrom(now, policy.acknowledgeWithinHours),
          escalationRoute: policy.escalationRoute,
          escalationLevel: 0,
          closureCriteria: policy.closureCriteria,
          safePolicyApplied: null,
          resolvedAt: null,
          closedAt: null,
          closedBy: null,
          closureReason: null,
          reopenCount: 0,
        },
        now,
      );
      if (!inserted) {
        // Lost the open-dedup race to a concurrent signal: that row is the case.
        if (retry) throw new SupportCaseError("STALE_VERSION", "concurrent case creation; retry", { retryable: true });
        return attempt(tx, true);
      }
      await tx.appendEvent({
        caseId: inserted.id,
        kind: "created",
        ...actor,
        detail: { source: input.source, category: input.category, evidence, urgency, reviewDeadlineAt: inserted.reviewDeadlineAt?.toISOString() ?? null },
        createdAt: now,
      });
      await this.notifyRouteStep(tx, inserted, "support_case_opened", `case:${inserted.id}:opened`);
      return { case: inserted, created: true };
    };

    return this.store.transaction((tx) => attempt(tx, false));
  }

  /** Notify the first escalation-route role (or its named user) — never invents a reviewer. */
  private async notifyRouteStep(tx: SupportCaseTx, c: SupportCaseRecord, kind: string, dedupePrefix: string): Promise<boolean> {
    const step = c.escalationRoute[0];
    if (!step) return false;
    return tx.createNotificationTask({
      tenantId: c.tenantId,
      schoolId: c.schoolId,
      learnerId: c.learnerId,
      audienceUserId: step.userId ?? null,
      audienceRole: step.role,
      kind,
      title: `Support case needs a reviewer (${c.category})`,
      body: `A ${c.category} case for a learner in your scope is waiting for assignment.`,
      deepLink: { caseId: c.id, learnerId: c.learnerId, path: `/support-cases/${c.id}` },
      priority: c.urgency === "urgent" ? "high" : "normal",
      dedupeKey: `${dedupePrefix}:${step.userId ?? step.role}`,
    });
  }

  /* ---------------------------------------------------------------- */
  /* Human transitions                                                 */
  /* ---------------------------------------------------------------- */

  private async loadForMutation(tx: SupportCaseTx, id: string, expectedVersion: unknown): Promise<SupportCaseRecord> {
    const c = await tx.getCase(id);
    if (!c) throw new SupportCaseError("NOT_FOUND", "support case not found");
    if (!Number.isInteger(expectedVersion)) {
      throw new SupportCaseError("VALIDATION_FAILED", "expectedVersion (integer) is required", {
        fields: [{ field: "expectedVersion", code: "required" }],
      });
    }
    if (c.version !== expectedVersion) {
      throw new SupportCaseError("STALE_VERSION", `support case is at version ${c.version}, not ${String(expectedVersion)}`);
    }
    return c;
  }

  private async commit(tx: SupportCaseTx, c: SupportCaseRecord, patch: CasePatch, now: Date): Promise<SupportCaseRecord> {
    const updated = await tx.updateCase(c.id, c.version, patch, now);
    if (!updated) throw new SupportCaseError("STALE_VERSION", "support case changed concurrently");
    return updated;
  }

  async assign(
    id: string,
    actor: CaseActor,
    body: { expectedVersion?: unknown; ownerUserId?: unknown; ownerRole?: unknown; reviewDeadlineAt?: unknown; escalationRoute?: unknown },
    now: Date = this.clock(),
  ): Promise<SupportCaseRecord> {
    return this.store.transaction(async (tx) => {
      const c = await this.loadForMutation(tx, id, body.expectedVersion);
      const ownerUserId = requireString(body.ownerUserId, "ownerUserId");
      const ownerRole = requireString(body.ownerRole, "ownerRole").toLowerCase();
      if (ownerRole === "learner") {
        throw new SupportCaseError("VALIDATION_FAILED", "a learner cannot own a case", { fields: [{ field: "ownerRole", code: "invalid" }] });
      }
      assertTransition(c, "assigned");
      const route = body.escalationRoute !== undefined ? normalizeEscalationRoute(body.escalationRoute) : undefined;
      if (body.escalationRoute !== undefined && !route) {
        throw new SupportCaseError("VALIDATION_FAILED", "escalationRoute must be [{ level, role, userId? }]", { fields: [{ field: "escalationRoute", code: "invalid" }] });
      }
      await this.requireAssigneeAccess(c, ownerUserId, ownerRole);
      const policy = await this.policyFor(tx, c.tenantId);
      const deadline = optionalDate(body.reviewDeadlineAt, "reviewDeadlineAt") ?? hoursFrom(now, policy.acknowledgeWithinHours);
      const previous = c.ownerUserId;
      const updated = await this.commit(
        tx,
        c,
        {
          status: "assigned",
          ownerUserId,
          ownerRole,
          assignedAt: now,
          acknowledgedAt: null,
          reviewDeadlineAt: deadline,
          ...(route ? { escalationRoute: route } : {}),
        },
        now,
      );
      await tx.appendEvent({
        caseId: c.id,
        kind: previous ? "reassigned" : "assigned",
        ...actor,
        detail: { ownerUserId, ownerRole, previousOwnerUserId: previous, reviewDeadlineAt: deadline.toISOString(), from: c.status },
        createdAt: now,
      });
      if (deadline) {
        await tx.appendEvent({ caseId: c.id, kind: "deadline_set", ...actor, detail: { reviewDeadlineAt: deadline.toISOString() }, createdAt: now });
      }
      return updated;
    });
  }

  private async requireAssigneeAccess(c: SupportCaseRecord, userId: string, role: string): Promise<void> {
    const ok = await this.hasAccess({ userId, role, tenantId: c.tenantId, learnerId: c.learnerId, caseId: c.id });
    if (!ok) {
      throw new SupportCaseError(
        "ASSIGNEE_HAS_NO_ACCESS",
        "the assignee holds no active relationship or admin scope with this learner; assignment grants none",
        { fields: [{ field: "ownerUserId", code: "no_active_relationship" }] },
      );
    }
  }

  async acknowledge(
    id: string,
    actor: CaseActor,
    body: { expectedVersion?: unknown; nextAction?: unknown; nextActionDueAt?: unknown },
    now: Date = this.clock(),
  ): Promise<SupportCaseRecord> {
    return this.store.transaction(async (tx) => {
      const c = await this.loadForMutation(tx, id, body.expectedVersion);
      const nextAction = requireString(body.nextAction, "nextAction");
      const nextActionDueAt = requireDate(body.nextActionDueAt, "nextActionDueAt");
      assertTransition(c, "acknowledged");
      const updated = await this.commit(tx, c, { status: "acknowledged", acknowledgedAt: now, nextAction, nextActionDueAt }, now);
      // Acknowledgement is NOT resolution: only the status + due date move.
      await tx.appendEvent({ caseId: c.id, kind: "acknowledged", ...actor, detail: { nextActionDueAt: nextActionDueAt.toISOString() }, createdAt: now });
      return updated;
    });
  }

  async recordAction(
    id: string,
    actor: CaseActor,
    body: { expectedVersion?: unknown; kind?: unknown; receipt?: unknown; appliedAt?: unknown; outcomeCheckDueAt?: unknown },
    now: Date = this.clock(),
  ): Promise<{ case: SupportCaseRecord; action: SupportCaseActionRecord }> {
    const kind = requireString(body.kind, "kind");
    if (!(SUPPORT_CASE_ACTION_KINDS as readonly string[]).includes(kind)) {
      throw new SupportCaseError("VALIDATION_FAILED", `unknown action kind ${kind}`, { fields: [{ field: "kind", code: "invalid" }] });
    }
    const ref = receiptReference(body.receipt);
    if (!ref) {
      throw new SupportCaseError(
        "RECEIPT_REQUIRED",
        "receipt must reference a real applied recommendation (recommendationId), session (sessionRef) or request (requestId)",
        { fields: [{ field: "receipt", code: "required" }] },
      );
    }
    if (ref.recommendationId && this.lookupRecommendation) {
      const rec = await this.lookupRecommendation(ref.recommendationId);
      if (!rec) {
        throw new SupportCaseError("RECEIPT_REQUIRED", "receipt.recommendationId does not name a known recommendation", { fields: [{ field: "receipt.recommendationId", code: "not_found" }] });
      }
      if (kind === "recommendation_applied" && (rec.status !== "APPLIED" || !rec.appliedReceipt)) {
        throw new SupportCaseError("RECEIPT_REQUIRED", "receipt.recommendationId names a recommendation without an applied receipt", { fields: [{ field: "receipt.recommendationId", code: "not_applied" }] });
      }
    }
    return this.store.transaction(async (tx) => {
      const c = await this.loadForMutation(tx, id, body.expectedVersion);
      if (c.status === "closed") assertTransition(c, "in_progress"); // always illegal → 409
      const policy = await this.policyFor(tx, c.tenantId);
      const appliedAt = optionalDate(body.appliedAt, "appliedAt") ?? now;
      const outcomeCheckDueAt = optionalDate(body.outcomeCheckDueAt, "outcomeCheckDueAt") ?? daysFrom(appliedAt, policy.outcomeCheckDays);
      // Status progression: an applied intervention moves acknowledged →
      // in_progress → awaiting_outcome (each step a pinned transition).
      // Other active statuses keep their status; the receipt is recorded
      // either way and is what closure later needs.
      let status = c.status;
      const steps: SupportCaseStatus[] = [];
      if (status === "acknowledged" || status === "resolved") {
        assertTransition({ ...c, status }, "in_progress");
        status = "in_progress";
        steps.push(status);
      }
      if (status === "in_progress") {
        assertTransition({ ...c, status }, "awaiting_outcome");
        status = "awaiting_outcome";
        steps.push(status);
      }
      const action = await tx.insertAction({
        caseId: c.id,
        kind,
        receipt: { ...(body.receipt as Record<string, unknown>) },
        appliedBy: actor.actorId,
        appliedByRole: actor.actorRole,
        appliedAt,
        outcomeCheckDueAt,
      });
      const updated = await this.commit(tx, c, { status, ...(c.status === "resolved" ? { resolvedAt: null } : {}) }, now);
      await tx.appendEvent({
        caseId: c.id,
        kind: "action_recorded",
        ...actor,
        detail: { actionId: action.id, actionKind: kind, receipt: ref, from: c.status, to: status, steps, outcomeCheckDueAt: outcomeCheckDueAt.toISOString() },
        createdAt: now,
      });
      return { case: updated, action };
    });
  }

  async recordOutcome(
    id: string,
    actionId: string,
    actor: CaseActor,
    body: { expectedVersion?: unknown; observedAt?: unknown; evidenceIds?: unknown; verdict?: unknown },
    now: Date = this.clock(),
  ): Promise<{ case: SupportCaseRecord; action: SupportCaseActionRecord }> {
    const verdict = requireString(body.verdict, "verdict") as ActionOutcome["verdict"];
    if (!["improved", "unchanged", "worsened", "insufficient_evidence"].includes(verdict)) {
      throw new SupportCaseError("VALIDATION_FAILED", "verdict must be improved|unchanged|worsened|insufficient_evidence", { fields: [{ field: "verdict", code: "invalid" }] });
    }
    const observedAt = requireDate(body.observedAt, "observedAt");
    const evidenceIds = Array.isArray(body.evidenceIds) ? body.evidenceIds.filter((v): v is string => typeof v === "string" && v.length > 0) : [];
    return this.store.transaction(async (tx) => {
      const c = await this.loadForMutation(tx, id, body.expectedVersion);
      const existing = await tx.getAction(actionId);
      if (!existing || existing.caseId !== c.id) throw new SupportCaseError("NOT_FOUND", "action not found on this case");
      if (existing.outcome) {
        throw new SupportCaseError("ILLEGAL_TRANSITION", "outcome already recorded for this action", { fields: [{ field: "actionId", code: "outcome_recorded" }] });
      }
      const outcome: ActionOutcome = { observedAt: observedAt.toISOString(), evidenceIds, verdict };
      const action = await tx.updateAction(actionId, { outcome, outcomeRecordedAt: now });
      if (!action) throw new SupportCaseError("STALE_VERSION", "action changed concurrently");
      // Recording an outcome is evidence, not resolution — status stays.
      const updated = await this.commit(tx, c, {}, now);
      await tx.appendEvent({ caseId: c.id, kind: "outcome_recorded", ...actor, detail: { actionId, verdict, evidenceIds, observedAt: outcome.observedAt }, createdAt: now });
      return { case: updated, action };
    });
  }

  async handoff(
    id: string,
    actor: CaseActor,
    body: { expectedVersion?: unknown; toUserId?: unknown; toRole?: unknown; reason?: unknown },
    now: Date = this.clock(),
  ): Promise<SupportCaseRecord> {
    return this.store.transaction(async (tx) => {
      const c = await this.loadForMutation(tx, id, body.expectedVersion);
      const toUserId = requireString(body.toUserId, "toUserId");
      const toRole = requireString(body.toRole, "toRole").toLowerCase();
      const reason = requireString(body.reason, "reason");
      if (toRole === "learner") throw new SupportCaseError("VALIDATION_FAILED", "a learner cannot own a case", { fields: [{ field: "toRole", code: "invalid" }] });
      assertTransition(c, "assigned");
      await this.requireAssigneeAccess(c, toUserId, toRole);
      const policy = await this.policyFor(tx, c.tenantId);
      const deadline = hoursFrom(now, policy.acknowledgeWithinHours);
      const updated = await this.commit(
        tx,
        c,
        { status: "assigned", ownerUserId: toUserId, ownerRole: toRole, assignedAt: now, acknowledgedAt: null, reviewDeadlineAt: deadline },
        now,
      );
      await tx.appendEvent({
        caseId: c.id,
        kind: "handoff",
        ...actor,
        detail: { fromUserId: c.ownerUserId, toUserId, toRole, reason, from: c.status, reviewDeadlineAt: deadline.toISOString() },
        createdAt: now,
      });
      return updated;
    });
  }

  async resolve(
    id: string,
    actor: CaseActor,
    body: { expectedVersion?: unknown; reason?: unknown; evidenceIds?: unknown },
    now: Date = this.clock(),
  ): Promise<SupportCaseRecord> {
    return this.store.transaction(async (tx) => {
      const c = await this.loadForMutation(tx, id, body.expectedVersion);
      const reason = requireString(body.reason, "reason");
      assertTransition(c, "resolved");
      const actions = await tx.listActions(c.id);
      const unmet = unmetClosureCriteria(c, actions);
      if (unmet.length > 0) throw closureUnmet(unmet);
      const updated = await this.commit(tx, c, { status: "resolved", resolvedAt: now }, now);
      await tx.appendEvent({ caseId: c.id, kind: "resolved", ...actor, detail: { reason, evidenceIds: stringArray(body.evidenceIds), from: c.status }, createdAt: now });
      return updated;
    });
  }

  async close(
    id: string,
    actor: CaseActor & { isAdmin: boolean },
    body: { expectedVersion?: unknown; reason?: unknown; evidenceIds?: unknown; duplicateOf?: unknown; safeguardingRef?: unknown },
    now: Date = this.clock(),
  ): Promise<SupportCaseRecord> {
    return this.store.transaction(async (tx) => {
      const c = await this.loadForMutation(tx, id, body.expectedVersion);
      const reason = requireString(body.reason, "reason") as ClosureReason;
      assertTransition(c, "closed");
      const unmet: string[] = [];
      if (!c.closureCriteria.acceptedReasons.includes(reason) || !(ACCEPTED_CLOSURE_REASONS as readonly string[]).includes(reason)) {
        unmet.push("closure_reason_not_accepted");
      }
      const actions = await tx.listActions(c.id);
      const patch: CasePatch = { status: "closed", closedAt: now, closedBy: actor.actorId, closureReason: reason };
      if (reason === "resolved_with_evidence") {
        unmet.push(...unmetClosureCriteria(c, actions));
      } else if (unmet.length === 0) {
        // Administrative closures are an admin's call, never the owner's alone.
        if (!actor.isAdmin) unmet.push("administrative_closure_requires_admin");
        if (reason === "duplicate_of" && !requireOptionalString(body.duplicateOf)) unmet.push("duplicate_of_case_id");
        if (reason === "safeguarding_handoff") {
          const ref = requireOptionalString(body.safeguardingRef) ?? c.safeguardingRef;
          if (!ref) unmet.push("safeguarding_ref");
          else patch.safeguardingRef = ref; // stored, never acted on here
        }
      }
      if (unmet.length > 0) throw closureUnmet(unmet);
      const updated = await this.commit(tx, c, patch, now);
      await tx.appendEvent({
        caseId: c.id,
        kind: "closed",
        ...actor,
        detail: { reason, evidenceIds: stringArray(body.evidenceIds), duplicateOf: requireOptionalString(body.duplicateOf) ?? null, from: c.status, actionCount: actions.length, outcomeCount: actions.filter((a) => a.outcome).length },
        createdAt: now,
      });
      return updated;
    });
  }

  async reopen(
    id: string,
    actor: CaseActor,
    body: { expectedVersion?: unknown; reason?: unknown; evidenceIds?: unknown },
    now: Date = this.clock(),
  ): Promise<SupportCaseRecord> {
    return this.store.transaction(async (tx) => {
      const c = await this.loadForMutation(tx, id, body.expectedVersion);
      const reason = requireString(body.reason, "reason");
      assertTransition(c, "open");
      const policy = await this.policyFor(tx, c.tenantId);
      const updated = await this.commit(tx, c, { ...reopenPatch(now, policy), reopenCount: c.reopenCount + 1 }, now);
      await tx.appendEvent({ caseId: c.id, kind: "reopened", ...actor, detail: { reason, evidenceIds: stringArray(body.evidenceIds), reopenCount: updated.reopenCount }, createdAt: now });
      await this.notifyRouteStep(tx, updated, "support_case_reopened", `case:${updated.id}:reopened:${updated.reopenCount}`);
      return updated;
    });
  }

  async setAvailability(
    tenantId: string,
    userId: string,
    actor: CaseActor,
    body: { status?: unknown; from?: unknown; until?: unknown; backupUserId?: unknown; note?: unknown },
    now: Date = this.clock(),
  ) {
    const status = requireString(body.status, "status").toLowerCase();
    if (status !== "available" && status !== "on_leave") {
      throw new SupportCaseError("VALIDATION_FAILED", "status must be available|on_leave", { fields: [{ field: "status", code: "invalid" }] });
    }
    const backupUserId = requireOptionalString(body.backupUserId) ?? null;
    if (backupUserId === userId) {
      throw new SupportCaseError("VALIDATION_FAILED", "backupUserId cannot be the reviewer", { fields: [{ field: "backupUserId", code: "invalid" }] });
    }
    return this.store.upsertAvailability(
      {
        tenantId,
        userId,
        status,
        from: optionalDate(body.from, "from") ?? null,
        until: optionalDate(body.until, "until") ?? null,
        backupUserId,
        note: requireOptionalString(body.note) ?? null,
        updatedBy: actor.actorId,
      },
      now,
    );
  }

  /* ---------------------------------------------------------------- */
  /* Job-side transitions (sweep)                                      */
  /* ---------------------------------------------------------------- */

  /**
   * Step the case up its escalation route, or — when the route is
   * exhausted — mark it reviewer_unavailable and RECORD the existing safe
   * instructional policy. Never invents a reviewer. Idempotent per
   * (case, level) through the event key + the notification dedupe key.
   */
  async escalate(
    tx: SupportCaseTx,
    c: SupportCaseRecord,
    reason: string,
    now: Date,
  ): Promise<"escalated" | "reviewer_unavailable" | "skipped"> {
    const policy = await this.policyFor(tx, c.tenantId);
    const actor: CaseActor = { actorId: "service:support-case-sweep", actorRole: "service" };
    const nextLevel = c.escalationLevel + 1;
    const step = c.escalationRoute.find((s) => s.level === nextLevel);
    const dropOwner = reason !== "acknowledgement_overdue";
    if (!step) {
      if (isLegalTransition(c.status, "reviewer_unavailable")) {
        const safePolicyApplied = c.safePolicyApplied ?? {
          policy: SAFE_INSTRUCTIONAL_POLICY,
          appliedAt: now.toISOString(),
          reason: `no_qualified_reviewer:${reason}`,
        };
        const updated = await tx.updateCase(
          c.id,
          c.version,
          { status: "reviewer_unavailable", ownerUserId: null, ownerRole: null, acknowledgedAt: null, reviewDeadlineAt: null, safePolicyApplied },
          now,
        );
        if (!updated) return "skipped";
        await tx.appendEvent({ caseId: c.id, kind: "reviewer_unavailable", ...actor, detail: { reason, level: c.escalationLevel, routeExhausted: true, from: c.status }, eventKey: `case:${c.id}:reviewer_unavailable:v${c.version}`, createdAt: now });
        if (!c.safePolicyApplied) {
          await tx.appendEvent({ caseId: c.id, kind: "safe_policy_applied", ...actor, detail: { ...safePolicyApplied }, eventKey: `case:${c.id}:safe_policy_applied:v${c.version}`, createdAt: now });
        }
        return "reviewer_unavailable";
      }
      if (isLegalTransition(c.status, "escalated")) {
        // in_progress / awaiting_outcome cannot go straight to
        // reviewer_unavailable; one pinned step first, the next sweep finishes.
        const updated = await tx.updateCase(c.id, c.version, { status: "escalated", ...(dropOwner ? { ownerUserId: null, ownerRole: null, acknowledgedAt: null } : {}), reviewDeadlineAt: now }, now);
        if (!updated) return "skipped";
        await tx.appendEvent({ caseId: c.id, kind: "escalated", ...actor, detail: { reason, level: c.escalationLevel, routeExhausted: true, from: c.status }, eventKey: `case:${c.id}:escalated:exhausted:v${c.version}`, createdAt: now });
        return "escalated";
      }
      return "skipped";
    }
    if (c.status !== "escalated" && !isLegalTransition(c.status, "escalated")) return "skipped";
    const deadline = hoursFrom(now, policy.escalationStepHours);
    const updated = await tx.updateCase(
      c.id,
      c.version,
      { status: "escalated", escalationLevel: nextLevel, reviewDeadlineAt: deadline, ...(dropOwner ? { ownerUserId: null, ownerRole: null, acknowledgedAt: null } : {}) },
      now,
    );
    if (!updated) return "skipped";
    await tx.appendEvent({
      caseId: c.id,
      kind: "escalated",
      ...actor,
      detail: { reason, level: nextLevel, role: step.role, userId: step.userId ?? null, from: c.status, reviewDeadlineAt: deadline.toISOString() },
      eventKey: `case:${c.id}:escalated:${nextLevel}:r${c.reopenCount}`,
      createdAt: now,
    });
    await tx.createNotificationTask({
      tenantId: c.tenantId,
      schoolId: c.schoolId,
      learnerId: c.learnerId,
      audienceUserId: step.userId ?? null,
      audienceRole: step.role,
      kind: "support_case_escalated",
      title: `Support case escalated to level ${nextLevel} (${c.category})`,
      body: `A ${c.category} case has had no acknowledged reviewer and needs a ${step.role} to take it.`,
      deepLink: { caseId: c.id, learnerId: c.learnerId, level: nextLevel, path: `/support-cases/${c.id}` },
      priority: c.urgency === "urgent" ? "high" : "normal",
      dedupeKey: `case:${c.id}:escalated:${nextLevel}`,
    });
    return "escalated";
  }

  /** Leave / revoked-access reassignment to a backup who ALREADY holds access. */
  async reassignToBackup(tx: SupportCaseTx, c: SupportCaseRecord, backupUserId: string, reason: string, now: Date): Promise<boolean> {
    if (!c.ownerRole || !isLegalTransition(c.status, "assigned")) return false;
    const ok = await this.hasAccess({ userId: backupUserId, role: c.ownerRole, tenantId: c.tenantId, learnerId: c.learnerId, caseId: c.id });
    if (!ok) return false;
    const policy = await this.policyFor(tx, c.tenantId);
    const deadline = hoursFrom(now, policy.acknowledgeWithinHours);
    const updated = await tx.updateCase(
      c.id,
      c.version,
      { status: "assigned", ownerUserId: backupUserId, assignedAt: now, acknowledgedAt: null, reviewDeadlineAt: deadline },
      now,
    );
    if (!updated) return false;
    await tx.appendEvent({
      caseId: c.id,
      kind: "reassigned",
      actorId: "service:support-case-sweep",
      actorRole: "service",
      detail: { reason, previousOwnerUserId: c.ownerUserId, ownerUserId: backupUserId, ownerRole: c.ownerRole, from: c.status, reviewDeadlineAt: deadline.toISOString() },
      eventKey: `case:${c.id}:reassigned:v${c.version}`,
      createdAt: now,
    });
    return true;
  }
}

/* ------------------------------------------------------------------ */
/* helpers                                                              */
/* ------------------------------------------------------------------ */

function reopenPatch(now: Date, policy: SupportCasePolicy): CasePatch {
  return {
    status: "open",
    ownerUserId: null,
    ownerRole: null,
    assignedAt: null,
    acknowledgedAt: null,
    nextAction: null,
    nextActionDueAt: null,
    reviewDeadlineAt: hoursFrom(now, policy.acknowledgeWithinHours),
    escalationLevel: 0,
    safePolicyApplied: null,
    resolvedAt: null,
    closedAt: null,
    closedBy: null,
    closureReason: null,
  };
}

function closureUnmet(unmet: string[]): SupportCaseError {
  return new SupportCaseError("CLOSURE_CRITERIA_UNMET", `closure criteria unmet: ${unmet.join(", ")}`, {
    fields: unmet.map((code) => ({ field: "closureCriteria", code })),
  });
}

function requireString(v: unknown, field: string): string {
  if (typeof v !== "string" || v.trim().length === 0) {
    throw new SupportCaseError("VALIDATION_FAILED", `${field} is required`, { fields: [{ field, code: "required" }] });
  }
  return v.trim();
}

function requireOptionalString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined;
}

function stringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0) : [];
}

function optionalDate(v: unknown, field: string): Date | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  const d = v instanceof Date ? v : new Date(String(v));
  if (Number.isNaN(d.getTime())) {
    throw new SupportCaseError("VALIDATION_FAILED", `${field} must be an ISO timestamp`, { fields: [{ field, code: "invalid" }] });
  }
  return d;
}

function requireDate(v: unknown, field: string): Date {
  const d = optionalDate(v, field);
  if (!d) throw new SupportCaseError("VALIDATION_FAILED", `${field} is required`, { fields: [{ field, code: "required" }] });
  return d;
}

