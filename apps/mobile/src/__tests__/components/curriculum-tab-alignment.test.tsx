/**
 * Syllabus → Classroom Alignment, native parent (handoff 5d + 5e; contract
 * §4–§5). COMPONENT evidence only: the family-svc responses are mocked at
 * the transport, so the real shared clients (`getEffectiveSources`,
 * `listWeeklyPlansWithAccess`, correct / retry / withdraw / resolve) build
 * the request and adapt the response — what these tests prove is what this
 * screen sends and renders, not what the server does with it.
 *
 * 5d  • the server-resolved class source leads and says why;
 *     • a future-dated item appears ONLY under "Coming next";
 *     • a failed (or shapeless) read shows the degraded banner, keeps the
 *       existing subject cards, and never falls back to an active plan;
 *     • an unknown `kind` renders neutral; read-only viewers get no links.
 * 5e  • an unreadable file never yields an objective (and its name is never
 *       curriculum text); type / photo / retry / remove are real writes
 *       bound to the plan revision; "Take a clearer photo" goes through
 *       expo-image-picker;
 *     • missing week asks only for the week;
 *     • conflict resolution sends BOTH plan ids and BOTH expected revisions;
 *     • a stale revision fails closed (no silent resend);
 *     • read-only renders the facts ("In use" / "Waiting") and no actions.
 */
import * as React from "react";
import { StyleSheet } from "react-native";
import { act, render, screen, fireEvent, waitFor, within } from "@testing-library/react-native";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ scenario: "populated" }),
}));

type Wire = { status: "success"; data: unknown } | { status: "error"; error: { code: string; message?: string; details?: unknown } };

const mockRead = jest.fn<Promise<Wire>, [string]>();
const mockWrite = jest.fn<Promise<Wire>, [string, { method: string; body?: unknown }]>();

jest.mock("@/lib/api/wire/transport", () => ({
  ...jest.requireActual("@/lib/api/wire/transport"),
  viaService: async (_svc: string, path: string, adapt: (wire: unknown) => unknown) => {
    const res = await mockRead(path);
    return res.status === "success" ? { status: "success", data: adapt(res.data) } : res;
  },
  viaServiceWrite: async (
    _svc: string,
    path: string,
    init: { method: string; body?: unknown },
    adapt: (wire: unknown) => unknown,
  ) => {
    const res = await mockWrite(path, init);
    return res.status === "success" ? { status: "success", data: adapt(res.data) } : res;
  },
}));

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
      state: "FALLBACK",
      source: null,
      nowLearning: null,
      framework: null,
      deliveryMode: null,
      degradationReason: null,
      fallbackUsed: null,
      request: null,
      upcoming: [],
      resolverUnavailable: false,
    },
  ],
  versions: [],
  affiliationHistory: [],
  readOnly: false,
};

let mockHubReadOnly = false;
let mockNoSchool = false;
const mockUpload = jest.fn(async (_input: Record<string, unknown>) => ({
  status: "success" as const,
  data: { document: { id: "doc-new", fileName: "weekly-plan-math.jpg" } },
}));
const mockListDocuments = jest.fn(async () => ({
  status: "success" as const,
  data: [{ id: "doc-1", fileName: "week-12-fractions.pdf" }],
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      getCurriculumHub: jest.fn(async () => ({
        status: "success",
        data: {
          ...mockHub,
          readOnly: mockHubReadOnly,
          ...(mockNoSchool
            ? {
                affiliation: {
                  ...mockHub.affiliation,
                  schoolingMode: null,
                  districtId: null,
                  districtName: null,
                  confirmed: false,
                  status: "unconfirmed",
                },
              }
            : {}),
        },
      })),
      listCurriculumRequests: jest.fn(async () => ({ status: "success", data: [] })),
      getEducationContext: jest.fn(async () => ({ status: "success", data: null })),
      uploadCurriculumDocument: (input: Record<string, unknown>) => mockUpload(input),
      listCurriculumDocuments: () => mockListDocuments(),
    },
  };
});

