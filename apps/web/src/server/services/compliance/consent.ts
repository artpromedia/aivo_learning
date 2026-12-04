/**
 * COPPA verifiable parental consent (PROMPT 3). Consent is recorded with a verifiable method,
 * auditable, and revocable; `hasActiveConsent` is the gate the brain teach path enforces so no
 * child-facing AI runs without an active guardian consent on file. No child data is processed by the
 * tutor before consent — the orchestrator throws `coppa_consent_required` otherwise.
 */
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import { consents, consentEvents, learners, type ConsentEventRow, type ConsentRow } from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { buildCloneForConsentedLearner } from "../assessment/baselineEvents";
import { publish } from "../../events/bus";
import { EVENTS, type ConsentChangedPayload } from "../../events/types";

/**
 * How the guardian's consent was actually obtained. `in_app_attestation` is
 * the honest label for a signed-in guardian's explicit on-screen affirmation
 * (M06): it is NOT a signed form and is never recorded as one — the
 * evidenceRef names the surface and policy revision the adult acted on.
 * A parent-role login by itself is not consent; only the recorded
 * affirmative action is.
 */
export type ConsentMethod = "signed_form" | "credit_card" | "gov_id" | "district_authority" | "in_app_attestation";

/** Append-only consent timeline for a learner (verifiable history for audit + DSAR export). */
export async function getConsentLedger(db: Db, tenantId: string, learnerId: string): Promise<ConsentEventRow[]> {
  return db.select().from(consentEvents).where(and(eq(consentEvents.tenantId, tenantId), eq(consentEvents.learnerId, learnerId))).orderBy(asc(consentEvents.at));
}

/** True iff an active (non-revoked) consent exists for this learner. */
export async function hasActiveConsent(db: Db, tenantId: string, learnerId: string): Promise<boolean> {
  const rows = await db
    .select({ id: consents.id })
    .from(consents)
    .where(and(eq(consents.tenantId, tenantId), eq(consents.learnerId, learnerId), eq(consents.status, "active"), isNull(consents.revokedAt)))
    .limit(1);
  return rows.length > 0;
}

/**
 * True iff an active consent explicitly scoped to SPEECH CAPTURE exists.
 *
 * ADR-003 §1 / AIVO-P1-14: recording a child's voice needs its OWN consent
 * basis — the general "ai_tutoring,data_processing" grant from onboarding does
 * NOT cover it. Real microphone capture on speak steps therefore requires the
 * org flag AND this per-learner scope. No UI grants the scope yet (the
 * guardian consent flow for it is unbuilt), so this returns false everywhere
 * today — which is exactly right: the gate is structural, enforced in code,
 * and lights up per-learner the day the consent flow ships. Never widen the
 * general scope to satisfy it.
 */
export async function hasSpeechCaptureConsent(
  db: Db,
  tenantId: string,
  learnerId: string,
  opts: { accessToken?: string | null; now?: Date } = {},
): Promise<boolean> {
  if (!tenantId || !learnerId) return false;
  if (opts.accessToken) {
    const record = await getSpeechCaptureConsentRecord(db, tenantId, learnerId, opts);
    return record.status === "granted" && isEffectiveSpeechConsentWindow(record, opts.now ?? new Date());
  }
  const now = opts.now ?? new Date();
  const rows = await db
    .select({ id: consents.id, scope: consents.scope, grantedAt: consents.grantedAt })
    .from(consents)
    .where(
      and(
        eq(consents.tenantId, tenantId),
        eq(consents.learnerId, learnerId),
        eq(consents.status, "active"),
        isNull(consents.revokedAt),
      ),
    );
  return rows.some(
    (r) =>
      r.grantedAt <= now &&
      (r.scope ?? "")
        .split(",")
        .map((s) => s.trim())
        .includes("speech_capture"),
  );
}

/**
 * WHO MAY DECIDE CONSENT, and what each authority may decide.
 *
 * Reading a learner is not authority to decide their consent. The route used
 * to gate grant / withdraw / AI-permission on the READ scope
 * (`assertCanReadLearner`), so a teacher with an accepted link, a therapist
 * with the learner on a caseload, a caregiver with a contribution grant and
 * every admin role could grant consent (naming any `guardianId` they liked)
 * or withdraw a guardian's. Two authorities exist, and they are different
 * facts that are never recorded as one another:
 *
 *   guardian  a parent listed on the learner's record (`guardianIds`). The
 *             guardian of record is the signed-in actor — never a client-
 *             supplied id. May grant by a verifiable parental method, opt
 *             in / out of third-party AI, and WITHDRAW: a guardian's
 *             withdrawal ends every active decision for the learner.
 *   district  a district or school admin of the learner's tenant: the
 *             ORGANISATION's permission, method `district_authority` only.
 *             May withdraw the organisation's own permission; never a
 *             guardian's consent, and never the third-party-AI opt-in.
 *
 * Nobody else decides: not a teacher, therapist, caregiver, SPED lead,
 * platform support, or the learner (a learner's assent is their own record on
 * the discovery run — it is not consent).
 */
export type ConsentDecisionAuthority = "guardian" | "district";

