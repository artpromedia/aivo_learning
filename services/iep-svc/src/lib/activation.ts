/**
 * The ONE authoritative activation operation.
 *
 * Before this module a version could become the plan's legal record three
 * ways, each with its own rules: the dedicated activation route (versions.ts
 * — full gate), the amendment saga (`activateVersion` — a bare pointer flip
 * with no duty handling and no events), and the generic lifecycle transition
 * (plans.ts — `approved` -> `active` with no version, signature, consent or
 * duty check at all). Every path now commits through
 * `commitVersionActivation`, and the generic transition refuses to produce
 * an active plan.
 *
 * Inside the caller's transaction, under one lock order (consent -> version
 * -> plan, the order every writer of these rows takes), it:
 *   1. holds the target version and requires it to be the exact record the
 *      caller validated: still a draft, same plan, same content hash;
 *   2. holds the plan and requires the expected head (lifecycle state AND the
 *      active pointer the caller saw — a competing activation or amendment
 *      that moved the head loses);
 *   3. re-evaluates the shared signer policy on that exact content;
 *   4. carries the prior version's live implementation duties forward onto
 *      the matching copied subjects (amendments), then proves every subject
 *      that needs an implementer has one;
 *   5. supersedes the prior version and its duties, materializes named
 *      providers, moves the active pointer and lifecycle state, records the
 *      transition, and enqueues every event — all or nothing.
 *
 * A refusal writes NOTHING: the work runs under a savepoint that is rolled
 * back, so a caller holding a larger transaction (the saga) keeps going.
 */
import { and, asc, eq, getTableName, inArray } from "drizzle-orm";
import { notifyParentAccommodationsAppliedOnActivation } from "./accommodation-notifications.js";
import {
  spedExcusals,
  spedIepPlans,
  spedIepVersions,
  spedImplementationResponsibilities,
  spedLifecycleTransitions,
  spedMeetingParticipants,
  spedMeetings,
  users,
  type SpedIepPlanRow,
} from "@aivo/db";
import { EVENTS } from "@aivo/events";
import { enqueueOutboxEvent } from "./outbox.js";
import {
  evaluateImplementationCoverage,
  IMPLEMENTER_IDENTITY_ROLES,
  LIVE_RESPONSIBILITY_STATES,
  RESPONSIBILITY_SUBJECT_TABLES,
  type ImplementationCoverage,
  type ResponsibilitySubjectKind,
  type UncoveredSubject,
} from "./implementation.js";
import { evaluateSignerPolicy, signerPolicyAllowsActivation, type SignerPolicyResult } from "./signer-policy.js";
import { VERSION_COPY_SOURCE } from "./version-lineage.js";
import { FEDERAL_BASELINE_PACK } from "../domain/compliance/packs/federal-baseline.js";

/** Columns that identify or audit a row rather than describe its legal content. */
const NON_CONTENT_COLUMNS = new Set([
  "id",
  "tenantId",
  "districtId",
  "schoolId",
  "learnerId",
  "planId",
  "versionId",
  "createdAt",
  "createdBy",
  "updatedAt",
  "updatedBy",
  "source",
  "supersededById",
  "correctionOfId",
  "correctionReason",
  "dataClassification",
  "retentionClass",
  "sourceSystem",
  "sourceTable",
  "sourceId",
  "migrationRunId",
  "sourceDigest",
  // Cross-references are re-pointed at the copy; they are identity, not content.
  "goalId",
  "objectiveId",
  "measurementPlanId",
]);

function contentOnly(row: Record<string, unknown>): string {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(row).sort()) {
    if (NON_CONTENT_COLUMNS.has(key)) continue;
    const v = row[key];
    out[key] = v instanceof Date ? v.toISOString() : v;
  }
  return JSON.stringify(out);
}

/** True when two rows describe the same legal content (identity/audit columns ignored). */
export function sameSubjectContent(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  return contentOnly(a) === contentOnly(b);
}

