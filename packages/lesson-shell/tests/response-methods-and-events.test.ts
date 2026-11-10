/**
 * Universal support tray + response methods (D1) contract locks.
 *
 * Both lesson runtimes (learning-svc and the web in-process fallback) validate
 * against the ONE zod enum declared in src/types.ts, so these tests are what
 * stops a support, regulation or emergency event from being silently rejected
 * on one platform, and what stops an alternative-access answer from being
 * refused because its input mode was never added to the closed enum.
 *
 * The enums are append-only: durable sessions and the offline event outbox
 * replay historical names, so reordering or dropping a member is a data bug,
 * not a refactor.
 */
import { describe, expect, it } from "vitest";
import {
  RESPONSE_METHODS,
  SHELL_EVENT_TYPES,
  answerRequestSchema,
  shellEventRequestSchema,
  type LessonShellState,
  type PrepareLessonResponse,
  type ResponseMethod,
  type ShellEventType,
} from "../src/types.js";

/**
 * The 28 event names that existed before D1, in their exact original order.
 * Additions append after this prefix; nothing here may move or disappear.
 */
const LEGACY_SHELL_EVENT_TYPES = [
  "lesson_started",
  "stage_started",
  "response_submitted",
  "hint_requested",
  "read_aloud_requested",
  "explain_again_requested",
  "another_way_requested",
  "break_started",
  "break_ended",
  "voice_fallback_used",
  "chat_message",
  "answer_correct",
  "answer_incorrect",
  "scaffold_applied",
  "difficulty_adjusted",
  "lesson_completed",
  "lesson_abandoned",
  "lesson_paused",
  "lesson_resumed",
  "stage_drag_start",
  "stage_drop",
  "stage_tap_count",
  "stage_ink_strokes",
  "stage_answer_submit",
  "stage_idle",
  "stage_help_request",
  "why_lesson_opened",
  "why_lesson_closed",
  "curriculum_degraded_rendered",
] as const;

const ADDED_SHELL_EVENT_TYPES = [
  "support_opened",
  "support_used",
  "response_method_changed",
  "emergency_assist_used",
  "regulation_tool_used",
  "regulation_returned",
] as const;

// Runtime-owned events appended after the client-accepted additions — they
// are written by the answer pipeline (verdict rows), never posted by a
// client, so they are asserted on the tail, not through the request schema.
// adaptive_action_applied: the server-applied adaptive action for a learner
// signal (Child-Profile Adaptive Teaching pack A06/R4) — runtime-owned.
// support_readiness_evaluated / support_delivery_reported / profile_reconciled
// (Profile Visibility & Recap pack): the support plan verdict, a validated
// client delivery claim and a safe-boundary reconciliation — written by the
// runtime's own routes, never accepted through /event.
// task_support_served: a classified task-support@v1 support the server served
// (its accommodation/strategy/cue/model/reveal class is the server's own).
const ADDED_RUNTIME_OWNED_EVENT_TYPES = [
  "response_recorded",
  "adaptive_action_applied",
  "support_readiness_evaluated",
  "support_delivery_reported",
  "profile_reconciled",
  "task_support_served",
] as const;

// teaching-runtime/v1: client-postable, unscored teaching events appended last.
const ADDED_TEACHING_EVENT_TYPES = [
  "teaching_cursor",
  "teaching_variant_chosen",
  "teaching_beat_viewed",
  "teaching_guided_attempt",
  "teaching_misconception_answered",
  "teaching_reteach_viewed",
  "teaching_skipped",
  "speak_model_revealed",
] as const;

