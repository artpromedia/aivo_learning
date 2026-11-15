// @vitest-environment jsdom
/**
 * Parent Sessions view — the "older sessions" control (cursor paging over
 * GET /api/family/learners/:id/sessions, 2026-11-14).
 *
 * The view asks for PAGE + 1 rows and offers the control only when the extra
 * row comes back; each older page is requested with the cursor of the oldest
 * row shown and appended in server order with no duplicate. The transport is
 * mocked; the REAL component, hook and en catalog render.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../../../../messages/en.json";
import type { Learner, Session } from "@/lib/contracts/types";

const listSessions = vi.fn();
const listLessonRuns = vi.fn();

vi.mock("@/lib/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api")>("@/lib/api");
  return {
    ...actual,
    listSessions: (...a: unknown[]) => listSessions(...a),
    listLessonRuns: (...a: unknown[]) => listLessonRuns(...a),
  };
});

vi.mock("./LessonShellSummaryCard", () => ({ LessonShellSummariesSection: () => null }));

const MIA = { id: "learner-mia", firstName: "Mia", lastName: "Chen" } as Learner;
vi.mock("../ParentLearnerContext", async () => {
  const { useResult } = await vi.importActual<typeof import("@/lib/api/useResult")>("@/lib/api/useResult");
  return {
    useParentLearners: () => ({ status: "success", learners: [MIA], activeLearner: MIA }),
    useActiveLearnerResult: <T,>(fetcher: (id: string) => Promise<unknown>, _empty: T, deps: unknown[] = []) =>
      useResult<T>(() => fetcher(MIA.id) as never, [MIA.id, ...deps], { identity: MIA.id }),
  };
});

import { SessionsView } from "./SessionsView";

const BASE = Date.parse("2026-10-01T15:00:00.000Z");
const M = enMessages.parent.sessions;

/** Session n, newest first: n = 0 is the most recent. */
const session = (n: number): Session => ({
  id: `00000000-0000-4000-8000-${String(1000 - n).padStart(12, "0")}`,
  learnerId: MIA.id,
  title: `Session ${n}`,
  kind: "ai_lesson",
  tutorId: "nova",
  startsAt: new Date(BASE - n * 3_600_000).toISOString(),
  endsAt: null,
  focus: "math",
});
const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => session(from + i));
const ok = (data: Session[]) => ({ status: "success" as const, data });

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.clearAllMocks();
  listLessonRuns.mockResolvedValue(ok([] as never));
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < 12; i += 1) await Promise.resolve();
  });
}

async function render() {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(
      <NextIntlClientProvider locale="en" messages={enMessages as never} timeZone="UTC">
        <SessionsView />
      </NextIntlClientProvider>,
    );
  });
  await settle();
}

const titles = () => [...document.body.querySelectorAll("li .text-sm.text-ink")].map((el) => el.textContent);
const olderButton = () =>
  ([...document.body.querySelectorAll("button")] as HTMLButtonElement[]).find((b) =>
    [M.olderShow, M.olderLoading, M.olderRetry].includes((b.textContent ?? "").trim()),
  ) ?? null;
const status = () => document.body.querySelector('[role="status"][aria-live="polite"]')?.textContent ?? "";
const click = async (el: HTMLElement) => {
  await act(async () => {
    el.focus();
    el.click();
  });
  await settle();
};

