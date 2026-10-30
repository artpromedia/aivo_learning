import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("../server", () => ({ svcJsonMeta: vi.fn() }));
import { svcJsonMeta } from "../server";
import { readComplianceEvidenceSource } from "../compliance-evidence-server";

const fetchSource = vi.mocked(svcJsonMeta);
beforeEach(() => vi.clearAllMocks());
describe("compliance evidence source", () => {
  it("preserves the wire controls without met adaptation", async () => {
    const controls = [
      {
        id: "https-ingress",
        label: "TLS",
        status: "pass",
        evidenceState: "configured",
        lastCheckedAt: "2026-10-01T00:00:00Z",
      },
    ];
    fetchSource.mockResolvedValue({
      ok: true,
      body: { controls, generatedAt: "2026-10-01T00:00:00Z" },
    });
    expect(await readComplianceEvidenceSource()).toMatchObject({
      state: "ok",
      data: controls,
      sourceAsOf: "2026-10-01T00:00:00Z",
    });
    expect(fetchSource).toHaveBeenCalledWith(
      "admin",
      "/api/admin-svc/compliance/controls",
    );
  });
  it("preserves genuine empty responses", async () => {
    fetchSource.mockResolvedValue({ ok: true, body: { controls: [] } });
    expect(await readComplianceEvidenceSource()).toMatchObject({
      state: "empty",
      data: [],
    });
  });
  it("normalizes missing and malformed evidenceState to unknown without dropping either MFA control", async () => {
    for (const evidenceState of [undefined, "invalid", null, {}, 42]) {
      fetchSource.mockResolvedValue({
        ok: true,
        body: {
          controls: [
            {
              id: "mfa-adoption",
              label: "Internal operators",
              status: "pass",
              evidenceState,
            },
            {
              id: "mfa-adoption-customer-admins",
              label: "Customer administrators",
              status: "pass",
              evidenceState: "verified",
            },
          ],
        },
      });
      const result = await readComplianceEvidenceSource();
      expect(
        result.data?.map((control) => [control.id, control.evidenceState]),
      ).toEqual([
        ["mfa-adoption", "unknown"],
        ["mfa-adoption-customer-admins", "verified"],
      ]);
    }
  });
  it.each([
    null,
    {},
    { controls: [{}] },
    { controls: [{ id: "x", label: "X", status: "pass", evidence: {} }] },
  ])("rejects malformed responses", async (body) => {
    fetchSource.mockResolvedValue({ ok: true, body });
    expect(await readComplianceEvidenceSource()).toMatchObject({
      state: "unavailable",
      data: null,
      reasonCode: "invalid_response",
    });
  });
  it("preserves backend refusal as permission-limited", async () => {
    fetchSource.mockResolvedValue({
      ok: false,
      reason: "forbidden",
      status: 403,
    });
    expect(await readComplianceEvidenceSource()).toMatchObject({
      state: "permission_limited",
      data: null,
    });
  });
  it("does not turn network failure into empty data", async () => {
    fetchSource.mockResolvedValue({ ok: false, reason: "network" });
    expect(await readComplianceEvidenceSource()).toMatchObject({
      state: "unavailable",
      data: null,
    });
  });
});