/** The consent policy a decision is recorded under (stamped on the row, the
 *  ledger event and the receipt, and forwarded to the canonical ledger). */
export const CONSENT_POLICY_VERSION = "aivo-consent-policy/2026-11";

/** Verifiable parental methods a GUARDIAN may record (COPPA §312.5(b)). */
export const GUARDIAN_CONSENT_METHODS: readonly ConsentMethod[] = [
  "in_app_attestation",
  "signed_form",
  "credit_card",
  "gov_id",
];
/** The one method the ORGANISATION's permission is recorded by. */
export const DISTRICT_CONSENT_METHODS: readonly ConsentMethod[] = ["district_authority"];

/** The base scope every grant carries. */
export const BASE_CONSENT_SCOPE = ["ai_tutoring", "data_processing"] as const;
/**
 * Scope tokens a grant request may NAME, per authority. Anything else is
 * refused — the scope used to be free text, so any caller could write
 * `speech_capture` (a scope with no consent flow at all, which gates real
 * microphone capture) or `third_party_ai` onto a learner's consent.
 */
export const GRANTABLE_SCOPE_TOKENS: Readonly<Record<ConsentDecisionAuthority, readonly string[]>> = {
  guardian: ["ai_tutoring", "data_processing", "third_party_ai"],
  district: ["ai_tutoring", "data_processing"],
};

export class ConsentValidationError extends Error {
  constructor(
    readonly code: "UNSUPPORTED_CONSENT_METHOD" | "UNSUPPORTED_CONSENT_SCOPE" | "GUARDIAN_MISMATCH",
    message: string,
  ) {
    super(message);
    this.name = "ConsentValidationError";
  }
}

