import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  allowed: vi.fn(),
  audit: vi.fn(),
  rows: [] as Array<Record<string, unknown>>,
  deleted: [] as unknown[],
  db: { select: vi.fn(), delete: vi.fn() },
}));

vi.mock("@/server/core/fixture-gate", () => ({ fixtureRequestAllowed: mocks.allowed }));
vi.mock("@/server/core/audit", () => ({ appendAudit: mocks.audit }));
vi.mock("@/server/db/client", () => ({ getDb: async () => mocks.db }));

async function post(body: unknown) {
  const { POST } = await import("@/app/api/e2e-fixtures/learner-remove/route");
  return POST(
    new Request("http://test.local/api/__test__/learner-remove", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("web roster-mirror learner removal fixture route", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.allowed.mockReset().mockReturnValue(true);
    mocks.audit.mockReset();
    mocks.deleted.length = 0;
    mocks.db.select.mockReset().mockImplementation(() => ({ from: () => ({ where: async () => mocks.rows }) }));
    mocks.db.delete.mockReset().mockImplementation(() => ({
      where: async (cond: unknown) => {
        mocks.deleted.push(cond);
      },
    }));
  });

  it("is a 404 when the fixture gate is closed", async () => {
    mocks.allowed.mockReturnValue(false);
    const res = await post({ learnerId: "l-1", nameMarker: "E2E" });
    expect(res.status).toBe(404);
    expect(mocks.db.select).not.toHaveBeenCalled();
  });

  it("removes an E2E-named mirror learner and audits it", async () => {
    mocks.rows = [{ id: "l-1", tenantId: "t-1", firstName: "Ctl598s1", lastName: "E2E" }];
    const res = await post({ learnerId: "l-1", expectedName: "Ctl598s1 E2E", nameMarker: "E2E" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ removed: true, reason: "removed" });
    expect(mocks.deleted).toHaveLength(1);
    expect(mocks.audit).toHaveBeenCalledWith(
      mocks.db,
      expect.objectContaining({
        action: "e2e_fixture_learner_removed",
        subjectId: "l-1",
        details: expect.objectContaining({ reason: "e2e_namespace_convergence" }),
      }),
    );
  });

  it("removes marker-first and per-run legacy debris", async () => {
    for (const [id, firstName, lastName] of [
      ["l-legacy-alpha", "E2E", "Alpha"],
      ["l-legacy-canon", "E2E", "Beta"],
      ["l-legacy-per-run", "Ext123a45", ""],
    ] as const) {
      mocks.rows = [{ id, tenantId: "t-1", firstName, lastName }];
      const storedName = `${firstName} ${lastName}`.trim();
      const res = await post({ learnerId: id, expectedName: storedName, nameMarker: "E2E" });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ removed: true, reason: "removed" });
    }
    expect(mocks.audit).toHaveBeenCalledWith(
      mocks.db,
      expect.objectContaining({
        details: expect.objectContaining({ reason: "e2e_legacy_debris_cleanup" }),
      }),
    );
    expect(mocks.deleted).toHaveLength(3);
  });

  it("refuses a learner outside the namespace, a marker mismatch and a stale name", async () => {
    mocks.rows = [{ id: "l-rose", tenantId: "t-1", firstName: "E2E", lastName: "Rose" }];
    const rose = await post({ learnerId: "l-rose", expectedName: "E2E Rose", nameMarker: "E2E" });
    expect(rose.status).toBe(409);
    expect(await rose.json()).toMatchObject({ reason: "not_in_e2e_namespace" });
    mocks.rows = [{ id: "l-2", tenantId: "t-1", firstName: "Mia", lastName: "Rivera" }];
    const refused = await post({ learnerId: "l-2", nameMarker: "E2E" });
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({
      reason: "not_in_e2e_namespace",
      detail: expect.stringContaining("neither in the E2E namespace nor declared legacy debris"),
    });
    expect((await post({ learnerId: "l-2", nameMarker: "Rivera" })).status).toBe(409);
    mocks.rows = [{ id: "l-1", tenantId: "t-1", firstName: "Ctl598s1", lastName: "E2E" }];
    expect((await post({ learnerId: "l-1", expectedName: "Ctl599s1 E2E", nameMarker: "E2E" })).status).toBe(409);
    expect(mocks.deleted).toHaveLength(0);
  });

  it("treats an absent mirror row as done", async () => {
    mocks.rows = [];
    const res = await post({ learnerId: "l-9", nameMarker: "E2E" });
    expect(await res.json()).toMatchObject({ removed: true, reason: "already_absent" });
    expect(mocks.deleted).toHaveLength(0);
  });
});
