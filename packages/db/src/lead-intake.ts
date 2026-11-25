/**
 * C12 — public enquiry intake -> canonical sales lead (one transaction).
 *
 * The discovery / partner-enquiry form posts (through the web BFF) to the
 * comms-svc public intake. Before this module the intake wrote
 * `contact_submissions` only, while the sales queue (admin-svc) read
 * `lead_submissions` only — a real visitor receipt with no operator
 * follow-through. `recordIntakeLead` is now the single intake authority:
 *
 *   1. the visitor receipt (contact_submissions: reference, idempotency key,
 *      request fingerprint),
 *   2. the canonical lead (lead_submissions: type discovery|partner,
 *      contact_submission_id UNIQUE, reference, handoff_status = pending),
 *   3. the durable CRM handoff event (adaptive_event_outbox, idempotency key
 *      "lead.handoff:<lead id>", drained by admin-svc's existing outbox worker)
 *
 * commit together or not at all. Idempotency is bound to a NORMALIZED REQUEST
 * FINGERPRINT: an exact replay of (type, idempotencyKey) answers the original
 * reference as `duplicate`; the same key with a different payload is a
 * `conflict` the caller turns into a 409 with a correction path (resubmit with
 * a fresh key). `backfillIntakeLeads` maps every historical receipt onto one
 * lead and is safe to rerun.
 *
 * Nothing here touches a learner: the intake carries organization contact
 * fields only, and `lead_submissions` has no learner column.
 */
import { createHash, randomUUID } from "node:crypto";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { contactSubmissions } from "./schema/comms.js";
import { leadSubmissions } from "./schema/admin.js";
import { adaptiveEventOutbox } from "./schema/main-brain.js";
import { enqueueAdaptiveEvent } from "./adaptive-outbox.js";

/** Public intake kinds and the lead type each one lands as in the sales queue. */
export const INTAKE_LEAD_TYPES = {
  demo_request: "discovery",
  partner_enquiry: "partner",
} as const;
export type IntakeContactType = keyof typeof INTAKE_LEAD_TYPES;
export type IntakeLeadType = (typeof INTAKE_LEAD_TYPES)[IntakeContactType];
export const INTAKE_CONTACT_TYPES = Object.keys(INTAKE_LEAD_TYPES) as IntakeContactType[];

/** Outbox coordinates of the CRM handoff. The queue owner (admin-svc) drains
 *  its own `sourceService`, so the row is stamped for it regardless of which
 *  service recorded the lead. */
export const LEAD_HANDOFF_EVENT_TYPE = "lead.handoff.requested";
export const LEAD_HANDOFF_SOURCE_SERVICE = "admin-svc";
export const LEAD_HANDOFF_AUDIENCE = "crm";
export const LEAD_HANDOFF_MAX_ATTEMPTS = 8;
/** Outbox idempotency-key prefix; `LEAD_HANDOFF_KEY_PREFIX || lead id` is the row of a lead (SQL joins use it too). */
export const LEAD_HANDOFF_KEY_PREFIX = "lead.handoff:";
export const leadHandoffIdempotencyKey = (leadId: string) => `${LEAD_HANDOFF_KEY_PREFIX}${leadId}`;

export const LEAD_HANDOFF_STATUSES = [
  "not_requested",
  "pending",
  "delivered",
  "skipped",
  "failed",
  "dead_letter",
] as const;
export type LeadHandoffStatus = (typeof LEAD_HANDOFF_STATUSES)[number];

/**
 * Lead-side handoff states whose replay the OUTBOX ROW decides (see
 * `requeueLeadHandoff`): the lead column is a mirror the handler writes, and
 * a row that failed or dead-lettered without a handler outcome (an admin-svc
 * build that did not know the event type, a handler that threw) leaves the
 * mirror on `pending` — that lead is still replayable. Only `delivered` is
 * final on the lead side.
 */
export const LEAD_HANDOFF_RETRYABLE_STATUSES: readonly LeadHandoffStatus[] = [
  "not_requested",
  "pending",
  "skipped",
  "failed",
  "dead_letter",
];

