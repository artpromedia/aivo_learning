// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { parseRepresentationExplanation } from "@/lib/api/explanations";
import { RepresentationExplanationPanel } from "./RepresentationExplanationPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
const valid = { contractVersion: "representation-explanation.v1", asOf: "today", profileFreshness: { status: "stale", asOf: null }, deliveries: [{ requestId: "r", stepId: "s", objectiveLabel: "Fractions", kind: "plain_example", status: "applied", requestedBy: "learner", reasons: [{ code: "asked", label: "Learner asked" }], deliveredAt: "now" }], missingEvidence: [{ code: "update", label: "Profile update missing" }] };
let root: Root | null = null;
let host: HTMLDivElement | null = null;
function draw(value: unknown) {
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  act(() => root!.render(<RepresentationExplanationPanel value={parseRepresentationExplanation(value)} />));
  return host.textContent ?? "";
}
afterEach(() => { if (root) act(() => root!.unmount()); host?.remove(); root = null; host = null; });
it("distinguishes absent and invalid reports from a valid empty report", () => {
  expect(draw(undefined)).toContain("unavailable");
  act(() => root!.render(<RepresentationExplanationPanel value={parseRepresentationExplanation({})} />));
  expect(host!.textContent).toContain("unavailable");
  act(() => root!.render(<RepresentationExplanationPanel value={parseRepresentationExplanation({ ...valid, deliveries: [], missingEvidence: [] })} />));
  expect(host!.textContent).toContain("empty");
  expect(host!.textContent).not.toContain("unavailable");
});
it("shows server reasons, freshness, missing evidence and recorded delivery status", () => {
  const text = draw(valid);
  for (const expected of ["today", "stale", "unknown", "Fractions", "plain", "applied", "learner", "Learner asked", "Profile update missing", "now"]) expect(text).toContain(expected);
});
it("renders an unknown kind as data without treating inherited object keys as labels", () => {
  expect(draw({ ...valid, deliveries: [{ ...valid.deliveries[0], kind: "toString" }] })).toContain("toString");
});
it("labels a simplified-words delivery separately", () => {
  expect(draw({ ...valid, deliveries: [{ ...valid.deliveries[0], kind: "simplify_words" }] })).toContain("simplifyWords");
});
