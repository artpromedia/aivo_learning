/**
 * C04 — the derived list of every shell event type the SHIPPED web/mobile
 * clients hand to a `/event` sink, scanned from the real emit sites (test
 * helper; shared by `c04-client-event-types.test.ts` and the verify-4 probe
 * so the guard and the probe can never drift apart again).
 *
 * Client code = the shared hook and its transport (`apps/web/src/lib`), the
 * web learner components (`apps/web/src/components`) and the mobile app
 * (`apps/mobile/src`). The web-local server (`apps/web/src/server`,
 * `app/api`) writes runtime-owned rows by design and is out of scope.
 *
 * Every sink into the `/event` routes is scanned (verify-4 F1 — the fix-4
 * scan saw only the first three shapes):
 *  1. `eventType: "…"` — the direct durable posts (hook, WhyLessonPanel,
 *     EmergencyAssist, …); EVERY literal after `eventType:` on the line
 *     counts, so both branches of `eventType: cond ? "a" : "b"` are seen;
 *  2. the learner-event stream the hook forwards: `emit("…")`,
 *     `emitEvent("…")`, `onLearnerEvent("…")` / `onLearnerEventRef.current?.("…")`;
 *  3. the hook's public `stageEvent(type, payload)` called DIRECTLY with a
 *     literal by shipped screens/components (`view.stageEvent("…")`,
 *     `session.stageEvent("…")`).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SHELL_EVENT_TYPES } from "../../src/index.js";

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
export const CLIENT_ROOTS = ["apps/web/src/lib", "apps/web/src/components", "apps/mobile/src"] as const;
const SKIP_DIRS = new Set(["__tests__", "node_modules", "dist", ".next"]);
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/;
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const STORED: ReadonlySet<string> = new Set(SHELL_EVENT_TYPES);

/** Shape 1: the `eventType:` field — everything after it on the line is searched for literals. */
const EVENT_TYPE_FIELD = /\beventType:(.*)$/;
const STRING_LITERAL = /["'`]([a-z_]+)["'`]/g;
/** Shapes 2 + 3: the learner-event stream sinks and the hook's direct `stageEvent("…")` sink. */
export const LEARNER_SINK_LITERAL = /\b(?:emit|emitEvent|onLearnerEvent(?:Ref\.current)?|stageEvent)\??\.?\(\s*["'`]([a-z_]+)["'`]/g;

export type LiteralSink = "eventType" | "learnerSink";
export interface ShellEventLiteral {
  type: string;
  sink: LiteralSink;
}

/** Every event-type literal a single source line hands to a `/event` sink (pure; unit-tested against the exact shipped shapes). */
export function shellEventLiteralsOnLine(line: string): ShellEventLiteral[] {
  const out: ShellEventLiteral[] = [];
  const field = EVENT_TYPE_FIELD.exec(line);
  if (field) {
    for (const m of field[1]!.matchAll(STRING_LITERAL)) out.push({ type: m[1]!, sink: "eventType" });
  }
  for (const m of line.matchAll(LEARNER_SINK_LITERAL)) out.push({ type: m[1]!, sink: "learnerSink" });
  return out;
}

export function walkClientSources(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walkClientSources(full, out);
    } else if (SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

export interface ShellEventSite extends ShellEventLiteral {
  /** `apps/…/File.tsx:line`, relative to the repo root. */
  site: string;
  file: string;
}

/** Every literal handed to a `/event` sink anywhere under the client roots (no vocabulary filter). A missing root throws — never a silent pass. */
export function scanShippedShellEventLiterals(): ShellEventSite[] {
  const found: ShellEventSite[] = [];
  for (const root of CLIENT_ROOTS) {
    const dir = path.join(REPO_ROOT, root);
    if (!fs.existsSync(dir)) throw new Error(`client root missing: ${dir} (the scan must see every shipped emit site)`);
    for (const file of walkClientSources(dir)) {
      const rel = path.relative(REPO_ROOT, file);
      fs.readFileSync(file, "utf8").split("\n").forEach((line, i) => {
        for (const literal of shellEventLiteralsOnLine(line)) found.push({ ...literal, file: rel, site: `${rel}:${i + 1}` });
      });
    }
  }
  return found;
}

/** shell event type (STORED vocabulary only) → the `file:line` sites that post it. */
export function shippedShellEventSites(): Map<string, string[]> {
  const sites = new Map<string, string[]>();
  for (const { type, site } of scanShippedShellEventLiterals()) {
    if (!STORED.has(type)) continue;
    const list = sites.get(type) ?? [];
    list.push(site);
    sites.set(type, list);
  }
  return sites;
}

/** `file:line:type` for every stored-vocabulary literal — the probe's comparison shape. */
export function shippedShellEventSiteKeys(): Set<string> {
  const keys = new Set<string>();
  for (const [type, list] of shippedShellEventSites()) for (const site of list) keys.add(`${site}:${type}`);
  return keys;
}
