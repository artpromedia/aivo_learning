import { describe, it, expect, vi, afterEach } from "vitest";
import * as api from "./index";
import type { BrainRecommendationWire } from "./index";

/**
 * The parent recommendations read maps durable brain_recommendations rows
 * (family-svc GET /api/family/recommendations/:learnerId) onto the
 * Recommendation contract WITHOUT inventing anything: every field derives
 * from a named column / jsonb key, and a row that carries no proposed value,
 * no evidence or no description says so (null / "") instead of a placeholder.
 * Pre-fix the client read a synthesized route that minted `rec-<subject>-
 * <learnerId>` ids with a hard-coded "2 lessons/week → 4 short lessons/week".
 */

afterEach(() => {
  vi.restoreAllMocks();
});

const ROW_ID = "6f1c2b7e-3d4a-4b5c-9e8f-0a1b2c3d4e5f";
const LEARNER = "3a9d8c7b-6e5f-4a3b-8c2d-1e0f9a8b7c6d";
// Another person's id stored in the evidence jsonb — must never be surfaced.
const CONTRIBUTOR = "9b8a7c6d-5e4f-4a3b-2c1d-0e9f8a7b6c5d";

const row = (over: Partial<BrainRecommendationWire> = {}): BrainRecommendationWire => ({
  id: ROW_ID,
  learnerId: LEARNER,
  type: "accommodation_add",
  status: "PENDING",
  title: "Add extra time on written work",
  description: "Finishes writing tasks after the timer more often than not.",
  payload: { currentValue: "standard time", proposedValue: "extra time (1.5x)" },
  amendedPayload: null,
  appliedPayload: null,
  evidence: { contributorRole: "teacher", contributorUserId: CONTRIBUTOR, rationale: "Three timed tasks ran over this week." },
  sourceSignals: [{ source: "teacher_suggestion", suggestedByUserId: CONTRIBUTOR, summary: "Three timed tasks ran over this week." }],
  createdAt: "2026-09-20T10:00:00.000Z",
  ...over,
});

