import { describe, it, expect, vi, afterEach } from "vitest";
import {
  getActivityFeed,
  getBrainProfile,
  getIEPForLearner,
  getLearnerDashboard,
  getLearnerEngagement,
  getLearnerRewards,
  getMasteryMap,
  getTeacherKpis,
  getTeacherReportKpis,
  getTherapistKpis,
  listCalendarEvents,
  listCaseload,
  listContributions,
  listLessonRuns,
  listRecommendations,
  listReports,
  listSessions,
  listStudentsForTeacher,
  listTeacherReports,
  listTeacherRoster,
  listTeamMembers,
  listTherapistReports,
  listTherapyGoals,
  listTherapySessions,
} from "../index";
import type { Result } from "../../contracts/types";

/**
 * D15 Phase 0 S3 (FA-5, ED-19):
 * Family and educator reads must report failure (502 SERVICE_UNREACHABLE, 502/503
 * outage, 500) separately from empty (200 []). A failed read must never be
 * turned into `{ status: "success", data: [] | empty }`.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

function respond(status: number, body: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

function stubFetch(handler: (url: string) => Response) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown) => handler(String(input))),
  );
}

const FAMILY_READS: ReadonlyArray<[string, () => Promise<Result<unknown>>]> = [
  ["getLearnerEngagement", () => getLearnerEngagement("L1")],
  ["getLearnerRewards", () => getLearnerRewards("L1")],
  ["getMasteryMap", () => getMasteryMap("L1")],
  ["getBrainProfile", () => getBrainProfile("L1")],
  ["listLessonRuns", () => listLessonRuns("L1")],
  ["getLearnerDashboard", () => getLearnerDashboard("L1")],
  ["getIEPForLearner", () => getIEPForLearner("L1")],
  ["listReports", () => listReports("L1")],
  ["listRecommendations", () => listRecommendations("L1")],
  ["listTeamMembers", () => listTeamMembers("L1")],
  ["listContributions", () => listContributions("L1")],
  ["listSessions", () => listSessions("L1")],
  ["listCalendarEvents", () => listCalendarEvents("L1", "2026-12")],
  ["getActivityFeed", () => getActivityFeed("L1")],
];

const EDUCATOR_READS: ReadonlyArray<[string, () => Promise<Result<unknown>>]> = [
  ["getTeacherKpis", () => getTeacherKpis()],
  ["listStudentsForTeacher", () => listStudentsForTeacher()],
  ["getTeacherReportKpis", () => getTeacherReportKpis()],
  ["listTeacherReports", () => listTeacherReports()],
  ["listTeacherRoster", () => listTeacherRoster()],
  ["getTherapistKpis", () => getTherapistKpis()],
  ["listCaseload", () => listCaseload()],
  ["listTherapyGoals", () => listTherapyGoals("L1")],
  ["listTherapySessions", () => listTherapySessions()],
  ["listTherapistReports", () => listTherapistReports()],
];

describe("D15 Phase 0 S3 — family reads report failure separately from empty", () => {
  it.each(FAMILY_READS)(
    "%s reports status='error' on BFF 502 SERVICE_UNREACHABLE (never empty success)",
    async (_name, callRead) => {
      stubFetch(() =>
        respond(502, {
          status: "error",
          error: { code: "SERVICE_UNREACHABLE", message: "family-svc unreachable" },
        }),
      );
      const res = await callRead();
      expect(res.status).toBe("error");
      expect(res.error?.code).toBe("SERVICE_UNREACHABLE");
    },
  );

  it.each(FAMILY_READS)(
    "%s reports status='error' on family-svc 500",
    async (_name, callRead) => {
      stubFetch(() => respond(500, { error: "internal error" }));
      const res = await callRead();
      expect(res.status).toBe("error");
    },
  );

  it("getIEPForLearner reports status='error' on 502/503 outage rather than an empty IEP", async () => {
    for (const status of [502, 503]) {
      stubFetch(() => respond(status, { error: "service unavailable" }));
      const res = await getIEPForLearner("L1");
      expect(res.status).toBe("error");
    }
  });

  it("listLessonRuns returns status='success' with [] on a genuine empty 200 response", async () => {
    stubFetch(() => respond(200, []));
    const res = await listLessonRuns("L1");
    expect(res.status).toBe("success");
    expect(res.data).toEqual([]);
  });
});

describe("D15 Phase 0 S3 — educator reads report failure separately from empty", () => {
  it.each(EDUCATOR_READS)(
    "%s reports status='error' on BFF 502 SERVICE_UNREACHABLE",
    async (_name, callRead) => {
      stubFetch(() =>
        respond(502, {
          status: "error",
          error: { code: "SERVICE_UNREACHABLE", message: "family-svc unreachable" },
        }),
      );
      const res = await callRead();
      expect(res.status).toBe("error");
      expect(res.error?.code).toBe("SERVICE_UNREACHABLE");
    },
  );

  it.each(EDUCATOR_READS)(
    "%s returns status='success' on a genuine empty 200 response",
    async (_name, callRead) => {
      stubFetch(() => respond(200, []));
      const res = await callRead();
      expect(res.status).toBe("success");
      expect(res.data).toEqual([]);
    },
  );

  it.each(FAMILY_READS)(
    "Finding 19: %s returns status='error' on SVC_401 (expired session) instead of empty success",
    async (_name, callRead) => {
      stubFetch(() =>
        respond(401, {
          status: "error",
          error: { code: "SVC_401", message: "Session expired" },
        }),
      );
      const res = await callRead();
      expect(res.status).toBe("error");
      expect(res.error?.code).toBe("SVC_401");
    },
  );
});
