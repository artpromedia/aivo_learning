/**
 * D15 Phase 0 — mobile counterparts of S1, S3, and S6:
 *  - S1: Roles with no mobile workspace (counselor, paraprofessional,
 *    case_manager, intervener, school_nurse, admin roles) always land on
 *    WorkspaceHandoff (even outside accountEntryEnabled), never loop back,
 *    name the role/not-set-up status in catalogue words, and offer Sign out
 *    plus a Help contact in all 10 locales.
 *  - S6: ParentIepReviewCanonical renders ALL boundChange patches (even > 6),
 *    marks AI-originated proposals (origin: "iep_agent" | "brain_engine")
 *    explicitly in words, and keeps Grant and Decline equal weight.
 *  - S3: Mobile teacher quizzes, teacher assignments, and caregiver context
 *    reads never turn unknown/failed counts into 0.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

const mockOpenBrowser = jest.fn(async () => ({ type: "opened" }));
jest.mock("expo-web-browser", () => ({
  openBrowserAsync: (...args: unknown[]) => mockOpenBrowser(...args),
}));

const mockLogout = jest.fn();
let mockRole = "counselor";
let mockAvailableRoles = ["counselor"];

jest.mock("@mobile/auth", () => ({
  signIn: jest.fn(async () => ({ ok: false })),
  verifyMfa: jest.fn(async () => ({ ok: false })),
  pinLogin: jest.fn(async () => ({ ok: false })),
  signOut: jest.fn(async () => undefined),
  acceptInviteWithPassword: jest.fn(async () => ({ ok: false })),
  setActiveRole: jest.fn(),
  currentActiveRole: jest.fn(() => mockRole),
  accessTokenExpiresAt: () => null,
  ensureFreshToken: jest.fn(async () => "ok"),
  restoreSession: jest.fn(async () => ({
    userId: "user-1",
    role: mockRole,
    tenantId: "tenant-1",
    firstName: "Sam",
    availableRoles: mockAvailableRoles,
  })),
}));

const mockMemStore = new Map<string, string>();
jest.mock("@mobile/lib/secureStorage", () => ({
  secureKeyValueStore: {
    getItem: jest.fn(async (k: string) => mockMemStore.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => {
      mockMemStore.set(k, v);
    }),
    removeItem: jest.fn(async (k: string) => {
      mockMemStore.delete(k);
    }),
  },
}));

jest.mock("@mobile/AppContext", () => {
  const actual = jest.requireActual("@mobile/AppContext");
  return {
    ...actual,
    useSessionUserId: () => "user-1",
  };
});

const mockListConsents = jest.fn();
jest.mock("@mobile/lib/api/iepCanonical", () => ({
  getCanonicalLearnerOverview: jest.fn(),
  getCanonicalFamilyOverview: jest.fn(),
  listConsents: (id: string) => mockListConsents(id),
  decideConsent: jest.fn(),
  revokeConsent: jest.fn(),
  createAgentSession: jest.fn(),
  createAgentTurn: jest.fn(),
}));

const mockListQuizzes = jest.fn();
jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      listQuizzes: (...a: unknown[]) => mockListQuizzes(...a),
      listStudentsForTeacher: jest.fn(async () => ({ status: "success", data: [] })),
    },
  };
});

import { AppProvider } from "@mobile/AppContext";
import { WorkspaceHandoff } from "@mobile/screens/WorkspaceHandoff";
import { ParentIepReviewCanonical } from "@mobile/screens/ParentIepReviewCanonical";
import { TeacherQuizzes } from "@mobile/screens/TeacherQuizzes";

const OVERVIEW = {
  version: { id: "v-7", versionNumber: 7, effectiveStart: "2026-01-05", effectiveEnd: null },
  goals: [],
  consentsPending: [],
  notices: [],
  meetings: [],
};

beforeEach(() => {
  mockMemStore.clear();
  mockOpenBrowser.mockClear();
  mockLogout.mockClear();
  mockListConsents.mockReset();
  mockListQuizzes.mockReset();
});

describe("D15 Phase 0 S1 (mobile) — roles with no mobile workspace", () => {
  it("App.tsx routes unsupported roles to WorkspaceHandoff unconditionally (not gated on accountEntryEnabled)", () => {
    const appSrc = fs.readFileSync(path.resolve(__dirname, "../../../App.tsx"), "utf8");
    expect(appSrc).not.toMatch(/accountEntryEnabled\(\)\s*&&\s*!\["parent",\s*"caregiver",\s*"teacher",\s*"therapist"\]\.includes\(authRole\)/);
    expect(appSrc).toMatch(/!\["parent",\s*"caregiver",\s*"teacher",\s*"therapist"\]\.includes\(authRole\)\s*\?\s*<WorkspaceHandoff\s*\/>/);
  });

  it.each([
    "counselor",
    "paraprofessional",
    "case_manager",
    "intervener",
    "school_nurse",
  ])("renders not-set-up WorkspaceHandoff with Sign out and Help contact for %s without throwing", async (role) => {
    mockRole = role;
    mockAvailableRoles = [role];
    render(
      <AppProvider>
        <WorkspaceHandoff />
      </AppProvider>,
    );

    expect(await screen.findByTestId("workspace-handoff-root", {}, { timeout: 1500 })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Sign out$/i })).toBeTruthy();
    const helpBtn = screen.getByTestId("workspace-handoff-help");
    fireEvent.press(helpBtn);
    await waitFor(() => expect(mockOpenBrowser).toHaveBeenCalledTimes(1));
    expect(String(mockOpenBrowser.mock.calls[0][0])).toContain("/contact");
  });

  it("provides workspace-handoff help and role-not-set-up keys in all 10 mobile locales", () => {
    const messagesDir = path.resolve(__dirname, "../../messages");
    for (const loc of ["en", "es", "fr", "de", "pt", "ar", "hi", "ja", "ko", "zh"]) {
      const data = JSON.parse(fs.readFileSync(path.join(messagesDir, `${loc}.json`), "utf8")) as {
        mobileFoundation: {
          roleNotSetUpTitle?: string;
          roleNotSetUpBody?: string;
          contactHelp?: string;
          aiProposalLabel?: string;
        };
      };
      expect(data.mobileFoundation.roleNotSetUpTitle?.trim().length).toBeGreaterThan(2);
      expect(data.mobileFoundation.roleNotSetUpBody?.trim().length).toBeGreaterThan(5);
      expect(data.mobileFoundation.contactHelp?.trim().length).toBeGreaterThan(2);
      expect(data.mobileFoundation.aiProposalLabel?.trim().length).toBeGreaterThan(2);
    }
  });
});

describe("D15 Phase 0 S6 (mobile) — consent card lists every change and marks AI origin", () => {
  it("marks AI-originated proposals (iep_agent / brain_engine) and lists all 8 changes without truncation", async () => {
    mockRole = "parent";
    mockAvailableRoles = ["parent"];
    const eightPatches = Array.from({ length: 8 }, (_, idx) => ({
      kind: "add_accommodation",
      accommodation: {
        name: `Support item ${idx + 1}`,
        description: `Detail ${idx + 1}`,
        context: ["instruction"],
        settings: ["classroom"],
        evidence: [],
      },
    }));

    mockListConsents.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "c-ai-1",
          learnerId: "l-1",
          planId: "p-1",
          versionId: "v-7",
          kind: "amendment",
          state: "pending",
          consentText: "I consent to the proposed update.",
          requestedAt: "2026-07-01T00:00:00Z",
          decidedAt: null,
          decidedByPersonId: null,
          decisionMethod: null,
          revokedAt: null,
          revocationReason: null,
          language: "en",
          linkedRecommendationId: "rec-ai-1",
          binding: { planId: "p-1", versionId: "v-7", versionNumber: 7, activeVersionId: "v-7", activeVersionNumber: 7, state: "waiting" },
          boundChange: {
            recommendationId: "rec-ai-1",
            title: "Proposed accommodations update",
            rationale: "Observed across recent sessions.",
            origin: "iep_agent",
            state: "in_review",
            materiality: "material",
            impact: "Adds eight instructional supports.",
            baseVersionId: "v-7",
            baseVersionNumber: 7,
            patches: eightPatches,
            evidenceCount: 4,
            createdAt: "2026-09-10T12:00:00.000Z",
          },
        },
      ],
    });

    render(
      <AppProvider>
        <ParentIepReviewCanonical learnerId="l-1" overview={OVERVIEW as never} reload={jest.fn()} />
      </AppProvider>,
    );

    expect(await screen.findByText("Proposed accommodations update")).toBeTruthy();
    expect(screen.getByTestId("consent-change-ai-origin")).toBeTruthy();
    expect(screen.getByTestId("consent-change-ai-origin")).toHaveTextContent(/AI proposal/i);
    // All 8 changes must be visible (no silent slice(0, 6)).
    expect(screen.getByText(/Support item 1/)).toBeTruthy();
    expect(screen.getByText(/Support item 7/)).toBeTruthy();
    expect(screen.getByText(/Support item 8/)).toBeTruthy();
  });

  it("does not show AI proposal badge for human team_member proposals", async () => {
    mockRole = "parent";
    mockAvailableRoles = ["parent"];
    mockListConsents.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "c-human-1",
          learnerId: "l-1",
          planId: "p-1",
          versionId: "v-7",
          kind: "amendment",
          state: "pending",
          consentText: "I consent.",
          requestedAt: "2026-07-01T00:00:00Z",
          decidedAt: null,
          decidedByPersonId: null,
          decisionMethod: null,
          revokedAt: null,
          revocationReason: null,
          language: "en",
          linkedRecommendationId: "rec-human-1",
          binding: { planId: "p-1", versionId: "v-7", versionNumber: 7, activeVersionId: "v-7", activeVersionNumber: 7, state: "waiting" },
          boundChange: {
            recommendationId: "rec-human-1",
            title: "Team update",
            rationale: "Case manager review.",
            origin: "team_member",
            state: "in_review",
            materiality: "minor",
            impact: "Minor adjustment.",
            baseVersionId: "v-7",
            baseVersionNumber: 7,
            patches: [],
            evidenceCount: 1,
            createdAt: "2026-09-10T12:00:00.000Z",
          },
        },
      ],
    });

    render(
      <AppProvider>
        <ParentIepReviewCanonical learnerId="l-1" overview={OVERVIEW as never} reload={jest.fn()} />
      </AppProvider>,
    );
    expect(await screen.findByText("Team update")).toBeTruthy();
    expect(screen.queryByTestId("consent-change-ai-origin")).toBeNull();
  });
});

describe("D15 Phase 0 S3 (mobile) — unknown or failed counts never render as 0", () => {
  it("TeacherQuizzes omits counts instead of printing 0 when questionCount/submissionCount are missing", async () => {
    mockRole = "teacher";
    mockAvailableRoles = ["teacher"];
    mockListQuizzes.mockResolvedValue({
      status: "success",
      data: [
        {
          id: "q-1",
          title: "Fractions check",
          subject: "Math",
          status: "published",
          questionCount: undefined,
          submissionCount: undefined,
        },
      ],
    });

    render(
      <AppProvider>
        <TeacherQuizzes />
      </AppProvider>,
    );
    expect(await screen.findByText("Fractions check")).toBeTruthy();
    expect(screen.queryByText(/0 questions/i)).toBeNull();
    expect(screen.queryByText(/0 submissions/i)).toBeNull();
  });

  it("CaregiverExtras does not coerce failed sessions/reports reads into 0", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../../screens/CaregiverExtras.tsx"), "utf8");
    expect(src).not.toMatch(/sessionCount:\s*sessions\.data\?\.length\s*\?\?\s*0/);
    expect(src).not.toMatch(/reportCount:\s*reports\.data\?\.length\s*\?\?\s*0/);
  });

  it("TeacherAssignments does not coerce missing scoredCount into 0 graded", () => {
    const src = fs.readFileSync(path.resolve(__dirname, "../../screens/TeacherAssignments.tsx"), "utf8");
    expect(src).not.toMatch(/a\.scoredCount\s*\?\?\s*0/);
  });
});
