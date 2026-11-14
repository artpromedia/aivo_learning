/**
 * The stage page asks the K switch only on a plain lesson launch (K2). Every
 * entry the lesson shell owns keeps the lesson shell, including main's exact
 * `?resume=` of a saved lesson-shell session.
 */
import { describe, expect, it } from "vitest";
import { isPlainLessonEntry } from "./stageRouting";

describe("isPlainLessonEntry", () => {
  it("a bare launch asks the K switch", () => {
    expect(isPlainLessonEntry({})).toBe(true);
    expect(isPlainLessonEntry({ mode: "lesson" })).toBe(true);
  });

  it("homework mode and deep-linked holiday / intake / assignment entries stay on the lesson shell", () => {
    expect(isPlainLessonEntry({ mode: "homework" })).toBe(false);
    expect(isPlainLessonEntry({ holidayItem: "h1" })).toBe(false);
    expect(isPlainLessonEntry({ intakeId: "i1" })).toBe(false);
    expect(isPlainLessonEntry({ assignmentId: "a1" })).toBe(false);
  });

  it("an exact resume of a saved lesson-shell session stays on the lesson shell", () => {
    expect(isPlainLessonEntry({ resumeSessionId: "sess-abc-123" })).toBe(false);
  });
});
