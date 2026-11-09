/**
 * Onboarding SchoolStep — rendered acceptance for the external-school-only
 * confirmation defect ("We couldn't save this school connection. Nothing was
 * changed." on iPad):
 *   • external school typed + NO district candidate selected → the confirm
 *     CTA is enabled and the PATCH body carries NO districtId/districtName
 *     keys (absent — never null) with dataSource=parent_external_school;
 *   • a server-confirmed success advances onboarding (onConfirmed);
 *   • selected-district control: district rides as strings with
 *     dataSource=nces_database;
 *   • failures stay TYPED: a 403 shows the ownership copy, a 503 shows the
 *     skip-and-return-later copy, and the sanitized support reference
 *     (AIVO-SVC-<status>) is retained on screen — never a generic shrug.
 */
import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

const CANDIDATES = [
  {
    districtId: "4818300",
    districtName: "Mansfield ISD",
    schoolId: null,
    schoolName: null,
    region: "TX",
    confidence: 0.82,
    evidence: ["postal_code_overlap"],
    source: "nces_database",
  },
  {
    districtId: "4816230",
    districtName: "Duncanville ISD",
    schoolId: null,
    schoolName: null,
    region: "TX",
    confidence: 0.4,
    evidence: ["postal_code_overlap"],
    source: "nces_database",
  },
];

const mockResolve = jest.fn(async () => ({
  status: "success" as const,
  data: {
    requiresConfirmation: true,
    queryKind: "zip" as const,
    candidates: CANDIDATES,
    frameworkFallback: { framework: "TEKS", status: "standards_aligned", jurisdiction: "US-TX" },
  },
}));

let mockConfirmResult: unknown = { status: "success", data: { learnerId: "l1", affiliation: {}, confirmed: true } };
const mockConfirm = jest.fn(async () => mockConfirmResult);

/** Curriculum-hub read the post-confirmation truth panel performs (§C):
 *  default is the honest fallback — district identified, NOTHING published. */
const DEFAULT_HUB_RESULT = {
  status: "success",
  data: {
    learnerId: "l1",
    affiliation: { districtId: "4818300", districtName: "Mansfield ISD", confirmed: true },
    subjects: [
      {
        subject: "math",
        state: "STANDARDS_ALIGNED",
        source: null,
        nowLearning: null,
        framework: "Texas Essential Knowledge and Skills",
        deliveryMode: null,
        degradationReason: null,
        fallbackUsed: true,
        request: null,
        upcoming: [],
        resolverUnavailable: false,
      },
    ],
    versions: [],
    affiliationHistory: [],
    readOnly: false,
  },
};
let mockHubResult: unknown = DEFAULT_HUB_RESULT;
const mockGetHub = jest.fn(async () => mockHubResult);

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      resolveAffiliation: (...args: unknown[]) => mockResolve(...(args as [])),
      confirmAffiliation: (...args: unknown[]) => mockConfirm(...(args as [])),
      getCurriculumHub: (...args: unknown[]) => mockGetHub(...(args as [])),
    },
  };
});

import { SchoolStep } from "@mobile/components/onboarding/SchoolStep";

async function renderSchoolBoundStep() {
  const onConfirmed = jest.fn();
  const onSkip = jest.fn();
  render(<SchoolStep learnerId="l1" who="Ana" onConfirmed={onConfirmed} onSkip={onSkip} />);

  fireEvent.press(screen.getByText("Attends a school"));
  fireEvent.changeText(screen.getByLabelText("ZIP / postal code"), "76063");
  fireEvent.press(screen.getByText("Find school districts"));
  await screen.findByText("Mansfield ISD");
  return { onConfirmed, onSkip };
}

describe("school name input", () => {
  it.each([
    ["rehydrated name", { externalSchool: { name: "Rehydrated School" } }, "Rehydrated School"],
    ["no initial binding", undefined, ""],
  ])("uses an uncontrolled input with the expected default for %s", (_label, initialBinding, expectedDefault) => {
    render(
      <SchoolStep
        learnerId="l1"
        who="Ana"
        variant="collect"
        fixedMode="in_school"
        initialBinding={initialBinding}
        onCollect={jest.fn()}
      />,
    );

    const input = screen.getByPlaceholderText("School name");
    expect(input.props).not.toHaveProperty("value");
    expect(input.props.defaultValue).toBe(expectedDefault);
  });
});

