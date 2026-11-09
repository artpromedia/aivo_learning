/**
 * F-14 — District IEP compliance aggregation from the LOCAL iep_* Drizzle tables.
 *
 * The district compliance dashboard previously read from the external identity-svc, a DIFFERENT
 * store than the local iep_profiles/iep_* tables that the IEP authoring wizard and the ingestion
 * pipeline actually write to — so authored / ingested IEPs never showed up in compliance counts.
 *
 * This module aggregates the same numbers directly from the local tables, tenant-scoped to the
 * caller's actor, so counts reflect real authored + ingested IEPs. Everything is joined against
 * the local `learners` table for name/grade/functioning-level so a row can never leak across a
 * tenant boundary.
 */
import { and, asc, desc, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";

const MS_DAY = 86_400_000;
const fullName = (l: { firstName: string; lastName: string }) => `${l.firstName} ${l.lastName}`.trim();
const iso = (d: Date | null) => (d ? d.toISOString() : null);

export interface DistrictIepSummary {
  active: number;
  /** Active IEPs whose annual review falls within the next 30 days. */
  reviewsDueIn30Days: number;
  /** Back-compat alias for reviewsDueIn30Days (the page reads both). */
  dueForReview: number;
  /** Active IEPs whose review date is already in the past. */
  overdue: number;
  /** Imported IEPs still in human review (the pipeline that precedes a finalized IEP). */
  evaluationsInProgress: number;
  /** Draft IEP profiles (authored or ingested) not yet promoted to active. */
  drafts: number;
  /** Draft IEPs that have at least one required signer who has not yet signed. */
  awaitingSignatures: number;
  /** IEPs made active this calendar month (promoted / finalized). */
  finalisedThisMonth: number;
  /** No local source of unread parent updates yet — reported as 0 rather than faked. */
  unreadParentUpdates: number;
}

export interface DistrictIepLearner {
  iepId: string;
  status: string;
  startDate: string | null;
  reviewDate: string | null;
  disabilityCategory: string | null;
  placement: string | null;
  learnerId: string;
  learnerName: string;
  gradeLevel: string | null;
  functioningLevel: string | null;
}

export interface DistrictIepEvaluation {
  id: string;
  status: string;
  createdAt: string | null;
  submittedAt: string | null;
  learnerId: string;
  learnerName: string;
  gradeLevel: string | null;
}

/** Tenant learner directory keyed by id (single query; reused by every aggregation below). */
async function learnerIndex(db: Db, tenantId: string) {
  const rows = await db
    .select({
      id: s.learners.id,
      firstName: s.learners.firstName,
      lastName: s.learners.lastName,
      grade: s.learners.grade,
      functioningLevel: s.learners.functioningLevel,
    })
    .from(s.learners)
    .where(eq(s.learners.tenantId, tenantId));
  return new Map(rows.map((r) => [r.id, r]));
}

/**
 * Compliance KPIs over the tenant's local iep_profiles / iep_signers / iep_ingestions.
 * Every profile is joined against a tenant learner; orphan profiles (learner deleted /
 * cross-tenant) are ignored so counts never exceed real, addressable IEPs.
 */
export async function getDistrictIepSummary(db: Db, actor: Actor): Promise<DistrictIepSummary> {
  // ONE bounded aggregate statement (district-overview scale rebuild,
  // WS-E): the previous implementation SELECTed every tenant learner,
  // every iep_profile, and every signer row into Node and counted in JS —
  // an unbounded row load a ministry-scale tenant turns into tens of MB
  // per dashboard render. Counting now happens in the database, joined
  // against the tenant's learners so orphan / cross-tenant profiles are
  // excluded exactly as before, with identical day boundaries.
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const in30 = new Date(today.getTime() + 30 * MS_DAY);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const { sql } = await import("drizzle-orm");
  const res: any = await db.execute(sql`
    WITH tl AS (
      SELECT id FROM learners WHERE tenant_id = ${actor.tenantId}
    ),
    p AS (
      SELECT pr.id, pr.status, pr.review_date, pr.updated_at
      FROM iep_profiles pr
      JOIN tl ON tl.id = pr.learner_id
      WHERE pr.tenant_id = ${actor.tenantId}
    ),
    unsigned_required AS (
      SELECT DISTINCT profile_id
      FROM iep_signers
      WHERE tenant_id = ${actor.tenantId} AND required = true AND signed = false
    )
    SELECT
      count(*) FILTER (WHERE status = 'active')::int AS active,
      count(*) FILTER (
        WHERE status = 'active' AND review_date < ${today.toISOString()}::timestamptz
      )::int AS overdue,
      count(*) FILTER (
        WHERE status = 'active'
          AND review_date >= ${today.toISOString()}::timestamptz
          AND review_date <= ${in30.toISOString()}::timestamptz
      )::int AS due_in_30,
      count(*) FILTER (
        WHERE status = 'active' AND updated_at >= ${monthStart.toISOString()}::timestamptz
      )::int AS finalised_this_month,
      count(*) FILTER (WHERE status = 'draft')::int AS drafts,
      count(*) FILTER (
        WHERE status = 'draft' AND id IN (SELECT profile_id FROM unsigned_required)
      )::int AS awaiting_signatures,
      (SELECT count(*)::int
         FROM iep_ingestions ing
         JOIN tl ON tl.id = ing.learner_id
        WHERE ing.tenant_id = ${actor.tenantId} AND ing.status = 'review') AS evaluations_in_progress
    FROM p
  `);
  const row = ((res.rows ?? res) as any[])[0] ?? {};
  return {
    active: Number(row.active ?? 0),
    reviewsDueIn30Days: Number(row.due_in_30 ?? 0),
    dueForReview: Number(row.due_in_30 ?? 0),
    overdue: Number(row.overdue ?? 0),
    evaluationsInProgress: Number(row.evaluations_in_progress ?? 0),
    drafts: Number(row.drafts ?? 0),
    awaitingSignatures: Number(row.awaiting_signatures ?? 0),
    finalisedThisMonth: Number(row.finalised_this_month ?? 0),
    // No local source of unread parent updates yet — reported as 0 rather
    // than faked (pre-existing documented convention for an absent domain).
    unreadParentUpdates: 0,
  };
}

/**
 * Legacy body of getDistrictIepSummary, retained ONLY for the
 * reconciliation test (tests prove the SQL aggregate counts exactly what
 * the row-loading implementation counted). Never called in production.
 */
export async function getDistrictIepSummaryLegacyRowScan(
  db: Db,
  actor: Actor,
): Promise<DistrictIepSummary> {
  const learners = await learnerIndex(db, actor.tenantId);
  const profiles = await db
    .select()
    .from(s.iepProfiles)
    .where(eq(s.iepProfiles.tenantId, actor.tenantId));

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const in30 = today + 30 * MS_DAY;
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  // Required-signer completeness per profile (for awaitingSignatures on drafts).
  const signers = await db
    .select()
    .from(s.iepSigners)
    .where(eq(s.iepSigners.tenantId, actor.tenantId));
  const unsignedRequiredByProfile = new Set<string>();
  for (const sg of signers) {
    if (sg.required && !sg.signed) unsignedRequiredByProfile.add(sg.profileId);
  }

  let active = 0;
  let reviewsDueIn30Days = 0;
  let overdue = 0;
  let drafts = 0;
  let awaitingSignatures = 0;
  let finalisedThisMonth = 0;

  for (const p of profiles) {
    if (!learners.has(p.learnerId)) continue; // orphan / cross-tenant guard
    if (p.status === "active") {
      active += 1;
      const review = p.reviewDate.getTime();
      if (review < today) overdue += 1;
      else if (review <= in30) reviewsDueIn30Days += 1;
      // Promoted to active this month (promoteToActive bumps updatedAt on activation).
      if (p.updatedAt.getTime() >= monthStart) finalisedThisMonth += 1;
    } else if (p.status === "draft") {
      drafts += 1;
      if (unsignedRequiredByProfile.has(p.id)) awaitingSignatures += 1;
    }
  }

  // Imported IEPs still under human review = "evaluations in progress" pipeline.
  const ingestions = await db
    .select({ id: s.iepIngestions.id, learnerId: s.iepIngestions.learnerId, status: s.iepIngestions.status })
    .from(s.iepIngestions)
    .where(and(eq(s.iepIngestions.tenantId, actor.tenantId), eq(s.iepIngestions.status, "review")));
  let evaluationsInProgress = 0;
  for (const ing of ingestions) if (learners.has(ing.learnerId)) evaluationsInProgress += 1;

  return {
    active,
    reviewsDueIn30Days,
    dueForReview: reviewsDueIn30Days,
    overdue,
    evaluationsInProgress,
    drafts,
    awaitingSignatures,
    finalisedThisMonth,
    unreadParentUpdates: 0,
  };
}

/**
 * Every learner with at least one IEP profile in the tenant, soonest review first.
 * When a learner has multiple profiles the active one (else the most recently updated)
 * is surfaced, mirroring the Living-IEP read precedence.
 */
export async function getDistrictIepLearners(
  db: Db,
  actor: Actor,
): Promise<{ iepLearners: DistrictIepLearner[] }> {
  const learners = await learnerIndex(db, actor.tenantId);
  const profiles = await db
    .select()
    .from(s.iepProfiles)
    .where(eq(s.iepProfiles.tenantId, actor.tenantId))
    .orderBy(desc(s.iepProfiles.updatedAt));

  // Pick one profile per learner: prefer active, else most-recently-updated (rows already desc).
  const chosen = new Map<string, s.IepProfile>();
  for (const p of profiles) {
    if (!learners.has(p.learnerId)) continue;
    const prev = chosen.get(p.learnerId);
    if (!prev) chosen.set(p.learnerId, p);
    else if (prev.status !== "active" && p.status === "active") chosen.set(p.learnerId, p);
  }

  const iepLearners: DistrictIepLearner[] = [...chosen.values()].map((p) => {
    const l = learners.get(p.learnerId)!;
    return {
      iepId: p.id,
      status: p.status,
      startDate: iso(p.createdAt),
      reviewDate: iso(p.reviewDate),
      disabilityCategory: p.eligibilityPrimary || null,
      placement: p.eligibilitySecondary || null,
      learnerId: p.learnerId,
      learnerName: fullName(l),
      gradeLevel: l.grade,
      functioningLevel: l.functioningLevel,
    };
  });

  // Soonest review first; null review dates sink to the bottom.
  iepLearners.sort((a, b) => {
    const av = a.reviewDate ? new Date(a.reviewDate).getTime() : Number.POSITIVE_INFINITY;
    const bv = b.reviewDate ? new Date(b.reviewDate).getTime() : Number.POSITIVE_INFINITY;
    return av - bv;
  });

  return { iepLearners };
}

/**
 * Imported-IEP pipeline still in human review — the local analogue of "evaluations in progress".
 * These are `iep_ingestions` rows whose items are being accepted/edited/rejected before promotion
 * into a draft profile. Most recently touched first, capped like the district page expects.
 */
export async function getDistrictIepEvaluations(
  db: Db,
  actor: Actor,
): Promise<{ evaluations: DistrictIepEvaluation[] }> {
  const learners = await learnerIndex(db, actor.tenantId);
  const rows = await db
    .select()
    .from(s.iepIngestions)
    .where(and(eq(s.iepIngestions.tenantId, actor.tenantId), eq(s.iepIngestions.status, "review")))
    .orderBy(desc(s.iepIngestions.updatedAt))
    .limit(25);

  const evaluations: DistrictIepEvaluation[] = [];
  for (const ing of rows) {
    const l = learners.get(ing.learnerId);
    if (!l) continue;
    evaluations.push({
      id: ing.id,
      status: ing.status,
      createdAt: iso(ing.createdAt),
      submittedAt: iso(ing.completedAt),
      learnerId: ing.learnerId,
      learnerName: fullName(l),
      gradeLevel: l.grade,
    });
  }
  return { evaluations };
}