/** Outbox statuses of a handoff row that mean "no delivery is running or scheduled": replayable. */
export const LEAD_HANDOFF_REPLAYABLE_OUTBOX_STATUSES = ["failed", "dead_letter"] as const;

/** Visitor-facing receipt: "AIVO-" + the first 8 hex chars of the receipt id, uppercased. */
export const intakeReference = (contactSubmissionId: string) =>
  `AIVO-${contactSubmissionId.slice(0, 8).toUpperCase()}`;

export interface IntakeLeadInput {
  type: IntakeContactType;
  name: string;
  email: string;
  company?: string | null;
  role?: string | null;
  schoolSize?: string | null;
  message?: string | null;
  source?: string | null;
  /** Minted once per mounted form; resent verbatim on every retry. Optional (no dedupe without it). */
  idempotencyKey?: string | null;
}

const collapse = (v: unknown) =>
  typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";

/**
 * Stable sha256 over the fields that make two submissions "the same request".
 * Whitespace runs collapse, email is case-insensitive; `source` and the key
 * itself are deliberately excluded (a retry from the same form must match).
 */
export function intakeRequestFingerprint(input: {
  type: string;
  name?: unknown;
  email?: unknown;
  company?: unknown;
  role?: unknown;
  schoolSize?: unknown;
  message?: unknown;
}): string {
  const canonical = JSON.stringify([
    input.type,
    collapse(input.name),
    collapse(input.email).toLowerCase(),
    collapse(input.company),
    collapse(input.role),
    collapse(input.schoolSize),
    collapse(input.message),
  ]);
  return createHash("sha256").update(canonical).digest("hex");
}

/** The persisted fingerprint of a receipt, or the one its stored payload implies. */
export function existingReceiptFingerprint(
  type: string,
  row: {
    requestFingerprint?: string | null;
    name?: unknown;
    email?: unknown;
    company?: unknown;
    role?: unknown;
    schoolSize?: unknown;
    message?: unknown;
  },
): string {
  if (typeof row.requestFingerprint === "string" && row.requestFingerprint.length > 0) {
    return row.requestFingerprint;
  }
  return intakeRequestFingerprint({
    type,
    name: row.name,
    email: row.email,
    company: row.company,
    role: row.role,
    schoolSize: row.schoolSize,
    message: row.message,
  });
}

export type RecordIntakeLeadResult =
  | {
      outcome: "created";
      reference: string;
      contactSubmissionId: string;
      leadId: string;
      leadType: IntakeLeadType;
      handoffEnqueued: boolean;
    }
  | { outcome: "duplicate"; reference: string; contactSubmissionId: string }
  | { outcome: "conflict"; reference: string; contactSubmissionId: string };

export const isUniqueViolation = (err: unknown): boolean => {
  const e = err as { code?: unknown; cause?: { code?: unknown } } | null;
  return String(e?.code) === "23505" || String(e?.cause?.code) === "23505";
};

/** Structural slice: a Database (or, for the enqueue helpers, a transaction handle). */
interface DbLike {
  insert: (...args: never[]) => unknown;
  select: (...args: never[]) => unknown;
  update: (...args: never[]) => unknown;
}
interface TxDbLike extends DbLike {
  transaction: (fn: (tx: DbLike) => Promise<unknown>) => Promise<unknown>;
}

/**
 * Write receipt + lead + handoff event in ONE transaction. The unique partial
 * index on contact_submissions (type, idempotency_key) is what refuses a
 * replay: the whole transaction rolls back and the existing receipt decides
 * between `duplicate` (same fingerprint) and `conflict` (different payload
 * under the same key). A receipt written before fingerprints were persisted
 * is compared through the payload it stored (`existingReceiptFingerprint`).
 */
