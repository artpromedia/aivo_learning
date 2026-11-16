import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  allowed: vi.fn(),
  actor: vi.fn(),
  canRead: vi.fn(),
  writeSession: vi.fn(),
  audit: vi.fn(),
  selectRows: [] as Array<{ id: string; schemaVersion?: string; tenantId?: string; firstName?: string }>,
  deletedRows: [] as Array<{ id: string }>,
}));

const dbMock = {
  select: vi.fn(() => ({
    from: () => ({
      where: () => {
        const res = Promise.resolve(mocks.selectRows);
        (res as any).limit = async () => mocks.selectRows;
        return res;
      },
    }),
  })),
  delete: vi.fn(() => ({
    where: () => ({
      returning: async () => mocks.deletedRows,
    }),
  })),
};

vi.mock("@/server/core/fixture-gate", () => ({ fixtureRequestAllowed: mocks.allowed }));
vi.mock("@/server/core/http", () => ({ getActor: mocks.actor }));
vi.mock("@/server/core/scope", () => ({ assertCanReadLearner: mocks.canRead }));
vi.mock("@/lib/auth/session", () => ({ writeSession: mocks.writeSession }));
vi.mock("@/server/core/audit", () => ({ appendAudit: mocks.audit }));
vi.mock("@/server/db/client", () => ({ getDb: async () => dbMock }));

async function get(keyPrefix: string) {
  const { GET } = await import("@/app/api/e2e-fixtures/analytics-probe/route");
  return GET(
    new Request(
      `http://test.local/api/__test__/analytics-probe?keyPrefix=${encodeURIComponent(keyPrefix)}`,
      { method: "GET" },
    ),
  );
}

async function post(body: unknown) {
  const { POST } = await import("@/app/api/e2e-fixtures/analytics-probe/route");
  return POST(
    new Request("http://test.local/api/__test__/analytics-probe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

describe("analytics probe fixture route", () => {
  beforeEach(() => {
    vi.resetModules();
    mocks.allowed.mockReset();
    mocks.actor.mockReset();
    mocks.canRead.mockReset();
    mocks.writeSession.mockReset();
    mocks.audit.mockReset();
    mocks.selectRows = [];
    mocks.deletedRows = [];
    dbMock.select.mockClear();
    dbMock.delete.mockClear();
  });

  it("returns 404 when the fixture gate is closed", async () => {
    mocks.allowed.mockReturnValue(false);
    const getRes = await get("probe-analytics-12345678");
    const postRes = await post({ action: "cleanup", keyPrefix: "probe-analytics-12345678" });
    expect(getRes.status).toBe(404);
    expect(postRes.status).toBe(404);
    expect(dbMock.select).not.toHaveBeenCalled();
  });

  it("rejects unsafe or unprefixed keyPrefix queries with 422", async () => {
    mocks.allowed.mockReturnValue(true);
    const res = await get("any_prefix_%");
    expect(res.status).toBe(422);
    expect(dbMock.select).not.toHaveBeenCalled();
  });

  it("returns matched count and distinct schemaVersions without PII", async () => {
    mocks.allowed.mockReturnValue(true);
    mocks.selectRows = [{ id: "evt-1", schemaVersion: "1" }];
    const res = await get("probe-analytics-abcd1234");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      service: "web",
      sha: null,
      schemaVersion: 1,
      keyPrefix: "probe-analytics-abcd1234",
      matchedRows: 1,
      distinctSchemaVersions: ["1"],
    });
  });

  it("requires an authorized parent session before issuing a learner probe session", async () => {
    mocks.allowed.mockReturnValue(true);
    mocks.actor.mockResolvedValue(null);
    const unauth = await post({ action: "learner_session", learnerId: "learner-1" });
    expect(unauth.status).toBe(401);

    mocks.actor.mockResolvedValue({ id: "parent-1", role: "parent", tenantId: "tenant-1" });
    mocks.selectRows = [{ id: "learner-1", tenantId: "tenant-1", firstName: "Probe" }];
    mocks.canRead.mockResolvedValue(false);
    const forbidden = await post({ action: "learner_session", learnerId: "learner-1" });
    expect(forbidden.status).toBe(403);
    expect(mocks.writeSession).not.toHaveBeenCalled();
  });

  it("writes a learner session cookie and supports scoped cleanup", async () => {
    mocks.allowed.mockReturnValue(true);
    mocks.actor.mockResolvedValue({ id: "parent-1", role: "parent", tenantId: "tenant-1" });
    mocks.selectRows = [{ id: "learner-1", tenantId: "tenant-1", firstName: "Probe" }];
    mocks.canRead.mockResolvedValue(true);

    const sessRes = await post({ action: "learner_session", learnerId: "learner-1" });
    expect(sessRes.status).toBe(200);
    expect(mocks.writeSession).toHaveBeenCalledWith({
      userId: "learner-1",
      role: "learner",
      tenantId: "tenant-1",
      name: "Probe",
    });

    mocks.deletedRows = [{ id: "evt-1" }];
    const cleanRes = await post({ action: "cleanup", keyPrefix: "probe-analytics-abcd1234" });
    expect(cleanRes.status).toBe(200);
    expect(await cleanRes.json()).toEqual({ ok: true, deleted: 1 });
  });
});