describe("parent Sessions view — older sessions control", () => {
  it("heads the newest-first list of past sessions as past sessions, not upcoming ones (C1)", async () => {
    listSessions.mockResolvedValueOnce(ok(range(0, 3)));
    await render();
    expect(M.pastTitle).toBe("Past sessions");
    expect(document.body.textContent).toContain("Past sessions");
    expect(document.body.textContent).not.toMatch(/upcoming sessions/i);
  });

  it("describes the page and its empty state as past sessions, not live, upcoming or scheduled ones (C1 follow-up)", async () => {
    listSessions.mockResolvedValueOnce(ok(range(0, 3)));
    await render();
    expect(document.body.textContent).toContain("Past learning sessions across Mia’s subjects, newest first");
    expect(document.body.textContent).not.toMatch(/upcoming|scheduled|\blive\b/i);
    act(() => root!.unmount());
    container?.remove();
    root = null;
    listSessions.mockResolvedValueOnce(ok([]));
    await render();
    expect(document.body.textContent).toContain("No past sessions yet");
    expect(document.body.textContent).not.toMatch(/upcoming|scheduled|\blive\b/i);
  });

  it("asks for one row more than a page and shows no control with 20 or fewer rows", async () => {
    listSessions.mockResolvedValueOnce(ok(range(0, 20)));
    await render();
    expect(listSessions).toHaveBeenCalledWith(MIA.id, { limit: 21 });
    expect(titles()).toHaveLength(20);
    expect(olderButton()).toBeNull();
    expect(document.body.textContent).not.toContain(M.olderEnd);
  });

  it("degrades to today's view against an older backend that ignores the limit (20 rows, no control)", async () => {
    listSessions.mockResolvedValueOnce(ok(range(0, 7)));
    await render();
    expect(titles()).toEqual(range(0, 7).map((s) => s.title));
    expect(olderButton()).toBeNull();
  });

  it("offers the control when the 21st row comes back, showing only 20 rows newest first", async () => {
    listSessions.mockResolvedValueOnce(ok(range(0, 21)));
    await render();
    expect(titles()).toEqual(range(0, 20).map((s) => s.title));
    const btn = olderButton();
    expect(btn).not.toBeNull();
    expect(btn!.tagName).toBe("BUTTON");
    expect(btn!.getAttribute("type")).toBe("button");
    expect(btn!.textContent).toBe(M.olderShow);
  });

  it("appends the next page in order, from the oldest row's cursor, with no duplicate when a session arrived in between", async () => {
    listSessions.mockResolvedValueOnce(ok(range(0, 21)));
    await render();
    // Page 2 answers 21 rows, the first of which repeats row 19 — the shape
    // an offset-paged or racing backend could produce after a new session
    // pushed every row down by one; the view must not show it twice. The
    // 21st row is the "more exist" probe and is not shown yet.
    let resolvePage: (v: unknown) => void = () => {};
    listSessions.mockImplementationOnce(() => new Promise((r) => (resolvePage = r)));
    const btn = olderButton()!;
    await click(btn);
    expect(listSessions).toHaveBeenLastCalledWith(MIA.id, {
      limit: 21,
      before: session(19).startsAt,
      beforeId: session(19).id,
    });
    // Loading is explicit, announced and keeps the same focused button.
    expect(olderButton()!.textContent).toBe(M.olderLoading);
    expect(olderButton()!.getAttribute("aria-busy")).toBe("true");
    expect(olderButton()!.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(olderButton());
    expect(status()).toBe(M.olderLoading);
    // A second activation while loading issues no second request.
    await click(olderButton()!);
    expect(listSessions).toHaveBeenCalledTimes(2);

    await act(async () => resolvePage(ok([session(19), ...range(20, 40)])));
    await settle();
    expect(titles()).toEqual(range(0, 39).map((s) => s.title));
    expect(new Set(titles()).size).toBe(39);
    expect(olderButton()!.textContent).toBe(M.olderShow);
    expect(document.activeElement).toBe(olderButton());
    expect(status()).toBe("19 older sessions loaded");
    // The next page continues from the oldest row now shown (38), so the
    // held-back probe row 39 is not skipped.
    listSessions.mockResolvedValueOnce(ok(range(39, 45)));
    await click(olderButton()!);
    expect(listSessions).toHaveBeenLastCalledWith(MIA.id, { limit: 21, before: session(38).startsAt, beforeId: session(38).id });
    expect(titles()).toEqual(range(0, 45).map((s) => s.title));
  });

  it("shows an error with retry, then loads on retry", async () => {
    listSessions.mockResolvedValueOnce(ok(range(0, 21)));
    await render();
    listSessions.mockResolvedValueOnce({ status: "error", error: { code: "SVC_500", message: "boom" } });
    await click(olderButton()!);
    expect(titles()).toHaveLength(20);
    expect(document.body.textContent).toContain(M.olderError);
    expect(olderButton()!.textContent).toBe(M.olderRetry);
    expect(status()).toBe(M.olderError);
    expect(document.activeElement).toBe(olderButton());

    listSessions.mockResolvedValueOnce(ok(range(20, 41)));
    await click(olderButton()!);
    expect(listSessions).toHaveBeenLastCalledWith(MIA.id, { limit: 21, before: session(19).startsAt, beforeId: session(19).id });
    expect(titles()).toEqual(range(0, 40).map((s) => s.title));
    expect(document.body.textContent).not.toContain(M.olderError);
    expect(olderButton()!.textContent).toBe(M.olderShow);
  });

  it("reaches the end of the list: the control goes, the end is stated and focus moves to it", async () => {
    listSessions.mockResolvedValueOnce(ok(range(0, 21)));
    await render();
    listSessions.mockResolvedValueOnce(ok(range(20, 25)));
    await click(olderButton()!);
    expect(titles()).toEqual(range(0, 25).map((s) => s.title));
    expect(olderButton()).toBeNull();
    const end = [...document.body.querySelectorAll("p")].find((p) => p.textContent === M.olderEnd) as HTMLElement | undefined;
    expect(end).toBeDefined();
    expect(document.activeElement).toBe(end);
    expect(status()).toBe(`5 older sessions loaded ${M.olderEnd}`);
  });

  it("an empty older page ends the list", async () => {
    listSessions.mockResolvedValueOnce(ok(range(0, 21)));
    await render();
    listSessions.mockResolvedValueOnce(ok([]));
    await click(olderButton()!);
    expect(titles()).toHaveLength(20);
    expect(olderButton()).toBeNull();
    expect(document.body.textContent).toContain(M.olderEnd);
    expect(status()).toBe(M.olderEnd);
  });
});
