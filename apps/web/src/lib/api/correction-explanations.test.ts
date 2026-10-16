import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCorrectionExplanation } from "./correction-explanations";

describe("getCorrectionExplanation", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the authenticated learning-service read path", async () => {
    const data = {
      incidentId: "incident/1",
      learnerId: "learner 1",
      affected: true,
      status: "closed",
      summary: "A scoring key was corrected.",
      skills: [],
      humanReviewPending: false,
      asOf: "2026-09-10T10:04:00.000Z",
    };
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => data,
    });

    await expect(
      getCorrectionExplanation("incident/1", "learner 1"),
    ).resolves.toEqual({ status: "success", data });
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(
        "/api/bff/learning/api/learning/corrections/incidents/incident%2F1/explanation?learnerId=learner%201",
      ),
      expect.objectContaining({
        headers: expect.objectContaining({
          accept: "application/json",
        }),
      }),
    );
  });

  it("preserves 403 and 404 status codes for the notice states", async () => {
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ error: "Forbidden" }),
    });
    await expect(
      getCorrectionExplanation("incident-1", "learner-1"),
    ).resolves.toMatchObject({ status: "error", error: { code: "SVC_403" } });

    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ error: "Not found" }),
    });
    await expect(
      getCorrectionExplanation("incident-1", "learner-1"),
    ).resolves.toMatchObject({ status: "error", error: { code: "SVC_404" } });
  });
});
