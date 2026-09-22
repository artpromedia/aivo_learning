/**
 * C04 verify-4 probe — does fix 4's "derived shipped-client list" really see
 * every sink into the `/event` routes?
 *
 * `c04-client-event-types.test.ts` asserts that every shell event type the
 * SHIPPED web/mobile clients post is client vocabulary, deriving the list
 * from three call shapes: `eventType: "…"`, and the learner-event stream's
 * `emit("…")` / `emitEvent("…")` / `onLearnerEvent…("…")`. The shared hook
 * exposes a FOURTH sink into the same route — `view.stageEvent("…", payload)`
 * / `session.stageEvent("…", payload)` — that components and screens call
 * directly, and a conditional literal (`eventType: cond ? "a" : "b"`) does
 * not match `eventType:\s*["']`. This probe re-runs the scan with those
 * shapes added and asserts the narrow scan already saw every site.
 *
 * Expected on the fix-4 tree: test 1 FAILS (the narrow scan misses the
 * direct `stageEvent("…")` callers and the conditional literal), test 2
 * PASSES (no shipped site posts a runtime-owned type today — the product is
 * fine; the regression guard is what has the blind spot).
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SHELL_EVENT_TYPES, isClientShellEventType } from "../src/index.js";
import { shippedShellEventSiteKeys } from "./helpers/shipped-shell-event-sites.js";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const CLIENT_ROOTS = ["apps/web/src/lib", "apps/web/src/components", "apps/mobile/src"] as const;
const SKIP_DIRS = new Set(["__tests__", "node_modules", "dist", ".next"]);
const SOURCE_FILE = /\.(?:[cm]?[jt]sx?)$/;
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const STORED: ReadonlySet<string> = new Set(SHELL_EVENT_TYPES);

/**
 * The guard's REAL scan (fix 5): `c04-client-event-types.test.ts` derives its
 * shipped list from `./helpers/shipped-shell-event-sites.ts`, so this probe
 * compares the wider scan against the scanner the guard actually runs — a
 * verbatim copy of fix 4's regex (which this constant used to be) could
 * drift from the guard and prove nothing about it.
 */
const narrowScan = (): Set<string> => shippedShellEventSiteKeys();
/** The same, plus the hook's direct `stageEvent("…")` sink and any literal after `eventType:` on the line (conditional form). */
const WIDE = /(?:\beventType:[^"'`\n]*|\b(?:emit|emitEvent|onLearnerEvent(?:Ref\.current)?|stageEvent)\??\.?\(\s*)["'`]([a-z_]+)["'`]/g;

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

/** `file:line:type` for every literal a regex finds; `storedOnly` keeps only stored-vocabulary types (the fix-4 scan's filter). */
function scan(re: RegExp, storedOnly: boolean): Set<string> {
  const found = new Set<string>();
  for (const root of CLIENT_ROOTS) {
    const dir = path.join(REPO_ROOT, root);
    if (!fs.existsSync(dir)) throw new Error(`client root missing: ${dir}`);
    for (const file of walk(dir, [])) {
      const lines = fs.readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        for (const match of line.matchAll(re)) {
          const type = match[1]!;
          if (storedOnly && !STORED.has(type)) continue;
          found.add(`${path.relative(REPO_ROOT, file)}:${i + 1}:${type}`);
        }
      });
    }
  }
  return found;
}

describe("C04 verify-4 probe: the derived shipped-client scan sees every sink into /event", () => {
  it("the fix-4 scan already sees every stored-vocabulary literal a wider scan (direct stageEvent(\"…\") callers, conditional eventType literals) finds", () => {
    const narrow = narrowScan();
    const wide = scan(WIDE, true);
    const missed = [...wide].filter((s) => !narrow.has(s)).sort();
    expect(missed, "shipped /event sinks the fix-4 derived scan does not see (a future runtime-owned type here would pass the package test)").toEqual([]);
  });

  it("no shipped site — including the direct stageEvent(\"…\") callers — posts a runtime-owned type (the product is fine today; only the guard is blind)", () => {
    const wide = scan(WIDE, true);
    const refused = [...wide].filter((s) => !isClientShellEventType(s.slice(s.lastIndexOf(":") + 1))).sort();
    expect(refused).toEqual([]);
    // Diagnostic only (pre-existing at HEAD, not C04's): literals handed to
    // stageEvent/emit that are not in the STORED vocabulary never land in
    // either runtime (400 at HEAD; dropped by the hook guard since fix 4).
    const LEARNER_SINK = /\b(?:stageEvent|emit|emitEvent|onLearnerEvent(?:Ref\.current)?)\??\.?\(\s*["'`]([a-z_]+)["'`]/g;
    const outOfVocabulary = [...scan(LEARNER_SINK, false)].filter((s) => !STORED.has(s.slice(s.lastIndexOf(":") + 1))).sort();
    if (outOfVocabulary.length) console.info(`[c04-probe] learner-event sinks posting a type outside SHELL_EVENT_TYPES (never accepted by either runtime; pre-existing at HEAD): ${outOfVocabulary.join(", ")}`);
  });
});
