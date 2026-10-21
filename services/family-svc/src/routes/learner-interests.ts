import { readSpeechCapturePolicy } from "../services/speech-capture-policy.js";
import { learnerCapturePolicySchema, learnerDayContextSchema } from "./next-stage-schemas.js";
import { readLearnerDayContext } from "../services/learner-day-context.js";
import { resolveLearnerCalendar } from "@aivo/db";
import { civilDayWindow } from "@aivo/aivo-intelligence-contracts";
/**
 * Learner-facing interest controls (design handoff D3).
 *
 * The parent-only CRUD in `interests.ts` stays exactly as it is: it is the
 * adult intake surface. This file is its learner-authorized sibling, and it is
 * the only place a learner can act on their own interest list:
 *
 *   GET  /api/family/learner/interests
 *        -> { interests, scored, topTheme }
 *   POST /api/family/learner/interests/:slug/action
 *        { action: "use" | "not_today" | "swap" | "stop" }
 *        -> the SAME payload, re-ranked after the action
 *
 * Semantics (agreed with the engine author, see the wave-1 notes):
 *   use       - clear any pause or stop. If the learner had stopped this
 *               interest themself, the self-reported avoid signals are
 *               removed so their own tap is undoable. Avoid signals recorded
 *               by an adult or by the IEP intake are NEVER removed here.
 *   not_today - pause until the next midnight in the saved family time zone. A pause is not a negative signal: nothing
 *               is written to learner_interest_signals, so the interest comes
 *               back at full strength tomorrow.
 *   swap      - pause the current one the same way, so the next candidate
 *               surfaces in the re-ranked list the caller gets back.
 *   stop      - state stopped AND a polarity -1 self_report signal. The signal
 *               is what makes a stop silent-relist-proof: an avoid signal
 *               short-circuits both scoreInterests and pickTheme, so no later
 *               engagement signal can quietly bring the interest back.
 *
 * Authorization: a LEARNER token only, resolved through resolveLearnerRowId
 * (the token's `sub` is the learner's users.id, not learners.id). There is no
 * learnerId in the path or body, so a learner can only ever act on themself.
 * verifyLearnerAccess is deliberately NOT used: it is a read union and would
 * let a teacher or caregiver mutate a learner's interest list.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, inArray } from "drizzle-orm";
import { learnerInterestControls, learnerInterestSignals, learners } from "@aivo/db";
import {
  explainThemeChoice,
  scoreInterests,
  type InterestReasonCode,
  type LearnerInterestProfile,
  type LearnerInterestSignal,
  type ScoredInterest,
} from "@aivo/special-interest-engine";
import { authenticateRequest, isUuid, resolveLearnerRowId, type AuthUser } from "../auth.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { getLearnerInterestsSchema, learnerInterestActionBySlugSchema } from "./schemas.js";

/** The four controls the learner surface offers. Closed set, no free text. */
export const LEARNER_INTEREST_ACTIONS = ["use", "not_today", "swap", "stop"] as const;
export type LearnerInterestAction = (typeof LEARNER_INTEREST_ACTIONS)[number];

/** Control states persisted in learner_interest_controls.state. */
export const LEARNER_INTEREST_STATES = ["active", "paused", "stopped"] as const;
export type LearnerInterestState = (typeof LEARNER_INTEREST_STATES)[number];

/** @deprecated Historic value only; new pauses end at the saved civil-day boundary. */
export const INTEREST_PAUSE_MS = 20 * 60 * 60 * 1000;

const SLUG_REGEX = /^[a-z0-9][a-z0-9_-]{0,63}$/;

/** Per-subject 60-req/min bucket, same shape as the parent interests route. */
const RATE_BURST = 60;
const RATE_WINDOW_MS = 60_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

function rateLimit(subject: string, now: number): boolean {
  const b = buckets.get(subject);
  if (!b || b.resetAt <= now) {
    buckets.set(subject, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (b.count >= RATE_BURST) return false;
  b.count += 1;
  return true;
}

function toIso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.length > 0) return value;
  return null;
}

interface ControlRow {
  slug: string;
  state: string;
  pausedUntil: Date | string | null;
}

/** One row of the list the learner sees. */
export interface LearnerInterestEntry {
  slug: string;
  state: LearnerInterestState;
  /** ISO timestamp the pause lifts, or null when there is no live pause. */
  pausedUntil: string | null;
  /** True when this interest may currently theme content. */
  active: boolean;
  /** Honest attribution of who put this interest here; null when unscored. */
  reasonCode: InterestReasonCode | null;
}

export interface LearnerInterestsPayload {
  learnerId: string;
  interests: LearnerInterestEntry[];
  scored: ScoredInterest[];
  topTheme: { slug: string; label: string; reasonCode: InterestReasonCode | null } | null;
}

/**
 * A pause whose `paused_until` has passed is over. The row is left alone (the
 * next action rewrites it) and the interest simply reads as active again, so
 * a learner never has to un-pause anything by hand.
 */
