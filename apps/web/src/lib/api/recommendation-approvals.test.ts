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
  dismissProfileRecommendationForNow,
  notNowSuppressedUntil,
  suppressionActive,
} from "./recommendation-approvals";

afterEach(() => {
  vi.restoreAllMocks();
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
