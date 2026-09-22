/**
 * C04 fix 4 — the support-event WIRE vocabulary is the client-postable
 * subset of SHELL_EVENT_TYPES. The runtime-owned types (the attempt /
 * verdict / scaffold / stage / adjustment rows the answer transaction
 * writes, and the session-lifecycle rows) are correctness data the tutor
 * agent's decision record resolves from, so `shellEventRequestSchema`
 * refuses them before either runtime reads or writes anything. The stored
 * vocabulary stays append-only and untouched.
 */
import { describe, it, expect } from "vitest";
import {
  CLIENT_SHELL_EVENT_TYPES,
  RUNTIME_OWNED_SHELL_EVENT_TYPES,
  RUNTIME_OWNED_SHELL_EVENT_MESSAGE,
  SHELL_EVENT_TYPES,
  isClientShellEventType,
  isRuntimeOwnedShellEventType,
  shellEventRequestSchema,
  type ClientShellEventType,
} from "../src/index.js";

const RECEIPT_CLASS = ["response_submitted", "answer_correct", "answer_incorrect", "scaffold_applied", "difficulty_adjusted", "stage_started"] as const;
const LIFECYCLE = ["lesson_started", "lesson_completed", "lesson_abandoned", "lesson_paused", "lesson_resumed"] as const;
/** Every event type the shipped web hook / mobile stage post through `/event`. */
const SHIPPED_CLIENT_EVENTS = [
  "hint_requested",
  "another_way_requested",
  "read_aloud_requested",
  "explain_again_requested",
  "chat_message",
  "voice_fallback_used",
  "break_started",
  "break_ended",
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
  "support_opened",
  "support_used",
  "response_method_changed",
  "emergency_assist_used",
  "regulation_tool_used",
  "regulation_returned",
] as const;

describe("C04 fix 4: client vs runtime-owned shell event vocabularies", () => {
  it("partitions SHELL_EVENT_TYPES exactly, in stored order, without touching the stored vocabulary", () => {
    const runtime = new Set<string>(RUNTIME_OWNED_SHELL_EVENT_TYPES);
    expect([...CLIENT_SHELL_EVENT_TYPES]).toEqual(SHELL_EVENT_TYPES.filter((t) => !runtime.has(t)));
    expect(CLIENT_SHELL_EVENT_TYPES.length + RUNTIME_OWNED_SHELL_EVENT_TYPES.length).toBe(SHELL_EVENT_TYPES.length);
    for (const t of RUNTIME_OWNED_SHELL_EVENT_TYPES) expect(SHELL_EVENT_TYPES).toContain(t);
    for (const t of SHELL_EVENT_TYPES) expect(isClientShellEventType(t) !== isRuntimeOwnedShellEventType(t)).toBe(true);
    expect(isClientShellEventType("not_an_event")).toBe(false);
    expect(isRuntimeOwnedShellEventType(undefined)).toBe(false);
  });

  it("owns every receipt-class and session-lifecycle type", () => {
    for (const t of [...RECEIPT_CLASS, ...LIFECYCLE]) {
      expect(isRuntimeOwnedShellEventType(t), t).toBe(true);
      expect(isClientShellEventType(t), t).toBe(false);
    }
  });

  it("refuses every runtime-owned type on the wire, naming the rule", () => {
    for (const eventType of RUNTIME_OWNED_SHELL_EVENT_TYPES) {
      const parsed = shellEventRequestSchema.safeParse({ eventType, stepId: "n3", clientEventId: "k-1", payload: { result: "correct" } });
      expect(parsed.success, eventType).toBe(false);
      if (!parsed.success) {
        const issue = parsed.error.issues.find((i) => i.path.join(".") === "eventType");
        expect(issue?.message, eventType).toBe(RUNTIME_OWNED_SHELL_EVENT_MESSAGE);
      }
    }
    const unknown = shellEventRequestSchema.safeParse({ eventType: "not_an_event", clientEventId: "k-1" });
    expect(unknown.success).toBe(false);
    if (!unknown.success) {
      expect(unknown.error.issues[0]?.message).not.toBe(RUNTIME_OWNED_SHELL_EVENT_MESSAGE);
    }
  });

  it("accepts every client-postable type, including everything the shipped clients post", () => {
    for (const eventType of CLIENT_SHELL_EVENT_TYPES) {
      const parsed = shellEventRequestSchema.safeParse({ eventType, clientEventId: "k-1" });
      expect(parsed.success, eventType).toBe(true);
      if (parsed.success) expect(parsed.data.eventType).toBe(eventType);
    }
    for (const eventType of SHIPPED_CLIENT_EVENTS) {
      const t: ClientShellEventType = eventType;
      expect(isClientShellEventType(t), eventType).toBe(true);
    }
  });

  it("still enforces the attempt-key namespace on the client key", () => {
    expect(shellEventRequestSchema.safeParse({ eventType: "hint_requested", clientEventId: "k:verdict" }).success).toBe(false);
    expect(shellEventRequestSchema.safeParse({ eventType: "hint_requested", clientEventId: "k 1" }).success).toBe(false);
  });
});
