/**
 * Consent ledger (Sprint 5 → durable, ADR 0014 Decision 7).
 *
 * Append-style: each grant/revoke is reflected in the canonical Postgres
 * `consents` table (@aivo/db data-governance schema) — the SAME table
 * brain-svc's clone-job worker reads its COPPA gate from:
 *
 *   SELECT 1 FROM consents
 *    WHERE subject_id = $1 AND granted = true AND revoked_at IS NULL
 *      AND consent_type IN ('child_data_collection','ai_personalization')
 *
 * The previous implementation kept the ledger in process memory, so in the
 * microservice topology NOTHING ever wrote the durable table and the COPPA
 * gate could never open. This store makes the semantics durable and
 * gate-correct:
 *
 *   • grant   — refreshes the latest (subject, consentType) row to
 *               granted=true / revoked_at=NULL (idempotent re-grant never
 *               duplicates rows), inserting when none exists;
 *   • revoke  — stamps EVERY active grant for (subject, consentType) with
 *               granted=false + revoked_at (so no historical row keeps the
 *               worker predicate satisfied) and appends a revocation record.
 *
 * `selectConsentStore` mirrors deletion-store/dpa-store: Postgres when a
 * drizzle client exists, in-memory only outside production (fail closed in
 * production — a restart must never forget a parent's consent decision).
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { consents, learners, speechEvalAttempts } from "@aivo/db";
import { purgeSpeechEvalSubscriberOnWithdrawal } from "../orchestrator/subscribers.js";

/**
 * GL-A3-1 — the charter's six machine-enforced purposes. Twin literal of
 * DATA_PURPOSES in @aivo/aivo-intelligence-contracts (parity-tested against
 * the frozen PurposeGrant JSON Schema artifact).
 */
export const DATA_PURPOSES = [
  "runtime-personalization",
  "tenant-service-improvement",
  "cross-tenant-model-training",
  "research",
  "safety-incident-review",
  "legal-hold",
] as const;
export type DataPurpose = (typeof DATA_PURPOSES)[number];

/**
 * Canonical consent ledger purposes: the charter's six intelligence purposes
 * plus `speech-evaluation` for dedicated guardian `speech_capture` consent
 * (real-speech evaluation / transient audio scoring, never intelligence training).
 */
export const CONSENT_PURPOSES = [
  ...DATA_PURPOSES,
  "speech-evaluation",
] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

/** Known consent types → the purposes they authorize (fail closed). */
export const CONSENT_TYPE_PURPOSES: Readonly<Record<string, readonly ConsentPurpose[]>> = {
  child_data_collection: ["runtime-personalization"],
  ai_personalization: ["runtime-personalization"],
  service_improvement: ["tenant-service-improvement"],
  model_training: ["cross-tenant-model-training"],
  research_participation: ["research"],
  speech_capture: ["speech-evaluation"],
  // R15 / R6: the guardian's permission for kindergarten photos of paper
  // work (tutor-svc reads this consent type itself). Deliberately mapped to
  // NO data purpose: a photo is stored privately, never personalizes, never
  // trains and is never sent to a model. Guardian-only (not a school-official
  // type, routes/consent/authorize.ts).
  k_photo_capture: [],
} as const;

/**
 * Whole-learner (health & SEL) parent/student consent rows are one ledger
 * type per policy topic — `whole_learner.<topic>` (@aivo/db's
 * `wholeLearnerConsentType`) — so they are resolved by PREFIX: every such
 * type authorizes the same-learner runtime personalization purpose and
 * nothing else (sensitive answers are never training or analytics data).
 */
export const WHOLE_LEARNER_CONSENT_TYPE_PREFIX = "whole_learner.";
const WHOLE_LEARNER_CONSENT_PURPOSES: readonly ConsentPurpose[] = ["runtime-personalization"];

/**
 * Purposes a consent type authorizes: the exact map first, then the
 * `whole_learner.*` family; anything else authorizes NOTHING (fail closed).
 * Use this, never `CONSENT_TYPE_PURPOSES[type]`, so a whole-learner row is
 * never read as an unknown type.
 */
export function purposesForConsentType(consentType: string): readonly ConsentPurpose[] {
  const exact = CONSENT_TYPE_PURPOSES[consentType];
  if (exact) return exact;
  if (consentType.startsWith(WHOLE_LEARNER_CONSENT_TYPE_PREFIX) && consentType.length > WHOLE_LEARNER_CONSENT_TYPE_PREFIX.length) {
    return WHOLE_LEARNER_CONSENT_PURPOSES;
  }
  return [];
}