const mockPermission = jest.fn(async () => ({ granted: true }));
const mockCamera = jest.fn(async () => ({
  canceled: false,
  assets: [{ base64: "photo-b64", mimeType: "image/jpeg" }],
}));
jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: () => mockPermission(),
  launchCameraAsync: (options: unknown) => mockCamera(options as never),
}));

import { CurriculumTab } from "@mobile/components/CurriculumTab";

/* ------------------------------ wire fixtures ------------------------------ */

const source = (over: Record<string, unknown>) => ({
  subject: "math",
  kind: "class_source",
  reason: "class_assignment_active",
  versionId: "v1",
  weeklyPlanId: null,
  title: "Grade 3 Math",
  classroomName: "Room 12",
  unit: { id: "u1", title: "Unit 4: Fractions" },
  objectives: [
    { id: "o1", text: "Compare fractions with like denominators" },
    { id: "o2", text: "Place fractions on a number line" },
    { id: "o3", text: "Find equivalent fractions" },
    { id: "o4", text: "Add fractions with like denominators" },
  ],
  comingNext: [],
  ...over,
});

const effective = (sources: unknown[], over: Record<string, unknown> = {}) => ({
  learnerId: "l1",
  weekStart: "2026-11-09",
  weekEnd: "2026-11-15",
  degraded: false,
  readOnly: false,
  sources,
  ...over,
});

const plan = (over: Record<string, unknown>) => ({
  id: "plan-1",
  scopeType: "LEARNER",
  scopeId: "l1",
  subject: "math",
  curriculumVersionId: null,
  documentId: null,
  timezone: "America/Chicago",
  weekStart: "2026-11-09",
  weekEnd: "2026-11-15",
  objectives: [{ id: "wo1", orderIndex: 0, text: "Skip counting by fives" }],
  resourceLinks: [],
  state: "READY",
  status: "active",
  needsCorrection: {},
  conflictWithId: null,
  revision: 1,
  updatedAt: "2026-11-08T10:00:00Z",
  ...over,
});

/** Route the mocked transport. `effective`/`plans` may be a wire body or a full error result. */
function serve({
  effective: effectiveBody,
  plans,
  plansReadOnly,
}: {
  effective: unknown;
  plans?: unknown[] | Wire;
  plansReadOnly?: boolean;
}) {
  mockRead.mockImplementation(async (path: string) => {
    if (path.includes("/curriculum/effective-sources")) {
      const body = effectiveBody as Wire | Record<string, unknown>;
      return (body as Wire).status === "error" ? (body as Wire) : { status: "success", data: body };
    }
    if (path.startsWith("/api/teacher/weekly-plans")) {
      if (plans && !Array.isArray(plans)) return plans;
      return {
        status: "success",
        data: { plans: plans ?? [], ...(plansReadOnly === undefined ? {} : { readOnly: plansReadOnly }) },
      };
    }
    return { status: "error", error: { code: "SVC_404" } };
  });
}

const writeOk = (planBody: Record<string, unknown> = plan({})): Wire => ({ status: "success", data: { plan: planBody } });
const writes = () => mockWrite.mock.calls.map(([path, init]) => ({ path, method: init.method, body: init.body }));
const planReads = () => mockRead.mock.calls.filter(([path]) => path.startsWith("/api/teacher/weekly-plans")).length;

async function renderTab() {
  render(<CurriculumTab learnerId="l1" name="Ana" />);
  await screen.findByText("Springfield USD");
}

beforeEach(() => {
  mockRead.mockReset();
  mockWrite.mockReset();
  mockWrite.mockResolvedValue(writeOk());
  mockUpload.mockClear();
  mockListDocuments.mockClear();
  mockPermission.mockReset();
  mockPermission.mockResolvedValue({ granted: true });
  mockCamera.mockClear();
  mockHubReadOnly = false;
  mockNoSchool = false;
});

// A write re-reads both views; let those reads land inside act() so a test
// never ends with a state update still in flight.
afterEach(async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
});

/* ---------------------------------- 5d ---------------------------------- */