export async function recordIntakeLead(
  dbLike: TxDbLike,
  input: IntakeLeadInput,
  options: { enqueueHandoff?: boolean; now?: () => Date; id?: string } = {},
): Promise<RecordIntakeLeadResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const leadType = INTAKE_LEAD_TYPES[input.type];
  if (!leadType) throw new Error(`recordIntakeLead: unsupported intake type ${input.type}`);
  const idempotencyKey = input.idempotencyKey || null;
  const fingerprint = intakeRequestFingerprint(input);
  const contactSubmissionId = options.id ?? randomUUID();
  const reference = intakeReference(contactSubmissionId);
  const enqueueHandoff = options.enqueueHandoff ?? true;
  const now = options.now ?? (() => new Date());

  const write = async (tx: any) => {
    await tx.insert(contactSubmissions).values({
      id: contactSubmissionId,
      type: input.type,
      name: input.name,
      email: input.email,
      company: input.company || null,
      role: input.role || null,
      schoolSize: input.schoolSize || null,
      message: input.message || null,
      source: input.source || "website",
      idempotencyKey,
      reference,
      requestFingerprint: fingerprint,
    });
    const [lead] = await tx
      .insert(leadSubmissions)
      .values({
        type: leadType,
        name: input.name,
        email: input.email,
        company: input.company || null,
        role: input.role || null,
        message: input.message || null,
        schoolSize: input.schoolSize || null,
        source: input.source || "website",
        contactSubmissionId,
        reference,
        requestFingerprint: fingerprint,
        handoffStatus: enqueueHandoff ? "pending" : "not_requested",
      })
      .returning({ id: leadSubmissions.id });
    let handoffEnqueued = false;
    if (enqueueHandoff) {
      const enq = await enqueueLeadHandoff(tx, {
        leadId: lead.id,
        contactSubmissionId,
        reference,
        leadType,
        now,
      });
      handoffEnqueued = enq.enqueued;
    }
    return { leadId: lead.id as string, handoffEnqueued };
  };

  try {
    const written = (await db.transaction(write)) as { leadId: string; handoffEnqueued: boolean };
    return {
      outcome: "created",
      reference,
      contactSubmissionId,
      leadId: written.leadId,
      leadType,
      handoffEnqueued: written.handoffEnqueued,
    };
  } catch (err) {
    if (!idempotencyKey || !isUniqueViolation(err)) throw err;
    const [existing] = await db
      .select({
        id: contactSubmissions.id,
        reference: contactSubmissions.reference,
        requestFingerprint: contactSubmissions.requestFingerprint,
        name: contactSubmissions.name,
        email: contactSubmissions.email,
        company: contactSubmissions.company,
        role: contactSubmissions.role,
        schoolSize: contactSubmissions.schoolSize,
        message: contactSubmissions.message,
      })
      .from(contactSubmissions)
      .where(
        and(
          eq(contactSubmissions.type, input.type),
          eq(contactSubmissions.idempotencyKey, idempotencyKey),
        ),
      )
      .limit(1);
    if (!existing) throw err;
    const ref = existing.reference ?? intakeReference(existing.id);
    // The stored columns ARE the original payload, so a receipt written
    // before fingerprints were persisted (0282-0285) is compared exactly like
    // a new one: its fingerprint is derived from what it stored. A visitor who
    // edits after an ambiguous failure and retries under the old key is
    // refused (409 + original reference) whichever migration wrote the row.
    const existingFingerprint = existingReceiptFingerprint(input.type, existing);
    const changed = existingFingerprint !== fingerprint;
    return changed
      ? { outcome: "conflict", reference: ref, contactSubmissionId: existing.id }
      : { outcome: "duplicate", reference: ref, contactSubmissionId: existing.id };
  }
}

/** Enqueue (idempotently) the CRM handoff event for a lead — same tx as the lead write. */
export async function enqueueLeadHandoff(
  dbLike: DbLike,
  lead: {
    leadId: string;
    contactSubmissionId: string | null;
    reference: string | null;
    leadType: string;
    now?: () => Date;
  },
): Promise<{ enqueued: boolean; id?: string }> {
  return enqueueAdaptiveEvent(dbLike as never, {
    eventType: LEAD_HANDOFF_EVENT_TYPE,
    aggregateType: "lead",
    aggregateId: lead.leadId,
    payload: {
      leadId: lead.leadId,
      contactSubmissionId: lead.contactSubmissionId,
      reference: lead.reference,
      leadType: lead.leadType,
      requestedAt: (lead.now ?? (() => new Date()))().toISOString(),
    },
    sourceService: LEAD_HANDOFF_SOURCE_SERVICE,
    audience: LEAD_HANDOFF_AUDIENCE,
    idempotencyKey: leadHandoffIdempotencyKey(lead.leadId),
    maxAttempts: LEAD_HANDOFF_MAX_ATTEMPTS,
  });
}