/* -------------------------------- Meetings -------------------------------- */

export const MEETING_TYPE_FOR_REASON: Record<string, string | undefined> = {
  initial: "initial_iep",
  annual_review: "annual_review",
  reevaluation: "reevaluation",
  amendment: "amendment",
};

export interface ActivationMeetingVerdict {
  meetingId: string | null;
  /** Why no meeting qualifies; null when one does. */
  finding: string | null;
  /** Required role -> attended, or validly excused with written parent agreement. */
  roleSatisfied: Record<string, boolean>;
}

/**
 * The one meeting validator for activation. Whether the caller names a
 * meeting or lets the service pick the latest, the SAME conditions apply:
 * the meeting belongs to this tenant and plan, is of the type this version's
 * reason requires, and was actually held. A named meeting that fails any of
 * them is refused with the reason — it never silently falls back to another
 * meeting, and it is never accepted on its id alone.
 */
export async function resolveActivationMeeting(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  input: {
    plan: Pick<SpedIepPlanRow, "id" | "tenantId">;
    meetingType: string;
    meetingId?: string;
    /**
     * The required-role rules in force for the tenant (the federal baseline
     * tightened by any active state / district overlay —
     * `lib/active-compliance.ts`). Defaults to the federal baseline alone.
     */
    requiredRoles?: readonly { meetingType: string; role: string; excusable: boolean }[];
  },
): Promise<ActivationMeetingVerdict> {
  const { plan, meetingType, meetingId } = input;
  const requiredRoles = input.requiredRoles ?? FEDERAL_BASELINE_PACK.requiredRoles;
  let meeting: typeof spedMeetings.$inferSelect | undefined;
  let finding: string | null = null;
  if (meetingId) {
    const [named] = await db.select().from(spedMeetings).where(and(eq(spedMeetings.id, meetingId), eq(spedMeetings.tenantId, plan.tenantId)));
    if (!named || named.planId !== plan.id) {
      finding = "The selected meeting is not a meeting of this plan.";
    } else if (named.meetingType !== meetingType) {
      finding = `The selected meeting is a "${named.meetingType}" meeting — this version requires a held "${meetingType}" meeting.`;
    } else if (named.status !== "held") {
      finding = `The selected meeting is "${named.status}", not held.`;
    } else {
      meeting = named;
    }
  } else {
    const rows = await db
      .select()
      .from(spedMeetings)
      .where(and(eq(spedMeetings.tenantId, plan.tenantId), eq(spedMeetings.planId, plan.id), eq(spedMeetings.meetingType, meetingType), eq(spedMeetings.status, "held")));
    // Latest held meeting; a held meeting with no recorded time sorts last.
    rows.sort((a: typeof spedMeetings.$inferSelect, b: typeof spedMeetings.$inferSelect) => (b.agreedTime?.getTime() ?? 0) - (a.agreedTime?.getTime() ?? 0));
    meeting = rows[0];
    if (!meeting) finding = `No held "${meetingType}" meeting is recorded for this plan.`;
  }

  const roleSatisfied: Record<string, boolean> = {};
  if (meeting) {
    const participants: (typeof spedMeetingParticipants.$inferSelect)[] = await db.select().from(spedMeetingParticipants).where(eq(spedMeetingParticipants.meetingId, meeting.id));
    const excusals: (typeof spedExcusals.$inferSelect)[] = await db.select().from(spedExcusals).where(eq(spedExcusals.meetingId, meeting.id));
    for (const rule of requiredRoles) {
      if (rule.meetingType !== "*" && rule.meetingType !== meetingType) continue;
      // A held meeting's attendance is who ATTENDED — an RSVP ("confirmed")
      // is an intention recorded before the meeting, not attendance.
      const attended = participants.some((p) => p.displayRole === rule.role && p.attendance === "attended");
      const validExcusal = rule.excusable && excusals.some((ex) => ex.role === rule.role && ex.state === "parent_agreed");
      // A role required by more than one layer is satisfied only if every
      // rule for it is (an overlay may make a role non-excusable).
      roleSatisfied[rule.role] = (roleSatisfied[rule.role] ?? true) && (attended || validExcusal);
    }
  }
  return { meetingId: meeting?.id ?? null, finding, roleSatisfied };
}