function effectiveState(row: ControlRow, now: Date): LearnerInterestState {
  if (row.state === "stopped") return "stopped";
  if (row.state === "paused") {
    const until = row.pausedUntil instanceof Date ? row.pausedUntil : new Date(String(row.pausedUntil ?? ""));
    if (Number.isFinite(until.getTime()) && until.getTime() > now.getTime()) return "paused";
    return "active";
  }
  return "active";
}

/**
 * Build the payload both endpoints return, so the POST response is literally
 * the re-ranked GET and the client never has to reconcile two shapes.
 */
export async function buildLearnerInterestsPayload(
  db: any,
  learnerId: string,
  now: Date = new Date(),
): Promise<LearnerInterestsPayload> {
  const signalRows = await db
    .select({
      slug: learnerInterestSignals.slug,
      source: learnerInterestSignals.source,
      polarity: learnerInterestSignals.polarity,
      confidence: learnerInterestSignals.confidence,
      observedAt: learnerInterestSignals.observedAt,
    })
    .from(learnerInterestSignals)
    .where(eq(learnerInterestSignals.learnerId, learnerId))
    .orderBy(desc(learnerInterestSignals.observedAt));

  const controlRows: ControlRow[] = await db
    .select({
      slug: learnerInterestControls.slug,
      state: learnerInterestControls.state,
      pausedUntil: learnerInterestControls.pausedUntil,
    })
    .from(learnerInterestControls)
    .where(eq(learnerInterestControls.learnerId, learnerId));

  const signals: LearnerInterestSignal[] = signalRows.map((r: any) => ({
    slug: r.slug,
    source: r.source,
    polarity: r.polarity,
    confidence: r.confidence,
    observedAt: toIso(r.observedAt) ?? new Date(0).toISOString(),
  }));
  const profile: LearnerInterestProfile = { learnerId, signals };

  const stateBySlug = new Map<string, { state: LearnerInterestState; pausedUntil: string | null }>();
  for (const row of controlRows) {
    const state = effectiveState(row, now);
    stateBySlug.set(row.slug, {
      state,
      // Only report a pause the learner can still feel. An expired one is
      // over, and reporting its timestamp would read as a live pause.
      pausedUntil: state === "paused" ? toIso(row.pausedUntil) : null,
    });
  }

  // Stopped and paused slugs are out of rotation. `excludeSlugs` is a hard
  // exclusion in the engine, so neither can be picked as a theme however it
  // scores or however thin the candidate list gets.
  const excludeSlugs = [...stateBySlug.entries()]
    .filter(([, v]) => v.state !== "active")
    .map(([slug]) => slug);
  const excluded = new Set(excludeSlugs);

  const allScored = scoreInterests(profile, now);
  const reasonBySlug = new Map<string, InterestReasonCode>();
  for (const sc of allScored) reasonBySlug.set(sc.slug, sc.reasonCode);

  const explanation = explainThemeChoice(profile, { excludeSlugs }, now);

  const slugs = new Set<string>([...reasonBySlug.keys(), ...stateBySlug.keys()]);
  const blocked = new Set(allScored.filter((s) => s.blocked).map((s) => s.slug));
  const scoreBySlug = new Map(allScored.map((s) => [s.slug, s.score]));

  const interests: LearnerInterestEntry[] = [...slugs]
    .map((slug) => {
      const control = stateBySlug.get(slug);
      // An avoid signal an adult recorded reads as stopped too: the learner
      // sees the same "off" state whoever turned it off, and never a control
      // that claims to be on while the engine refuses to use it.
      const state: LearnerInterestState = control?.state ?? (blocked.has(slug) ? "stopped" : "active");
      return {
        slug,
        state,
        pausedUntil: control?.pausedUntil ?? null,
        active: state === "active" && !blocked.has(slug),
        reasonCode: reasonBySlug.get(slug) ?? null,
      };
    })
    .sort((a, b) => {
      const byScore = (scoreBySlug.get(b.slug) ?? 0) - (scoreBySlug.get(a.slug) ?? 0);
      return byScore !== 0 ? byScore : a.slug.localeCompare(b.slug);
    });

  return {
    learnerId,
    interests,
    // The scored list the client ranks by never carries an interest the
    // learner took out of rotation.
    scored: allScored.filter((s) => !excluded.has(s.slug)),
    topTheme: explanation.theme
      ? {
          slug: explanation.theme.slug,
          label: explanation.theme.label,
          reasonCode: explanation.reasonCode,
        }
      : null,
  };
}

/**
 * Explicit learner-self gate. Returns the learners-ROW id, or null after it
 * has already answered the request. There is no target id to compare against
 * because these routes have none: the learner is always acting on themself,
 * which is exactly the property this helper preserves.
 */
async function requireLearnerSelf(
  db: any,
  request: any,
  reply: any,
): Promise<{ claims: AuthUser; learnerId: string } | null> {
  const claims = await authenticateRequest(request, reply);
  if (!claims) return null;
  if (claims.role !== "LEARNER") {
    reply.code(403).send({ error: "Learner access required" });
    return null;
  }
  const learnerId = await resolveLearnerRowId(db, claims);
  if (!learnerId || !isUuid(learnerId)) {
    reply.code(403).send({ error: "Learner access required" });
    return null;
  }
  return { claims, learnerId };
}

