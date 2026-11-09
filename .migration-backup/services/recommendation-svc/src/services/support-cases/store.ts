/**
 * F5 — support case persistence.
 *
 * `SupportCaseStore` exposes the primitive, transactional operations the
 * case service composes (docs/product-success/feature-contracts.md#f5):
 *
 *   * `updateCase` is a compare-and-set on `version` — a stale
 *     `expectedVersion` touches nothing (the service answers 409
 *     STALE_VERSION); every successful update bumps `version`;
 *   * `appendEvent` writes the append-only `learning_support_case_events`
 *     row INSIDE the same transaction as the state change, so a case can
 *     never move without its audit row (and `eventKey` makes job-emitted
 *     events idempotent across sweep restarts);
 *   * `createNotificationTask` is the existing `notification_tasks` fan-out
 *     with the DB-level dedupe index (`case:<caseId>:<kind>:<target>`), so a
 *     repeated sweep never files a second task;
 *   * nothing in the store decides ACCESS — assignment is data, and every
 *     read/write by a human still goes through resolveLearnerAccess in the
 *     routes.
 *
 * Two implementations: Drizzle over Postgres (production) and an in-memory
 * store (dev without DATABASE_URL + route tests), both behind the same
 * interface so the service, sweep and routes are written once.
 */
import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import {
  districtSettings,
  learningSupportCaseActions,
  learningSupportCaseEvents,
  learningSupportCases,
  notificationTasks,
  supportReviewerAvailability,
  type Database,
  type SupportCaseStatus,
} from "@aivo/db";
import {
  normalizeEvidence,
  type ActionOutcome,
  type CaseNotificationInput,
  type ClosureCriteria,
  type EscalationStep,
  type ReviewerAvailabilityRecord,
  type SafePolicyApplied,
  type SupportCaseActionRecord,
  type SupportCaseEventRecord,
  type SupportCaseRecord,
} from "./types.js";
import { DEFAULT_SUPPORT_CASE_POLICY } from "./policy.js";

export interface CaseListFilter {
  tenantId: string;
  status?: SupportCaseStatus;
  ownerUserId?: string;
  learnerId?: string;
  limit?: number;
}

export type CaseInsert = Omit<SupportCaseRecord, "id" | "version" | "createdAt" | "updatedAt"> & {
  id?: string;
};

export type CasePatch = Partial<
  Omit<SupportCaseRecord, "id" | "tenantId" | "learnerId" | "dedupKey" | "version" | "createdAt">
>;

export interface EventInsert {
  caseId: string;
  kind: string;
  actorId: string;
  actorRole: string;
  detail: Record<string, unknown>;
  eventKey?: string | null;
  createdAt?: Date;
}

export type ActionInsert = Omit<SupportCaseActionRecord, "id" | "createdAt" | "outcome" | "outcomeRecordedAt">;

export interface AvailabilityUpsert {
  tenantId: string;
  userId: string;
  status: "available" | "on_leave";
  from: Date | null;
  until: Date | null;
  backupUserId: string | null;
  note: string | null;
  updatedBy: string;
}

/** Primitive operations available inside one transaction. */
export interface SupportCaseTx {
  getCase(id: string): Promise<SupportCaseRecord | null>;
  findOpenCase(learnerId: string, dedupKey: string): Promise<SupportCaseRecord | null>;
  findLatestClosedCase(learnerId: string, dedupKey: string): Promise<SupportCaseRecord | null>;
  listCases(filter: CaseListFilter): Promise<SupportCaseRecord[]>;
  listCasesByStatus(statuses: readonly SupportCaseStatus[], limit: number): Promise<SupportCaseRecord[]>;
  /** null when the open-dedup unique index refused the row (concurrent create). */
  insertCase(values: CaseInsert, now: Date): Promise<SupportCaseRecord | null>;
  /** null when `expectedVersion` no longer matches (or the row is gone). */
  updateCase(id: string, expectedVersion: number, patch: CasePatch, now: Date): Promise<SupportCaseRecord | null>;
  /** null when `eventKey` was already recorded (idempotent job event). */
  appendEvent(values: EventInsert): Promise<SupportCaseEventRecord | null>;
  listEvents(caseId: string): Promise<SupportCaseEventRecord[]>;
  listActions(caseId: string): Promise<SupportCaseActionRecord[]>;
  getAction(id: string): Promise<SupportCaseActionRecord | null>;
  insertAction(values: ActionInsert): Promise<SupportCaseActionRecord>;
  updateAction(
    id: string,
    patch: { outcome: ActionOutcome; outcomeRecordedAt: Date },
  ): Promise<SupportCaseActionRecord | null>;
  listActionsAwaitingOutcome(dueBefore: Date, limit: number): Promise<SupportCaseActionRecord[]>;
  getAvailability(tenantId: string, userId: string): Promise<ReviewerAvailabilityRecord | null>;
  upsertAvailability(values: AvailabilityUpsert, now: Date): Promise<ReviewerAvailabilityRecord>;
  /** true when a new task row was filed; false when the dedupe key already held one. */
  createNotificationTask(values: CaseNotificationInput): Promise<boolean>;
  loadPolicyOverrides(tenantId: string): Promise<unknown>;
}