/* ------------------------------ Duty carry-over ---------------------------- */

interface CarriedDuty {
  responsibilityId: string;
  carriedFromId: string;
  personId: string;
  subjectKind: string;
  subjectId: string;
  state: string;
  /** Why the carried duty needs a fresh acknowledgement, when it does. */
  reackReason: "subject_changed" | "was_blocked" | null;
}

/**
 * Carry the prior active version's live duties onto the version being
 * activated, following the copy provenance stamped by `lib/amendment.ts`.
 *
 *   - subject copied forward UNCHANGED, duty acknowledged -> carried as
 *     acknowledged (the earlier receipt still describes the same content;
 *     the new row points back at the row that holds it);
 *   - subject copied forward but CHANGED, or the duty was pending/blocked
 *     -> carried to the same person as `pending_ack` (they must see the
 *     new content);
 *   - subject not on the new version (retired, or authored fresh) -> not
 *     carried; the coverage check then decides whether activation may
 *     proceed;
 *   - assignee no longer an implementer in this tenant -> not carried.
 */
async function carryDutiesForward(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  input: { plan: SpedIepPlanRow; priorVersionId: string; version: typeof spedIepVersions.$inferSelect; actorId: string | null; now: Date },
): Promise<CarriedDuty[]> {
  const { plan, priorVersionId, version, actorId, now } = input;
  const live: (typeof spedImplementationResponsibilities.$inferSelect)[] = await tx
    .select()
    .from(spedImplementationResponsibilities)
    .where(and(eq(spedImplementationResponsibilities.versionId, priorVersionId), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES])));
  if (live.length === 0) return [];

  const alreadyOnNew: { personId: string; subjectKind: string; subjectId: string }[] = await tx
    .select({ personId: spedImplementationResponsibilities.personId, subjectKind: spedImplementationResponsibilities.subjectKind, subjectId: spedImplementationResponsibilities.subjectId })
    .from(spedImplementationResponsibilities)
    .where(and(eq(spedImplementationResponsibilities.versionId, version.id), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES])));
  const present = new Set(alreadyOnNew.map((r) => `${r.personId}:${r.subjectKind}:${r.subjectId}`));

  const personIds = [...new Set(live.map((d) => d.personId))];
  const people: { id: string; role: string }[] = await tx
    .select({ id: users.id, role: users.role })
    .from(users)
    .where(and(eq(users.tenantId, plan.tenantId), inArray(users.id, personIds)));
  const eligible = new Set(people.filter((p) => IMPLEMENTER_IDENTITY_ROLES.has(String(p.role).toUpperCase())).map((p) => p.id));

  const carried: CarriedDuty[] = [];
  for (const duty of live) {
    if (!eligible.has(duty.personId)) continue;
    const table = RESPONSIBILITY_SUBJECT_TABLES[duty.subjectKind as ResponsibilitySubjectKind];
    if (!table) continue;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const t = table as any;
    const [copy] = await tx
      .select()
      .from(t)
      .where(and(eq(t.versionId, version.id), eq(t.sourceSystem, VERSION_COPY_SOURCE), eq(t.sourceTable, getTableName(table)), eq(t.sourceId, duty.subjectId)))
      .limit(1);
    if (!copy) continue;
    if (present.has(`${duty.personId}:${duty.subjectKind}:${copy.id}`)) continue;
    const [original] = await tx.select().from(t).where(eq(t.id, duty.subjectId)).limit(1);
    const unchanged = !!original && sameSubjectContent(original, copy);
    const keepAck = unchanged && duty.state === "acknowledged";
    const reackReason: CarriedDuty["reackReason"] = keepAck ? null : !unchanged ? "subject_changed" : duty.state === "blocked" ? "was_blocked" : null;
    const [inserted] = await tx
      .insert(spedImplementationResponsibilities)
      .values({
        tenantId: plan.tenantId,
        districtId: plan.districtId,
        schoolId: plan.schoolId,
        learnerId: plan.learnerId,
        planId: plan.id,
        versionId: version.id,
        personId: duty.personId,
        staffRole: duty.staffRole,
        subjectKind: duty.subjectKind,
        subjectId: copy.id,
        subjectSummary: duty.subjectSummary,
        classContext: duty.classContext,
        state: keepAck ? "acknowledged" : "pending_ack",
        acknowledgedAt: keepAck ? duty.acknowledgedAt : null,
        acknowledgementNote: keepAck ? duty.acknowledgementNote : null,
        effectiveStart: version.effectiveStart ?? duty.effectiveStart,
        effectiveEnd: version.effectiveEnd ?? duty.effectiveEnd,
        assignedBy: duty.assignedBy,
        assignedAt: now,
        revision: 1,
        createdBy: actorId,
        source: "system",
        // Attributable history: the row this duty (and any acknowledgement
        // it keeps) was carried from stays on record under the old version.
        sourceSystem: VERSION_COPY_SOURCE,
        sourceTable: getTableName(spedImplementationResponsibilities),
        sourceId: duty.id,
      })
      .returning({ id: spedImplementationResponsibilities.id, state: spedImplementationResponsibilities.state });
    present.add(`${duty.personId}:${duty.subjectKind}:${copy.id}`);
    carried.push({ responsibilityId: inserted.id, carriedFromId: duty.id, personId: duty.personId, subjectKind: duty.subjectKind, subjectId: copy.id, state: inserted.state, reackReason });
  }
  return carried;
}

