#!/usr/bin/env node
/**
 * Guard: native `fetch` must never be STORED bare on an object property,
 * class field, or `this.*` slot.
 *
 * Why this exists (P0 — the 2026-08-21 Clerk exchange outage class, fixed at
 * 9a6c1ba): `deps.fetchImpl = fetch` followed by `deps.fetchImpl(...)` is a
 * method-style call, so native fetch receives the holder object as `this`.
 * Chromium brand-checks the receiver and throws "Illegal invocation"
 * SYNCHRONOUSLY — before any request is dispatched — and a defensive
 * catch-all then misreads a deterministic bug as a transient network error.
 * Node's undici fetch tolerates a foreign receiver, which is exactly why the
 * pattern survives in server code until the day it is bundled for a browser.
 *
 * The fix idiom is a wrapper that keeps the receiver free:
 *   fetchImpl: options.fetchImpl ?? ((...args) => fetch(...args))
 *
 * NOT flagged (safe by construction): a bare local call through a variable —
 * `const f = opts.fetch ?? fetch; f(url)` — passes `this === undefined`,
 * which WebIDL substitutes with the global. Only property/field storage
 * creates the foreign receiver.
 *
 * Escape hatch for a reviewed exception: append `// unbound-fetch-ok` to the
 * line.
 *
 * Usage:
 *   node scripts/ci/check-unbound-fetch.mjs        # exit 1 on any hit
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const SCAN_ROOTS = ["apps", "packages", "services"];
const SOURCE_RE = /\.(ts|tsx|mts|cts|js|mjs|jsx)$/;
const EXCLUDED_DIR_RE =
  /(^|\/)(node_modules|dist|build|coverage|\.next|\.expo|__tests__|__fixtures__|__mocks__)(\/|$)/;
const EXCLUDED_FILE_RE = /(\.test\.|\.spec\.|\.d\.ts$)/;

/**
 * Hazard shapes, all requiring the stored value to END in bare `fetch`
 * (an arrow wrapper ends in `fetch(...args)` and never matches):
 *   1. object property:      `fetchImpl: options.fetchImpl ?? fetch,`
 *                            `fetchFn: fetch,`
 *   2. this-slot assignment: `this.fetchImpl = options.fetchImpl ?? fetch;`
 *   3. ctor parameter property / modifier class field (a this-slot):
 *                            `private readonly fetchImpl: FetchFn = fetch,`
 *
 * Deliberately NOT a hazard, and not matched: a plain function-parameter
 * default (`fetchImpl: typeof fetch = fetch`) — the callee invokes it as a
 * bare local (`fetchImpl(...)`), so the receiver stays undefined→global.
 * Rule 3 therefore requires an access modifier or `readonly`, which is what
 * turns a constructor parameter into a stored this-slot.
 */
const HAZARDS = [
  /\b\w+\s*:\s*(?:[\w.$]+\s*(?:\?\?|\|\|)\s*)?fetch\s*[,}]/,
  /\bthis\.[\w$]+\s*=\s*(?:[\w.$]+\s*(?:\?\?|\|\|)\s*)?fetch\s*;/,
  /^\s*(?:(?:public|private|protected)\s+(?:readonly\s+)?|readonly\s+)[\w$]+\s*(?::\s*[^=]+)?=\s*(?:[\w.$]+\s*(?:\?\?|\|\|)\s*)?fetch\s*[,;)]/,
];

function* walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(repoRoot, full);
    if (EXCLUDED_DIR_RE.test(rel)) continue;
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile() && SOURCE_RE.test(entry.name) && !EXCLUDED_FILE_RE.test(entry.name)) {
      yield { full, rel };
    }
  }
}

const offenders = [];
for (const root of SCAN_ROOTS) {
  const abs = path.join(repoRoot, root);
  if (!fs.existsSync(abs)) continue;
  for (const { full, rel } of walk(abs)) {
    const lines = fs.readFileSync(full, "utf8").split("\n");
    lines.forEach((line, i) => {
      if (line.includes("unbound-fetch-ok")) return;
      // Type positions (`typeof fetch`, `Parameters<typeof fetch>`) are not
      // values; strip them before matching so annotations never flag.
      const value = line.replace(/typeof\s+fetch/g, "typeof __fetch_t");
      if (HAZARDS.some((re) => re.test(value))) {
        offenders.push(`${rel}:${i + 1}: ${line.trim()}`);
      }
    });
  }
}

if (offenders.length > 0) {
  console.error(
    "Unbound native fetch stored on a property/field — method-style calls throw" +
      ' "Illegal invocation" in browsers (2026-08-21 outage class).\n' +
      "Wrap it: `options.fetchImpl ?? ((...args) => fetch(...args))`.\n",
  );
  for (const o of offenders) console.error(`  ${o}`);
  process.exit(1);
}
console.log("check-unbound-fetch: no bare stored native fetch found.");
