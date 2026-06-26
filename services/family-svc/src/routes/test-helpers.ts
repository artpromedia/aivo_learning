/**
 * Test-only seed helpers for family-svc.
 *
 * Registered ONLY when `FAMILY_TEST_MODE=1` and NODE_ENV !== "production" — the
 * handlers never exist in a deploy. Used by the e2e harness to materialize a
 * UUID-keyed parent + learner + plan assignment so a Playwright spec can drive
 * the authenticated care-team journey through web → BFF → family-svc.
 *
 * In e2e, family-svc connects as the RLS-enforced `app_runtime` role, which
 * cannot freely INSERT tenant-scoped rows. When `SEED_DATABASE_URL` is set
 * (point it at the owner role), seeding uses that connection so it bypasses RLS
 * (owner is not FORCE'd); otherwise it falls back to the service db (fine for a
 * local superuser test DB).
 */
import type { FastifyInstance } from "fastify";
import { eq, and } from "drizzle-orm";
import {
  createDb,
  tenants,
  users,
  learners,
  learnerPlanAssignments,
} from "@aivo/db";
import { PLAN_CATALOG_VERSION } from "@aivo/billing-entitlements";

// Stable fixture ids (must match e2e/utils/session.ts TEAM_FIXTURE).
const DEFAULTS = {
  tenantId: "a0000000-0000-4000-8000-000000000001",
  parentId: "a0000000-0000-4000-8000-000000000002",
  learnerUserId: "a0000000-0000-4000-8000-000000000003",
  learnerId: "a0000000-0000-4000-8000-000000000004",
  parentEmail: "e2e-team-parent@test.local",
  learnerName: "E2E Journey Learner",
  planId: "premium",
};

export function registerTestHelperRoutes(app: FastifyInstance): void {
  if (process.env.FAMILY_TEST_MODE !== "1" || process.env.NODE_ENV === "production") {
    return;
  }

  const serviceDb = (app as unknown as { db: ReturnType<typeof createDb> }).db;
  const ownerUrl = process.env.SEED_DATABASE_URL;
  const db = ownerUrl ? createDb(ownerUrl) : serviceDb;

  app.post("/api/__test__/seed-team-fixture", async (request, reply) => {
    const body = (request.body ?? {}) as Partial<typeof DEFAULTS>;
    const f = { ...DEFAULTS, ...body };

    try {
      // tenant
      const [t] = await db.select().from(tenants).where(eq(tenants.id, f.tenantId)).limit(1);
      if (!t) {
        await db
          .insert(tenants)
          .values({ id: f.tenantId, name: `e2e-team-${f.tenantId.slice(0, 8)}`, type: "B2C_FAMILY" } as any)
          .onConflictDoNothing();
      }
      // parent + learner users
      const ensureUser = async (id: string, role: string, email: string, name: string) => {
        const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
        if (!u) {
          await db
            .insert(users)
            .values({ id, tenantId: f.tenantId, name, role, email, emailVerified: true } as any)
            .onConflictDoNothing();
        }
      };
      await ensureUser(f.parentId, "PARENT", f.parentEmail, "E2E Team Parent");
      await ensureUser(f.learnerUserId, "LEARNER", `e2e-team-learner@test.local`, f.learnerName);
      // learner
      const [l] = await db.select().from(learners).where(eq(learners.id, f.learnerId)).limit(1);
      if (!l) {
        await db
          .insert(learners)
          .values({
            id: f.learnerId,
            tenantId: f.tenantId,
            userId: f.learnerUserId,
            parentId: f.parentId,
            name: f.learnerName,
          } as any)
          .onConflictDoNothing();
      }
      // plan assignment (idempotent: only if no active row exists)
      const [pa] = await db
        .select()
        .from(learnerPlanAssignments)
        .where(
          and(
            eq(learnerPlanAssignments.learnerId, f.learnerId),
            eq(learnerPlanAssignments.status, "active"),
          ),
        )
        .limit(1);
      if (!pa) {
        await db
          .insert(learnerPlanAssignments)
          .values({
            learnerId: f.learnerId,
            tenantId: f.tenantId,
            accountOwnerId: f.parentId,
            planId: f.planId,
            planVersion: PLAN_CATALOG_VERSION,
            status: "active",
            sponsorshipType: f.planId === "enterprise" ? "enterprise" : "consumer",
          } as any);
      } else if (pa.planId !== f.planId) {
        await db
          .update(learnerPlanAssignments)
          .set({ planId: f.planId } as any)
          .where(eq(learnerPlanAssignments.id, pa.id));
      }

      return reply.code(200).send({
        seeded: true,
        tenantId: f.tenantId,
        parentId: f.parentId,
        learnerId: f.learnerId,
        planId: f.planId,
      });
    } catch (err: any) {
      app.log.error({ err: err?.message }, "seed-team-fixture failed");
      return reply.code(500).send({ error: err?.message ?? "seed failed" });
    }
  });
}