describe("school search input remounts", () => {
  it("restores location fields after a mode switch without changing defaults while typing", async () => {
    render(<SchoolStep learnerId="l1" who="Ana" />);
    fireEvent.press(screen.getByText("Attends a school"));

    const fields = [
      ["school-country-input", "US", "CA"],
      ["school-zip-input", "", "K1A 0B1"],
      ["school-city-input", "", "Ottawa"],
      ["school-region-input", "", "ON"],
    ];
    for (const [id, initial, text] of fields) {
      fireEvent.changeText(screen.getByTestId(id), text);
      expect(screen.getByTestId(id).props).not.toHaveProperty("value");
      expect(screen.getByTestId(id).props.defaultValue).toBe(initial);
    }

    fireEvent.press(screen.getByText("Homeschooled"));
    expect(screen.queryByTestId("school-country-input")).toBeNull();
    fireEvent.press(screen.getByText("Attends a school"));

    for (const [id, , text] of fields) {
      expect(screen.getByTestId(id).props).not.toHaveProperty("value");
      expect(screen.getByTestId(id).props.defaultValue).toBe(text);
    }
    fireEvent.changeText(screen.getByTestId("school-city-input"), "Toronto");
    expect(screen.getByTestId("school-city-input").props.defaultValue).toBe("Ottawa");
    fireEvent.press(screen.getByText("Find school districts"));
    await waitFor(() => expect(mockResolve).toHaveBeenCalledWith({
      country: "CA",
      postalCode: "K1A 0B1",
      city: "Toronto",
      region: "ON",
    }));
  });

  it("restores the district-name query after a mode switch", async () => {
    await renderSchoolBoundStep();
    fireEvent.press(screen.getByText(/None of these/));
    fireEvent.changeText(screen.getByLabelText("District name"), "Mansfield");
    expect(screen.getByLabelText("District name").props.defaultValue).toBe("");

    fireEvent.press(screen.getByText("Homeschooled"));
    expect(screen.queryByLabelText("District name")).toBeNull();
    fireEvent.press(screen.getByText("Attends a school"));

    const input = screen.getByLabelText("District name");
    expect(input.props).not.toHaveProperty("value");
    expect(input.props.defaultValue).toBe("Mansfield");
    fireEvent.changeText(input, "Duncanville");
    expect(screen.getByLabelText("District name").props.defaultValue).toBe("Mansfield");
    fireEvent.press(screen.getAllByText("Find school districts")[1]);
    await waitFor(() => expect(mockResolve).toHaveBeenLastCalledWith({
      country: "US",
      city: "Duncanville",
      schoolName: "Duncanville",
    }));
  });
});

beforeEach(() => {
  mockResolve.mockClear();
  mockConfirm.mockClear();
  mockGetHub.mockClear();
  mockHubResult = DEFAULT_HUB_RESULT;
  mockConfirmResult = { status: "success", data: { learnerId: "l1", affiliation: {}, confirmed: true } };
});