describe("adaptRecommendation — brain_recommendations row → Recommendation", () => {
  it("maps a full row field-for-field from the columns it names", () => {
    const r = api.adaptRecommendation(row())!;
    expect(r).toEqual({
      id: ROW_ID,
      learnerId: LEARNER,
      category: "accommodation",
      type: "accommodation_add",
      title: "Add extra time on written work",
      summary: "Finishes writing tasks after the timer more often than not.",
      proposedChange: { from: "standard time", to: "extra time (1.5x)" },
      evidence: "Three timed tasks ran over this week.",
      status: "pending",
      amendedValue: null,
      createdAt: "2026-09-20T10:00:00.000Z",
    });
    expect(JSON.stringify(r)).not.toContain(CONTRIBUTOR);
  });

  it("REGRESSION: a row with no proposed value, evidence or description invents none of them", () => {
    const r = api.adaptRecommendation(
      row({ type: "goal_suggestion", description: null, payload: {}, evidence: {}, sourceSignals: [] }),
    )!;
    expect(r.proposedChange).toBeNull();
    expect(r.evidence).toBeNull();
    expect(r.summary).toBe("");
    expect(r.category).toBe("plan");
    const serialized = JSON.stringify(r);
    expect(serialized).not.toContain("lessons/week");
    expect(serialized).not.toContain("pacing");
    expect(r.id.startsWith("rec-")).toBe(false);
  });

  it("keeps whichever side of the change the payload really has (currentValue / proposedValue)", () => {
    expect(api.adaptRecommendation(row({ payload: { proposedValue: "spark" }, type: "tutor_suggestion" }))!.proposedChange)
      .toEqual({ from: null, to: "spark" });
    expect(api.adaptRecommendation(row({ payload: { currentValue: "level 2" }, type: "path_adjustment" }))!.proposedChange)
      .toEqual({ from: "level 2", to: null });
    // Objects / arrays / blank strings are not renderable values.
    expect(api.adaptRecommendation(row({ payload: { proposedValue: { nested: true }, currentValue: "  " } }))!.proposedChange).toBeNull();
    expect(api.adaptRecommendation(row({ payload: "not-an-object" }))!.proposedChange).toBeNull();
  });

  it("shows the value the effect handler would apply first (domain key before proposedValue)", () => {
    expect(api.adaptRecommendation(row({ type: "accommodation_add", payload: { accommodation: "quiet room", proposedValue: "other" } }))!.proposedChange)
      .toEqual({ from: null, to: "quiet room" });
    expect(api.adaptRecommendation(row({ type: "tutor_suggestion", payload: { tutor: "nova" } }))!.proposedChange)
      .toEqual({ from: null, to: "nova" });
    expect(api.adaptRecommendation(row({ type: "functioning_level_change", payload: { level: "SUPPORTED", currentValue: "STANDARD" } }))!.proposedChange)
      .toEqual({ from: "STANDARD", to: "SUPPORTED" });
    // A removal names what is removed — that is the "from", not a "to".
    expect(api.adaptRecommendation(row({ type: "accommodation_remove", payload: { accommodation: "extra time" } }))!.proposedChange)
      .toEqual({ from: "extra time", to: null });
  });

  it("maps every recommendation_type to a category; unknown → plan", () => {
    const expected: Record<string, string> = {
      brain_profile_review: "plan", path_adjustment: "plan", accommodation_add: "accommodation",
      accommodation_remove: "accommodation", goal_suggestion: "plan", curriculum_shift: "plan",
      rebaseline: "plan", brain_upgrade: "plan", regression_alert: "plan", tutor_suggestion: "plan",
      functioning_level_change: "accommodation", iep_goal_met: "plan", iep_refresh: "plan",
      something_new: "plan",
    };
    for (const [type, category] of Object.entries(expected)) {
      expect(api.adaptRecommendation(row({ type }))!.category, type).toBe(category);
    }
  });

  it("maps recommendation_status honestly and drops a row it cannot classify", () => {
    expect(api.adaptRecommendation(row({ status: "PENDING" }))!.status).toBe("pending");
    expect(api.adaptRecommendation(row({ status: "APPROVED" }))!.status).toBe("applied");
    expect(api.adaptRecommendation(row({ status: "DECLINED" }))!.status).toBe("declined");
    // ADJUSTED is sent for both an edited value and a context-only note; the stored
    // amended_payload is what tells them apart.
    const amended = api.adaptRecommendation(row({ status: "ADJUSTED", amendedPayload: { amendedTo: "extra time (2x)" } }))!;
    expect(amended.status).toBe("amended");
    expect(amended.amendedValue).toBe("extra time (2x)");
    const context = api.adaptRecommendation(row({ status: "ADJUSTED", amendedPayload: null }))!;
    expect(context.status).toBe("context_added");
    expect(context.amendedValue).toBeNull();
    expect(api.adaptRecommendation(row({ status: "SOMETHING_ELSE" }))).toBeNull();
    expect(api.adaptRecommendation(row({ status: null }))).toBeNull();
  });

  it("amendedValue is what the row records as APPLIED, not merely what the parent typed", () => {
    const payload = { accommodation: "quiet room", proposedValue: "quiet room" };
    // A row amended before the client wrote the domain key: the handler read
    // payload.accommodation, so the ORIGINAL was applied and that is what the label names.
    const old = api.adaptRecommendation(row({
      status: "ADJUSTED", payload,
      amendedPayload: { amendedTo: "headphones" },
      appliedPayload: { ...payload, amendedTo: "headphones" },
    }))!;
    expect(old.status).toBe("amended");
    expect(old.amendedValue).toBe("quiet room");
    // Amended by this client: the edited value sits under every key the handler reads.
    const now = api.adaptRecommendation(row({
      status: "ADJUSTED", payload,
      amendedPayload: { amendedTo: "headphones", proposedValue: "headphones", accommodation: "headphones" },
      appliedPayload: { ...payload, amendedTo: "headphones", proposedValue: "headphones", accommodation: "headphones" },
    }))!;
    expect(now.amendedValue).toBe("headphones");
    // No applied_payload stored: only the parent's own edit is on record.
    expect(api.adaptRecommendation(row({ status: "ADJUSTED", payload, amendedPayload: { amendedTo: "headphones" }, appliedPayload: null }))!.amendedValue)
      .toBe("headphones");
  });

  it("derives evidence prose from what is recorded, never from ids", () => {
    expect(api.adaptRecommendation(row({ sourceSignals: [], evidence: { rationale: "From the rationale." } }))!.evidence)
      .toBe("From the rationale.");
    expect(api.adaptRecommendation(row({ sourceSignals: [], evidence: { summary: "From the summary." } }))!.evidence)
      .toBe("From the summary.");
    expect(api.adaptRecommendation(row({ sourceSignals: [{ suggestedByUserId: CONTRIBUTOR }], evidence: { contributorUserId: CONTRIBUTOR } }))!.evidence)
      .toBeNull();
  });
});

