import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

import { createTestDb, type Db } from "../db/client";
import * as schema from "../db/schema";
import type { Actor } from "../core/rbac";

const mocks = vi.hoisted(() => ({
  setLearnerPinRemote: vi.fn(),
  getServiceSession: vi.fn(),
  mintServiceToken: vi.fn(),
  appendAudit: vi.fn(),
}));

let db: Db;
let actor: Actor;

vi.mock("@/server/core/http", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/core/http")>();
  return { ...real, authorize: async () => ({ actor }) };
});

vi.mock("@/server/db/client", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/server/db/client")>();
  return { ...real, getDb: async () => db };
});

vi.mock("@/server/core/audit", () => ({ appendAudit: mocks.appendAudit }));

vi.mock("@/lib/services/auth", () => ({
  getServiceSession: mocks.getServiceSession,
  mintServiceToken: mocks.mintServiceToken,
}));

vi.mock("@/lib/auth/learner-pin-remote", () => ({
  setLearnerPinRemote: mocks.setLearnerPinRemote,
}));

const originalIdentityUrl = process.env.IDENTITY_SVC_URL;

async function postPin(learnerId: string, pin = "1234") {
  const { POST } = await import("@/app/api/parent/learners/[learnerId]/pin/route");
  return POST(
    new Request(`http://test.local/api/parent/learners/${learnerId}/pin`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ pin }),
    }),
    { params: Promise.resolve({ learnerId }) },
  );
}

async function seedGuardianLearner() {
  const tenantId = crypto.randomUUID();
  const guardianId = crypto.randomUUID();
  const learnerId = crypto.randomUUID();

  await db.insert(schema.tenants).values({
    id: tenantId,
    name: "PIN Test Family",
    type: "family",
    plan: "family",
  });
  await db.insert(schema.learners).values({
    id: learnerId,
    tenantId,
    firstName: "Mia",
    lastName: "Tester",
    grade: "Grade 3",
    guardianIds: [guardianId],
  });

  actor = { id: guardianId, role: "parent", tenantId };
  return { tenantId, guardianId, learnerId };
}

beforeEach(async () => {
  db = await createTestDb();
  mocks.setLearnerPinRemote.mockReset();
  mocks.getServiceSession.mockReset();
  mocks.mintServiceToken.mockReset();
  mocks.appendAudit.mockReset();
  vi.resetModules();
});

afterEach(() => {
  if (originalIdentityUrl === undefined) delete process.env.IDENTITY_SVC_URL;
  else process.env.IDENTITY_SVC_URL = originalIdentityUrl;
});

describe("learner PIN authoritative-store contract", () => {
  it("fails closed and leaves no local PIN when identity-svc cannot save it", async () => {
    process.env.IDENTITY_SVC_URL = "https://identity.example.test";
    const { learnerId, tenantId, guardianId } = await seedGuardianLearner();
    mocks.getServiceSession.mockResolvedValue({
      userId: guardianId,
      role: "parent",
      tenantId,
      accessToken: "parent-access-token",
    });
    mocks.setLearnerPinRemote.mockResolvedValue({ ok: false, status: 502 });

    const response = await postPin(learnerId);
    expect(response.status).toBe(503);

    const [row] = await db.select().from(schema.learners).where(eq(schema.learners.id, learnerId));
    expect(row.pinHash).toBeNull();
    expect(row.stagePinSetAt).toBeNull();
    expect(mocks.appendAudit).not.toHaveBeenCalled();
  });

  it("records only the profile marker after the authoritative identity write succeeds", async () => {
    process.env.IDENTITY_SVC_URL = "https://identity.example.test";
    const { learnerId, tenantId, guardianId } = await seedGuardianLearner();
    mocks.getServiceSession.mockResolvedValue({
      userId: guardianId,
      role: "parent",
      tenantId,
      accessToken: "parent-access-token",
    });
    mocks.setLearnerPinRemote.mockResolvedValue({ ok: true, status: 200 });

    const response = await postPin(learnerId);
    expect(response.status).toBe(200);

    const [row] = await db.select().from(schema.learners).where(eq(schema.learners.id, learnerId));
    expect(row.pinHash).toBeNull();
    expect(row.stagePinSetAt).toBeInstanceOf(Date);
    expect(mocks.appendAudit).toHaveBeenCalledWith(
      db,
      expect.objectContaining({
        action: "learner_pin_set",
        subjectId: learnerId,
        details: { store: "identity" },
      }),
    );
  });

  it("retries one expired identity token with a freshly minted scoped token", async () => {
    process.env.IDENTITY_SVC_URL = "https://identity.example.test";
    const { learnerId, tenantId, guardianId } = await seedGuardianLearner();
    const session = {
      userId: guardianId,
      role: "parent" as const,
      tenantId,
      accessToken: "expired-parent-token",
    };
    mocks.getServiceSession.mockResolvedValue(session);
    mocks.mintServiceToken.mockResolvedValue("fresh-scoped-token");
    mocks.setLearnerPinRemote
      .mockResolvedValueOnce({ ok: false, status: 401 })
      .mockResolvedValueOnce({ ok: true, status: 200 });

    const response = await postPin(learnerId);
    expect(response.status).toBe(200);
    expect(mocks.mintServiceToken).toHaveBeenCalledWith(session);
    expect(mocks.setLearnerPinRemote).toHaveBeenNthCalledWith(
      1,
      learnerId,
      "1234",
      "expired-parent-token",
      { id: guardianId, role: "parent" },
    );
    expect(mocks.setLearnerPinRemote).toHaveBeenNthCalledWith(
      2,
      learnerId,
      "1234",
      "fresh-scoped-token",
      { id: guardianId, role: "parent" },
    );
  });

  it("uses the local scrypt store only when identity-svc is genuinely unconfigured", async () => {
    delete process.env.IDENTITY_SVC_URL;
    const { learnerId } = await seedGuardianLearner();

    const response = await postPin(learnerId);
    expect(response.status).toBe(200);
    expect(mocks.getServiceSession).not.toHaveBeenCalled();
    expect(mocks.setLearnerPinRemote).not.toHaveBeenCalled();

    const [row] = await db.select().from(schema.learners).where(eq(schema.learners.id, learnerId));
    expect(row.pinHash).toMatch(/^scrypt\$/);
    expect(row.stagePinSetAt).toBeInstanceOf(Date);
    expect(mocks.appendAudit).toHaveBeenCalledWith(
      db,
      expect.objectContaining({ details: { store: "local" } }),
    );
  });
});
