/**
 * Wave E (S11) — tutor-agent recommendation proposals.
 *
 * POST /api/recommendations/propose — a tutor agent (via tutor-svc) files
 * ONE candidate recommendation for parent/teacher approval. This is the
 * agent's only path into the profile: nothing here mutates learner state —
 * a human decision through the existing accept/amend/decline routes does.
 *
 * Guard rails (server-side, not trust-the-caller):
 *   - TYPE POLICY  — agents may propose only instructional types
 *     (tutor_strategy_change, preferred_surface_change,
 *     self_regulation_support_add). Functioning level, IEP-adjacent, and
 *     rebaseline types are NOT proposable by a tutor.
 *   - DEDUPE       — one PENDING per (learner, type); a duplicate returns
 *     409 with the existing id.
 *   - COOLDOWN     — at most one proposal per (learner, type) per 14 days
 *     regardless of how the last one was decided; early retries get 429
 *     with the remaining days.
 *   - IDEMPOTENCY  — (C05) tutor-svc sends the proposing tool call's
 *     server-issued effect identity as `x-idempotency-key`. A repeated key
 *     returns the record already filed under it (200, `idempotentReplay`)
 *     instead of a second proposal or a `duplicate_pending` refusal, so a
 *     crash + retry on the caller's side lands — and counts — exactly once.
 *     The key is persisted on the record's evidence metadata.
 */
import type { FastifyInstance } from "fastify";
import {
  dedupKeyFor,
  defaultRequiredRecipients,
  type ProfileRecommendation,
  type ProfileRecommendationType,
} from "../services/types.js";
import type { RecommendationStore } from "../services/recommendation-store.js";
import { notifyCareTeamOfPending } from "../services/recommendation-notifier.js";
import { defaultStore } from "./recommendations.js";
import { requireServiceToken } from "./require-service-token.js";
import {
  validateProposeBody,
  validationFailedEnvelope,
} from "../services/runtime-validation.js";
import { emitAuditEvent } from "@aivo/audit-svc";
import { recommendationRouteLog } from "../lib/route-log.js";

/** Types a tutor agent may propose. Widening this list is a policy change
 *  reviewed with the safety team, not a tutor-authoring change. */
export const TUTOR_PROPOSABLE_TYPES: readonly ProfileRecommendationType[] = [
  "tutor_strategy_change",
  "preferred_surface_change",
  "self_regulation_support_add",
];

export const PROPOSAL_COOLDOWN_DAYS = 14;
const COOLDOWN_MS = PROPOSAL_COOLDOWN_DAYS * 24 * 60 * 60 * 1000;

export interface ProposeBody {
  tenantId?: string;
  learnerId: string;
  tutorKey: string;
  sessionId?: string;
  type: ProfileRecommendationType;
  title: string;
  parentSummary: string;
  currentValue?: unknown;
  proposedValue: unknown;
  confidence?: number;
  evidenceSummary?: string;
}

export interface ProposeRouteDeps {
  store?: RecommendationStore;
  db?: { select: (...args: never[]) => unknown };
  now?: () => number;
}

/** The caller's idempotency key, when it is a sane single header value. */
function readIdempotencyKey(raw: string | string[] | undefined): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 256 ? trimmed : null;
}