const scopeTokens = (scope: string | null | undefined): string[] =>
  (scope ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
const joinScope = (tokens: Iterable<string>): string => [...new Set(tokens)].sort().join(",");

/** Method → authority for a legacy / direct caller that names none. */
const authorityForMethod = (method: ConsentMethod): ConsentDecisionAuthority =>
  method === "district_authority" ? "district" : "guardian";

/**
 * The authority this actor holds over THIS learner's consent, or null.
 * Decided on the learner's current record: a parent must be listed in
 * `guardianIds` (one family-svc sync is attempted on a miss, exactly like the
 * read scope, so a just-accepted co-parent is recognised); an org admin must
 * be in the learner's tenant.
 */
export async function resolveConsentDecisionAuthority(
  db: Db,
  actor: Actor,
  learnerId: string,
): Promise<{ authority: ConsentDecisionAuthority; guardianIds: string[] } | null> {
  const find = async () => {
    const [row] = await db
      .select({ guardianIds: learners.guardianIds })
      .from(learners)
      .where(and(eq(learners.tenantId, actor.tenantId), eq(learners.id, learnerId)));
    return row ?? null;
  };
  let learner = await find();
  if (actor.role === "parent") {
    if (!learner?.guardianIds.includes(actor.id)) {
      const { syncGuardianLearnersFromFamilySvc } = await import("../family/guardian-scope-sync");
      // Keyed by this learner, as the read scope is: a miss on another
      // learner moments earlier must not hide a just-accepted co-parent.
      if (await syncGuardianLearnersFromFamilySvc(db, actor, learnerId)) learner = await find();
    }
    return learner?.guardianIds.includes(actor.id) ? { authority: "guardian", guardianIds: learner.guardianIds } : null;
  }
  if (!learner) return null;
  if (actor.role === "district_admin" || actor.role === "school_admin") {
    return { authority: "district", guardianIds: learner.guardianIds };
  }
  return null;
}

/** The stable server receipt for a recorded decision. */
export interface ConsentReceipt {
  id: string;
  status: "active";
  learnerId: string;
  decisionAuthority: ConsentDecisionAuthority;
  guardianId: string;
  method: ConsentMethod;
  /** The decision's full scope after this grant (sorted, comma-joined). */
  scope: string;
  policyVersion: string;
  grantedAt: string;
  /** Earlier active decisions of the same authority this one replaced. */
  supersededIds: string[];
  /** True when an identical active decision already existed: nothing was written. */
  alreadyRecorded: boolean;
}

const receiptOf = (row: ConsentRow, supersededIds: string[], alreadyRecorded: boolean): ConsentReceipt => ({
  id: row.id,
  status: "active",
  learnerId: row.learnerId,
  decisionAuthority: row.decisionAuthority as ConsentDecisionAuthority,
  guardianId: row.guardianId,
  method: row.method as ConsentMethod,
  scope: row.scope,
  policyVersion: row.policyVersion ?? "",
  grantedAt: row.grantedAt.toISOString(),
  supersededIds,
  alreadyRecorded,
});

const activeFor = (db: Db, tenantId: string, learnerId: string) =>
  db
    .select()
    .from(consents)
    .where(
      and(
        eq(consents.tenantId, tenantId),
        eq(consents.learnerId, learnerId),
        eq(consents.status, "active"),
        isNull(consents.revokedAt),
      ),
    )
    .orderBy(desc(consents.grantedAt));

/**
 * Serialize every decision write for one learner: a grant, the retirement of
 * the decision it replaces, a withdrawal, a scope change.
 *
 * Each of those reads the learner's active decisions and then writes. Without
 * this, two requests that read at the same moment both decide from the same
 * rows: two grants both insert an active decision (the second fails on the
 * one-active-per-authority index and the caller sees a 500 for a double
 * click), and a withdrawal that read just before a grant committed ends
 * nothing while reporting that no consent remained. The lock is
 * transaction-scoped and keyed by tenant and learner, so writes for other
 * learners never wait on it. Proven with concurrent connections in
 * __tests__/consent-decision-authority.pg.test.ts; a single-connection
 * database cannot show the race.
 */
async function lockConsentDecisions(tx: Db, tenantId: string, learnerId: string): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext('aivo.web.consent_decision'), hashtext(${`${tenantId}:${learnerId}`}))`,
  );
}

/**
 * Record a consent decision. ONE active decision per authority per learner
 * (migration 0073's unique index):
 *
 *   - an identical active decision (same authority, guardian, method, policy
 *     version, and a scope that already covers the request) is returned as it
 *     is — a retried request writes nothing and gets the same receipt;
 *   - otherwise the new decision REPLACES the earlier active one(s) of that
 *     authority: they become `superseded` (recorded in the ledger, pointing at
 *     the new row) and the new row carries the union of their scope and the
 *     requested scope, so re-granting never silently narrows a permission —
 *     narrowing is an explicit act (`setThirdPartyAiConsent`, `revokeConsent`).
 *
 * The scope and method are validated against what the authority may decide.
 * Audited; the grant is mirrored to the canonical ledger through the durable
 * forwarder. `decisionAuthority` defaults from the method for the service's
 * direct callers; the route passes the authority it resolved.
 */
export async function recordConsent(
  db: Db,
  actor: Actor,
  input: {
    learnerId: string;
    guardianId: string;
    method: ConsentMethod;
    scope?: string;
    evidenceRef?: string;
    decisionAuthority?: ConsentDecisionAuthority;
  },
): Promise<ConsentReceipt> {
  const authority = input.decisionAuthority ?? authorityForMethod(input.method);
  const allowedMethods = authority === "guardian" ? GUARDIAN_CONSENT_METHODS : DISTRICT_CONSENT_METHODS;
  if (!allowedMethods.includes(input.method)) {
    throw new ConsentValidationError(
      "UNSUPPORTED_CONSENT_METHOD",
      `A ${authority} decision cannot be recorded by method ${input.method}`,
    );
  }
  const requested = input.scope === undefined ? [...BASE_CONSENT_SCOPE] : scopeTokens(input.scope);
  const unsupported = requested.filter((t) => !GRANTABLE_SCOPE_TOKENS[authority].includes(t));
  if (unsupported.length > 0) {
    throw new ConsentValidationError(
      "UNSUPPORTED_CONSENT_SCOPE",
      `Scope not grantable by a ${authority} decision: ${unsupported.join(", ")}`,
    );
  }
  // A grant always carries the base scope (a scope naming only an add-on, as
  // the onboarding AI opt-in does, extends it).
  const requestedScope = new Set<string>([...BASE_CONSENT_SCOPE, ...requested]);

  const outcome = await db.transaction(async (tx) => {
    await lockConsentDecisions(tx as unknown as Db, actor.tenantId, input.learnerId);
    const existing = (await activeFor(tx as unknown as Db, actor.tenantId, input.learnerId)).filter(
      (r) => r.decisionAuthority === authority,
    );
    const same = existing.find(
      (r) =>
        r.guardianId === input.guardianId &&
        r.method === input.method &&
        r.policyVersion === CONSENT_POLICY_VERSION &&
        [...requestedScope].every((t) => scopeTokens(r.scope).includes(t)),
    );
    if (same) return { row: same, supersededIds: [] as string[], alreadyRecorded: true };

    const scope = joinScope([...requestedScope, ...existing.flatMap((r) => scopeTokens(r.scope))]);
    // Retire first: the unique index admits one active decision per authority.
    const now = new Date();
    const newId = crypto.randomUUID();
    for (const old of existing) {
      await tx.update(consents).set({ status: "superseded", revokedAt: now, supersededBy: newId }).where(eq(consents.id, old.id));
      await tx.insert(consentEvents).values({
        tenantId: actor.tenantId,
        learnerId: input.learnerId,
        guardianId: old.guardianId,
        event: "superseded",
        method: old.method,
        scope: old.scope,
        actorId: actor.id,
        decisionAuthority: authority,
        policyVersion: old.policyVersion ?? "",
        consentId: old.id,
      });
    }
    const [row] = await tx
      .insert(consents)
      .values({
        id: newId,
        tenantId: actor.tenantId,
        learnerId: input.learnerId,
        guardianId: input.guardianId,
        method: input.method,
        scope,
        evidenceRef: input.evidenceRef ?? "",
        status: "active",
        decisionAuthority: authority,
        policyVersion: CONSENT_POLICY_VERSION,
      })
      .returning();
    await tx.insert(consentEvents).values({
      tenantId: actor.tenantId,
      learnerId: input.learnerId,
      guardianId: input.guardianId,
      event: "granted",
      method: input.method,
      scope: row.scope,
      actorId: actor.id,
      decisionAuthority: authority,
      policyVersion: CONSENT_POLICY_VERSION,
      consentId: row.id,
    });
    return { row, supersededIds: existing.map((r) => r.id), alreadyRecorded: false };
  });
  const { row } = outcome;
  if (outcome.alreadyRecorded) return receiptOf(row, [], true);

  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: "consent_granted",
    resource: `consent/${row.id}`,
    subjectId: input.learnerId,
    details: {
      method: input.method,
      decisionAuthority: authority,
      policyVersion: CONSENT_POLICY_VERSION,
      supersededIds: outcome.supersededIds,
    },
  });

  // Mirror to data-governance-svc's canonical consent ledger (ADR 0014 D7).
  // publish() persists the event to event_log; the DURABLE forwarder consumer
  // (compliance/consentForwarding.ts) delivers with retries and dead-letters
  // an exhausted delivery — never silently dropped, never faked as delivered.
  // A forwarding failure never voids the consent that was just recorded.
  try {
    await publish<ConsentChangedPayload>(db, {
      type: EVENTS.CONSENT_RECORDED,
      tenantId: actor.tenantId,
      subjectId: input.learnerId,
      source: "compliance-consent",
      payload: {
        learnerId: input.learnerId,
        guardianId: input.guardianId,
        granted: true,
        method: input.method,
        scope: row.scope ?? "",
        actorId: actor.id,
        actorRole: actor.role,
        decisionAuthority: authority,
        policyVersion: CONSENT_POLICY_VERSION,
        consentId: row.id,
      },
    });
  } catch (err) {
    console.error("[consent] consent-recorded event publish failed (governance mirror degraded):", err);
  }

  // Ordering seam (baseline → consent → clone): the discovery baseline completes BEFORE consent in
  // the real onboarding flow, so the baseline-time buildCloneIfReady always hit the COPPA gate and
  // returned null. Re-run the gate now that consent exists — if a completed baseline is on file, the
  // Brain Clone is built here (idempotent; born pending_parent_review — the teach gate stays closed
  // until the parent approves at brain-review). Best-effort: a build failure never voids the consent
  // that was just recorded.
  try {
    await buildCloneForConsentedLearner(db, { tenantId: actor.tenantId, learnerId: input.learnerId });
  } catch (err) {
    console.error("[consent] post-consent brain-clone build failed:", err);
  }

  return receiptOf(row, outcome.supersededIds, false);
}

/** What a withdrawal did, truthfully. */
export interface ConsentWithdrawal {
  /** At least one active decision was ended by this call. */
  revoked: boolean;
  revokedIds: string[];
  /**
   * Whether ANY consent is still active for the learner afterwards. False
   * after a guardian's withdrawal, always. True when the organisation
   * withdrew its own permission and a guardian's consent stands.
   */
  active: boolean;
}

/**
 * Withdraw consent. Ends EVERY active decision the authority may end — it used
 * to end only the newest active row, so a learner with a second active row
 * (a re-grant, a retried request) stayed consented after the withdrawal:
 *
 *   guardian (the default)  every active decision for the learner, the
 *                           organisation's permission included: a guardian's
 *                           no is a no.
 *   district                the organisation's own permission only — never a
 *                           guardian's consent.
 *
 * Audited per decision. The canonical ledger is told the learner's consent is
 * withdrawn only when NO consent remains active (a withdrawn district
 * permission beside a standing guardian consent is not a withdrawal of the
 * child's consent).
 */
export async function revokeConsent(
  db: Db,
  actor: Actor,
  learnerId: string,
  opts: { decisionAuthority?: ConsentDecisionAuthority } = {},
): Promise<ConsentWithdrawal> {
  const authority = opts.decisionAuthority ?? "guardian";
  const ended = await db.transaction(async (tx) => {
    await lockConsentDecisions(tx as unknown as Db, actor.tenantId, learnerId);
    const active = await activeFor(tx as unknown as Db, actor.tenantId, learnerId);
    const targets = authority === "guardian" ? active : active.filter((r) => r.decisionAuthority === "district");
    const now = new Date();
    for (const row of targets) {
      await tx.update(consents).set({ status: "revoked", revokedAt: now }).where(eq(consents.id, row.id));
      await tx.insert(consentEvents).values({
        tenantId: actor.tenantId,
        learnerId,
        guardianId: row.guardianId,
        event: "revoked",
        method: row.method,
        scope: row.scope,
        actorId: actor.id,
        decisionAuthority: row.decisionAuthority,
        policyVersion: row.policyVersion ?? "",
        consentId: row.id,
      });
    }
    return targets;
  });
  const stillActive = await hasActiveConsent(db, actor.tenantId, learnerId);
  if (ended.length === 0) return { revoked: false, revokedIds: [], active: stillActive };

  for (const row of ended) {
    await appendAudit(db, {
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorRole: actor.role,
      action: "consent_revoked",
      resource: `consent/${row.id}`,
      subjectId: learnerId,
      outcome: "Blocked",
      details: { decisionAuthority: row.decisionAuthority, withdrawnBy: authority },
    });
  }

  // Mirror the withdrawal to the canonical ledger — same durable path as the
  // grant. A withdrawal MUST reach brain-svc's COPPA gate and the discovery
  // run's consent gate, so a failed delivery dead-letters loudly rather than
  // disappearing. Only an EFFECTIVE withdrawal is mirrored.
  if (!stillActive) {
    const endedScope = joinScope(ended.flatMap((r) => scopeTokens(r.scope)));
    try {
      await publish<ConsentChangedPayload>(db, {
        type: EVENTS.CONSENT_REVOKED,
        tenantId: actor.tenantId,
        subjectId: learnerId,
        source: "compliance-consent",
        payload: {
          learnerId,
          guardianId: ended[0].guardianId,
          granted: false,
          method: ended[0].method,
          scope: endedScope,
          actorId: actor.id,
          actorRole: actor.role,
          decisionAuthority: authority,
          policyVersion: CONSENT_POLICY_VERSION,
          consentId: ended[0].id,
        },
      });
    } catch (err) {
      console.error("[consent] consent-revoked event publish failed (governance mirror degraded):", err);
    }
    if (scopeTokens(endedScope).includes(SPEECH_CAPTURE_SCOPE)) {
      await notifySpeechEvalPurgeBestEffort(actor.tenantId, learnerId);
    }
  }
  return { revoked: true, revokedIds: ended.map((r) => r.id), active: stillActive };
}

/** The consent-scope token that authorizes third-party AI processing of
 * learner-derived prompt content (activation-v2 B3; WS6 of the store
 * remediation). Same per-scope structural-gate pattern as `speech_capture`:
 * the general "ai_tutoring,data_processing" grant does NOT imply it. */
export const THIRD_PARTY_AI_SCOPE = "third_party_ai";

/** True iff an active consent explicitly scoped to THIRD-PARTY AI exists. */
export async function hasThirdPartyAiConsent(db: Db, tenantId: string, learnerId: string): Promise<boolean> {
  const rows = await db
    .select({ id: consents.id, scope: consents.scope })
    .from(consents)
    .where(and(eq(consents.tenantId, tenantId), eq(consents.learnerId, learnerId), eq(consents.status, "active"), isNull(consents.revokedAt)));
  return rows.some((r) => (r.scope ?? "").split(",").map((s) => s.trim()).includes(THIRD_PARTY_AI_SCOPE));
}

/**
 * The facts the parent-side third-party-AI question reads (product owner
 * decision 2026-12-03: an existing family whose guardian consent lacks
 * `third_party_ai` never saw the AI disclosure and is asked once).
 *
 *   guardianActive          an active GUARDIAN decision exists — the only
 *                           kind `setThirdPartyAiConsent` can extend.
 *   thirdPartyAiEverGranted some consent row for this learner, active or
 *                           not, carried `third_party_ai`: the parent already
 *                           made a third-party-AI decision (a later "off" in
 *                           Privacy settings is respected, never re-asked).
 *
 * Read-only; superseded and revoked rows are kept by recordConsent /
 * setThirdPartyAiConsent / revokeConsent, so the history is on file.
 */
export async function getThirdPartyAiDecisionFacts(
  db: Db,
  tenantId: string,
  learnerId: string,
): Promise<{ guardianActive: boolean; thirdPartyAiEverGranted: boolean }> {
  const rows = await db
    .select({ scope: consents.scope, status: consents.status, revokedAt: consents.revokedAt, decisionAuthority: consents.decisionAuthority })
    .from(consents)
    .where(and(eq(consents.tenantId, tenantId), eq(consents.learnerId, learnerId)));
  return {
    guardianActive: rows.some((r) => r.status === "active" && r.revokedAt === null && r.decisionAuthority === "guardian"),
    thirdPartyAiEverGranted: rows.some((r) => scopeTokens(r.scope).includes(THIRD_PARTY_AI_SCOPE)),
  };
}

/**
 * Set the third-party-AI permission WITHOUT touching the base COPPA grant.
 *
 * A GUARDIAN's decision. The token lives on the guardian's active decision:
 * that row is superseded — recorded in the ledger — by a replacement carrying
 * its scope with the token added or removed, so the base consent never lapses
 * mid-operation. Turning it OFF also strips the token from the organisation's
 * active permission if a pre-0073 row put it there (active-scope resolution
 * is a UNION across active rows, so "off" must mean off everywhere).
 * No active guardian decision → { updated: false }: there is nothing to
 * extend, and the organisation's permission cannot carry this opt-in
 * (granting base consent is recordConsent's job).
 */
export async function setThirdPartyAiConsent(
  db: Db,
  actor: Actor,
  learnerId: string,
  allowed: boolean,
  evidenceRef?: string,
): Promise<{ updated: boolean; id?: string; allowed?: boolean }> {
  const replacement = await db.transaction(async (tx) => {
    await lockConsentDecisions(tx as unknown as Db, actor.tenantId, learnerId);
    const active = await activeFor(tx as unknown as Db, actor.tenantId, learnerId);
    const guardianRow = active.find((r) => r.decisionAuthority === "guardian");
    if (!guardianRow) return null;

    const replace = async (row: ConsentRow, scope: string, ref: string): Promise<ConsentRow> => {
      const newId = crypto.randomUUID();
      await tx.update(consents).set({ status: "superseded", revokedAt: new Date(), supersededBy: newId }).where(eq(consents.id, row.id));
      await tx.insert(consentEvents).values({
        tenantId: actor.tenantId, learnerId, guardianId: row.guardianId, event: "superseded", method: row.method,
        scope: row.scope, actorId: actor.id, decisionAuthority: row.decisionAuthority,
        policyVersion: row.policyVersion ?? "", consentId: row.id,
      });
      const [next] = await tx
        .insert(consents)
        .values({
          id: newId, tenantId: actor.tenantId, learnerId, guardianId: row.guardianId, method: row.method, scope,
          evidenceRef: ref, status: "active", decisionAuthority: row.decisionAuthority, policyVersion: CONSENT_POLICY_VERSION,
        })
        .returning();
      await tx.insert(consentEvents).values({
        tenantId: actor.tenantId, learnerId, guardianId: row.guardianId, event: "granted", method: row.method,
        scope, actorId: actor.id, decisionAuthority: row.decisionAuthority,
        policyVersion: CONSENT_POLICY_VERSION, consentId: next.id,
      });
      return next;
    };

    const tokens = new Set(scopeTokens(guardianRow.scope));
    if (allowed) tokens.add(THIRD_PARTY_AI_SCOPE);
    else tokens.delete(THIRD_PARTY_AI_SCOPE);
    const next = await replace(guardianRow, joinScope(tokens), evidenceRef ?? `ai-processing:${allowed ? "granted" : "revoked"}`);
    if (!allowed) {
      for (const other of active) {
        if (other.id === guardianRow.id || !scopeTokens(other.scope).includes(THIRD_PARTY_AI_SCOPE)) continue;
        await replace(other, joinScope(scopeTokens(other.scope).filter((t) => t !== THIRD_PARTY_AI_SCOPE)), other.evidenceRef);
      }
    }
    return next;
  });
  if (!replacement) return { updated: false };
  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: allowed ? "consent_ai_processing_granted" : "consent_ai_processing_revoked",
    resource: `consent/${replacement.id}`, subjectId: learnerId,
    details: { thirdPartyAi: allowed, policyVersion: CONSENT_POLICY_VERSION },
  });
  return { updated: true, id: replacement.id, allowed };
}

/** Canonical consent scope & type for real learner microphone capture. */
export const SPEECH_CAPTURE_SCOPE = "speech_capture";

export interface CanonicalSpeechCaptureConsentRecord {
  id: string | null;
  consentType: "speech_capture";
  status: "granted" | "revoked" | "expired" | "none";
  grantedByUserId: string | null;
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  revokedAt: string | null;
  updatedAt: string | null;
}

function isEffectiveSpeechConsentWindow(
  consent: {
    status?: string | null;
    revokedAt?: string | Date | null;
    effectiveFrom?: string | Date | null;
    effectiveUntil?: string | Date | null;
  },
  now: Date = new Date(),
): boolean {
  if (consent.status !== "granted" || consent.revokedAt) return false;
  if (consent.effectiveFrom) {
    const from = consent.effectiveFrom instanceof Date ? consent.effectiveFrom : new Date(consent.effectiveFrom);
    if (!Number.isNaN(from.getTime()) && from > now) return false;
  }
  if (consent.effectiveUntil) {
    const until = consent.effectiveUntil instanceof Date ? consent.effectiveUntil : new Date(consent.effectiveUntil);
    if (!Number.isNaN(until.getTime()) && until <= now) return false;
  }
  return true;
}

/**
 * Read canonical `speech_capture` consent state for `(tenantId, learnerId)`.
 * When `family-svc` is configured (`FAMILY_SVC_URL`) and an `accessToken` is
 * provided (or minted), reconciles against `family-svc`
 * `GET /api/family/learners/:learnerId/speech-capture/consent` so web BFF,
 * `family-svc`, and `speech-eval-svc` read the exact same consent truth.
 */
export async function getSpeechCaptureConsentRecord(
  db: Db,
  tenantId: string,
  learnerId: string,
  opts: { accessToken?: string | null; now?: Date } = {},
): Promise<CanonicalSpeechCaptureConsentRecord> {
  const now = opts.now ?? new Date();
  const { serviceBaseUrl } = await import("@/lib/services/registry");
  const familyBase = serviceBaseUrl("family");

  if (familyBase && opts.accessToken) {
    try {
      const res = await fetch(
        `${familyBase.replace(/\/+$/, "")}/api/family/learners/${encodeURIComponent(learnerId)}/speech-capture/consent`,
        {
          headers: { authorization: `Bearer ${opts.accessToken}` },
          cache: "no-store",
          signal: AbortSignal.timeout(4000),
        },
      );
      if (res.ok) {
        const body = (await res.json()) as {
          tenantId?: string;
          consent?: Partial<CanonicalSpeechCaptureConsentRecord>;
        };
        if (!body.tenantId || body.tenantId === tenantId) {
          const c = body.consent;
          if (c && (c.status === "granted" || c.status === "revoked" || c.status === "expired" || c.status === "none")) {
            // Judged against the clock when the answer arrived, not the one
            // read before the round trip: a consent family-svc stamped during
            // the request would otherwise look not-yet-effective and be
            // reported as expired.
            const activeWindow =
              c.status === "granted" ? isEffectiveSpeechConsentWindow(c, opts.now ?? new Date()) : false;
            return {
              id: c.id ?? null,
              consentType: "speech_capture",
              status: c.status === "granted" && !activeWindow ? "expired" : c.status,
              grantedByUserId: c.grantedByUserId ?? null,
              effectiveFrom: c.effectiveFrom ?? null,
              effectiveUntil: c.effectiveUntil ?? null,
              revokedAt: c.revokedAt ?? null,
              updatedAt: c.updatedAt ?? null,
            };
          }
        } else {
          // Cross-tenant mismatch fails closed.
          return {
            id: null,
            consentType: "speech_capture",
            status: "none",
            grantedByUserId: null,
            effectiveFrom: null,
            effectiveUntil: null,
            revokedAt: null,
            updatedAt: null,
          };
        }
      }
    } catch {
      // Fall through to local ledger read when family-svc is unreachable.
    }
  }

  const allRows = await db
    .select()
    .from(consents)
    .where(and(eq(consents.tenantId, tenantId), eq(consents.learnerId, learnerId)))
    .orderBy(desc(consents.grantedAt));

  const activeSpeechRow = allRows.find(
    (r) =>
      r.status === "active" &&
      r.revokedAt === null &&
      scopeTokens(r.scope).includes(SPEECH_CAPTURE_SCOPE) &&
      r.grantedAt <= now,
  );
  if (activeSpeechRow) {
    return {
      id: activeSpeechRow.id,
      consentType: "speech_capture",
      status: "granted",
      grantedByUserId: activeSpeechRow.guardianId,
      effectiveFrom: activeSpeechRow.grantedAt.toISOString(),
      effectiveUntil: null,
      revokedAt: null,
      updatedAt: activeSpeechRow.grantedAt.toISOString(),
    };
  }

  const ledger = await getConsentLedger(db, tenantId, learnerId);
  const hadSpeechBefore =
    allRows.some((r) => scopeTokens(r.scope).includes(SPEECH_CAPTURE_SCOPE)) ||
    ledger.some((e) => scopeTokens(e.scope).includes(SPEECH_CAPTURE_SCOPE));

  if (hadSpeechBefore) {
    const latest = allRows[0];
    const revokedIso = latest?.revokedAt ? latest.revokedAt.toISOString() : now.toISOString();
    return {
      id: latest?.id ?? null,
      consentType: "speech_capture",
      status: "revoked",
      grantedByUserId: latest?.guardianId ?? null,
      effectiveFrom: latest?.grantedAt ? latest.grantedAt.toISOString() : null,
      effectiveUntil: null,
      revokedAt: revokedIso,
      updatedAt: revokedIso,
    };
  }

  return {
    id: null,
    consentType: "speech_capture",
    status: "none",
    grantedByUserId: null,
    effectiveFrom: null,
    effectiveUntil: null,
    revokedAt: null,
    updatedAt: null,
  };
}

async function notifySpeechEvalPurgeBestEffort(tenantId: string, learnerId: string): Promise<void> {
  const speechUrl = (process.env.SPEECH_EVAL_SVC_URL ?? "").trim().replace(/\/+$/, "");
  const internalKey = (process.env.INTERNAL_SERVICE_KEY ?? process.env.INTERNAL_API_KEY ?? "").trim();
  if (!speechUrl || !internalKey) return;
  try {
    await fetch(`${speechUrl}/__governance/erase`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-key": internalKey,
      },
      body: JSON.stringify({
        tenantId,
        subjectId: learnerId,
        subjectType: "learner",
      }),
      signal: AbortSignal.timeout(4000),
    });
  } catch (err) {
    console.error("[consent] speech-eval immediate purge notification failed:", err);
  }
}

async function syncFamilySpeechCaptureConsentBestEffort(args: {
  learnerId: string;
  allowed: boolean;
  accessToken?: string | null;
  policyVersion?: string;
}): Promise<CanonicalSpeechCaptureConsentRecord | null> {
  const { serviceBaseUrl } = await import("@/lib/services/registry");
  const familyBase = serviceBaseUrl("family");
  if (!familyBase || !args.accessToken) return null;
  try {
    const res = await fetch(
      `${familyBase.replace(/\/+$/, "")}/api/family/learners/${encodeURIComponent(args.learnerId)}/speech-capture/consent`,
      {
        method: args.allowed ? "PUT" : "DELETE",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${args.accessToken}`,
        },
        body: args.allowed
          ? JSON.stringify({ policyVersion: args.policyVersion ?? CONSENT_POLICY_VERSION, method: "web" })
          : undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
      },
    );
    if (!res.ok) return null;
    const body = (await res.json()) as { consent?: CanonicalSpeechCaptureConsentRecord };
    return body.consent ?? null;
  } catch {
    return null;
  }
}