class PreviewRollback extends Error {
  constructor(readonly coverage: ImplementationCoverage) {
    super("activation preview rollback");
  }
}

/**
 * The implementation coverage `versionId` WOULD have at activation: the
 * prior active version's duties are carried forward exactly as the commit
 * does, coverage is evaluated, and the whole thing is rolled back. The gate
 * report and the commit therefore agree on what is covered, and a preview
 * never writes a row.
 */
export async function previewImplementationCoverage(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  db: any,
  input: { plan: SpedIepPlanRow; version: typeof spedIepVersions.$inferSelect; actorId: string | null },
): Promise<ImplementationCoverage> {
  const priorVersionId = input.plan.activeVersionId;
  if (!priorVersionId || priorVersionId === input.version.id) return evaluateImplementationCoverage(db, input.version.id);
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await db.transaction(async (tx: any) => {
      await carryDutiesForward(tx, { plan: input.plan, priorVersionId, version: input.version, actorId: input.actorId, now: new Date() });
      throw new PreviewRollback(await evaluateImplementationCoverage(tx, input.version.id));
    });
  } catch (err) {
    if (err instanceof PreviewRollback) return err.coverage;
    throw err;
  }
  /* c8 ignore next */
  throw new Error("activation preview did not roll back");
}

/* --------------------------------- Commit --------------------------------- */

export type ActivationConflict =
  | "content_changed"
  | "plan_head_changed"
  | "signatures_incomplete"
  | "responsibilities_uncovered";

export interface CommitActivationInput {
  /** The plan row as the caller read it; re-read and held inside. */
  plan: SpedIepPlanRow;
  versionId: string;
  /** The content hash the caller validated (gate, signatures, consent pins). */
  expectedContentHash: string;
  /** Lifecycle states the plan may be in for this activation. */
  allowedPlanStates: readonly string[];
  /**
   * The active version the caller saw (null = none). When given, a plan
   * whose active pointer moved since is refused as `plan_head_changed`.
   */
  expectedActiveVersionId?: string | null;
  /** `not_required` only for a minor amendment, whose chain needs no re-signature. */
  signatures: "required" | "not_required";
  actorId: string | null;
  authorityBasis?: string | null;
  correlationId?: string;
  reason: string;
  now?: Date;
}

