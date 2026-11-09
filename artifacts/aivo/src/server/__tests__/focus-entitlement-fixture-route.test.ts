import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  allowed: vi.fn(),
  apply: vi.fn(),
  resolve: vi.fn(),
  audit: vi.fn(),
  db: { select: vi.fn() },
}));

vi.mock("@/server/core/fixture-gate", () => ({ fixtureRequestAllowed: mocks.allowed }));
vi.mock("@/server/services/billing/focusAddons", () => ({ applyFocusAddonLifecycle: mocks.apply }));
vi.mock("@/server/services/focus/entitlement", () => ({ resolveLearnerFocusEntitlement: mocks.resolve }));
vi.mock("@/server/core/audit", () => ({ appendAudit: mocks.audit }));
vi.mock("@/server/db/client", () => ({ getDb: async () => mocks.db }));

async function post(body: unknown) {
  const { POST } = await import("@/app/api/e2e-fixtures/focus-entitlement/route");
  return POST(new Request("http://test.local/api/__test__/focus-entitlement", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
}

describe("focus entitlement fixture route", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.allowed.mockReset();
    mocks.apply.mockReset();
    mocks.resolve.mockReset();
    mocks.audit.mockReset();
    mocks.db.select.mockReset();
  });

  it("returns 404 when the fixture gate is closed", async () => {
    mocks.allowed.mockReturnValue(false);
    const response = await post({ learnerId: "learner-1" });
    expect(response.status).toBe(404);
    expect(mocks.db.select).not.toHaveBeenCalled();
  });

  it("projects and re-reads a granted entitlement", async () => {
    mocks.allowed.mockReturnValue(true);
    mocks.db.select.mockReturnValue({ from: () => ({ where: async () => [{ id: "learner-1", tenantId: "tenant-1" }] }) });
    mocks.apply.mockResolvedValue("applied");
    mocks.resolve.mockResolvedValue({ granted: true, decision: "enterprise_contract", source: "contract", status: "active" });

    const response = await post({ learnerId: "learner-1" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      learnerId: "learner-1",
      granted: true,
      decision: "enterprise_contract",
      source: "contract",
      status: "active",
      applied: "applied",
    });
    expect(mocks.apply).toHaveBeenCalledWith(expect.objectContaining({ select: mocks.db.select }), "tenant-1", expect.objectContaining({
      learnerId: "learner-1",
      addOnId: "focus",
      status: "active",
      origin: "contract",
      externalRef: "e2e-fixture:focus:learner-1",
    }));
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ select: mocks.db.select }), expect.objectContaining({
      action: "e2e_fixture_focus_entitlement",
      resource: "fixture/focus-entitlement",
      details: { origin: "contract", store: "web-local", applied: "applied" },
    }));
  });

  it("delegates repeated calls to the idempotent projector", async () => {
    mocks.allowed.mockReturnValue(true);
    mocks.db.select.mockReturnValue({ from: () => ({ where: async () => [{ id: "learner-1", tenantId: "tenant-1" }] }) });
    mocks.apply.mockResolvedValueOnce("applied").mockResolvedValueOnce("blocked");
    mocks.resolve.mockResolvedValue({ granted: true, decision: "enterprise_contract", source: "contract", status: "active" });

    await post({ learnerId: "learner-1" });
    const second = await post({ learnerId: "learner-1" });
    expect(second.status).toBe(200);
    expect(mocks.apply).toHaveBeenCalledTimes(2);
    expect((await second.json()).granted).toBe(true);
  });
});
