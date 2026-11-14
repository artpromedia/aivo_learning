/**
 * GEN-ED Curriculum Alignment (ADR 0013) — parent Curriculum tab rendered
 * acceptance:
 *   • the affiliation header shows the confirmed district + school year;
 *   • the 10-state badge renders dot+TEXT, and STANDARDS_ALIGNED ALWAYS
 *     carries the "School pacing is not connected." disclaimer (a standards
 *     match must never read as a school connection — design invariant);
 *   • request actions: resend fires the real api write; cancel is two-tap
 *     (arm → confirm) and only the confirm tap fires the write.
 */
import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ scenario: "populated" }),
}));

const mockRequestRow = {
  id: "req-1",
  learnerId: "l1",
  subject: "reading",
  gradeLevel: "3",
  courseName: null,
  academicYear: "2026-2027",
  term: null,
  message: null,
  status: "SENT",
  declineReason: null,
  teacherUserId: null,
  teacherEmail: "teacher@school.org",
  expiresAt: "2026-08-15T00:00:00Z",
  linkedVersionId: null,
  statusEvents: [],
  createdAt: "2026-07-20T00:00:00Z",
};

const mockHub = {
  learnerId: "l1",
  affiliation: {
    schoolingMode: "public",
    districtId: "d1",
    districtName: "Springfield USD",
    schoolId: null,
    externalSchool: null,
    academicYear: "2026-2027",
    status: "confirmed",
    confirmed: true,
    parentConfirmedAt: "2026-07-01T00:00:00Z",
  },
  subjects: [
    {
      subject: "math",
      state: "STANDARDS_ALIGNED",
      source: { type: "jurisdictional_curriculum", id: null, versionId: null, status: null, authority: "CA" },
      nowLearning: null,
      framework: "CA-CCSS",
      deliveryMode: null,
      degradationReason: null,
      fallbackUsed: null,
      request: null,
      upcoming: [],
      resolverUnavailable: false,
    },
    {
      subject: "reading",
      state: "TEACHER_REQUESTED",
      source: null,
      nowLearning: null,
      framework: null,
      deliveryMode: null,
      degradationReason: null,
      fallbackUsed: null,
      request: { id: "req-1", status: "SENT", teacherEmail: "teacher@school.org", expiresAt: "2026-08-15T00:00:00Z" },
      upcoming: [],
      resolverUnavailable: false,
    },
  ],
  versions: [],
  affiliationHistory: [],
  readOnly: false,
};

const mockResend = jest.fn(async () => ({
  status: "success" as const,
  data: { request: { ...mockRequestRow }, emailDelivery: { status: "sent" as const } },
}));
const mockCancel = jest.fn(async () => ({
  status: "success" as const,
  data: { ...mockRequestRow, status: "CANCELLED" },
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      getCurriculumHub: jest.fn(async () => ({ status: "success", data: mockHub })),
      listCurriculumRequests: jest.fn(async () => ({ status: "success", data: [mockRequestRow] })),
      // CTX canonical resolved context (web context-setup-card parity):
      // incomplete → the finish-setup note must render ONLY the missing facts.
      getEducationContext: jest.fn(async () => ({
        status: "success",
        data: {
          learnerId: "l1",
          schoolingMode: "in_school",
          academicYear: "2026-2027",
          curriculumFramework: null,
          scheduleRhythm: null,
          subjectSourcePolicies: {},
          facts: { schooling_mode: "confirmed", affiliation: "unconfirmed" },
          complete: false,
          missing: ["affiliation"],
        },
      })),
      resendCurriculumRequest: (id: string) => mockResend(id as never),
      cancelCurriculumRequest: (id: string) => mockCancel(id as never),
    },
  };
});

// 5d/5e sections live in this tab now; these suites are about the hub, so
// both reads answer quietly (no sources, no plans). Their own behaviour is
// covered in curriculum-tab-alignment.test.tsx.
jest.mock("@/lib/api/curriculum-effective-sources", () => ({
  getEffectiveSources: jest.fn(async () => ({
    status: "success",
    data: { learnerId: "l1", weekStart: "2026-11-09", weekEnd: "2026-11-15", degraded: false, readOnly: false, sources: [] },
  })),
}));
jest.mock("@/lib/api/weekly-plans", () => ({
  ...jest.requireActual("@/lib/api/weekly-plans"),
  listWeeklyPlansWithAccess: jest.fn(async () => ({ status: "success", data: { plans: [], readOnly: false } })),
}));

import { CurriculumTab } from "@mobile/components/CurriculumTab";

describe("CurriculumTab (parent curriculum hub)", () => {
  it("renders the affiliation header, the state badges, and the STANDARDS_ALIGNED disclaimer", async () => {
    render(<CurriculumTab learnerId="l1" name="Ana" />);

    // Affiliation header: confirmed district + school year.
    expect(await screen.findByText("Springfield USD")).toBeTruthy();
    expect(screen.getByText("2026-2027")).toBeTruthy();

    // 10-state badge is text, not color-only — and the standards state ALWAYS
    // carries the pacing disclaimer sentence.
    expect(screen.getByText("Aligned to CA-CCSS standards")).toBeTruthy();
    expect(screen.getByText("School pacing is not connected.")).toBeTruthy();

    // The requested subject shows its request status as reviewed, localized
    // copy — never the backend's raw enum token (audit UI-STR-03).
    expect(screen.getAllByText("Request sent").length).toBeGreaterThan(0);
    expect(screen.queryByText(/\bSENT\b/)).toBeNull();
  });

  it("resend fires the real write; cancel needs the explicit second (confirm) tap", async () => {
    render(<CurriculumTab learnerId="l1" name="Ana" />);
    await screen.findByText("Springfield USD");

    fireEvent.press(screen.getByText("Resend"));
    await waitFor(() => expect(mockResend).toHaveBeenCalledWith("req-1"));

    // First tap only ARMS the cancel — no write yet.
    fireEvent.press(screen.getByText("Cancel request"));
    expect(mockCancel).not.toHaveBeenCalled();

    // Second (confirm) tap performs the write.
    fireEvent.press(screen.getByText("Cancel request"));
    await waitFor(() => expect(mockCancel).toHaveBeenCalledWith("req-1"));
  });

  it("CTX: an incomplete canonical context renders the finish-setup note naming ONLY the missing facts", async () => {
    render(<CurriculumTab learnerId="l1" name="Ana" />);
    await screen.findByText("Springfield USD");

    // Same copy as the web context-setup-card, missing facts interpolated
    // with the shared fact labels ("affiliation" → "school connection").
    expect(await screen.findByTestId("context-setup-card")).toBeTruthy();
    expect(screen.getByText("Finish setting up the learning context")).toBeTruthy();
    expect(
      screen.getByText(
        "Only what's missing is asked — nothing you've confirmed is asked again. Missing: school connection.",
      ),
    ).toBeTruthy();
  });
});