export interface SupportCaseStore extends SupportCaseTx {
  transaction<T>(fn: (tx: SupportCaseTx) => Promise<T>): Promise<T>;
}

/* ------------------------------------------------------------------ */
/* Row normalisation                                                    */
/* ------------------------------------------------------------------ */

function normalizeRoute(input: unknown): EscalationStep[] {
  if (!Array.isArray(input)) return [];
  return input
    .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
    .map((s, i) => ({
      level: typeof s.level === "number" ? s.level : i + 1,
      role: String(s.role ?? ""),
      ...(typeof s.userId === "string" ? { userId: s.userId } : {}),
    }));
}

function normalizeCriteria(input: unknown): ClosureCriteria {
  const d = DEFAULT_SUPPORT_CASE_POLICY.closureCriteria;
  const o = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  return {
    requiresAppliedAction: o.requiresAppliedAction !== false,
    requiresOutcomeCheck: o.requiresOutcomeCheck !== false,
    outcomeWindowDays:
      typeof o.outcomeWindowDays === "number" ? o.outcomeWindowDays : d.outcomeWindowDays,
    acceptedReasons: Array.isArray(o.acceptedReasons)
      ? o.acceptedReasons.filter((r): r is string => typeof r === "string")
      : [...d.acceptedReasons],
  };
}

type CaseRow = typeof learningSupportCases.$inferSelect;
type EventRow = typeof learningSupportCaseEvents.$inferSelect;
type ActionRow = typeof learningSupportCaseActions.$inferSelect;
type AvailabilityRow = typeof supportReviewerAvailability.$inferSelect;

function rowToCase(row: CaseRow): SupportCaseRecord {
  return {
    ...row,
    category: row.category as SupportCaseRecord["category"],
    status: row.status as SupportCaseStatus,
    evidenceRefs: normalizeEvidence(row.evidenceRefs),
    escalationRoute: normalizeRoute(row.escalationRoute),
    closureCriteria: normalizeCriteria(row.closureCriteria),
    safePolicyApplied: (row.safePolicyApplied as SafePolicyApplied | null) ?? null,
  };
}

function rowToEvent(row: EventRow): SupportCaseEventRecord {
  return { ...row, detail: (row.detail as Record<string, unknown>) ?? {} };
}

function rowToAction(row: ActionRow): SupportCaseActionRecord {
  return {
    ...row,
    receipt: (row.receipt as Record<string, unknown>) ?? {},
    outcome: (row.outcome as ActionOutcome | null) ?? null,
  };
}

function rowToAvailability(row: AvailabilityRow): ReviewerAvailabilityRecord {
  return { ...row, status: row.status === "on_leave" ? "on_leave" : "available" };
}

/* ------------------------------------------------------------------ */
/* Drizzle                                                              */
/* ------------------------------------------------------------------ */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Handle = any;

class DrizzleTx implements SupportCaseTx {
  constructor(protected readonly h: Handle) {}

  async getCase(id: string): Promise<SupportCaseRecord | null> {
    const [row] = await this.h
      .select()
      .from(learningSupportCases)
      .where(eq(learningSupportCases.id, id))
      .limit(1);
    return row ? rowToCase(row) : null;
  }

