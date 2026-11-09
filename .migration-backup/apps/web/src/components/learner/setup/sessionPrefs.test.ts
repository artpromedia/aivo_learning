// @vitest-environment jsdom
/**
 * Session-only preferences ("Just for today", board 3a section 3).
 *
 * The locks this file holds:
 *  1. A session choice can only ADD. Un-choosing deletes the override; it
 *     never writes `false` over a stored support.
 *  2. "Resets tonight" is enforced. A record from an earlier calendar day is
 *     discarded on read, and clearSessionPrefs (the exit and sign-out path)
 *     drops it immediately.
 *  3. A record belongs to one learner. A shared device never carries one
 *     learner's session choices into another learner's session.
 */
import { describe, it, expect, beforeEach } from "vitest";
import {
  SESSION_PREFS_KEY,
  clearSessionPrefs,
  localDay,
  readSessionPrefs,
  sanitizeSessionPrefs,
  toggleSessionChoice,
  writeSessionPrefs,
} from "./sessionPrefs";

const LEARNER = "learner-1";

beforeEach(() => {
  window.localStorage.clear();
});

describe("session preference layer", () => {
  it("round-trips today's choices for this learner", () => {
    writeSessionPrefs(LEARNER, { quietCelebration: true, extraWaitTime: true });
    expect(readSessionPrefs(LEARNER)).toEqual({ quietCelebration: true, extraWaitTime: true });
  });

  it("only ever adds: un-choosing deletes the override instead of storing false", () => {
    const on = toggleSessionChoice({}, "reducedMotion", true);
    expect(on).toEqual({ reducedMotion: true });
    const off = toggleSessionChoice(on, "reducedMotion", false);
    expect(off).toEqual({});
    expect(Object.prototype.hasOwnProperty.call(off, "reducedMotion")).toBe(false);
  });

  it("drops anything that is not a known field set to true", () => {
    expect(
      sanitizeSessionPrefs({ reducedMotion: false, readAloud: true, notAField: true, aacEnabled: true }),
    ).toEqual({ aacEnabled: true });
  });

  it("clears at session end (the exit screen and sign-out path)", () => {
    writeSessionPrefs(LEARNER, { quietCelebration: true });
    expect(readSessionPrefs(LEARNER)).toEqual({ quietCelebration: true });

    clearSessionPrefs();

    expect(window.localStorage.getItem(SESSION_PREFS_KEY)).toBeNull();
    expect(readSessionPrefs(LEARNER)).toEqual({});
  });

  it("resets overnight even when nobody ended the session", () => {
    const yesterday = new Date("2026-05-11T20:00:00.000Z");
    const today = new Date("2026-05-12T09:00:00.000Z");
    writeSessionPrefs(LEARNER, { extraWaitTime: true }, yesterday);
    expect(readSessionPrefs(LEARNER, yesterday)).toEqual({ extraWaitTime: true });

    expect(readSessionPrefs(LEARNER, today)).toEqual({});
    // And the stale record is gone, not just ignored.
    expect(window.localStorage.getItem(SESSION_PREFS_KEY)).toBeNull();
  });

  it("never hands one learner's choices to another", () => {
    writeSessionPrefs(LEARNER, { aacEnabled: true });
    expect(readSessionPrefs("learner-2")).toEqual({});
  });

  it("survives a corrupt or foreign value in storage", () => {
    window.localStorage.setItem(SESSION_PREFS_KEY, "{not json");
    expect(readSessionPrefs(LEARNER)).toEqual({});
    window.localStorage.setItem(
      SESSION_PREFS_KEY,
      JSON.stringify({ schemaVersion: 99, learnerId: LEARNER, day: localDay(), prefs: {} }),
    );
    expect(readSessionPrefs(LEARNER)).toEqual({});
  });

  it("writing an empty layer clears the record rather than storing an empty one", () => {
    writeSessionPrefs(LEARNER, { quietCelebration: true });
    writeSessionPrefs(LEARNER, {});
    expect(window.localStorage.getItem(SESSION_PREFS_KEY)).toBeNull();
  });
});