describe("shell event types (D1 additions)", () => {
  it("keeps every pre-existing event name, in the same order", () => {
    expect(SHELL_EVENT_TYPES.slice(0, LEGACY_SHELL_EVENT_TYPES.length)).toEqual([
      ...LEGACY_SHELL_EVENT_TYPES,
    ]);
  });

  it("appends the support, response-method, emergency and regulation events", () => {
    expect(SHELL_EVENT_TYPES.slice(LEGACY_SHELL_EVENT_TYPES.length)).toEqual([
      ...ADDED_SHELL_EVENT_TYPES,
      ...ADDED_RUNTIME_OWNED_EVENT_TYPES,
      ...ADDED_TEACHING_EVENT_TYPES,
    ]);
    expect(SHELL_EVENT_TYPES).toHaveLength(
      LEGACY_SHELL_EVENT_TYPES.length + ADDED_SHELL_EVENT_TYPES.length + ADDED_RUNTIME_OWNED_EVENT_TYPES.length + ADDED_TEACHING_EVENT_TYPES.length,
    );
  });

  it("declares no duplicate event names", () => {
    expect(new Set(SHELL_EVENT_TYPES).size).toBe(SHELL_EVENT_TYPES.length);
  });

  it("accepts each new event through the request schema both runtimes validate with", () => {
    for (const eventType of ADDED_SHELL_EVENT_TYPES) {
      const parsed = shellEventRequestSchema.safeParse({
        eventType,
        clientEventId: `evt-${eventType}`,
      });
      expect(parsed.success, eventType).toBe(true);
      if (parsed.success) {
        // payload defaults to {} so a bare telemetry ping is valid.
        expect(parsed.data.payload).toEqual({});
      }
    }
  });

  it("carries the tray item id and the from/to method pair as payload, not new fields", () => {
    const supportUsed = shellEventRequestSchema.parse({
      eventType: "support_used",
      stepId: "s3",
      payload: { id: "read_aloud" },
      clientEventId: "evt-1",
    });
    expect(supportUsed.payload).toEqual({ id: "read_aloud" });

    const methodChanged = shellEventRequestSchema.parse({
      eventType: "response_method_changed",
      payload: { from: "tap", to: "aac" },
      clientEventId: "evt-2",
    });
    expect(methodChanged.payload).toEqual({ from: "tap", to: "aac" });
  });

  it("still refuses an event name that is not in the enum", () => {
    expect(
      shellEventRequestSchema.safeParse({
        eventType: "support_withheld",
        clientEventId: "evt-3",
      }).success,
    ).toBe(false);
  });

  it("keeps ShellEventType assignable from every new name", () => {
    const names: ShellEventType[] = [...ADDED_SHELL_EVENT_TYPES];
    expect(names).toHaveLength(ADDED_SHELL_EVENT_TYPES.length);
  });
});

describe("response methods", () => {
  it("declares the eight ways a learner can answer", () => {
    expect(RESPONSE_METHODS).toEqual([
      "tap",
      "voice",
      "type",
      "move",
      "aac",
      "switch",
      "partner",
      "look",
    ]);
    expect(new Set(RESPONSE_METHODS).size).toBe(RESPONSE_METHODS.length);
  });

  it("types ResponseMethod as exactly those members", () => {
    const method: ResponseMethod = "partner";
    expect(RESPONSE_METHODS).toContain(method);
  });
});

describe("answer request inputMode", () => {
  const base = { stepId: "s1", response: { choiceIndex: 1 }, clientEventId: "ans-1" };

  it("keeps the three original modes valid, with tap still the default", () => {
    for (const inputMode of ["tap", "type", "voice"] as const) {
      expect(answerRequestSchema.safeParse({ ...base, inputMode }).success, inputMode).toBe(true);
    }
    expect(answerRequestSchema.parse(base).inputMode).toBe("tap");
  });

  it("accepts the alternative-access modes added for the response switcher", () => {
    for (const inputMode of ["aac", "switch", "partner", "look"] as const) {
      const parsed = answerRequestSchema.safeParse({ ...base, inputMode });
      expect(parsed.success, inputMode).toBe(true);
      if (parsed.success) expect(parsed.data.inputMode).toBe(inputMode);
    }
  });

  it("only widens: every accepted mode is also a declared response method", () => {
    const accepted = ["tap", "type", "voice", "aac", "switch", "partner", "look"] as const;
    for (const mode of accepted) {
      expect(RESPONSE_METHODS).toContain(mode);
    }
  });

  it("still rejects an unknown mode", () => {
    expect(answerRequestSchema.safeParse({ ...base, inputMode: "telepathy" }).success).toBe(false);
  });
});

describe("responseMethod on the session contract", () => {
  const emptyState: LessonShellState = {
    version: 1,
    mode: "lesson",
    stepIndex: 0,
    phase: "idle",
    attempts: 0,
    hintLevel: 0,
    hintsUsed: 0,
    stars: 0,
    masteryStart: 0,
    masteryEst: 0,
    breaks: 0,
    paused: false,
    pausedAt: null,
    activeMs: 0,
    clockAt: "2026-01-01T00:00:00.000Z",
    confidenceStart: null,
    confidenceEnd: null,
    outcomes: [],
    applied: {},
    startedAt: "2026-01-01T00:00:00.000Z",
    completedAt: null,
  };

  it("is optional on durable state, so sessions saved before D1 still parse", () => {
    // Compiles without responseMethod: the field is additive, never required.
    expect(emptyState.responseMethod).toBeUndefined();
  });

  it("carries the learner's chosen method when one was set", () => {
    const withMethod: LessonShellState = { ...emptyState, responseMethod: "switch" };
    expect(withMethod.responseMethod).toBe("switch");
    expect(RESPONSE_METHODS).toContain(withMethod.responseMethod as ResponseMethod);
  });

  it("is optional on the prepare response and echoes the session value", () => {
    const withoutMethod: PrepareLessonResponse = { status: "ready" };
    expect(withoutMethod.responseMethod).toBeUndefined();

    const resumed: PrepareLessonResponse = { status: "resume", responseMethod: "aac" };
    expect(resumed.responseMethod).toBe("aac");
  });
});
