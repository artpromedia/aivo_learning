import { describe, it, expect, vi, afterEach } from "vitest";
import * as api from "./index";

/**
 * Regression suite: no sub-app API call may generate a malformed path.
 *
 * Guards the classes called out in the super-app audit: `undefined`/`null`
 * interpolated into URLs, duplicated segments (`/api/api/`, `/api/bff/x/api/x`
 * duplication mistakes beyond the intentional `/api/bff/<svc>/api/<svc>` shape,
 * `/admin/admin/`), double slashes from empty IDs, and unencoded learner ids.
 * It exercises a representative sample of every persona's read/write clients
 * against a recording fetch.
 */

afterEach(() => {
  vi.restoreAllMocks();
});

function recordingFetch(): { urls: string[] } {
  const urls: string[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: unknown) => {
    urls.push(String(input));
    return {
      ok: true,
      status: 200,
      // Superset stub: enough shape for every adapter this suite drives
      // (sendMessage reads wire.message directly).
      json: async () => ({
        status: "success",
        data: {},
        message: { id: "m1", senderUserId: "u1", body: "b", createdAt: "2026-01-01T00:00:00Z" },
      }),
    } as unknown as Response;
  }));
  return { urls };
}

/** A learner id with characters that MUST be percent-encoded in paths. */
const TRICKY_ID = "l rn/er?id";

function assertWellFormed(url: string) {
  // no raw interpolation artifacts
  expect(url).not.toMatch(/undefined/);
  expect(url).not.toMatch(/(^|[^a-zA-Z])null([^a-zA-Z]|$)/);
  // no duplicated api/admin segments
  expect(url).not.toMatch(/\/api\/api\//);
  expect(url).not.toMatch(/\/admin\/admin\//);
  expect(url).not.toMatch(/\/api\/bff\/admin\/api\/admin\//);
  // no empty path segments (double slashes) outside a protocol prefix
  expect(url.replace(/^https?:\/\//, "")).not.toMatch(/\/\//);
}

describe("persona API clients build well-formed paths", () => {
  it("parent/learner-scoped reads encode ids and never emit malformed segments", async () => {
    const { urls } = recordingFetch();
    await api.getLearnerEngagement(TRICKY_ID);
    await api.getMasteryMap(TRICKY_ID);
    await api.listLessonRuns(TRICKY_ID);
    await api.getLearnerDashboard(TRICKY_ID);
    await api.getIEPForLearner(TRICKY_ID);
    await api.getBrainProfile(TRICKY_ID);
    await api.listTeamMembers(TRICKY_ID);
    await api.getActivityFeed(TRICKY_ID);
    await api.listSessions(TRICKY_ID);
    await api.listCalendarEvents(TRICKY_ID, "current");
    await api.listReports(TRICKY_ID);
    await api.listRecommendations(TRICKY_ID);
    expect(urls.length).toBeGreaterThan(0);
    for (const u of urls) {
      assertWellFormed(u);
      // the tricky id must never appear raw
      expect(u).not.toContain(TRICKY_ID);
    }
  });

  it("teacher/therapist session-scoped reads emit no malformed segments", async () => {
    const { urls } = recordingFetch();
    await api.getTeacherKpis();
    await api.listStudentsForTeacher();
    await api.getTeacherReportKpis();
    await api.listTeacherReports();
    await api.getTherapistKpis();
    await api.listTodaySessions();
    await api.listCaseload();
    await api.listTherapySessions();
    await api.listTherapistReports();
    for (const u of urls) assertWellFormed(u);
  });

  it("comms/invite clients encode ids", async () => {
    const { urls } = recordingFetch();
    await api.listConversations();
    await api.listMessages(TRICKY_ID);
    await api.sendMessage(TRICKY_ID, "hello");
    await api.listNotifications();
    await api.respondToInvite(TRICKY_ID, true);
    for (const u of urls) {
      assertWellFormed(u);
      expect(u).not.toContain(TRICKY_ID);
    }
  });

  it("coupon validate/redeem target billing-svc and never leak the code into the URL", async () => {
    const { urls } = recordingFetch();
    await api.validateCoupon("PILOT-ABC123XYZ9");
    await api.redeemCoupon(TRICKY_ID, "PILOT-ABC123XYZ9");
    expect(urls.some((u) => u.includes("/api/bff/billing/api/billing/coupons/validate"))).toBe(true);
    expect(urls.some((u) => u.includes("/api/bff/billing/api/billing/coupons/redeem"))).toBe(true);
    for (const u of urls) {
      assertWellFormed(u);
      // Codes travel in the POST body only — never as a path/query segment
      // (URLs land in access logs; coupon codes must not).
      expect(u).not.toContain("PILOT-ABC123XYZ9");
      expect(u).not.toContain(TRICKY_ID);
    }
  });
});