export type CommitActivationResult =
  | {
      ok: true;
      plan: SpedIepPlanRow;
      version: typeof spedIepVersions.$inferSelect;
      priorActiveVersionId: string | null;
      responsibilitiesDelivered: number;
      carriedForward: CarriedDuty[];
      namedProviderAssignments: number;
    }
  | {
      ok: false;
      conflict: ActivationConflict;
      detail: string;
      uncovered?: UncoveredSubject[];
      signerPolicy?: SignerPolicyResult;
    };

class ActivationRefused extends Error {
  constructor(readonly result: Extract<CommitActivationResult, { ok: false }>) {
    super(`activation refused: ${result.conflict}`);
  }
}

function refuse(conflict: ActivationConflict, detail: string, extra: Partial<Extract<CommitActivationResult, { ok: false }>> = {}): never {
  throw new ActivationRefused({ ok: false, conflict, detail, ...extra });
}

/**
 * Commit `versionId` as the plan's active legal version. MUST be called with
 * a transaction handle; every write happens under a savepoint so a refusal
 * leaves the caller's transaction clean and usable.
 */
export async function commitVersionActivation(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any,
  input: CommitActivationInput,
): Promise<CommitActivationResult> {
  const now = input.now ?? new Date();
  const planId = input.plan.id;
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return await tx.transaction(async (sp: any) => {
      // 1. Hold the version. An in-flight draft edit (which locks this row to
      // restamp the hash) commits first and is then seen here as drift; an
      // edit arriving second waits and is refused as "not a draft".
      const [version]: (typeof spedIepVersions.$inferSelect)[] = await sp.select().from(spedIepVersions).where(eq(spedIepVersions.id, input.versionId)).for("update");
      if (!version || version.planId !== planId || version.state !== "draft" || version.contentHash !== input.expectedContentHash) {
        refuse("content_changed", !version || version.planId !== planId ? "The version is not a version of this plan." : version.state !== "draft" ? `The version is "${version.state}", not a draft.` : "The version's content changed after it was validated.");
      }

      // 2. Hold the plan head — the version rows it points at FIRST, then
      // the plan row. Versions-before-plan is the order every other writer
      // of these rows takes (the consent decision holds the bound version,
      // then the plan); taking the plan first here would let a concurrent
      // decision on the base version deadlock against this commit.
      const activeRows: (typeof spedIepVersions.$inferSelect)[] = await sp
        .select()
        .from(spedIepVersions)
        .where(and(eq(spedIepVersions.planId, planId), eq(spedIepVersions.state, "active")))
        .orderBy(asc(spedIepVersions.id))
        .for("update");
      const [plan]: SpedIepPlanRow[] = await sp.select().from(spedIepPlans).where(eq(spedIepPlans.id, planId)).for("update");
      if (!plan || !input.allowedPlanStates.includes(plan.lifecycleState)) {
        refuse("plan_head_changed", `Plan lifecycle is "${plan?.lifecycleState ?? "missing"}" — this activation requires ${input.allowedPlanStates.map((s) => `"${s}"`).join(" or ")}.`);
      }
      if (activeRows.length > 1) {
        refuse("plan_head_changed", "The plan has more than one active version — reconcile the plan head before activating.");
      }
      const priorActive = activeRows[0] ?? null;
      if ((plan.activeVersionId ?? null) !== (priorActive?.id ?? null)) {
        refuse("plan_head_changed", "The plan's active pointer does not match its active version — reconcile the plan head before activating.");
      }
      if (input.expectedActiveVersionId !== undefined && (input.expectedActiveVersionId ?? null) !== (priorActive?.id ?? null)) {
        refuse("plan_head_changed", "Another version became the plan's active version while this activation was being prepared.");
      }

      // 3. Signatures on the exact content, re-read under the locks.
      if (input.signatures === "required") {
        const signerPolicy = await evaluateSignerPolicy(sp, { planId, versionId: version.id, contentHash: version.contentHash });
        const verdict = signerPolicyAllowsActivation(signerPolicy);
        if (!verdict.ok) refuse("signatures_incomplete", verdict.finding ?? "Required signatures are incomplete.", { signerPolicy });
      }

      // 4. Duties: carry forward, then prove coverage on what is now there.
      const carriedForward = priorActive ? await carryDutiesForward(sp, { plan, priorVersionId: priorActive.id, version, actorId: input.actorId, now }) : [];
      const coverage = await evaluateImplementationCoverage(sp, version.id);
      if (coverage.uncovered.length > 0) {
        refuse(
          "responsibilities_uncovered",
          `${coverage.uncovered.length} item(s) requiring an implementer have no responsibility assigned: ${coverage.uncovered.map((u) => `${u.subjectKind}:${u.summary}`).join("; ")}`,
          { uncovered: coverage.uncovered },
        );
      }

      // 5. Supersede the prior legal version and close its duties.
      if (priorActive) {
        await sp.update(spedIepVersions).set({ state: "superseded", supersededAt: now }).where(eq(spedIepVersions.id, priorActive.id));
        await enqueueOutboxEvent(sp, {
          eventType: EVENTS.IEP_VERSION_SUPERSEDED,
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          correlationId: input.correlationId,
          payload: { versionId: priorActive.id, planId, supersededByVersionId: version.id },
        });
        const staleRows: { id: string; personId: string }[] = await sp
          .update(spedImplementationResponsibilities)
          .set({ state: "superseded", supersededAt: now, updatedBy: input.actorId, updatedAt: now })
          .where(and(eq(spedImplementationResponsibilities.versionId, priorActive.id), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES])))
          .returning({ id: spedImplementationResponsibilities.id, personId: spedImplementationResponsibilities.personId });
        if (staleRows.length > 0) {
          await enqueueOutboxEvent(sp, {
            eventType: "iep.responsibility.superseded",
            tenantId: plan.tenantId,
            learnerId: plan.learnerId,
            correlationId: input.correlationId,
            payload: { versionId: priorActive.id, supersededByVersionId: version.id, responsibilityIds: staleRows.map((r) => r.id), assigneeIds: [...new Set(staleRows.map((r) => r.personId))] },
          });
        }
        await enqueueOutboxEvent(sp, {
          eventType: "iep.access.superseded",
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          correlationId: input.correlationId,
          payload: { subjectId: priorActive.id, subjectKind: "version", causeCode: "version_superseded", supersededByVersionId: version.id },
        });
      }

      // Materialize the explicitly named providers' responsibilities so they
      // are delivered and acknowledged like everyone else's.
      for (const auto of coverage.providerAutoAssignments) {
        await sp.insert(spedImplementationResponsibilities).values({
          tenantId: plan.tenantId,
          districtId: plan.districtId,
          schoolId: plan.schoolId,
          learnerId: plan.learnerId,
          planId,
          versionId: version.id,
          personId: auto.providerId,
          staffRole: auto.providerRole,
          subjectKind: "service_prescription",
          subjectId: auto.prescriptionId,
          subjectSummary: auto.summary,
          state: "pending_ack",
          effectiveStart: version.effectiveStart ?? auto.startDate,
          effectiveEnd: version.effectiveEnd ?? undefined,
          assignedBy: input.actorId,
          assignedAt: now,
          revision: 1,
          createdBy: input.actorId,
          source: "human_entry",
        });
      }

      // Deliver: every live responsibility on the now-active version lands
      // in its assignee's inbox (one event per row, ids only).
      const carriedById = new Map(carriedForward.map((c) => [c.responsibilityId, c]));
      const delivered: { id: string; personId: string; subjectKind: string; subjectId: string; state: string }[] = await sp
        .select({ id: spedImplementationResponsibilities.id, personId: spedImplementationResponsibilities.personId, subjectKind: spedImplementationResponsibilities.subjectKind, subjectId: spedImplementationResponsibilities.subjectId, state: spedImplementationResponsibilities.state })
        .from(spedImplementationResponsibilities)
        .where(and(eq(spedImplementationResponsibilities.versionId, version.id), inArray(spedImplementationResponsibilities.state, [...LIVE_RESPONSIBILITY_STATES])));
      for (const r of delivered) {
        const carry = carriedById.get(r.id);
        await enqueueOutboxEvent(sp, {
          eventType: "iep.responsibility.assigned",
          tenantId: plan.tenantId,
          learnerId: plan.learnerId,
          correlationId: input.correlationId,
          payload: {
            responsibilityId: r.id,
            versionId: version.id,
            planId,
            assigneeId: r.personId,
            subjectKind: r.subjectKind,
            subjectId: r.subjectId,
            state: r.state,
            delivered: true,
            idemKey: null,
            ...(carry ? { carriedFromResponsibilityId: carry.carriedFromId, reackReason: carry.reackReason } : {}),
          },
        });
      }

      // Move the head.
      const [activated]: (typeof spedIepVersions.$inferSelect)[] = await sp.update(spedIepVersions).set({ state: "active", activatedAt: now }).where(eq(spedIepVersions.id, version.id)).returning();
      const [updatedPlan]: SpedIepPlanRow[] = await sp
        .update(spedIepPlans)
        .set({ activeVersionId: version.id, lifecycleState: "active", updatedBy: input.actorId, updatedAt: now })
        .where(eq(spedIepPlans.id, planId))
        .returning();
      if (plan.lifecycleState !== "active") {
        await sp.insert(spedLifecycleTransitions).values({
          tenantId: plan.tenantId,
          districtId: plan.districtId,
          schoolId: plan.schoolId,
          learnerId: plan.learnerId,
          planId,
          fromState: plan.lifecycleState,
          toState: "active",
          actorPersonId: input.actorId ?? undefined,
          actorKind: input.actorId ? "human" : "system",
          reason: input.reason,
          correlationId: input.correlationId,
        });
      }
      await enqueueOutboxEvent(sp, {
        eventType: EVENTS.IEP_VERSION_ACTIVATED,
        tenantId: plan.tenantId,
        learnerId: plan.learnerId,
        correlationId: input.correlationId,
        payload: {
          versionId: version.id,
          planId,
          versionNumber: version.versionNumber,
          contentHash: version.contentHash,
          effectiveStart: activated.effectiveStart ?? null,
          priorActiveVersionId: priorActive?.id ?? null,
          responsibilitiesDelivered: delivered.length,
          responsibilitiesCarriedForward: carriedForward.length,
          actorId: input.actorId,
          authorityBasis: input.authorityBasis ?? null,
          // Orders plan-head changes for any consumer (a compensation can
          // restore a LOWER version number); also tells it whether the new
          // head governs yet or only from `effectiveStart`.
          headChangedAt: now.toISOString(),
        },
      });
      await notifyParentAccommodationsAppliedOnActivation(sp, {
        tenantId: plan.tenantId,
        learnerId: plan.learnerId,
        planId,
        planType: plan.planType,
        versionId: version.id,
        priorActiveVersionId: priorActive?.id ?? null,
        effectiveStart: activated.effectiveStart ?? null,
        effectiveEnd: activated.effectiveEnd ?? null,
        now,
      });

      return {
        ok: true as const,
        plan: updatedPlan,
        version: activated,
        priorActiveVersionId: priorActive?.id ?? null,
        responsibilitiesDelivered: delivered.length,
        carriedForward,
        namedProviderAssignments: coverage.providerAutoAssignments.length,
      };
    });
  } catch (err) {
    if (err instanceof ActivationRefused) return err.result;
    throw err;
  }
}