  async findOpenCase(learnerId: string, dedupKey: string): Promise<SupportCaseRecord | null> {
    const [row] = await this.h
      .select()
      .from(learningSupportCases)
      .where(
        and(
          eq(learningSupportCases.learnerId, learnerId),
          eq(learningSupportCases.dedupKey, dedupKey),
          sql`${learningSupportCases.status} <> 'closed'`,
        ),
      )
      .limit(1);
    return row ? rowToCase(row) : null;
  }

  async findLatestClosedCase(learnerId: string, dedupKey: string): Promise<SupportCaseRecord | null> {
    const [row] = await this.h
      .select()
      .from(learningSupportCases)
      .where(
        and(
          eq(learningSupportCases.learnerId, learnerId),
          eq(learningSupportCases.dedupKey, dedupKey),
          eq(learningSupportCases.status, "closed"),
        ),
      )
      .orderBy(desc(learningSupportCases.closedAt), desc(learningSupportCases.createdAt))
      .limit(1);
    return row ? rowToCase(row) : null;
  }

  async listCases(filter: CaseListFilter): Promise<SupportCaseRecord[]> {
    const rows: CaseRow[] = await this.h
      .select()
      .from(learningSupportCases)
      .where(
        and(
          eq(learningSupportCases.tenantId, filter.tenantId),
          ...(filter.status ? [eq(learningSupportCases.status, filter.status)] : []),
          ...(filter.ownerUserId ? [eq(learningSupportCases.ownerUserId, filter.ownerUserId)] : []),
          ...(filter.learnerId ? [eq(learningSupportCases.learnerId, filter.learnerId)] : []),
        ),
      )
      .orderBy(desc(learningSupportCases.lastSignalAt))
      .limit(filter.limit ?? 200);
    return rows.map(rowToCase);
  }

  async listCasesByStatus(statuses: readonly SupportCaseStatus[], limit: number): Promise<SupportCaseRecord[]> {
    if (statuses.length === 0) return [];
    const rows: CaseRow[] = await this.h
      .select()
      .from(learningSupportCases)
      .where(inArray(learningSupportCases.status, [...statuses]))
      .orderBy(learningSupportCases.createdAt)
      .limit(limit);
    return rows.map(rowToCase);
  }

  async insertCase(values: CaseInsert, now: Date): Promise<SupportCaseRecord | null> {
    const [row] = await this.h
      .insert(learningSupportCases)
      .values({
        ...values,
        id: values.id ?? randomUUID(),
        version: 1,
        createdAt: now,
        updatedAt: now,
      })
      .onConflictDoNothing()
      .returning();
    return row ? rowToCase(row) : null;
  }

  async updateCase(id: string, expectedVersion: number, patch: CasePatch, now: Date): Promise<SupportCaseRecord | null> {
    const [row] = await this.h
      .update(learningSupportCases)
      .set({ ...patch, version: expectedVersion + 1, updatedAt: now })
      .where(and(eq(learningSupportCases.id, id), eq(learningSupportCases.version, expectedVersion)))
      .returning();
    return row ? rowToCase(row) : null;
  }

  async appendEvent(values: EventInsert): Promise<SupportCaseEventRecord | null> {
    const [row] = await this.h
      .insert(learningSupportCaseEvents)
      .values({
        id: randomUUID(),
        caseId: values.caseId,
        kind: values.kind,
        actorId: values.actorId,
        actorRole: values.actorRole,
        detail: values.detail,
        eventKey: values.eventKey ?? null,
        createdAt: values.createdAt ?? new Date(),
      })
      .onConflictDoNothing()
      .returning();
    return row ? rowToEvent(row) : null;
  }

  async listEvents(caseId: string): Promise<SupportCaseEventRecord[]> {
    const rows: EventRow[] = await this.h
      .select()
      .from(learningSupportCaseEvents)
      .where(eq(learningSupportCaseEvents.caseId, caseId))
      .orderBy(learningSupportCaseEvents.createdAt);
    return rows.map(rowToEvent);
  }

  async listActions(caseId: string): Promise<SupportCaseActionRecord[]> {
    const rows: ActionRow[] = await this.h
      .select()
      .from(learningSupportCaseActions)
      .where(eq(learningSupportCaseActions.caseId, caseId))
      .orderBy(learningSupportCaseActions.appliedAt);
    return rows.map(rowToAction);
  }