describe("external-school-only confirmation", () => {
  it("enables the CTA, sends NO district keys, and advances on server success", async () => {
    const { onConfirmed } = await renderSchoolBoundStep();

    // No candidate picked — type the out-of-directory school instead.
    fireEvent.changeText(screen.getByPlaceholderText("School name"), "Collin Powell Elementary");

    // Unchecked confirmation gate: the CTA must be inert.
    fireEvent.press(screen.getByText("Confirm school"));
    expect(mockConfirm).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText("Yes, this is my child's district and school"));
    fireEvent.press(screen.getByText("Confirm school"));

    await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1));
    const [learnerId, payload] = mockConfirm.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(learnerId).toBe("l1");
    // The defect's exact contract: the keys are ABSENT, not null.
    expect("districtId" in payload).toBe(false);
    expect("districtName" in payload).toBe(false);
    expect(payload.externalSchool).toEqual({ name: "Collin Powell Elementary", type: "public" });
    expect(payload.confirmed).toBe(true);
    expect((payload.evidence as Record<string, unknown>).dataSource).toBe("parent_external_school");

    // Server-confirmed write → the CURRICULUM TRUTH panel (never a silent
    // advance): district identification is not curriculum connection, so the
    // honest fallback renders and the parent explicitly continues.
    await waitFor(() => expect(mockGetHub).toHaveBeenCalledWith("l1"));
    await screen.findByTestId("school-curriculum-status-fallback");
    expect(onConfirmed).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId("school-curriculum-continue"));
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });

  it("control: a picked district rides as strings with the NCES data source", async () => {
    const { onConfirmed } = await renderSchoolBoundStep();

    fireEvent.press(screen.getByText("Mansfield ISD"));
    fireEvent.press(screen.getByText("Yes, this is my child's district and school"));
    fireEvent.press(screen.getByText("Confirm school"));

    await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1));
    const [, payload] = mockConfirm.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(payload.districtId).toBe("4818300");
    expect(payload.districtName).toBe("Mansfield ISD");
    expect((payload.evidence as Record<string, unknown>).dataSource).toBe("nces_database");
    expect((payload.evidence as Record<string, unknown>).pickedRank).toBe(0);
    await screen.findByTestId("school-curriculum-status");
    fireEvent.press(screen.getByTestId("school-curriculum-continue"));
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });
});

describe("typed confirmation failures (no more one-boolean shrug)", () => {
  async function confirmWithFailure(error: Record<string, unknown>) {
    const handles = await renderSchoolBoundStep();
    mockConfirmResult = { status: "error", error };
    fireEvent.changeText(screen.getByPlaceholderText("School name"), "Collin Powell Elementary");
    fireEvent.press(screen.getByText("Yes, this is my child's district and school"));
    fireEvent.press(screen.getByText("Confirm school"));
    await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1));
    return handles;
  }

  it("403 shows the ownership copy and retains the sanitized reference", async () => {
    const { onConfirmed } = await confirmWithFailure({
      code: "SVC_403",
      message: "identity request failed",
      ref: "AIVO-SVC-403",
    });
    expect(
      await screen.findByText("This learner is not connected to the current parent account."),
    ).toBeTruthy();
    // The REAL error reference stays visible (dev/staging builds).
    expect(screen.getByText("Reference: AIVO-SVC-403")).toBeTruthy();
    expect(onConfirmed).not.toHaveBeenCalled();
  });

  it("503 shows the temporarily-unavailable copy (skip stays available)", async () => {
    const { onConfirmed, onSkip } = await confirmWithFailure({
      code: "SVC_503",
      message: "identity request failed",
      ref: "AIVO-SVC-503",
    });
    expect(
      await screen.findByText("School connection is temporarily unavailable. You may skip and return later."),
    ).toBeTruthy();
    expect(screen.getByText("Reference: AIVO-SVC-503")).toBeTruthy();
    expect(onConfirmed).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText("Skip for now"));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });

  it("400 validation shows the review-your-selection copy", async () => {
    await confirmWithFailure({ code: "SVC_400", message: "identity request failed", ref: "AIVO-SVC-400" });
    expect(
      await screen.findByText(
        "Some school information could not be validated. Review the district and school selection.",
      ),
    ).toBeTruthy();
  });
});

