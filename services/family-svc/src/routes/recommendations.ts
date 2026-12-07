import { FastifyInstance } from "fastify";
import { eq, and, desc } from "drizzle-orm";
import { brainRecommendations, brainInsights } from "@aivo/db";
import { callInternalService } from "@aivo/security";
import { authenticateRequest, verifyLearnerAccess, verifyParentOwnership } from "../auth.js";
import { RECOMMENDATIONS_READ, sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { emitFamilyAudit } from "../lib/audit.js";
import { applyRecommendationEffect, EffectPayload } from "./recommendation-effects.js";
import {
  getRecommendationsByLearnerIdSchema,
  recommendationsByLearnerIdByRecIdRespondSchema,
  getRecommendationsByLearnerIdHistorySchema,
  getRecommendationsByLearnerIdConflictsSchema,
} from "./schemas.js";
import { familyRouteLog } from "../lib/route-log.js";

interface LearnerId {
  learnerId: string;
}

interface RespondParams extends LearnerId {
  recId: string;
}

interface RespondBody {
  action: "APPROVED" | "DECLINED" | "ADJUSTED" | string;
  notes?: string;
  amendedPayload?: EffectPayload;
}

interface QueryStatus {
  status?: string;
}

// ---- Sprint 07 adapter: profile recommendations v2 -----------------------
// Flag-gated, fire-and-forget mirror of the parent decision into the new
// `@aivo/recommendation-svc`. The legacy effect application still runs
// authoritatively (so when the flag is off, behavior is unchanged); when
// the flag is on, the same decision is also recorded in recommendation-svc
// so the v2 dashboard can surface it.
const RECOMMENDATION_SVC_URL = process.env.RECOMMENDATION_SVC_URL ?? "http://localhost:3066";

function profileRecommendationsV2Enabled(): boolean {
  const raw = process.env.AIVO_FEATURE_PROFILE_RECOMMENDATIONS_V2;
  // Sprint 5: the v2 recommendation loop is the system of record — default
  // ON when unset; set the env var to 0/false/off to explicitly disable.
  if (!raw) return true;
  const v = String(raw).trim().toLowerCase();
  return !(v === "0" || v === "false" || v === "no" || v === "off");
}

function legacyActionToV2Path(
  action: "APPROVED" | "DECLINED" | "ADJUSTED",
): "accept" | "amend" | "decline" {
  switch (action) {
    case "APPROVED":
      return "accept";
    case "ADJUSTED":
      return "amend";
    case "DECLINED":
      return "decline";
  }
}

const LEGACY_SEED_RESTORATION_SOURCE = "legacy_seed_restoration_v1";

/** PUT Brain's resolve route with the parent's own token: Brain requires a PARENT decision. */
async function resolveRestorationThroughBrain(input: {
  recId: string;
  action: "APPROVED" | "DECLINED";
  notes?: string;
  authorization: string | undefined;
}): Promise<{ ok: boolean; status: number; detail?: unknown }> {
  if (!input.authorization) return { ok: false, status: 401 };
  const base = (process.env.BRAIN_SVC_URL || "http://localhost:8010").replace(/\/$/, "");
  try {
    const res = await fetch(`${base}/api/brain/recommendations/${encodeURIComponent(input.recId)}/resolve`, {
      method: "PUT",
      headers: { authorization: input.authorization, "content-type": "application/json" },
      body: JSON.stringify({ status: input.action, parent_notes: input.notes ?? null }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return { ok: true, status: res.status };
    const detail = await res.json().then((b: any) => b?.detail ?? null, () => null);
    return { ok: false, status: res.status, detail };
  } catch {
    return { ok: false, status: 503, detail: "brain_unavailable" };
  }
}

/**
 * Sprint 5 — v2 is the system of record. When the recommendation id exists
 * in recommendation-svc, the decision is delegated THERE (its durable apply
 * saga writes the effect) and the legacy effect application is skipped; the
 * brain_recommendations row is retained as a back-compat mirror of the
 * status only. Legacy-only rows (ids unknown to v2) keep the original
 * authoritative path.
 *
 * ADR 0011 hardening: the existence probe authenticates with family-svc's
 * SERVICE identity (a 401 is a configuration error and is reported as a
 * delegation failure — it is NEVER conflated with "legacy row"), and the
 * decision call forwards the CALLER'S OWN verified bearer so
 * recommendation-svc derives the real actor + relationship. No actorRole
 * ever travels in a body.
 */
async function delegateDecisionToV2(input: {
  recId: string;
  action: "APPROVED" | "DECLINED" | "ADJUSTED";
  amendedValue?: unknown;
  reason?: string;
  /** The caller's original `Authorization` header — the decision authority. */
  authorization: string | undefined;
}): Promise<{ delegated: boolean; status?: string; error?: string }> {
  if (!profileRecommendationsV2Enabled()) return { delegated: false };
  try {
    const lookup = await callInternalService<{ id?: string }>({
      serviceName: "family-svc",
      audience: "recommendation-svc",
      method: "GET",
      url: `${RECOMMENDATION_SVC_URL}/api/recommendations/${encodeURIComponent(input.recId)}`,
      idempotencyKey: `rec-lookup:${input.recId}`,
    });
    if (!lookup.ok && lookup.status === 404) return { delegated: false };
    if (!lookup.ok) {
      // Auth/transport failure ≠ "not a v2 recommendation" — surfacing it
      // prevents the silent double-apply the audit flagged.
      return { delegated: true, error: `v2 lookup failed (${lookup.status ?? "network"}): ${lookup.error}` };
    }
    if (!input.authorization) {
      return { delegated: true, error: "caller_authorization_missing" };
    }
    const res = await fetch(
      `${RECOMMENDATION_SVC_URL}/api/recommendations/${encodeURIComponent(
        input.recId,
      )}/${legacyActionToV2Path(input.action)}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: input.authorization,
        },
        body: JSON.stringify({
          amendedValue: input.amendedValue,
          reason: input.reason,
        }),
      },
    );
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return { delegated: true, error: body.error ?? `v2 decision failed (${res.status})` };
    }
    const body = (await res.json()) as { recommendation?: { status?: string } };
    return { delegated: true, status: body.recommendation?.status };
  } catch (err) {
    return {
      delegated: true,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Status alignment for legacy-authoritative rows: forwards the caller's own
 * bearer (never a fabricated role) and LOGS failure — a mirror miss leaves
 * the v2 record stale, which the reconciliation sweep reports.
 */
async function mirrorRecommendationDecision(
  input: {
    recId: string;
    action: "APPROVED" | "DECLINED" | "ADJUSTED";
    amendedValue?: unknown;
    reason?: string;
    authorization: string | undefined;
  },
  log?: { warn: (o: object, m?: string) => void },
): Promise<void> {
  if (!profileRecommendationsV2Enabled()) return;
  if (!input.authorization) return;
  try {
    const res = await fetch(
      `${RECOMMENDATION_SVC_URL}/api/recommendations/${encodeURIComponent(
        input.recId,
      )}/${legacyActionToV2Path(input.action)}`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: input.authorization,
        },
        body: JSON.stringify({
          amendedValue: input.amendedValue,
          reason: input.reason,
        }),
      },
    );
    if (!res.ok && res.status !== 404) {
      log?.warn(
        { event: "recommendation.mirror_failed", recId: input.recId, status: res.status },
        "[family-svc] v2 status mirror failed (legacy row remains authoritative)",
      );
    }
  } catch (err) {
    log?.warn(
      {
        event: "recommendation.mirror_failed",
        recId: input.recId,
        err: err instanceof Error ? err.message : String(err),
      },
      "[family-svc] v2 status mirror failed (legacy row remains authoritative)",
    );
  }
}

export async function registerRecommendationRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  app.get(
    "/api/family/recommendations/:learnerId",
    { schema: getRecommendationsByLearnerIdSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      // READ (C01): parent-owner, self, teacher link, caseload, or a grant
      // carrying `*.recommendations.view`. Responding (below) stays parent-only.
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, RECOMMENDATIONS_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

      const { status } = request.query as QueryStatus;

      const allRecs = await db
        .select()
        .from(brainRecommendations)
        .where(eq(brainRecommendations.learnerId, learnerId))
        .orderBy(desc(brainRecommendations.createdAt));

      if (status) {
        return allRecs.filter((r) => r.status === status);
      }

      return allRecs;
    },
  );

  app.post(
    "/api/family/recommendations/:learnerId/:recId/respond",
    { schema: recommendationsByLearnerIdByRecIdRespondSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId, recId } = request.params as RespondParams;
      const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
      if (!isParent)
        return reply.code(403).send({ error: "Only parents can respond to recommendations" });

      const body = request.body as RespondBody;
      if (!["APPROVED", "DECLINED", "ADJUSTED"].includes(body.action)) {
        return reply.code(400).send({ error: "action must be APPROVED, DECLINED, or ADJUSTED" });
      }

      const existing = await db
        .select()
        .from(brainRecommendations)
        .where(
          and(eq(brainRecommendations.id, recId), eq(brainRecommendations.learnerId, learnerId)),
        );
      if (existing.length === 0) return reply.code(404).send({ error: "Recommendation not found" });
      const rec = existing[0];

      if (rec.status !== "PENDING") {
        return reply.code(409).send({ error: `Recommendation already ${rec.status}` });
      }

      // CX1 / D12: a legacy-seed restoration is applied by Brain, which checks
      // plan entitlements and writes the brain in one transaction. family-svc
      // never applies it locally and only acknowledges once Brain accepts.
      if ((rec.payload as { source?: unknown } | null)?.source === LEGACY_SEED_RESTORATION_SOURCE) {
        if (body.action === "ADJUSTED") {
          return reply.code(422).send({ error: "A restoration is approved or declined, not adjusted", code: "restoration_not_adjustable" });
        }
        const brain = await resolveRestorationThroughBrain({
          recId, action: body.action as "APPROVED" | "DECLINED", notes: body.notes, authorization: request.headers.authorization,
        });
        await emitFamilyAudit({
          db,
          request,
          eventType: "RECOMMENDATION_DECIDED",
          tenantId: claims.tenantId || null,
          learnerId,
          resourceId: recId,
          details: { action: body.action, appliedVia: "brain", outcome: brain.ok ? "applied" : "refused", brainStatus: brain.status },
        });
        if (!brain.ok) {
          const passThrough = [401, 403, 404, 409, 422, 503] as const;
          const code = (passThrough as readonly number[]).includes(brain.status) ? (brain.status as (typeof passThrough)[number]) : 502;
          return reply.code(code)
            .send({ error: "Brain did not apply the restoration", detail: brain.detail ?? null });
        }
        return { status: "updated", action: body.action, effect: { appliedVia: "brain" } };
      }

      // DECLINED: no effect application, just record the status.
      if (body.action === "DECLINED") {
        await db
          .update(brainRecommendations)
          .set({
            status: "DECLINED",
            parentNotes: body.notes || null,
            resolvedAt: new Date(),
            resolvedBy: claims.sub,
          })
          .where(eq(brainRecommendations.id, recId));
        // Sprint 5: keep the v2 record's status aligned (decline applies no
        // effect; failures are logged for the reconciliation sweep).
        void mirrorRecommendationDecision(
          {
            recId,
            action: "DECLINED",
            reason: body.notes,
            authorization: request.headers.authorization,
          },
          familyRouteLog.logger,
        );
        await emitFamilyAudit({
          db,
          request,
          eventType: "RECOMMENDATION_DECIDED",
          tenantId: claims.tenantId || null,
          learnerId,
          resourceId: recId,
          details: { action: "DECLINED" },
        });
        return { status: "updated", action: "DECLINED" };
      }

      // APPROVED/ADJUSTED: apply effect, store applied payload, mark resolved.
      // If ADJUSTED, the parent's amendedPayload supersedes the original.
      const basePayload = (rec.payload as EffectPayload | null) ?? {};
      const amendedPayload = body.action === "ADJUSTED" ? (body.amendedPayload ?? null) : null;
      const effectivePayload: EffectPayload = amendedPayload
        ? { ...basePayload, ...amendedPayload }
        : basePayload;

      // Sprint 5: a v2-owned recommendation applies through recommendation-svc
      // (durable effect persistence) — the legacy effect must NOT double-apply.
      const v2 = await delegateDecisionToV2({
        recId,
        action: body.action as "APPROVED" | "ADJUSTED",
        amendedValue: body.action === "ADJUSTED" ? (body.amendedPayload ?? undefined) : undefined,
        reason: body.notes,
        authorization: request.headers.authorization,
      });
      if (v2.delegated) {
        if (v2.error) {
          await db
            .update(brainRecommendations)
            .set({ applyError: v2.error })
            .where(eq(brainRecommendations.id, recId));
          return reply.code(500).send({ error: "Failed to apply recommendation", detail: v2.error });
        }
        const now = new Date();
        await db
          .update(brainRecommendations)
          .set({
            status: body.action as "APPROVED" | "ADJUSTED",
            parentNotes: body.notes || null,
            amendedPayload: amendedPayload ?? undefined,
            appliedPayload: effectivePayload,
            resolvedAt: now,
            resolvedBy: claims.sub,
            appliedAt: now,
            applyError: null,
          })
          .where(eq(brainRecommendations.id, recId));
        await emitFamilyAudit({
          db,
          request,
          eventType: "RECOMMENDATION_DECIDED",
          tenantId: claims.tenantId || null,
          learnerId,
          resourceId: recId,
          details: { action: body.action, appliedVia: "v2" },
        });
        return { status: "updated", action: body.action, effect: { appliedVia: "v2", v2Status: v2.status } };
      }

      try {
        const result = await applyRecommendationEffect({
          db,
          learnerId,
          recId,
          recType: rec.type,
          payload: effectivePayload,
          trigger: body.action === "ADJUSTED" ? "parent_amended" : "parent_approved",
        });

        const now = new Date();
        await db
          .update(brainRecommendations)
          .set({
            status: body.action as "APPROVED" | "ADJUSTED",
            parentNotes: body.notes || null,
            amendedPayload: amendedPayload ?? undefined,
            appliedPayload: effectivePayload,
            resolvedAt: now,
            resolvedBy: claims.sub,
            appliedAt: now,
            applyError: null,
          })
          .where(eq(brainRecommendations.id, recId));

        // Sprint 07: mirror approval / amendment into recommendation-svc.
        void mirrorRecommendationDecision(
          {
            recId,
            action: body.action as "APPROVED" | "ADJUSTED",
            amendedValue: amendedPayload ?? undefined,
            reason: body.notes,
            authorization: request.headers.authorization,
          },
          familyRouteLog.logger,
        );

        return {
          status: "updated",
          action: body.action,
          effect: result,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        // Leave status PENDING so a retry is possible; record the error.
        await db
          .update(brainRecommendations)
          .set({
            applyError: message,
          })
          .where(eq(brainRecommendations.id, recId));
        familyRouteLog.logger.error({ err, recId, learnerId }, "Failed to apply recommendation effect");
        return reply.code(500).send({
          error: "Failed to apply recommendation",
          detail: message,
        });
      }
    },
  );

  app.get(
    "/api/family/recommendations/:learnerId/history",
    { schema: getRecommendationsByLearnerIdHistorySchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, RECOMMENDATIONS_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

      const allRecs = await db
        .select()
        .from(brainRecommendations)
        .where(eq(brainRecommendations.learnerId, learnerId))
        .orderBy(desc(brainRecommendations.createdAt));

      const pending = allRecs.filter((r) => r.status === "PENDING");
      const acted = allRecs.filter((r) => r.status !== "PENDING");

      return { pending, acted, total: allRecs.length };
    },
  );

  app.get(
    "/api/family/recommendations/:learnerId/conflicts",
    { schema: getRecommendationsByLearnerIdConflictsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId } = request.params as LearnerId;
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, RECOMMENDATIONS_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

      const pendingRecs = await db
        .select()
        .from(brainRecommendations)
        .where(
          and(
            eq(brainRecommendations.learnerId, learnerId),
            eq(brainRecommendations.status, "PENDING"),
          ),
        );

      const domainGroups: Record<string, typeof pendingRecs> = {};
      for (const rec of pendingRecs) {
        const payload = rec.payload as Record<string, string> | null;
        const domain = payload?.domain || rec.type || "general";
        if (!domainGroups[domain]) domainGroups[domain] = [];
        domainGroups[domain].push(rec);
      }

      const recConflicts = Object.entries(domainGroups)
        .filter(([, recs]) => recs.length > 1)
        .map(([domain, recs]) => ({
          type: "recommendation_overlap" as const,
          domain,
          items: recs,
          description: `Multiple pending recommendations for ${domain} — review to resolve`,
        }));

      const insights = await db
        .select()
        .from(brainInsights)
        .where(eq(brainInsights.learnerId, learnerId))
        .orderBy(desc(brainInsights.createdAt));

      const insightConflicts: Array<{
        type: "insight_disagreement";
        domain: string;
        items: Array<{
          source: string;
          sourceUserId: string | null;
          insightText: string;
          createdAt: Date;
        }>;
        description: string;
      }> = [];

      const insightsByDomain: Record<string, typeof insights> = {};
      for (const insight of insights) {
        const domain = insight.domain || "general";
        if (!insightsByDomain[domain]) insightsByDomain[domain] = [];
        insightsByDomain[domain].push(insight);
      }

      for (const [domain, domainInsights] of Object.entries(insightsByDomain)) {
        const sources = new Set(domainInsights.map((i) => i.source));
        const hasParent = sources.has("parent");
        const hasTeacher = sources.has("teacher");
        const hasTherapist = sources.has("therapist");
        const hasCareGiver = sources.has("caregiver");

        if (
          (hasParent && hasTeacher) ||
          (hasParent && hasTherapist) ||
          (hasTeacher && hasCareGiver)
        ) {
          const recentInsights = domainInsights.slice(0, 5);
          const contributingSources = Array.from(sources).join(", ");
          insightConflicts.push({
            type: "insight_disagreement",
            domain,
            items: recentInsights.map((i) => ({
              source: i.source,
              sourceUserId: i.sourceUserId,
              insightText: i.insightText,
              createdAt: i.createdAt,
            })),
            description: `Multiple perspectives from ${contributingSources} in ${domain} — review for potential disagreements`,
          });
        }
      }

      const allConflicts = [...recConflicts, ...insightConflicts];

      return { conflicts: allConflicts, count: allConflicts.length };
    },
  );
}