  async getAction(id: string): Promise<SupportCaseActionRecord | null> {
    const [row] = await this.h
      .select()
      .from(learningSupportCaseActions)
      .where(eq(learningSupportCaseActions.id, id))
      .limit(1);
    return row ? rowToAction(row) : null;
  }

  async insertAction(values: ActionInsert): Promise<SupportCaseActionRecord> {
    const [row] = await this.h
      .insert(learningSupportCaseActions)
      .values({ ...values, id: randomUUID(), outcome: null, outcomeRecordedAt: null })
      .returning();
    return rowToAction(row);
  }

  async updateAction(id: string, patch: { outcome: ActionOutcome; outcomeRecordedAt: Date }): Promise<SupportCaseActionRecord | null> {
    const [row] = await this.h
      .update(learningSupportCaseActions)
      .set(patch)
      .where(and(eq(learningSupportCaseActions.id, id), isNull(learningSupportCaseActions.outcome)))
      .returning();
    return row ? rowToAction(row) : null;
  }

  async listActionsAwaitingOutcome(dueBefore: Date, limit: number): Promise<SupportCaseActionRecord[]> {
    const rows: ActionRow[] = await this.h
      .select()
      .from(learningSupportCaseActions)
      .where(
        and(
          isNull(learningSupportCaseActions.outcome),
          lte(learningSupportCaseActions.outcomeCheckDueAt, dueBefore),
        ),
      )
      .orderBy(learningSupportCaseActions.outcomeCheckDueAt)
      .limit(limit);
    return rows.map(rowToAction);
  }

  async getAvailability(tenantId: string, userId: string): Promise<ReviewerAvailabilityRecord | null> {
    const [row] = await this.h
      .select()
      .from(supportReviewerAvailability)
      .where(
        and(
          eq(supportReviewerAvailability.tenantId, tenantId),
          eq(supportReviewerAvailability.userId, userId),
        ),
      )
      .limit(1);
    return row ? rowToAvailability(row) : null;
  }

  async upsertAvailability(values: AvailabilityUpsert, now: Date): Promise<ReviewerAvailabilityRecord> {
    const [row] = await this.h
      .insert(supportReviewerAvailability)
      .values({ ...values, id: randomUUID(), createdAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: [supportReviewerAvailability.tenantId, supportReviewerAvailability.userId],
        set: {
          status: values.status,
          from: values.from,
          until: values.until,
          backupUserId: values.backupUserId,
          note: values.note,
          updatedBy: values.updatedBy,
          updatedAt: now,
        },
      })
      .returning();
    return rowToAvailability(row);
  }

  async createNotificationTask(values: CaseNotificationInput): Promise<boolean> {
    const [row] = await this.h
      .insert(notificationTasks)
      .values({
        tenantId: values.tenantId,
        schoolId: values.schoolId,
        learnerId: values.learnerId,
        audienceUserId: values.audienceUserId,
        audienceRole: values.audienceRole,
        kind: values.kind,
        title: values.title,
        body: values.body,
        deepLink: values.deepLink,
        priority: values.priority,
        dedupeKey: values.dedupeKey,
      })
      .onConflictDoNothing()
      .returning({ id: notificationTasks.id });
    return Boolean(row);
  }

  async loadPolicyOverrides(tenantId: string): Promise<unknown> {
    const [row] = await this.h
      .select({ featureOverrides: districtSettings.featureOverrides })
      .from(districtSettings)
      .where(eq(districtSettings.tenantId, tenantId))
      .limit(1);
    const fo = row?.featureOverrides;
    return fo && typeof fo === "object" ? (fo as Record<string, unknown>).supportCasePolicy ?? null : null;
  }
}

export class DrizzleSupportCaseStore extends DrizzleTx implements SupportCaseStore {
  constructor(db: Database) {
    super(db);
  }

  transaction<T>(fn: (tx: SupportCaseTx) => Promise<T>): Promise<T> {
    return (this.h as Database).transaction((tx: Handle) => fn(new DrizzleTx(tx)));
  }
}

