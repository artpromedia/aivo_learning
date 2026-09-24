/**
 * Sprint 7 — internal endpoint admin-svc calls when an operator clicks
 * "Run now" on the Background Jobs page (Task #76). The endpoint is on a
 * service-internal port and doesn't require the PLATFORM_ADMIN JWT — admin-svc
 * vouches for the caller — but we *do* require an internal shared-secret
 * header so a bad-actor pod on the cluster can't poke us into spamming users.
 * The header is compared in constant time, and a missing secret is a 503 —
 * never an unauthenticated pass-through (same contract as admin-svc's route).
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type { SafeCronHandle } from "@aivo/scheduling";
import { runInternalJobSchema } from "./schemas.js";

export const INTERNAL_HEADER = "x-aivo-internal-secret";

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/** Constant-time comparison of the presented header against the secret. */
export function internalSecretMatches(presented: unknown, expected: string): boolean {
  if (typeof presented !== "string" || presented.length === 0) return false;
  return timingSafeEqual(digest(presented), digest(expected));
}

export function registerInternalJobRoutes(
  app: FastifyInstance,
  handles: Record<string, SafeCronHandle>,
) {
  app.post<{ Params: { jobName: string } }>(
    "/internal/jobs/:jobName/run-now",
    { schema: runInternalJobSchema },
    async (req, reply) => {
      // Fail closed: with no configured secret the route refuses every call
      // (it used to skip authentication entirely). Production and staging
      // also refuse to boot without it (src/boot-env.ts); this covers every
      // other environment and any boot path that bypasses the contract.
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
        reply.code(404).send({ error: "unknown_job", jobName: req.params.jobName });
        return;
      }
      const result = await handle.triggerOnce();
      return { ok: true, ran: result.ran, reason: result.reason ?? null };
    },
  );
}
