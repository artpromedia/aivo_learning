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
  shellEventLiteralsOnLine,
  scanShippedShellEventLiterals,
  shippedShellEventSites,
} from "./helpers/shipped-shell-event-sites.js";
import {
  CLIENT_SHELL_EVENT_TYPES,
  RUNTIME_OWNED_SHELL_EVENT_TYPES,
  RUNTIME_OWNED_SHELL_EVENT_MESSAGE,
  SHELL_EVENT_TYPES,
  isClientShellEventType,
  isRuntimeOwnedShellEventType,
  shellEventRequestSchema,
} from "../src/index.js";

const RECEIPT_CLASS = ["response_submitted", "answer_correct", "answer_incorrect", "scaffold_applied", "difficulty_adjusted", "stage_started"] as const;
const LIFECYCLE = ["lesson_started", "lesson_completed", "lesson_abandoned", "lesson_paused", "lesson_resumed"] as const;

/**
 * Every shell event type the SHIPPED clients post through `/event`, derived
 * from the real emit sites rather than a hand-written list (verify-3 F1: a
 * list omitted the three `scaffold_applied` emits the band ladder and the
 * stage scene posted on every auto hint). The scanner lives in
 * `./helpers/shipped-shell-event-sites.ts` (shared with the verify-4 probe so
 * the guard and the probe cannot drift). It sees EVERY sink into `/event`
 * (verify-4 F1 — fix 4 saw only the first two): the direct `eventType: "…"`
 * posts including both branches of a conditional literal, the learner-event
 * stream (`emit("…")`, `emitEvent("…")`, `onLearnerEvent…("…")`) the hook
 * forwards, and the hook's public `stageEvent("…")` called directly by
 * shipped screens/components. Only literals in the STORED vocabulary count
 * for the wire assertion (other `eventType:` literals belong to other
 * channels, e.g. explainer or beat events); the learner-event sinks are
 * additionally held to the stored vocabulary itself (see the last test).
 */
const STORED: ReadonlySet<string> = new Set(SHELL_EVENT_TYPES);

/**
 * Learner-event sinks that hand a type OUTSIDE the stored vocabulary to the
 * hook. Neither runtime has ever accepted these (a server 400 dropped by the
 * `void` at HEAD; refused by the hook guard with a dev warning since fix 4),
 * so they are NOT C04 regressions — but they are exactly the silent-loss
 * class this guard exists for, so each one is named here with its owner and
 * pinned to its file. A new type, or the same type from a new file, fails.
 * The owner closes an entry by appending the type to SHELL_EVENT_TYPES
 * (append-only is allowed) or by no longer posting it.
 */