export function registerProposeRoute(app: FastifyInstance, deps: ProposeRouteDeps = {}): void {
  const store = deps.store ?? defaultStore;
  const now = deps.now ?? Date.now;

  app.post<{ Body: ProposeBody }>(
    "/api/recommendations/propose",
    { preHandler: requireServiceToken },
    async (request, reply) => {
    const body = request.body ?? ({} as ProposeBody);
    const tenantId =
      request.enterpriseContext?.tenant?.tenantId ??
      (request as { auth?: { tenantId?: string } }).auth?.tenantId ??
      body.tenantId;
    // GL-A7-6: field-level runtime validation with the contract envelope.
    const issues = validateProposeBody(body);
    if (issues.length > 0) {
      return reply.code(400).send(validationFailedEnvelope(issues));
    }
    if (!tenantId) {
      return reply.code(400).send({ error: "tenantId is required (auth context or body)" });
    }
    if (!TUTOR_PROPOSABLE_TYPES.includes(body.type)) {
      return reply.code(403).send({
        error: `type "${body.type}" is not tutor-proposable`,
        allowedTypes: TUTOR_PROPOSABLE_TYPES,
      });
    }
    const title = typeof body.title === "string" ? body.title.trim().slice(0, 160) : "";
    const parentSummary =
      typeof body.parentSummary === "string" ? body.parentSummary.trim().slice(0, 600) : "";
    if (title.length < 8 || parentSummary.length < 20) {
      return reply.code(422).send({
        error: "title (≥8 chars) and parentSummary (≥20 chars) are required — parents decide from this text",
      });
    }
    if (body.proposedValue === undefined || body.proposedValue === null) {
      return reply.code(422).send({ error: "proposedValue is required" });
    }

    const existing = await store.listByLearner(body.learnerId);
    // C05: a repeated idempotency key replays the record it already filed —
    // checked BEFORE the pending/cooldown rules, which would otherwise refuse
    // the caller's own landed proposal as a duplicate.
    const idempotencyKey = readIdempotencyKey(request.headers["x-idempotency-key"]);
    if (idempotencyKey) {
      const replay = existing.find(
        (r) =>
          (r.tenantId === tenantId || !r.tenantId) &&
          r.evidence.some((e) => e.metadata?.idempotencyKey === idempotencyKey),
      );
      if (replay) {
        return reply.code(200).send({ recommendation: replay, tenantId, idempotentReplay: true });
      }
    }
    const sameType = existing.filter((r) => r.type === body.type);
    const pending = sameType.find((r) => r.status === "PENDING");
    if (pending) {
      return reply.code(409).send({
        error: "duplicate_pending",
        existingId: pending.id,
        message: `a PENDING ${body.type} recommendation already exists for this learner`,
      });
    }
    const newest = sameType
      .map((r) => Date.parse(r.createdAt))
      .filter((t) => Number.isFinite(t))
      .sort((a, b) => b - a)[0];
    if (newest !== undefined && now() - newest < COOLDOWN_MS) {
      const remainingDays = Math.ceil((COOLDOWN_MS - (now() - newest)) / (24 * 60 * 60 * 1000));
      return reply.code(429).send({
        error: "cooldown",
        retryAfterDays: remainingDays,
        message: `a ${body.type} recommendation was already proposed in the last ${PROPOSAL_COOLDOWN_DAYS} days`,
      });
    }

    const confidence =
      typeof body.confidence === "number" && body.confidence >= 0 && body.confidence <= 1
        ? body.confidence
        : 0.5;
    const createdAt = new Date(now()).toISOString();
    const evidence: ProfileRecommendation["evidence"] = [
      {
        source: "tutor_session",
        summary:
          typeof body.evidenceSummary === "string" && body.evidenceSummary.trim()
            ? body.evidenceSummary.trim().slice(0, 400)
            : `Proposed by the ${body.tutorKey} tutor during a live session.`,
        occurredAt: createdAt,
        metadata: {
          ...(body.sessionId ? { sessionId: body.sessionId } : {}),
          tutorKey: body.tutorKey,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        },
      },
    ];
    const recommendation: ProfileRecommendation = {
      id: `rec_${Math.random().toString(36).slice(2, 10)}${now().toString(36)}`,
      learnerId: body.learnerId,
      tenantId: tenantId ?? "",
      type: body.type,
      title,
      parentSummary,
      teacherSummary: null,
      therapistSummary: null,
      districtCategory: body.type,
      currentValue: body.currentValue ?? null,
      proposedValue: body.proposedValue,
      confidence,
      evidenceSufficiency: "minimal",
      severity: "notice",
      evidence,
      safety: {
        requiresParentApproval: true,
        affectsIEP: false,
        affectsInstructionalAccess: false,
        reversible: true,
      },
      status: "PENDING",
      dedupKey: dedupKeyFor(body.type, body.tutorKey),
      // Parent decides; caregiver+therapist are added as INFORM audiences
      // only for regulation-support proposals (CARE_TEAM_INFORM_TYPES).
      requiredRecipients: defaultRequiredRecipients(body.type),
      modelVersion: "tutor-agent-v1",
      promptVersion: body.tutorKey,
      policyVersion: "tutor-propose-v1",
      createdAt,
      updatedAt: createdAt,
    };
    await store.create(recommendation);

    // Audit emission for the agent-filed PENDING recommendation (durable
    // state change). Fire-and-forget — never blocks the propose request.
    void emitAuditEvent({
      tenantId,
      actorRole: "tutor_agent",
      action: "profile_recommendation_proposed",
      resourceType: "profile_recommendation",
      resourceId: recommendation.id,
      learnerId: recommendation.learnerId,
      metadata: {
        recommendationType: recommendation.type,
        tutorKey: body.tutorKey,
        sessionId: body.sessionId,
        confidence,
      },
    });

    if (deps.db) {
      await notifyCareTeamOfPending(deps.db, recommendationRouteLog.logger, {
        learnerId: body.learnerId,
        recommendations: [recommendation],
      });
    }

    return reply.code(201).send({ recommendation, tenantId });
    },
  );
}
