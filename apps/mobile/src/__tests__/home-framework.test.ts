import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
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
 *   3. One composition. The W6 cleanup retired the legacy screens and the
 *      wave gating with them — no screen may re-grow a homeFlags fork or an
 *      EXPO_PUBLIC_FEATURE_HOME_FRAMEWORK_* branch.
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

test("the recomposed homes are unconditional — no wave gating remains (W6 cleanup)", () => {
  // The flags module itself is gone…
  assert.equal(existsSync(join(SRC, "homeFlags.ts")), false, "homeFlags.ts must stay deleted");
  // …and no screen re-introduces a wave gate or a legacy-composition fork.
  for (const file of readdirSync(join(SRC, "screens"))) {
    if (!file.endsWith(".tsx")) continue;
    const screenSrc = read(join("screens", file));
    assert.doesNotMatch(screenSrc, /homeWaveEnabled|homeFlags/, `${file} must not gate on home waves`);
    assert.doesNotMatch(
      screenSrc,
      /EXPO_PUBLIC_FEATURE_HOME_FRAMEWORK/,
      `${file} must not read a home-framework env var`,
    );
  }
});

test("the freshness vocabulary never pulses without a stream", () => {
  // The kit must not hand-roll a pulsing dot: the pulse flag comes from the
  // shared freshnessBadge resolver, which only sets it for `live`.
  const kit = read("components/home/HomeKit.tsx");
  assert.match(kit, /badge\.pulse/);
  assert.doesNotMatch(kit, /animate|Animated\.loop/i);
});