/* ------------------------------------------------------------------ */
/* In-memory (dev without DATABASE_URL + route tests)                   */
/* ------------------------------------------------------------------ */

interface MemState {
  cases: Map<string, SupportCaseRecord>;
  events: SupportCaseEventRecord[];
  actions: Map<string, SupportCaseActionRecord>;
  availability: Map<string, ReviewerAvailabilityRecord>;
  notifications: Array<CaseNotificationInput & { id: string; createdAt: Date }>;
  policyOverrides: Map<string, unknown>;
}

function cloneState(s: MemState): MemState {
  return {
    cases: new Map([...s.cases].map(([k, v]) => [k, structuredClone(v)])),
    events: s.events.map((e) => structuredClone(e)),
    actions: new Map([...s.actions].map(([k, v]) => [k, structuredClone(v)])),
    availability: new Map([...s.availability].map(([k, v]) => [k, structuredClone(v)])),
    notifications: s.notifications.map((n) => structuredClone(n)),
    policyOverrides: new Map(s.policyOverrides),
  };
}

export class InMemorySupportCaseStore implements SupportCaseStore {
  private state: MemState = {
    cases: new Map(),
    events: [],
    actions: new Map(),
    availability: new Map(),
    notifications: [],
    policyOverrides: new Map(),
  };

  clear(): void {
    this.state = {
      cases: new Map(),
      events: [],
      actions: new Map(),
      availability: new Map(),
      notifications: [],
      policyOverrides: new Map(),
    };
  }

  /** Test hook: the durable notification tasks this store filed. */
  get notificationTasks(): ReadonlyArray<CaseNotificationInput & { id: string; createdAt: Date }> {
    return this.state.notifications;
  }

  setPolicyOverrides(tenantId: string, overrides: unknown): void {
    this.state.policyOverrides.set(tenantId, overrides);
  }

  async transaction<T>(fn: (tx: SupportCaseTx) => Promise<T>): Promise<T> {
    // Snapshot/restore gives the in-memory store the same all-or-nothing
    // contract as the Postgres transaction.
    const snapshot = cloneState(this.state);
    try {
      return await fn(this);
    } catch (err) {
      this.state = snapshot;
      throw err;
    }
  }

  async getCase(id: string): Promise<SupportCaseRecord | null> {
    const c = this.state.cases.get(id);
    return c ? structuredClone(c) : null;
  }

  async findOpenCase(learnerId: string, dedupKey: string): Promise<SupportCaseRecord | null> {
    for (const c of this.state.cases.values()) {
      if (c.learnerId === learnerId && c.dedupKey === dedupKey && c.status !== "closed") {
        return structuredClone(c);
      }
    }
    return null;
  }

  async findLatestClosedCase(learnerId: string, dedupKey: string): Promise<SupportCaseRecord | null> {
    const closed = [...this.state.cases.values()]
      .filter((c) => c.learnerId === learnerId && c.dedupKey === dedupKey && c.status === "closed")
      .sort((a, b) => (b.closedAt?.getTime() ?? 0) - (a.closedAt?.getTime() ?? 0));
    return closed[0] ? structuredClone(closed[0]) : null;
  }

  async listCases(filter: CaseListFilter): Promise<SupportCaseRecord[]> {
    return [...this.state.cases.values()]
      .filter(
        (c) =>
          c.tenantId === filter.tenantId &&
          (!filter.status || c.status === filter.status) &&
          (!filter.ownerUserId || c.ownerUserId === filter.ownerUserId) &&
          (!filter.learnerId || c.learnerId === filter.learnerId),
      )
      .sort((a, b) => b.lastSignalAt.getTime() - a.lastSignalAt.getTime())
      .slice(0, filter.limit ?? 200)
      .map((c) => structuredClone(c));
  }

  async listCasesByStatus(statuses: readonly SupportCaseStatus[], limit: number): Promise<SupportCaseRecord[]> {
    return [...this.state.cases.values()]
      .filter((c) => statuses.includes(c.status))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .slice(0, limit)
      .map((c) => structuredClone(c));
  }