export async function registerLearnerInterestRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get("/api/family/learner/capture-policy", { schema: learnerCapturePolicySchema }, async (request: any, reply: any) => {
    const self = await requireLearnerSelf(db, request, reply);
    if (!self) return;
    return readSpeechCapturePolicy(db, self.learnerId, request.query ?? {});
  });

  app.get("/api/family/learner/day-context", { schema: learnerDayContextSchema }, async (request: any, reply: any) => {
    const self = await requireLearnerSelf(db, request, reply);
    if (!self) return;
    const [learner] = await db.select({ tenantId: learners.tenantId }).from(learners).where(eq(learners.id, self.learnerId));
    if (!learner?.tenantId) return reply.code(404).send({ error: "Learner not found" });
    return readLearnerDayContext(db, self.learnerId, learner.tenantId);
  });

  app.get(
    "/api/family/learner/interests",
    { schema: getLearnerInterestsSchema },
    async (request: any, reply: any) => {
      const self = await requireLearnerSelf(db, request, reply);
      if (!self) return;
      return buildLearnerInterestsPayload(db, self.learnerId);
    },
  );

  app.post(
    "/api/family/learner/interests/:slug/action",
    { schema: learnerInterestActionBySlugSchema },
    async (request: any, reply: any) => {
      const self = await requireLearnerSelf(db, request, reply);
      if (!self) return;
      const { claims, learnerId } = self;
      if (!rateLimit(claims.sub, Date.now())) {
        return reply.code(429).send({ error: "Too many requests" });
      }

      const { slug: rawSlug } = request.params as { slug: string };
      const slug = typeof rawSlug === "string" ? rawSlug.toLowerCase().trim() : "";
      if (!SLUG_REGEX.test(slug)) {
        return reply.code(400).send({ error: "Invalid slug" });
      }
      const action = (request.body ?? {}).action;
      if (!LEARNER_INTEREST_ACTIONS.includes(action)) {
        return reply.code(400).send({ error: "Invalid action" });
      }

      // The tenant on the learner row, not the token: a learner token minted
      // by the web BFF can carry a non-uuid tenant claim.
      const [learnerRow] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learnerRow?.tenantId) {
        return reply.code(404).send({ error: "Learner not found" });
      }

      const now = new Date();
      const state: LearnerInterestState =
        action === "use" ? "active" : action === "stop" ? "stopped" : "paused";
      const calendar = await resolveLearnerCalendar(db, learnerId);
      const pausedUntil = state === "paused" ? civilDayWindow(now, calendar.timezone).end : null;

      await db
        .insert(learnerInterestControls)
        .values({
          tenantId: learnerRow.tenantId,
          learnerId,
          slug,
          state,
          pausedUntil,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [learnerInterestControls.learnerId, learnerInterestControls.slug],
          set: { state, pausedUntil, updatedAt: now },
        });

      let signalWritten = false;
      let selfAvoidCleared = false;
      if (action === "stop") {
        // The row that makes a stop stick through re-scoring.
        await db.insert(learnerInterestSignals).values({
          tenantId: learnerRow.tenantId,
          learnerId,
          slug,
          source: "self_report",
          polarity: -1,
          confidence: 1,
          observedAt: now,
          note: null,
          recordedBy: claims.sub,
        });
        signalWritten = true;
      } else if (action === "use") {
        // Undo the learner's OWN stop. Scoped to self_report avoid rows, so an
        // avoid an adult or the IEP intake recorded survives untouched: a
        // learner tapping "use" can never clear an adult's safety decision.
        const mine = await db
          .select({ id: learnerInterestSignals.id })
          .from(learnerInterestSignals)
          .where(
            and(
              eq(learnerInterestSignals.learnerId, learnerId),
              eq(learnerInterestSignals.slug, slug),
              eq(learnerInterestSignals.source, "self_report"),
              eq(learnerInterestSignals.polarity, -1),
            ),
          );
        if (mine.length > 0) {
          await db.delete(learnerInterestSignals).where(
            inArray(
              learnerInterestSignals.id,
              mine.map((r: { id: string }) => r.id),
            ),
          );
          selfAvoidCleared = true;
        }
      }

      await emitFamilyAudit({
        db,
        request,
        eventType: "LEARNER_INTEREST_ACTION",
        tenantId: learnerRow.tenantId,
        learnerId,
        resourceId: slug,
        actor: { userId: claims.sub, role: claims.role },
        details: {
          slug,
          action,
          state,
          pausedUntil: pausedUntil ? pausedUntil.toISOString() : null,
          avoidSignalWritten: signalWritten,
          selfAvoidCleared,
        },
      });

      return buildLearnerInterestsPayload(db, learnerId, now);
    },
  );
}

