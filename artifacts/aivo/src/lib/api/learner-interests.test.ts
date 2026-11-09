/**
 * Learner interest controls transport (design handoff D3).
 *
 * The locks:
 *  1. Both calls go to the family-svc BFF path, and the action is a POST that
 *     carries nothing but the closed action word. No learnerId is ever sent:
 *     the service resolves the learner from the session, which is what makes
 *     "a learner can only act on themself" structural rather than polite.
 *  2. usableInterestTheme refuses a theme the entry list says is not usable.
 *     That is the guard between "the engine picked trains" and "the surface
 *     tells a learner their examples use trains", and the two are not the same
 *     claim when an adult has turned that interest off.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  actOnLearnerInterest,
  getLearnerInterests,
  interestEntryFor,
  isInterestReasonCode,
  usableInterestTheme,
  type LearnerInterestsPayload,
} from "./learner-interests";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function payload(overrides: Partial<LearnerInterestsPayload> = {}): LearnerInterestsPayload {
  return {
    learnerId: "learner-1",
    interests: [
      { slug: "trains", state: "active", pausedUntil: null, active: true, reasonCode: "self_pick" },
    ],
    scored: [{ slug: "trains", score: 0.8, blocked: false, signalCount: 2, reasonCode: "self_pick" }],
    topTheme: { slug: "trains", label: "Trains", reasonCode: "self_pick" },
    ...overrides,
  };
}

function respondWith(body: unknown, status = 200) {
  fetchMock.mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
}

describe("transport", () => {
  it("reads the learner's own list from the family BFF with no learner id in the request", async () => {
    respondWith(payload());
    const res = await getLearnerInterests();

    expect(res.status).toBe("success");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/bff/family/api/family/learner/interests");
    expect(init.method).toBe("GET");
    expect(init.body).toBeUndefined();
    expect(url).not.toContain("learner-1");
  });

  it("posts an action to the slug route carrying only the closed action word", async () => {
    respondWith(payload());
    await actOnLearnerInterest("trains", "stop");

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/bff/family/api/family/learner/interests/trains/action");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ action: "stop" });
  });

  it("percent-encodes the slug rather than pasting it into the path", async () => {
    respondWith(payload());
    await actOnLearnerInterest("a/b", "use");
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/bff/family/api/family/learner/interests/a%2Fb/action",
    );
  });

  it("reports a refusal as a refusal and never as an empty interest list", async () => {
    respondWith({ error: "Learner access required" }, 403);
    const res = await actOnLearnerInterest("trains", "use");

    expect(res.status).toBe("error");
    if (res.status === "error") expect(res.error?.code).toBe("SVC_403");
  });
});

describe("usableInterestTheme", () => {
  it("returns the theme when the entry list agrees it is in rotation", () => {
    expect(usableInterestTheme(payload())?.slug).toBe("trains");
  });

  it("returns null when the entry for the picked theme is not active", () => {
    const stopped = payload({
      interests: [
        { slug: "trains", state: "stopped", pausedUntil: null, active: false, reasonCode: "self_pick" },
      ],
    });
    // The engine may still hand back a pick; the control list is the authority.
    expect(usableInterestTheme(stopped)).toBeNull();
  });

  it("returns null when the picked theme has no entry at all", () => {
    expect(usableInterestTheme(payload({ interests: [] }))).toBeNull();
  });

  it("returns null when there is no pick, no payload, or an unlabelled pick", () => {
    expect(usableInterestTheme(payload({ topTheme: null }))).toBeNull();
    expect(usableInterestTheme(undefined)).toBeNull();
    expect(
      usableInterestTheme(payload({ topTheme: { slug: "trains", label: "", reasonCode: null } })),
    ).toBeNull();
  });
});

describe("entry lookup and reason codes", () => {
  it("finds the control row for a slug and nothing for an unknown one", () => {
    expect(interestEntryFor(payload(), "trains")?.state).toBe("active");
    expect(interestEntryFor(payload(), "dinosaurs")).toBeNull();
  });

  it("accepts only the five honest attribution codes", () => {
    for (const code of ["caregiver_pick", "self_pick", "iep_signal", "engagement", "system_default"]) {
      expect(isInterestReasonCode(code)).toBe(true);
    }
    // There is deliberately no "we think you will like it" code.
    expect(isInterestReasonCode("predicted_preference")).toBe(false);
    expect(isInterestReasonCode(null)).toBe(false);
  });
});
