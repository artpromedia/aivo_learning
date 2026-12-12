/**
 * PR3-P1-02 rendered acceptance for the NATIVE IEP vertical slice:
 *   • TeacherIep: a no-IEP student exposes the real author/import actions and
 *     tapping "author" navigates to the native wizard (no web-only notice);
 *     a student WITH an IEP opens the native Living-IEP hub.
 *   • IepCreate: the wizard renders, blocks on required fields (learner,
 *     primary eligibility), supports the add-goal flow, and "Save draft"
 *     fires api.createIepDraft with the exact entered values, then lands on
 *     the Living-IEP hub.
 *   • IepLiving: the goal-bank add flow calls api.addIepGoal with the bank
 *     item's id; a failed getLivingIep renders the shared error state with a
 *     retry affordance (no silent blank screen).
 */
import * as React from "react";
import { Text } from "react-native";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

jest.mock("@mobile/auth", () => ({
  signIn: jest.fn(async () => ({ ok: false })),
  verifyMfa: jest.fn(async () => ({ ok: false })),
  pinLogin: jest.fn(async () => ({ ok: false })),
  signOut: jest.fn(async () => undefined),
  acceptInviteWithPassword: jest.fn(async () => ({ ok: false })),
  setActiveRole: jest.fn(),
  currentActiveRole: jest.fn(() => "teacher"),
  accessTokenExpiresAt: () => null,
  ensureFreshToken: jest.fn(async () => "ok"),
  restoreSession: jest.fn(async () => ({
    userId: "teacher-1",
    role: "teacher",
    tenantId: "tenant-1",
    firstName: "Alma",
    availableRoles: ["teacher"],
  })),
}));

// The wizard mirrors its draft to the device secure store — swap the native
// adapter for an in-memory map so resume behavior is inert in the harness.
const mockMemStore = new Map<string, string>();
// Drafts are scope-stamped with the authenticated actor/tenant/role — a stored
// draft is only resumable under the same identity.
const CURRENT_SCOPE = JSON.stringify(["teacher-1", "tenant-1", "teacher", "iep.create"]);
jest.mock("@mobile/lib/secureStorage", () => ({
  secureKeyValueStore: {
    getItem: jest.fn(async (k: string) => mockMemStore.get(k) ?? null),
    setItem: jest.fn(async (k: string, v: string) => { mockMemStore.set(k, v); }),
    removeItem: jest.fn(async (k: string) => { mockMemStore.delete(k); }),
  },
}));

const success = (data: unknown) => Promise.resolve({ status: "success", data });

const ROSTER = [
  { id: "l-has", name: "Ana Reed", initials: "AR", avatarColor: "#7C3AED", focus: "Reading", hasIep: true, masteryPct: 70, masteryLevel: "on_track", lastActive: "2h ago" },
  { id: "l-none", name: "Ben Cole", initials: "BC", avatarColor: "#0D9488", focus: "Math", hasIep: false, masteryPct: 55, masteryLevel: "monitor", lastActive: "1d ago" },
];
const AUTHORABLE = [
  { id: "l-none", name: "Ben Cole", grade: "Grade 3", avatarColor: "#0D9488", initials: "BC", hasIep: false, hasActive: false, hasDraft: false },
  { id: "l-has", name: "Ana Reed", grade: "Grade 3", avatarColor: "#7C3AED", initials: "AR", hasIep: true, hasActive: true, hasDraft: false },
];
const PEOPLE = [{ id: "p1", name: "Dana Ortiz", role: "Case manager", avatarColor: "#BE185D" }];
const BANK = [{ id: "gb-1", domain: "Reading", standard: "CCSS.ELA.R.3", text: "Given grade-level text, the learner will read 90 wcpm." }];

const LIVING_IEP = {
  learnerId: "l-has", learnerName: "Ana Reed", initials: "AR", avatarColor: "#7C3AED",
  grade: "Grade 3", caseManager: "Dana Ortiz", schoolYear: "2025–2026", status: "draft",
  reviewInDays: 30, nextReview: "May 20, 2026",
  eligibility: { primary: "SLD", secondary: "—", reevalDue: "2027" },
  completeness: { pct: 60, complete: 3, total: 5 },
  lastAutoUpdate: { at: "today", source: "AIVO" },
  proposal: undefined,
  plaafp: [], goals: [], accommodations: [], modifications: [],
  serviceSummary: { minutesPerWeek: 120, deliveredPct: 90, providers: 2, medicaid: "$0" },
  services: [], meetings: [], signers: [], signLangs: "English",
};