  async insertCase(values: CaseInsert, now: Date): Promise<SupportCaseRecord | null> {
    if (await this.findOpenCase(values.learnerId, values.dedupKey)) return null;
    const record: SupportCaseRecord = {
      ...values,
      id: values.id ?? randomUUID(),
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    this.state.cases.set(record.id, record);
    return structuredClone(record);
  }

  async updateCase(id: string, expectedVersion: number, patch: CasePatch, now: Date): Promise<SupportCaseRecord | null> {
    const existing = this.state.cases.get(id);
    if (!existing || existing.version !== expectedVersion) return null;
    const updated: SupportCaseRecord = { ...existing, ...patch, version: expectedVersion + 1, updatedAt: now };
    this.state.cases.set(id, updated);
    return structuredClone(updated);
  }

  async appendEvent(values: EventInsert): Promise<SupportCaseEventRecord | null> {
    if (values.eventKey && this.state.events.some((e) => e.eventKey === values.eventKey)) return null;
    const event: SupportCaseEventRecord = {
      id: randomUUID(),
      caseId: values.caseId,
      kind: values.kind,
      actorId: values.actorId,
      actorRole: values.actorRole,
      detail: values.detail,
      eventKey: values.eventKey ?? null,
      createdAt: values.createdAt ?? new Date(),
    };
    this.state.events.push(event);
    return structuredClone(event);
  }

  async listEvents(caseId: string): Promise<SupportCaseEventRecord[]> {
    return this.state.events.filter((e) => e.caseId === caseId).map((e) => structuredClone(e));
  }

  async listActions(caseId: string): Promise<SupportCaseActionRecord[]> {
    return [...this.state.actions.values()]
      .filter((a) => a.caseId === caseId)
      .sort((a, b) => a.appliedAt.getTime() - b.appliedAt.getTime())
      .map((a) => structuredClone(a));
  }

  async getAction(id: string): Promise<SupportCaseActionRecord | null> {
    const a = this.state.actions.get(id);
    return a ? structuredClone(a) : null;
  }

  async insertAction(values: ActionInsert): Promise<SupportCaseActionRecord> {
    const action: SupportCaseActionRecord = {
      ...values,
      id: randomUUID(),
      outcome: null,
      outcomeRecordedAt: null,
      createdAt: new Date(),
    };
    this.state.actions.set(action.id, action);
    return structuredClone(action);
  }

  async updateAction(id: string, patch: { outcome: ActionOutcome; outcomeRecordedAt: Date }): Promise<SupportCaseActionRecord | null> {
    const existing = this.state.actions.get(id);
    if (!existing || existing.outcome) return null;
    const updated = { ...existing, ...patch };
    this.state.actions.set(id, updated);
    return structuredClone(updated);
  }

  async listActionsAwaitingOutcome(dueBefore: Date, limit: number): Promise<SupportCaseActionRecord[]> {
    return [...this.state.actions.values()]
      .filter((a) => !a.outcome && a.outcomeCheckDueAt.getTime() <= dueBefore.getTime())
      .sort((a, b) => a.outcomeCheckDueAt.getTime() - b.outcomeCheckDueAt.getTime())
      .slice(0, limit)
      .map((a) => structuredClone(a));
  }

  async getAvailability(tenantId: string, userId: string): Promise<ReviewerAvailabilityRecord | null> {
    const a = this.state.availability.get(`${tenantId}:${userId}`);
    return a ? structuredClone(a) : null;
  }

  async upsertAvailability(values: AvailabilityUpsert, now: Date): Promise<ReviewerAvailabilityRecord> {
    const key = `${values.tenantId}:${values.userId}`;
    const existing = this.state.availability.get(key);
    const record: ReviewerAvailabilityRecord = {
      id: existing?.id ?? randomUUID(),
      createdAt: existing?.createdAt ?? now,
      ...values,
      updatedAt: now,
    };
    this.state.availability.set(key, record);
    return structuredClone(record);
  }

  async createNotificationTask(values: CaseNotificationInput): Promise<boolean> {
    if (this.state.notifications.some((n) => n.dedupeKey === values.dedupeKey)) return false;
    this.state.notifications.push({ ...values, id: randomUUID(), createdAt: new Date() });
    return true;
  }

  async loadPolicyOverrides(tenantId: string): Promise<unknown> {
    return this.state.policyOverrides.get(tenantId) ?? null;
  }
}

