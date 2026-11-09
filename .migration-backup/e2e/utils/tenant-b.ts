import type { APIRequestContext } from "@playwright/test";
import { TENANT_B, TENANT_B_ACTORS, tenantAuthHeaders } from "./session";

/**
 * Runtime seed for the second tenant (tenant-b).
 *
 * The PGlite seed (apps/web/src/server/db/seed.ts) creates ONLY the demo
 * tenant, and this standalone suite may not modify apps/*. So tenant-b is
 * seeded through the app's own authorized write path instead: a minted
 * tenant-b parent calls `POST /api/parent/learners`, which persists a learner
 * scoped to `actor.tenantId` ("tenant-b") with `guardianIds: [parent]` — a
 * REAL row created by the same route production uses, not fixture injection.
 *
 * Idempotent: the parent's roster is checked first (`GET /api/parent/learners`
 * is guardian- and tenant-scoped), so re-runs against a persisted local PGlite
 * reuse the existing learner. The family plan caps a guardian at one learner,
 * which is all the isolation specs need.
 */
export async function ensureTenantBLearner(api: APIRequestContext): Promise<string> {
  const headers = tenantAuthHeaders("parent", TENANT_B_ACTORS.parent, TENANT_B);

  const roster = await api.get("/api/parent/learners", { headers });
  if (roster.status() === 200) {
    const body = (await roster.json()) as { status: string; data?: Array<{ id: string }> };
    if (body.status === "success" && Array.isArray(body.data) && body.data.length > 0) {
      return body.data[0].id;
    }
  }

  const created = await api.post("/api/parent/learners", {
    // FX05: the create takes the exact enrolled grade (PreK, K or 1-12), and
    // the canonical path requires an operation reference per submission.
    headers: { ...headers, "idempotency-key": `e2e-tenant-b-seed-${Date.now()}` },
    data: { firstName: "Bea", lastName: "Ortiz", grade: "4" },
  });
  const body = (await created.json()) as { status: string; data?: { id?: string } };
  if (created.status() !== 200 || body.status !== "success" || !body.data?.id) {
    throw new Error(
      `could not seed the tenant-b learner: ${created.status()} ${JSON.stringify(body)}`,
    );
  }
  return body.data.id;
}
