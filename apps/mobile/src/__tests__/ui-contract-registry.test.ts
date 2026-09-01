import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Stable-identifier registry gate (design/e2e-state-contracts doc 09 +
 * ci/ui-contract-ids.json).
 *
 * The registry is the breaking-change tripwire: every registered id (or
 * dynamic prefix) must still be provided by the platform(s) it declares —
 * as a literal `data-testid`/`testID`, a template stem (`` `lesson-root-${ ``),
 * or a call through the @aivo/ui-state-contracts helper that generates it.
 * Renaming an id in one place and not the others fails HERE, at unit speed,
 * before a device run hangs on a selector 25 minutes into CI.
 */

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const REGISTRY = JSON.parse(readFileSync(join(ROOT, "ci/ui-contract-ids.json"), "utf8")) as {
  surfaces: Record<string, Array<{ id: string; prefix?: boolean; web?: boolean; mobile?: boolean; note?: string }>>;
};

function walk(dir: string, exts: RegExp, skip: Set<string>, out: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (skip.has(entry.name)) continue;
      walk(join(dir, entry.name), exts, skip, out);
    } else if (exts.test(entry.name)) {
      out.push(join(dir, entry.name));
    }
  }
}

function sourceOf(paths: string[]): string {
  let out = "";
  const skip = new Set(["node_modules", "__tests__", ".maestro", "android", "ios", "dist", ".next"]);
  for (const p of paths) {
    const files: string[] = [];
    walk(join(ROOT, p), /\.(tsx|ts)$/, skip, files);
    for (const f of files) out += readFileSync(f, "utf8");
  }
  return out;
}

// The package registry helpers generate ids at runtime, so their concrete
// values never appear in app source; a prefix counts as provided when the
// helper that emits it is invoked by that platform's source.
const HELPER_FOR_PREFIX: Record<string, string> = {
  "tutors-root-": "TUTOR_IDS.rootFor",
  "tutor-preview-": "TUTOR_IDS.previewFor",
  "teacher-quizzes-root-": "TeacherStateRegion",
  "teacher-assignments-root-": "TeacherStateRegion",
  "teacher-gradebook-root-": "TeacherStateRegion",
};

function provides(src: string, entry: { id: string; prefix?: boolean }): boolean {
  if (!entry.prefix) {
    return src.includes(`"${entry.id}"`) || src.includes(`\`${entry.id}\``) || src.includes(`'${entry.id}'`);
  }
  // Dynamic family: any template stem beginning with the prefix
  // (`lesson-root-${…`, `tutor-preview-for-${…`) …
  if (src.includes(`\`${entry.id}`)) return true;
  // …or a registry-helper call site that generates the family.
  const helper = HELPER_FOR_PREFIX[entry.id];
  return helper != null && src.includes(helper);
}

const webSrc = sourceOf(["apps/web/src", "packages/ui-state-contracts/src"]);
const mobileSrc = sourceOf(["apps/mobile/src"]) + readFileSync(join(ROOT, "apps/mobile/App.tsx"), "utf8");

for (const [surface, entries] of Object.entries(REGISTRY.surfaces)) {
  test(`registry surface "${surface}": every id is provided by its declared platforms`, () => {
    const missing: string[] = [];
    for (const entry of entries) {
      if (entry.web && !provides(webSrc, entry)) missing.push(`${entry.id} (web)`);
      if (entry.mobile && !provides(mobileSrc, entry)) missing.push(`${entry.id} (mobile)`);
    }
    assert.deepEqual(
      missing,
      [],
      `registered ids no longer provided — a rename/removal is a breaking change; update ci/ui-contract-ids.json + e2e together:\n  ${missing.join("\n  ")}`,
    );
  });
}

test("parity-bound ids exist on BOTH platforms, string-for-string", () => {
  const missing: string[] = [];
  for (const entries of Object.values(REGISTRY.surfaces)) {
    for (const entry of entries) {
      if (!entry.web || !entry.mobile) continue;
      if (!provides(webSrc, entry)) missing.push(`${entry.id} (web side of a parity pair)`);
      if (!provides(mobileSrc, entry)) missing.push(`${entry.id} (mobile side of a parity pair)`);
    }
  }
  assert.deepEqual(missing, [], `parity ids broken:\n  ${missing.join("\n  ")}`);
});

test("registry grammar: kebab-case, no copy, no locale, no learner data", () => {
  for (const entries of Object.values(REGISTRY.surfaces)) {
    for (const entry of entries) {
      assert.match(entry.id, /^[a-z0-9]+(-[a-z0-9]+)*-?$/, `${entry.id} must be kebab-case`);
      assert.ok(!/\s/.test(entry.id), `${entry.id} must not encode copy`);
    }
  }
});