export type RequeueLeadHandoffResult =
  | {
      result: "requeued" | "enqueued";
      from: LeadHandoffStatus;
      /** Outbox status the row had before the flip (null when one was enqueued). */
      outboxFrom: string | null;
      outboxId?: string;
    }
  | { result: "not_found" }
  | {
      result: "not_retryable";
      reason: "already_pending" | "already_delivered";
      handoffStatus: LeadHandoffStatus;
      outboxStatus: string | null;
    }
  | { result: "in_flight"; handoffStatus: LeadHandoffStatus; outboxStatus: string; leaseExpiresAt: Date };

/**
 * Operator retry, decided in ONE transaction against the DURABLE state — the
 * outbox row, not the lead's mirror column (which only the handler writes,
 * so a row that failed or dead-lettered without a handler outcome leaves the
 * lead reading `pending` forever: an admin-svc build that did not know the
 * event type during a rollout, a handler that threw). Both rows are locked:
 *   - no outbox row: a lead already `delivered` is refused; any other lead
 *     (backfill without --handoff, a row that went missing) gets one
 *     `enqueued` — nothing durable would ever deliver it otherwise;
 *   - row `delivering` with an unexpired visibility lease: a worker holds it
 *     RIGHT NOW — `in_flight`, untouched — because flipping it to pending
 *     would let the next drain claim it while the first CRM POST is still
 *     out (double-send). Once the lease has expired the row is provably
 *     abandoned (see `requeueStaleDeliveries`) and may be requeued;
 *   - row `pending`: the drain will pick it up — `already_pending`;
 *   - row `delivered` AND lead `delivered`: final — `already_delivered`;
 *   - otherwise (`failed`, `dead_letter`, an expired `delivering`, or a
 *     `delivered` row whose lead never recorded delivery — e.g. `skipped`
 *     because the CRM was unconfigured) the row flips back to pending
 *     (`requeued`) and the lead is marked pending. The handler is
 *     idempotent, so a replay of a lead the CRM already has makes no call.
 * `attempts` is deliberately NOT reset (same rule as `replayDeadLetters`): a
 * lead whose retries were exhausted gets one more attempt per operator click.
 */
export async function requeueLeadHandoff(
  dbLike: TxDbLike,
  leadId: string,
  options: { now?: () => Date } = {},
): Promise<RequeueLeadHandoffResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const now = options.now ?? (() => new Date());
  const key = leadHandoffIdempotencyKey(leadId);
  const run = async (tx: any): Promise<RequeueLeadHandoffResult> => {
    const [lead] = await tx
      .select({
        id: leadSubmissions.id,
        type: leadSubmissions.type,
        contactSubmissionId: leadSubmissions.contactSubmissionId,
        reference: leadSubmissions.reference,
        handoffStatus: leadSubmissions.handoffStatus,
      })
      .from(leadSubmissions)
      .where(eq(leadSubmissions.id, leadId))
      .limit(1)
      .for("update");
    if (!lead) return { result: "not_found" };
    const from = lead.handoffStatus as LeadHandoffStatus;

    const at = now();
    const [row] = await tx
      .select({
        id: adaptiveEventOutbox.id,
        status: adaptiveEventOutbox.status,
        nextAttemptAt: adaptiveEventOutbox.nextAttemptAt,
      })
      .from(adaptiveEventOutbox)
      .where(eq(adaptiveEventOutbox.idempotencyKey, key))
      .limit(1)
      .for("update");
    const outboxStatus: string | null = row ? String(row.status) : null;
    const leaseExpiresAt: Date | null = row?.nextAttemptAt instanceof Date ? row.nextAttemptAt : null;
    if (row && row.status === "delivering" && leaseExpiresAt && leaseExpiresAt.getTime() > at.getTime()) {
      return { result: "in_flight", handoffStatus: from, outboxStatus: "delivering", leaseExpiresAt };
    }
    if (row && row.status === "pending") {
      return { result: "not_retryable", reason: "already_pending", handoffStatus: from, outboxStatus };
    }
    if (from === "delivered" && (!row || row.status === "delivered")) {
      return { result: "not_retryable", reason: "already_delivered", handoffStatus: from, outboxStatus };
    }

    let result: "requeued" | "enqueued";
    let outboxId: string | undefined;
    if (row) {
      await tx
        .update(adaptiveEventOutbox)
        .set({ status: "pending", nextAttemptAt: at, lastError: null })
        .where(eq(adaptiveEventOutbox.id, row.id));
      result = "requeued";
      outboxId = row.id;
    } else {
      const enq = await enqueueLeadHandoff(tx, {
        leadId,
        contactSubmissionId: lead.contactSubmissionId,
        reference: lead.reference,
        leadType: lead.type,
        now,
      });
      result = "enqueued";
      outboxId = enq.id;
    }
    await tx
      .update(leadSubmissions)
      .set({ handoffStatus: "pending", handoffLastError: null, updatedAt: at })
      .where(eq(leadSubmissions.id, leadId));
    return { result, from, outboxFrom: outboxStatus, outboxId };
  };
  return (await db.transaction(run)) as RequeueLeadHandoffResult;
}

