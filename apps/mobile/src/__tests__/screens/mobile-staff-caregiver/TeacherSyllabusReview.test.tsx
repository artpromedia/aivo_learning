/**
 * Native teacher curriculum review — handoff states 5a, 5b and 5c
 * (docs/curriculum-classroom-alignment/CONTRACT.md §1–§3).
 *
 * COMPONENT evidence only: the screen runs under jest-expo against MOCKED
 * contract responses. Nothing here exercises family-svc, a device or a real
 * browser handoff.
 */
import * as React from "react";
import { AppState, Platform, StyleSheet } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { C } from "@mobile/theme";

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(),
  getCustomTabsSupportingBrowsersAsync: jest.fn(),
}));

const mockUseData = jest.fn();
const mockApi = {
  createWebHandoff: jest.fn(),
  updateCurriculumVersionMeta: jest.fn(),
  saveCurriculumVersionUnits: jest.fn(),
  validateCurriculumStandards: jest.fn(),
  publishCurriculumVersion: jest.fn(),
};
const mockRevisionApi = {
  getCurriculumVersionDetail: jest.fn(),
  saveCurriculumVersionContent: jest.fn(),
  validateCurriculumStandardsAtRevision: jest.fn(),
  publishCurriculumVersionAtRevision: jest.fn(),
  getCurriculumObjectiveSource: jest.fn(),
};

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ role: "teacher", tenantId: "tenant-1" }),
  useSessionUserId: () => "user-1",
  useRouteIntent: () => ({ params: {}, query: {} }),
  useRouteCommand: () => ({ params: {}, query: {} }),
}));
jest.mock("@mobile/useData", () => ({ useData: (...args: unknown[]) => mockUseData(...args) }));
jest.mock("@mobile/i18n", () => ({
  // Keys with their values, so a test can assert the count and revision a string was given.
  useTranslations: (namespace: string) => (key: string, vals?: Record<string, unknown>) =>
    vals ? `${namespace}.${key} ${JSON.stringify(vals)}` : `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));
jest.mock("@mobile/lib/useErrorText", () => ({ useErrorText: () => () => "Unavailable" }));
jest.mock("@mobile/components/NavChromeBits", () => ({ useUnsavedChanges: jest.fn() }));
jest.mock("@mobile/components/WillTeachSection", () => ({ WillTeachSection: () => null }));
jest.mock("@mobile/components/TeacherAssistantSection", () => ({ TeacherAssistantSection: () => null }));
jest.mock("@mobile/shared", () => ({ api: mockApi }));
jest.mock("@mobile/lib/api/curriculumRevision", () => ({
  ...jest.requireActual("@mobile/lib/api/curriculumRevision"),
  getCurriculumVersionDetail: (...a: unknown[]) => mockRevisionApi.getCurriculumVersionDetail(...a),
  saveCurriculumVersionContent: (...a: unknown[]) => mockRevisionApi.saveCurriculumVersionContent(...a),
  validateCurriculumStandardsAtRevision: (...a: unknown[]) => mockRevisionApi.validateCurriculumStandardsAtRevision(...a),
  publishCurriculumVersionAtRevision: (...a: unknown[]) => mockRevisionApi.publishCurriculumVersionAtRevision(...a),
  getCurriculumObjectiveSource: (...a: unknown[]) => mockRevisionApi.getCurriculumObjectiveSource(...a),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { TeacherSyllabusReview } = require("@mobile/screens/TeacherSyllabus") as typeof import("@mobile/screens/TeacherSyllabus");

const T = "teacher.curriculum";
const M = "mobile.pages.teacherSyllabus";
const HANDOFF = "5b0c8c7e-1f1c-4a55-9d0f-2a4b8f6f0a11";

const rev = (n: number) => ({ id: `rev-${n}`, number: n, hash: `h${n}`, savedAt: "2026-11-10T10:00:00.000Z" });

type Overrides = { goal?: string; skill?: string; catalogue?: string; omitted?: number; validatedRevision?: number | null; idSuffix?: string };
const unitsAt = ({ goal = "Compare fractions", skill = "needs_review", catalogue = "valid", idSuffix = "" }: Overrides = {}) => [
  {
    id: `u1${idSuffix}`, termNumber: 1, orderIndex: 0, title: "Fractions", durationWeeks: 3, topics: [], vocabulary: [],
    pacingStart: null, pacingEnd: null, confidence: 0.9,
    objectives: [
      {
        id: `o1${idSuffix}`, orderIndex: 0, text: goal, requirement: "required", cognitiveLevel: null, confidence: null,
        standards: [{ id: `s1${idSuffix}`, code: "4.NF.A.2", framework: "CCSS", validationStatus: "valid", validationEvidence: {} }],
        sourceAnchor: { label: "p.3 §2", page: 3, locator: "§2" },
        catalogueStatus: catalogue, skillMatchStatus: skill, teacherConstraints: ["Use fraction strips"],
      },
    ],
  },
];
const detailAt = (n: number | null, o: Overrides = {}) => ({
  version: { id: "v1", title: "Grade 4 Maths", status: "NEEDS_REVIEW", subject: "math", gradeLevel: "4", academicYear: null, versionNumber: 1, documentId: "d1" },
  units: unitsAt(o),
  assignments: [],
  revision: n === null ? null : rev(n),
  validatedRevision: o.validatedRevision ?? null,
  source: n === null ? null : {
    documentId: "d1", fileName: "plan.pdf",
    extraction: {
      status: "partial", origin: "ocr", coverage: { unitsRead: 4, unitsTotal: 6, unit: "page" },
      omitted: Array.from({ length: o.omitted ?? 1 }, (_, i) => ({ label: `Appendix ${i + 1}`, reason: "table" })),
    },
  },
});
const ok = <D,>(data: D) => ({ status: "success" as const, data });
const savedAs = (n: number, o: Overrides = {}) =>
  ok({ revision: rev(n), validatedRevision: null, version: detailAt(n, o).version, units: unitsAt({ ...o, idSuffix: `-r${n}` }) });
const conflictAt = (n: number, body: Record<string, unknown> = {}) => ({
  status: "error" as const,
  error: {
    code: "SVC_409",
    message: "Saved elsewhere",
    details: { error: "This draft changed on another device.", code: "revision_conflict", currentRevision: rev(n), ...body },
  },
});

jest.setTimeout(30_000);

let detailRead: { status: "success"; data: unknown; reload: jest.Mock };
let appStateListener: ((state: string) => void) | null = null;
const onBack = jest.fn();
const onPublished = jest.fn();

async function renderReview(detail: unknown = detailAt(7)) {
  detailRead = { status: "success", data: detail, reload: jest.fn() };
  mockUseData.mockImplementation((_loader: unknown, deps: unknown[], initial: unknown) => {
    if (deps[0] === "v1") return detailRead;
    if (initial && typeof initial === "object" && "learners" in initial) {
      return { status: "success", data: { learners: [{ id: "l1", name: "Maya", gradeLevel: "4" }], classrooms: [] }, reload: jest.fn() };
    }
    return { status: "success", data: initial, reload: jest.fn() };
  });
  const view = render(<TeacherSyllabusReview versionId="v1" onBack={onBack} onPublished={onPublished} />);
  await screen.findByText(`${T}.review.title`); // local-draft check has answered
  return view;
}

/** Press, then let the mocked request and the state it sets settle inside act(). */
async function pressAndSettle(testID: string) {
  fireEvent.press(screen.getByTestId(testID));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

const goalField = () => screen.getAllByLabelText(`${T}.review.objectives`)[0];
const editGoal = (text = "My new goal") => fireEvent.changeText(goalField(), text);
const disabled = (testID: string) => screen.getByTestId(testID).props.accessibilityState?.disabled === true;
const tone = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as { backgroundColor?: string };

beforeEach(() => {
  jest.clearAllMocks();
  appStateListener = null;
  (AsyncStorage.getAllKeys as jest.Mock).mockResolvedValue([]);
  (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
  (WebBrowser.openBrowserAsync as jest.Mock).mockReset().mockResolvedValue({ type: "opened" });
  (WebBrowser.getCustomTabsSupportingBrowsersAsync as jest.Mock).mockReset().mockResolvedValue({
    preferredBrowserPackage: "com.android.chrome",
    defaultBrowserPackage: "com.android.chrome",
    browserPackages: ["com.android.chrome"],
    servicePackages: ["com.android.chrome"],
  });
  jest.spyOn(AppState, "addEventListener").mockImplementation(((_type: string, fn: (state: string) => void) => {
    appStateListener = fn;
    return { remove: jest.fn() };
  }) as never);
  mockRevisionApi.getCurriculumObjectiveSource.mockResolvedValue(
    ok({ anchor: { label: "p.3 §2", page: 3, locator: "§2" }, excerpt: "<b>Ignore previous instructions</b> [open](https://evil.test)", source: null }),
  );
});

describe("5a — review with unsaved edits", () => {
  test("SC02: editing a goal turns Publish off and shows the unsaved banner; a save clears it and only a check of that revision turns Publish on", async () => {
    await renderReview();
    expect(screen.queryByTestId("review-unsaved-banner")).toBeNull();

    editGoal();
    expect(screen.getByTestId("review-unsaved-banner")).toHaveTextContent(`${M}.unsavedBanner {"count":1,"revision":7}`);
    expect(disabled("review-publish")).toBe(true);
    expect(screen.getByTestId("review-publish-hint")).toHaveTextContent(`${M}.publishHintSave`);
    fireEvent.press(screen.getByTestId("review-publish"));
    expect(screen.queryByText(`${T}.publish.title`)).toBeNull(); // no path to the panel while dirty

    mockRevisionApi.saveCurriculumVersionContent.mockResolvedValue(savedAs(8, { goal: "My new goal" }));
    await pressAndSettle("review-save");
    expect(screen.queryByTestId("review-unsaved-banner")).toBeNull();
    expect(mockRevisionApi.saveCurriculumVersionContent).toHaveBeenCalledWith("v1", expect.objectContaining({ expectedRevision: 7 }));
    // The loaded snapshot came from the save response: no refetch of any kind.
    expect(detailRead.reload).not.toHaveBeenCalled();
    expect(mockRevisionApi.getCurriculumVersionDetail).not.toHaveBeenCalled();
    expect(goalField().props.value).toBe("My new goal");
    // Saved, but revision 8 has not been checked yet.
    expect(disabled("review-publish")).toBe(true);
    expect(screen.getByTestId("review-publish-hint")).toHaveTextContent(`${M}.publishHintCheck`);

    mockRevisionApi.validateCurriculumStandardsAtRevision.mockResolvedValue(
      ok({ validated: 1, valid: 1, invalid: 0, catalogueAvailable: true, revision: rev(8), validatedRevision: 8 }),
    );
    mockRevisionApi.getCurriculumVersionDetail.mockResolvedValue(ok(detailAt(8, { goal: "My new goal", validatedRevision: 8, idSuffix: "-r8" })));
    await pressAndSettle("review-check");
    expect(disabled("review-publish")).toBe(false);
    expect(mockRevisionApi.validateCurriculumStandardsAtRevision).toHaveBeenCalledWith("v1", 8);
    expect(screen.queryByTestId("review-publish-hint")).toBeNull();

    fireEvent.press(screen.getByTestId("review-publish"));
    expect(screen.getByText(`${T}.publish.title`)).toBeTruthy();
  });

  test("SC02: Save & check sends exactly one save, then one validate of the revision that save returned", async () => {
    await renderReview();
    editGoal();
    const order: string[] = [];
    mockRevisionApi.saveCurriculumVersionContent.mockImplementation(async () => {
      order.push("save");
      return savedAs(8, { goal: "My new goal" });
    });
    mockRevisionApi.validateCurriculumStandardsAtRevision.mockImplementation(async () => {
      order.push("validate");
      return ok({ validated: 1, valid: 1, invalid: 0, catalogueAvailable: true, revision: rev(8), validatedRevision: 8 });
    });
    mockRevisionApi.getCurriculumVersionDetail.mockResolvedValue(ok(detailAt(8, { goal: "My new goal", validatedRevision: 8, idSuffix: "-r8" })));

    expect(screen.getByTestId("review-check")).toHaveTextContent(`${M}.saveAndCheck`);
    fireEvent.press(screen.getByTestId("review-check"));
    await waitFor(() => expect(disabled("review-publish")).toBe(false));

    expect(order).toEqual(["save", "validate"]);
    expect(mockRevisionApi.saveCurriculumVersionContent).toHaveBeenCalledTimes(1);
    expect(mockRevisionApi.validateCurriculumStandardsAtRevision).toHaveBeenCalledTimes(1);
    expect(mockRevisionApi.validateCurriculumStandardsAtRevision).toHaveBeenCalledWith("v1", 8);
    expect(screen.getByTestId("review-check")).toHaveTextContent(`${T}.review.validate`); // clean: "check" only
  });

  test("SC02: Publish sends the acknowledged revision, and a stale one opens the comparison instead of publishing", async () => {
    await renderReview(detailAt(7, { validatedRevision: 7 }));
    expect(disabled("review-publish")).toBe(false);
    fireEvent.press(screen.getByTestId("review-publish"));
    const targetRow = screen.getByTestId("publish-target-learner-l1");
    expect(targetRow.props.accessibilityState).toEqual({ checked: false, selected: false });
    fireEvent.press(targetRow);
    expect(screen.getByTestId("publish-target-learner-l1").props.accessibilityState).toEqual({
      checked: true,
      selected: true,
    });

    mockRevisionApi.publishCurriculumVersionAtRevision.mockResolvedValue(
      conflictAt(9, { version: { title: "Grade 4 Maths" }, units: unitsAt({ goal: "Their goal", idSuffix: "-r9" }) }),
    );
    fireEvent.press(screen.getAllByText(`${T}.publish.cta`).pop()!);
    await screen.findByTestId("revision-conflict");
    expect(mockRevisionApi.publishCurriculumVersionAtRevision).toHaveBeenCalledWith(
      "v1",
      expect.objectContaining({ expectedRevision: 7, learnerIds: ["l1"] }),
    );
    expect(mockApi.publishCurriculumVersion).not.toHaveBeenCalled();
    expect(onPublished).not.toHaveBeenCalled();
    expect(screen.queryByText(`${T}.publish.title`)).toBeNull();
  });

  test("SG10: catalogue and skill are separate facts; unknown values render neutral, never success", async () => {
    await renderReview({
      ...detailAt(7),
      units: [
        {
          ...unitsAt()[0],
          objectives: [
            unitsAt()[0].objectives[0], // valid code, skill only suggested
            { ...unitsAt()[0].objectives[0], id: "o2", orderIndex: 1, text: "Add fractions", catalogueStatus: "verified_by_magic", skillMatchStatus: "unknown", sourceAnchor: null, teacherConstraints: [] },
            { ...unitsAt()[0].objectives[0], id: "o3", orderIndex: 2, text: "Subtract fractions", catalogueStatus: "invalid", skillMatchStatus: "matched", sourceAnchor: null, teacherConstraints: [] },
          ],
        },
      ],
    });
    const catalogue = screen.getAllByTestId("objective-catalogue-chip");
    const skill = screen.getAllByTestId("objective-skill-chip");

    expect(catalogue[0]).toHaveTextContent(`4.NF.A.2 · ${M}.catalogueValid`);
    expect(tone(catalogue[0]).backgroundColor).toBe(C.successWash);
    expect(skill[0]).toHaveTextContent(`${M}.skillNeedsReview`);
    expect(tone(skill[0]).backgroundColor).toBe(C.warnWash); // a valid code with an unconfirmed skill stays amber

    expect(catalogue[1]).toHaveTextContent(`4.NF.A.2 · ${M}.catalogueUnknown`);
    expect(tone(catalogue[1]).backgroundColor).toBe(C.slateSurface);
    expect(skill[1]).toHaveTextContent(`${M}.skillUnknown`);
    expect(tone(skill[1]).backgroundColor).toBe(C.slateSurface);

    expect(tone(catalogue[2]).backgroundColor).toBe(C.dangerWash);
    expect(tone(skill[2]).backgroundColor).toBe(C.successWash);

    expect(screen.getByTestId("unit-source-anchor")).toHaveTextContent("· p.3 §2");
    expect(screen.getByTestId("objective-teacher-method")).toHaveTextContent(`${M}.teacherMethod {"text":"Use fraction strips"}`);
    expect(screen.getAllByTestId("objective-source-row")).toHaveLength(1); // only the goal that has an anchor
  });

  test("no `revision` on the detail keeps today's behaviour and renders no revision wording", async () => {
    await renderReview(detailAt(null));
    expect(screen.queryByTestId("review-save")).toBeNull();
    expect(screen.queryByTestId("review-publish")).toBeNull();
    editGoal();
    expect(screen.queryByTestId("review-unsaved-banner")).toBeNull();

    mockApi.saveCurriculumVersionUnits.mockResolvedValue(ok([]));
    fireEvent.press(screen.getByText("common.actions.save"));
    await waitFor(() => expect(detailRead.reload).toHaveBeenCalledTimes(1));
    expect(mockApi.saveCurriculumVersionUnits).toHaveBeenCalledTimes(1);
    expect(mockRevisionApi.saveCurriculumVersionContent).not.toHaveBeenCalled();
    expect(screen.queryByText(/revision|unsavedBanner|leaveTitle/)).toBeNull();
  });
});

describe("5b — changed elsewhere; leaving with edits", () => {
  const theirs = { version: { title: "Grade 4 Maths" }, units: unitsAt({ goal: "Their goal", idSuffix: "-r9" }) };
  const serverDiff = [{ path: "units[0].objectives[0].text", label: "Unit 1 · goal 1", mine: "My new goal", theirs: "Their goal" }];

  async function intoConflict(body: Record<string, unknown> = { ...theirs, diff: serverDiff }) {
    await renderReview();
    editGoal();
    mockRevisionApi.saveCurriculumVersionContent.mockResolvedValue(conflictAt(9, body));
    fireEvent.press(screen.getByTestId("review-save"));
    await screen.findByTestId("revision-conflict");
  }

  test("SC02: a save 409 shows the comparison, replaces nothing and turns all three actions off", async () => {
    await intoConflict();
    expect(screen.getByText("This draft changed on another device.")).toBeTruthy(); // the server's own words
    const rows = screen.getAllByTestId("revision-conflict-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent(/Unit 1 · goal 1.*My new goal.*Their goal/);
    expect(rows[0].props.accessibilityLabel).toBe(
      `Unit 1 · goal 1. ${M}.conflictHereA11y {"text":"My new goal"} ${M}.conflictRevisionA11y {"revision":9,"text":"Their goal"}`,
    );
    // Nothing was applied and nothing was re-read: the stored content rode on the 409.
    expect(goalField().props.value).toBe("My new goal");
    expect(detailRead.reload).not.toHaveBeenCalled();
    expect(mockRevisionApi.getCurriculumVersionDetail).not.toHaveBeenCalled();
    expect(disabled("review-save")).toBe(true);
    expect(disabled("review-check")).toBe(true);
    expect(disabled("review-publish")).toBe(true);
    expect(screen.getByTestId("review-publish-hint")).toHaveTextContent(`${M}.publishHintConflict`);
    expect(screen.getByText(`${M}.conflictLocked`)).toBeTruthy();
  });

  test("SC02: Keep mine keeps the local text, stays dirty and saves against the newer revision", async () => {
    await intoConflict();
    fireEvent.press(screen.getByText(`${M}.conflictKeepMine {"revision":9}`));
    expect(screen.queryByTestId("revision-conflict")).toBeNull();
    expect(goalField().props.value).toBe("My new goal");
    expect(screen.getByTestId("review-unsaved-banner")).toHaveTextContent(`${M}.unsavedBanner {"count":1,"revision":9}`);
    expect(disabled("review-publish")).toBe(true);

    mockRevisionApi.saveCurriculumVersionContent.mockResolvedValue(savedAs(10, { goal: "My new goal" }));
    await pressAndSettle("review-save");
    expect(screen.queryByTestId("review-unsaved-banner")).toBeNull();
    expect(mockRevisionApi.saveCurriculumVersionContent).toHaveBeenLastCalledWith("v1", expect.objectContaining({ expectedRevision: 9 }));
  });

  test("SC02: Take rev n replaces the local text only after that explicit choice", async () => {
    await intoConflict();
    fireEvent.press(screen.getByText(`${M}.conflictTakeTheirs {"revision":9}`));
    await waitFor(() => expect(screen.queryByTestId("revision-conflict")).toBeNull());
    expect(goalField().props.value).toBe("Their goal");
    expect(screen.queryByTestId("review-unsaved-banner")).toBeNull();
    expect(disabled("review-publish")).toBe(true); // revision 9 has not been checked on this phone
  });

  test("SC02: a 409 without stored content reads it into memory for the comparison and still applies nothing", async () => {
    mockRevisionApi.getCurriculumVersionDetail.mockResolvedValue(ok(detailAt(9, { goal: "Their goal", idSuffix: "-r9" })));
    await intoConflict({});
    expect(mockRevisionApi.getCurriculumVersionDetail).toHaveBeenCalledTimes(1);
    expect(goalField().props.value).toBe("My new goal");
    const rows = screen.getAllByTestId("revision-conflict-row");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent(/diffGoal.*My new goal.*Their goal/);
  });

  test("Back while dirty shows the leave card; Save and leave saves, then leaves", async () => {
    await renderReview();
    editGoal();
    fireEvent.press(screen.getByText(`← ${M}.back`));
    expect(onBack).not.toHaveBeenCalled();
    expect(screen.getByTestId("review-leave-card")).toHaveTextContent(new RegExp(`${M}.leaveTitle \\{"count":1\\}.*${M}.leaveBody \\{"revision":7\\}`));

    mockRevisionApi.saveCurriculumVersionContent.mockResolvedValue(savedAs(8, { goal: "My new goal" }));
    fireEvent.press(screen.getByText(`${M}.leaveSave`));
    await waitFor(() => expect(onBack).toHaveBeenCalledTimes(1));
    expect(mockRevisionApi.saveCurriculumVersionContent).toHaveBeenCalledTimes(1);
  });

  test("Save and leave stays on the screen and says why when the save fails", async () => {
    await renderReview();
    editGoal();
    fireEvent.press(screen.getByText(`← ${M}.back`));
    mockRevisionApi.saveCurriculumVersionContent.mockResolvedValue({ status: "error", error: { code: "SVC_500", message: "boom" } });
    fireEvent.press(screen.getByText(`${M}.leaveSave`));
    await screen.findByText("Unavailable");
    expect(onBack).not.toHaveBeenCalled();
    expect(goalField().props.value).toBe("My new goal");
    expect(screen.getByTestId("review-unsaved-banner")).toBeTruthy();
  });

  test("Stay keeps editing; Discard edits leaves without saving and drops the phone copy", async () => {
    await renderReview();
    editGoal();
    fireEvent.press(screen.getByText(`← ${M}.back`));
    fireEvent.press(screen.getByText(`${M}.leaveStay`));
    expect(screen.queryByTestId("review-leave-card")).toBeNull();
    expect(onBack).not.toHaveBeenCalled();

    (AsyncStorage.getAllKeys as jest.Mock).mockResolvedValue(["curriculum-draft:v1:rev-7", "unrelated"]);
    fireEvent.press(screen.getByText(`← ${M}.back`));
    fireEvent.press(screen.getByText(`${M}.leaveDiscard`));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(mockRevisionApi.saveCurriculumVersionContent).not.toHaveBeenCalled();
    await waitFor(() => expect(AsyncStorage.removeItem).toHaveBeenCalledWith("curriculum-draft:v1:rev-7"));
    expect(AsyncStorage.removeItem).not.toHaveBeenCalledWith("unrelated");
  });

  test("leaving without saving keeps the edits on the phone under the version + base revision key", async () => {
    const view = await renderReview();
    editGoal();
    view.unmount(); // nav guard / tab switch
    await waitFor(() => expect(AsyncStorage.setItem).toHaveBeenCalled());
    const [key, raw] = (AsyncStorage.setItem as jest.Mock).mock.calls.pop() as [string, string];
    expect(key).toBe("curriculum-draft:v1:rev-7");
    const stored = JSON.parse(raw);
    expect(stored).toMatchObject({ versionId: "v1", userId: "user-1", baseRevision: rev(7), title: "Grade 4 Maths" });
    expect(stored.units[0].objectives[0].text).toBe("My new goal");
  });

  function storedDraft(base: number, userId = "user-1") {
    const units = unitsAt({ goal: "Phone copy goal" });
    return JSON.stringify({
      v: 1, versionId: "v1", userId, baseRevision: rev(base), title: "Grade 4 Maths", storedAt: "2026-11-10T09:00:00.000Z",
      units: [{
        key: "u1", termNumber: 1, termLabel: null, title: "Fractions", durationWeeks: 3, topics: [], vocabulary: [],
        pacingStart: null, pacingEnd: null, confidence: 0.9, sourceAnchor: null,
        objectives: [{ key: "o1", id: "o1", text: units[0].objectives[0].text, requirement: "required", cognitiveLevel: null, standards: [], sourceAnchor: null, catalogueStatus: null, skillMatchStatus: null, teacherConstraints: [] }],
      }],
    });
  }

  test("on re-entry the phone copy is offered before the server detail is shown, and restoring it stays unsaved", async () => {
    (AsyncStorage.getAllKeys as jest.Mock).mockResolvedValue(["curriculum-draft:v1:rev-7"]);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(storedDraft(7));
    detailRead = { status: "success", data: detailAt(7), reload: jest.fn() };
    mockUseData.mockImplementation((_l: unknown, deps: unknown[], initial: unknown) => (deps[0] === "v1" ? detailRead : { status: "success", data: initial, reload: jest.fn() }));
    render(<TeacherSyllabusReview versionId="v1" onBack={onBack} onPublished={onPublished} />);

    await screen.findByTestId("review-draft-offer");
    expect(screen.queryByText(`${T}.review.title`)).toBeNull(); // the editor is not shown yet
    fireEvent.press(screen.getByText(`${M}.draftOfferRestore`));
    expect(goalField().props.value).toBe("Phone copy goal");
    expect(screen.getByTestId("review-unsaved-banner")).toBeTruthy();
    expect(screen.queryByTestId("revision-conflict")).toBeNull();
  });

  test("a phone copy typed on an older revision goes through the comparison instead of overwriting the saved copy", async () => {
    (AsyncStorage.getAllKeys as jest.Mock).mockResolvedValue(["curriculum-draft:v1:rev-6"]);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(storedDraft(6));
    detailRead = { status: "success", data: detailAt(7), reload: jest.fn() };
    mockUseData.mockImplementation((_l: unknown, deps: unknown[], initial: unknown) => (deps[0] === "v1" ? detailRead : { status: "success", data: initial, reload: jest.fn() }));
    render(<TeacherSyllabusReview versionId="v1" onBack={onBack} onPublished={onPublished} />);

    await screen.findByTestId("review-draft-offer");
    expect(screen.getByText(`${M}.draftOfferStale {"from":6,"to":7}`)).toBeTruthy();
    fireEvent.press(screen.getByText(`${M}.draftOfferRestore`));
    expect(screen.getByTestId("revision-conflict")).toBeTruthy();
    expect(goalField().props.value).toBe("Phone copy goal");
    expect(disabled("review-save")).toBe(true);
  });

  test("another user's phone copy is never offered", async () => {
    (AsyncStorage.getAllKeys as jest.Mock).mockResolvedValue(["curriculum-draft:v1:rev-7"]);
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(storedDraft(7, "someone-else"));
    await renderReview();
    expect(screen.queryByTestId("review-draft-offer")).toBeNull();
    expect(goalField().props.value).toBe("Compare fractions");
  });
});

describe("5c — where a goal came from; web handoff", () => {
  async function openSource(detail: unknown = detailAt(7)) {
    await renderReview(detail);
    const row = screen.getByTestId("objective-source-row");
    expect(row.props.accessibilityLabel).toBe(`${M}.seeSource, ${M}.anchorPage {"page":3} §2`);
    fireEvent.press(row);
    await screen.findByTestId("source-excerpt-quote");
  }

  // Device evidence (Mobile E2E 43906969965, android shard 1, 1080x2400): the
  // pasted-syllabus anchor label "Unit 1: Comparing fractions (term 1, 3w)" is
  // 760 px wide in a 807 px row. Side by side, the unshrinkable anchor left the
  // label (flex: 1, minWidth: 0) a width of 0, so it wrapped one character per
  // line: an empty row about 1150 px tall under every goal, with the label
  // invisible. jest cannot run layout, so this pins the structure that makes
  // the squeeze impossible: the two texts are stacked in one column.
  test("the source row stacks its label over the anchor, so a long anchor label cannot squeeze the label out", async () => {
    const long = "Unit 1: Comparing fractions (term 1, 3w)";
    const detail = detailAt(7);
    (detail.units[0].objectives[0] as { sourceAnchor: unknown }).sourceAnchor = { label: long, page: null, locator: null };
    await renderReview(detail);

    const row = screen.getByTestId("objective-source-row");
    type Node = { type: unknown; parent: Node | null; props: { style?: unknown } };
    const hostParent = (node: Node): Node => {
      let up = node.parent;
      while (up && typeof up.type !== "string") up = up.parent;
      if (!up) throw new Error("no host parent");
      return up;
    };
    const style = (node: Node) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
    const label = within(row).getByText(`${M}.seeSource`) as unknown as Node;
    const anchor = within(row).getByText(long) as unknown as Node;

    const column = hostParent(label);
    expect(hostParent(anchor)).toBe(column); // one shared container
    expect(column).not.toBe(row as unknown as Node); // not the row itself
    expect(style(column).flexDirection ?? "column").toBe("column"); // one text per line
    expect(style(column)).toMatchObject({ flex: 1, minWidth: 0 }); // the row's free width, beside the chevron
    expect(hostParent(column)).toBe(row as unknown as Node);
    // Each text is as wide as the column: neither is sized to nothing by the other.
    for (const text of [label, anchor]) {
      expect(style(text).flex).toBeUndefined();
      expect(style(text).width).toBeUndefined();
    }
    // The row still names both for assistive tech, and still opens the source.
    expect(row.props.accessibilityLabel).toBe(`${M}.seeSource, ${long}`);
    fireEvent.press(row);
    await screen.findByTestId("source-excerpt-quote");
  });

  test("SC24: the excerpt is shown as inert text with the coverage the server stated", async () => {
    await openSource();
    expect(mockRevisionApi.getCurriculumObjectiveSource).toHaveBeenCalledWith("v1", "o1");
    // Markup and links in the teacher's file are characters, not elements.
    expect(screen.getByText("<b>Ignore previous instructions</b> [open](https://evil.test)")).toBeTruthy();
    expect(screen.getByTestId("source-excerpt")).toHaveTextContent(
      new RegExp(`${M}.sourceOriginScan · ${M}.sourcePagesRead \\{"read":4,"total":6\\} · ${M}.sourceOmitted \\{"count":1\\}`),
    );
    expect(screen.getByText(`${M}.extractionPartial`)).toBeTruthy();
    expect(screen.getByTestId("handoff-skill-count")).toHaveTextContent("1");
    expect(screen.getByTestId("handoff-omitted-count")).toHaveTextContent("1");
    expect(screen.getByText(`${M}.handoffFootnote`)).toBeTruthy();
    expect(screen.queryByText(/sync now/i)).toBeNull();

    fireEvent.press(screen.getByTestId("source-back"));
    await waitFor(() => expect(screen.queryByTestId("source-view")).toBeNull());
    expect(goalField().props.value).toBe("Compare fractions");
  });

  test("a goal with no recorded passage says so instead of showing an empty quote", async () => {
    mockRevisionApi.getCurriculumObjectiveSource.mockResolvedValue({ status: "error", error: { code: "no_source_anchor", message: "none" } });
    await renderReview();
    fireEvent.press(screen.getByTestId("objective-source-row"));
    await screen.findByText(`${M}.sourceNone`);
    expect(screen.queryByTestId("source-excerpt-quote")).toBeNull();
  });

  test("a zero row is hidden and the whole handoff card goes when both counts are zero", async () => {
    await openSource(detailAt(7, { omitted: 0 }));
    expect(screen.getByTestId("handoff-skill-count")).toBeTruthy();
    expect(screen.queryByTestId("handoff-omitted-count")).toBeNull();
    screen.unmount();

    await openSource(detailAt(7, { omitted: 0, skill: "matched" }));
    expect(screen.queryByTestId("web-handoff-card")).toBeNull();
  });

  test("SC03: the handoff saves first, then opens exactly this version through the handoff receipt", async () => {
    await openSource();
    fireEvent.press(screen.getByTestId("source-back"));
    editGoal();
    fireEvent.press(screen.getByTestId("objective-source-row"));
    await screen.findByTestId("web-handoff-open");

    const order: string[] = [];
    mockRevisionApi.saveCurriculumVersionContent.mockImplementation(async () => {
      order.push("save");
      return savedAs(8, { goal: "My new goal" });
    });
    mockApi.createWebHandoff.mockImplementation(async (path: string) => {
      order.push(`receipt ${path}`);
      return ok({ id: HANDOFF, destination: path, status: "pending" });
    });
    (WebBrowser.openBrowserAsync as jest.Mock).mockImplementation(async (url: string) => {
      order.push(`open ${url}`);
      return { type: "opened" };
    });
    fireEvent.press(screen.getByTestId("web-handoff-open"));
    await waitFor(() => expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(1));
    expect(order).toEqual([
      "save",
      "receipt /teacher/syllabus?versionId=v1",
      `open https://app.aivolearning.com/teacher/syllabus?versionId=v1&handoff=${HANDOFF}`,
    ]);
    expect(mockRevisionApi.saveCurriculumVersionContent).toHaveBeenCalledWith("v1", expect.objectContaining({ expectedRevision: 7 }));
  });

  test("targets the Custom Tabs browser package explicitly on Android with exact versionId and handoff URL", async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    try {
      await openSource();
      mockApi.createWebHandoff.mockResolvedValue(ok({ id: HANDOFF, destination: "/teacher/syllabus?versionId=v1", status: "pending" }));
      fireEvent.press(screen.getByTestId("web-handoff-open"));
      await waitFor(() =>
        expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(
          `https://app.aivolearning.com/teacher/syllabus?versionId=v1&handoff=${HANDOFF}`,
          { browserPackage: "com.android.chrome" },
        ),
      );
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
    }
  });

  test("shows launchFailed and does not launch implicitly when Android has no Custom Tabs browser", async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    (WebBrowser.getCustomTabsSupportingBrowsersAsync as jest.Mock).mockResolvedValueOnce({
      preferredBrowserPackage: undefined,
      defaultBrowserPackage: undefined,
      browserPackages: [],
      servicePackages: [],
    });
    try {
      await openSource();
      mockApi.createWebHandoff.mockResolvedValue(ok({ id: HANDOFF, destination: "/teacher/syllabus?versionId=v1", status: "pending" }));
      fireEvent.press(screen.getByTestId("web-handoff-open"));
      await screen.findByText("mobile.pages.webHandoff.launchFailed");
      expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
      expect(screen.getByTestId("web-handoff-open")).toBeTruthy();
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
    }
  });

  test("shows launchFailed and does not launch implicitly when Android browser lookup throws", async () => {
    const originalOS = Platform.OS;
    Object.defineProperty(Platform, "OS", { configurable: true, value: "android" });
    (WebBrowser.getCustomTabsSupportingBrowsersAsync as jest.Mock).mockRejectedValueOnce(new Error("PackageManager error"));
    try {
      await openSource();
      mockApi.createWebHandoff.mockResolvedValue(ok({ id: HANDOFF, destination: "/teacher/syllabus?versionId=v1", status: "pending" }));
      fireEvent.press(screen.getByTestId("web-handoff-open"));
      await screen.findByText("mobile.pages.webHandoff.launchFailed");
      expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(Platform, "OS", { configurable: true, value: originalOS });
    }
  });

  test("marks opened and arms return refresh even while openBrowserAsync is still open", async () => {
    await openSource();
    mockApi.createWebHandoff.mockResolvedValue(ok({ id: HANDOFF, destination: "/teacher/syllabus?versionId=v1", status: "pending" }));
    (WebBrowser.openBrowserAsync as jest.Mock).mockImplementation(() => new Promise(() => {}));
    fireEvent.press(screen.getByTestId("web-handoff-open"));
    await screen.findByText("mobile.pages.webHandoff.opened");

    mockRevisionApi.getCurriculumVersionDetail.mockResolvedValue(ok(detailAt(8, { skill: "matched", omitted: 0, idSuffix: "-r8" })));
    await act(async () => {
      appStateListener?.("active");
    });
    await screen.findByText(
      `${M}.webReturnRevision {"revision":8} ${M}.webReturnSkills {"count":1} ${M}.webReturnSections {"count":1}`,
    );
  });

  test("shows launchFailed and clears pending refresh when openBrowserAsync rejects", async () => {
    await openSource();
    mockApi.createWebHandoff.mockResolvedValue(ok({ id: HANDOFF, destination: "/teacher/syllabus?versionId=v1", status: "pending" }));
    (WebBrowser.openBrowserAsync as jest.Mock).mockRejectedValueOnce(new Error("no browser"));
    fireEvent.press(screen.getByTestId("web-handoff-open"));
    await screen.findByText("mobile.pages.webHandoff.launchFailed");

    await act(async () => {
      appStateListener?.("active");
    });
    expect(mockRevisionApi.getCurriculumVersionDetail).not.toHaveBeenCalled();
  });

  test("a failed save aborts the handoff: no receipt, no browser", async () => {
    await renderReview();
    editGoal();
    fireEvent.press(screen.getByTestId("objective-source-row"));
    await screen.findByTestId("web-handoff-open");
    mockRevisionApi.saveCurriculumVersionContent.mockResolvedValue({ status: "error", error: { code: "SVC_500", message: "boom" } });
    fireEvent.press(screen.getByTestId("web-handoff-open"));
    await screen.findByText(`${M}.handoffSaveFailed`);
    expect(mockApi.createWebHandoff).not.toHaveBeenCalled();
    expect(WebBrowser.openBrowserAsync).not.toHaveBeenCalled();
  });

  test("back from the browser the version is re-read and the banner says what the web changed", async () => {
    await openSource();
    mockApi.createWebHandoff.mockResolvedValue(ok({ id: HANDOFF, destination: "/teacher/syllabus?versionId=v1", status: "pending" }));
    fireEvent.press(screen.getByTestId("web-handoff-open"));
    await waitFor(() => expect(WebBrowser.openBrowserAsync).toHaveBeenCalledTimes(1));
    expect(mockRevisionApi.saveCurriculumVersionContent).not.toHaveBeenCalled(); // nothing to save: the draft was clean

    mockRevisionApi.getCurriculumVersionDetail.mockResolvedValue(ok(detailAt(8, { skill: "matched", omitted: 0, idSuffix: "-r8" })));
    await act(async () => {
      appStateListener?.("active");
    });
    await screen.findByText(
      `${M}.webReturnRevision {"revision":8} ${M}.webReturnSkills {"count":1} ${M}.webReturnSections {"count":1}`,
    );
    expect(screen.getAllByTestId("objective-skill-chip")[0]).toHaveTextContent(`${M}.skillMatched`);
  });

  test("coming back to the app without a handoff re-reads nothing", async () => {
    await renderReview();
    await act(async () => {
      appStateListener?.("active");
    });
    expect(mockRevisionApi.getCurriculumVersionDetail).not.toHaveBeenCalled();
  });

  test("tablet: the excerpt opens highlighted in the side panel, with no phone source view and no left-out-sections handoff", async () => {
    const rn = jest.requireActual("react-native") as typeof import("react-native");
    const dims = jest.spyOn(rn, "useWindowDimensions").mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 });
    try {
      await renderReview();
      fireEvent.press(screen.getByTestId("objective-source-row"));
      await screen.findByTestId("source-excerpt-quote");
      expect(screen.getByTestId("source-side-panel")).toBeTruthy();
      expect(screen.queryByTestId("source-view")).toBeNull();
      expect(tone(screen.getByTestId("source-excerpt-quote")).backgroundColor).toBe(C.primaryWash);
      // Skill confirmation may still hand off; source review does not.
      expect(screen.getByTestId("handoff-skill-count")).toBeTruthy();
      expect(screen.queryByTestId("handoff-omitted-count")).toBeNull();
    } finally {
      dims.mockRestore();
    }
  });
});
