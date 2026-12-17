import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getLearnerExperienceV2Enabled,
  getLearnerStageConfig,
  getLearnerStageEnabled,
} from "./learner-stage";

afterEach(() => vi.unstubAllGlobals());

describe("D7-B1 learner stage-config bootstrap client (fail-closed)", () => {
  it("reads both learnerStageV1 and learnerExperienceV2 with cache: no-store", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ learnerStageV1: true, learnerExperienceV2: true }), { status: 200 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    expect(await getLearnerStageConfig()).toEqual({
      learnerStageV1: true,
      learnerExperienceV2: true,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/learner/stage-config",
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("fails closed to false on off flag, missing field, non-200 HTTP, or network error", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ learnerStageV1: true }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ learnerStageV1: true, learnerExperienceV2: false }), { status: 200 }))
      .mockResolvedValueOnce(new Response("error", { status: 500 }))
      .mockRejectedValueOnce(new Error("offline"));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getLearnerStageConfig()).toEqual({ learnerStageV1: true, learnerExperienceV2: false });
    expect(await getLearnerExperienceV2Enabled()).toBe(false);
    expect(await getLearnerExperienceV2Enabled()).toBe(false);
    expect(await getLearnerStageEnabled()).toBe(false);
  });
});
