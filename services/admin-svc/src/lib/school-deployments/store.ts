/**
 * F7 — school deployment store (product-success/f7@1).
 *
 * Row access + the server-owned state machine for `school_deployments`,
 * `_milestones`, `_tasks` and `_reviews`. Every write runs inside the
 * caller's `runAdminOperation` transaction (the route passes `tx`); this
 * module never opens its own.
 *
 * Truth rules enforced here:
 *   * one ACTIVE deployment per (tenant, school) — a second create replays
 *     the existing row;
 *   * milestone rows exist for every SCHOOL_DEPLOYMENT_MILESTONE_KEYS from
 *     the moment of creation, so observation / attestation / blocking all
 *     address a known row;
 *   * status transitions are server-owned (`ILLEGAL_TRANSITION`), reviews
 *     are the only way into an outcome status, `expectedVersion` guards
 *     every mutation (`STALE_VERSION`);
 *   * `renewal_pending` is derived: the next review falls within 30 days
 *     of the entitlement period end.
 *
 * Nothing in this module reads or returns a learner id.
 */
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { projectLaunchScope } from "./launch-scope.js";
import {
  SCHOOL_DEPLOYMENT_MILESTONE_KEYS,
  SCHOOL_DEPLOYMENT_REVIEW_OUTCOMES,
  SCHOOL_DEPLOYMENT_STATUSES,
  schoolDeploymentMilestones,
  schoolDeploymentReviews,
  schoolDeploymentTasks,
  schoolDeployments,
  type SchoolDeploymentMilestoneKey,
  type SchoolDeploymentStatus,
} from "@aivo/db";

export const F7_CONTRACT = "product-success/f7@1";
export const F7_SOURCE = { service: "admin-svc", contract: F7_CONTRACT } as const;

export type DeploymentRow = typeof schoolDeployments.$inferSelect;
export type MilestoneRow = typeof schoolDeploymentMilestones.$inferSelect;
export type TaskRow = typeof schoolDeploymentTasks.$inferSelect;
export type ReviewRow = typeof schoolDeploymentReviews.$inferSelect;
export type ReviewOutcome = (typeof SCHOOL_DEPLOYMENT_REVIEW_OUTCOMES)[number];

export const MILESTONE_STATUSES = ["not_started", "observed", "attested", "blocked"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];
export const TASK_STATUSES = ["open", "in_progress", "done", "dismissed"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const REVIEW_KINDS = ["midpoint", "final", "renewal"] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];

/** Days before the period end at which an upcoming review marks the deployment `renewal_pending`. */
export const RENEWAL_WINDOW_DAYS = 30;
/** A stored entitlement preview is usable by a review for this long. */
export const PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

/* ───────────────────────────── state machine ───────────────────────────── */

/** Operator-driven transitions (PATCH { status }). Review outcomes are applied by `outcomeStatus`. */
const OPERATOR_TRANSITIONS: Record<string, readonly SchoolDeploymentStatus[]> = {
  planning: ["launching"],
  launching: ["active"],
  active: ["in_review"],
  renewal_pending: ["in_review"],
  in_review: ["active"],
  expanded: ["active"],
  revised: ["active"],
  extended: ["active"],
  paused: ["active"],
  ended: [],
};

/** Statuses from which a review may be recorded (an implicit pass through `in_review`). */
export const REVIEWABLE_STATUSES: readonly SchoolDeploymentStatus[] = [
  "active",
  "in_review",
  "renewal_pending",
  "expanded",
  "revised",
  "extended",
  "paused",
];

const OUTCOME_STATUS: Record<ReviewOutcome, SchoolDeploymentStatus> = {
  expand: "expanded",
  revise: "revised",
  extend: "extended",
  pause: "paused",
  end: "ended",
};

export function outcomeStatus(outcome: ReviewOutcome): SchoolDeploymentStatus {
  return OUTCOME_STATUS[outcome];
}