/**
 * Set the guardian `speech_capture` permission WITHOUT revoking the base COPPA
 * grant, while syncing `data-governance-svc` (`speech_capture` ->
 * `speech-evaluation`), `family-svc`, and purging `speech_eval_attempts` on
 * revocation.
 */
export async function setSpeechCaptureConsent(
  db: Db,
  actor: Actor,
  learnerId: string,
  allowed: boolean,
  evidenceRef?: string,
  opts: { accessToken?: string | null } = {},
): Promise<{
  updated: boolean;
  id?: string;
  allowed?: boolean;
  consent: CanonicalSpeechCaptureConsentRecord;
}> {
  const replacement = await db.transaction(async (tx) => {
    await lockConsentDecisions(tx as unknown as Db, actor.tenantId, learnerId);
    const active = await activeFor(tx as unknown as Db, actor.tenantId, learnerId);
    const guardianRow = active.find((r) => r.decisionAuthority === "guardian");
    if (!guardianRow) return null;

    const replace = async (row: ConsentRow, scope: string, ref: string): Promise<ConsentRow> => {
      const newId = crypto.randomUUID();
      await tx
        .update(consents)
        .set({ status: "superseded", revokedAt: new Date(), supersededBy: newId })
        .where(eq(consents.id, row.id));
      await tx.insert(consentEvents).values({
        tenantId: actor.tenantId,
        learnerId,
        guardianId: row.guardianId,
        event: "superseded",
        method: row.method,
        scope: row.scope,
        actorId: actor.id,
        decisionAuthority: row.decisionAuthority,
        policyVersion: row.policyVersion ?? "",
        consentId: row.id,
      });
      const [next] = await tx
        .insert(consents)
        .values({
          id: newId,
          tenantId: actor.tenantId,
          learnerId,
          guardianId: row.guardianId,
          method: row.method,
          scope,
          evidenceRef: ref,
          status: "active",
          decisionAuthority: row.decisionAuthority,
          policyVersion: CONSENT_POLICY_VERSION,
        })
        .returning();
      await tx.insert(consentEvents).values({
        tenantId: actor.tenantId,
        learnerId,
        guardianId: row.guardianId,
        event: "granted",
        method: row.method,
        scope,
        actorId: actor.id,
        decisionAuthority: row.decisionAuthority,
        policyVersion: CONSENT_POLICY_VERSION,
        consentId: next.id,
      });
      return next;
    };

    const tokens = new Set(scopeTokens(guardianRow.scope));
    if (allowed) tokens.add(SPEECH_CAPTURE_SCOPE);
    else tokens.delete(SPEECH_CAPTURE_SCOPE);
    const next = await replace(
      guardianRow,
      joinScope(tokens),
      evidenceRef ?? `speech-capture:${allowed ? "granted" : "revoked"}`,
    );
    if (!allowed) {
      for (const other of active) {
        if (other.id === guardianRow.id || !scopeTokens(other.scope).includes(SPEECH_CAPTURE_SCOPE)) continue;
        await replace(
          other,
          joinScope(scopeTokens(other.scope).filter((t) => t !== SPEECH_CAPTURE_SCOPE)),
          other.evidenceRef,
        );
      }
    }
    return next;
  });

  if (!replacement) {
    const current = await getSpeechCaptureConsentRecord(db, actor.tenantId, learnerId, {
      accessToken: opts.accessToken,
    });
    return { updated: false, consent: current };
  }

  await appendAudit(db, {
    tenantId: actor.tenantId,
    actorId: actor.id,
    actorRole: actor.role,
    action: allowed ? "consent_speech_capture_granted" : "consent_speech_capture_revoked",
    resource: `consent/${replacement.id}`,
    subjectId: learnerId,
    details: { speechCapture: allowed, policyVersion: CONSENT_POLICY_VERSION },
  });

  // Mirror `speech_capture` directly to data-governance-svc's canonical consent ledger
  // (which stamps `purpose: "speech-evaluation"` on grant and purges `speech_eval_attempts` on revoke).
  try {
    const { forwardConsentToGovernance } = await import("./consentForwarding");
    await forwardConsentToGovernance({
      learnerId,
      granted: allowed,
      actorId: actor.id,
      actorRole: actor.role,
      tenantId: actor.tenantId,
      policyVersion: CONSENT_POLICY_VERSION,
      consentTypes: [SPEECH_CAPTURE_SCOPE],
    });
  } catch (err) {
    console.error("[consent] speech-capture governance forward failed:", err);
  }

  if (!allowed) {
    await notifySpeechEvalPurgeBestEffort(actor.tenantId, learnerId);
  }

  const familySynced = await syncFamilySpeechCaptureConsentBestEffort({
    learnerId,
    allowed,
    accessToken: opts.accessToken,
    policyVersion: CONSENT_POLICY_VERSION,
  });

  const consent =
    familySynced ??
    (await getSpeechCaptureConsentRecord(db, actor.tenantId, learnerId));

  return { updated: true, id: replacement.id, allowed, consent };
}
