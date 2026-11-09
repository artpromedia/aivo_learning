/**
 * My Learning Setup transport (design handoff D4).
 *
 * The locks:
 *  1. THE TWO 403s ARE DIFFERENT ANSWERS. `adult_approval_required` means a
 *     support an adult set, and routes to the ask-an-adult flow; `Forbidden`
 *     means this is not the learner's profile at all. Branching on the status
 *     alone would offer a child an adult-approval path for somebody else's
 *     settings, so the classifier branches on the error string.
 *  2. A READ THAT SAYS "nothing stored" IS NOT AN ERROR, and is not defaults
 *     either: `prefs: null` travels through unchanged so the caller can tell
 *     the two apart.
 *  3. Every call goes to the documented BFF path FIRST. A wrong path 404s
 *     silently and would look exactly like "this learner has no preferences".
 *  4. The stored profile is DUAL transport (F-10): on the documented
 *     setup-degrade codes only, the in-process mirror answers the same
 *     contract; a real decline (the two 403s, a 400) is never retried
 *     locally, because a decline from one tree is a decline.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { ACCESSIBILITY_DEFAULTS } from "@aivo/accessibility-contract";
import {
  cancelAccommodationRequest,
  classifyPreferenceWriteFailure,
  createAccommodationRequest,
  getLearnerPreferences,
  isRemovableSupportField,
  listAccommodationRequests,
  saveLearnerPreferences,
} from "./learner-preferences";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function respondWith(body: unknown, status = 200) {
  fetchMock.mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

const lastCall = () => fetchMock.mock.calls[0] as [string, RequestInit];

describe("stored preferences", () => {
  it("reads through the assessment BFF path", async () => {
    respondWith({ prefs: ACCESSIBILITY_DEFAULTS });
    const res = await getLearnerPreferences("learner-1");

    expect(res.status).toBe("success");
    expect(lastCall()[0]).toBe(
      "/api/bff/assessment/api/assessments/accessibility-preferences/learner-1",
    );
  });

  it("passes 'nothing stored' through as null instead of inventing defaults", async () => {
    respondWith({ prefs: null });
    const res = await getLearnerPreferences("learner-1");
    expect(res.status).toBe("success");
    expect(res.data?.prefs).toBeNull();
  });

  it("writes a partial patch with the learner id in the body", async () => {
    respondWith({ status: "updated", learnerId: "learner-1", prefs: ACCESSIBILITY_DEFAULTS });
    await saveLearnerPreferences("learner-1", { largeText: true });

    const [url, init] = lastCall();
    expect(url).toBe("/api/bff/assessment/api/assessments/accessibility-preferences");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ learnerId: "learner-1", largeText: true });
  });

  it("surfaces a floor refusal as an error, never as a partial success", async () => {
    respondWith({ error: "adult_approval_required", fields: ["readAloud"] }, 403);
    const res = await saveLearnerPreferences("learner-1", { readAloud: false });

    expect(res.status).toBe("error");
    expect(classifyPreferenceWriteFailure(res.error)).toEqual({
      kind: "adult_approval_required",
      fields: ["readAloud"],
    });
  });
});

describe("dual transport to the in-process mirror (F-10)", () => {
  const degraded = {
    status: "error",
    error: { code: "SERVICE_UNCONFIGURED", message: "No URL configured", ref: "AIVO-BFF-503" },
  };

  it("reads fall back to the local mirror when assessment-svc is unconfigured", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => degraded })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ status: "success", data: { prefs: null } }),
      });
    const res = await getLearnerPreferences("learner-1");

    expect(res.status).toBe("success");
    expect(res.data?.prefs).toBeNull();
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/bff/assessment/api/assessments/accessibility-preferences/learner-1",
    );
    expect(fetchMock.mock.calls[1][0]).toBe(
      "/api/assessments/accessibility-preferences/learner-1",
    );
  });

  it("writes fall back with the SAME body, learner id in the local path", async () => {
    fetchMock
      .mockResolvedValueOnce({ ok: false, status: 503, json: async () => degraded })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          status: "success",
          data: { status: "created", learnerId: "learner-1", prefs: ACCESSIBILITY_DEFAULTS },
        }),
      });
    const res = await saveLearnerPreferences("learner-1", { largeText: true });

    expect(res.status).toBe("success");
    const [localUrl, localInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(localUrl).toBe("/api/assessments/accessibility-preferences/learner-1");
    expect(JSON.parse(String(localInit.body))).toEqual({ learnerId: "learner-1", largeText: true });
  });

  it("a real decline is surfaced, never retried locally", async () => {
    respondWith({ error: "adult_approval_required", fields: ["readAloud"] }, 403);
    const res = await saveLearnerPreferences("learner-1", { readAloud: false });

    expect(res.status).toBe("error");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("classifying a refusal", () => {
  it("tells the two 403s apart by their error string", () => {
    expect(
      classifyPreferenceWriteFailure({
        code: "SVC_403",
        message: "adult_approval_required",
        details: { fields: ["breakReminders", "highContrast"] },
      }),
    ).toEqual({ kind: "adult_approval_required", fields: ["breakReminders", "highContrast"] });

    expect(
      classifyPreferenceWriteFailure({ code: "SVC_403", message: "Forbidden" }),
    ).toEqual({ kind: "forbidden" });
  });

  it("treats an adult refusal with no field list as an adult refusal", () => {
    expect(
      classifyPreferenceWriteFailure({ code: "SVC_403", message: "adult_approval_required" }),
    ).toEqual({ kind: "adult_approval_required", fields: [] });
  });

  it("calls network and service conditions transport, so the write is queued", () => {
    for (const code of ["NETWORK", "SERVICE_UNCONFIGURED", "SVC_503", "SVC_500"]) {
      expect(classifyPreferenceWriteFailure({ code, message: "x" }).kind).toBe("transport");
    }
    expect(classifyPreferenceWriteFailure(undefined).kind).toBe("transport");
  });

  it("calls a bad request rejected, so nothing retries it forever", () => {
    expect(
      classifyPreferenceWriteFailure({ code: "SVC_400", message: "learnerId required" }).kind,
    ).toBe("rejected");
  });
});

describe("accommodation change requests", () => {
  it("lists through the family BFF path", async () => {
    respondWith({ requests: [] });
    await listAccommodationRequests("learner-1");
    expect(lastCall()[0]).toBe(
      "/api/bff/family/api/family/accommodation-change-requests/learner-1",
    );
  });

  it("files a request with closed enums and no free text", async () => {
    respondWith({ id: "req-1", status: "pending", requestedAt: null }, 201);
    await createAccommodationRequest({
      learnerId: "learner-1",
      kind: "remove_support",
      field: "readAloud",
    });

    const [url, init] = lastCall();
    expect(url).toBe("/api/bff/family/api/family/accommodation-change-request");
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).toEqual({ learnerId: "learner-1", kind: "remove_support", field: "readAloud" });
    // Nothing a learner typed can ride along.
    expect(Object.keys(body).sort()).toEqual(["field", "kind", "learnerId"]);
  });

  it("cancels through the learner-self path", async () => {
    respondWith({ id: "req-1", status: "cancelled", resolvedAt: null });
    await cancelAccommodationRequest("learner-1", "req-1");
    expect(lastCall()[0]).toBe(
      "/api/bff/family/api/family/accommodation-change-requests/learner-1/req-1/cancel",
    );
  });

  it("only offers the ask for fields an approval can actually flip", () => {
    expect(isRemovableSupportField("readAloud")).toBe(true);
    expect(isRemovableSupportField("reducedMotion")).toBe(true);
    // Nothing an approval has nowhere to land on.
    expect(isRemovableSupportField("largeText")).toBe(false);
    expect(isRemovableSupportField("aacScanDelayMs")).toBe(false);
  });
});
