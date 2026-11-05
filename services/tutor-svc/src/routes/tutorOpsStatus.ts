/**
 * Operator-facing tutor status reads (B02.10 + B09 handoff):
 *
 *   GET /api/tutors/coverage-matrix
 *     The tutor × subject × K-12 coverage matrix computed from the SAME
 *     candidate resolver the planner uses (published CMS catalog included),
 *     so the admin coverage register and the planner can never disagree
 *     about a cell. Unsupported cells are rows, never omissions. Cached
 *     briefly — it walks every cell against the catalog.
 *
 *   GET /api/tutors/certification-state
 *     The DEPLOYED build's agentic certification evidence, from the same
 *     authorities the runtime enforces: the rollout flag, the sha-verified
 *     scorecard evidence gate (agenticGate) and the persisted per-tutor
 *     lifecycle rows. It reports what THIS build can prove; the
 *     per-candidate CI stage and evidence-bucket URL live on the
 *     agent-certification workflow run, and this endpoint says so instead
 *     of inventing them. Generic CI success can never appear here as
 *     certification.
 *
 * Auth: a NAMED internal service caller (the BFF applies its own capability
 * gate in front), or a platform operator whose canonical capabilities
 * include `ai.read` (decided by decidePlatformCapability — permission bags
 * and impersonation refusals included).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { decidePlatformCapability, verifyJWT } from "@aivo/security";
import { computeTutorCoverageMatrix, type CoverageMatrix } from "../lib/coverageMatrix.js";
import {
  resolveAgenticAvailability,
  tutorAgenticModeFlagOn,
} from "../agent/agentic-availability.js";
import { listTutorLifecyclesDetailed } from "../agent/tutor-lifecycle.js";
import { isServiceCaller } from "../lib/scope.js";
import { BEARER_AUDIENCE } from "../lib/bearer-audience.js";

async function requireOperatorOrNamedService(
  req: FastifyRequest,
  reply: FastifyReply,
): Promise<boolean> {
  if (isServiceCaller(req)) {
    const auth = (req as { auth?: { serviceName?: string } }).auth ?? {};
    const header = req.headers["x-internal-service"];
    const serviceName =
      (typeof auth.serviceName === "string" && auth.serviceName.trim()) ||
      (typeof header === "string" && header.trim());
    if (serviceName) return true;
    reply.code(403).send({ error: "named service caller required" });
    return false;
  }
  const bearer = req.headers.authorization;
  if (!bearer?.startsWith("Bearer ")) {
    reply.code(401).send({ error: "missing_bearer_token" });
    return false;
  }
  let claims: Record<string, unknown>;
  try {
    claims = (await verifyJWT(bearer.slice(7), { audience: BEARER_AUDIENCE })) as Record<string, unknown>;
  } catch {
    reply.code(401).send({ error: "invalid_token" });
    return false;
  }
  const decision = decidePlatformCapability(claims as never, "ai.read");
  if (!decision.allowed) {
    reply.code(403).send({
      error: "forbidden",
      required_capability: "ai.read",
      reason: decision.reason,
    });
    return false;
  }
  return true;
}

const COVERAGE_CACHE_MS = 5 * 60_000;
let coverageCache: { at: number; matrix: CoverageMatrix } | null = null;

/** Test hook. */
export function _resetCoverageMatrixCacheForTest(): void {
  coverageCache = null;
}

export function registerTutorOpsStatusRoutes(app: FastifyInstance, db: any): void {
  app.get("/api/tutors/coverage-matrix", async (req, reply) => {
    if (!(await requireOperatorOrNamedService(req, reply))) return;
    const now = Date.now();
    if (!coverageCache || now - coverageCache.at > COVERAGE_CACHE_MS) {
      coverageCache = { at: now, matrix: await computeTutorCoverageMatrix(db) };
    }
    return coverageCache.matrix;
  });

  app.get("/api/tutors/certification-state", async (req, reply) => {
    if (!(await requireOperatorOrNamedService(req, reply))) return;
    const availability = resolveAgenticAvailability();
    // P1 (BR05): a failed lifecycle lookup is a typed, retryable outage —
    // never an empty-success "no lifecycles".
    const lifecyclesRead = await listTutorLifecyclesDetailed(db);
    if (lifecyclesRead.state === "unavailable") {
      return reply.code(503).send({
        error: "the tutor lifecycle authority could not be read",
        code: "temporarily_unavailable",
        retryable: true,
      });
    }
    return {
      state: availability.available ? "certified_for_agentic" : "blocked",
      rolloutFlagOn: tutorAgenticModeFlagOn(),
      gate: {
        enabled: availability.gate?.enabled ?? false,
        reason: availability.reason,
        scorecardSha: availability.gate?.scorecardSha ?? null,
        generatedAt: availability.gate?.generatedAt ?? null,
      },
      lifecycles: lifecyclesRead.rows.map((row) => ({
        tutorKey: row.tutorKey,
        stage: row.stage,
        rolloutPercent: row.rolloutPercent,
        recertRequired: row.recertRequired,
        reason: row.reason,
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
      })),
      authority:
        "deployed scorecard evidence gate (agenticGate) + persisted tutor lifecycle rows. " +
        "Per-candidate CI stage and the evidence-bucket URL live on the agent-certification " +
        "workflow run for the exact image digests; this endpoint never maps generic CI " +
        "success to certification.",
      asOf: new Date().toISOString(),
    };
  });
}
