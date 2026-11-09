import * as React from "react";
import { Text } from "react-native";
import { render, screen } from "@testing-library/react-native";

/**
 * Harness smoke test — proves jest-expo + React Native Testing Library are wired.
 * Runs via `pnpm --filter @aivo/mobile run test:components` once the dep-gated
 * harness is installed (see jest.config.cjs).
 *
 * Per-persona acceptance tests follow this shape: mock `@/lib/api` to return
 * fixtures, render the screen inside `AppProvider`, then assert UI + that the
 * shared `api.*` function was called. Templates (fill in when the harness is
 * enabled):
 *
 *   • Learner — render <PinGate/>, enter PIN, expect api.pinLogin called → lands learner.
 *   • Parent  — mock listLearnersForParent→3, render <ParentHome/>, expect 3 rows;
 *               mock provisionLearner seat-limit 409, expect blocked state.
 *   • Caregiver — mock 2 learners, render <CaregiverHome/>, tap the 2nd chip,
 *               expect getLearnerEngagement called with the 2nd learner id.
 *   • Teacher — render <ProvisionLearner/>, fill name+guardian, submit,
 *               expect api.provisionLearner called with the entered values.
 *   • Therapist — render <TherapistNotes/>, write a note, save,
 *               expect api.createObservation called (tenant-scoped).
 */
test("RNTL harness renders a component", () => {
  render(<Text>aivo</Text>);
  expect(screen.getByText("aivo")).toBeTruthy();
});