export function isDataPurpose(value: string): value is DataPurpose {
  return (DATA_PURPOSES as readonly string[]).includes(value);
}

export function isConsentPurpose(value: string): value is ConsentPurpose {
  return (CONSENT_PURPOSES as readonly string[]).includes(value);
}

/** A grant is temporally active at `at`: not-yet-effective or expired
 *  grants authorize NOTHING (expiry is not revocation — both gates apply). */
export function isEffectiveAt(
  rec: Pick<ConsentRecord, "effectiveFrom" | "effectiveUntil">,
  at: Date = new Date(),
): boolean {
  if (rec.effectiveFrom && at < new Date(rec.effectiveFrom)) return false;
  if (rec.effectiveUntil && at >= new Date(rec.effectiveUntil)) return false;
  return true;
}

export interface ConsentRecord {
  id: string;
  tenantId: string | null;
  subjectId: string;
  subjectType: string;
  consentType: string;
  granted: boolean;
  actorId: string | null;
  actorRole: string | null;
  method: string | null;
  policyVersion: string | null;
  /** GL-A3-1: one of DATA_PURPOSES; null on legacy rows (derived at read). */
  purpose: string | null;
  /** GL-A3-2: effective period (RFC3339); null = open-ended. */
  effectiveFrom: string | null;
  effectiveUntil: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export interface RecordConsentInput {
  tenantId?: string | null;
  subjectId: string;
  subjectType?: string;
  consentType: string;
  granted: boolean;
  actorId?: string | null;
  actorRole?: string | null;
  method?: string | null;
  policyVersion?: string | null;
  purpose?: string | null;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
}

export interface RevokeConsentInput {
  /** Tenant stamped on the revocation record (the learner's own tenant). */
  tenantId?: string | null;
  subjectId: string;
  consentType: string;
  actorId?: string | null;
  actorRole?: string | null;
}

export interface ConsentSearch {
  subjectId?: string;
  consentType?: string;
  tenantScope?: string[];
}

export interface ConsentStore {
  record(input: RecordConsentInput): Promise<ConsentRecord>;
  revoke(input: RevokeConsentInput): Promise<ConsentRecord | null>;
  search(search?: ConsentSearch): Promise<ConsentRecord[]>;
  current(subjectId: string): Promise<Record<string, boolean>>;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID_RE.test(v);

/** uuid columns reject non-uuid input; treat anything else as absent. */
const uuidOrNull = (v: string | null | undefined): string | null => (isUuid(v) ? v : null);

// ── in-memory implementation (tests / dbless local dev only) ────────────────

function assertValidPurpose(input: RecordConsentInput): void {
  if (input.purpose != null && !isConsentPurpose(input.purpose)) {
    throw new Error(`unknown consent purpose: ${input.purpose}`);
  }
  if (
    input.effectiveFrom &&
    input.effectiveUntil &&
    input.effectiveUntil <= input.effectiveFrom
  ) {
    throw new Error("effectiveUntil must be after effectiveFrom");
  }
}

/**
 * Immediately purge persisted `speech_eval_attempts` rows for a learner when
 * `speech_capture` consent is withdrawn or erased. Matches `subjectId` whether
 * it names `learners.id` or `learners.userId`.
 */
export async function purgeLearnerSpeechEvalAttempts(
  db: any,
  input: { subjectId: string; tenantId?: string | null },
): Promise<number> {
  if (!db || !isUuid(input.subjectId)) return 0;
  const tenantId = uuidOrNull(input.tenantId);
  const learnerConds = [or(eq(learners.id, input.subjectId), eq(learners.userId, input.subjectId))!];
  if (tenantId) learnerConds.push(eq(learners.tenantId, tenantId));
  const matched = await db
    .select({ id: learners.id })
    .from(learners)
    .where(and(...learnerConds));
  const learnerIds = [...new Set([input.subjectId, ...matched.map((r: { id: string }) => r.id)])].filter(isUuid);
  if (learnerIds.length === 0) return 0;
  const deleteConds = [inArray(speechEvalAttempts.learnerId, learnerIds)];
  if (tenantId) {
    deleteConds.push(or(eq(speechEvalAttempts.tenantId, tenantId), isNull(speechEvalAttempts.tenantId))!);
  }
  const deleted = await db
    .delete(speechEvalAttempts)
    .where(and(...deleteConds))
    .returning({ id: speechEvalAttempts.id });
  return deleted.length;
}

export class InMemoryConsentStore implements ConsentStore {
  private ledger: ConsentRecord[] = [];

