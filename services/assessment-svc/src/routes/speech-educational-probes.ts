/**
 * B10 — Speech Discovery educational communication probes.
 *
 *   GET  /api/assessments/speech-probes/catalog
 *   POST /api/assessments/learner/:learnerId/speech-probes            (record)
 *   GET  /api/assessments/learner/:learnerId/speech-probes            (list)
 *   GET  /api/assessments/learner/:learnerId/speech-probes/review-queue
 *   POST /api/assessments/speech-probes/:probeId/review
 *   GET  /api/assessments/learner/:learnerId/speech-evidence          (provenance)
 *
 * Authorization (the platform's canonical learner-policy engine, via
 * lib/learner-access.ts — fail-closed, 503 authorization_unavailable when it
 * cannot decide):
 *   - record / list / provenance: an ADULT with learner access (owner or
 *     guardian seat, teacher link, therapist/caregiver progress read,
 *     school-scoped admin, PLATFORM_ADMIN, SERVICE). A learner session is
 *     refused on record (`adult_administration_required`) but may read its
 *     own provenance.
 *   - review queue / review: SPECIALIST roles only — THERAPIST or
 *     SPEECH_LANGUAGE with learner access (caseload / progress grant),
 *     SPED_LEAD (school scope), PLATFORM_ADMIN, SERVICE. Teachers, parents
 *     and caregivers get `specialist_review_required`.
 *
 * Provenance is never negotiable on the wire: a body carrying any clinical
 * relabel key (source, evidenceClass, diagnosis, …) is refused 400
 * `clinical_relabel_forbidden` and audited; every response states
 * `source: educational_probe`, `evidenceClass: educational`,
 * `clinicalClaim: false`. Idempotent record on (tenant, learner,
 * idempotencyKey): replay → 200 `deduped: true`; same key, other content →
 * 409 `idempotency_key_conflict`.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { emitAssessmentAudit } from "../lib/audit.js";
import { canAccessLearner } from "../lib/learner-access.js";
import {
  AuthorizationUnavailableError,
  authenticateProfileCaller,
  AUTHORIZATION_UNAVAILABLE_BODY,
  loadProfileLearner,
} from "../lib/profile-read-authorization.js";
import {
  SPEECH_PROBE_CATALOG,
  SPEECH_PROBE_CATALOG_VERSION,
  clinicalRelabelKeys,
  isSpeechProbeReviewDecision,
  listSpeechProbesForLearner,
  loadSpeechEvidenceProvenance,
  loadSpeechProbe,
  loadSpeechProbeReview,
  recordSpeechProbe,
  reviewSpeechProbe,
  speechProbeWire,
  validateSpeechProbeRecord,
} from "../services/speech-educational-probes.js";

const LOOSE = { type: "object", additionalProperties: true } as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SPECIALIST_ROLES = new Set(["THERAPIST", "SPEECH_LANGUAGE", "SPED_LEAD", "PLATFORM_ADMIN", "SERVICE"]);
const MAX_REVIEW_NOTE = 2_000;

type Claims = { sub: string; role: string; tenantId: string };

function roleOf(claims: Claims): string {
  return String(claims.role ?? "").toUpperCase();
}

/** Learner access through the canonical policy engine; SERVICE is trusted (BFF-verified). */
async function learnerAccess(db: any, claims: Claims, learner: any): Promise<boolean> {
  const role = roleOf(claims);
  if (role === "SERVICE") return true;
  // A speech-language specialist role string is decided with the therapist
  // policy (caseload / progress grant); the engine has no separate branch.
  const effective = role === "SPEECH_LANGUAGE" ? { ...claims, role: "THERAPIST" } : claims;
  return canAccessLearner(db, effective, learner);
}