export function canTransition(from: string, to: SchoolDeploymentStatus): boolean {
  return (OPERATOR_TRANSITIONS[from] ?? []).includes(to);
}

export function isDeploymentStatus(v: unknown): v is SchoolDeploymentStatus {
  return typeof v === "string" && (SCHOOL_DEPLOYMENT_STATUSES as readonly string[]).includes(v);
}

export function isMilestoneKey(v: unknown): v is SchoolDeploymentMilestoneKey {
  return typeof v === "string" && (SCHOOL_DEPLOYMENT_MILESTONE_KEYS as readonly string[]).includes(v);
}

export function isReviewOutcome(v: unknown): v is ReviewOutcome {
  return typeof v === "string" && (SCHOOL_DEPLOYMENT_REVIEW_OUTCOMES as readonly string[]).includes(v);
}

export class DeploymentConflict extends Error {
  constructor(
    public readonly code: "STALE_VERSION" | "ILLEGAL_TRANSITION" | "PREVIEW_REQUIRED" | "MILESTONE_STATE",
    message: string,
  ) {
    super(message);
    this.name = "DeploymentConflict";
  }
}

/* ───────────────────────────── review schedule ─────────────────────────── */

export interface ReviewScheduleEntry {
  at: string;
  kind: ReviewKind;
}

/** The next scheduled review at or after `now` (or the latest past one when every entry is past). */
export function nextReviewAt(schedule: ReviewScheduleEntry[], now: Date): Date | null {
  const times = schedule.map((e) => new Date(e.at).getTime()).filter((t) => Number.isFinite(t)).sort((a, b) => a - b);
  if (times.length === 0) return null;
  const upcoming = times.find((t) => t >= now.getTime());
  return new Date(upcoming ?? times[times.length - 1]);
}

/** `renewal_pending` when the next review falls within RENEWAL_WINDOW_DAYS of the period end. */
export function isRenewalPending(next: Date | null, periodEnd: Date | null): boolean {
  if (!next || !periodEnd) return false;
  const delta = periodEnd.getTime() - next.getTime();
  return delta >= -DAY_MS && delta <= RENEWAL_WINDOW_DAYS * DAY_MS;
}

/* ───────────────────────────── stored previews ─────────────────────────── */

export interface StoredPreview {
  digest: string;
  outcome: ReviewOutcome;
  proposed: Record<string, unknown>;
  destructive: boolean;
  learnersAffected: number;
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  asOf: string;
  storedAt: string;
}

const PREVIEWS_KEY = "entitlementPreviews";
const MAX_STORED_PREVIEWS = 10;

export function storedPreviews(row: DeploymentRow): StoredPreview[] {
  const s = (row.signals ?? {}) as Record<string, unknown>;
  const list = s[PREVIEWS_KEY];
  return Array.isArray(list) ? (list as StoredPreview[]) : [];
}

/** Aggregated signals without the preview cache (what the surface shows as `signals`). */
export function publicSignals(row: DeploymentRow): Record<string, unknown> {
  const s = { ...((row.signals ?? {}) as Record<string, unknown>) };
  delete s[PREVIEWS_KEY];
  return s;
}

export function withStoredPreview(signals: Record<string, unknown>, preview: StoredPreview): Record<string, unknown> {
  const existing = Array.isArray(signals[PREVIEWS_KEY]) ? (signals[PREVIEWS_KEY] as StoredPreview[]) : [];
  const next = [preview, ...existing.filter((p) => p.digest !== preview.digest)].slice(0, MAX_STORED_PREVIEWS);
  return { ...signals, [PREVIEWS_KEY]: next };
}

export function findUsablePreview(row: DeploymentRow, digest: string, now: Date): StoredPreview | null {
  const p = storedPreviews(row).find((x) => x.digest === digest);
  if (!p) return null;
  const stored = new Date(p.storedAt).getTime();
  if (!Number.isFinite(stored) || now.getTime() - stored > PREVIEW_TTL_MS) return null;
  return p;
}

