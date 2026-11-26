import { describe, expect, it, vi, beforeEach } from "vitest";

const redirectMock = vi.fn((target: string) => {
  throw new Error(`NEXT_REDIRECT:${target}`);
});
const getSessionMock = vi.fn();

vi.mock("next/navigation", () => ({ redirect: (target: string) => redirectMock(target) }));
vi.mock("@/lib/auth/session", () => ({ getSession: () => getSessionMock() }));
vi.mock("../AssessmentInvitee", () => ({
  AssessmentInvitee: (props: Record<string, unknown>) => ({ type: "AssessmentInvitee", props }),
}));

import InviteeAssessmentPage from "../page";

describe("CMP4: /assessment/[learnerId] adult assessor role guard", () => {
  beforeEach(() => {
    redirectMock.mockClear();
    getSessionMock.mockReset();
  });

  it("redirects unauthenticated visitors to /signin", async () => {
    getSessionMock.mockResolvedValue(null);
    await expect(
      InviteeAssessmentPage({
        params: Promise.resolve({ learnerId: "learner-1" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/signin");
  });

  it("redirects signed-in learners to /learner instead of casting them as caregiver", async () => {
    getSessionMock.mockResolvedValue({ userId: "u-1", role: "learner", tenantId: "t-1" });
    await expect(
      InviteeAssessmentPage({
        params: Promise.resolve({ learnerId: "learner-1" }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow("NEXT_REDIRECT:/learner");
  });

  it("allows parent, caregiver, teacher, and therapist assessors", async () => {
    for (const role of ["parent", "caregiver", "teacher", "therapist"] as const) {
      getSessionMock.mockResolvedValue({ userId: "u-2", role, tenantId: "t-1" });
      const el = (await InviteeAssessmentPage({
        params: Promise.resolve({ learnerId: "learner-1" }),
        searchParams: Promise.resolve({ name: "Leo" }),
      })) as any;
      expect(el.props.role).toBe(role);
      expect(el.props.learnerId).toBe("learner-1");
      expect(el.props.name).toBe("Leo");
    }
  });
});