async function resolveLearner(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  learnerId: string,
): Promise<{ claims: Claims; learner: any } | null> {
  const claims = (await authenticateProfileCaller(req, reply)) as Claims | null;
  if (!claims) return null;
  if (!UUID_RE.test(learnerId)) {
    reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
    return null;
  }
  const db_ = db;
  const learner = await loadProfileLearner(db_, learnerId);
  // A missing learner and a denied caller answer the same way (no existence oracle).
  if (!learner) {
    reply.code(403).send({ error: "Forbidden", code: "learner_access_denied" });
    return null;
  }
  return { claims, learner };
}

async function refuseRelabel(db: any, req: FastifyRequest, reply: FastifyReply, scope: { tenantId: string; learnerId: string }, keys: string[], surface: string) {
  await emitAssessmentAudit({
    db,
    request: req,
    eventType: "SPEECH_PROBE_RELABEL_REFUSED",
    tenantId: scope.tenantId,
    learnerId: scope.learnerId,
    resourceType: "speech_educational_probe",
    details: { surface, keys },
  });
  return reply.code(400).send({
    error: "educational probes cannot carry or be relabelled with clinical fields",
    code: "clinical_relabel_forbidden",
    keys,
    source: "educational_probe",
    evidenceClass: "educational",
    clinicalClaim: false,
  });
}

export async function registerSpeechEducationalProbeRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get(
    "/api/assessments/speech-probes/catalog",
    { schema: { tags: ["Speech Probes"], operationId: "speechProbeCatalog", security: [{ bearerAuth: [] }], response: { 200: LOOSE, 401: LOOSE } } },
    async (req, reply) => {
      const claims = await authenticateProfileCaller(req, reply);
      if (!claims) return;
      return reply.send({
        catalogVersion: SPEECH_PROBE_CATALOG_VERSION,
        source: "educational_probe",
        evidenceClass: "educational",
        clinicalClaim: false,
        probes: SPEECH_PROBE_CATALOG,
      });
    },
  );

  app.post(
    "/api/assessments/learner/:learnerId/speech-probes",
    {
      schema: {
        tags: ["Speech Probes"],
        operationId: "recordSpeechProbe",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["learnerId"], properties: { learnerId: { type: "string" } } },
        body: LOOSE,
        response: { 200: LOOSE, 201: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE, 503: LOOSE },
      },
    },
    async (req, reply) => {
      const { learnerId } = req.params as { learnerId: string };
      const ctx = await resolveLearner(db, req, reply, learnerId);
      if (!ctx) return;
      const { claims, learner } = ctx;
      const role = roleOf(claims);
      try {
        if (role === "LEARNER") {
          return reply.code(403).send({ error: "an adult administers and records a communication probe", code: "adult_administration_required" });
        }
        if (!(await learnerAccess(db, claims, learner))) {
          return reply.code(403).send({ error: "Forbidden", code: "learner_access_denied" });
        }
      } catch (err) {
        if (err instanceof AuthorizationUnavailableError) return reply.code(503).send(AUTHORIZATION_UNAVAILABLE_BODY);
        throw err;
      }
      const scope = { tenantId: String(learner.tenantId), learnerId: String(learner.id) };
      const relabel = clinicalRelabelKeys(req.body);
      if (relabel.length > 0) return refuseRelabel(db, req, reply, scope, relabel, "record");
      const valid = validateSpeechProbeRecord(req.body);
      if (!valid.ok) return reply.code(400).send({ error: valid.detail, code: valid.code });

      const result = await recordSpeechProbe(
        db,
        { ...scope, administeredBy: UUID_RE.test(claims.sub) ? claims.sub : null, administeredRole: role },
        valid.input,
        valid.definition,
      );
      if (!result.ok) {
        return reply.code(409).send({ error: "this idempotency key was used with different probe content", code: "idempotency_key_conflict" });
      }
      if (!result.deduped) {
        await emitAssessmentAudit({
          db,
          request: req,
          eventType: "SPEECH_PROBE_RECORDED",
          tenantId: scope.tenantId,
          learnerId: scope.learnerId,
          resourceType: "speech_educational_probe",
          resourceId: result.probe.id,
          details: { probeKey: valid.input.probeKey, probeVersion: valid.input.probeVersion, domain: valid.definition.domain, outcome: valid.input.outcome, assistanceLevel: valid.input.assistanceLevel, source: "educational_probe" },
        });
      }
      return reply.code(result.deduped ? 200 : 201).send({
        probe: speechProbeWire(result.probe),
        reviewQueued: result.probe.reviewStatus === "pending",
        deduped: result.deduped,
      });
    },
  );

  app.get(
    "/api/assessments/learner/:learnerId/speech-probes",
    {
      schema: {
        tags: ["Speech Probes"],
        operationId: "listSpeechProbes",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["learnerId"], properties: { learnerId: { type: "string" } } },
        response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 503: LOOSE },
      },
    },
    async (req, reply) => {
      const { learnerId } = req.params as { learnerId: string };
      const ctx = await resolveLearner(db, req, reply, learnerId);
      if (!ctx) return;
      try {
        if (!(await learnerAccess(db, ctx.claims, ctx.learner))) return reply.code(403).send({ error: "Forbidden", code: "learner_access_denied" });
      } catch (err) {
        if (err instanceof AuthorizationUnavailableError) return reply.code(503).send(AUTHORIZATION_UNAVAILABLE_BODY);
        throw err;
      }
      const rows = await listSpeechProbesForLearner(db, String(ctx.learner.id));
      const probes = [];
      for (const row of rows) probes.push(speechProbeWire(row, row.reviewStatus === "reviewed" ? await loadSpeechProbeReview(db, row.id) : null));
      return reply.send({ learnerId: String(ctx.learner.id), source: "educational_probe", evidenceClass: "educational", clinicalClaim: false, probes });
    },
  );

  app.get(
    "/api/assessments/learner/:learnerId/speech-probes/review-queue",
    {
      schema: {
        tags: ["Speech Probes"],
        operationId: "speechProbeReviewQueue",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["learnerId"], properties: { learnerId: { type: "string" } } },
        response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 503: LOOSE },
      },
    },
    async (req, reply) => {
      const { learnerId } = req.params as { learnerId: string };
      const ctx = await resolveLearner(db, req, reply, learnerId);
      if (!ctx) return;
      const role = roleOf(ctx.claims);
      if (!SPECIALIST_ROLES.has(role)) {
        return reply.code(403).send({ error: "a speech-language specialist reviews communication probes", code: "specialist_review_required", role });
      }
      try {
        if (!(await learnerAccess(db, ctx.claims, ctx.learner))) return reply.code(403).send({ error: "Forbidden", code: "learner_access_denied" });
      } catch (err) {
        if (err instanceof AuthorizationUnavailableError) return reply.code(503).send(AUTHORIZATION_UNAVAILABLE_BODY);
        throw err;
      }
      const rows = await listSpeechProbesForLearner(db, String(ctx.learner.id), { reviewStatus: "pending" });
      return reply.send({ learnerId: String(ctx.learner.id), pending: rows.map((r: any) => speechProbeWire(r)), provenance: "educational_probe", clinicalClaim: false });
    },
  );

  app.post(
    "/api/assessments/speech-probes/:probeId/review",
    {
      schema: {
        tags: ["Speech Probes"],
        operationId: "reviewSpeechProbe",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["probeId"], properties: { probeId: { type: "string" } } },
        body: LOOSE,
        response: { 200: LOOSE, 400: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 409: LOOSE, 503: LOOSE },
      },
    },
    async (req, reply) => {
      const claims = (await authenticateProfileCaller(req, reply)) as Claims | null;
      if (!claims) return;
      const { probeId } = req.params as { probeId: string };
      if (!UUID_RE.test(probeId)) return reply.code(404).send({ error: "probe not found", code: "probe_not_found" });
      const probe = await loadSpeechProbe(db, probeId);
      // Unknown probe and denied caller answer alike AFTER the role gate below.
      const role = roleOf(claims);
      if (!SPECIALIST_ROLES.has(role)) {
        return reply.code(403).send({ error: "a speech-language specialist reviews communication probes", code: "specialist_review_required", role });
      }
      if (!probe) return reply.code(404).send({ error: "probe not found", code: "probe_not_found" });
      const learner = await loadProfileLearner(db, probe.learnerId);
      try {
        if (!learner || !(await learnerAccess(db, claims, learner))) return reply.code(403).send({ error: "Forbidden", code: "learner_access_denied" });
      } catch (err) {
        if (err instanceof AuthorizationUnavailableError) return reply.code(503).send(AUTHORIZATION_UNAVAILABLE_BODY);
        throw err;
      }
      const scope = { tenantId: String(probe.tenantId), learnerId: String(probe.learnerId) };
      const relabel = clinicalRelabelKeys(req.body);
      if (relabel.length > 0) return refuseRelabel(db, req, reply, scope, relabel, "review");
      const body = (req.body ?? {}) as Record<string, unknown>;
      if (!isSpeechProbeReviewDecision(body.decision)) {
        return reply.code(400).send({ error: "decision must be acknowledged | needs_followup | not_interpretable", code: "decision_invalid" });
      }
      if (body.note !== undefined && body.note !== null && (typeof body.note !== "string" || body.note.length > MAX_REVIEW_NOTE)) {
        return reply.code(400).send({ error: `note must be a string of at most ${MAX_REVIEW_NOTE} chars`, code: "note_invalid" });
      }
      const result = await reviewSpeechProbe(db, {
        probeId,
        tenantId: scope.tenantId,
        reviewerId: UUID_RE.test(claims.sub) ? claims.sub : null,
        reviewerRole: role,
        decision: body.decision,
        note: typeof body.note === "string" && body.note.trim() ? body.note.trim() : null,
      });
      if (!result.ok) {
        return result.code === "probe_not_found"
          ? reply.code(404).send({ error: "probe not found", code: "probe_not_found" })
          : reply.code(409).send({ error: "this probe already has its specialist decision", code: "probe_already_reviewed" });
      }
      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "SPEECH_PROBE_REVIEWED",
        tenantId: scope.tenantId,
        learnerId: scope.learnerId,
        resourceType: "speech_educational_probe",
        resourceId: probeId,
        details: { reviewId: result.review.id, decision: body.decision, hasNote: Boolean(result.review.note), provenance: "educational_probe" },
      });
      return reply.send({ probe: speechProbeWire(result.probe, result.review), provenance: "educational_probe", clinicalClaim: false });
    },
  );

  app.get(
    "/api/assessments/learner/:learnerId/speech-evidence",
    {
      schema: {
        tags: ["Speech Probes"],
        operationId: "speechEvidenceProvenance",
        security: [{ bearerAuth: [] }],
        params: { type: "object", required: ["learnerId"], properties: { learnerId: { type: "string" } } },
        response: { 200: LOOSE, 401: LOOSE, 403: LOOSE, 404: LOOSE, 503: LOOSE },
      },
    },
    async (req, reply) => {
      const { learnerId } = req.params as { learnerId: string };
      const ctx = await resolveLearner(db, req, reply, learnerId);
      if (!ctx) return;
      try {
        if (!(await learnerAccess(db, ctx.claims, ctx.learner))) return reply.code(403).send({ error: "Forbidden", code: "learner_access_denied" });
      } catch (err) {
        if (err instanceof AuthorizationUnavailableError) return reply.code(503).send(AUTHORIZATION_UNAVAILABLE_BODY);
        throw err;
      }
      reply.header("cache-control", "private, no-store");
      return reply.send(await loadSpeechEvidenceProvenance(db, String(ctx.learner.id)));
    },
  );
}
