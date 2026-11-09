// @vitest-environment jsdom
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const mocks = vi.hoisted(() => ({ session: "s1", calls: 0, read: vi.fn() }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@aivo/learner-ui", () => ({ LevelLabel: () => null }));
vi.mock("@/lib/levels/useLevelCopy", () => ({ useLevelCopy: () => () => ({}) }));
vi.mock("@/lib/api/useResult", () => ({ useResult: () => {
  const eventCall = mocks.calls++ % 2 === 0;
  return eventCall ? { status: "success", data: [{ id: "event", lessonSessionId: mocks.session, parentFacingSummary: "Decision" }] } : { status: "success", data: { subjects: {} } };
} }));
vi.mock("@/lib/api/explanations", () => ({ getAdaptationExplanation: mocks.read }));
import { AdaptationExplainabilityCard } from "./AdaptationExplainabilityCard";

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => { if (root) act(() => root!.unmount()); host?.remove(); root = null; host = null; mocks.calls = 0; mocks.session = "s1"; mocks.read.mockReset(); });
it("shows unavailable when the session has no section and isolates a late prior session response", async () => {
  let resolveFirst!: (value: unknown) => void;
  mocks.read.mockImplementation((_learner: string, session: string) => session === "s1" ? new Promise((resolve) => { resolveFirst = resolve; }) : Promise.resolve({ status: "success", data: { representations: null } }));
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
  await act(async () => { root!.render(<AdaptationExplainabilityCard learnerId="learner" />); });
  expect(host.textContent).not.toContain("unavailable");
  mocks.session = "s2";
  await act(async () => { root!.render(<AdaptationExplainabilityCard learnerId="learner" />); });
  expect(host.textContent).toContain("unavailable");
  await act(async () => { resolveFirst({ status: "success", data: { representations: { contractVersion: "representation-explanation.v1", asOf: "old", profileFreshness: { status: "current", asOf: null }, deliveries: [], missingEvidence: [] } } }); });
  expect(host.textContent).toContain("unavailable");
  expect(host.textContent).not.toContain("old");
  expect(mocks.read).toHaveBeenCalledWith("learner", "s2");
});
