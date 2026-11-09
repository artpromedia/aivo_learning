import { beforeEach, describe, expect, it, vi } from "vitest";

const transport = vi.hoisted(() => ({ viaService: vi.fn(), viaServiceWrite: vi.fn() }));
vi.mock("../wire/transport", () => transport);

import { atLeastAsStrict, getWholeLearnerPolicy, isWholeLearnerPolicyNotLive, proposeWholeLearnerPolicy } from "../whole-learner-policy";

beforeEach(() => {
  transport.viaService.mockReset();
  transport.viaServiceWrite.mockReset();
});

describe("whole-learner policy client", () => {
  it.each(["SVC_404", "SERVICE_UNCONFIGURED"])("maps %s to not-live, never to an empty policy", async (code) => {
    transport.viaService.mockResolvedValue({ status: "error", error: { code } });
    const r = await getWholeLearnerPolicy();
    expect(isWholeLearnerPolicyNotLive(r)).toBe(true);
  });

  it("keeps an outage of a live service as a retryable error", async () => {
    transport.viaService.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE" } });
    const r = await getWholeLearnerPolicy();
    expect(isWholeLearnerPolicyNotLive(r)).toBe(false);
    expect(r.status).toBe("error");
  });

  it("the fixture fallback resolves to not-live, not fabricated data", async () => {
    transport.viaService.mockImplementation((_s, _p, _a, fallback: () => Promise<unknown>) => fallback());
    expect(isWholeLearnerPolicyNotLive(await getWholeLearnerPolicy())).toBe(true);
  });

  it("sends the step-up token only when present", async () => {
    transport.viaServiceWrite.mockResolvedValue({ status: "success", data: {} });
    const input = { topics: [], crisisProtocol: null, boardPolicyRef: "BP", titleIvFunded: false, dpiaOnFile: false, attestation: true as const };
    await proposeWholeLearnerPolicy(input, "tok");
    expect(transport.viaServiceWrite.mock.calls[0][2].headers).toEqual({ "x-step-up-token": "tok" });
    await proposeWholeLearnerPolicy(input);
    expect(transport.viaServiceWrite.mock.calls[1][2].headers).toBeUndefined();
  });

  it("orders consent modes loosest to strictest", () => {
    expect(atLeastAsStrict("parent_opt_in_written", "notice_opt_out")).toBe(true);
    expect(atLeastAsStrict("notice_opt_out", "parent_opt_in_written")).toBe(false);
  });
});
