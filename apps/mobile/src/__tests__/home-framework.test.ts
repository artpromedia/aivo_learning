import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Role Home Framework — native invariants (design_handoff_home_experience).
 *
 * Three contracts the redesign exists to enforce, pinned as source-text
 * assertions in the same style as contract.test.ts:
 *
 *   1. One semantic contract. The native home kit must consume the SHARED
 *      resolvers from apps/web/src/components/home/contract.ts (task
 *      ordering, freshness legality) — a mobile-only fork of the ladder or
 *      the inbox ordering is how web and native drift apart again.
 *   2. State honesty. No `?? 0` in the home kit: unavailable data renders a
 *      doc-13 state, never a fabricated zero (audit defect C2).
 *   3. Waves default OFF. homeFlags must gate every wave through
 *      EXPO_PUBLIC_* env vars with default-off semantics so a plain build
 *      keeps the legacy screens (rollback = unset var).
 */

const SRC = join(import.meta.dirname ?? __dirname, "..");
const read = (rel: string) => readFileSync(join(SRC, rel), "utf8");

test("HomeKit consumes the shared platform-neutral contract, not a fork", () => {
  const kit = read("components/home/HomeKit.tsx");
  assert.match(kit, /from "@\/components\/home\/contract"/);
  assert.match(kit, /aboveFoldTasks/);
  assert.match(kit, /freshnessBadge/);
  // No local re-implementation of the category ordering.
  assert.doesNotMatch(kit, /safety.*required.*due.*intervention/s);
});

test("HomeKit renders no zero-defaulted reads (doc 13)", () => {
  const kit = read("components/home/HomeKit.tsx");
  const code = kit
    .split("\n")
    .map((line) => line.split("//")[0])
    .join("\n");
  assert.doesNotMatch(code, /\?\?\s*0(?![.\dxn])/);
  assert.doesNotMatch(code, /\|\|\s*0(?![.\dxn])/);
});

test("home framework waves are env-gated and default OFF", () => {
  const flags = read("homeFlags.ts");
  // Each wave is a statically-referenced EXPO_PUBLIC_* read (Expo only
  // inlines static references), and nothing defaults a wave to true.
  for (const wave of ["W2", "W3", "W4", "W5"]) {
    assert.match(
      flags,
      new RegExp(`process\\.env\\.EXPO_PUBLIC_FEATURE_HOME_FRAMEWORK_${wave}`),
      `wave ${wave} must be a static env read`,
    );
  }
  assert.doesNotMatch(flags, /=\s*true\b/);
  // The truthy set matches @aivo/feature-flags semantics.
  assert.match(flags, /"1", "true", "yes", "on"/);
});

test("the freshness vocabulary never pulses without a stream", () => {
  // The kit must not hand-roll a pulsing dot: the pulse flag comes from the
  // shared freshnessBadge resolver, which only sets it for `live`.
  const kit = read("components/home/HomeKit.tsx");
  assert.match(kit, /badge\.pulse/);
  assert.doesNotMatch(kit, /animate|Animated\.loop/i);
});
