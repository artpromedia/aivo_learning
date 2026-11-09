/**
 * Recognition client (design handoff D6).
 *
 * The locks this file exists to hold:
 *  1. the read goes to the family-svc recognition route through the BFF and
 *     percent-encodes the learner id;
 *  2. a kind this build does not know is DROPPED, never mapped to a
 *     neighbouring one, and never invented;
 *  3. "never chose" and "chose celebrations" are different answers, so a band
 *     default may only speak for the first of them;
 *  4. the session layer can only ever ADD quiet.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import {
  RECOGNITION_KINDS,
  getLearnerRecognition,
  getStoredQuietCelebration,
  isRecognitionKind,
  resolveQuietCelebration,
  setQuietCelebration,
  usableWins,
  type RecognitionPayload,
} from "./learner-recognition";

afterEach(() => {
  vi.restoreAllMocks();
});

function recordingFetch(body: unknown, ok = true, status = 200) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return { ok, status, json: async () => body } as unknown as Response;
    }),
  );
  return calls;
}

const PAYLOAD: RecognitionPayload = {
  learnerId: "l-1",
  wins: [
    { kind: "mastery", evidenceKey: "badge_first_lesson", at: "2026-05-02T10:00:00.000Z" },
    { kind: "persistence", evidenceKey: "badge_lessons_10", at: null },
  ],
  quietMode: false,
};

describe("getLearnerRecognition", () => {
  it("reads the family-svc recognition route and encodes the learner id", async () => {
    const calls = recordingFetch(PAYLOAD);
    const res = await getLearnerRecognition("l rn/er?id");
    expect(res.status).toBe("success");
    expect(res.data).toEqual(PAYLOAD);
    expect(calls[0].url).toBe(
      "/api/bff/family/api/family/learners/l%20rn%2Fer%3Fid/recognition",
    );
    expect(calls[0].url).not.toMatch(/\/api\/api\//);
  });

  it("reports a refusal as a failure instead of synthesising wins", async () => {
    recordingFetch({ error: "Access denied" }, false, 403);
    const res = await getLearnerRecognition("l-1");
    expect(res.status).toBe("error");
    expect(res.error?.code).toBe("SVC_403");
    expect(res.data).toBeUndefined();
  });
});

describe("usableWins", () => {
  it("keeps every kind the server contract defines", () => {
    const all = RECOGNITION_KINDS.map((kind) => ({ kind, evidenceKey: `e_${kind}`, at: null }));
    expect(usableWins({ learnerId: "l-1", wins: all, quietMode: false })).toHaveLength(
      RECOGNITION_KINDS.length,
    );
  });

  it("drops an unknown kind rather than guessing it into a neighbour", () => {
    const payload = {
      learnerId: "l-1",
      wins: [
        { kind: "mastery", evidenceKey: "badge_first_lesson", at: null },
        { kind: "streak_3", evidenceKey: "badge_streak_3", at: null },
      ],
    } as unknown as RecognitionPayload;
    const wins = usableWins(payload);
    expect(wins).toHaveLength(1);
    expect(wins[0].kind).toBe("mastery");
  });

  it("answers an absent or unreadable payload with no wins at all", () => {
    expect(usableWins(undefined)).toEqual([]);
    expect(usableWins({ learnerId: "l-1" } as unknown as RecognitionPayload)).toEqual([]);
  });

  it("has no streak kind in the contract", () => {
    for (const kind of RECOGNITION_KINDS) expect(kind).not.toMatch(/streak/i);
    expect(isRecognitionKind("streak_3")).toBe(false);
  });
});

describe("getStoredQuietCelebration", () => {
  it("reports null when the learner has never stored a preference", async () => {
    recordingFetch({ prefs: null });
    const res = await getStoredQuietCelebration("l-1");
    expect(res.status).toBe("success");
    expect(res.data?.stored).toBeNull();
  });

  it("reports the learner's own value once a profile exists", async () => {
    recordingFetch({ prefs: { quietCelebration: true } });
    await expect(getStoredQuietCelebration("l-1")).resolves.toMatchObject({
      data: { stored: true },
    });
    recordingFetch({ prefs: { quietCelebration: false } });
    await expect(getStoredQuietCelebration("l-1")).resolves.toMatchObject({
      data: { stored: false },
    });
  });

  it("passes a failed read through as a failure, not as a choice", async () => {
    recordingFetch({ error: "Forbidden" }, false, 403);
    const res = await getStoredQuietCelebration("l-1");
    expect(res.status).toBe("error");
    expect(res.data).toBeUndefined();
  });
});

describe("setQuietCelebration", () => {
  it("writes only quietCelebration through the preferences route", async () => {
    const calls = recordingFetch({ status: "updated", learnerId: "l-1", prefs: {} });
    await setQuietCelebration("l-1", true);
    expect(calls[0].url).toBe("/api/bff/assessment/api/assessments/accessibility-preferences");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      learnerId: "l-1",
      quietCelebration: true,
    });
  });
});

describe("resolveQuietCelebration", () => {
  it("defaults the 9-12 register to quiet while nothing is stored", () => {
    expect(resolveQuietCelebration({ stored: null, ageBand: "g912" })).toBe(true);
    expect(resolveQuietCelebration({ stored: null, ageBand: "g68" })).toBe(false);
    expect(resolveQuietCelebration({ stored: null, ageBand: "g35" })).toBe(false);
    expect(resolveQuietCelebration({ stored: null, ageBand: "prek2" })).toBe(false);
    expect(resolveQuietCelebration({ stored: null, ageBand: null })).toBe(false);
  });

  it("lets a scholar who asked for celebrations have them", () => {
    expect(resolveQuietCelebration({ stored: false, ageBand: "g912" })).toBe(false);
  });

  it("honours a stored quiet choice in every register", () => {
    expect(resolveQuietCelebration({ stored: true, ageBand: "g35" })).toBe(true);
  });

  it("lets a session choice add quiet but never remove it", () => {
    expect(resolveQuietCelebration({ stored: false, session: true, ageBand: "g35" })).toBe(true);
    expect(resolveQuietCelebration({ stored: true, session: false, ageBand: "g35" })).toBe(true);
  });
});
