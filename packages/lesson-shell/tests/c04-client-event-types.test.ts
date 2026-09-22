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
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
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
 * from the real emit sites rather than a hand-written list (verify-4 F1: a
 * list omitted the three `scaffold_applied` emits the band ladder and the
 * stage scene posted on every auto hint). Client code = the shared hook and
 * its transport (`apps/web/src/lib`), the web learner components
 * (`apps/web/src/components`) and the mobile app (`apps/mobile/src`) — the
 * web-local server (`apps/web/src/server`, `app/api`) writes runtime-owned
 * rows by design and is out of scope. Both sinks are scanned: the direct
 * `eventType: "…"` posts and the learner-event stream (`emit("…")`,
 * `emitEvent("…")`, `onLearnerEvent…("…")`) the hook forwards to `/event`.
 * Only literals in the STORED vocabulary count (other `eventType:` literals
 * belong to other channels, e.g. explainer or beat events).
 */
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const CLIENT_ROOTS = ["apps/web/src/lib", "apps/web/src/components", "apps/mobile/src"] as const;
const SKIP_DIRS = new Set(["__tests__", "node_modules", "dist", ".next"]);
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/;
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const SHELL_EVENT_LITERAL = /(?:\beventType:\s*|\b(?:emit|emitEvent|onLearnerEvent(?:Ref\.current)?)\??\.?\(\s*)["'`]([a-z_]+)["'`]/g;
const STORED: ReadonlySet<string> = new Set(SHELL_EVENT_TYPES);

function walk(dir: string, out: string[]): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(full, out);
    } else if (SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/** shell event type → the `file:line` sites that post it. */
function shippedShellEventSites(): Map<string, string[]> {
  const sites = new Map<string, string[]>();
  for (const root of CLIENT_ROOTS) {
    const dir = path.join(REPO_ROOT, root);
    if (!fs.existsSync(dir)) throw new Error(`client root missing: ${dir} (the scan must see every shipped emit site)`);
    for (const file of walk(dir, [])) {
      const lines = fs.readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        for (const match of line.matchAll(SHELL_EVENT_LITERAL)) {
          const type = match[1]!;
          if (!STORED.has(type)) continue;
          const list = sites.get(type) ?? [];
          list.push(`${path.relative(REPO_ROOT, file)}:${i + 1}`);
          sites.set(type, list);
        }
      });
    }
  }
  return sites;
}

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

    // The scan must be looking at the real clients: the hook's own posts, the
    // learner-event stream of the web stage AND of the mobile stage, and a
    // mobile screen's direct post.
    expect(shipped).toEqual(expect.arrayContaining(["hint_requested", "stage_help_request", "stage_answer_submit", "emergency_assist_used"]));
    expect(sites.get("stage_help_request")?.some((s) => s.startsWith("apps/web/src/components/")), "web stage emits").toBe(true);
    expect(sites.get("stage_help_request")?.some((s) => s.startsWith("apps/mobile/src/")), "mobile stage emits").toBe(true);
    expect(sites.get("hint_requested")?.some((s) => s.startsWith("apps/web/src/lib/lesson-shell/")), "hook posts").toBe(true);

    const refused = shipped.filter((t) => !isClientShellEventType(t)).map((t) => `${t} ← ${sites.get(t)!.join(", ")}`);
    expect(refused, "shipped emits of a runtime-owned type: the /event routes of BOTH runtimes answer 400 invalid_event for these").toEqual([]);
    for (const eventType of shipped) {
      const parsed = shellEventRequestSchema.safeParse({ eventType, clientEventId: "k-1", payload: { rung: 0, auto: true } });
      expect(parsed.success, `${eventType} ← ${sites.get(eventType)!.join(", ")}`).toBe(true);
    }
  });

  it("still enforces the attempt-key namespace on the client key", () => {
    expect(shellEventRequestSchema.safeParse({ eventType: "hint_requested", clientEventId: "k:verdict" }).success).toBe(false);
    expect(shellEventRequestSchema.safeParse({ eventType: "hint_requested", clientEventId: "k 1" }).success).toBe(false);
  });
});
