import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ANDROID_DISTRIBUTIONS,
  externalCheckoutEnabledFor,
  resolveAndroidDistribution,
} from "../lib/distributionPolicy.ts";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/**
 * DISTRIBUTION flag matrix (design gap G-09 / AC-14). The pure policy module
 * carries the whole decision so this suite can pin every cell:
 *
 *   platform  distribution   external checkout
 *   ios       (any)          NO  (guideline 3.1.1 — unchanged policy)
 *   android   play           NO  (Play Payments policy)
 *   android   direct         YES (sideload build)
 *   android   MISSING env    NO  (defaults to "play" — policy-safe)
 *   android   garbage env    NO  (fail closed, never fail open)
 *   web       (any)          YES
 */

test("the distribution vocabulary matches the store contract", () => {
  assert.deepEqual([...ANDROID_DISTRIBUTIONS], ["play", "direct"]);
});

test("a missing env var resolves to the policy-safe 'play' default", () => {
  assert.equal(resolveAndroidDistribution(undefined), "play");
  assert.equal(resolveAndroidDistribution(null), "play");
  assert.equal(resolveAndroidDistribution(""), "play");
});

test("unknown values fail CLOSED to 'play' — never open into a policy violation", () => {
  assert.equal(resolveAndroidDistribution("sideload"), "play");
  assert.equal(resolveAndroidDistribution("PLAY"), "play");
  assert.equal(resolveAndroidDistribution("Direct"), "play");
  assert.equal(resolveAndroidDistribution("true"), "play");
});

test("only the exact 'direct' value unlocks the direct distribution", () => {
  assert.equal(resolveAndroidDistribution("direct"), "direct");
  assert.equal(resolveAndroidDistribution("play"), "play");
});

test("external checkout matrix: iOS never, Android only when direct, web always", () => {
  // iOS: false regardless of distribution (unchanged store policy).
  assert.equal(externalCheckoutEnabledFor("ios", "play"), false);
  assert.equal(externalCheckoutEnabledFor("ios", "direct"), false);
  // Android: ONLY the direct (non-Play) build may open Stripe URLs.
  assert.equal(externalCheckoutEnabledFor("android", "play"), false);
  assert.equal(externalCheckoutEnabledFor("android", "direct"), true);
  // Web preview: allowed.
  assert.equal(externalCheckoutEnabledFor("web", "play"), true);
  assert.equal(externalCheckoutEnabledFor("web", "direct"), true);
});

test("the store build with a MISSING env var can never expose external checkout", () => {
  const distribution = resolveAndroidDistribution(process.env.SOME_UNSET_VAR_FOR_THIS_TEST);
  assert.equal(externalCheckoutEnabledFor("android", distribution), false);
});

test("the RN wrapper reads EXPO_PUBLIC_DISTRIBUTION and delegates to the pure policy", () => {
  const src = fs.readFileSync(path.join(HERE, "../lib/distribution.ts"), "utf8");
  assert.match(src, /process\.env\.EXPO_PUBLIC_DISTRIBUTION/);
  assert.match(src, /resolveAndroidDistribution/);
  assert.match(src, /externalCheckoutEnabledFor\(Platform\.OS, getAndroidDistribution\(\)\)/);
});
