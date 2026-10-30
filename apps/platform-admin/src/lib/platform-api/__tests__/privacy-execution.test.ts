import { afterEach, describe, expect, it, vi } from "vitest";
import { adaptPrivacyJob, isPrivacyUuid, mutatePrivacyJob, privacyEvidenceEntries, privacyFulfillmentMessage, readPrivacyJob } from "../privacy-execution";

const id = "10000000-0000-4000-8000-000000000001";
const tenant = "20000000-0000-4000-8000-000000000001";
const row = { id, tenant_id: tenant, subject_id: id, operation: "erase", status: "complete", receipt_json: { scope: "declared_classes", coverage: "direct_subject_fields", classesDone: true, externalOwnersPending: ["object-storage"], checkpointDigest: "digest", asOf: "2026-10-01" }, checkpoint_json: { __owners: { storage: { ok: false, counts: { erased: 0 }, error: "offline" } } }, updated_at: "2026-10-02" };
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
afterEach(() => vi.unstubAllGlobals());

describe("privacy execution mapping", () => {
  it("keeps a complete job scoped, missing fullDsarConfirmed false, and owners pending visible", () => {
    expect(adaptPrivacyJob(row)).toMatchObject({ status: "complete", scope: "declared_classes", coverage: "direct_subject_fields", fullDsarConfirmed: false, classesDone: "true", externalOwnersPending: '["object-storage"]', owners: [{ name: "storage", ok: false, error: "offline" }] });
    expect(adaptPrivacyJob({ ...row, receipt_json: { fullDsarConfirmed: true } }).fullDsarConfirmed).toBe(false);
  });
  it("maps a legal hold block without converting it into completion", () => {
    expect(adaptPrivacyJob({ ...row, status: "blocked", reason: "legal_hold" })).toMatchObject({ status: "blocked", legalHold: true, fullDsarConfirmed: false });
  });
  it("does not turn missing owners or receipt into success", () => {
    expect(adaptPrivacyJob({ ...row, receipt_json: null, checkpoint_json: null })).toMatchObject({ owners: [], scope: "Not recorded", externalOwnersPending: "Not recorded", fullDsarConfirmed: false });
  });
  it("rejects malformed jobs and validates both UUID shape and punctuation", () => {
    expect(() => adaptPrivacyJob({})).toThrow("invalid_privacy_job");
    expect(isPrivacyUuid(id)).toBe(true);
    expect(isPrivacyUuid("-".repeat(36))).toBe(false);
    expect(isPrivacyUuid("not-a-job")).toBe(false);
  });
  it("requires explicit boolean full confirmation, not fulfilled status or export cleanup", () => {
    for (const fullDsarConfirmed of [undefined, false, "true"]) {
      const entries = privacyEvidenceEntries([{ exportArtifactsErased: 10, fullDsarConfirmed }], []);
      expect(privacyFulfillmentMessage("fulfilled", entries)).toContain("not full request fulfillment");
    }
    const entries = privacyEvidenceEntries([], [{ detail: { receipt: { scope: "declared_classes", fullDsarConfirmed: true } } }]);
    expect(privacyFulfillmentMessage("fulfilled", entries)).toContain("explicitly confirmed");
    expect(privacyFulfillmentMessage("fulfilling", entries)).toContain("not confirmed");
  });
});

describe("privacy action re-read discipline", () => {
  it("re-reads after success and exposes only the read job, not the action receipt", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(json({ id, status: "complete" })).mockResolvedValueOnce(json({ ...row, status: "partial" }));
    vi.stubGlobal("fetch", fetcher);
    const outcome = await mutatePrivacyJob("run", id, tenant, "step-token");
    expect(outcome.current).toMatchObject({ state: "ok", data: { status: "partial" } });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0][0]).toContain(`/jobs/${id}/run`);
    expect(fetcher.mock.calls[0][1]).toMatchObject({ method: "POST", headers: { "x-step-up-token": "step-token" }, body: JSON.stringify({ tenantId: tenant }) });
    expect(fetcher.mock.calls[1][0]).toContain(`/jobs/${id}?tenantId=${tenant}`);
    expect(outcome.notice).not.toContain("success");
  });
  it("reports uncertain network outcome then re-reads current server state", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error("connection lost")).mockResolvedValueOnce(json({ ...row, status: "running" }));
    vi.stubGlobal("fetch", fetcher);
    const outcome = await mutatePrivacyJob("run", id, tenant);
    expect(outcome.notice).toContain("Outcome unknown");
    expect(outcome.current).toMatchObject({ state: "ok", data: { status: "running" } });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it.each(["privacy_policy_changed", "step_up_required", "privacy_job_not_cancellable"])("re-reads after %s too", async (error) => {
    const fetcher = vi.fn().mockResolvedValueOnce(json({ error }, 409)).mockResolvedValueOnce(json({ ...row, status: "partial" }));
    vi.stubGlobal("fetch", fetcher);
    const outcome = await mutatePrivacyJob("cancel", id, tenant);
    expect(fetcher.mock.calls[0][0]).toContain(`/jobs/${id}/cancel`);
    expect(outcome.result).toMatchObject({ status: "error", error });
    expect(outcome.current.state).toBe("ok");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it("never retains a known job if the post-action read fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ status: "complete" })).mockRejectedValueOnce(new Error("offline")));
    expect((await mutatePrivacyJob("run", id, tenant)).current).toMatchObject({ state: "unavailable" });
  });
  it.each([[403, "permission-limited"], [404, "not-found"], [503, "unavailable"]] as const)("preserves read HTTP %s as %s", async (status, state) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "server_code" }, status)));
    expect(await readPrivacyJob(id, tenant)).toEqual({ state, error: "server_code" });
  });
});
