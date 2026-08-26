/**
 * First-party product-analytics service: ingest (validated, deduplicated),
 * funnels, experiments, deletion propagation and retention.
 *
 * PRIVACY INVARIANTS this module owns (docs/privacy/product-analytics.md):
 *  - only batches that pass the SHARED closed-vocabulary validation land;
 *  - dedup is by client idempotency key (unique index — a retried batch is
 *    a no-op, never a double count);
 *  - adult linkage is attached HERE from the resolved session, never read
 *    from the payload, and `purgeUserLinkage` NULLs it irreversibly (the
 *    row survives as an anonymous aggregate — "removes or irreversibly
 *    aggregates" per the deletion policy);
 *  - retention is bounded: rows older than PRODUCT_ANALYTICS_RETENTION_DAYS
 *    are deleted by the retention sweep.
 */
import { and, eq, gte, inArray, isNotNull, lt, sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import {
  analyticsExperimentAssignments,
  analyticsExperiments,
  productAnalyticsEvents,
} from "../../db/schema";
import {
  validateBatch,
  type FunnelEventName,
  type ProductAnalyticsBatch,
} from "@/lib/product-analytics";

export const PRODUCT_ANALYTICS_RETENTION_DAYS = 400;

export interface IngestResult {
  accepted: number;
  deduplicated: number;
  rejected: string[] | null; // validation problems (whole batch refused)
}

/** Ingest one validated batch. `userId` comes from the RESOLVED session (or null). */
export async function ingestBatch(
  db: Db,
  input: unknown,
  userId: string | null,
): Promise<IngestResult> {
  const v = validateBatch(input);
  if (!v.ok) return { accepted: 0, deduplicated: 0, rejected: v.problems };
  const b = input as ProductAnalyticsBatch;

  let accepted = 0;
  let deduplicated = 0;
  for (const e of v.events) {
    // onConflictDoNothing on the unique idempotency index = exactly-once per
    // client key, however many times the client retries the batch.
    const inserted = await db
      .insert(productAnalyticsEvents)
      .values({
        sessionId: b.sessionId,
        userId,
        name: e.name,
        schemaVersion: String(b.schemaVersion),
        platform: b.platform,
        appVersion: b.appVersion,
        buildNumber: b.buildNumber,
        locale: b.locale,
        occurredAt: new Date(e.at),
        props: JSON.stringify(e.props ?? {}),
        idempotencyKey: e.idempotencyKey,
      })
      .onConflictDoNothing({ target: productAnalyticsEvents.idempotencyKey })
      .returning({ id: productAnalyticsEvents.id });
    if (inserted.length > 0) accepted += 1;
    else deduplicated += 1;
  }
  return { accepted, deduplicated, rejected: null };
}

/**
 * Account-deletion propagation: irreversibly DE-LINK every event tied to the
 * user. The rows survive as anonymous aggregates (funnels keep their shape);
 * the personal linkage does not, and nothing can restore it — the sessionId
 * was random to begin with.
 */
export async function purgeUserLinkage(db: Db, userId: string): Promise<{ deLinked: number }> {
  const rows = await db
    .update(productAnalyticsEvents)
    .set({ userId: null })
    .where(eq(productAnalyticsEvents.userId, userId))
    .returning({ id: productAnalyticsEvents.id });
  return { deLinked: rows.length };
}

/** Retention sweep: delete rows past the bounded window. */
export async function sweepExpired(db: Db, now = new Date()): Promise<{ deleted: number }> {
  const cutoff = new Date(now.getTime() - PRODUCT_ANALYTICS_RETENTION_DAYS * 86_400_000);
  const rows = await db
    .delete(productAnalyticsEvents)
    .where(lt(productAnalyticsEvents.occurredAt, cutoff))
    .returning({ id: productAnalyticsEvents.id });
  return { deleted: rows.length };
}

/* --------------------------------- funnels -------------------------------- */

/** Distinct sessions that emitted a given event (optionally sliced). */
async function sessionsWith(
  db: Db,
  name: FunnelEventName,
  slice?: { platform?: string; appVersion?: string },
): Promise<Set<string>> {
  const conds = [eq(productAnalyticsEvents.name, name)];
  if (slice?.platform) conds.push(eq(productAnalyticsEvents.platform, slice.platform));
  if (slice?.appVersion) conds.push(eq(productAnalyticsEvents.appVersion, slice.appVersion));
  const rows = await db
    .select({ sessionId: productAnalyticsEvents.sessionId })
    .from(productAnalyticsEvents)
    .where(and(...conds));
  return new Set(rows.map((r) => r.sessionId));
}

export interface FunnelStep {
  step: string;
  sessions: number;
  /** Conversion from the PREVIOUS step (1 for the first). */
  conversion: number;
}

/**
 * The activation funnel (reporting queries 1–6): each step counts DISTINCT
 * anonymous sessions, conversion is step-over-previous. Sliceable by platform
 * and app version (query 9's drop-off view is this funnel per slice).
 */
export async function activationFunnel(
  db: Db,
  slice?: { platform?: string; appVersion?: string },
): Promise<FunnelStep[]> {
  const stages: Array<[string, FunnelEventName]> = [
    ["opened", "app_opened"],
    ["auth_completed", "adult_auth_completed"],
    ["learner_created", "learner_created"],
    ["starter_profile_viewed", "starter_profile_viewed"],
    ["first_activity_started", "first_activity_started"],
    ["plan_viewed", "plan_viewed"],
    ["plan_selected", "plan_selected"],
  ];
  const out: FunnelStep[] = [];
  let prev: number | null = null;
  for (const [step, name] of stages) {
    const n = (await sessionsWith(db, name, slice)).size;
    out.push({ step, sessions: n, conversion: prev == null || prev === 0 ? 1 : n / prev });
    prev = n;
  }
  return out;
}

/** Query 6: plan mix among sessions that selected a plan. */
export async function planMix(db: Db): Promise<Record<string, number>> {
  const rows = await db
    .select({ props: productAnalyticsEvents.props })
    .from(productAnalyticsEvents)
    .where(eq(productAnalyticsEvents.name, "plan_selected"));
  const mix: Record<string, number> = {};
  for (const r of rows) {
    try {
      const plan = (JSON.parse(r.props) as { plan?: string }).plan ?? "unknown";
      mix[plan] = (mix[plan] ?? 0) + 1;
    } catch {
      mix.unknown = (mix.unknown ?? 0) + 1;
    }
  }
  return mix;
}

/** Query 7: trial → paid conversion. */
export async function trialToPaid(db: Db): Promise<{ trials: number; paid: number; conversion: number }> {
  const trials = await sessionsWith(db, "trial_started");
  const purchases = await sessionsWith(db, "purchase_completed");
  const paid = [...purchases].filter((s) => trials.has(s)).length;
  return { trials: trials.size, paid, conversion: trials.size === 0 ? 0 : paid / trials.size };
}

/** Query 8: activation → dayN return rates. */
export async function returnRates(db: Db): Promise<{ activated: number; d1: number; d7: number; d30: number }> {
  const activated = await sessionsWith(db, "activation_completed");
  const rate = async (name: FunnelEventName) => {
    const s = await sessionsWith(db, name);
    return activated.size === 0 ? 0 : [...s].filter((x) => activated.has(x)).length / activated.size;
  };
  return {
    activated: activated.size,
    d1: await rate("day_1_return"),
    d7: await rate("day_7_return"),
    d30: await rate("day_30_return"),
  };
}

/** Query 10: browser-auth handoff success rate. */
export async function browserHandoffRate(db: Db): Promise<{ started: number; returned: number; rate: number }> {
  const started = await sessionsWith(db, "browser_auth_handoff_started");
  const returned = await sessionsWith(db, "browser_auth_returned");
  const ok = [...returned].filter((s) => started.has(s)).length;
  return { started: started.size, returned: ok, rate: started.size === 0 ? 0 : ok / started.size };
}

/* ------------------------------- experiments ------------------------------ */

/**
 * Server-assigned, session-stable experiment assignment (adults only — the
 * subject is the anonymous activation session; no learner id ever reaches
 * this table). Kill switch: an inactive/unknown experiment answers the
 * "control" variant WITHOUT persisting an assignment — so flipping the kill
 * switch never strands sessions in a dead variant, and no exposure should be
 * emitted for it (the client emits exposure only after actually rendering an
 * assigned variant).
 */
export async function assignExperiment(
  db: Db,
  sessionId: string,
  experimentName: string,
): Promise<{ variant: string; active: boolean }> {
  const [exp] = await db
    .select()
    .from(analyticsExperiments)
    .where(eq(analyticsExperiments.name, experimentName))
    .limit(1);
  if (!exp || !exp.active) return { variant: "control", active: false };

  const [existing] = await db
    .select()
    .from(analyticsExperimentAssignments)
    .where(
      and(
        eq(analyticsExperimentAssignments.sessionId, sessionId),
        eq(analyticsExperimentAssignments.experimentId, exp.id),
      ),
    )
    .limit(1);
  if (existing) return { variant: existing.variant, active: true };

  const variants = exp.variants.split(",").map((v) => v.trim()).filter(Boolean);
  if (variants.length === 0) return { variant: "control", active: false };
  // Deterministic hash of (session, experiment): stable across retries even
  // before the row lands, and uniform enough for assignment.
  let h = 0;
  const key = `${sessionId}:${exp.name}`;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  const variant = variants[h % variants.length];
  await db
    .insert(analyticsExperimentAssignments)
    .values({ sessionId, experimentId: exp.id, variant })
    .onConflictDoNothing();
  // Re-read: a concurrent assignment wins consistently.
  const [row] = await db
    .select()
    .from(analyticsExperimentAssignments)
    .where(
      and(
        eq(analyticsExperimentAssignments.sessionId, sessionId),
        eq(analyticsExperimentAssignments.experimentId, exp.id),
      ),
    )
    .limit(1);
  return { variant: row?.variant ?? variant, active: true };
}