const KNOWN_OUT_OF_VOCABULARY_LEARNER_SINKS: ReadonlyArray<{ type: string; file: string; owner: string }> = [
  // The presym cause-effect tile (pre-existing at HEAD 7718f65e:605 / :429; D01/C03 own the tile).
  { type: "presym_cause_effect", file: "apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx", owner: "D01/C03 presym tile" },
  { type: "presym_cause_effect", file: "apps/mobile/src/screens/TutorStage.tsx", owner: "D01/C03 presym tile" },
];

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

  it("accepts every client-postable type on the wire", () => {
    for (const eventType of CLIENT_SHELL_EVENT_TYPES) {
      const parsed = shellEventRequestSchema.safeParse({ eventType, clientEventId: "k-1" });
      expect(parsed.success, eventType).toBe(true);
      if (parsed.success) expect(parsed.data.eventType).toBe(eventType);
    }
  });

  it("every shell event type the SHIPPED web/mobile clients post (derived from the real emit sites) is client vocabulary the wire accepts", () => {
    const sites = shippedShellEventSites();
    const shipped = [...sites.keys()].sort();

    // The scan must be looking at the real clients, through EVERY sink: the
    // hook's own posts, the learner-event stream of the web stage AND of the
    // mobile stage, a mobile screen's direct `eventType:` post, the hook's
    // `stageEvent("…")` called directly by a web component and by a mobile
    // screen, and BOTH branches of WhyLessonPanel's conditional literal.
    expect(shipped).toEqual(
      expect.arrayContaining(["hint_requested", "stage_help_request", "stage_answer_submit", "emergency_assist_used", "why_lesson_opened", "why_lesson_closed"]),
    );
    expect(sites.get("stage_help_request")?.some((s) => s.startsWith("apps/web/src/components/learner/stage/")), "web stage emits").toBe(true);
    expect(sites.get("stage_help_request")?.some((s) => s.startsWith("apps/mobile/src/components/stage/")), "mobile stage emits").toBe(true);
    expect(sites.get("hint_requested")?.some((s) => s.startsWith("apps/web/src/lib/lesson-shell/")), "hook posts").toBe(true);
    expect(
      sites.get("stage_answer_submit")?.some((s) => s.startsWith("apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:")),
      "direct view.stageEvent(\"…\") sink in a web component",
    ).toBe(true);
    expect(
      sites.get("stage_help_request")?.some((s) => s.startsWith("apps/mobile/src/screens/TutorStage.tsx:")),
      "direct session.stageEvent(\"…\") sink in a mobile screen",
    ).toBe(true);
    const whyLesson = "apps/web/src/components/learner/lesson-shell/WhyLessonPanel.tsx:";
    expect(sites.get("why_lesson_opened")?.some((s) => s.startsWith(whyLesson)), "conditional literal, first branch").toBe(true);
    expect(sites.get("why_lesson_closed")?.some((s) => s.startsWith(whyLesson)), "conditional literal, second branch").toBe(true);

    const refused = shipped.filter((t) => !isClientShellEventType(t)).map((t) => `${t} ← ${sites.get(t)!.join(", ")}`);
    expect(refused, "shipped emits of a runtime-owned type: the /event routes of BOTH runtimes answer 400 invalid_event for these").toEqual([]);
    for (const eventType of shipped) {
      const parsed = shellEventRequestSchema.safeParse({ eventType, clientEventId: "k-1", payload: { rung: 0, auto: true } });
      expect(parsed.success, `${eventType} ← ${sites.get(eventType)!.join(", ")}`).toBe(true);
    }
  });

  it("the scanner recognises every shipped sink shape on a line (and ignores non-literal / prose forms)", () => {
    const types = (line: string) => shellEventLiteralsOnLine(line).map((l) => `${l.sink}:${l.type}`);
    // Direct durable posts, incl. both branches of a conditional literal.
    expect(types('      eventType: "hint_requested",')).toEqual(["eventType:hint_requested"]);
    expect(types('      eventType: next ? "why_lesson_opened" : "why_lesson_closed",')).toEqual(["eventType:why_lesson_opened", "eventType:why_lesson_closed"]);
    // The learner-event stream shapes.
    expect(types('    emit("scaffold_applied", { reason: "wrong_answer_auto_hint", rung: 0 });')).toEqual(["learnerSink:scaffold_applied"]);
    expect(types('      emitEvent("scaffold_applied", { reason: "wrong_drop_auto_hint", rung: 0 });')).toEqual(["learnerSink:scaffold_applied"]);
    expect(types('    onLearnerEvent?.("stage_help_request", { rung, served: support !== null });')).toEqual(["learnerSink:stage_help_request"]);
    expect(types('  onLearnerEventRef.current?.("stage_answer_submit", payload);')).toEqual(["learnerSink:stage_answer_submit"]);
    // The hook's direct stageEvent("…") sink — web component and mobile screen forms.
    expect(types('                  view.stageEvent("stage_answer_submit", {')).toEqual(["learnerSink:stage_answer_submit"]);
    expect(types('      session.stageEvent("stage_help_request", { aac: kind });')).toEqual(["learnerSink:stage_help_request"]);
    expect(types('          onTileEvent={(payload) => view.stageEvent("presym_cause_effect", payload)}')).toEqual(["learnerSink:presym_cause_effect"]);
    // A future runtime-owned literal in any of these shapes is caught.
    expect(types('      session.stageEvent("response_submitted", { result: "correct" });')).toEqual(["learnerSink:response_submitted"]);
    // Non-literal forwarding and prose are not sites.
    expect(types('        eventType: type,')).toEqual([]);
    expect(types('      (type: string, payload: Record<string, string | number | boolean>) => {')).toEqual([]);
    expect(types(' * refuses them (a client copy of scaffold_applied used to double-count).')).toEqual([]);
  });

  it("every literal a shipped learner-event sink hands to the hook is in the STORED vocabulary, except the named pre-existing exceptions", () => {
    const outOfVocabulary = scanShippedShellEventLiterals().filter((s) => s.sink === "learnerSink" && !STORED.has(s.type));
    const unexpected = outOfVocabulary
      .filter((s) => !KNOWN_OUT_OF_VOCABULARY_LEARNER_SINKS.some((k) => k.type === s.type && k.file === s.file))
      .map((s) => `${s.site}:${s.type}`)
      .sort();
    expect(
      unexpected,
      "learner-event sinks posting a type outside SHELL_EVENT_TYPES: neither runtime accepts it and the hook guard drops it (silently in production) — append it to the vocabulary or stop posting it",
    ).toEqual([]);
    // The exceptions stay pinned to their files: when an owner closes one,
    // the entry above is removed rather than left to hide a new site.
    for (const known of KNOWN_OUT_OF_VOCABULARY_LEARNER_SINKS) {
      expect(STORED.has(known.type), `${known.type} is now stored vocabulary — remove its exception`).toBe(false);
    }
  });

  it("still enforces the attempt-key namespace on the client key", () => {
    expect(shellEventRequestSchema.safeParse({ eventType: "hint_requested", clientEventId: "k:verdict" }).success).toBe(false);
    expect(shellEventRequestSchema.safeParse({ eventType: "hint_requested", clientEventId: "k 1" }).success).toBe(false);
  });
});