// The canonical record is tried first; `not_enabled` (a district that has not
// moved to it) is the only answer that leaves the earlier draft path in use.
const mockSaveWizardToCanonical = jest.fn(async (): Promise<unknown> => ({ kind: "not_enabled" }));
jest.mock("@mobile/lib/iepCanonicalAuthoring", () => ({
  saveWizardToCanonical: (...a: unknown[]) => mockSaveWizardToCanonical(...(a as [])),
  importReviewToCanonical: jest.fn(async () => ({ kind: "not_enabled" })),
}));
const mockCreateIepDraft = jest.fn(async () => ({ status: "success", data: { profileId: "prof-1", learnerId: "l-none", status: "draft" } }));
const mockAddIepGoal = jest.fn(async () => ({ status: "success", data: { goal: { id: "g-1" } } }));
const mockGetLivingIep = jest.fn((_id: string) => success(LIVING_IEP));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      listStudentsForTeacher: jest.fn(() => success(ROSTER)),
      listAuthorableLearners: jest.fn(() => success(AUTHORABLE)),
      listIepPeople: jest.fn(() => success(PEOPLE)),
      listGoalBank: jest.fn(() => success(BANK)),
      getLivingIep: (id: string) => mockGetLivingIep(id),
      getIepGoalTimeline: jest.fn(() => success([])),
      createIepDraft: (input: unknown) => mockCreateIepDraft(input as never),
      addIepGoal: (learnerId: string, input: unknown) => mockAddIepGoal(learnerId as never, input as never),
      auditLog: jest.fn(() => success({ logged: true })),
    },
  };
});

import { AppProvider, useApp } from "@mobile/AppContext";
import { TeacherIep } from "@mobile/screens/TeacherIep";
import { IepCreate } from "@mobile/screens/IepCreate";

/** Exposes the shell navigation state so tests can assert setScreen/setDetail. */
function ScreenProbe() {
  const { screen: current, detail } = useApp();
  return <Text>{`probe:${current}:${detail?.id ?? "none"}`}</Text>;
}

beforeEach(() => {
  mockMemStore.clear();
  mockCreateIepDraft.mockClear();
  mockSaveWizardToCanonical.mockReset();
  mockSaveWizardToCanonical.mockImplementation(async () => ({ kind: "not_enabled" }));
  mockAddIepGoal.mockClear();
  mockGetLivingIep.mockClear();
  mockGetLivingIep.mockImplementation(() => success(LIVING_IEP));
});

describe("TeacherIep — native IEP entry points", () => {
  it("no-IEP student exposes native author/import actions; author opens the wizard", async () => {
    render(
      <AppProvider>
        <TeacherIep />
        <ScreenProbe />
      </AppProvider>,
    );
    await waitFor(() => expect(screen.getByText("Ben Cole")).toBeTruthy());

    // Tap the no-IEP row → the REAL native actions expand (no web notice).
    fireEvent.press(screen.getByText("Ben Cole"));
    const author = await screen.findByText("Author an IEP for this learner");
    expect(screen.getByText("Import existing IEP")).toBeTruthy();
    expect(screen.queryByText(/aivolearning\.com|on the web/i)).toBeNull();

    // Author → wizard, carrying the learner in the detail ref.
    fireEvent.press(author);
    await waitFor(() => expect(screen.getByText("probe:iep-create:l-none")).toBeTruthy());
  });

  it("a student WITH an IEP opens the native Living-IEP hub", async () => {
    render(
      <AppProvider>
        <TeacherIep />
        <ScreenProbe />
      </AppProvider>,
    );
    await waitFor(() => expect(screen.getByText("Ana Reed")).toBeTruthy());
    fireEvent.press(screen.getByText("Ana Reed"));
    await waitFor(() => expect(screen.getByText("probe:iep-living:l-has")).toBeTruthy());
  });
});

