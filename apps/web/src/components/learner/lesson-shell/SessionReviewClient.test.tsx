// @vitest-environment jsdom

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const mockGetSummary = vi.fn();
vi.mock("@/lib/api/lesson-shell", () => ({
  getLessonShellSummary: (...args: unknown[]) => mockGetSummary(...args),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));
vi.mock("next-intl", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const messages = JSON.parse(fs.readFileSync(path.join(process.cwd(), "messages", "en.json"), "utf8")) as Record<string, unknown>;
  return {
    useTranslations: (namespace?: string) => (key: string, values?: Record<string, string | number>) => {
      const value = [...(namespace?.split(".") ?? []), ...key.split(".")].reduce<unknown>(
        (current, segment) => (current as Record<string, unknown> | undefined)?.[segment],
        messages,
      );
      let result = typeof value === "string" ? value : `${namespace}.${key}`;
      for (const [name, item] of Object.entries(values ?? {})) result = result.replaceAll(`{${name}}`, String(item));
      return result;
    },
  };
});

import { SessionReviewClient } from "./SessionReviewClient";

const summary = {
  learnerId: "learner-1",
  learner: "Ada",
  tutorSlug: "nova",
  tutorName: "Nova",
  subject: "Math",
  lesson: "Comparing fractions",
  skillCode: "4.NF.2",
  completed: true,
  date: "2026-08-01",
  mins: 18,
  hintsUsed: 3,
  breaks: 1,
  stars: 4,
  masteryFrom: 41,
  masteryTo: 62,
  confidence: {},
  flagsUsed: [],
  supportsActive: [],
  nextUp: "Equivalent fractions",
  homeworkTie: null,
};

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function renderStrict() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(<React.StrictMode><SessionReviewClient sessionId="session-42" /></React.StrictMode>));
}

async function settle() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.clearAllMocks();
});

describe("SessionReviewClient", () => {
  it("renders learner-safe stats and the independent split for scored work", async () => {
    mockGetSummary.mockResolvedValue({
      status: "success",
      data: { sessionId: "session-42", summary: { ...summary, scored: true, independent: { solo: 3, supported: 2 } } },
    });
    renderStrict();
    await settle();

    expect(host!.querySelector('[data-testid="session-review-root"]')?.textContent).toContain("Comparing fractions");
    expect(host!.querySelector('[data-testid="session-review-root"]')?.textContent).toContain("3 of 5 answered on your own");
    expect(host!.textContent).toContain("4");
    expect(host!.textContent).toContain("18");
    expect(host!.textContent).toContain("3");
    expect(host!.querySelector('[data-testid="session-review-unscored"]')).toBeNull();
    expect(host!.textContent).not.toContain("41");
    expect(host!.textContent).not.toContain("4.NF.2");
  });

  it("renders only the explicit unscored explanation for scored false", async () => {
    mockGetSummary.mockResolvedValue({
      status: "success",
      data: { sessionId: "session-42", summary: { ...summary, scored: false, independent: { solo: 3, supported: 1 } } },
    });
    renderStrict();
    await settle();

    expect(host!.querySelector('[data-testid="session-review-unscored"]')?.textContent).toContain("Not scored");
    expect(host!.querySelector('[data-testid="session-review-unscored"]')?.textContent).toContain("doesn't change what you practice next");
    expect(host!.querySelector('[data-testid="session-review-independent"]')).toBeNull();
  });

  it("shows only evidence-backed skill states, not a mastery claim based on stars", async () => {
    mockGetSummary.mockResolvedValue({
      status: "success",
      data: { sessionId: "session-42", summary: { ...summary, stars: 99 },
        skillProgress: [{ skillId: "math-fractions", subject: "math", label: "Comparing fractions", state: "practised" }] },
    });
    renderStrict();
    await settle();
    const progress = host!.querySelector('[data-testid="learner-skill-progress"]');
    expect(progress?.textContent).toContain("Comparing fractions");
    expect(progress?.textContent).toContain("Practised");
    expect(progress?.textContent).not.toContain("Demonstrated");
  });

  it("makes neither scoring claim for a legacy summary without scored", async () => {
    mockGetSummary.mockResolvedValue({ status: "success", data: { sessionId: "session-42", summary } });
    renderStrict();
    await settle();

    expect(host!.querySelector('[data-testid="session-review-unscored"]')).toBeNull();
    expect(host!.querySelector('[data-testid="session-review-independent"]')).toBeNull();
  });

  it("shows the not-found recovery for 404 without rendering session data", async () => {
    mockGetSummary.mockResolvedValue({ status: "error", error: { code: "SVC_404" } });
    renderStrict();
    await settle();

    expect(host!.querySelector('[data-testid="session-review-not-found"]')?.textContent).toContain("We couldn't find that lesson");
    expect(host!.textContent).not.toContain("Comparing fractions");
  });

  it("shows the not-yours state for 403 without rendering session data", async () => {
    mockGetSummary.mockResolvedValue({ status: "error", error: { code: "SVC_403" } });
    renderStrict();
    await settle();

    expect(host!.querySelector('[data-testid="session-review-not-yours"]')?.textContent).toContain("This lesson isn't yours");
    expect(host!.textContent).not.toContain("Comparing fractions");
  });

  it("offers retry after a network error", async () => {
    mockGetSummary.mockResolvedValue({ status: "error", error: { code: "NETWORK" } });
    renderStrict();
    await settle();

    expect(host!.querySelector('[data-testid="session-review-error"]')).not.toBeNull();
    expect(host!.textContent).toContain("Try again");
    mockGetSummary.mockResolvedValue({ status: "success", data: { sessionId: "session-42", summary } });
    act(() => host!.querySelector<HTMLButtonElement>('[data-testid="session-review-retry"]')!.click());
    await settle();
    expect(host!.querySelector('[data-testid="session-review-root"]')).not.toBeNull();
  });
});
