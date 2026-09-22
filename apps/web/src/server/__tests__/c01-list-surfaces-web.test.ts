/**
 * Audit A01 / slice C01 (fix round 2) — the web reads behind the teacher
 * roster and therapist caseload LIST surfaces, and the per-learner reads whose
 * family-svc routes now send the structured denial body.
 *
 * Inventory (apps/web/src/lib/api/index.ts → /api/bff/family/<path>):
 *   teacher   listStudentsForTeacher, getTeacherKpis, getTeacherAttentionCount,
 *             listTeacherReports, getTeacherGradebook, listTeacherCalendar
 *             → /api/family/teacher/{students,kpis,attention-count,reports,
 *               gradebook,calendar}  (lib/teacher-roster.ts, canonical roster)
 *   therapist listCaseload, listTodaySessions, getTherapistKpis,
 *             listTherapySessions, listTherapistReports, getTherapistNotesDueCount
 *             → /api/family/therapist/{caseload,today,kpis,sessions,reports,
 *               notes-due-count}  (routes/therapist.ts, canonical caseload)
 *   per-learner getIEPForLearner (/iep/:id/{progress,profile}),
 *             listRecommendations (/recommendations/:id), getLearnerRewards
 *             (/learners/:id/rewards), listObservations (/observations?learnerId=)
 *
 * family-svc decides the lists canonically (a revoked / expired / suspended /
 * zero-permission relationship lists NOTHING) and answers a lookup failure
 * with `403 { error, code: "authorization_unavailable" }` instead of an empty
 * list. This suite drives the real client transport/adapters against a
 * stubbed BFF and pins that:
 *   1. a list surface relays the service's (already filtered) rows verbatim —
 *      the client never re-derives membership;
 *   2. `authorization_unavailable` is an ERROR result on the list and on the
 *      per-learner reads, never flattened into an empty success;
 *   3. the structured denial the previously Boolean-gated routes now send
 *      (`policy.denied_status_expired`) reaches the caller with its reason on
 *      getIEPForLearner / listRecommendations / getLearnerRewards — the same
 *      body the family-svc matrix asserts on the real routes.
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { isAuthoritativePolicyDenial } from "@/lib/api/policy-denial";

const LEARNER = "e50facc4-06d4-4837-9d45-4c6862310ded";
const OTHER = "0b1f5c3e-2a4d-4e6f-8a9b-1c2d3e4f5a6b";

const DENIED = (code: string) =>
  new Response(JSON.stringify({ error: "Access denied", code }), { status: 403, headers: { "content-type": "application/json" } });
const OK = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
const LOCAL_NOT_FOUND = () =>
  new Response(JSON.stringify({ status: "error", error: { code: "NOT_FOUND", message: "Learner not found", ref: "AIVO-404" } }), {
    status: 404,
    headers: { "content-type": "application/json" },
  });

function bff(answer: (path: string) => Response) {
  vi.stubGlobal("fetch", vi.fn(async (input: unknown) => answer(String(input))));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("C01 — roster / caseload list surfaces", () => {
  it("listStudentsForTeacher relays the canonical roster verbatim (the ended relationship is simply absent)", async () => {
    const roster = [{ id: OTHER, name: "Other Kid", hasIep: false, goalsCount: 0, provisioning: "classroom" }];
    bff((p) => (p.endsWith("/api/bff/family/api/family/teacher/students") ? OK(roster) : LOCAL_NOT_FOUND()));
    const api = await import("../../lib/api/index");
    const res = await api.listStudentsForTeacher();
    expect(res.status).toBe("success");
    if (res.status !== "success") throw new Error("unreachable");
    expect(res.data).toEqual(roster);
    expect(JSON.stringify(res.data)).not.toContain(LEARNER);
  });

  it("listCaseload: a closed lookup (authorization_unavailable) is an error, not an empty caseload", async () => {
    bff(() => DENIED("authorization_unavailable"));
    const api = await import("../../lib/api/index");
    const res = await api.listCaseload();
    expect(res.status).toBe("error");
    if (res.status !== "error" || !res.error) throw new Error("unreachable");
    expect(res.error.code).toBe("SVC_403");
    expect(res.error.details?.policy).toBe("authorization_unavailable");
    expect(isAuthoritativePolicyDenial(res)).toBe(true);
  });

  it("listTherapySessions / listStudentsForTeacher: a closed lookup is an error on every list surface", async () => {
    bff(() => DENIED("authorization_unavailable"));
    const api = await import("../../lib/api/index");
    for (const read of [api.listTherapySessions(), api.listStudentsForTeacher(), api.listTherapistReports(), api.listTeacherReports()]) {
      const res = await read;
      expect(res.status).toBe("error");
      if (res.status !== "error" || !res.error) throw new Error("unreachable");
      expect(res.error.details?.policy).toBe("authorization_unavailable");
    }
  });
});

describe("C01 fix 3 — the teacher roster / curriculum / weekly-plan list callers", () => {
  // Inventory (fix round 3): listTeacherRoster → /api/teacher/roster (web
  // app/teacher/students/page.tsx); listAssignableCurriculumTargets →
  // /api/teacher/curriculum/assignable-learners; getLearningContexts
  // (lib/api/weekly-plans.ts) → /api/teacher/learning-contexts;
  // listTeacherCurriculumRequests → /api/teacher/curriculum-requests. family-svc
  // decides each canonically (listTeacherLearnerIds / resolveTeacherLink) and
  // answers a lookup failure with the closed 403 body.
  it("listTeacherRoster relays the canonical roster verbatim — no functioningLevel for a teacher, `withheld` names it", async () => {
    const roster = [{ learnerId: OTHER, learnerName: "Other Kid", gradeLevel: "4", withheld: ["functioningLevel"], source: "parent_invite", classroomId: null, classroomName: null, parentName: "P", parentEmail: "p@test.local" }];
    bff((p) => (p.endsWith("/api/bff/family/api/teacher/roster") ? OK(roster) : LOCAL_NOT_FOUND()));
    const api = await import("../../lib/api/index");
    const res = await api.listTeacherRoster();
    expect(res.status).toBe("success");
    if (res.status !== "success") throw new Error("unreachable");
    expect(res.data).toEqual(roster);
    if (!res.data) throw new Error("unreachable");
    expect(res.data[0].functioningLevel).toBeUndefined();
    expect(JSON.stringify(res.data)).not.toContain(LEARNER);
  });

  it("listTeacherRoster / listAssignableCurriculumTargets / getLearningContexts / listTeacherCurriculumRequests: a closed lookup is an error, never an empty list", async () => {
    bff(() => DENIED("authorization_unavailable"));
    const api = await import("../../lib/api/index");
    const weekly = await import("../../lib/api/weekly-plans");
    for (const read of [api.listTeacherRoster(), api.listAssignableCurriculumTargets(), weekly.getLearningContexts(), api.listTeacherCurriculumRequests()]) {
      const res = await read;
      expect(res.status).toBe("error");
      if (res.status !== "error" || !res.error) throw new Error("unreachable");
      expect(res.error.code).toBe("SVC_403");
      expect(res.error.details?.policy).toBe("authorization_unavailable");
      expect(isAuthoritativePolicyDenial(res)).toBe(true);
    }
  });

  it("listAssignableCurriculumTargets / getLearningContexts relay the (already filtered) canonical lists verbatim", async () => {
    bff((p) => {
      if (p.endsWith("/api/bff/family/api/teacher/curriculum/assignable-learners")) return OK({ learners: [{ id: OTHER, name: "Other Kid", gradeLevel: "4" }], classrooms: [] });
      if (p.endsWith("/api/bff/family/api/teacher/learning-contexts")) return OK({ contexts: [{ kind: "learner", id: OTHER, name: "Other Kid", subject: null, setting: "direct" }] });
      return LOCAL_NOT_FOUND();
    });
    const api = await import("../../lib/api/index");
    const weekly = await import("../../lib/api/weekly-plans");
    const targets = await api.listAssignableCurriculumTargets();
    expect(targets.status).toBe("success");
    if (targets.status !== "success" || !targets.data) throw new Error("unreachable");
    expect(targets.data.learners.map((l) => l.id)).toEqual([OTHER]);
    const contexts = await weekly.getLearningContexts();
    expect(contexts.status).toBe("success");
    if (contexts.status !== "success" || !contexts.data) throw new Error("unreachable");
    expect(contexts.data.map((c) => c.id)).toEqual([OTHER]);
  });
});

describe("C01 — the structured denial from the formerly Boolean-gated routes reaches the caller", () => {
  it("getIEPForLearner: the real /iep/:id/progress body (policy.denied_status_expired) is surfaced, not an empty IEP", async () => {
    bff((p) => {
      if (p.endsWith(`/api/bff/family/api/family/iep/${LEARNER}/progress`)) return DENIED("policy.denied_status_expired");
      if (p.endsWith(`/api/bff/family/api/family/iep/${LEARNER}/profile`)) return DENIED("policy.denied_status_expired");
      return LOCAL_NOT_FOUND();
    });
    const api = await import("../../lib/api/index");
    const res = await api.getIEPForLearner(LEARNER);
    expect(res.status).toBe("error");
    if (res.status !== "error" || !res.error) throw new Error("unreachable");
    expect(res.error.details?.policy).toBe("policy.denied_status_expired");
  });

  it("getIEPForLearner: authorization_unavailable is an error too — a read that could not be decided is not 'no goals yet'", async () => {
    bff((p) => (p.includes(`/api/family/iep/${LEARNER}/`) ? DENIED("authorization_unavailable") : LOCAL_NOT_FOUND()));
    const api = await import("../../lib/api/index");
    const res = await api.getIEPForLearner(LEARNER);
    expect(res.status).toBe("error");
    if (res.status !== "error" || !res.error) throw new Error("unreachable");
    expect(res.error.details?.policy).toBe("authorization_unavailable");
  });

  it("listRecommendations / getLearnerRewards: an expired-grant denial keeps its reason instead of degrading to empty", async () => {
    bff(() => DENIED("policy.denied_status_expired"));
    const api = await import("../../lib/api/index");
    for (const read of [api.listRecommendations(LEARNER), api.getLearnerRewards(LEARNER)]) {
      const res = await read;
      expect(res.status).toBe("error");
      if (res.status !== "error" || !res.error) throw new Error("unreachable");
      expect(res.error.details?.policy).toBe("policy.denied_status_expired");
      expect(isAuthoritativePolicyDenial(res)).toBe(true);
    }
  });

  it("listRecommendations / getLearnerRewards: no relationship yet (policy.denied_no_grant) keeps the setup-tolerant empty degrade", async () => {
    bff(() => DENIED("policy.denied_no_grant"));
    const api = await import("../../lib/api/index");
    expect(await api.listRecommendations(LEARNER)).toEqual({ status: "success", data: [] });
    const rewards = await api.getLearnerRewards(LEARNER);
    expect(rewards.status).toBe("success");
  });
});

describe("C01 fix 4 — the task-request inbox, the role task feed and request completion", () => {
  // Inventory (fix round 4): listTaskRequests → GET /api/family/task-requests
  // (components/care-team/RequestRespondClient.tsx); getRoleTasks →
  // GET /api/family/tasks?role= (components/caregiver/CaregiverHomeV2.tsx,
  // mobile screens/TherapistHome.tsx); completeTaskRequest →
  // POST /api/family/task-requests/:id/complete (RequestRespondClient.tsx).
  // family-svc decides every card canonically (lib/task-request-eligibility.ts
  // → authorizeLearnerRead under the explicit receiving policy): an ended /
  // empty relationship's list is simply filtered server-side, a closed lookup
  // is `403 { error, code: "authorization_unavailable" }` on the inbox and a
  // per-kind `unavailable` coverage verdict on the feed, and completion by a
  // recipient whose relationship ended is the uniform structured denial.
  const REQUEST = "5d4c3b2a-1f0e-4d9c-8b7a-6f5e4d3c2b1a";

  it("listTaskRequests relays the (already filtered) received box verbatim — the client never re-derives eligibility", async () => {
    const rows = [{ id: REQUEST, kind: "observation_requested", learnerId: OTHER, requesterUserId: "r", note: "note", dueAt: null, status: "REQUESTED", createdAt: "2026-09-22T00:00:00.000Z" }];
    bff((p) => (p.endsWith("/api/bff/family/api/family/task-requests") ? OK({ requests: rows }) : LOCAL_NOT_FOUND()));
    const api = await import("../../lib/api/index");
    const res = await api.listTaskRequests("received");
    expect(res.status).toBe("success");
    if (res.status !== "success" || !res.data) throw new Error("unreachable");
    expect(res.data).toEqual(rows);
    expect(JSON.stringify(res.data)).not.toContain(LEARNER);
  });

  it("listTaskRequests: a closed lookup (authorization_unavailable) is an error, never an empty inbox", async () => {
    bff(() => DENIED("authorization_unavailable"));
    const api = await import("../../lib/api/index");
    const res = await api.listTaskRequests("received");
    expect(res.status).toBe("error");
    if (res.status !== "error" || !res.error) throw new Error("unreachable");
    expect(res.error.code).toBe("SVC_403");
    expect(res.error.details?.policy).toBe("authorization_unavailable");
    expect(isAuthoritativePolicyDenial(res)).toBe(true);
  });

  it("getRoleTasks relays the feed's per-kind coverage verbatim — an `unavailable` request kind is never rendered as 'all caught up'", async () => {
    const feed = {
      role: "caregiver",
      viewerUserId: "v",
      generatedAt: "2026-09-22T00:00:00.000Z",
      tasks: [],
      coverage: [
        { kind: "shared_assignment_today", verdict: "available" },
        { kind: "upcoming_session", verdict: "available" },
        { kind: "observation_requested", verdict: "unavailable", reason: "task request eligibility authorization_unavailable" },
      ],
    };
    bff((p) => (p.includes("/api/bff/family/api/family/tasks?role=caregiver") ? OK(feed) : LOCAL_NOT_FOUND()));
    const api = await import("../../lib/api/index");
    const res = await api.getRoleTasks("caregiver");
    expect(res.status).toBe("success");
    if (res.status !== "success" || !res.data) throw new Error("unreachable");
    expect(res.data.coverage.find((c) => c.kind === "observation_requested")?.verdict).toBe("unavailable");
    expect(res.data.tasks).toEqual([]);
  });

  it("completeTaskRequest: the recipient whose relationship ended receives the structured denial with its reason", async () => {
    bff((p) => (p.endsWith(`/api/bff/family/api/family/task-requests/${REQUEST}/complete`) ? DENIED("policy.denied_status_revoked") : LOCAL_NOT_FOUND()));
    const api = await import("../../lib/api/index");
    const res = await api.completeTaskRequest(REQUEST, { kind: "observation", id: OTHER });
    expect(res.status).toBe("error");
    if (res.status !== "error" || !res.error) throw new Error("unreachable");
    expect(res.error.code).toBe("SVC_403");
    expect(res.error.details?.policy).toBe("policy.denied_status_revoked");
    expect(isAuthoritativePolicyDenial(res)).toBe(true);
  });
});
