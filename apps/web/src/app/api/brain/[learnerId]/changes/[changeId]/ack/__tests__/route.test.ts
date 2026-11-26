import { describe, expect, it, vi, beforeEach } from "vitest";

const authorizeMock = vi.fn();
const assertCanReadLearnerMock = vi.fn();
const deriveBrainProfileChangesMock = vi.fn();
const appendAuditMock = vi.fn();

vi.mock("@/server/core/http", async (orig) => {
  const actual = await orig<typeof import("@/server/core/http")>();
  return { ...actual, authorize: (...args: unknown[]) => authorizeMock(...args) };
});
vi.mock("@/server/db/client", () => ({ getDb: async () => ({}) }));
vi.mock("@/server/core/scope", () => ({
  assertCanReadLearner: (...args: unknown[]) => assertCanReadLearnerMock(...args),
}));
vi.mock("@/server/services/brain/changeFeed", () => ({
  deriveBrainProfileChanges: (...args: unknown[]) => deriveBrainProfileChangesMock(...args),
}));
vi.mock("@/server/core/audit", () => ({
  appendAudit: (...args: unknown[]) => appendAuditMock(...args),
}));

import { POST } from "../route";

describe("CMP6: POST /api/brain/[learnerId]/changes/[changeId]/ack", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authorizeMock.mockResolvedValue({ actor: { id: "parent-1", role: "parent", tenantId: "tenant-1" } });
    assertCanReadLearnerMock.mockResolvedValue(true);
    appendAuditMock.mockResolvedValue(undefined);
  });

  it("persists an audited acknowledgement and returns 200 with ackedAt instead of 501", async () => {
    deriveBrainProfileChangesMock.mockResolvedValue([
      {
        id: "chg-1",
        learnerId: "learner-1",
        kind: "recommendation",
        fields: ["readingLevel"],
        summary: "Structural change",
        source: "baseline_reclone",
        requiresAck: true,
        createdAt: "2026-11-26T00:00:00.000Z",
        revision: 2,
      },
    ]);
    const res = await POST(new Request("http://localhost/api/brain/learner-1/changes/chg-1/ack", { method: "POST" }), {
      params: Promise.resolve({ learnerId: "learner-1", changeId: "chg-1" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("success");
    expect(body.data.id).toBe("chg-1");
    expect(typeof body.data.ackedAt).toBe("string");
    expect(appendAuditMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        action: "ack_brain_profile_change",
        resource: "brain/learner-1/changes/chg-1",
        subjectId: "learner-1",
      }),
    );
  });

  it("returns 409 for non-structural changes", async () => {
    deriveBrainProfileChangesMock.mockResolvedValue([
      { id: "chg-2", learnerId: "learner-1", requiresAck: false },
    ]);
    const res = await POST(new Request("http://localhost/api/brain/learner-1/changes/chg-2/ack", { method: "POST" }), {
      params: Promise.resolve({ learnerId: "learner-1", changeId: "chg-2" }),
    });
    expect(res.status).toBe(409);
  });
});
