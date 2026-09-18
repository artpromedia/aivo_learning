/**
 * COPPA verifiable parental consent (PROMPT 3). Consent is recorded with a verifiable method,
 * auditable, and revocable; `hasActiveConsent` is the gate the brain teach path enforces so no
 * child-facing AI runs without an active guardian consent on file. No child data is processed by the
 * tutor before consent — the orchestrator throws `coppa_consent_required` otherwise.
 */
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import type { Db } from "../../db/client";
import { consents, consentEvents, type ConsentEventRow } from "../../db/schema";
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
export async function hasSpeechCaptureConsent(db: Db, tenantId: string, learnerId: string): Promise<boolean> {
  const rows = await db
    .select({ id: consents.id, scope: consents.scope })
    .from(consents)
    .where(and(eq(consents.tenantId, tenantId), eq(consents.learnerId, learnerId), eq(consents.status, "active"), isNull(consents.revokedAt)));
  return rows.some((r) => (r.scope ?? "").split(",").map((s) => s.trim()).includes("speech_capture"));
}

/** Record a verifiable parental consent. Audited; idempotent-friendly (re-recording extends scope). */
export async function recordConsent(db: Db, actor: Actor, input: { learnerId: string; guardianId: string; method: ConsentMethod; scope?: string; evidenceRef?: string }): Promise<{ id: string; status: "active" }> {
  const [row] = await db.insert(consents).values({
    tenantId: actor.tenantId, learnerId: input.learnerId, guardianId: input.guardianId,
    method: input.method, scope: input.scope ?? "ai_tutoring,data_processing", evidenceRef: input.evidenceRef ?? "", status: "active",
  }).returning();
  await db.insert(consentEvents).values({ tenantId: actor.tenantId, learnerId: input.learnerId, guardianId: input.guardianId, event: "granted", method: input.method, scope: row.scope, actorId: actor.id });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "consent_granted", resource: `consent/${row.id}`, subjectId: input.learnerId, details: { method: input.method } });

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

  return { id: row.id, status: "active" };
}

/** Revoke consent (most-recent active). Audited. Revocation immediately closes the teach gate. */
export async function revokeConsent(db: Db, actor: Actor, learnerId: string): Promise<{ revoked: boolean }> {
  const [active] = await db.select().from(consents)
    .where(and(eq(consents.tenantId, actor.tenantId), eq(consents.learnerId, learnerId), eq(consents.status, "active")))
    .orderBy(desc(consents.grantedAt)).limit(1);
  if (!active) return { revoked: false };
  await db.update(consents).set({ status: "revoked", revokedAt: new Date() }).where(eq(consents.id, active.id));
  await db.insert(consentEvents).values({ tenantId: actor.tenantId, learnerId, guardianId: active.guardianId, event: "revoked", method: active.method, scope: active.scope, actorId: actor.id });
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "consent_revoked", resource: `consent/${active.id}`, subjectId: learnerId, outcome: "Blocked" });

  // Mirror the revocation to the canonical ledger — same durable path as the
  // grant. A revocation MUST reach brain-svc's COPPA gate, so a failed
  // delivery dead-letters loudly rather than disappearing.
  try {
    await publish<ConsentChangedPayload>(db, {
      type: EVENTS.CONSENT_REVOKED,
      tenantId: actor.tenantId,
      subjectId: learnerId,
      source: "compliance-consent",
      payload: {
        learnerId,
        guardianId: active.guardianId,
        granted: false,
        method: active.method,
        scope: active.scope ?? "",
        actorId: actor.id,
        actorRole: actor.role,
      },
    });
  } catch (err) {
    console.error("[consent] consent-revoked event publish failed (governance mirror degraded):", err);
  }
  return { revoked: true };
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
 * Set the third-party-AI permission WITHOUT touching the base COPPA grant.
 *
 * Active-scope resolution is a UNION across active rows (hasSpeechCaptureConsent
 * precedent), so "revoke one token" cannot be a row update: every active row
 * is superseded — revoked with an audit event — and ONE replacement row is
 * granted carrying the union of the previous scopes with the token added or
 * removed. The learner's base consent therefore never lapses mid-operation,
 * and the append-only event ledger records exactly what changed and why.
 * Returns the replacement row. No active consent → { updated: false } (there
 * is nothing to narrow; granting base consent is recordConsent's job).
 */
export async function setThirdPartyAiConsent(
  db: Db,
  actor: Actor,
  learnerId: string,
  allowed: boolean,
  evidenceRef?: string,
): Promise<{ updated: boolean; id?: string; allowed?: boolean }> {
  const active = await db.select().from(consents)
    .where(and(eq(consents.tenantId, actor.tenantId), eq(consents.learnerId, learnerId), eq(consents.status, "active"), isNull(consents.revokedAt)))
    .orderBy(desc(consents.grantedAt));
  if (active.length === 0) return { updated: false };

  const unionScope = new Set<string>();
  for (const row of active) {
    for (const token of (row.scope ?? "").split(",").map((s) => s.trim()).filter(Boolean)) unionScope.add(token);
  }
  if (allowed) unionScope.add(THIRD_PARTY_AI_SCOPE);
  else unionScope.delete(THIRD_PARTY_AI_SCOPE);
  const nextScope = [...unionScope].join(",");
  const guardianId = active[0].guardianId;
  const method = active[0].method as ConsentMethod;

  for (const row of active) {
    await db.update(consents).set({ status: "revoked", revokedAt: new Date() }).where(eq(consents.id, row.id));
    await db.insert(consentEvents).values({ tenantId: actor.tenantId, learnerId, guardianId: row.guardianId, event: "revoked", method: row.method, scope: row.scope, actorId: actor.id });
  }
  const [replacement] = await db.insert(consents).values({
    tenantId: actor.tenantId, learnerId, guardianId, method,
    scope: nextScope, evidenceRef: evidenceRef ?? `ai-processing:${allowed ? "granted" : "revoked"}`, status: "active",
  }).returning();
  await db.insert(consentEvents).values({ tenantId: actor.tenantId, learnerId, guardianId, event: "granted", method, scope: nextScope, actorId: actor.id });
  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: allowed ? "consent_ai_processing_granted" : "consent_ai_processing_revoked",
    resource: `consent/${replacement.id}`, subjectId: learnerId,
    details: { thirdPartyAi: allowed },
  });
  return { updated: true, id: replacement.id, allowed };
}
