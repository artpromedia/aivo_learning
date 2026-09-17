// @vitest-environment jsdom
/**
 * D04 — learner classwork practice states:
 *   • a withdrawn source (410 on the read, 422 on the launch) renders the
 *     calm no-fault SourceUnavailableState with an HONESTLY-labeled general
 *     practice offer — raw backend vocabulary never renders;
 *   • a failed launch is a retryable preparation state, not blame;
 *   • completed practice renders the receipt: AIVO practice done, and the
 *     source submission stays a separate truth ("turning it in still
 *     happens in {provider}") — never a claimed LMS submission.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => {
      const fn = (key: string, vals?: Record<string, unknown>) => {
        const full = ns ? `${ns}.${key}` : key;
        const raw = lookup(full);
        if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
      };
      fn.has = (key: string) => typeof lookup(ns ? `${ns}.${key}` : key) === "string";
      return fn;
    },
  };
});

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

const getLearnerClassworkItem = vi.fn();
const startCompanionSession = vi.fn();
vi.mock("@/lib/api/classroom-sync", () => ({
  getLearnerClassworkItem: (...a: unknown[]) => getLearnerClassworkItem(...a),
  startCompanionSession: (...a: unknown[]) => startCompanionSession(...a),
  recordClassworkState: vi.fn().mockResolvedValue({ status: "success", data: true }),
  isClassroomSyncDisabled: (r: { error?: { code?: string } }) => r?.error?.code === "SVC_409",
}));

import { ClassworkItemClient } from "./ClassworkItemClient";

let root: Root | null = null;
let host: HTMLElement | null = null;

async function render(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(el));
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

beforeEach(() => {
  getLearnerClassworkItem.mockReset();
  startCompanionSession.mockReset();
  push.mockReset();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

const DETAIL = {
  item: {
    id: "item-1",
    provider: "google_classroom",
    title: "Fractions worksheet",
    course: { name: "Math 4" },
    maxPoints: null,
    description: null,
    attachments: [],
    alternateUrl: "https://classroom.google.com/x",
    alignment: { subject: "math" },
  },
  dualStatus: {
    source: null,
    practice: { state: "NOT_STARTED", selectedAt: null },
  },
  dueAt: null,
};

describe("ClassworkItemClient (D04 states)", () => {
  it("a 410 read renders the no-fault SourceUnavailableState with honest general practice", async () => {
    getLearnerClassworkItem.mockResolvedValue({ status: "error", error: { code: "SVC_410" } });
    await render(<ClassworkItemClient learnerId="l-1" itemId="item-1" />);
    await flush();
    const text = host!.textContent!;
    expect(text).toContain("This one went away");
    expect(text).toContain("wasn't anything I did");
    expect(text).toContain("Practice something for me instead");
    // Honest label: NOT tied to the class assignment.
    expect(text).toContain("isn't tied to that class assignment");
    expect(text).not.toContain("source_unavailable");
    expect(text).not.toContain("SVC_410");
  });

  it("a 422 launch flips to SourceUnavailableState; general practice starts WITHOUT the item", async () => {
    getLearnerClassworkItem.mockResolvedValue({ status: "success", data: DETAIL });
    startCompanionSession
      .mockResolvedValueOnce({ status: "error", error: { code: "SVC_422" } })
      .mockResolvedValueOnce({ status: "success", data: { id: "s-2", assignmentId: "hw-2" } });
    await render(<ClassworkItemClient learnerId="l-1" itemId="item-1" />);
    await flush();

    const launch = [...host!.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Practice with AIVO"),
    )!;
    await act(async () => launch.click());
    await flush();
    expect(host!.textContent).toContain("This one went away");

    const general = [...host!.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Practice something for me instead"),
    )!;
    await act(async () => general.click());
    await flush();
    // The general launch carries NO sourceItemId — it never pretends to be
    // the withdrawn assignment.
    expect(startCompanionSession).toHaveBeenLastCalledWith({ learnerId: "l-1", subject: "math" });
    expect(push).toHaveBeenCalledWith("/learner/homework/hw-2");
  });

  it("a failed launch is a calm retryable state — retry fires the same call again", async () => {
    getLearnerClassworkItem.mockResolvedValue({ status: "success", data: DETAIL });
    startCompanionSession
      .mockResolvedValueOnce({ status: "error", error: { code: "SVC_503" } })
      .mockResolvedValueOnce({ status: "success", data: { id: "s-1", assignmentId: "hw-1" } });
    await render(<ClassworkItemClient learnerId="l-1" itemId="item-1" />);
    await flush();

    const launch = [...host!.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Practice with AIVO"),
    )!;
    await act(async () => launch.click());
    await flush();
    expect(host!.textContent).toContain("Practice couldn't start");
    expect(host!.textContent).toContain("Nothing went wrong on my side.");

    const retry = [...host!.querySelectorAll("button")].find((b) => b.textContent?.includes("Try again"))!;
    await act(async () => retry.click());
    await flush();
    expect(startCompanionSession).toHaveBeenCalledTimes(2);
    expect(push).toHaveBeenCalledWith("/learner/homework/hw-1");
  });

  it("completed practice renders the receipt without claiming an LMS submission", async () => {
    getLearnerClassworkItem.mockResolvedValue({
      status: "success",
      data: {
        ...DETAIL,
        dualStatus: { source: null, practice: { state: "COMPLETE", selectedAt: null } },
      },
    });
    await render(<ClassworkItemClient learnerId="l-1" itemId="item-1" />);
    await flush();
    const text = host!.textContent!;
    // Middot, not em-dash: learner copy keeps to the learner-safety
    // punctuation set (scripts/check-learner-safety.mjs).
    expect(text).toContain("Nice work · practice done");
    // Source submission is a SEPARATE truth: no read scope → check-in copy,
    // never a claimed turn-in.
    expect(text).toContain("Turning it in still happens in Google Classroom.");
    expect(text).toContain("Check in Google Classroom");
    expect(text.toLowerCase()).not.toContain("turned in");
  });
});