/**
 * Heal the lead-side mirror of handoff rows that FAILED or DEAD-LETTERED
 * without the handler ever recording an outcome on the lead — the drain
 * marks the ROW on every path (an unknown event type dead-letters at once,
 * a thrown handler is retried), but only the handler writes the LEAD. Such a
 * lead reads `pending` although nothing is scheduled: invisible in the
 * failed / dead-letter views until this runs. Idempotent (a healed lead no
 * longer matches); a lead the handler did mark is never touched, and a
 * `delivered` lead never regresses. Run it from the same worker cycle as the
 * drain. `attempts` is the larger of the two counters — the row's counts
 * attempts the handler never saw.
 *
 * Locking: ONE transaction that first locks BOTH rows of every candidate
 * (`SELECT … FOR UPDATE OF lead_submissions, adaptive_event_outbox`) and only
 * then writes the leads it locked. A single `UPDATE … FROM` would lock the
 * lead alone: blocked behind an operator retry (`requeueLeadHandoff`, which
 * holds the lead while flipping the row back to `pending`), Postgres would
 * re-check the lead's NEW version but keep the OUTBOX row from the statement
 * snapshot (`dead_letter`) and write that onto a lead whose row is queued —
 * the queue would list a queued handoff under dead_letter until the next
 * cycle. With both rows locked the re-check sees both committed versions and
 * the just-requeued lead drops out. Lock order is lead → row, the same order
 * the retry takes them in (the drain claims rows with SKIP LOCKED and never
 * waits on a row while holding a lead), so the two cannot deadlock.
 *
 * `leadIds` restricts the heal to those leads — the same scoping the drain's
 * `idempotencyKeys` gives a targeted replay, or a test that must not heal
 * (and so race) poisoned leads another concurrent suite owns. Omitted = every
 * poisoned lead, which is what the drain cycle runs.
 */
