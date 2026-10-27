// @vitest-environment jsdom
/**
 * Roster queue (abc-design P1-5): a real-shaped API payload renders pending
 * reviews grouped by learner display name — with NO learner-ID input — and
 * decided rows are filtered out.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const searchParamsState = vi.hoisted(() => ({ current: "" }));

vi.mock("@/lib/api", () => ({
  listDomainReviews: vi.fn(),
  decideDomainReview: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(searchParamsState.current),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, vars?: Record<string, unknown>) =>
    vars ? `${key}:${Object.values(vars).join(",")}` : key,
}));

import { listDomainReviews } from "@/lib/api";
import TeacherReviewQueuePage from "../page";

const REAL_SHAPED = {
  status: "success" as const,
  data: {
    reviews: [
      { reviewId: "rev-1", status: "pending", responseId: "r-1", learnerId: "l-1", learnerName: "Ava", sessionId: "s-1", stepId: "st-1", itemId: "i-1", itemVersion: 1, response: { text: "I saw a cat" }, result: "pending_review", createdAt: "2026-10-16T10:00:00Z", rubricVersion: "rubric@v1", aiSuggestion: null },
      { reviewId: "rev-2", status: "pending", responseId: "r-2", learnerId: "l-2", learnerName: "Ben", sessionId: "s-2", stepId: "st-2", itemId: "i-2", itemVersion: 1, response: { text: "The dog ran" }, result: "pending_review", createdAt: "2026-10-16T10:05:00Z", rubricVersion: "rubric@v1", aiSuggestion: { suggested: "incorrect" } },
      { reviewId: "rev-3", status: "confirmed", responseId: "r-3", learnerId: "l-1", learnerName: "Ava", sessionId: "s-3", stepId: "st-3", itemId: "i-3", itemVersion: 1, response: { text: "decided already" }, result: "correct", createdAt: "2026-10-16T09:00:00Z", rubricVersion: "rubric@v1", aiSuggestion: null },
    ],
  },
};

describe("TeacherReviewQueuePage roster queue", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    searchParamsState.current = "";
    vi.mocked(listDomainReviews).mockResolvedValue(REAL_SHAPED);
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => { act(() => root.unmount()); container.remove(); });

  it("loads the roster with no learner id and groups pending rows by learner name", async () => {
    await act(async () => root.render(React.createElement(TeacherReviewQueuePage)));
    const text = () => container.textContent ?? "";
    // Called with NO learner id — the server resolves the authorized roster.
    expect(listDomainReviews).toHaveBeenCalledWith();
    // Grouped by learner display name from the real payload.
    expect(text()).toContain("Ava");
    expect(text()).toContain("Ben");
    // Pending rows render; the confirmed row is filtered out.
    expect(text()).toContain("I saw a cat");
    expect(text()).toContain("The dog ran");
    expect(text()).not.toContain("decided already");
    // No learner-ID entry field on the roster view.
    const inputs = container.querySelectorAll("input");
    const learnerInput = [...inputs].find((i) => /learner/i.test(i.placeholder) || /learner/i.test(i.name));
    expect(learnerInput).toBeUndefined();
    // The AI suggestion renders as context only.
    expect(text()).toContain("aiSuggestion");
  });

  it("honors validated learner and status filters and offers a clear action", async () => {
    searchParamsState.current = "?learner=l-1&status=confirmed";
    await act(async () => root.render(React.createElement(TeacherReviewQueuePage)));

    expect(listDomainReviews).toHaveBeenCalledWith("l-1");
    expect(container.textContent).toContain("decided already");
    expect(container.textContent).not.toContain("I saw a cat");
    expect(container.textContent).not.toContain("The dog ran");
    expect(container.textContent).toContain("learner=l-1");
    expect(container.textContent).toContain("status=confirmed");
    expect(container.querySelector('a[href="/teacher/review-queue"]')?.textContent).toBe("clearFilters");
  });

  it("supports the all-status filter without changing the no-query pending default", async () => {
    searchParamsState.current = "?filter=all";
    await act(async () => root.render(React.createElement(TeacherReviewQueuePage)));

    expect(container.textContent).toContain("decided already");
    expect(container.textContent).toContain("filter=all");
    expect(container.querySelector('a[href="/teacher/review-queue"]')).not.toBeNull();
  });
});
