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
const routerState = vi.hoisted(() => ({ replace: (_href: string) => {} }));

vi.mock("@/lib/api", () => ({
  listDomainReviews: vi.fn(),
  decideDomainReview: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(searchParamsState.current),
  useRouter: () => ({ replace: (href: string) => routerState.replace(href) }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, vars?: Record<string, unknown>) =>
    vars ? `${key}:${Object.values(vars).join(",")}` : key,
}));

import { listDomainReviews, decideDomainReview } from "@/lib/api";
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

  it("keeps the learner filter and explains that legacy decision filters are unsupported", async () => {
    searchParamsState.current = "?learner=l-1&status=confirmed&filter=all";
    await act(async () => root.render(React.createElement(TeacherReviewQueuePage)));

    expect(listDomainReviews).toHaveBeenCalledWith("l-1");
    expect(container.textContent).not.toContain("decided already");
    expect(container.textContent).toContain("I saw a cat");
    expect(container.textContent).not.toContain("The dog ran");
    expect(container.textContent).toContain("learner=l-1");
    expect(container.textContent).toContain("pendingOnlyNotice");
    const replaced: string[] = [];
    routerState.replace = (href) => { replaced.push(href); };
    const clear = [...container.querySelectorAll("button")].find((b) => b.textContent === "clearFilters");
    expect(clear).toBeDefined();
    await act(async () => clear!.click());
    expect(replaced).toEqual(["/teacher/review-queue"]);
  });

  it("ignores a legacy all filter and keeps only pending rows", async () => {
    searchParamsState.current = "?filter=all";
    await act(async () => root.render(React.createElement(TeacherReviewQueuePage)));

    expect(container.textContent).not.toContain("decided already");
    expect(container.textContent).toContain("I saw a cat");
    expect(container.textContent).toContain("pendingOnlyNotice");
    expect(container.querySelector('a[href="/teacher/review-queue"]')).toBeNull();
  });
});

describe("TeacherReviewQueuePage K summative rows (K3)", () => {
  let container: HTMLDivElement;
  let root: Root;
  const levels = (labels: string[]) => labels.map((label, score) => ({ score, label, descriptor: "" }));
  const K_ROW = {
    reviewId: "rev-k", status: "pending", responseId: "r-k", learnerId: "l-9", learnerName: "Maya R.", sessionId: "s-k", stepId: "seg:sum", itemId: "i-k", itemVersion: 1,
    response: { choiceId: "c2", choiceLabel: "5", serverVerdict: "correct", source: "k_lesson" }, result: "pending_review", createdAt: "2026-11-08T10:00:00Z",
    rubricVersion: "math-k-lessons-fall-2026@1.0.0:cc-a1-sum", aiSuggestion: null,
    kind: "k_summative" as const, title: "Show all your counting", prompt: "Tap each apple once.", answer: "5", touches: 5, objects: 5, subject: "math", grade: "K",
    rubric: { version: "math-k-lessons-fall-2026@1.0.0:cc-a1-sum", criteria: [
      { id: "accuracy", description: "Counted each apple once", levels: levels(["Not yet", "Partly", "Yes"]) },
      { id: "independence", description: "How much help", levels: levels(["With help", "After one hint", "On their own"]) },
    ] },
  };
  const LEGACY_ROW = { ...REAL_SHAPED.data.reviews[0], kind: "domain_item" as const, rubric: { version: "rubric@v1", criteria: [] }, answer: null, touches: null, objects: null };

  beforeEach(() => {
    searchParamsState.current = "";
    vi.mocked(listDomainReviews).mockReset().mockResolvedValue({ status: "success" as const, data: { reviews: [K_ROW, LEGACY_ROW] } } as never);
    vi.mocked(decideDomainReview).mockReset();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => { act(() => root.unmount()); container.remove(); });

  const q = (id: string) => container.querySelector(`[data-testid="${id}"]`) as HTMLButtonElement | null;

  it("renders KRubricReview for the K row, the legacy buttons for the legacy row, and posts the K body only once every criterion is scored", async () => {
    vi.mocked(decideDomainReview).mockResolvedValue({ status: "success", data: { ok: true, decision: "confirm", reviewId: "rev-k", skillId: "ccss-math.K.CC.A.1", masteryEnqueued: true } } as never);
    await act(async () => root.render(React.createElement(TeacherReviewQueuePage)));
    expect(container.querySelectorAll('[data-testid="k-rubric-review"]').length).toBe(1);
    expect(container.textContent).toContain("Show all your counting");
    expect(container.textContent).toContain("review.answer:5");
    // The legacy row still has its three buttons; the K row has none of them.
    expect([...container.querySelectorAll("button")].filter((b) => b.textContent === "confirmIncorrect").length).toBe(1);
    expect(q("k-review-confirm")!.disabled).toBe(true);
    await act(async () => q("k-rubric-accuracy-2")!.click());
    expect(q("k-review-confirm")!.disabled).toBe(true);
    await act(async () => q("k-rubric-independence-1")!.click());
    expect(q("k-review-confirm")!.disabled).toBe(false);
    await act(async () => q("k-review-confirm")!.click());
    expect(decideDomainReview).toHaveBeenCalledTimes(1);
    expect(decideDomainReview).toHaveBeenCalledWith("r-k", { decision: "confirm", criteria: [{ id: "accuracy", score: 2 }, { id: "independence", score: 1 }] });
    // A decision reloads the queue.
    expect(listDomainReviews).toHaveBeenCalledTimes(2);
  });

  it("maps a 409 review_already_decided to the read-only 'already checked by' state with the reviewer's name", async () => {
    vi.mocked(decideDomainReview).mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", message: "review_already_decided", ref: "AIVO-SVC-409", details: { error: "review_already_decided", decidedBy: "Ms. Lee", decidedAt: "2026-11-08T10:05:00Z" } },
    } as never);
    await act(async () => root.render(React.createElement(TeacherReviewQueuePage)));
    await act(async () => q("k-rubric-accuracy-2")!.click());
    await act(async () => q("k-rubric-independence-2")!.click());
    await act(async () => q("k-review-confirm")!.click());
    expect(q("k-review-already")).not.toBeNull();
    expect(q("k-review-already")!.textContent).toContain("Ms. Lee");
    expect(q("k-review-confirm")).toBeNull();
    // The failed decision did not reload the queue as if it had succeeded.
    expect(listDomainReviews).toHaveBeenCalledTimes(1);
  });
});
