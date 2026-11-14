import { test, expect } from "@playwright/test";
import {
  authHeaders,
  expectOk,
  LEARNER_ID,
  TENANT_B,
  TENANT_B_ACTORS,
  tenantAuthHeaders,
} from "../utils/session";
import { ensureTenantBLearner } from "../utils/tenant-b";

/**
 * Cross-tenant isolation, asserted end-to-end over HTTP (gap B of the
 * blocking-evidence assessment: every other spec's actors resolve to the single
 * seeded demo tenant, so green CI never proved one tenant cannot read
 * another's data — the isolation was only unit-tested in
 * apps/web/src/server/__tests__/security.test.ts).
 *
 * Setup: a REAL second-tenant learner is created through the app's own
 * guarded write path (utils/tenant-b.ts). Then, over four representative
 * surfaces used by the existing specs — learner progress (BKT), learner work
 * surfaces, the living IEP, and the admin device fleet — this spec proves:
 *
 *   - a tenant-demo actor (parent / teacher / district admin) reading the
 *     tenant-b learner is DENIED (403 FORBIDDEN envelope / null record);
 *   - vice versa: tenant-b actors (including tenant-b's district admin, who is
 *     tenant-WIDE but must not be tenant-CROSSING) cannot read the seeded demo
 *     learner (liam);
 *   - admin list views are tenant-partitioned (tenant-b's fleet shows none of
 *     the demo tenant's seeded devices);
 *   - positive controls on both sides, so the denials cannot be route breakage.
 *
 * Serial: later tests read `tenantBLearnerId` produced by the first one.
 */
test.describe.configure({ mode: "serial" });

test.describe("cross-tenant isolation (tenant-demo ↔ tenant-b)", () => {
  let tenantBLearnerId: string;

  const tbParent = tenantAuthHeaders("parent", TENANT_B_ACTORS.parent, TENANT_B);
  const tbAdmin = tenantAuthHeaders("district_admin", TENANT_B_ACTORS.district_admin, TENANT_B);
  const tbTeacher = tenantAuthHeaders("teacher", TENANT_B_ACTORS.teacher, TENANT_B);

  test("tenant-b parent creates and reads their own learner (positive control)", async ({
    request,
  }) => {
    tenantBLearnerId = await ensureTenantBLearner(request);
    expect(tenantBLearnerId).toBeTruthy();
    // The demo learner ids are short strings ("liam"); this is a distinct record.
    expect(tenantBLearnerId).not.toBe(LEARNER_ID);

    // In-tenant reads succeed for the guardian: BKT (empty — no CBM yet) …
    const bkt = await request.get(`/api/progress/${tenantBLearnerId}/bkt`, { headers: tbParent });
    const bktData = await expectOk<unknown[]>(bkt);
    expect(Array.isArray(bktData)).toBe(true);
    // … and the learner work-surface config resolves to real content.
    const surfaces = await request.get(`/api/learn/surfaces/${tenantBLearnerId}`, {
      headers: tbParent,
    });
    const surfaceData = await expectOk<{
      state: "ready" | "unavailable";
      task?: { taskId: unknown };
      attemptId?: unknown;
      problem?: unknown;
      reason?: unknown;
      inputMethods: unknown;
    }>(surfaces);
    expect(["ready", "unavailable"]).toContain(surfaceData.state);
    expect(surfaceData.inputMethods).toBeTruthy();
    if (surfaceData.state === "ready") {
      expect(surfaceData.task?.taskId).toBeTruthy();
      expect(surfaceData.attemptId).toBeTruthy();
      expect(surfaceData.problem).toBeTruthy();
    } else {
      expect(surfaceData.reason).toBeTruthy();
    }
  });

  test("tenant-demo actors cannot read the tenant-b learner (403 across roles)", async ({
    request,
  }) => {
    // Same role, wrong tenant: the demo parent holds progress:read but liam's
    // guardian must not resolve another tenant's child.
    const asParent = await request.get(`/api/progress/${tenantBLearnerId}/bkt`, {
      headers: authHeaders("parent"),
    });
    expect(asParent.status()).toBe(403);
    expect(((await asParent.json()) as { error: { code: string } }).error.code).toBe("FORBIDDEN");

    // The demo district admin is tenant-WIDE by design — but not tenant-CROSSING.
    const asAdmin = await request.get(`/api/progress/${tenantBLearnerId}/bkt`, {
      headers: authHeaders("district_admin"),
    });
    expect(asAdmin.status()).toBe(403);

    const asAdminSurfaces = await request.get(`/api/learn/surfaces/${tenantBLearnerId}`, {
      headers: authHeaders("district_admin"),
    });
    expect(asAdminSurfaces.status()).toBe(403);

    const asTeacher = await request.get(`/api/learn/surfaces/${tenantBLearnerId}`, {
      headers: authHeaders("teacher"),
    });
    expect(asTeacher.status()).toBe(403);
  });

  test("tenant-b actors cannot read the demo tenant's learner (vice versa)", async ({
    request,
  }) => {
    const asTbParent = await request.get(`/api/progress/${LEARNER_ID}/bkt`, { headers: tbParent });
    expect(asTbParent.status()).toBe(403);
    expect(((await asTbParent.json()) as { error: { code: string } }).error.code).toBe("FORBIDDEN");

    const asTbAdmin = await request.get(`/api/learn/surfaces/${LEARNER_ID}`, { headers: tbAdmin });
    expect(asTbAdmin.status()).toBe(403);

    const asTbTeacher = await request.get(`/api/learn/surfaces/${LEARNER_ID}`, {
      headers: tbTeacher,
    });
    expect(asTbTeacher.status()).toBe(403);
  });

  test("the living IEP never crosses the tenant boundary (null for tenant-b, real for its own tenant)", async ({
    request,
  }) => {
    // Positive control first: liam's IEP is seeded and non-null for HIS tenant's admin.
    const own = await request.get(`/api/iep/${LEARNER_ID}`, {
      headers: authHeaders("district_admin"),
    });
    const ownIep = await expectOk<{ goals?: unknown[] } | null>(own);
    expect(ownIep, "seeded IEP must resolve for the demo tenant's admin").toBeTruthy();

    // Same request from tenant-b's admin: the record must simply not exist for
    // them (the IEP service resolves learners inside the ACTOR's tenant only).
    const foreign = await request.get(`/api/iep/${LEARNER_ID}`, { headers: tbAdmin });
    const foreignIep = await expectOk<unknown>(foreign);
    expect(foreignIep, "liam's IEP must be invisible to another tenant's admin").toBeNull();
  });

  test("admin views are tenant-partitioned: tenant-b's device fleet shows none of the demo tenant's devices", async ({
    request,
  }) => {
    // Positive control: the demo tenant admin sees the seeded fleet.
    const demo = await request.get("/api/devices", { headers: authHeaders("district_admin") });
    const demoFleet = await expectOk<{ devices: Array<{ serial: string }> }>(demo);
    expect(demoFleet.devices.length).toBeGreaterThan(0);

    // tenant-b's admin holds the SAME permission (device:manage) but their
    // fleet view must be empty — none of the demo tenant's rows may bleed.
    const tb = await request.get("/api/devices", { headers: tbAdmin });
    const tbFleet = await expectOk<{ devices: Array<{ serial: string }> }>(tb);
    expect(tbFleet.devices).toEqual([]);
  });
});
