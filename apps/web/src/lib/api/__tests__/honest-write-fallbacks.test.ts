/**
 * Service-backed writes must fail honestly — even in fixture/demo mode.
 *
 * These functions once fabricated success when their backing service was
 * unconfigured/unreachable and NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK was on
 * (fake READY homework, {purchased:true}, invented XP totals, 0-score quiz
 * "results", "we told your grown-up" with no request created). A user
 * cannot tell an invented confirmation from a real one, so the fixture
 * fallback for a WRITE must be a typed error, never ok(...).
 *
 * LEARNER_CASES were fixed first (learner-reachable); ADULT_CASES close the
 * 2026-07-11 ratchet over the remaining 30 parent/teacher/care-team/admin
 * surfaces (the lint gate's ALLOWLIST is now empty).
 *
 * Static companion: scripts/check-api-no-fabricated-success.mjs (lint gate).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { Result } from "@/lib/contracts/types";
import * as api from "@/lib/api";

type Case = { name: string; call: () => Promise<Result<unknown>>; code: string };

const LEARNER_CASES: Case[] = [
  { name: "uploadHomework", call: () => api.uploadHomework("l1", { textInput: "2+2" }), code: "TUTOR_SERVICE_UNCONFIGURED" },
  { name: "purchaseShopItem", call: () => api.purchaseShopItem("l1", "hat-1", "coins"), code: "ENGAGEMENT_SERVICE_UNCONFIGURED" },
  { name: "awardXp", call: () => api.awardXp("l1", "lesson_completed", 12), code: "ENGAGEMENT_SERVICE_UNCONFIGURED" },
  { name: "logBreak", call: () => api.logBreak("l1", "breathing", 60), code: "ENGAGEMENT_SERVICE_UNCONFIGURED" },
  { name: "requestParentUpgrade", call: () => api.requestParentUpgrade("l1", { tutorKey: "nova" }), code: "BILLING_SERVICE_UNCONFIGURED" },
  { name: "submitQuiz", call: () => api.submitQuiz("q1", { answers: [] }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "requestPinHelp", call: () => api.requestPinHelp("l1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
];

// The 30 former ALLOWLIST entries, batch-fixed 2026-07-11.
const ADULT_CASES: Case[] = [
  // parent / org-admin — identity-svc
  { name: "updateLearner", call: () => api.updateLearner("l1", { name: "Ada" }), code: "IDENTITY_SERVICE_UNCONFIGURED" },
  { name: "provisionLearner", call: () => api.provisionLearner({ name: "Ada", guardianEmail: "g@example.com" }), code: "IDENTITY_SERVICE_UNCONFIGURED" },
  // comms
  { name: "sendMessage", call: () => api.sendMessage("c1", "hello"), code: "COMMS_SERVICE_UNCONFIGURED" },
  { name: "markNotificationRead", call: () => api.markNotificationRead(["n1"]), code: "COMMS_SERVICE_UNCONFIGURED" },
  // reports
  { name: "requestReport", call: () => api.requestReport("l1", "custom"), code: "REPORTS_BACKEND_UNAVAILABLE" },
  // parent — recommendations / calendar / onboarding brain review
  { name: "respondToRecommendation", call: () => api.respondToRecommendation("l1", "r1", "applied"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "createCalendarEvent", call: () => api.createCalendarEvent({ title: "IEP sync", date: "2026-08-01" }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "sendContextToAivo", call: () => api.sendContextToAivo("l1", "loves dinosaurs"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "submitChangeRequest", call: () => api.submitChangeRequest("l1", "remove tag"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  // care-team invites
  { name: "sendInvite", call: () => api.sendInvite({ learnerId: "l1", inviteeEmail: "aunt@example.com", role: "caregiver" }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "remindTeamMember", call: () => api.remindTeamMember("l1", "caregiver", "m1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "revokeTeamMember", call: () => api.revokeTeamMember("l1", "caregiver", "m1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "respondToInvite", call: () => api.respondToInvite("tok-1", true), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "acceptInvite", call: () => api.acceptInvite("tok-1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "declineInvite", call: () => api.declineInvite("tok-1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  // teacher — roster / syllabus
  { name: "uploadSyllabus", call: () => api.uploadSyllabus("syllabus.pdf"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "inviteParent", call: () => api.inviteParent({ learnerId: "l1", parentEmail: "p@example.com" }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "enrollLearner", call: () => api.enrollLearner({ learnerName: "Ada", parentEmail: "p@example.com" }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  // teacher — quiz authoring
  { name: "createQuiz", call: () => api.createQuiz({ title: "Unit 3" }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "updateQuiz", call: () => api.updateQuiz("q1", { status: "published" }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "deleteQuiz", call: () => api.deleteQuiz("q1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "addQuizQuestion", call: () => api.addQuizQuestion("q1", { type: "true_false", prompt: "2+2=4?", correctAnswer: "true" }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "deleteQuizQuestion", call: () => api.deleteQuizQuestion("q1", "qq1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  // teacher — quiz deletion gate (WS5): the impact READ feeds a destructive
  // decision, so its fixture fallback must be a typed error too — invented
  // zero-counts would green-light a delete the server never sanctioned.
  { name: "getQuizImpact", call: () => api.getQuizImpact("q1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  // teacher — gradebook
  { name: "createGradeCategory", call: () => api.createGradeCategory({ name: "Homework", weight: 1 }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "updateGradeCategory", call: () => api.updateGradeCategory("gc1", { weight: 2 }, { ifMatch: "v" }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "deleteGradeCategory", call: () => api.deleteGradeCategory("gc1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "updateGradeAssignment", call: () => api.updateGradeAssignment("ga1", { maxPoints: 10 }, { ifMatch: "v" }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "getGradePolicy", call: () => api.getGradePolicy(), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "createGradeAssignment", call: () => api.createGradeAssignment({ title: "Midterm" }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "deleteGradeAssignment", call: () => api.deleteGradeAssignment("ga1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "saveAssignmentScores", call: () => api.saveAssignmentScores("ga1", [{ learnerId: "l1", pointsEarned: 9 }]), code: "FAMILY_SERVICE_UNAVAILABLE" },
  // care team — observations / IEP
  { name: "createObservation", call: () => api.createObservation({ learnerId: "l1", notes: "great focus today" }), code: "FAMILY_SERVICE_UNAVAILABLE" },
  { name: "contributeToIep", call: () => api.contributeToIep("l1"), code: "FAMILY_SERVICE_UNAVAILABLE" },
];

const CASES: Case[] = [...LEARNER_CASES, ...ADULT_CASES];

describe("service-backed writes fail honestly in fixture mode", () => {
  const originalFlag = process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK = "1";
    fetchMock = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalFlag === undefined) delete process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK;
    else process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK = originalFlag;
  });

  for (const { name, call, code } of CASES) {
    it(`${name} returns a typed error (never fabricated success) when the service is unreachable`, async () => {
      const r = await call();
      expect(fetchMock).toHaveBeenCalled();
      expect(r.status).toBe("error");
      expect(r.error?.code).toBe(code);
      expect((r as { data?: unknown }).data).toBeUndefined();
    });
  }

  it("uploadHomework stays honest with fixture mode OFF too (transport-level error)", async () => {
    delete process.env.NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK;
    const r = await api.uploadHomework("l1", { textInput: "2+2" });
    expect(r.status).toBe("error");
    expect(r.error?.code).toBe("SERVICE_UNREACHABLE");
  });
});