/* ───────────────────────────── reads ───────────────────────────────────── */

export async function loadDeployment(db: any, id: string): Promise<DeploymentRow | null> {
  const [row] = await db.select().from(schoolDeployments).where(eq(schoolDeployments.id, id)).limit(1);
  return row ?? null;
}

export async function findActiveDeployment(db: any, tenantId: string, schoolId: string | null): Promise<DeploymentRow | null> {
  const [row] = await db
    .select()
    .from(schoolDeployments)
    .where(
      and(
        eq(schoolDeployments.tenantId, tenantId),
        schoolId ? eq(schoolDeployments.schoolId, schoolId) : isNull(schoolDeployments.schoolId),
        sql`${schoolDeployments.status} <> 'ended'`,
      ),
    )
    .limit(1);
  return row ?? null;
}

export async function listDeployments(db: any, filter: { tenantId?: string; status?: string }): Promise<DeploymentRow[]> {
  const conds = [];
  if (filter.tenantId) conds.push(eq(schoolDeployments.tenantId, filter.tenantId));
  if (filter.status) conds.push(eq(schoolDeployments.status, filter.status));
  return db
    .select()
    .from(schoolDeployments)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(schoolDeployments.createdAt))
    .limit(200);
}

/**
 * Addendum C6 — searchable keyset page of deployments, newest first.
 * `q` matches the school contact's name/email, the tenant name or the
 * school name; the keyset is (created_at at ms precision, id).
 */
