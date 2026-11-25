/**
 * Sprint 7 — internal endpoint admin-svc itself uses to fire its own jobs
 * out-of-band when the operator clicks "Run now" on the Background Jobs page.
 * Routes are scoped to `/internal/*` and protected by AIVO_INTERNAL_SECRET so
 * only admin-svc can call its peer services.
 *
 * Fail closed (g5): the route used to skip authentication entirely when
 * AIVO_INTERNAL_SECRET was unset, so any caller that could reach the pod
 * could fire admin jobs. It now refuses every call without a configured
 * secret (503 internal_secret_unconfigured) and every call whose
 * `x-aivo-internal-secret` does not match it (401), compared in constant
 * time. Production and staging additionally refuse to BOOT without the
 * secret (src/boot-env.ts); this check covers every other environment.
 *
 * The response states what the tick actually did: `ran` plus the scheduler's
 * reason (`not-leader`, `stopped`, `lock-lost`), never a bare success.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { SafeCronHandle } from "@aivo/scheduling";
import { internalJobsByJobNameRunNowSchema } from "./schemas.js";
import { requireInternalServicePolicy } from "../lib/owner-route-policy.js";

export const INTERNAL_HEADER = "x-aivo-internal-secret";

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Constant-time comparison of the presented header against the secret. */
export function internalSecretMatches(presented: unknown, expected: string): boolean {
  if (typeof presented !== "string" || presented.length === 0) return false;
  return timingSafeEqual(digest(presented), digest(expected));
}

export function registerAdminInternalJobRoutes(
  app: FastifyInstance,
  handles: Record<string, SafeCronHandle>,
) {
  app.post<{ Params: { jobName: string } }>(
    "/internal/jobs/:jobName/run-now",
    { schema: internalJobsByJobNameRunNowSchema, preHandler: requireInternalServicePolicy },
    async (req, reply) => {
      const expected = process.env.AIVO_INTERNAL_SECRET;
      if (!expected) {
        reply.code(503).send({ error: "internal_secret_unconfigured" });
        return;
      }
      if (!internalSecretMatches(req.headers[INTERNAL_HEADER], expected)) {
        reply.code(401).send({ error: "internal_secret_required" });
        return;
      }
      const handle = handles[req.params.jobName];
      if (!handle) {
        reply.code(404).send({ error: "unknown_job" });
        return;
      }
      const result = await handle.triggerOnce();
      return {
        ok: true,
        ran: result.ran,
        reason: result.reason ?? null,
        outcome: result.outcome ?? null,
      };
    },
  );
}
