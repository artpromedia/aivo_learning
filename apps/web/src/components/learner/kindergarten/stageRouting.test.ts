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

  it("homework mode and deep-linked holiday / intake entries stay on the lesson shell; lesson-mode assignmentId asks the K switch", () => {
    expect(isPlainLessonEntry({ mode: "homework" })).toBe(false);
    expect(isPlainLessonEntry({ mode: "homework", assignmentId: "a1" })).toBe(false);
    expect(isPlainLessonEntry({ holidayItem: "h1" })).toBe(false);
    expect(isPlainLessonEntry({ intakeId: "i1" })).toBe(false);
    expect(isPlainLessonEntry({ assignmentId: "a1" })).toBe(true);
  });

  it("an exact resume of a saved lesson-shell session stays on the lesson shell", () => {
    expect(isPlainLessonEntry({ resumeSessionId: "sess-abc-123" })).toBe(false);
  });

  // O3 (owner accepted the recommended default on 2026-11-15): a targeted
  // link skips the K switch like resume= does, so a K learner keeps the
  // topic or skill the link names. Old code sent both through the K switch.
  it("a topic= or graphSkillId= link stays on the lesson shell (O3)", () => {
    expect(isPlainLessonEntry({ openTopic: "dinosaurs" })).toBe(false);
    expect(isPlainLessonEntry({ graphSkillId: "aivo.math.k.count-to-ten" })).toBe(false);
    expect(isPlainLessonEntry({ mode: "lesson", openTopic: "shapes", graphSkillId: "aivo.math.k.shapes" })).toBe(false);
  });

  it("an empty topic or graph skill is no target: the bare launch still asks the K switch", () => {
    expect(isPlainLessonEntry({ openTopic: "", graphSkillId: "" })).toBe(true);
    expect(isPlainLessonEntry({ openTopic: undefined, graphSkillId: undefined })).toBe(true);
  });
});