  clear(): void {
    this.ledger.length = 0;
  }

  async record(input: RecordConsentInput): Promise<ConsentRecord> {
    assertValidPurpose(input);
    if (!input.granted) {
      const revoked = await this.revoke({
        tenantId: input.tenantId,
        subjectId: input.subjectId,
        consentType: input.consentType,
        actorId: input.actorId,
        actorRole: input.actorRole,
      });
      if (revoked) return revoked;
    }
    const now = new Date().toISOString();
    const existing = this.latestFor(input.subjectId, input.consentType);
    if (existing && input.granted) {
      // Idempotent re-grant: refresh in place, never duplicate.
      existing.granted = true;
      existing.revokedAt = null;
      existing.actorId = input.actorId ?? existing.actorId;
      existing.actorRole = input.actorRole ?? existing.actorRole;
      existing.method = input.method ?? existing.method;
      existing.policyVersion = input.policyVersion ?? existing.policyVersion;
      existing.purpose = input.purpose ?? existing.purpose;
      existing.effectiveFrom = input.effectiveFrom ?? existing.effectiveFrom;
      existing.effectiveUntil = input.effectiveUntil ?? existing.effectiveUntil;
      return { ...existing };
    }
    const rec: ConsentRecord = {
      id: randomUUID(),
      tenantId: input.tenantId ?? null,
      subjectId: input.subjectId,
      subjectType: input.subjectType ?? "learner",
      consentType: input.consentType,
      granted: input.granted,
      actorId: input.actorId ?? null,
      actorRole: input.actorRole ?? null,
      method: input.method ?? null,
      policyVersion: input.policyVersion ?? null,
      purpose: input.purpose ?? null,
      effectiveFrom: input.effectiveFrom ?? null,
      effectiveUntil: input.effectiveUntil ?? null,
      revokedAt: input.granted ? null : now,
      createdAt: now,
    };
    this.ledger.push(rec);
    return { ...rec };
  }

  async revoke(input: RevokeConsentInput): Promise<ConsentRecord | null> {
    const now = new Date().toISOString();
    for (const rec of this.ledger) {
      if (
        rec.subjectId === input.subjectId &&
        rec.consentType === input.consentType &&
        rec.revokedAt === null
      ) {
        rec.granted = false;
        rec.revokedAt = now;
      }
    }
    const revocation: ConsentRecord = {
      id: randomUUID(),
      tenantId: input.tenantId ?? null,
      subjectId: input.subjectId,
      subjectType: "learner",
      consentType: input.consentType,
      granted: false,
      actorId: input.actorId ?? null,
      actorRole: input.actorRole ?? null,
      method: "revocation",
      policyVersion: null,
      purpose: null,
      effectiveFrom: null,
      effectiveUntil: null,
      revokedAt: now,
      createdAt: now,
    };
    this.ledger.push(revocation);
    if (input.consentType === "speech_capture") {
      void purgeSpeechEvalSubscriberOnWithdrawal({
        subjectId: input.subjectId,
        tenantId: input.tenantId ?? null,
      }).catch(() => {});
    }
    return { ...revocation };
  }

