/**
 * Parent "this week" clients at the transport seam (contract §4–§5):
 *
 *   1. effective sources: the request names the learner and week; the
 *      adapter fails closed — no `sources` array is not an answer, an
 *      absent `degraded` is degraded, an absent `readOnly` is read-only,
 *      and a row without a subject degrades the answer instead of
 *      vanishing silently;
 *   2. weekly-plan writes carry the revision that was on screen, and the
 *      conflict choice carries both plan ids and both revisions;
 *   3. a 409 `revision_conflict` is recognised with the server's plan, and
 *      no other failure is mistaken for one.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { adaptEffectiveSources, getEffectiveSources } from "@/lib/api/curriculum-effective-sources";
import {
  correctWeeklyPlan,
  listWeeklyPlansWithAccess,
  resolveWeeklyPlanConflict,
  retryWeeklyPlanRead,
  weeklyPlanRevisionConflict,
  withdrawWeeklyPlan,
} from "@/lib/api/weekly-plans";

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

const wire = {
  learnerId: "l-1",
  weekStart: "2026-11-09",
  weekEnd: "2026-11-15",
  degraded: false,
  readOnly: false,
  sources: [
    {
      subject: "math",
      kind: "class_source",
      reason: "class_assignment_active",
      versionId: "v-1",
      weeklyPlanId: null,
      title: "Grade 4 Math",
      classroomName: "Room 12",
      unit: { id: "u-1", title: "Fractions" },
      objectives: [{ id: "o-1", text: "Compare fractions" }],
      comingNext: [
        { kind: "parent_weekly_plan", versionId: null, weeklyPlanId: "p-9", title: null, effectiveFrom: "2026-11-16" },
      ],
    },
  ],
};

describe("effective sources adapter", () => {
  it("keeps a complete answer as sent", () => {
    const out = adaptEffectiveSources(wire)!;
    expect(out.degraded).toBe(false);
    expect(out.readOnly).toBe(false);
    expect(out.sources[0]).toMatchObject({
      subject: "math",
      kind: "class_source",
      reason: "class_assignment_active",
      classroomName: "Room 12",
      unit: { id: "u-1", title: "Fractions" },
      objectives: [{ id: "o-1", text: "Compare fractions" }],
    });
    expect(out.sources[0].comingNext).toEqual([
      { kind: "parent_weekly_plan", versionId: null, weeklyPlanId: "p-9", title: null, effectiveFrom: "2026-11-16" },
    ]);
  });

  it("is not an answer without the week window or a sources array", () => {
    expect(adaptEffectiveSources(null)).toBeNull();
    expect(adaptEffectiveSources({})).toBeNull();
    expect(adaptEffectiveSources({ ...wire, sources: undefined })).toBeNull();
    expect(adaptEffectiveSources({ ...wire, weekStart: undefined })).toBeNull();
  });

  it("treats absent capability fields as degraded and read-only", () => {
    const { degraded: _d, readOnly: _r, ...partial } = wire;
    const out = adaptEffectiveSources(partial)!;
    expect(out.degraded).toBe(true);
    expect(out.readOnly).toBe(true);
  });

  it("degrades instead of silently dropping a row with no subject", () => {
    const out = adaptEffectiveSources({ ...wire, sources: [...wire.sources, { kind: "none" }] })!;
    expect(out.sources).toHaveLength(1);
    expect(out.degraded).toBe(true);
  });

  it("passes unknown kind and reason through untouched for the display layer", () => {
    const out = adaptEffectiveSources({
      ...wire,
      sources: [{ ...wire.sources[0], kind: "district_feed", reason: "something_new" }],
    })!;
    expect(out.sources[0].kind).toBe("district_feed");
    expect(out.sources[0].reason).toBe("something_new");
  });
});

describe("parent week clients on the wire", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const call = (i: number) => {
    const [url, init] = fetchMock.mock.calls[i] as [string, RequestInit | undefined];
    return {
      url: String(url),
      method: init?.method ?? "GET",
      body: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined,
    };
  };

  it("asks for one learner and one week", async () => {
    fetchMock.mockResolvedValue(jsonResponse(200, wire));
    const r = await getEffectiveSources("l 1", "2026-11-10");
    expect(r.status).toBe("success");
    expect(r.data?.sources).toHaveLength(1);
    expect(call(0).url).toContain("/api/family/learners/l%201/curriculum/effective-sources?weekOf=2026-11-10");
  });

  it("reports an error, not an empty week, when the route is absent", async () => {
    fetchMock.mockResolvedValue(jsonResponse(404, { error: "not_found" }));
    const r = await getEffectiveSources("l-1", "2026-11-10");
    expect(r.status).toBe("error");
  });

  it("keeps the list's readOnly, and a body without plans is not an empty list", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { plans: [], readOnly: true }));
    expect((await listWeeklyPlansWithAccess("LEARNER", "l-1")).data).toEqual({ plans: [], readOnly: true });
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { plans: [] }));
    expect((await listWeeklyPlansWithAccess("LEARNER", "l-1")).data).toEqual({ plans: [], readOnly: null });
    fetchMock.mockResolvedValueOnce(jsonResponse(200, {}));
    expect((await listWeeklyPlansWithAccess("LEARNER", "l-1")).data).toBeNull();
  });

  it("binds correction, retry and withdrawal to the revision on screen", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, { plan: { id: "p-1", revision: 4 } })));
    await correctWeeklyPlan("p-1", { weekOf: "2026-11-09", expectedRevision: 3 });
    await retryWeeklyPlanRead("p-1", { expectedRevision: 3, documentId: "d-2" });
    await withdrawWeeklyPlan("p-1", 3);

    expect(call(0)).toMatchObject({ method: "PATCH", body: { weekOf: "2026-11-09", expectedRevision: 3 } });
    expect(call(0).url).toContain("/api/teacher/weekly-plans/p-1");
    expect(call(1)).toMatchObject({ method: "POST", body: { expectedRevision: 3, documentId: "d-2" } });
    expect(call(1).url).toContain("/api/teacher/weekly-plans/p-1/retry");
    expect(call(2)).toMatchObject({ method: "POST", body: { expectedRevision: 3 } });
    expect(call(2).url).toContain("/api/teacher/weekly-plans/p-1/withdraw");
  });

  it("sends both plan ids and both revisions with a conflict choice", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(jsonResponse(200, { plan: { id: "p-new", revision: 3 } })));
    const binding = { otherPlanId: "p-old", expectedRevisions: { "p-new": 2, "p-old": 5 } };
    await resolveWeeklyPlanConflict("p-new", "this", binding);
    await resolveWeeklyPlanConflict("p-new", "existing", binding);

    expect(call(0).url).toContain("/api/teacher/weekly-plans/p-new/resolve-conflict");
    expect(call(0).body).toEqual({
      keepPlanId: "p-new",
      otherPlanId: "p-old",
      expectedRevisions: { "p-new": 2, "p-old": 5 },
    });
    expect(call(1).body).toEqual({
      keepPlanId: "p-old",
      otherPlanId: "p-new",
      expectedRevisions: { "p-new": 2, "p-old": 5 },
    });
  });

  it("recognises a 409 revision_conflict and nothing else as stale", async () => {
    const latest = { id: "p-1", revision: 7 };
    fetchMock.mockResolvedValueOnce(
      jsonResponse(409, { code: "revision_conflict", currentRevision: 7, plan: latest }),
    );
    const stale = await correctWeeklyPlan("p-1", { weekOf: "2026-11-09", expectedRevision: 3 });
    expect(stale.status).toBe("error");
    expect(weeklyPlanRevisionConflict(stale)).toEqual({ currentRevision: 7, plan: latest });

    fetchMock.mockResolvedValueOnce(jsonResponse(409, { error: "Plan is not awaiting correction" }));
    expect(weeklyPlanRevisionConflict(await withdrawWeeklyPlan("p-1", 3))).toBeNull();
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { plan: latest }));
    expect(weeklyPlanRevisionConflict(await withdrawWeeklyPlan("p-1", 7))).toBeNull();
  });
});
