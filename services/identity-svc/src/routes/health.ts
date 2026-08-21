import { FastifyInstance } from "fastify";
import { composeHealth } from "@aivo/observability";
import { sql } from "drizzle-orm";
import { clerkEnabled } from "../lib/clerk/config.js";
import { clerkSchemaGate } from "../lib/clerk/schema-readiness.js";

/**
 * Sprint 12.7 — health endpoint uses the shared composeHealth helper.
 *
 * /health, /healthz, /api/auth/health — LIVENESS: the database is the only
 * gate (no upstream HTTP dependency blocks user logins). 503 drains the
 * replica.
 *
 * /ready, /api/auth/ready — READINESS: everything liveness checks PLUS the
 * Clerk schema gate. With AUTH_PROVIDER=dual|clerk a pod is not ready until
 * migration 0228_clerk_adult_authentication's objects exist on ITS
 * DATABASE_URL — otherwise the first adult exchange would throw 42P01 into a
 * 500. Readiness (not liveness) so a rollout onto an unmigrated database
 * stalls with the previous ReplicaSet still serving, instead of the new pods
 * crash-looping and taking legacy sign-in down with them. The response body
 * names the missing objects (table/column names only — never data).
 */
export async function registerHealthRoutes(app: FastifyInstance) {
  const dbCheckFor = (db: any) =>
    db
      ? async () => {
          const started = Date.now();
          try {
            await db.execute(sql`SELECT 1`);
            return { ok: true as const, latencyMs: Date.now() - started };
          } catch (err: any) {
            return {
              ok: false as const,
              latencyMs: Date.now() - started,
              error: err?.message ?? String(err),
            };
          }
        }
      : undefined;

  const liveness = async (_req: any, reply: any) => {
    const db = (app as any).db;
    const result = await composeHealth({
      service: "identity-svc",
      db: dbCheckFor(db),
    });
    reply.code(result.status === "healthy" ? 200 : 503).send(result);
  };
  app.get("/health", liveness);
  app.get("/healthz", liveness);
  app.get("/api/auth/health", liveness);

  const readiness = async (_req: any, reply: any) => {
    const db = (app as any).db;
    const result = await composeHealth({
      service: "identity-svc",
      db: dbCheckFor(db),
      downstream:
        clerkEnabled() && db
          ? {
              clerk_schema: async () => {
                const report = await clerkSchemaGate(db);
                return report.ok
                  ? { ok: true, latencyMs: 0 }
                  : {
                      ok: false,
                      latencyMs: 0,
                      error: `missing 0228_clerk_adult_authentication objects: ${report.missing.join(", ")}`,
                    };
              },
            }
          : undefined,
    });
    reply.code(result.status === "healthy" ? 200 : 503).send(result);
  };
  app.get("/ready", readiness);
  app.get("/api/auth/ready", readiness);
}
