import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("../server", () => ({ svcJsonMeta: vi.fn() }));
import { svcJsonMeta } from "../server";
import {
  readAdjustmentPolicies,
  readSupportViewState,
} from "../d05-dependencies-server";
const source = vi.mocked(svcJsonMeta);
beforeEach(() => vi.resetAllMocks());
describe("D05 dedicated reads", () => {
  it("reads active and unfiltered history without dropping consent fields", async () => {
    const row = {
      id: "s",
      consentId: "c",
      consentBasis: "recorded",
      allowWrites: true,
    };
    source
      .mockResolvedValueOnce({ ok: true, body: { active: row } })
      .mockResolvedValueOnce({ ok: true, body: { sessions: [row] } });
    const result = await readSupportViewState();
    expect(result.active).toMatchObject({ state: "ok", data: row });
    expect(result.history).toMatchObject({ state: "ok", data: [row] });
    expect(source.mock.calls).toEqual([
      ["identity", "/api/impersonation/active"],
      ["identity", "/api/impersonation/history"],
      ["identity", "/api/impersonation/sessions/s/consent"],
    ]);
    expect(result.consents.s.state).toBe("unavailable");
  });
  it("preserves explicit null active and empty history", async () => {
    source
      .mockResolvedValueOnce({ ok: true, body: { active: null } })
      .mockResolvedValueOnce({ ok: true, body: { sessions: [] } });
    const result = await readSupportViewState();
    expect(result.active).toMatchObject({ state: "ok", data: null });
    expect(result.history).toMatchObject({ state: "ok", data: [] });
  });
  it("reads policy versions and proposed-default presence", async () => {
    const policies = [{ version: "v1", status: "draft", proposed_by: "a" }];
    source.mockResolvedValue({
      ok: true,
      body: { policies, proposedDefault: {} },
    });
    expect(await readAdjustmentPolicies()).toMatchObject({
      state: "ok",
      data: { policies, proposedDefaultPresent: true },
    });
    expect(source).toHaveBeenCalledWith(
      "billing",
      "/api/billing/admin/adjustment-policies",
    );
  });
  it("preserves empty policy list without inferring default", async () => {
    source.mockResolvedValue({ ok: true, body: { policies: [] } });
    expect(await readAdjustmentPolicies()).toMatchObject({
      state: "ok",
      data: { policies: [], proposedDefaultPresent: false },
    });
  });
  it.each(["forbidden", "network", "unconfigured"] as const)(
    "preserves %s failures",
    async (reason) => {
      source.mockResolvedValue({ ok: false, reason });
      const state =
        reason === "forbidden" ? "permission_limited" : "unavailable";
      expect(await readAdjustmentPolicies()).toMatchObject({
        state,
        data: null,
      });
      const result = await readSupportViewState();
      expect(result.active).toMatchObject({ state, data: null });
      expect(result.history).toMatchObject({ state, data: null });
    },
  );
  it("bounds unexpected exceptions as unavailable", async () => {
    source.mockRejectedValue(new Error("network"));
    expect(await readAdjustmentPolicies()).toMatchObject({
      state: "unavailable",
      data: null,
    });
    const result = await readSupportViewState();
    expect(result.history.state).toBe("unavailable");
  });
  it.each([
    null,
    {},
    { policies: [{}] },
    { policies: [{ version: "v", status: "active", approved_at: 1 }] },
  ])("rejects malformed policy envelopes", async (body) => {
    source.mockResolvedValue({ ok: true, body });
    expect(await readAdjustmentPolicies()).toMatchObject({
      state: "unavailable",
      data: null,
    });
  });
  it("rejects missing active and malformed session envelopes", async () => {
    source.mockResolvedValue({ ok: true, body: {} });
    const result = await readSupportViewState();
    expect(result.active.state).toBe("unavailable");
    expect(result.history.state).toBe("unavailable");
  });
});
