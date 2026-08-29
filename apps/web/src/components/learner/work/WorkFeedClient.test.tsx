// @vitest-environment jsdom
/**
 * WorkFeedClient (design handoff D10, board 4b), what the merged feed must
 * never lose in the merge:
 *  1. the DUAL-STATUS rule: a source submission chip renders only when the
 *     school really granted submission read, and a null status renders the
 *     "check in {provider}" outlink instead of any chip;
 *  2. provenance on every row: synced work carries its provider chip, AIVO
 *     work carries the Aivo chip, and neither is an emoji-only label;
 *  3. no fabricated due dates: a row shows a due chip only where the server
 *     really gave one;
 *  4. classroom sync being off is a note, not an empty page.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Result } from "@/lib/contracts/types";
import type { LearnerWorkFeed } from "@/lib/api/learner-work";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

/**
 * The D10 EN source for the keys this suite asserts by their words. The
 * catalog is the authority and is consulted FIRST; this only fills the gap
 * until the i18n merge lands the fragment, and it is the same text the
 * fragment carries.
 */
const D10_EN_SOURCE = {
  learner: {
    work: {
      aivoShort: "A",
      aivoLabel: "From AIVO",
      trustNote: "Practice here, turn work in where your class does.",
    },
  },
} as Record<string, unknown>;

// Real-catalog next-intl mock: en.json first, the pending D10 source second.
vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const walk = (tree: Record<string, unknown>, parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], tree);
  const resolve = (parts: string[]): unknown => walk(messages, parts) ?? walk(D10_EN_SOURCE, parts);
  return {
    useLocale: () => "en",
    useFormatter: () => ({ dateTime: (d: Date) => d.toISOString().slice(0, 10) }),
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.has = (key: string) =>
        typeof resolve([...(ns ? ns.split(".") : []), ...key.split(".")]) === "string";
      t.raw = (key: string) => key;
      return t;
    },
  };
});

// The presentation resolution is the density source; the feed only reads its
// hit-target floor.
vi.mock("@/hooks/useLearnerPresentation", () => ({
  useLearnerPresentation: () => ({ density: { hitTarget: 44 } }),
}));

const getLearnerWork = vi.fn();
vi.mock("@/lib/api/learner-work", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/learner-work")>();
  return { ...actual, getLearnerWork: (...a: unknown[]) => getLearnerWork(...a) };
});

import { WorkFeedClient } from "./WorkFeedClient";

let root: Root | null = null;
let host: HTMLElement;

function feed(over: Partial<LearnerWorkFeed> = {}): Result<LearnerWorkFeed> {
  return {
    status: "success",
    data: {
      tab: "today",
      rows: [],
      sources: { classwork: "ok", homework: "ok", quizzes: "ok" },
      ...over,
    },
  };
}

const classworkRow = (sourceStatus: string | null) => ({
  key: "classwork-e1",
  source: "classwork" as const,
  title: "Reading response ch. 4",
  context: "Ms. Rivera · ELA",
  provider: "google_classroom",
  href: "/learner/classwork/e1",
  dueAt: "2026-09-04T23:59:00.000Z",
  sourceStatus,
  practiceStatus: "COMPLETE" as const,
  progress: "done" as const,
  alternateUrl: "https://classroom.example/e1",
  removedAtSource: false,
  questionCount: null,
});

const homeworkRow = {
  key: "homework-hw1",
  source: "aivo_homework" as const,
  title: null,
  context: "math",
  provider: null,
  href: "/learner/homework/hw1",
  dueAt: null,
  sourceStatus: null,
  practiceStatus: null,
  progress: "ready" as const,
  alternateUrl: null,
  removedAtSource: false,
  questionCount: null,
};

async function render() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(<WorkFeedClient learnerId="L1" />));
  await act(async () => {});
  await act(async () => {});
}

beforeEach(() => {
  vi.clearAllMocks();
  getLearnerWork.mockResolvedValue(feed());
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

describe("WorkFeedClient", () => {
  it("renders the source chip ONLY when the school granted submission read", async () => {
    getLearnerWork.mockResolvedValue(feed({ rows: [classworkRow("TURNED_IN")] }));
    await render();
    // The granted status is shown as the source's own words…
    expect(host.textContent).toContain("Turned in");
    // …and there is no outlink, because AIVO can see the real answer.
    expect(host.querySelector('[data-testid="work-check-in-source"]')).toBeNull();
  });

  it("renders NO source chip and an outlink when the school granted no submission read", async () => {
    getLearnerWork.mockResolvedValue(feed({ rows: [classworkRow(null)] }));
    await render();
    // Nothing may stand in for a status AIVO cannot see.
    expect(host.textContent).not.toContain("Turned in");
    expect(host.textContent).not.toContain("Assigned");
    const outlink = host.querySelector('[data-testid="work-check-in-source"]') as HTMLAnchorElement;
    expect(outlink).toBeTruthy();
    expect(outlink.getAttribute("href")).toBe("https://classroom.example/e1");
    expect(outlink.textContent).toContain("Google Classroom");
    // The AIVO practice chip is still its own, separate chip.
    expect(host.textContent).toContain("Practice complete");
  });

  it("shows a due chip only where the server really has a deadline", async () => {
    getLearnerWork.mockResolvedValue(feed({ rows: [classworkRow("ASSIGNED"), homeworkRow] }));
    await render();
    // One dated row, one undated row, exactly one chip.
    expect(host.querySelectorAll('[data-testid="work-due-chip"]')).toHaveLength(1);
  });

  it("marks AIVO-native rows with the Aivo chip and never with a provider chip", async () => {
    getLearnerWork.mockResolvedValue(feed({ rows: [homeworkRow] }));
    await render();
    const chip = host.querySelector('[data-testid="work-aivo-chip"]');
    expect(chip).toBeTruthy();
    // The letter is decorative; the accessible name is a real word.
    expect(chip!.querySelector("[aria-hidden]")?.textContent).toBe("A");
    expect(chip!.querySelector(".sr-only")?.textContent).toBe("From AIVO");
    expect(host.querySelector('[data-testid="work-check-in-source"]')).toBeNull();
  });

  it("says classroom sync is not connected without emptying the feed", async () => {
    getLearnerWork.mockResolvedValue(
      feed({ rows: [homeworkRow], sources: { classwork: "not_connected", homework: "ok", quizzes: "ok" } }),
    );
    await render();
    expect(host.querySelector('[data-testid="work-classwork-not-connected"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="work-row-aivo_homework"]')).toBeTruthy();
  });

  it("keeps the trust note as real, readable text", async () => {
    await render();
    const note = host.querySelector('[data-testid="work-trust-note"]');
    expect(note).toBeTruthy();
    expect(note!.getAttribute("aria-hidden")).toBeNull();
    expect(note!.textContent).toContain("Practice here");
  });

  it("links to the homework capture surface, which the merge kept", async () => {
    await render();
    const add = host.querySelector('[data-testid="work-add-homework"]') as HTMLAnchorElement;
    expect(add.getAttribute("href")).toBe("/learner/homework");
  });
});
