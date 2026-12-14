// @vitest-environment jsdom
/**
 * Teacher quizzes list — post-delete heading focus (F1 AC-03/AC-05).
 *
 * Reproduces the race that failed E2E run 2242 (ui-chromium shard 8, both
 * attempts): the delete dialog's success handler runs in a promise
 * continuation, so React commits the dialog's unmount in a LATER task. A
 * requestAnimationFrame scheduled from that handler could fire before the
 * commit, while the page heading was still `inert` under the overlay — the
 * focus() was swallowed, the focus trap then restored focus to the row's
 * menu button, and the list reload removed that row, collapsing focus to
 * <body>.
 *
 * The harness makes that ordering deterministic:
 *   • requestAnimationFrame runs its callback synchronously (the "frame
 *     before the commit" interleaving);
 *   • HTMLElement.prototype.focus is inert-aware, as real browsers are —
 *     jsdom does not enforce `inert` on focus() by itself.
 * Under those conditions the timer-based focus loses and the commit-ordered
 * effect (page.tsx) wins: focus must land on the H1 and STAY there after the
 * deleted row leaves the DOM.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { QuizImpact, TeacherQuiz } from "@/lib/contracts/types";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  // Minimal ICU: resolve `{name, plural, … other {…}}` (brace-matched, so
  // `one {# x} other {# xs}` works) then simple `{name}` interpolation.
  const icu = (raw: string, vals?: Record<string, unknown>): string => {
    let out = raw;
    for (;;) {
      const m = /\{(\w+),\s*plural,/.exec(out);
      if (!m) break;
      let depth = 0;
      let end = -1;
      for (let i = m.index; i < out.length; i++) {
        if (out[i] === "{") depth++;
        else if (out[i] === "}" && --depth === 0) { end = i; break; }
      }
      if (end < 0) break;
      const body = out.slice(m.index + m[0].length, end);
      const other = /other\s*\{/.exec(body);
      let text = "";
      if (other) {
        let d = 1;
        for (let i = other.index + other[0].length; i < body.length; i++) {
          if (body[i] === "{") d++;
          else if (body[i] === "}" && --d === 0) break;
          text += body[i];
        }
      }
      out = out.slice(0, m.index) + text.replace(/#/g, String(vals?.[m[1]] ?? "#")) + out.slice(end + 1);
    }
    return out.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
  };
  // STABLE per namespace, as the real next-intl `t` is: QuizDeleteFlow lists
  // `t` in an effect's dependencies, so a translator that changed identity
  // every render would re-run the impact read on every render — an async
  // loop no act() could ever settle.
  const cache = new Map<string, (key: string, vals?: Record<string, unknown>) => string>();
  return {
    useFormatter: () => ({ number: (value: number) => value.toLocaleString("en-US") }),
    useTranslations: (ns: string) => {
      let t = cache.get(ns);
      if (!t) {
        t = (key: string, vals?: Record<string, unknown>) => {
          const raw = lookup(`${ns}.${key}`);
          if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
          return icu(raw, vals);
        };
        cache.set(ns, t);
      }
      return t;
    },
  };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={typeof href === "string" ? href : "#"} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/components/primitives/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const listQuizzes = vi.fn();
const getQuizImpact = vi.fn();
const deleteQuiz = vi.fn();
vi.mock("@/lib/api", () => ({
  listQuizzes: (...args: unknown[]) => listQuizzes(...args),
  getQuizImpact: (...args: unknown[]) => getQuizImpact(...args),
  deleteQuiz: (...args: unknown[]) => deleteQuiz(...args),
  createQuiz: vi.fn(),
  updateQuiz: vi.fn(),
}));

import TeacherQuizzesPage from "../page";

const DRAFT: TeacherQuiz = {
  id: "q-draft",
  title: "Fractions checkpoint",
  subject: "Math",
  status: "draft",
  questionCount: 2,
  submissionCount: 0,
  updatedAt: "2026-08-01T10:00:00.000Z",
};
const OTHER: TeacherQuiz = {
  id: "q-other",
  title: "Decimals warm-up",
  status: "draft",
  questionCount: 1,
  submissionCount: 0,
  updatedAt: "2026-08-01T10:00:00.000Z",
};
const IMPACT: QuizImpact = {
  canDelete: true,
  status: "draft",
  questionCount: 2,
  submissionCount: 0,
  learnerCount: 0,
  shareLinkActive: false,
  updatedAt: "2026-08-01T10:00:00.000Z",
  version: "v1",
};

// ── browser-faithful focus: `inert` ancestors swallow focus() ──────────────
const nativeFocus = HTMLElement.prototype.focus;
function insideInert(el: Element | null): boolean {
  for (let n: Element | null = el; n; n = n.parentElement) {
    if ((n as HTMLElement & { inert?: boolean }).inert === true) return true;
  }
  return false;
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  listQuizzes.mockReset();
  getQuizImpact.mockReset();
  deleteQuiz.mockReset();
  HTMLElement.prototype.focus = function focusUnlessInert(this: HTMLElement, ...args: unknown[]) {
    if (insideInert(this)) return;
    return nativeFocus.apply(this, args as []);
  };
  // The losing interleaving: the frame fires before React commits the
  // dialog unmount (i.e. synchronously at the point of the request).
  vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
    cb(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  sessionStorage.clear();
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  HTMLElement.prototype.focus = nativeFocus;
  vi.unstubAllGlobals();
});

function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}

// Drain microtasks AND a macrotask tick so promise chains (api mocks →
// state updates → reload) settle the way they do in the browser.
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
    await Promise.resolve();
  });
const click = (el: Element) =>
  act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const $ = <T extends Element = HTMLElement>(sel: string) => document.body.querySelector(sel) as T | null;
const heading = () => [...document.body.querySelectorAll("h1")].find((h) => h.textContent === "Quizzes")!;

describe("teacher quizzes — post-delete heading focus", () => {
  it("after a DELETE 200 focus lands on the H1 and stays there once the deleted row leaves the DOM", async () => {
    listQuizzes
      .mockResolvedValueOnce({ status: "success", data: [DRAFT, OTHER] })
      .mockResolvedValue({ status: "success", data: [OTHER] });
    getQuizImpact.mockResolvedValue({ status: "success", data: IMPACT });
    deleteQuiz.mockResolvedValue({ status: "success", data: { ok: true } });

    render(<TeacherQuizzesPage />);
    await settle();
    expect($('[data-testid="teacher-quiz-row"][data-id="q-draft"]')).not.toBeNull();

    // Open the row menu from the keyboard-focused trigger — the element the
    // focus trap will try to restore focus to on close.
    const trigger = $('[data-testid="teacher-quiz-row"][data-id="q-draft"] [data-testid="teacher-quiz-row-menu"]')!;
    act(() => trigger.focus());
    expect(document.activeElement).toBe(trigger);
    click(trigger);
    const deleteItem = [...document.body.querySelectorAll('[role="menuitem"]')].find(
      (b) => (b.textContent ?? "").trim() === "Delete quiz",
    )!;
    expect(deleteItem).toBeTruthy();
    click(deleteItem);
    await settle();

    const dialog = $('[data-testid="teacher-quiz-delete-dialog"]')!;
    expect(dialog.getAttribute("data-state")).toBe("confirmable");
    // While the overlay is open the page behind it is inert — the very
    // condition that swallowed the old frame-timed heading focus.
    expect(insideInert(heading())).toBe(true);

    const confirm = $('[data-testid="teacher-quiz-delete-confirm"]')!;
    click(confirm); // arms
    expect(confirm.getAttribute("data-armed")).toBe("true");
    expect(deleteQuiz).not.toHaveBeenCalled();
    click(confirm); // deletes
    await settle();

    expect(deleteQuiz).toHaveBeenCalledWith("q-draft", { ifMatch: "v1" });
    expect($('[data-testid="teacher-quiz-delete-dialog"]')).toBeNull();
    expect($('[data-testid="teacher-quiz-deleted-banner"]')).not.toBeNull();
    // The reload dropped the deleted row (its menu trigger with it) …
    expect($('[data-testid="teacher-quiz-row"][data-id="q-draft"]')).toBeNull();
    expect(document.contains(trigger)).toBe(false);
    // … and focus is on the heading, not collapsed to <body>.
    expect(document.activeElement).toBe(heading());
    await settle();
    expect(document.activeElement).toBe(heading());
  });

  it("a banner carried over from the workspace page also focuses the H1", async () => {
    listQuizzes.mockResolvedValue({ status: "success", data: [OTHER] });
    sessionStorage.setItem("aivo-teacher-quiz-deleted", "Fractions checkpoint");

    render(<TeacherQuizzesPage />);
    await settle();

    expect($('[data-testid="teacher-quiz-deleted-banner"]')?.textContent).toContain("Fractions checkpoint");
    expect(sessionStorage.getItem("aivo-teacher-quiz-deleted")).toBeNull();
    expect(document.activeElement).toBe(heading());
  });
});
