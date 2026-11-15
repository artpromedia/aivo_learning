import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Page } from "@playwright/test";
import {
  LESSON_READY_FALLBACK_TIMEOUT_MS,
  LESSON_WAIT_MARGIN_MS,
  lessonWaitTimeout,
  openLessonReady,
  waitForLessonSettled,
} from "./learner-shell.ts";

/**
 * A browser-free stand-in for the few Page calls the lesson helpers make.
 * `states` is the lesson-shell-root data-state read on each poll (null: the
 * root is not mounted); the last entry repeats. `offerOnPoll` lists the polls
 * on which the resume offer is visible.
 */
function fakePage({
  states,
  offerOnPoll = [],
  gotoError,
}: {
  states: (string | null)[];
  offerOnPoll?: number[];
  gotoError?: Error;
}) {
  let poll = -1;
  const calls = { goto: [] as { url: string; timeout?: number }[], clicked: [] as string[], waits: 0 };
  const locator = (id: string) => ({
    async getAttribute(name: string) {
      assert.equal(id, "lesson-shell-root");
      assert.equal(name, "data-state");
      poll += 1;
      const state = states[Math.min(poll, states.length - 1)];
      if (state === null) throw new Error("locator.getAttribute: Timeout 1000ms exceeded");
      return state;
    },
    async isVisible() {
      return id === "lesson-resume-offer" && offerOnPoll.includes(poll);
    },
    async click() {
      calls.clicked.push(id);
    },
  });
  const page = {
    async goto(url: string, options?: { timeout?: number }) {
      calls.goto.push({ url, timeout: options?.timeout });
      if (gotoError) throw gotoError;
      return null;
    },
    getByTestId: locator,
    async waitForTimeout() {
      calls.waits += 1;
    },
  };
  return { page: page as unknown as Page, calls };
}

describe("lessonWaitTimeout keeps the helper's wait below the test budget", () => {
  it("sits a margin below a 60 s test budget, whatever was requested", () => {
    assert.equal(lessonWaitTimeout(60_000, undefined), 60_000 - LESSON_WAIT_MARGIN_MS);
    // The old 120 s default inside a 60 s test is cut to the bound.
    assert.equal(lessonWaitTimeout(60_000, 120_000), 60_000 - LESSON_WAIT_MARGIN_MS);
    assert.ok(lessonWaitTimeout(60_000, 120_000) < 60_000);
  });

  it("keeps a shorter request and honours a larger test budget", () => {
    assert.equal(lessonWaitTimeout(60_000, 10_000), 10_000);
    assert.equal(lessonWaitTimeout(180_000, 120_000), 120_000);
    assert.equal(lessonWaitTimeout(120_000, undefined), 105_000);
  });

  it("never leaves less than half a short budget, and stays below it", () => {
    assert.equal(lessonWaitTimeout(20_000, undefined), 10_000);
    assert.ok(lessonWaitTimeout(20_000, undefined) < 20_000);
  });

  it("falls back outside a test or for a test with no timeout", () => {
    assert.equal(lessonWaitTimeout(undefined, undefined), LESSON_READY_FALLBACK_TIMEOUT_MS);
    assert.equal(lessonWaitTimeout(0, undefined), LESSON_READY_FALLBACK_TIMEOUT_MS);
    assert.equal(lessonWaitTimeout(undefined, 5_000), 5_000);
    assert.equal(lessonWaitTimeout(undefined, undefined, 60_000), 60_000);
  });
});

describe("openLessonReady", () => {
  it("waits past preparing and returns the first ready state", async () => {
    const { page, calls } = fakePage({ states: [null, "preparing", "preparing", "step"] });
    assert.equal(await openLessonReady(page, "nova", { timeout: 5_000 }), "step");
    assert.deepEqual(calls.goto, [{ url: "/learner/stage/nova", timeout: 5_000 }]);
    assert.equal(calls.waits, 3);
  });

  it("takes the resume offer by id, then waits for a ready state without the offer", async () => {
    const { page, calls } = fakePage({ states: ["welcome", "welcome", "step"], offerOnPoll: [0, 1] });
    assert.equal(await openLessonReady(page, "nova", { timeout: 5_000 }), "step");
    assert.deepEqual(calls.clicked, ["lesson-resume-keep-going", "lesson-resume-keep-going"]);
  });

  it("chooses start-fresh when asked", async () => {
    const { page, calls } = fakePage({ states: ["welcome", "welcome"], offerOnPoll: [0] });
    assert.equal(await openLessonReady(page, "sage", { timeout: 5_000, resume: "start-fresh" }), "welcome");
    assert.deepEqual(calls.clicked, ["lesson-resume-start-fresh"]);
  });

  it("fails at once on a state that never becomes ready, naming it", async () => {
    const { page, calls } = fakePage({ states: ["preparing", "subscription-needed"] });
    await assert.rejects(openLessonReady(page, "echo", { timeout: 5_000 }), /settled in lesson state "subscription-needed"/);
    assert.equal(calls.waits, 1);
  });

  it("fails with its own message and the last lesson state when the budget runs out", async () => {
    const { page } = fakePage({ states: ["preparing"] });
    await assert.rejects(
      openLessonReady(page, "nova", { timeout: 1 }),
      /\/learner\/stage\/nova was not ready within 1 ms; last lesson state: preparing/,
    );
  });

  it("names the resume offer in the last state when it is still showing at the deadline", async () => {
    const { page } = fakePage({ states: ["welcome"], offerOnPoll: Array.from({ length: 10_000 }, (_, i) => i) });
    await assert.rejects(openLessonReady(page, "nova", { timeout: 1 }), /last lesson state: welcome \(resume offer\)/);
  });

  it("reports a navigation that does not finish inside the bound with its own message", async () => {
    const { page } = fakePage({ states: ["step"], gotoError: new Error("page.goto: Timeout 45000ms exceeded.\nCall log") });
    await assert.rejects(
      openLessonReady(page, "nova", { timeout: 45_000 }),
      /was not ready within 45000 ms; last lesson state: navigation failed \(page\.goto: Timeout 45000ms exceeded\.\)$/,
    );
  });

  it("uses the fallback bound outside a Playwright test", async () => {
    const { page, calls } = fakePage({ states: ["step"] });
    await openLessonReady(page, "nova");
    assert.equal(calls.goto[0].timeout, LESSON_READY_FALLBACK_TIMEOUT_MS);
  });
});

describe("waitForLessonSettled", () => {
  it("returns the first state that is not preparing, gates included", async () => {
    const { page } = fakePage({ states: [null, "preparing", "baseline-required"] });
    assert.equal(await waitForLessonSettled(page, { timeout: 5_000 }), "baseline-required");
  });

  it("returns the resume offer's welcome variant", async () => {
    const { page } = fakePage({ states: ["preparing", "welcome"] });
    assert.equal(await waitForLessonSettled(page, { timeout: 5_000 }), "welcome");
  });

  it("fails with the last lesson state when the shell stays preparing or absent", async () => {
    await assert.rejects(
      waitForLessonSettled(fakePage({ states: ["preparing"] }).page, { timeout: 1 }),
      /did not leave its preparing state within 1 ms; last lesson state: preparing/,
    );
    await assert.rejects(
      waitForLessonSettled(fakePage({ states: [null] }).page, { timeout: 1 }),
      /last lesson state: absent/,
    );
  });
});