describe("unambiguous district selection (red-team AIVO P0 §B)", () => {
  it("cards carry explicit radio state; a tap renders the check + Selected district + summary", async () => {
    await renderSchoolBoundStep();

    const card = screen.getByTestId("school-district-4818300");
    expect(card.props.accessibilityRole).toBe("radio");
    expect(card.props.accessibilityState).toMatchObject({ selected: false, checked: false });
    expect(screen.queryByTestId("school-district-selected-indicator")).toBeNull();
    expect(screen.queryByTestId("school-district-summary")).toBeNull();

    fireEvent.press(card);

    // The selected card is unmistakable: purple check + "Selected district".
    expect(screen.getByTestId("school-district-selected-indicator")).toBeTruthy();
    expect(screen.getByTestId("school-district-4818300").props.accessibilityState).toMatchObject({
      selected: true,
      checked: true,
    });
    expect(screen.getByTestId("school-district-4818300").props.accessibilityLabel).toBe(
      "Mansfield ISD, selected",
    );
    // Persistent summary above the confirmation gate — honest by construction.
    const summary = screen.getByTestId("school-district-summary");
    expect(summary).toBeTruthy();
    expect(screen.getByText("Mansfield ISD, TX")).toBeTruthy();
    expect(screen.getByText("District pacing")).toBeTruthy();
    expect(screen.getByText("Not connected yet")).toBeTruthy();
    // The unselected peer still shows its empty radio, no indicator.
    expect(screen.getByTestId("school-district-4816230").props.accessibilityState).toMatchObject({
      selected: false,
    });
  });

  it("changing the ZIP explicitly clears the selected district", async () => {
    await renderSchoolBoundStep();
    fireEvent.press(screen.getByTestId("school-district-4818300"));
    expect(screen.getByTestId("school-district-selected-indicator")).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText("ZIP / postal code"), "75001");

    expect(screen.queryByTestId("school-district-selected-indicator")).toBeNull();
    expect(screen.queryByTestId("school-district-summary")).toBeNull();
  });

  it("changing the schooling mode explicitly clears the selected district", async () => {
    await renderSchoolBoundStep();
    fireEvent.press(screen.getByTestId("school-district-4818300"));
    expect(screen.getByTestId("school-district-selected-indicator")).toBeTruthy();

    fireEvent.press(screen.getByText("A mix of both"));

    expect(screen.queryByTestId("school-district-selected-indicator")).toBeNull();
  });
});

describe("curriculum truth contract (red-team AIVO P0 §C)", () => {
  async function confirmPickedDistrict() {
    const handles = await renderSchoolBoundStep();
    fireEvent.press(screen.getByTestId("school-district-4818300"));
    fireEvent.press(screen.getByText("Yes, this is my child's district and school"));
    fireEvent.press(screen.getByText("Confirm school"));
    await waitFor(() => expect(mockConfirm).toHaveBeenCalledTimes(1));
    return handles;
  }

  it("district identified but NOTHING published → honest standards fallback, never a connected claim", async () => {
    await confirmPickedDistrict();

    await screen.findByTestId("school-curriculum-status-fallback");
    expect(screen.getByText("District identified")).toBeTruthy();
    expect(screen.getByText("Mansfield ISD")).toBeTruthy();
    expect(screen.getByText("Using Texas Essential Knowledge and Skills")).toBeTruthy();
    expect(screen.getByText(/District pacing is not connected yet/)).toBeTruthy();
    expect(screen.queryByTestId("school-curriculum-status-connected")).toBeNull();
  });

  it("a PUBLISHED district assignment (server-computed state) renders the connected claim", async () => {
    mockHubResult = {
      status: "success",
      data: {
        learnerId: "l1",
        affiliation: { districtId: "4818300", districtName: "Mansfield ISD", confirmed: true },
        subjects: [
          {
            subject: "math",
            state: "DISTRICT_CONNECTED",
            source: { type: "district_curriculum", id: "asg-1", versionId: "MISD-2026-v3", status: "published", authority: "Mansfield ISD" },
            nowLearning: null,
            framework: "Texas Essential Knowledge and Skills",
            deliveryMode: null,
            degradationReason: null,
            fallbackUsed: false,
            request: null,
            upcoming: [],
            resolverUnavailable: false,
          },
        ],
        versions: [],
        affiliationHistory: [],
        readOnly: false,
      },
    };
    await confirmPickedDistrict();

    await screen.findByTestId("school-curriculum-status-connected");
    expect(screen.getByText("Connected to Mansfield ISD curriculum")).toBeTruthy();
    expect(screen.getByText("Source version: MISD-2026-v3")).toBeTruthy();
  });

  it("a failed hub read is shown honestly and never blocks onboarding", async () => {
    mockHubResult = { status: "error", error: { code: "SVC_503" } };
    const { onConfirmed } = await confirmPickedDistrict();

    await screen.findByTestId("school-curriculum-status-fallback");
    expect(
      screen.getByText(/We couldn't check the curriculum connection right now/),
    ).toBeTruthy();
    fireEvent.press(screen.getByTestId("school-curriculum-continue"));
    expect(onConfirmed).toHaveBeenCalledTimes(1);
  });
});