describe("5d — this week per subject (server-resolved effective sources)", () => {
  it("asks the server for this week and shows the class source leading, with the reason line", async () => {
    serve({
      effective: effective([source({ reason: "class_overrides_parent_plan" })]),
      // An active parent plan exists too — the screen must not prefer it.
      plans: [plan({ inUse: false })],
    });
    await renderTab();

    const card = await screen.findByTestId("effective-source-math");
    expect(within(card).getByText("Class plan · Room 12")).toBeTruthy();
    expect(within(card).queryByText("Your weekly plan")).toBeNull();
    expect(
      within(card).getByText(
        "The class plan leads this week, so your weekly plan is not used for lessons. It is still saved.",
      ),
    ).toBeTruthy();
    expect(within(card).getByText(/^This week · /)).toBeTruthy();
    expect(within(card).getByText("Unit 4: Fractions")).toBeTruthy();

    // Up to three objectives, the rest counted — never silently dropped.
    expect(within(card).getByText("Find equivalent fractions")).toBeTruthy();
    expect(within(card).queryByText("Add fractions with like denominators")).toBeNull();
    expect(within(card).getByText("+1 more")).toBeTruthy();

    const effectivePath = mockRead.mock.calls.map(([path]) => path).find((path) => path.includes("effective-sources"));
    expect(effectivePath).toMatch(/^\/api\/family\/learners\/l1\/curriculum\/effective-sources\?weekOf=\d{4}-\d{2}-\d{2}$/);
  });

  it("puts a scheduled item only under Coming next, never in this week's card", async () => {
    serve({
      effective: effective([
        source({
          subject: "reading",
          kind: "none",
          reason: "no_published_source",
          versionId: null,
          title: null,
          classroomName: null,
          unit: null,
          objectives: [],
          comingNext: [
            { kind: "parent_weekly_plan", versionId: null, weeklyPlanId: "plan-9", title: "Poetry week", effectiveFrom: "2026-11-16" },
          ],
        }),
      ]),
    });
    await renderTab();

    const card = await screen.findByTestId("effective-source-reading");
    expect(within(card).getByText("No plan this week")).toBeTruthy();
    expect(within(card).queryByText(/Poetry week/)).toBeNull();
    expect(within(card).queryByText("Your weekly plan")).toBeNull();

    const next = screen.getByTestId("effective-coming-next");
    expect(within(next).getByText("Coming next")).toBeTruthy();
    expect(within(next).getByText(/Poetry week starts .*Not this week\./)).toBeTruthy();
    expect(screen.getAllByText(/Poetry week/)).toHaveLength(1);

    // A mutable viewer gets the 48dp link on the no-plan card.
    const add = within(card).getByTestId("effective-add-reading");
    expect(StyleSheet.flatten(add.props.style).minHeight).toBeGreaterThanOrEqual(48);
    expect(add.props.accessibilityLabel).toBe("Add this week's plan for Reading");
  });

  it("shows the degraded banner when the read fails, keeps the subject cards, and never falls back to an active plan", async () => {
    serve({
      effective: { status: "error", error: { code: "SVC_503" } },
      plans: [plan({ status: "active", inUse: true })],
    });
    await renderTab();

    const banner = await screen.findByTestId("effective-sources-banner");
    expect(within(banner).getByText(/We can't check this week's sources right now\./)).toBeTruthy();

    // No effective card is invented from the active weekly plan.
    expect(screen.queryByTestId("effective-source-math")).toBeNull();
    expect(screen.queryByText("Your weekly plan")).toBeNull();
    expect(screen.queryByText("No plan this week")).toBeNull();
    // The existing subject cards are still the statement on screen.
    expect(screen.getByText("Aligned to CA-CCSS standards")).toBeTruthy();
    expect(screen.getByText("School pacing is not connected.")).toBeTruthy();
  });

  it("treats a 200 without a sources array as unavailable, not as 'no plan'", async () => {
    serve({ effective: { learnerId: "l1", weekStart: "2026-11-09", weekEnd: "2026-11-15" } });
    await renderTab();

    expect(await screen.findByTestId("effective-sources-banner")).toBeTruthy();
    expect(screen.queryByText("No plan this week")).toBeNull();
  });

  it("keeps the answered subjects and warns when the server marks the view degraded", async () => {
    serve({ effective: effective([source({})], { degraded: true }) });
    await renderTab();

    expect(await screen.findByTestId("effective-source-math")).toBeTruthy();
    expect(within(screen.getByTestId("effective-sources-banner")).getByText(/Some subjects couldn't be checked/)).toBeTruthy();
  });

  it("renders an unknown kind and reason neutral — never as a class or parent plan", async () => {
    serve({ effective: effective([source({ kind: "district_feed", reason: "something_new" })]) });
    await renderTab();

    const card = await screen.findByTestId("effective-source-math");
    expect(within(card).getByText("Source not recognised")).toBeTruthy();
    expect(within(card).getByText("We can't explain this source yet.")).toBeTruthy();
    expect(within(card).queryByText(/Class plan/)).toBeNull();
    expect(within(card).queryByText("Your weekly plan")).toBeNull();
  });

  it("read-only viewers see the same cards without links", async () => {
    serve({
      effective: effective(
        [source({ subject: "reading", kind: "none", reason: "no_published_source", unit: null, objectives: [], classroomName: null })],
        { readOnly: true },
      ),
    });
    await renderTab();

    const card = await screen.findByTestId("effective-source-reading");
    expect(within(card).getByText("No plan this week")).toBeTruthy();
    expect(screen.queryByTestId("effective-add-reading")).toBeNull();
    expect(screen.queryByTestId("effective-review-reading")).toBeNull();
  });

  it("'Add this week's plan' opens the typed composer for that subject and creates the plan for this learner", async () => {
    serve({
      effective: effective([
        source({ subject: "reading", kind: "none", reason: "no_published_source", unit: null, objectives: [], classroomName: null }),
      ]),
      plansReadOnly: false,
    });
    await renderTab();

    fireEvent.press(await screen.findByTestId("effective-add-reading"));
    fireEvent.changeText(await screen.findByTestId("weekly-plan-composer-goals"), "Read a poem aloud\n\n  Find the rhyme  ");
    fireEvent.changeText(screen.getByTestId("weekly-plan-composer-week"), "2026-11-10");
    fireEvent.press(screen.getByTestId("weekly-plan-composer-save"));

    await waitFor(() => expect(mockWrite).toHaveBeenCalledTimes(1));
    const [call] = writes();
    expect(call.path).toBe("/api/teacher/weekly-plans");
    expect(call.method).toBe("POST");
    expect(call.body).toMatchObject({
      contextType: "LEARNER",
      contextId: "l1",
      subject: "reading",
      weekOf: "2026-11-10",
      objectives: ["Read a poem aloud", "Find the rhyme"],
    });
  });

  it("a family with no school connection still gets the server-resolved cards and the weekly-plan section", async () => {
    mockNoSchool = true;
    serve({ effective: effective([source({ kind: "parent_weekly_plan", reason: "parent_plan_this_week", classroomName: null })]) });
    render(<CurriculumTab learnerId="l1" name="Ana" />);

    const card = await screen.findByTestId("effective-source-math");
    expect(within(card).getByText("Your weekly plan")).toBeTruthy();
    expect(within(card).getByText("Your weekly plan is in use this week.")).toBeTruthy();
    expect(screen.getByTestId("weekly-plans-toggle")).toBeTruthy();
  });
});

/* ---------------------------------- 5e ---------------------------------- */

describe("5e — weekly-plan recovery and conflict", () => {
  const unreadable = plan({
    id: "plan-u",
    documentId: "doc-1",
    objectives: [],
    state: "NEEDS_CORRECTION",
    status: "needs_correction",
    needsCorrection: { reason: "extraction_failed", missing: ["objectives"] },
    revision: 3,
    inUse: false,
  });

  it("an unreadable file yields no objective, and its name is never shown as curriculum text", async () => {
    serve({ effective: effective([]), plans: [unreadable], plansReadOnly: false });
    await renderTab();

    const card = await screen.findByTestId("weekly-plan-plan-u");
    expect(screen.getByText("1 plan needs you")).toBeTruthy();
    expect(within(card).getByText("We can't read this file yet")).toBeTruthy();
    // The body names the file, says it is saved, and that the name was not used.
    expect(
      await within(card).findByText(
        "“week-12-fractions.pdf” is saved, but we couldn't turn it into text. We did not use the file name as content.",
      ),
    ).toBeTruthy();
    // No objective exists for this plan anywhere on screen.
    expect(screen.queryByText(/First goal/)).toBeNull();
    expect(screen.getAllByText(/week-12-fractions/)).toHaveLength(1);
    expect(screen.queryByText(/^week 12 fractions$/i)).toBeNull();

    expect(within(card).getByText("Type the goals instead")).toBeTruthy();
    expect(within(card).getByText("Take a clearer photo")).toBeTruthy();
    expect(within(card).getByText("Try reading again")).toBeTruthy();
    expect(within(card).getByText("Remove file")).toBeTruthy();
    // Every control is a 48dp target.
    for (const id of ["weekly-plan-type-plan-u", "weekly-plan-photo-plan-u", "weekly-plan-retry-plan-u", "weekly-plan-remove-plan-u", "weekly-plans-toggle"]) {
      expect(StyleSheet.flatten(screen.getByTestId(id).props.style).minHeight).toBeGreaterThanOrEqual(48);
    }
    expect(mockWrite).not.toHaveBeenCalled();
  });

  it("'Type the goals instead' corrects that plan id, bound to the revision on screen", async () => {
    serve({ effective: effective([]), plans: [unreadable], plansReadOnly: false });
    await renderTab();

    fireEvent.press(await screen.findByTestId("weekly-plan-type-plan-u"));
    // Saving with nothing typed is refused locally — no write, no invented goal.
    fireEvent.press(screen.getByTestId("weekly-plan-composer-save"));
    expect(screen.getByText("Add at least one goal.")).toBeTruthy();
    expect(mockWrite).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId("weekly-plan-composer-goals"), "Compare fractions\nName the numerator");
    fireEvent.press(screen.getByTestId("weekly-plan-composer-save"));

    await waitFor(() => expect(mockWrite).toHaveBeenCalledTimes(1));
    expect(writes()[0]).toEqual({
      path: "/api/teacher/weekly-plans/plan-u",
      method: "PATCH",
      body: { objectives: ["Compare fractions", "Name the numerator"], expectedRevision: 3 },
    });
  });

  it("'Take a clearer photo' captures with expo-image-picker, uploads, and retries the read on the new document", async () => {
    serve({ effective: effective([]), plans: [unreadable], plansReadOnly: false });
    await renderTab();

    fireEvent.press(await screen.findByTestId("weekly-plan-photo-plan-u"));

    await waitFor(() => expect(mockWrite).toHaveBeenCalledTimes(1));
    expect(mockPermission).toHaveBeenCalledTimes(1);
    expect(mockCamera).toHaveBeenCalledWith(expect.objectContaining({ base64: true }));
    expect(mockUpload).toHaveBeenCalledWith(
      expect.objectContaining({ contentBase64: "photo-b64", contentType: "image/jpeg", subject: "math" }),
    );
    expect(writes()[0]).toEqual({
      path: "/api/teacher/weekly-plans/plan-u/retry",
      method: "POST",
      body: { expectedRevision: 3, documentId: "doc-new" },
    });
  });

  it("a denied camera permission says so and sends nothing", async () => {
    mockPermission.mockResolvedValue({ granted: false });
    serve({ effective: effective([]), plans: [unreadable], plansReadOnly: false });
    await renderTab();

    fireEvent.press(await screen.findByTestId("weekly-plan-photo-plan-u"));

    expect(await screen.findByText(/Camera access is off\./)).toBeTruthy();
    expect(mockCamera).not.toHaveBeenCalled();
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockWrite).not.toHaveBeenCalled();
  });

  it("'Try reading again' retries, and 'Remove file' withdraws only after the confirm tap — both revision-bound", async () => {
    serve({ effective: effective([]), plans: [unreadable], plansReadOnly: false });
    await renderTab();

    fireEvent.press(await screen.findByTestId("weekly-plan-retry-plan-u"));
    await waitFor(() => expect(mockWrite).toHaveBeenCalledTimes(1));
    expect(writes()[0]).toEqual({
      path: "/api/teacher/weekly-plans/plan-u/retry",
      method: "POST",
      body: { expectedRevision: 3 },
    });

    await screen.findByTestId("weekly-plans-notice");
    fireEvent.press(screen.getByTestId("weekly-plan-remove-plan-u"));
    expect(mockWrite).toHaveBeenCalledTimes(1); // armed only
    expect(screen.getByText("Tap again to remove")).toBeTruthy();
    fireEvent.press(screen.getByTestId("weekly-plan-remove-plan-u"));
    await waitFor(() => expect(mockWrite).toHaveBeenCalledTimes(2));
    expect(writes()[1]).toEqual({
      path: "/api/teacher/weekly-plans/plan-u/withdraw",
      method: "POST",
      body: { expectedRevision: 3 },
    });
  });

  it("missing week asks only for the week; a bad date is refused; a real one corrects the plan", async () => {
    serve({
      effective: effective([]),
      plans: [
        plan({
          id: "plan-w",
          weekStart: null,
          weekEnd: null,
          state: "NEEDS_CORRECTION",
          status: "needs_correction",
          needsCorrection: { reason: "missing_week", missing: ["weekOf"] },
          revision: 2,
        }),
      ],
      plansReadOnly: false,
    });
    await renderTab();

    const card = await screen.findByTestId("weekly-plan-plan-w");
    expect(within(card).getByText("Which week is this plan for?")).toBeTruthy();
    expect(within(card).queryByText("Type the goals instead")).toBeNull();
    expect(screen.queryByTestId("weekly-plan-composer-goals")).toBeNull();

    fireEvent.changeText(screen.getByTestId("weekly-plan-week-plan-w"), "2026-02-31");
    fireEvent.press(screen.getByTestId("weekly-plan-use-plan-w"));
    expect(screen.getByText("Enter a real date as YYYY-MM-DD.")).toBeTruthy();
    expect(mockWrite).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByTestId("weekly-plan-week-plan-w"), "2026-11-12");
    fireEvent.press(screen.getByTestId("weekly-plan-use-plan-w"));
    await waitFor(() => expect(mockWrite).toHaveBeenCalledTimes(1));
    expect(writes()[0]).toEqual({
      path: "/api/teacher/weekly-plans/plan-w",
      method: "PATCH",
      body: { weekOf: "2026-11-12", expectedRevision: 2 },
    });
  });

  it("processing is neutral, safe to leave, and 'Check now' re-reads the list", async () => {
    serve({
      effective: effective([]),
      plans: [plan({ id: "plan-p", documentId: "doc-2", objectives: [], state: "PROCESSING", status: "processing" })],
      plansReadOnly: false,
    });
    await renderTab();

    // Nothing is waiting on the adult, so the section is closed until opened.
    expect(screen.queryByTestId("weekly-plan-plan-p")).toBeNull();
    expect(await screen.findByText("1 current plan")).toBeTruthy();
    fireEvent.press(screen.getByTestId("weekly-plans-toggle"));

    const card = await screen.findByTestId("weekly-plan-plan-p");
    expect(within(card).getByText("Reading")).toBeTruthy();
    expect(within(card).getByText("Reading the file…")).toBeTruthy();
    expect(within(card).getByText("You can leave this screen. The plan finishes on its own.")).toBeTruthy();
    expect(within(card).queryByText("In use")).toBeNull();

    const before = planReads();
    fireEvent.press(within(card).getByTestId("weekly-plan-check-plan-p"));
    await waitFor(() => expect(planReads()).toBe(before + 1));
    expect(mockWrite).not.toHaveBeenCalled();
  });

  const current = plan({ id: "plan-cur", revision: 5, inUse: true, objectives: [{ id: "c1", orderIndex: 0, text: "Skip counting by fives" }] });
  const incoming = plan({
    id: "plan-new",
    state: "CONFLICT",
    status: "conflict",
    conflictWithId: "plan-cur",
    revision: 2,
    inUse: false,
    objectives: [{ id: "n1", orderIndex: 0, text: "Intro to arrays" }],
  });

  it("conflict keeps the current plan until chosen and 'Use the new plan' sends both ids and both expected revisions", async () => {
    serve({ effective: effective([]), plans: [current, incoming], plansReadOnly: false });
    await renderTab();

    const card = await screen.findByTestId("weekly-plan-plan-new");
    expect(within(card).getByText(/^Two Math plans cover /)).toBeTruthy();
    expect(within(card).getByText("Ana keeps the plan already in use until you choose.")).toBeTruthy();
    // Each option carries that plan's first objective, in text and in its label.
    const useNew = within(card).getByTestId("weekly-plan-use-new-plan-new");
    const keep = within(card).getByTestId("weekly-plan-keep-current-plan-new");
    expect(StyleSheet.flatten(useNew.props.style).minHeight).toBeGreaterThanOrEqual(48);
    expect(useNew.props.accessibilityRole).toBe("button");
    expect(within(useNew).getByText("Intro to arrays")).toBeTruthy();
    expect(within(keep).getByText("Skip counting by fives")).toBeTruthy();
    expect(useNew.props.accessibilityLabel).toContain("Use the new plan. Intro to arrays");
    expect(keep.props.accessibilityLabel).toContain("Keep the current plan. Skip counting by fives");
    expect(mockWrite).not.toHaveBeenCalled();

    fireEvent.press(useNew);
    await waitFor(() => expect(mockWrite).toHaveBeenCalledTimes(1));
    expect(writes()[0]).toEqual({
      path: "/api/teacher/weekly-plans/plan-new/resolve-conflict",
      method: "POST",
      body: {
        keepPlanId: "plan-new",
        otherPlanId: "plan-cur",
        expectedRevisions: { "plan-new": 2, "plan-cur": 5 },
      },
    });
  });

  it("'Keep the current plan' sends the same two revisions with the current plan kept", async () => {
    serve({ effective: effective([]), plans: [current, incoming], plansReadOnly: false });
    await renderTab();

    fireEvent.press(await screen.findByTestId("weekly-plan-keep-current-plan-new"));
    await waitFor(() => expect(mockWrite).toHaveBeenCalledTimes(1));
    expect(writes()[0].body).toEqual({
      keepPlanId: "plan-cur",
      otherPlanId: "plan-new",
      expectedRevisions: { "plan-new": 2, "plan-cur": 5 },
    });
  });

  it("offers no choice when the other plan (and so its revision) cannot be loaded", async () => {
    serve({ effective: effective([]), plans: [incoming], plansReadOnly: false });
    await renderTab();

    const card = await screen.findByTestId("weekly-plan-plan-new");
    expect(within(card).getByText(/We can't load the other plan right now/)).toBeTruthy();
    expect(screen.queryByTestId("weekly-plan-use-new-plan-new")).toBeNull();
    expect(screen.queryByTestId("weekly-plan-keep-current-plan-new")).toBeNull();
  });

  it("a stale revision fails closed: says so, re-reads, and does not resend", async () => {
    mockWrite.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", details: { code: "revision_conflict", currentRevision: 6, plan: current } },
    });
    serve({ effective: effective([]), plans: [current, incoming], plansReadOnly: false });
    await renderTab();

    fireEvent.press(await screen.findByTestId("weekly-plan-use-new-plan-new"));
    const before = planReads();
    expect(await screen.findByText(/This plan changed since you opened it\./)).toBeTruthy();
    await waitFor(() => expect(planReads()).toBeGreaterThanOrEqual(before));
    expect(mockWrite).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Your choice is saved.")).toBeNull();
  });

  it("a write re-reads the server-resolved 'this week' view instead of guessing the new winner", async () => {
    serve({ effective: effective([source({})]), plans: [current, incoming], plansReadOnly: false });
    await renderTab();
    const effectiveReads = () => mockRead.mock.calls.filter(([path]) => path.includes("effective-sources")).length;

    fireEvent.press(await screen.findByTestId("weekly-plan-use-new-plan-new"));
    const before = effectiveReads();
    await screen.findByText("Your choice is saved.");
    await waitFor(() => expect(effectiveReads()).toBe(before + 1));
    // Still the server's answer on screen — the client did not relabel it.
    expect(within(screen.getByTestId("effective-source-math")).getByText("Class plan · Room 12")).toBeTruthy();
  });

  it("read-only viewers see the facts labelled In use / Waiting and no actions", async () => {
    serve({
      effective: effective([], { readOnly: true }),
      plans: [
        current,
        plan({ id: "plan-next", weekStart: "2026-11-16", weekEnd: "2026-11-22", status: "scheduled", inUse: false }),
        unreadable,
        incoming,
      ],
      plansReadOnly: true,
    });
    await renderTab();

    expect(await screen.findByTestId("weekly-plans-readonly")).toBeTruthy();
    expect(within(screen.getByTestId("weekly-plan-plan-cur")).getByText("In use")).toBeTruthy();
    expect(within(screen.getByTestId("weekly-plan-plan-next")).getByText("Waiting")).toBeTruthy();
    expect(within(screen.getByTestId("weekly-plan-plan-u")).getByText("Waiting")).toBeTruthy();
    expect(within(screen.getByTestId("weekly-plan-plan-new")).getByText("Waiting")).toBeTruthy();
    expect(screen.getAllByText("In use")).toHaveLength(1);
    // The waiting states are stated as facts…
    expect(within(screen.getByTestId("weekly-plan-plan-u")).getByText("The file is saved but can't be read yet.")).toBeTruthy();
    expect(within(screen.getByTestId("weekly-plan-plan-new")).getByText(/Another plan covers the same week\./)).toBeTruthy();
    // …and no control of any kind is offered.
    for (const label of [
      "Type the goals instead",
      "Take a clearer photo",
      "Try reading again",
      "Remove file",
      "Remove plan",
      "Use this plan",
      "Use the new plan",
      "Keep the current plan",
      "Add this week's plan",
    ]) {
      expect(screen.queryByText(label)).toBeNull();
    }
    expect(screen.queryByTestId("weekly-plans-add")).toBeNull();
    expect(mockWrite).not.toHaveBeenCalled();
  });

  it("the hub's read-only verdict hides actions even when the list does not report one", async () => {
    mockHubReadOnly = true;
    serve({ effective: effective([]), plans: [unreadable] });
    await renderTab();

    expect(await screen.findByTestId("weekly-plan-plan-u")).toBeTruthy();
    expect(screen.queryByText("Type the goals instead")).toBeNull();
    expect(screen.queryByText("Take a clearer photo")).toBeNull();
  });

  it("a failed list read is 'unavailable', never 'no plans'", async () => {
    serve({ effective: effective([]), plans: { status: "error", error: { code: "SVC_503" } } });
    await renderTab();

    fireEvent.press(screen.getByTestId("weekly-plans-toggle"));
    expect(await screen.findByTestId("weekly-plans-unavailable")).toBeTruthy();
    expect(screen.queryByText("No weekly plan covers this week or a later one.")).toBeNull();
    expect(screen.queryByTestId("weekly-plans-add")).toBeNull();
  });

  it("an unknown plan status renders the neutral chip, and 'In use' only ever comes from the server's inUse", async () => {
    serve({
      effective: effective([]),
      plans: [plan({ id: "plan-x", status: "paused_by_admin" }), plan({ id: "plan-a", status: "active" })],
      plansReadOnly: false,
    });
    await renderTab();

    fireEvent.press(screen.getByTestId("weekly-plans-toggle"));
    expect(within(await screen.findByTestId("weekly-plan-plan-x")).getByText("Status not recognised")).toBeTruthy();
    // `status: "active"` with no `inUse` is not reported as in use.
    expect(within(screen.getByTestId("weekly-plan-plan-a")).getByText("Covers this week")).toBeTruthy();
    expect(screen.queryByText("In use")).toBeNull();
  });
});