function stubFetch(body: unknown, status = 200) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: unknown, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return { ok: status < 400, status, json: async () => body } as unknown as Response;
  }));
  return calls;
}

describe("listRecommendations / respondToRecommendation — the durable route pair", () => {
  it("reads the SAME route the respond call decides on and maps its rows", async () => {
    const calls = stubFetch([row(), row({ id: "00000000-0000-4000-8000-000000000002", status: "DECLINED" })]);
    const res = await api.listRecommendations("l rn/er?id");
    expect(calls[0].url).toContain("/api/bff/family/api/family/recommendations/l%20rn%2Fer%3Fid");
    expect(calls[0].url).not.toContain("/learners/");
    expect(res.status).toBe("success");
    expect(res.data!.map((r) => [r.id, r.status])).toEqual([
      [ROW_ID, "pending"],
      ["00000000-0000-4000-8000-000000000002", "declined"],
    ]);
  });

  it("reports a non-array body as a bad response instead of an empty inbox", async () => {
    stubFetch({ status: "success", data: {} });
    const res = await api.listRecommendations(LEARNER);
    expect(res.status).toBe("error");
    expect(res.error?.code).toBe("SVC_PARSE");
  });

  it("posts the parent's edited value under EVERY payload key the effect handler reads for the row's type", async () => {
    let calls = stubFetch({ status: "updated", action: "ADJUSTED" });
    await api.respondToRecommendation(LEARNER, ROW_ID, "amended", "extra time (2x)", "accommodation_add");
    expect(calls[0].url).toContain(`/api/bff/family/api/family/recommendations/${LEARNER}/${ROW_ID}/respond`);
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({
      action: "ADJUSTED",
      // `accommodation` is read before proposedValue (recommendation-effects.ts) — without it a
      // row seeded with that key would apply the original value while the card names the edit.
      amendedPayload: { amendedTo: "extra time (2x)", proposedValue: "extra time (2x)", accommodation: "extra time (2x)" },
      notes: "extra time (2x)",
    });
    calls = stubFetch({ status: "updated", action: "ADJUSTED" });
    await api.respondToRecommendation(LEARNER, ROW_ID, "amended", "SUPPORTED", "functioning_level_change");
    expect(JSON.parse(String(calls[0].init?.body)).amendedPayload).toEqual({ amendedTo: "SUPPORTED", proposedValue: "SUPPORTED", level: "SUPPORTED" });
    // A type without a domain key (or an unknown type) carries only the generic keys.
    calls = stubFetch({ status: "updated", action: "ADJUSTED" });
    await api.respondToRecommendation(LEARNER, ROW_ID, "amended", "slower", "path_adjustment");
    expect(JSON.parse(String(calls[0].init?.body)).amendedPayload).toEqual({ amendedTo: "slower", proposedValue: "slower" });
  });

  it("reports which path the reply says applied the payload, never assuming one", async () => {
    stubFetch({ status: "updated", action: "ADJUSTED", effect: { applied: true, changedFields: ["active_accommodations"], snapshotId: "s" } });
    expect((await api.respondToRecommendation(LEARNER, ROW_ID, "amended", "x", "accommodation_add")).data?.effect).toBe("applied");
    stubFetch({ status: "updated", action: "ADJUSTED", effect: { appliedVia: "v2", v2Status: "AMENDED" } });
    expect((await api.respondToRecommendation(LEARNER, ROW_ID, "amended", "x", "accommodation_add")).data?.effect).toBe("v2");
    stubFetch({ status: "updated", action: "DECLINED" });
    expect((await api.respondToRecommendation(LEARNER, ROW_ID, "declined", "no")).data?.effect).toBe("none");
  });

  it("a context-only note is an ADJUSTED with no amendedPayload — the route applies the original", async () => {
    const calls = stubFetch({ status: "updated", action: "ADJUSTED", effect: { applied: true, changedFields: ["active_accommodations"] } });
    const res = await api.respondToRecommendation(LEARNER, ROW_ID, "context_added", "He has speech therapy Tuesdays.");
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ action: "ADJUSTED", notes: "He has speech therapy Tuesdays." });
    expect(res.data?.effect).toBe("applied");
  });
});