export async function reconcileLeadHandoffMirrors(
  dbLike: TxDbLike,
  options: { now?: () => Date; log?: (o: object, m?: string) => void; leadIds?: readonly string[] } = {},
): Promise<Array<{ leadId: string; handoffStatus: LeadHandoffStatus; outboxId: string }>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  if (options.leadIds && options.leadIds.length === 0) return [];
  const at = (options.now ?? (() => new Date()))();
  const rowOfLead = sql`${adaptiveEventOutbox.idempotencyKey} = ${LEAD_HANDOFF_KEY_PREFIX} || ${leadSubmissions.id}::text`;
  const poisoned = and(
    sql`${adaptiveEventOutbox.status} IN ('failed', 'dead_letter')`,
    eq(leadSubmissions.handoffStatus, "pending"),
    options.leadIds ? inArray(leadSubmissions.id, [...options.leadIds]) : undefined,
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const run = async (tx: any): Promise<Array<{ leadId: string; handoffStatus: string; outboxId: string }>> => {
    // Lock lead AND row of every candidate; a candidate whose committed
    // versions no longer match (retry flipped the row to pending) drops out.
    const locked: Array<{ leadId: string }> = await tx
      .select({ leadId: leadSubmissions.id })
      .from(leadSubmissions)
      .innerJoin(adaptiveEventOutbox, rowOfLead)
      .where(poisoned)
      .for("update", { of: [leadSubmissions, adaptiveEventOutbox] });
    if (locked.length === 0) return [];
    const ids = locked.map((c) => c.leadId);
    // Same transaction, both rows locked: this statement's snapshot holds
    // exactly the versions the locks were taken on.
    return await tx
      .update(leadSubmissions)
      .set({
        handoffStatus: sql`${adaptiveEventOutbox.status}`,
        handoffLastError: sql`COALESCE(${adaptiveEventOutbox.lastError}, 'outbox row ' || ${adaptiveEventOutbox.status} || ' without a recorded handler outcome')`,
        // Raw sql params bypass the column's driver mapping: bind the ISO text, not the Date.
        handoffLastAttemptAt: sql`COALESCE(${leadSubmissions.handoffLastAttemptAt}, ${at.toISOString()}::timestamp)`,
        handoffAttempts: sql`GREATEST(${leadSubmissions.handoffAttempts}, ${adaptiveEventOutbox.attempts})`,
        updatedAt: at,
      })
      .from(adaptiveEventOutbox)
      .where(and(rowOfLead, poisoned, inArray(leadSubmissions.id, ids)))
      .returning({
        leadId: leadSubmissions.id,
        handoffStatus: adaptiveEventOutbox.status,
        outboxId: adaptiveEventOutbox.id,
      });
  };
  const rows = (await db.transaction(run)) as Array<{ leadId: string; handoffStatus: string; outboxId: string }>;
  if (rows.length > 0) {
    options.log?.(
      { event: "lead_intake.handoff_mirror_reconciled", count: rows.length, leadIds: rows.map((r) => r.leadId) },
      "[lead-intake] handoff rows failed without a handler outcome; lead mirrors healed",
    );
  }
  return rows.map((r) => ({ ...r, handoffStatus: r.handoffStatus as LeadHandoffStatus }));
}

/**
 * Record the outcome of one handoff delivery attempt on the canonical lead.
 * Idempotent: a redelivery of an already-delivered lead is a no-op success.
 */
export async function markLeadHandoff(
  dbLike: DbLike,
  leadId: string,
  outcome:
    | { status: "delivered" }
    | { status: "skipped"; reason: string }
    | { status: "failed" | "dead_letter"; error: string },
  options: { now?: () => Date } = {},
): Promise<void> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const at = (options.now ?? (() => new Date()))();
  if (outcome.status === "delivered") {
    await db
      .update(leadSubmissions)
      .set({
        handoffStatus: "delivered",
        handoffDeliveredAt: at,
        handoffLastAttemptAt: at,
        handoffLastError: null,
        handoffAttempts: sql`${leadSubmissions.handoffAttempts} + 1`,
        updatedAt: at,
      })
      .where(and(eq(leadSubmissions.id, leadId), sql`${leadSubmissions.handoffStatus} <> 'delivered'`));
    return;
  }
  if (outcome.status === "skipped") {
    await db
      .update(leadSubmissions)
      .set({
        handoffStatus: "skipped",
        handoffLastAttemptAt: at,
        handoffLastError: outcome.reason.slice(0, 2000),
        updatedAt: at,
      })
      .where(and(eq(leadSubmissions.id, leadId), sql`${leadSubmissions.handoffStatus} <> 'delivered'`));
    return;
  }
  await db
    .update(leadSubmissions)
    .set({
      handoffStatus: outcome.status,
      handoffLastAttemptAt: at,
      handoffLastError: outcome.error.slice(0, 2000),
      handoffAttempts: sql`${leadSubmissions.handoffAttempts} + 1`,
      updatedAt: at,
    })
    .where(and(eq(leadSubmissions.id, leadId), sql`${leadSubmissions.handoffStatus} <> 'delivered'`));
}