  async search(search: ConsentSearch = {}): Promise<ConsentRecord[]> {
    return this.ledger
      .filter((c) => (search.subjectId ? c.subjectId === search.subjectId : true))
      .filter((c) => (search.consentType ? c.consentType === search.consentType : true))
      .filter((c) =>
        search.tenantScope
          ? c.tenantId !== null && search.tenantScope.includes(c.tenantId)
          : true,
      )
      .map((c) => ({ ...c }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async current(subjectId: string): Promise<Record<string, boolean>> {
    const latest = new Map<string, ConsentRecord>();
    for (const c of this.ledger.filter((c) => c.subjectId === subjectId)) {
      const prev = latest.get(c.consentType);
      if (!prev || c.createdAt >= prev.createdAt) latest.set(c.consentType, c);
    }
    const out: Record<string, boolean> = {};
    // GL-A3-2: an expired or not-yet-effective grant authorizes nothing.
    for (const [type, rec] of latest) out[type] = rec.granted && isEffectiveAt(rec);
    return out;
  }

  private latestFor(subjectId: string, consentType: string): ConsentRecord | undefined {
    let best: ConsentRecord | undefined;
    for (const c of this.ledger) {
      if (c.subjectId !== subjectId || c.consentType !== consentType) continue;
      if (!best || c.createdAt >= best.createdAt) best = c;
    }
    return best;
  }
}

// ── Postgres implementation (the canonical, gate-visible store) ─────────────

type ConsentRow = typeof consents.$inferSelect;

function rowToRecord(row: ConsentRow): ConsentRecord {
  return {
    id: row.id,
    tenantId: row.tenantId ?? null,
    subjectId: row.subjectId,
    subjectType: row.subjectType,
    consentType: row.consentType,
    granted: row.granted,
    actorId: row.actorId ?? null,
    actorRole: row.actorRole ?? null,
    method: row.method ?? null,
    policyVersion: row.policyVersion ?? null,
    purpose: row.purpose ?? null,
    effectiveFrom: row.effectiveFrom ? row.effectiveFrom.toISOString() : null,
    effectiveUntil: row.effectiveUntil ? row.effectiveUntil.toISOString() : null,
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export class PostgresConsentStore implements ConsentStore {
  // Typed as `any` to keep dependencies light (dpa/deletion store precedent);
  // the real drizzle client is exercised by the DB-gated integration tests.
  constructor(private readonly db: any) {}

  async record(input: RecordConsentInput): Promise<ConsentRecord> {
    assertValidPurpose(input);
    if (!isUuid(input.subjectId)) {
      throw new Error("consent subjectId must be a UUID");
    }
    if (!input.granted) {
      const revoked = await this.revoke({
        tenantId: input.tenantId,
        subjectId: input.subjectId,
        consentType: input.consentType,
        actorId: input.actorId,
        actorRole: input.actorRole,
      });
      // revoke always appends a revocation record, so this never falls through.
      return revoked as ConsentRecord;
    }
    // Grant = refresh-or-insert on the latest (subject, type) row: an
    // idempotent re-grant must not multiply rows, and refreshing clears any
    // revoked_at so the worker predicate (granted AND revoked_at IS NULL)
    // opens again.
    const [latest] = await this.db
      .select()
      .from(consents)
      .where(
        and(eq(consents.subjectId, input.subjectId), eq(consents.consentType, input.consentType)),
      )
      .orderBy(desc(consents.createdAt))
      .limit(1);
    if (latest) {
      const [row] = await this.db
        .update(consents)
        .set({
          granted: true,
          revokedAt: null,
          tenantId: uuidOrNull(input.tenantId) ?? latest.tenantId,
          subjectType: input.subjectType ?? latest.subjectType,
          actorId: uuidOrNull(input.actorId) ?? latest.actorId,
          actorRole: input.actorRole ?? latest.actorRole,
          method: input.method ?? latest.method,
          policyVersion: input.policyVersion ?? latest.policyVersion,
          purpose: input.purpose ?? latest.purpose,
          effectiveFrom: input.effectiveFrom ? new Date(input.effectiveFrom) : latest.effectiveFrom,
          effectiveUntil: input.effectiveUntil ? new Date(input.effectiveUntil) : latest.effectiveUntil,
        })
        .where(eq(consents.id, latest.id))
        .returning();
      return rowToRecord(row);
    }
    const [row] = await this.db
      .insert(consents)
      .values({
        tenantId: uuidOrNull(input.tenantId),
        subjectId: input.subjectId,
        subjectType: input.subjectType ?? "learner",
        consentType: input.consentType,
        granted: true,
        actorId: uuidOrNull(input.actorId),
        actorRole: input.actorRole ?? null,
        method: input.method ?? null,
        policyVersion: input.policyVersion ?? null,
        purpose: input.purpose ?? null,
        effectiveFrom: input.effectiveFrom ? new Date(input.effectiveFrom) : null,
        effectiveUntil: input.effectiveUntil ? new Date(input.effectiveUntil) : null,
        revokedAt: null,
      })
      .returning();
    return rowToRecord(row);
  }

  async revoke(input: RevokeConsentInput): Promise<ConsentRecord | null> {
    if (!isUuid(input.subjectId)) {
      throw new Error("consent subjectId must be a UUID");
    }
    const now = new Date();
    // Stamp EVERY still-active row for (subject, type): the worker's gate
    // predicate matches ANY granted+unrevoked row, so all of them must close.
    await this.db
      .update(consents)
      .set({ granted: false, revokedAt: now })
      .where(
        and(
          eq(consents.subjectId, input.subjectId),
          eq(consents.consentType, input.consentType),
          isNull(consents.revokedAt),
        ),
      );
    // Append the revocation record (who revoked, when) — ledger semantics.
    const [row] = await this.db
      .insert(consents)
      .values({
        tenantId: uuidOrNull(input.tenantId),
        subjectId: input.subjectId,
        subjectType: "learner",
        consentType: input.consentType,
        granted: false,
        actorId: uuidOrNull(input.actorId),
        actorRole: input.actorRole ?? null,
        method: "revocation",
        policyVersion: null,
        revokedAt: now,
      })
      .returning();
    if (input.consentType === "speech_capture") {
      await purgeLearnerSpeechEvalAttempts(this.db, {
        subjectId: input.subjectId,
        tenantId: input.tenantId ?? null,
      });
      void purgeSpeechEvalSubscriberOnWithdrawal({
        subjectId: input.subjectId,
        tenantId: input.tenantId ?? null,
      }).catch(() => {});
    }
    return rowToRecord(row);
  }

  async search(search: ConsentSearch = {}): Promise<ConsentRecord[]> {
    const conditions = [];
    if (search.subjectId) {
      if (!isUuid(search.subjectId)) return [];
      conditions.push(eq(consents.subjectId, search.subjectId));
    }
    if (search.consentType) conditions.push(eq(consents.consentType, search.consentType));
    if (search.tenantScope) {
      const scope = search.tenantScope.filter((t) => isUuid(t));
      if (scope.length === 0) return [];
      conditions.push(inArray(consents.tenantId, scope));
    }
    const rows = await this.db
      .select()
      .from(consents)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(consents.createdAt));
    return rows.map(rowToRecord);
  }

  async current(subjectId: string): Promise<Record<string, boolean>> {
    if (!isUuid(subjectId)) return {};
    const rows: ConsentRow[] = await this.db
      .select()
      .from(consents)
      .where(eq(consents.subjectId, subjectId))
      .orderBy(desc(consents.createdAt));
    const out: Record<string, boolean> = {};
    for (const row of rows) {
      if (!(row.consentType in out)) {
        // GL-A3-2: expiry gates activity exactly like the in-memory store.
        out[row.consentType] = row.granted && isEffectiveAt(rowToRecord(row));
      }
    }
    return out;
  }
}

/**
 * Pick the store at boot (deletion-store precedent). Production REQUIRES the
 * Postgres store: an in-memory consent ledger silently kept brain-svc's
 * COPPA gate closed forever (nothing wrote the table it reads) and forgot
 * every recorded decision on restart.
 */
export function selectConsentStore(db: any | null | undefined): ConsentStore {
  if (db) return new PostgresConsentStore(db);
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "data-governance-svc: DATABASE_URL / drizzle client required in production. " +
        "InMemoryConsentStore must NOT be used in production — consent decisions " +
        "would be lost on restart and the durable consents table (brain-svc's " +
        "COPPA gate) would never be written.",
    );
  }
  return new InMemoryConsentStore();
}

let STORE: ConsentStore = new InMemoryConsentStore();

export function initConsentStoreFromDb(db: any | null | undefined): void {
  STORE = selectConsentStore(db);
}

export function getConsentStore(): ConsentStore {
  return STORE;
}

export function clearConsentStoreForTest(): void {
  if (STORE instanceof InMemoryConsentStore) STORE.clear();
}

// ── thin module-level API (kept for the existing route/import contract) ─────

export function recordConsent(input: RecordConsentInput): Promise<ConsentRecord> {
  return STORE.record(input);
}

export function revokeConsent(input: RevokeConsentInput): Promise<ConsentRecord | null> {
  return STORE.revoke(input);
}

export function searchConsents(search: ConsentSearch = {}): Promise<ConsentRecord[]> {
  return STORE.search(search);
}

export function currentConsents(subjectId: string): Promise<Record<string, boolean>> {
  return STORE.current(subjectId);
}
