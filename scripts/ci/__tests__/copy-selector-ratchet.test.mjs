import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Copy-selector ratchet (design/e2e-state-contracts doc 09 rule 5).
 *
 * E2E suites select by id/role/data-* — a `getByText` couples a lifecycle
 * assertion to one locale's copy, which is exactly what broke the device
 * lanes. The five contract surfaces now expose semantic ids, so NEW copy
 * selectors are forbidden; the pre-existing admin/district/plane usages are
 * grandfathered at their current counts and may only shrink. Lower a file's
 * baseline (or delete its entry) when you convert it.
 */

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const BASELINE = JSON.parse(readFileSync(join(ROOT, "e2e/copy-selector-baseline.json"), "utf8"));

function specFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.endsWith("-snapshots") || entry.name === "node_modules") continue;
      specFiles(p, out);
    } else if (/\.ts$/.test(entry.name)) {
      out.push(p);
    }
  }
  return out;
}

test("getByText only shrinks: no new copy selectors anywhere, grandfathered files never grow", () => {
  const grandfathered = BASELINE.grandfathered;
  const offenders = [];
  const stale = [];
  for (const file of specFiles(join(ROOT, "e2e/tests"))) {
    const rel = relative(ROOT, file).replace(/\\/g, "/");
    const count = (readFileSync(file, "utf8").match(/getByText/g) ?? []).length;
    const allowed = grandfathered[rel] ?? 0;
    if (count > allowed) {
      offenders.push(`${rel}: ${count} getByText (allowed ${allowed}) — select by id/role/data-* instead`);
    } else if (count < allowed) {
      stale.push(`${rel}: baseline says ${allowed} but only ${count} remain — ratchet the baseline down`);
    }
  }
  assert.deepEqual(offenders, [], `new copy selectors:\n  ${offenders.join("\n  ")}`);
  assert.deepEqual(stale, [], `keep the ratchet honest:\n  ${stale.join("\n  ")}`);
});

test("every grandfathered file still exists (a deleted suite frees its allowance)", () => {
  const missing = Object.keys(BASELINE.grandfathered).filter((rel) => {
    try {
      readFileSync(join(ROOT, rel));
      return false;
    } catch {
      return true;
    }
  });
  assert.deepEqual(missing, [], `remove deleted files from the baseline: ${missing.join(", ")}`);
});