export interface BackfillIntakeLeadsResult {
  scanned: number;
  created: number;
  /** Receipts whose NULL reference was derived from the row id. */
  referencesFilled: number;
  /** Receipts (written before 0286) whose NULL request_fingerprint was derived from the stored payload. */
  fingerprintsFilled: number;
  /** Receipts re-bound to an UNBOUND lead of theirs (a rollback of 0286 dropped the binding) instead of a new one. */
  rebound: number;
  /** Receipts left alone: unsupported type, an already-bound lead raced us, or an ambiguous unbound match. */
  skipped: number;
}

/**
 * Idempotent backfill: every historical demo_request / partner_enquiry receipt
 * without a lead gets exactly one lead (keyed by contact_submission_id) and,
 * where missing, its reference derived from its id — the same derivation the
 * live intake uses, so the visitor's receipt and the queue agree — and its
 * request_fingerprint derived from the stored payload, so the live replay
 * check compares a legacy receipt exactly like a new one. Rows that already
 * map are skipped; a rerun creates nothing. Historical rows do not get a CRM
 * handoff unless asked (`enqueueHandoff`), so a rerun never spams a CRM with
 * years-old contacts.
 *
 * Rollback guard: after `db:migrate:down` of 0286 and a re-apply, every
 * intake lead survives UNBOUND (contact_submission_id NULL). Creating a lead
 * per receipt then would duplicate every historical contact, so a receipt
 * whose own lead is found unbound — same lead type, same email, same
 * created_at (to the millisecond: the live intake stamps both rows with the
 * transaction time, the backfill copies the receipt's) — is RE-BOUND to it
 * instead; an ambiguous match (more than one) is skipped and reported. The
 * authoritative restore of owner / handoff state after a rollback is the
 * JSONL export `db:migrate:down` writes (see the 0286 down file).
 */