export async function listDeploymentsPage(
  db: any,
  filter: { tenantId?: string; status?: string; q?: string | null; after?: { t: string; id: string } | null; limit: number },
): Promise<{ rows: DeploymentRow[]; hasMore: boolean }> {
  const createdMs = sql`date_trunc('milliseconds', ${schoolDeployments.createdAt})`;
  const conds: any[] = [];
  if (filter.tenantId) conds.push(eq(schoolDeployments.tenantId, filter.tenantId));
  if (filter.status) conds.push(eq(schoolDeployments.status, filter.status));
  if (filter.q) {
    const pat = `%${filter.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    conds.push(sql`(
      ${schoolDeployments.schoolContact}->>'name' ILIKE ${pat}
      OR ${schoolDeployments.schoolContact}->>'email' ILIKE ${pat}
      OR EXISTS (SELECT 1 FROM tenants t WHERE t.id = ${schoolDeployments.tenantId} AND t.name ILIKE ${pat})
      OR EXISTS (SELECT 1 FROM schools sc WHERE sc.id = ${schoolDeployments.schoolId} AND sc.name ILIKE ${pat})
    )`);
  }
  if (filter.after) {
    conds.push(sql`(${createdMs}, ${schoolDeployments.id}) < (${filter.after.t}::timestamp, ${filter.after.id}::uuid)`);
  }
  const rows: DeploymentRow[] = await db
    .select()
    .from(schoolDeployments)
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(sql`${createdMs} DESC`, sql`${schoolDeployments.id} DESC`)
    .limit(filter.limit + 1);
  return { rows: rows.slice(0, filter.limit), hasMore: rows.length > filter.limit };
}

export async function loadMilestones(db: any, deploymentId: string): Promise<MilestoneRow[]> {
  const rows: MilestoneRow[] = await db.select().from(schoolDeploymentMilestones).where(eq(schoolDeploymentMilestones.deploymentId, deploymentId));
  const order = new Map(SCHOOL_DEPLOYMENT_MILESTONE_KEYS.map((k, i) => [k, i]));
  return rows.sort((a, b) => (order.get(a.milestoneKey as SchoolDeploymentMilestoneKey) ?? 99) - (order.get(b.milestoneKey as SchoolDeploymentMilestoneKey) ?? 99));
}

export async function loadMilestone(db: any, deploymentId: string, key: string): Promise<MilestoneRow | null> {
  const [row] = await db
    .select()
    .from(schoolDeploymentMilestones)
    .where(and(eq(schoolDeploymentMilestones.deploymentId, deploymentId), eq(schoolDeploymentMilestones.milestoneKey, key)))
    .limit(1);
  return row ?? null;
}

export async function loadTasks(db: any, deploymentId: string): Promise<TaskRow[]> {
  return db.select().from(schoolDeploymentTasks).where(eq(schoolDeploymentTasks.deploymentId, deploymentId)).orderBy(asc(schoolDeploymentTasks.createdAt));
}

export async function loadOpenTasks(db: any, deploymentId: string): Promise<TaskRow[]> {
  return db
    .select()
    .from(schoolDeploymentTasks)
    .where(and(eq(schoolDeploymentTasks.deploymentId, deploymentId), inArray(schoolDeploymentTasks.status, ["open", "in_progress"])));
}

export async function loadTask(db: any, deploymentId: string, taskId: string): Promise<TaskRow | null> {
  const [row] = await db
    .select()
    .from(schoolDeploymentTasks)
    .where(and(eq(schoolDeploymentTasks.deploymentId, deploymentId), eq(schoolDeploymentTasks.id, taskId)))
    .limit(1);
  return row ?? null;
}

export async function loadReviews(db: any, deploymentId: string): Promise<ReviewRow[]> {
  return db.select().from(schoolDeploymentReviews).where(eq(schoolDeploymentReviews.deploymentId, deploymentId)).orderBy(desc(schoolDeploymentReviews.decidedAt));
}

export async function loadReview(db: any, deploymentId: string, reviewId: string): Promise<ReviewRow | null> {
  const [row] = await db
    .select()
    .from(schoolDeploymentReviews)
    .where(and(eq(schoolDeploymentReviews.deploymentId, deploymentId), eq(schoolDeploymentReviews.id, reviewId)))
    .limit(1);
  return row ?? null;
}

/* ───────────────────────────── writes (inside the caller's tx) ─────────── */

export interface CreateDeploymentInput {
  tenantId: string;
  schoolId: string | null;
  enterpriseContractId: string | null;
  subscriptionId: string | null;
  schoolContact: { name: string; email: string; role: string };
  aivoOwnerUserId: string;
  aivoOwnerRole: string;
  launchScope: Record<string, unknown>;
  objectives: unknown[];
  milestonePlan: Record<string, string>;
  reviewSchedule: ReviewScheduleEntry[];
  createdBy: string;
  now: Date;
}

export async function createDeployment(tx: any, input: CreateDeploymentInput): Promise<{ deployment: DeploymentRow; milestones: MilestoneRow[] }> {
  const next = nextReviewAt(input.reviewSchedule, input.now);
  const [deployment]: DeploymentRow[] = await tx
    .insert(schoolDeployments)
    .values({
      tenantId: input.tenantId,
      schoolId: input.schoolId,
      enterpriseContractId: input.enterpriseContractId,
      subscriptionId: input.subscriptionId,
      status: "planning",
      schoolContact: input.schoolContact,
      aivoOwnerUserId: input.aivoOwnerUserId,
      aivoOwnerRole: input.aivoOwnerRole,
      launchScope: input.launchScope,
      objectives: input.objectives,
      milestonePlan: input.milestonePlan,
      reviewSchedule: input.reviewSchedule,
      nextReviewAt: next,
      signals: {},
      signalsAsOf: null,
      version: 1,
      createdBy: input.createdBy,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .returning();
  const milestones: MilestoneRow[] = await tx
    .insert(schoolDeploymentMilestones)
    .values(
      SCHOOL_DEPLOYMENT_MILESTONE_KEYS.map((key) => ({
        deploymentId: deployment.id,
        milestoneKey: key,
        status: "not_started",
        createdAt: input.now,
        updatedAt: input.now,
      })),
    )
    .returning();
  return { deployment, milestones };
}

/**
 * Version-guarded update: bumps `version`, throws `STALE_VERSION` when the
 * row moved. `patch` may carry a `status` already validated by the route.
 */
export async function updateDeployment(
  tx: any,
  id: string,
  expectedVersion: number,
  patch: Partial<typeof schoolDeployments.$inferInsert>,
  now: Date,
): Promise<DeploymentRow> {
  const [row]: DeploymentRow[] = await tx
    .update(schoolDeployments)
    .set({ ...patch, version: expectedVersion + 1, updatedAt: now })
    .where(and(eq(schoolDeployments.id, id), eq(schoolDeployments.version, expectedVersion)))
    .returning();
  if (!row) throw new DeploymentConflict("STALE_VERSION", "deployment changed concurrently");
  return row;
}

/** Non-versioned update for derived fields (signals cache, preview cache) — the row's version is untouched. */
export async function touchDeployment(tx: any, id: string, patch: Partial<typeof schoolDeployments.$inferInsert>, now: Date): Promise<DeploymentRow> {
  const [row]: DeploymentRow[] = await tx
    .update(schoolDeployments)
    .set({ ...patch, updatedAt: now })
    .where(eq(schoolDeployments.id, id))
    .returning();
  return row;
}

export interface Attestation {
  userId: string;
  role: string;
  at: string;
  evidenceRefs: string[];
  note: string;
}

export async function attestMilestone(tx: any, milestone: MilestoneRow, attestation: Attestation, now: Date): Promise<MilestoneRow> {
  if (milestone.status === "blocked") {
    throw new DeploymentConflict("MILESTONE_STATE", `milestone ${milestone.milestoneKey} is blocked; unblock it before attesting`);
  }
  const [row]: MilestoneRow[] = await tx
    .update(schoolDeploymentMilestones)
    .set({ status: "attested", attestedAt: now, attestedBy: attestation.userId, attestation, updatedAt: now })
    .where(eq(schoolDeploymentMilestones.id, milestone.id))
    .returning();
  return row;
}

export async function blockMilestone(tx: any, milestone: MilestoneRow, blocker: string, now: Date): Promise<MilestoneRow> {
  const [row]: MilestoneRow[] = await tx
    .update(schoolDeploymentMilestones)
    .set({ status: "blocked", blocker, blockerSince: milestone.status === "blocked" ? milestone.blockerSince : now, updatedAt: now })
    .where(eq(schoolDeploymentMilestones.id, milestone.id))
    .returning();
  return row;
}

/** Unblock restores the status the evidence supports: attested > observed > not_started. */
export async function unblockMilestone(tx: any, milestone: MilestoneRow, now: Date): Promise<MilestoneRow> {
  if (milestone.status !== "blocked") {
    throw new DeploymentConflict("MILESTONE_STATE", `milestone ${milestone.milestoneKey} is not blocked`);
  }
  const restored: MilestoneStatus = milestone.attestedAt ? "attested" : milestone.observedAt ? "observed" : "not_started";
  const [row]: MilestoneRow[] = await tx
    .update(schoolDeploymentMilestones)
    .set({ status: restored, blocker: null, blockerSince: null, updatedAt: now })
    .where(eq(schoolDeploymentMilestones.id, milestone.id))
    .returning();
  return row;
}

export interface ManualTaskInput {
  deploymentId: string;
  kind: string;
  title: string;
  ownerUserId: string | null;
  ownerRole: string | null;
  dueAt: Date | null;
  evidence: Record<string, unknown>;
  actor: { id: string; role: string };
  now: Date;
}

/** Manual tasks dedupe on `<deploymentId>:<kind>:<ref>` (ref = title slug) while open; a replay returns the open row. */
export async function createManualTask(tx: any, input: ManualTaskInput): Promise<{ task: TaskRow; replayed: boolean }> {
  const ref = input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "task";
  const dedupKey = `${input.deploymentId}:${input.kind}:${ref}`;
  const [existing]: TaskRow[] = await tx
    .select()
    .from(schoolDeploymentTasks)
    .where(and(eq(schoolDeploymentTasks.dedupKey, dedupKey), inArray(schoolDeploymentTasks.status, ["open", "in_progress"])))
    .limit(1);
  if (existing) return { task: existing, replayed: true };
  const [task]: TaskRow[] = await tx
    .insert(schoolDeploymentTasks)
    .values({
      deploymentId: input.deploymentId,
      dedupKey,
      kind: input.kind,
      title: input.title,
      source: "manual",
      status: "open",
      ownerUserId: input.ownerUserId,
      ownerRole: input.ownerRole,
      dueAt: input.dueAt,
      evidence: {
        ...input.evidence,
        history: [{ at: input.now.toISOString(), actorId: input.actor.id, actorRole: input.actor.role, action: "created" }],
      },
      updatedBy: input.actor.id,
      createdAt: input.now,
      updatedAt: input.now,
    })
    .returning();
  return { task, replayed: false };
}

export interface TaskUpdateInput {
  status?: TaskStatus;
  evidence?: Record<string, unknown>;
  note?: string;
  ownerUserId?: string | null;
  dueAt?: Date | null;
  actor: { id: string; role: string };
  now: Date;
}

const TASK_TRANSITIONS: Record<TaskStatus, readonly TaskStatus[]> = {
  open: ["in_progress", "done", "dismissed"],
  in_progress: ["open", "done", "dismissed"],
  done: ["open"],
  dismissed: ["open"],
};

/** Every manual update carries actor + timestamp (+ evidence refs) in `evidence.history`. */
export async function updateTask(tx: any, task: TaskRow, input: TaskUpdateInput): Promise<TaskRow> {
  const patch: Partial<typeof schoolDeploymentTasks.$inferInsert> = {};
  if (input.status !== undefined && input.status !== task.status) {
    if (!TASK_TRANSITIONS[task.status as TaskStatus]?.includes(input.status)) {
      throw new DeploymentConflict("ILLEGAL_TRANSITION", `task cannot move from ${task.status} to ${input.status}`);
    }
    patch.status = input.status;
    patch.completedAt = input.status === "done" ? input.now : null;
  }
  if (input.ownerUserId !== undefined) patch.ownerUserId = input.ownerUserId;
  if (input.dueAt !== undefined) patch.dueAt = input.dueAt;
  const current = (task.evidence ?? {}) as Record<string, unknown>;
  const history = Array.isArray(current.history) ? (current.history as unknown[]) : [];
  const merged: Record<string, unknown> = { ...current, ...(input.evidence ?? {}) };
  if (Array.isArray(current.refs) || Array.isArray(input.evidence?.refs)) {
    merged.refs = [...new Set([...(Array.isArray(current.refs) ? (current.refs as string[]) : []), ...(Array.isArray(input.evidence?.refs) ? (input.evidence!.refs as string[]) : [])])];
  }
  merged.history = [
    ...history,
    {
      at: input.now.toISOString(),
      actorId: input.actor.id,
      actorRole: input.actor.role,
      action: input.status && input.status !== task.status ? input.status : "updated",
      ...(input.note ? { note: input.note } : {}),
    },
  ];
  if (input.note) merged.note = input.note;
  patch.evidence = merged;
  patch.updatedBy = input.actor.id;
  patch.updatedAt = input.now;
  const [row]: TaskRow[] = await tx.update(schoolDeploymentTasks).set(patch).where(eq(schoolDeploymentTasks.id, task.id)).returning();
  return row;
}

export interface CreateReviewInput {
  id?: string;
  deploymentId: string;
  kind: ReviewKind;
  outcome: ReviewOutcome;
  reasons: string[];
  evidence: Record<string, unknown>;
  entitlementPreview: StoredPreview | null;
  billingReceipt: Record<string, unknown> | null;
  decidedBy: string;
  decidedByRole: string;
  now: Date;
}

export async function insertReview(tx: any, input: CreateReviewInput): Promise<ReviewRow> {
  const [row]: ReviewRow[] = await tx
    .insert(schoolDeploymentReviews)
    .values({
      ...(input.id ? { id: input.id } : {}),
      deploymentId: input.deploymentId,
      kind: input.kind,
      outcome: input.outcome,
      reasons: input.reasons,
      evidence: input.evidence,
      entitlementPreview: input.entitlementPreview,
      billingReceipt: input.billingReceipt,
      decidedBy: input.decidedBy,
      decidedByRole: input.decidedByRole,
      decidedAt: input.now,
      createdAt: input.now,
    })
    .returning();
  return row;
}

export async function setReviewReceipt(tx: any, reviewId: string, receipt: Record<string, unknown>): Promise<ReviewRow> {
  const [row]: ReviewRow[] = await tx.update(schoolDeploymentReviews).set({ billingReceipt: receipt }).where(eq(schoolDeploymentReviews.id, reviewId)).returning();
  return row;
}

/* ───────────────────────────── views (counts and ids of OUR rows only) ─── */

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);

export function deploymentView(row: DeploymentRow) {
  return {
    id: row.id,
    tenantId: row.tenantId,
    schoolId: row.schoolId,
    enterpriseContractId: row.enterpriseContractId,
    subscriptionId: row.subscriptionId,
    status: row.status,
    schoolContact: row.schoolContact,
    aivoOwnerUserId: row.aivoOwnerUserId,
    aivoOwnerRole: row.aivoOwnerRole,
    launchScope: row.launchScope,
    /** Addendum C6: typed launch-scope.v1 projection (additive). */
    launchScopeConfig: projectLaunchScope(row.launchScope),
    objectives: row.objectives,
    milestonePlan: row.milestonePlan,
    reviewSchedule: row.reviewSchedule,
    nextReviewAt: iso(row.nextReviewAt),
    signals: publicSignals(row),
    signalsAsOf: iso(row.signalsAsOf),
    entitlementPreviews: storedPreviews(row).map((p) => ({ digest: p.digest, outcome: p.outcome, destructive: p.destructive, asOf: p.asOf, storedAt: p.storedAt })),
    version: row.version,
    createdBy: row.createdBy,
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export function milestoneView(row: MilestoneRow) {
  const source = (row.observedSource ?? null) as Record<string, unknown> | null;
  const observedStatus = source?.status === "unavailable" ? "unavailable" : row.observedAt ? "observed" : "not_observed";
  return {
    id: row.id,
    deploymentId: row.deploymentId,
    key: row.milestoneKey,
    status: row.status,
    observed: { status: observedStatus, at: iso(row.observedAt), source },
    attested: row.attestedAt ? { at: iso(row.attestedAt), by: row.attestedBy, ...(row.attestation as Record<string, unknown>) } : null,
    blocker: row.blocker,
    blockerSince: iso(row.blockerSince),
    updatedAt: iso(row.updatedAt),
  };
}

export function taskView(row: TaskRow) {
  return {
    id: row.id,
    deploymentId: row.deploymentId,
    dedupKey: row.dedupKey,
    kind: row.kind,
    title: row.title,
    source: row.source,
    status: row.status,
    ownerUserId: row.ownerUserId,
    ownerRole: row.ownerRole,
    dueAt: iso(row.dueAt),
    evidence: row.evidence,
    updatedBy: row.updatedBy,
    completedAt: iso(row.completedAt),
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}

export function reviewView(row: ReviewRow) {
  return {
    id: row.id,
    deploymentId: row.deploymentId,
    kind: row.kind,
    outcome: row.outcome,
    reasons: row.reasons,
    evidence: row.evidence,
    entitlementPreview: row.entitlementPreview,
    billingReceipt: row.billingReceipt,
    decidedBy: row.decidedBy,
    decidedByRole: row.decidedByRole,
    decidedAt: iso(row.decidedAt),
    createdAt: iso(row.createdAt),
  };
}
