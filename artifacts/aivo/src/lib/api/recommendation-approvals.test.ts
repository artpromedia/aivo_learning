/**
 * Teacher "Not now" decision helpers (Adult & Admin Console — teacher lens).
 *
 * The dismissal is the SAME decline decision-record the parent surface
 * writes; the requested two-week window rides in the decision reason (the one
 * free field the decide route accepts). The claim the UI makes about that
 * window is read back from the SERVER's row, never from the request.
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  NOT_NOW_SUPPRESSION_DAYS,
  decisionConflict,
  dismissProfileRecommendationForNow,
  listPendingProfileRecommendations,
  listRecommendationEngagements,
  notNowSuppressedUntil,
  recordRecommendationEngagement,
  suppressionActive,
} from "./recommendation-approvals";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("notNowSuppressedUntil", () => {
  it("closes exactly two weeks after the decision", () => {
    const at = new Date("2026-08-05T10:00:00.000Z");
    expect(notNowSuppressedUntil(at)).toBe("2026-08-19T10:00:00.000Z");
    expect(NOT_NOW_SUPPRESSION_DAYS).toBe(14);
  });
});

describe("suppressionActive", () => {
  it("is true only for a window the server stamped that is still open", () => {
    const now = new Date("2026-08-05T10:00:00.000Z");
    expect(suppressionActive({ cooldownUntil: "2026-08-19T10:00:00.000Z" }, now)).toBe(true);
    expect(suppressionActive({ cooldownUntil: "2026-08-01T10:00:00.000Z" }, now)).toBe(false);
    expect(suppressionActive({ cooldownUntil: null }, now)).toBe(false);
    expect(suppressionActive(undefined, now)).toBe(false);
    expect(suppressionActive({ cooldownUntil: "not a date" }, now)).toBe(false);
  });
});

describe("dismissProfileRecommendationForNow", () => {
  it("posts the decline decision carrying the requested window in its reason", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown, init: unknown) => {
        calls.push({ url: String(url), init: init as RequestInit });
        return {
          ok: true,
          status: 200,
          json: async () => ({ recommendation: { id: "rec-1", status: "DECLINED" } }),
        } as unknown as Response;
      }),
    );

    await dismissProfileRecommendationForNow("rec-1", new Date("2026-08-05T10:00:00.000Z"));

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain("/api/bff/recommendations/api/recommendations/rec-1/decline");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      reason: "not_now · no re-suggest before 2026-08-19T10:00:00.000Z",
    });
    // The client never claims the window itself — actorRole and cooldownUntil
    // are server-side concerns and must not travel in the body.
    expect(String(calls[0].init.body)).not.toContain("actorRole");
    expect(String(calls[0].init.body)).not.toContain("cooldownUntil");
  });

  it("percent-encodes the recommendation id", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        urls.push(String(url));
        return { ok: true, status: 200, json: async () => ({}) } as unknown as Response;
      }),
    );
    await dismissProfileRecommendationForNow("rec/1?x");
    expect(urls[0]).toContain("rec%2F1%3Fx");
    expect(urls[0]).not.toContain("rec/1?x");
  });
});

describe("listPendingProfileRecommendations — typed failure states", () => {
  const respond = (status: number, body: unknown) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: status >= 200 && status < 300,
        status,
        json: async () => body,
      }) as unknown as Response),
    );

  it("keeps a genuine empty list as success", async () => {
    respond(200, { recommendations: [] });
    const r = await listPendingProfileRecommendations("l1");
    expect(r).toEqual({ status: "success", data: [] });
  });

  it("passes SERVICE_UNCONFIGURED through untouched (quiet PGlite surface)", async () => {
    respond(503, { error: { code: "SERVICE_UNCONFIGURED", message: "no url" } });
    const r = await listPendingProfileRecommendations("l1");
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SERVICE_UNCONFIGURED");
  });

  it("maps an unreachable service to RECOMMENDATIONS_UNAVAILABLE", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("ECONNREFUSED"))));
    const r = await listPendingProfileRecommendations("l1");
    expect(r.status).toBe("error");
    expect(r.error).toEqual({
      code: "RECOMMENDATIONS_UNAVAILABLE",
      message: "Recommendations are unavailable right now.",
      ref: "AIVO-REC-503",
    });
  });

  it("maps SVC_5xx to RECOMMENDATIONS_UNAVAILABLE", async () => {
    respond(500, {});
    const r = await listPendingProfileRecommendations("l1");
    expect(r.error?.code).toBe("RECOMMENDATIONS_UNAVAILABLE");
    expect(r.error?.ref).toBe("AIVO-REC-503");
  });

  it("maps SVC_403 to RECOMMENDATIONS_FORBIDDEN", async () => {
    respond(403, {});
    const r = await listPendingProfileRecommendations("l1");
    expect(r.error?.code).toBe("RECOMMENDATIONS_FORBIDDEN");
  });
});

describe("engagement receipts (non-decision)", () => {
  it("posts the engagement kind (and trimmed body) to the engagements route — never an actorRole", async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown, init: unknown) => {
        calls.push({ url: String(url), init: init as RequestInit });
        return {
          ok: true,
          status: 201,
          json: async () => ({ engagement: { id: "e1", kind: "acknowledged" } }),
        } as unknown as Response;
      }),
    );

    await recordRecommendationEngagement("rec-1", "acknowledged");
    expect(calls[0].url).toContain("/api/bff/recommendations/api/recommendations/rec-1/engagements");
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ kind: "acknowledged" });
    // The actor is derived server-side from the verified session.
    expect(String(calls[0].init.body)).not.toContain("actorRole");

    await recordRecommendationEngagement("rec-1", "comment", "  Discussed today.  ");
    expect(JSON.parse(String(calls[1].init.body))).toEqual({
      kind: "comment",
      body: "Discussed today.",
    });
  });

  it("surfaces the idempotent acknowledge replay (alreadyRecorded)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ engagement: { id: "e1", kind: "acknowledged" }, alreadyRecorded: true }),
      }) as unknown as Response),
    );
    const r = await recordRecommendationEngagement("rec-1", "acknowledged");
    expect(r.status).toBe("success");
    if (r.status === "success") expect(r.data?.alreadyRecorded).toBe(true);
  });

  it("lists engagement receipts from the same read scope", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: unknown) => {
        urls.push(String(url));
        return {
          ok: true,
          status: 200,
          json: async () => ({ engagements: [{ id: "e1", kind: "acknowledged" }] }),
        } as unknown as Response;
      }),
    );
    const r = await listRecommendationEngagements("rec/1");
    expect(urls[0]).toContain("/api/recommendations/rec%2F1/engagements");
    expect(r.status).toBe("success");
    if (r.status === "success") expect(r.data).toHaveLength(1);
  });
});

describe("decisionConflict", () => {
  it("classifies the server's typed 409 bodies and nothing else", () => {
    expect(
      decisionConflict({
        status: "error",
        error: { code: "SVC_409", message: "already_decided", details: { error: "already_decided" } },
      }),
    ).toBe("already_decided");
    expect(
      decisionConflict({
        status: "error",
        error: {
          code: "SVC_409",
          message: "stale_recommendation",
          details: { error: "stale_recommendation", baseProfileVersion: 1 },
        },
      }),
    ).toBe("stale_recommendation");
    expect(
      decisionConflict({ status: "error", error: { code: "SVC_500", message: "boom" } }),
    ).toBeNull();
    expect(decisionConflict({ status: "success", data: null })).toBeNull();
  });
});
