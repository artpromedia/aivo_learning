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

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      resolveAffiliation: (...args: unknown[]) => mockResolve(...(args as [])),
      confirmAffiliation: (...args: unknown[]) => mockConfirm(...(args as [])),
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

beforeEach(() => {
  mockResolve.mockClear();
  mockConfirm.mockClear();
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

    // Server-confirmed write → onboarding advances.
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledTimes(1));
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
    await waitFor(() => expect(onConfirmed).toHaveBeenCalledTimes(1));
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