export async function backfillIntakeLeads(
  dbLike: TxDbLike,
  options: {
    batchSize?: number;
    enqueueHandoff?: boolean;
    now?: () => Date;
    log?: (o: object, m?: string) => void;
    /**
     * Restrict the pass to these receipts (contact_submissions ids). Omitted
     * = every receipt, which is what the operator script runs; a test passes
     * its own receipts so another suite's rows on a shared database are
     * neither touched nor counted.
     */
    contactSubmissionIds?: readonly string[];
  } = {},
): Promise<BackfillIntakeLeadsResult> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = dbLike as any;
  const batchSize = options.batchSize ?? 200;
  const enqueueHandoff = options.enqueueHandoff ?? false;
  const now = options.now ?? (() => new Date());
  const result: BackfillIntakeLeadsResult = {
    scanned: 0,
    created: 0,
    referencesFilled: 0,
    fingerprintsFilled: 0,
    rebound: 0,
    skipped: 0,
  };
  let lastId: string | null = null;
  for (;;) {
    const rows: Array<{
      id: string;
      type: string;
      name: string | null;
      email: string;
      company: string | null;
      role: string | null;
      schoolSize: string | null;
      message: string | null;
      source: string | null;
      idempotencyKey: string | null;
      reference: string | null;
      requestFingerprint: string | null;
      createdAt: Date;
      leadId: string | null;
    }> = await db
      .select({
        id: contactSubmissions.id,
        type: contactSubmissions.type,
        name: contactSubmissions.name,
        email: contactSubmissions.email,
        company: contactSubmissions.company,
        role: contactSubmissions.role,
        schoolSize: contactSubmissions.schoolSize,
        message: contactSubmissions.message,
        source: contactSubmissions.source,
        idempotencyKey: contactSubmissions.idempotencyKey,
        reference: contactSubmissions.reference,
        requestFingerprint: contactSubmissions.requestFingerprint,
        createdAt: contactSubmissions.createdAt,
        leadId: leadSubmissions.id,
      })
      .from(contactSubmissions)
      .leftJoin(leadSubmissions, eq(leadSubmissions.contactSubmissionId, contactSubmissions.id))
      .where(
        and(
          sql`${contactSubmissions.type} IN ('demo_request', 'partner_enquiry')`,
          isNull(leadSubmissions.id),
          lastId ? sql`${contactSubmissions.id} > ${lastId}` : undefined,
          options.contactSubmissionIds
            ? options.contactSubmissionIds.length > 0
              ? inArray(contactSubmissions.id, [...options.contactSubmissionIds])
              : sql`FALSE`
            : undefined,
        ),
      )
      .orderBy(contactSubmissions.id)
      .limit(batchSize);
    if (rows.length === 0) break;
    for (const row of rows) {
      result.scanned += 1;
      lastId = row.id;
      const type = row.type as IntakeContactType;
      const leadType = INTAKE_LEAD_TYPES[type];
      if (!leadType) {
        result.skipped += 1;
        continue;
      }
      const reference = row.reference ?? intakeReference(row.id);
      const fingerprint =
        row.requestFingerprint ??
        intakeRequestFingerprint({
          type,
          name: row.name,
          email: row.email,
          company: row.company,
          role: row.role,
          schoolSize: row.schoolSize,
          message: row.message,
        });
      const run = async (tx: any) => {
        if (!row.reference || !row.requestFingerprint) {
          // COALESCE keeps whatever a concurrent writer already stored.
          await tx
            .update(contactSubmissions)
            .set({
              reference: sql`COALESCE(${contactSubmissions.reference}, ${reference})`,
              requestFingerprint: sql`COALESCE(${contactSubmissions.requestFingerprint}, ${fingerprint})`,
            })
            .where(eq(contactSubmissions.id, row.id));
          if (!row.reference) result.referencesFilled += 1;
          if (!row.requestFingerprint) result.fingerprintsFilled += 1;
        }
        const unbound: Array<{ id: string }> = await tx
          .select({ id: leadSubmissions.id })
          .from(leadSubmissions)
          .where(
            and(
              eq(leadSubmissions.type, leadType),
              isNull(leadSubmissions.contactSubmissionId),
              eq(leadSubmissions.email, row.email),
              sql`date_trunc('milliseconds', ${leadSubmissions.createdAt}) = date_trunc('milliseconds', (SELECT c.created_at FROM contact_submissions c WHERE c.id = ${row.id}::uuid))`,
            ),
          )
          .orderBy(leadSubmissions.id)
          .limit(2)
          .for("update");
        if (unbound.length === 1) {
          await tx
            .update(leadSubmissions)
            .set({
              contactSubmissionId: row.id,
              reference: sql`COALESCE(${leadSubmissions.reference}, ${reference})`,
              requestFingerprint: sql`COALESCE(${leadSubmissions.requestFingerprint}, ${fingerprint})`,
              updatedAt: now(),
            })
            .where(and(eq(leadSubmissions.id, unbound[0]!.id), isNull(leadSubmissions.contactSubmissionId)));
          result.rebound += 1;
          return;
        }
        if (unbound.length > 1) {
          result.skipped += 1;
          options.log?.(
            { event: "lead_intake.backfill.ambiguous", contactSubmissionId: row.id, leadType, candidates: unbound.map((u) => u.id) },
            "[lead-intake] backfill: more than one unbound lead matches this receipt — left for an operator",
          );
          return;
        }
        const inserted = await tx
          .insert(leadSubmissions)
          .values({
            type: leadType,
            name: row.name || row.email,
            email: row.email,
            company: row.company,
            role: row.role,
            message: row.message,
            schoolSize: row.schoolSize,
            source: row.source || "website",
            contactSubmissionId: row.id,
            reference,
            requestFingerprint: fingerprint,
            handoffStatus: enqueueHandoff ? "pending" : "not_requested",
            createdAt: row.createdAt,
            updatedAt: now(),
          })
          .onConflictDoNothing()
          .returning({ id: leadSubmissions.id });
        if (inserted.length === 0) {
          result.skipped += 1;
          return;
        }
        result.created += 1;
        if (enqueueHandoff) {
          await enqueueLeadHandoff(tx, {
            leadId: inserted[0].id,
            contactSubmissionId: row.id,
            reference,
            leadType,
            now,
          });
        }
      };
      await db.transaction(run);
    }
    options.log?.({ event: "lead_intake.backfill.batch", ...result }, "[lead-intake] backfill batch");
    if (rows.length < batchSize) break;
  }
  return result;
}
