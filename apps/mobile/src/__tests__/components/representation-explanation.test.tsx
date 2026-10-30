import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { parseRepresentationExplanation } from "@/lib/api/explanations";
import { RepresentationExplanationPanel } from "@mobile/components/RepresentationExplanationPanel";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
const valid = { contractVersion: "representation-explanation.v1", asOf: "today", profileFreshness: { status: "withdrawn", asOf: null }, deliveries: [{ requestId: "r", stepId: "s", objectiveLabel: "Fractions", kind: "plain_example", status: "failed", requestedBy: "adult", reasons: [{ code: "asked", label: "Adult asked" }], failureCode: "media_failed", deliveredAt: null }], missingEvidence: [{ code: "update", label: "Profile update missing" }] };

test("absent and invalid reports are unavailable, never empty", () => {
  const view = render(<RepresentationExplanationPanel value={parseRepresentationExplanation(undefined)} />);
  expect(screen.getByText("unavailable")).toBeTruthy();
  view.rerender(<RepresentationExplanationPanel value={parseRepresentationExplanation({})} />);
  expect(screen.getByText("unavailable")).toBeTruthy();
  view.rerender(<RepresentationExplanationPanel value={parseRepresentationExplanation({ ...valid, deliveries: [], missingEvidence: [] })} />);
  expect(screen.getByText("empty")).toBeTruthy();
  expect(screen.queryByText("unavailable")).toBeNull();
});
test("shows recorded reasons, failure, freshness and missing evidence", () => {
  render(<RepresentationExplanationPanel value={parseRepresentationExplanation(valid)} />);
  expect(screen.getByText("Adult asked")).toBeTruthy();
  expect(screen.getByText("Profile update missing")).toBeTruthy();
  expect(screen.getByText("failureCode: media_failed")).toBeTruthy();
  expect(screen.getByText("profileFreshness: withdrawn · profileAsOf: unknown")).toBeTruthy();
});
test("unknown kinds are shown as data", () => {
  render(<RepresentationExplanationPanel value={parseRepresentationExplanation({ ...valid, deliveries: [{ ...valid.deliveries[0], kind: "toString" }] })} />);
  expect(screen.getByText("Fractions — toString")).toBeTruthy();
});
test("labels a simplified-words delivery separately", () => {
  render(<RepresentationExplanationPanel value={parseRepresentationExplanation({ ...valid, deliveries: [{ ...valid.deliveries[0], kind: "simplify_words" }] })} />);
  expect(screen.getByText("Fractions — simplifyWords")).toBeTruthy();
});
