// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";

const { useResultMock, getCasesMock } = vi.hoisted(() => ({
  useResultMock: vi.fn(),
  getCasesMock: vi.fn(),
}));

vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string) => {
    const value = namespace === "learnerSupportCases"
      ? enMessages.learnerSupportCases[key as keyof typeof enMessages.learnerSupportCases]
      : undefined;
    if (!value) throw new Error(`Missing i18n key: ${namespace}.${key}`);
    return value;
  },
}));
vi.mock("@/lib/api/useResult", () => ({ useResult: (...args: unknown[]) => useResultMock(...args) }));
vi.mock("@/lib/api", () => ({ getLearnerSupportCases: (...args: unknown[]) => getCasesMock(...args) }));
vi.mock("@/components/states/Loading", () => ({
  Loading: ({ label }: { label: string }) => <div>{label}</div>,
}));

import { LearnerSupportCasesCard } from "./LearnerSupportCasesCard";

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  useResultMock.mockReset();
  getCasesMock.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function renderCard() {
  if (root) act(() => root!.unmount());
  container?.remove();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(<LearnerSupportCasesCard learnerId="learner-1" />);
  });
}

const text = () => container?.textContent ?? "";

describe("LearnerSupportCasesCard", () => {
  it("renders loading, hides forbidden access, and explains unavailable and stale reads", async () => {
    useResultMock.mockReturnValue({ status: "loading" });
    await renderCard();
    expect(text()).toContain("Loading support cases...");

    useResultMock.mockReturnValue({ status: "error", error: { code: "SVC_403" } });
    await renderCard();
    expect(text()).toBe("");

    useResultMock.mockReturnValue({ status: "error", error: { code: "SERVICE_UNCONFIGURED" }, reload: vi.fn() });
    await renderCard();
    expect(text()).toContain("Support case information is temporarily unavailable.");

    const reload = vi.fn();
    useResultMock.mockReturnValue({ status: "error", error: { code: "SVC_409" }, reload });
    await renderCard();
    expect(text()).toContain("Support case information may be out of date.");
    await act(async () => {
      container!.querySelector("button")!.click();
    });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("shows the exact empty state and only projected status, category, timestamps, and counts", async () => {
    useResultMock.mockReturnValue({ status: "success", data: { cases: [] } });
    await renderCard();
    expect(text()).toContain("No support cases for this learner.");

    useResultMock.mockReturnValue({
      status: "success",
      data: {
        cases: [{
          id: "case-1",
          category: "academic_support",
          status: "open",
          signalCount: 4,
          evidenceRefs: {
            findingIds: ["finding-secret"],
            observationIds: ["observation-secret", "observation-secret-2"],
            recommendationIds: [],
          },
          createdAt: "2026-10-20T10:00:00.000Z",
          lastSignalAt: "2026-10-20T11:00:00.000Z",
          nextAction: "private narrative must not render",
          ownerUserId: "private-owner-id",
          subjectKey: "private-subject",
        }],
      },
    });
    await renderCard();
    expect(text()).toContain("academic_support");
    expect(text()).toContain("open");
    expect(text()).toContain("4");
    expect(text()).toContain("2026-10-20T10:00:00.000Z");
    expect(text()).toContain("1");
    expect(text()).toContain("2");
    expect(text()).not.toContain("finding-secret");
    expect(text()).not.toContain("private narrative");
    expect(text()).not.toContain("private-owner-id");
    expect(text()).not.toContain("private-subject");
  });
});
