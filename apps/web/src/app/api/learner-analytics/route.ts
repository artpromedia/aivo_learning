/**
 * POST /api/learner-analytics: first-party learner-safe telemetry intake.
 *
 * Same abuse posture as /api/product-analytics (per-subject rate limit,
 * Content-Length gate BEFORE buffering, byte-cap re-check, SHARED
 * closed-vocabulary validation with TOTAL batch rejection), with one
 * deliberate difference: this route is AUTHENTICATED and learner-self only.
 *
 * IDENTITY MODEL. The wire batch has no learner id, tenant id, session id or
 * device id. The subject is resolved HERE from the authenticated learner
 * session (`actor.id` is the learner row id for a learner session, the same
 * rule `assertCanReadLearner` enforces), exactly as the product-analytics
 * route attaches adult identity server-side. A payload that tries to name its
 * own subject is refused twice over: the strict zod envelope rejects the
 * unknown top-level key, and the shared validator gives the identity-shaped
 * key its own prohibited-key reason code.
 *
 * FAILURE POSTURE. Analytics must never block a learner's session, so the
 * client treats every non-2xx as a silent requeue or drop and this route never
 * 500s over malformed telemetry: an unexpected fault answers 503 and the
 * client retries later.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { fail, getActor, ok } from "@/server/core/http";
import { checkRateLimitPolicy } from "@/server/core/ratelimit";
import { newCorrelationId, recordRequest } from "@/server/core/observability";
import { getDb } from "@/server/db/client";
import { ingestLearnerBatch } from "@/server/services/analytics/learnerAnalytics";
import { resolveLearnerCohort } from "@/server/services/analytics/learnerCohort";
import {
  LEARNER_ANALYTICS_LIMITS,
  LEARNER_ANALYTICS_SCHEMA_VERSION,
  SESSION_DEVICE_CLASSES,
  SESSION_INPUT_METHODS,
  type LearnerAnalyticsBatch,
} from "@/lib/learner-analytics";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Batches per minute per learner. A learner surface batches every 10s. */
const BATCHES_PER_MINUTE = 30;

/**
 * Strict envelope. `.strict()` is the structural half of the identity
 * guarantee: an extra top-level field (learnerId, tenantId, userId, anything)
 * is a 400, not a silently ignored key. The closed NAME and PROP vocabulary is
 * enforced by the shared contract inside `ingestLearnerBatch`, so the two
 * layers stay non-duplicative: zod owns the shape, the shared module owns the
 * vocabulary that web and mobile must agree on.
 */
const eventSchema = z
  .object({
    name: z.string().min(1).max(64),
    at: z.string().min(1).max(40),
    idempotencyKey: z.string().min(8).max(80),
    props: z.record(z.union([z.string(), z.number()])).optional(),
  })
  .strict();

/**
 * Optional session-capability hint. Strict + closed: only deviceClass and
 * inputMethod, only from their enums. This is the ONLY client-provided cohort
 * input, and it carries no identity; the sensitive cohort dimensions are
 * attached server-side from governed data.
 */
const sessionHintSchema = z
  .object({
    deviceClass: z.enum(SESSION_DEVICE_CLASSES).optional(),
    inputMethod: z.enum(SESSION_INPUT_METHODS).optional(),
  })
  .strict();

const batchSchema = z
  .object({
    schemaVersion: z.literal(LEARNER_ANALYTICS_SCHEMA_VERSION),
    surface: z.enum(["web", "mobile"]),
    events: z.array(eventSchema).min(1).max(LEARNER_ANALYTICS_LIMITS.maxEventsPerBatch),
    session: sessionHintSchema.optional(),
  })
  .strict();

export async function POST(req: Request) {
  const correlationId = newCorrelationId();
  const start = performance.now();
  const respond = (res: NextResponse) => {
    recordRequest(res.status, performance.now() - start);
    res.headers.set("x-correlation-id", correlationId);
    return res;
  };
  try {
    // A learner session is required. Unlike the adult funnel there is no
    // anonymous mode here: a row without a learner subject would be
    // meaningless, and accepting one would make the table spoofable.
    const actor = await getActor();
    if (!actor) return respond(fail("UNAUTHENTICATED", "Sign in required", 401));
    if (actor.role !== "learner") {
      return respond(fail("FORBIDDEN", "Learner session required", 403));
    }

    const rl = await checkRateLimitPolicy([
      {
        scope: "user",
        id: actor.id,
        bucket: "learner-analytics",
        limit: BATCHES_PER_MINUTE,
        windowMs: 60_000,
      },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many batches", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return respond(res);
    }

    const declared = Number(req.headers.get("content-length"));
    if (!Number.isFinite(declared) || declared <= 0) {
      return respond(fail("LENGTH_REQUIRED", "Content-Length required", 411));
    }
    if (declared > LEARNER_ANALYTICS_LIMITS.maxBodyBytes) {
      return respond(fail("PAYLOAD_TOO_LARGE", "Batch too large", 413));
    }
    const raw = await req.text();
    if (Buffer.byteLength(raw, "utf8") > LEARNER_ANALYTICS_LIMITS.maxBodyBytes) {
      return respond(fail("PAYLOAD_TOO_LARGE", "Batch too large", 413));
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return respond(fail("BAD_JSON", "Body must be JSON", 400));
    }

    const shape = batchSchema.safeParse(parsed);
    if (!shape.success) {
      // Structural reason codes only: paths and issue codes, never payload
      // content, so a rejection is greppable without becoming a leak.
      const reasons = shape.error.issues
        .slice(0, 10)
        .map((i) => `body_${i.path.join("_") || "root"}_${i.code}`);
      return respond(fail("BAD_BATCH", `rejected: ${reasons.join(",")}`, 400));
    }

    // The RAW payload goes to the ingest, not zod's parsed copy: the shared
    // contract is the vocabulary authority and re-checks strictness itself, so
    // the two layers stay independent rather than one trusting the other.
    const db = await getDb();
    // Cohort dimensions are attached SERVER-side: the sensitive ones (profile,
    // age band, context) from governed data, the coarse capability ones from
    // the validated hint, the locale from the request. The learner cannot
    // assert any of them.
    const requestLocale = (req.headers.get("accept-language") ?? "").split(",")[0]?.trim() || null;
    const sessionHint = (parsed as LearnerAnalyticsBatch).session ?? null;
    const cohort = await resolveLearnerCohort(db, actor.id, actor.tenantId, {
      requestLocale,
      sessionHint,
    });
    const result = await ingestLearnerBatch(
      db,
      parsed,
      { learnerId: actor.id, tenantId: actor.tenantId },
      cohort,
    );
    if (result.rejected) {
      return respond(fail("BAD_BATCH", `rejected: ${result.rejected.slice(0, 10).join(",")}`, 400));
    }
    return respond(ok({ accepted: result.accepted, deduplicated: result.deduplicated }));
  } catch {
    // A telemetry intake that emits error noise of its own is a liability.
    return respond(fail("UNAVAILABLE", "Try later", 503));
  }
}
