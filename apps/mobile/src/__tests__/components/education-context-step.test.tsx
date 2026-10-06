import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

/**
 * Education-context step (CTX program) — rendered-component pins for the
 * mobile Parent Assessment's FIRST step:
 *
 *  1. the parent flow OPENS with the education-context step; non-parent
 *     respondents keep the unchanged section flow (no mode ask anywhere);
 *  2. homeschool / not_in_school never see a district search — they get the
 *     honest no-school note; in_school embeds the collect-mode SchoolStep
 *     WITHOUT a second schooling-mode selector;
 *  3. the hybrid subject grid writes the structured EDU-SUBJECTS value and
 *     tracks progress;
 *  4. Continue saves the plain-value bag through the SAME section PATCH the
 *     other steps use (bare ids, educationContext section), and a missing
 *     mode blocks locally before any save.
 *
 * Copy resolves from the real message catalogs via the i18n shim's default
 * English path — the assertions lock shipped copy, not key echoes.
 */

const learnerId = "l-ada";

jest.mock("@mobile/shared", () => {
  const ReactActual = require("react");
  return {
    api: {
      getOrCreateParentAssessment: jest.fn(),
      patchAssessmentSection: jest.fn(),
      submitAssessment: jest.fn(),
      resolveAffiliation: jest.fn(),
      confirmAffiliation: jest.fn(),
      getCurriculumHub: jest.fn(),
    },
    useResult: (fetcher: () => Promise<unknown>, deps: unknown[] = []) => {
      const [state, setState] = ReactActual.useState({ status: "loading" });
      ReactActual.useEffect(() => {
        let alive = true;
        fetcher().then((r: unknown) => {
          if (alive) setState(r);
        });
        return () => {
          alive = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, deps);
      return { ...state, reload: () => {} };
    },
  };
});

jest.mock("@mobile/lib/offline", () => ({
  assessmentSubmitOutbox: {
    enqueue: jest.fn(async () => ({})),
    pending: jest.fn(async () => null),
  },
  flushAssessmentSubmits: jest.fn(async () => {}),
}));

import { AssessmentForm } from "@mobile/components/AssessmentForm";
import { api } from "@mobile/shared";

const getMock = api.getOrCreateParentAssessment as unknown as jest.Mock;
const patchMock = api.patchAssessmentSection as unknown as jest.Mock;

function arrangeDraft(answers: Record<string, unknown> = {}) {
  getMock.mockResolvedValue({
    status: "success",
    data: { learnerId, answers, completedSections: [], submitted: false, syncStatus: "draft" },
  });
  patchMock.mockResolvedValue({ status: "success", data: { saved: true } });
}

function renderForm(role: "parent" | "teacher" = "parent") {
  render(
    <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 0, left: 0 }}>
      <AssessmentForm
        learnerId={learnerId}
        learnerName="Ada"
        respondentRole={role}
        continueLabel="Done"
        onComplete={jest.fn()}
      />
    </SafeAreaInsetsContext.Provider>,
  );
}

beforeEach(() => {
  jest.clearAllMocks();
});

test("(1) the parent flow opens with the education-context step; teacher flow does not", async () => {
  arrangeDraft();
  renderForm("parent");
  // The one schooling-mode question renders first…
  expect(await screen.findByText("Enrolled in a school")).toBeTruthy();
  expect(screen.getByText("Homeschooled")).toBeTruthy();

  screen.unmount();
  arrangeDraft();
  renderForm("teacher");
  await waitFor(() => expect(screen.queryByText("Enrolled in a school")).toBeNull());
});

test("(2) homeschool: no district search, the honest no-school note instead", async () => {
  arrangeDraft();
  renderForm("parent");
  fireEvent.press(await screen.findByText("Homeschooled"));
  expect(screen.queryByText("Find school districts")).toBeNull();
  expect(
    screen.getByText(/No school connection is needed for this choice/),
  ).toBeTruthy();
});

test("(2) in_school embeds the collect-mode school details WITHOUT a second mode selector", async () => {
  arrangeDraft();
  renderForm("parent");
  fireEvent.press(await screen.findByText("Enrolled in a school"));
  // The embedded details form's location search renders…
  expect(await screen.findByText("Find school districts")).toBeTruthy();
  expect(screen.getByTestId("edu-grade-chip-3")).toBeTruthy();
  // …but the editor's own mode ask must NOT (one mode-ask surface).
  expect(screen.queryByText(/attend school right now/i)).toBeNull();
  // And no confirm CTA exists here — confirmation is the assessment's own
  // EDU-CONFIRM act; nothing persists from this step.
  expect(screen.queryByText("Confirm school")).toBeNull();
});

test("(3) the hybrid subject grid writes the structured value and tracks progress", async () => {
  arrangeDraft();
  renderForm("parent");
  fireEvent.press(await screen.findByText("A mix of school and home"));
  expect(await screen.findByText("0 of 8 subjects mapped")).toBeTruthy();

  const mathRow = screen.getByLabelText("Math");
  const schoolToggle = mathRow.findAll(
    (node) => node.props.accessibilityRole === "radio",
  )[0];
  fireEvent.press(schoolToggle);
  expect(await screen.findByText("1 of 8 subjects mapped")).toBeTruthy();
});

test("(4) Continue saves the plain-value bag through the shared section PATCH", async () => {
  arrangeDraft();
  renderForm("parent");
  fireEvent.press(await screen.findByText("Homeschooled"));
  fireEvent.press(screen.getByText(/I confirm this reflects our current arrangement/));
  fireEvent.press(screen.getByText("Continue"));

  await waitFor(() => expect(patchMock).toHaveBeenCalledTimes(1));
  const [id, section, bag] = patchMock.mock.calls[0];
  expect(id).toBe(learnerId);
  expect(section).toBe("educationContext");
  expect(bag).toMatchObject({
    "EDU-MODE": "homeschool",
    "EDU-CONFIRM": "confirm_accurate",
    // Inapplicable structured values are EXPLICITLY cleared, never omitted
    // (the section PATCH merges — omission would keep stale state).
    "EDU-SCHOOL": "",
    "EDU-SUBJECTS": "",
  });
});

test("(4) a missing mode blocks locally — no save, the honest field error", async () => {
  arrangeDraft();
  renderForm("parent");
  await screen.findByText("Enrolled in a school");
  fireEvent.press(screen.getByText("Continue"));
  expect(await screen.findByText("Needs an answer")).toBeTruthy();
  expect(patchMock).not.toHaveBeenCalled();
});