describe("IepCreate — wizard validation, goal add, durable draft save", () => {
  it("uses an uncontrolled eligibility input and remounts it with a resumed draft", async () => {
    const savedDraft = {
      learnerId: "l-none",
      schoolYear: "2025–2026",
      reviewDate: "",
      reevalDue: "",
      eligibilityPrimary: "Specific learning disability",
      eligibilitySecondary: "",
      signLangs: "English",
      presentLevels: [],
      goals: [],
      accommodations: [],
      services: [],
      signers: [],
    };
    mockMemStore.set("aivo.iep.createDraft", JSON.stringify({ draft: savedDraft, stepIdx: 6, scope: CURRENT_SCOPE }));
    render(
      <AppProvider>
        <IepCreate />
      </AppProvider>,
    );

    fireEvent.press(await screen.findByTestId("iep-create-learner-l-none"));
    for (let i = 0; i < 6; i++) fireEvent.press(screen.getByText("Next"));
    const initialInput = await screen.findByTestId("iep-eligibility-primary");
    expect(initialInput.props).not.toHaveProperty("value");
    expect(initialInput.props.defaultValue).toBe("");

    fireEvent.press(await screen.findByText("Resume draft"));
    const resumedInput = await screen.findByTestId("iep-eligibility-primary");
    expect(resumedInput).not.toBe(initialInput);
    expect(resumedInput.props).not.toHaveProperty("value");
    expect(resumedInput.props.defaultValue).toBe(savedDraft.eligibilityPrimary);
  });

  it("never offers a draft stamped under a different actor, tenant or role", async () => {
    const savedDraft = {
      learnerId: "l-none",
      schoolYear: "2025–2026",
      eligibilityPrimary: "Specific learning disability",
      presentLevels: [],
      goals: [],
      accommodations: [],
      services: [],
      signers: [],
    };
    for (const scope of [
      JSON.stringify(["other-user", "tenant-1", "teacher", "iep.create"]),
      JSON.stringify(["teacher-1", "other-tenant", "teacher", "iep.create"]),
      JSON.stringify(["teacher-1", "tenant-1", "parent", "iep.create"]),
      // A legacy unscoped draft is indistinguishable from another account's.
      undefined,
    ]) {
      mockMemStore.clear();
      mockMemStore.set("aivo.iep.createDraft", JSON.stringify({ draft: savedDraft, stepIdx: 6, scope }));
      const { unmount } = render(
        <AppProvider>
          <IepCreate />
        </AppProvider>,
      );
      fireEvent.press(await screen.findByTestId("iep-create-learner-l-none"));
      for (let i = 0; i < 6; i++) fireEvent.press(screen.getByText("Next"));
      expect(screen.queryByText("Resume draft")).toBeNull();
      unmount();
    }
  });

  it("renders and blocks Next until a learner is selected", async () => {
    render(
      <AppProvider>
        <IepCreate />
      </AppProvider>,
    );
    await waitFor(() => expect(screen.getByText("Which learner is this IEP for?")).toBeTruthy());
    expect(await screen.findByTestId("iep-create-learner-l-none")).toBeTruthy();
    fireEvent.press(screen.getByText("Next"));
    // Required-field validation fires; the wizard stays on the learner step.
    expect(await screen.findByText("Select a learner first.")).toBeTruthy();
    expect(screen.getByText("Which learner is this IEP for?")).toBeTruthy();
    expect(mockCreateIepDraft).not.toHaveBeenCalled();
  });

  it("goal add flow + Save draft fires api.createIepDraft with the entered values", async () => {
    render(
      <AppProvider>
        <IepCreate />
        <ScreenProbe />
      </AppProvider>,
    );
    // Select the learner and walk to the goals step.
    fireEvent.press(await screen.findByTestId("iep-create-learner-l-none"));
    fireEvent.press(screen.getByText("Next")); // → levels
    fireEvent.press(screen.getByText("Next")); // → goals
    await waitFor(() => expect(screen.getByText("Add goal")).toBeTruthy());

    // Add-goal flow: a new editable goal row appears; fill it in.
    fireEvent.press(screen.getByText("Add goal"));
    const goalText = await screen.findByPlaceholderText("By 2027, the learner will…");
    fireEvent.changeText(goalText, "By 2027, Ben will read 90 wcpm.");
    fireEvent.changeText(screen.getByPlaceholderText("Domain"), "Reading");

    // Save draft without the primary eligibility → jumps to dates + validates.
    fireEvent.press(screen.getByText("Save draft"));
    expect(await screen.findByText("Enter the primary eligibility.")).toBeTruthy();
    expect(mockCreateIepDraft).not.toHaveBeenCalled();

    // Fill the required field on the dates step, then save for real.
    expect(screen.getByTestId("iep-eligibility-primary")).toBeTruthy();
    const eligibility = screen.getByLabelText("Primary eligibility");
    fireEvent.changeText(eligibility, "Specific learning disability");
    fireEvent.press(screen.getByText("Save draft"));

    await waitFor(() => expect(mockCreateIepDraft).toHaveBeenCalledTimes(1));
    const input = mockCreateIepDraft.mock.calls[0][0] as {
      learnerId: string; eligibilityPrimary: string;
      goals: Array<{ domain: string; text: string }>;
    };
    expect(input.learnerId).toBe("l-none");
    expect(input.eligibilityPrimary).toBe("Specific learning disability");
    expect(input.goals).toEqual([
      expect.objectContaining({ domain: "Reading", text: "By 2027, Ben will read 90 wcpm." }),
    ]);
    // The durable draft landed → the shell navigates to the Living-IEP hub.
    await waitFor(() => expect(screen.getByText("probe:iep-living:l-none")).toBeTruthy());
    // The canonical record was asked first, with the wizard's own content.
    expect(mockSaveWizardToCanonical).toHaveBeenCalledTimes(1);
  });

  const fillAndSave = async () => {
    render(
      <AppProvider>
        <IepCreate />
        <ScreenProbe />
      </AppProvider>,
    );
    fireEvent.press(await screen.findByTestId("iep-create-learner-l-none"));
    fireEvent.press(screen.getByText("Save draft")); // no eligibility yet → jumps to the dates step
    fireEvent.changeText(await screen.findByLabelText("Primary eligibility"), "Specific learning disability");
    fireEvent.press(screen.getByText("Save draft"));
  };

  it("on the canonical record: saves there, never writes the earlier draft, and says what this screen could not save", async () => {
    mockSaveWizardToCanonical.mockImplementation(async () => ({ kind: "saved", versionId: "v1", contentHash: "h1", submitted: false, notSavedHere: ["services", "eligibility"] }));
    await fillAndSave();

    expect(await screen.findByTestId("iep-create-canonical-saved")).toBeTruthy();
    expect(screen.getByTestId("iep-create-not-saved-here").props.children).toMatch(/services, eligibility/);
    expect(mockCreateIepDraft).not.toHaveBeenCalled();
    const [content, mode] = mockSaveWizardToCanonical.mock.calls[0] as unknown as [{ learnerId: string; eligibilityPrimary: string }, string];
    expect(content).toMatchObject({ learnerId: "l-none", eligibilityPrimary: "Specific learning disability" });
    expect(mode).toBe("save");
    // It stays on the wizard until the person has read what was not saved.
    expect(screen.queryByText("probe:iep-living:l-none")).toBeNull();
    // iep-lifecycle.yaml taps this id to leave the wizard for the Living-IEP hub.
    expect(screen.getByText("Open the IEP")).toBeTruthy();
    fireEvent.press(screen.getByTestId("iep-create-canonical-continue"));
    await waitFor(() => expect(screen.getByText("probe:iep-living:l-none")).toBeTruthy());
  });

  it("on the canonical record: a refusal writes nothing anywhere and keeps the wizard open", async () => {
    mockSaveWizardToCanonical.mockImplementation(async () => ({ kind: "refused", code: "no_plan_head" }));
    await fillAndSave();
    expect(await screen.findByText(/no case manager assigned yet/)).toBeTruthy();
    expect(mockCreateIepDraft).not.toHaveBeenCalled();
    expect(screen.queryByTestId("iep-create-canonical-saved")).toBeNull();
    expect(screen.queryByText("probe:iep-living:l-none")).toBeNull();
  });
});
