/**
 * Parent brain-profile corrections wire (family-svc, parent lens).
 *
 * The rules this suite pins:
 *   • both calls travel through the BFF to family-svc on the documented paths,
 *     with learner ids percent-encoded;
 *   • the read adapts only well-formed rows and never upgrades a row to
 *     "applied" on its own — an unknown status stays "under_review";
 *   • an unreachable/unconfigured service produces an ERROR Result, never an
 *     empty "no corrections" success a parent could mistake for an answer;
 *   • a failed write is an error Result — the UI must never be told a
 *     correction was recorded when it was not.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import {
  getBrainProfileCorrections,
  submitBrainProfileCorrection,
  correctionsForField,
  correctionsUnderReview,
  type BrainProfileCorrection,
} from "./brain-corrections";

afterEach(() => {
  vi.restoreAllMocks();
});

interface Recorded {
  url: string;
  init?: RequestInit;
}

function stubFetch(response: { ok: boolean; status?: number; body?: unknown }): Recorded[] {
  const calls: Recorded[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: RequestInit) => {
      calls.push({ url: String(input), init });
      return {
        ok: response.ok,
        status: response.status ?? (response.ok ? 200 : 500),
        json: async () => response.body ?? {},
      } as unknown as Response;
    }),
  );
  return calls;
}

const SERVED: {
  learnerId: string;
  profile: { brainProfileId: string; revision: number; approvalStatus: string };
  approval: { action: string; approvedByYou: boolean; approvedAt: string; profileRevision: number };
  corrections: Record<string, unknown>[];
} = {
  learnerId: "learner-1",
  profile: { brainProfileId: "prof-1", revision: 4, approvalStatus: "approved" },
  approval: {
    action: "approved",
    approvedByYou: true,
    approvedAt: "2026-07-12T15:00:00.000Z",
    profileRevision: 4,
  },
  corrections: [
    {
      id: "corr-1",
      learnerId: "learner-1",
      fieldPath: "attention.breakStyle",
      originalValue: "short movement breaks",
      correctedValue: "quiet breaks in a dim room",
      note: "Movement winds him up at home.",
      status: "under_review",
      profileRevision: 4,
      submittedByYou: true,
      createdAt: "2026-07-20T10:00:00.000Z",
    },
    // malformed: no id — must be dropped rather than rendered as a blank row
    { fieldPath: "supports", status: "under_review" },
    { id: "corr-2", fieldPath: "supports", status: "nonsense", submittedByYou: false },
  ],
};

describe("getBrainProfileCorrections", () => {
  it("reads family-svc through the BFF with an encoded learner id", async () => {
    const calls = stubFetch({ ok: true, body: SERVED });
    await getBrainProfileCorrections("l rn/er?id");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe(
      "/api/bff/family/api/family/learners/l%20rn%2Fer%3Fid/brain/corrections",
    );
  });

  it("adapts the served payload and drops rows it cannot trust", async () => {
    stubFetch({ ok: true, body: SERVED });
    const res = await getBrainProfileCorrections("learner-1");
    expect(res.status).toBe("success");
    const data = res.data!;
    expect(data.profile?.revision).toBe(4);
    expect(data.approval?.approvedByYou).toBe(true);
    expect(data.corrections.map((c) => c.id)).toEqual(["corr-1", "corr-2"]);
    // an unrecognised status is never promoted to "applied"
    expect(data.corrections[1].status).toBe("under_review");
    expect(data.corrections[1].submittedByYou).toBe(false);
  });

  it("fails honestly when the service cannot be reached — no empty success", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    const res = await getBrainProfileCorrections("learner-1");
    expect(res.status).toBe("error");
  });
});

describe("submitBrainProfileCorrection", () => {
  it("POSTs the correction and returns the recorded row", async () => {
    const calls = stubFetch({
      ok: true,
      status: 201,
      body: { submitted: true, correction: SERVED.corrections[0] },
    });
    const res = await submitBrainProfileCorrection("learner-1", {
      fieldPath: "attention.breakStyle",
      correctedValue: "quiet breaks in a dim room",
      originalValue: "short movement breaks",
      note: "Movement winds him up at home.",
    });
    expect(calls[0].url).toBe(
      "/api/bff/family/api/family/learners/learner-1/brain/corrections",
    );
    expect(calls[0].init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      fieldPath: "attention.breakStyle",
      correctedValue: "quiet breaks in a dim room",
      originalValue: "short movement breaks",
      note: "Movement winds him up at home.",
    });
    expect(res.status).toBe("success");
    expect(res.data!.status).toBe("under_review");
  });

  it("omits optional fields it was not given", async () => {
    const calls = stubFetch({ ok: true, status: 201, body: { submitted: true, correction: null } });
    await submitBrainProfileCorrection("learner-1", {
      fieldPath: "comfort.math",
      correctedValue: "just below grade",
    });
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      fieldPath: "comfort.math",
      correctedValue: "just below grade",
    });
  });

  it("never reports success for a rejected write", async () => {
    stubFetch({ ok: false, status: 400, body: { error: "fieldPath is not a correctable profile field" } });
    const res = await submitBrainProfileCorrection("learner-1", {
      fieldPath: "not.a.field",
      correctedValue: "x",
    });
    expect(res.status).toBe("error");
  });
});

describe("selectors", () => {
  const base: BrainProfileCorrection = {
    id: "a",
    learnerId: "learner-1",
    fieldPath: "supports",
    originalValue: "read-aloud",
    correctedValue: "read-aloud in every subject",
    note: null,
    status: "under_review",
    profileRevision: 4,
    submittedByYou: true,
    createdAt: "2026-07-20T10:00:00.000Z",
  };
  const rows: BrainProfileCorrection[] = [base, { ...base, id: "b", status: "applied" }];
  it("counts and scopes only what is still under review", () => {
    expect(correctionsUnderReview(rows).map((c) => c.id)).toEqual(["a"]);
    expect(correctionsForField(rows, "supports").map((c) => c.id)).toEqual(["a"]);
    expect(correctionsForField(rows, "modalities")).toEqual([]);
  });
});
