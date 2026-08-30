/**
 * D0 safe profile resolution · mobile core + wiring contracts.
 *
 * The one rule these tests exist to make unbreakable: A FAILED, SLOW OR
 * ABSENT PROFILE READ NEVER RENDERS THE LEAST SUPPORTED PRESENTATION. It
 * degrades to the device's cached envelope (cached_safe) and then to
 * safe_unknown; the retired `learner.data ? learner.data.functioningLevel :
 * 1` fallback must not reappear anywhere in apps/mobile.
 *
 * Behavior tests exercise the pure core (presentationResolutionCore.ts,
 * alias-free by design); source contracts pin the hook/screen wiring the node
 * runner cannot render (same file-reading pattern as lesson-chrome.test.ts).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  loadStoredEnvelope,
  persistEnvelope,
  planPresentationTelemetry,
  presentationReadFailureReason,
  presentationUnavailableReason,
  resolvePresentationRead,
  type LearnerPresentationReadLike,
  type PresentationEnvelopeStore,
  type PresentationTelemetryState,
} from "../presentationResolutionCore.ts";
import {
  envelopeFromProfile,
  learnerPresentationCacheKey,
  LEARNER_PRESENTATION_ENVELOPE_MAX_AGE_MS,
} from "../../../../packages/learner-ui/src/presentation/safeUnknown.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

const NOW = Date.parse("2026-08-29T12:00:00.000Z");
const FRESH = envelopeFromProfile({
  profile: "non_verbal",
  ageBand: "g35",
  nowIso: new Date(NOW - 60_000).toISOString(),
});

function memoryStore(seed: Record<string, string> = {}): PresentationEnvelopeStore & { map: Map<string, string> } {
  const map = new Map(Object.entries(seed));
  return {
    map,
    async getItem(key) { return map.get(key) ?? null; },
    async setItem(key, value) { map.set(key, value); },
    async removeItem(key) { map.delete(key); },
  };
}

function throwingStore(): PresentationEnvelopeStore {
  return {
    async getItem() { throw new Error("storage down"); },
    async setItem() { throw new Error("storage down"); },
    async removeItem() { throw new Error("storage down"); },
  };
}

/* ------------------------------------------------------------------ */
/* Resolution behavior                                                 */
/* ------------------------------------------------------------------ */

test("failed read with no cache resolves safe_unknown, NEVER standard", () => {
  const r = resolvePresentationRead(
    { status: "error", error: { code: "SVC_503" } },
    null,
    NOW,
  );
  assert.equal(r.state, "safe_unknown");
  assert.equal(r.mode, "safe_unknown");
  assert.equal(r.profile, null);
  assert.notEqual(r.mode, "standard");
});

test("a loading read with no cache resolves safe_unknown too (no level-1 flash)", () => {
  const r = resolvePresentationRead({ status: "loading" }, null, NOW);
  assert.equal(r.mode, "safe_unknown");
});

test("a successful read WITHOUT a usable level is not evidence of standard", () => {
  const r = resolvePresentationRead({ status: "success", data: null }, null, NOW);
  assert.equal(r.mode, "safe_unknown");
  const weird = resolvePresentationRead(
    { status: "success", data: { functioningLevel: 99, gradeBand: "3-5" } },
    null,
    NOW,
  );
  assert.equal(weird.mode, "safe_unknown");
});

test("a successful read resolves known and builds the cacheable envelope", () => {
  const r = resolvePresentationRead(
    { status: "success", data: { functioningLevel: 4, gradeBand: "3-5" } },
    null,
    NOW,
  );
  assert.equal(r.state, "known");
  assert.equal(r.mode, "non_verbal");
  assert.equal(r.envelope?.profile, "non_verbal");
  assert.equal(r.envelope?.ageBand, "g35");
  // The envelope is the ONLY thing cached and carries no numeric level.
  assert.deepEqual(Object.keys(r.envelope ?? {}).sort(), ["ageBand", "cachedAt", "profile", "schemaVersion"]);
});

test("failed read + fresh cached envelope resolves cached_safe with the cached profile", () => {
  const r = resolvePresentationRead({ status: "error", error: { code: "SVC_503" } }, FRESH, NOW);
  assert.equal(r.state, "cached_safe");
  assert.equal(r.mode, "non_verbal");
  assert.equal(r.ageBand, "g35");
  assert.equal(r.envelope, FRESH);
});

test("a STALE envelope is not evidence: resolution falls to safe_unknown", () => {
  const stale = envelopeFromProfile({
    profile: "standard",
    ageBand: "g35",
    nowIso: new Date(NOW - LEARNER_PRESENTATION_ENVELOPE_MAX_AGE_MS - 1).toISOString(),
  });
  const r = resolvePresentationRead({ status: "error", error: { code: "SVC_503" } }, stale, NOW);
  assert.equal(r.state, "safe_unknown");
  assert.equal(r.mode, "safe_unknown");
  assert.equal(r.envelope, null);
});

test("403/404 resolve unavailable and deliberately ignore the cache", () => {
  for (const code of ["SVC_403", "FORBIDDEN"]) {
    const r = resolvePresentationRead({ status: "error", error: { code } }, FRESH, NOW);
    assert.equal(r.state, "unavailable");
    assert.equal(r.mode, "safe_unknown");
    assert.equal(r.envelope, null);
  }
  assert.equal(presentationUnavailableReason({ status: "error", error: { code: "SVC_404" } }), "not_found");
  assert.equal(presentationUnavailableReason({ status: "error", error: { code: "SVC_503" } }), null);
});

test("failure reasons map onto the closed analytics vocabulary", () => {
  const reasonOf = (code: string) =>
    presentationReadFailureReason({ status: "error", error: { code } });
  assert.equal(reasonOf("SVC_403"), "forbidden");
  assert.equal(reasonOf("SVC_404"), "not_found");
  assert.equal(reasonOf("SVC_401"), "unauthorized");
  assert.equal(reasonOf("SERVICE_UNREACHABLE"), "network");
  assert.equal(reasonOf("SERVICE_UNCONFIGURED"), "server");
  assert.equal(reasonOf("SOMETHING_ELSE"), "unknown");
});

/* ------------------------------------------------------------------ */
/* Envelope storage round-trip (the hook's degrade + recovery path)    */
/* ------------------------------------------------------------------ */

test("recovery persists the fresh envelope; the next failed read degrades to cached_safe", async () => {
  const store = memoryStore();
  const learnerId = "l-1";

  // 1. Cold start, read fails: no cache → safe_unknown.
  const cold = await loadStoredEnvelope(store, learnerId);
  assert.equal(cold, null);
  const first = resolvePresentationRead({ status: "error", error: { code: "SVC_503" } }, cold, NOW);
  assert.equal(first.mode, "safe_unknown");

  // 2. The read recovers: known, and the hook persists the fresh envelope.
  const recovered = resolvePresentationRead(
    { status: "success", data: { functioningLevel: 2, gradeBand: "6-8" } },
    cold,
    NOW,
  );
  assert.equal(recovered.state, "known");
  assert.ok(recovered.envelope);
  assert.equal(await persistEnvelope(store, learnerId, recovered.envelope!), true);
  assert.ok(store.map.has(learnerPresentationCacheKey(learnerId)));

  // 3. Next session, the read fails again: the persisted envelope carries the
  //    learner to cached_safe with THEIR profile, not standard.
  const reloaded = await loadStoredEnvelope(store, learnerId);
  assert.equal(reloaded?.profile, "supported");
  const warm = resolvePresentationRead(
    { status: "error", error: { code: "SVC_503" } },
    reloaded,
    NOW + 1000,
  );
  assert.equal(warm.state, "cached_safe");
  assert.equal(warm.mode, "supported");
  assert.equal(warm.ageBand, "g68");
});

test("storage IO is guarded: a throwing store degrades, never breaks", async () => {
  const store = throwingStore();
  assert.equal(await loadStoredEnvelope(store, "l-1"), null);
  assert.equal(await persistEnvelope(store, "l-1", FRESH), false);
});

test("corrupt or foreign cached values read back as no cache", async () => {
  const key = learnerPresentationCacheKey("l-1");
  assert.equal(await loadStoredEnvelope(memoryStore({ [key]: "not json {" }), "l-1"), null);
  assert.equal(
    await loadStoredEnvelope(
      memoryStore({ [key]: JSON.stringify({ schemaVersion: 99, profile: "standard" }) }),
      "l-1",
    ),
    null,
  );
  // A poisoned "profile" value can never resolve: the shape guard rejects it.
  assert.equal(
    await loadStoredEnvelope(
      memoryStore({
        [key]: JSON.stringify({ schemaVersion: 1, profile: "root", ageBand: "g35", cachedAt: new Date(NOW).toISOString() }),
      }),
      "l-1",
    ),
    null,
  );
});

/* ------------------------------------------------------------------ */
/* Telemetry planning                                                  */
/* ------------------------------------------------------------------ */

const errRead: LearnerPresentationReadLike = { status: "error", error: { code: "SVC_503" } };
const okRead: LearnerPresentationReadLike = {
  status: "success",
  data: { functioningLevel: 3, gradeBand: "3-5" },
};

test("telemetry: loading emits nothing; a failed read reports failure + entry exactly once", () => {
  const loading = planPresentationTelemetry(null, { status: "loading" }, resolvePresentationRead({ status: "loading" }, null, NOW));
  assert.deepEqual(loading.events, []);
  assert.equal(loading.next, null);

  const resolution = resolvePresentationRead(errRead, null, NOW);
  const first = planPresentationTelemetry(null, errRead, resolution);
  assert.deepEqual(
    first.events.map((e) => e.name),
    ["profile_read_failed", "profile_resolution", "safe_unknown_entered"],
  );
  assert.deepEqual(
    first.events.find((e) => e.name === "profile_resolution")?.props,
    { state: "safe_unknown", mode: "safe_unknown" },
  );
  // The same settled answer again reports NOTHING new.
  const second = planPresentationTelemetry(first.next, errRead, resolution);
  assert.deepEqual(second.events, []);
});

test("telemetry: recovery reports safe_unknown_recovered with the recovered mode", () => {
  const entered = planPresentationTelemetry(null, errRead, resolvePresentationRead(errRead, null, NOW));
  const recovered = planPresentationTelemetry(
    entered.next,
    okRead,
    resolvePresentationRead(okRead, null, NOW),
  );
  assert.deepEqual(
    recovered.events.map((e) => e.name),
    ["profile_resolution", "safe_unknown_recovered"],
  );
  assert.deepEqual(
    recovered.events.find((e) => e.name === "safe_unknown_recovered")?.props,
    { mode: "low_verbal" },
  );
});

test("telemetry: cached_safe is NOT a recovery (identity integrity unconfirmed)", () => {
  const entered = planPresentationTelemetry(null, errRead, resolvePresentationRead(errRead, null, NOW));
  const cachedStep = planPresentationTelemetry(
    entered.next,
    errRead,
    resolvePresentationRead(errRead, FRESH, NOW),
  );
  assert.deepEqual(cachedStep.events.map((e) => e.name), ["profile_resolution"]);
  assert.equal(cachedStep.next?.safeUnknownActive, true);
  // Only a KNOWN profile ends the episode.
  const known = planPresentationTelemetry(
    cachedStep.next,
    okRead,
    resolvePresentationRead(okRead, null, NOW),
  );
  assert.ok(known.events.some((e) => e.name === "safe_unknown_recovered"));
});

/* ------------------------------------------------------------------ */
/* Source contracts: the wiring the node runner cannot render          */
/* ------------------------------------------------------------------ */

/** Every mobile source file outside __tests__ (screens, components, App). */
function mobileSourceFiles(): string[] {
  const roots = [path.join(repo, "apps/mobile/src")];
  const files: string[] = [path.join(repo, "apps/mobile/App.tsx")];
  while (roots.length > 0) {
    const dir = roots.pop()!;
    for (const name of readdirSync(dir)) {
      if (name === "__tests__" || name === "node_modules") continue;
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) roots.push(full);
      else if (/\.tsx?$/.test(name)) files.push(full);
    }
  }
  return files;
}

test("the level-1 profile fallback is EXTINCT in apps/mobile source", () => {
  for (const file of mobileSourceFiles()) {
    const src = readFileSync(file, "utf8");
    // The union TYPE `functioningLevel: 1 | 2 | …` is fine; the VALUE
    // fallback `functioningLevel : 1` (not followed by a union bar) is not.
    assert.doesNotMatch(
      src,
      /functioningLevel\s*:\s*1(?!\s*\|)/,
      `${path.relative(repo, file)} must not default a profile read to level 1`,
    );
    assert.doesNotMatch(
      src,
      /\?\s*learner\.data\.functioningLevel\s*:/,
      `${path.relative(repo, file)} must not hand-roll a functioningLevel fallback`,
    );
  }
});

test("every former fallback site derives presentation from the safe resolution hook", () => {
  const sites = [
    "apps/mobile/App.tsx",
    "apps/mobile/src/screens/LearnerHome.tsx",
    "apps/mobile/src/screens/Tutors.tsx",
    "apps/mobile/src/screens/TutorPreview.tsx",
    "apps/mobile/src/screens/Homework.tsx",
    "apps/mobile/src/screens/HomeworkSession.tsx",
    "apps/mobile/src/screens/TutorStage.tsx",
  ];
  for (const site of sites) {
    assert.match(read(site), /useLearnerPresentationResolution\(/, `${site} must resolve through the D0 hook`);
  }
});

test("the hook persists through the guarded core and SecureStore adapter only", () => {
  const hook = read("apps/mobile/src/presentationResolution.ts");
  assert.match(hook, /loadStoredEnvelope\(secureKeyValueStore/);
  assert.match(hook, /persistEnvelope\(secureKeyValueStore/);
  assert.match(hook, /trackLearnerEvent\(/);
  // No unguarded direct storage use in the hook: IO goes through the core.
  assert.doesNotMatch(hook, /SecureStore\./);
});

test("App.tsx owns the learner analytics boundary (configure on entry, reset on exit)", () => {
  const app = read("apps/mobile/App.tsx");
  assert.match(app, /configureLearnerAnalytics\(\{\s*surface:\s*"mobile"/);
  assert.match(app, /store:\s*secureKeyValueStore/);
  assert.match(app, /_resetLearnerAnalytics\(\)/);
});

test("learnerProfile boots safe: no level-1 a11y default remains", () => {
  const profile = read("apps/mobile/src/learnerProfile.tsx");
  // The provider and the outside-provider fallback both start safe_unknown…
  assert.match(profile, /useState<LearnerPresentationMode>\("safe_unknown"\)/);
  assert.match(profile, /presentationMode:\s*"safe_unknown"/);
  // …and no bare least-supported a11y default survives.
  assert.doesNotMatch(profile, /a11yFor\(1\)/);
  assert.match(profile, /safeUnknownA11y\(/);
  assert.match(profile, /SAFE_UNKNOWN_DENSITY/);
});

test("LearnerHome renders the board-1c safe_unknown surface: banner, one CTA, 2x2 floor grid, 72px+ targets", () => {
  const home = read("apps/mobile/src/screens/LearnerHome.tsx");
  assert.match(home, /home-safe-banner/);
  assert.match(home, /home-safe-cta/);
  for (const id of ["home-safe-break", "home-safe-read", "home-safe-need", "home-safe-exit"]) {
    assert.match(home, new RegExp(id), `safe_unknown grid must carry ${id}`);
  }
  assert.match(home, /minHeight:\s*72/);
  assert.match(home, /Math\.max\(80,\s*ctaMinHeight\)/);
  // No motion on the safe surface: no Animated import in this screen at all.
  assert.doesNotMatch(home, /Animated/);
  // Interest/recommendation content only when the profile is KNOWN.
  assert.match(home, /resolution\.state === "known" && recRuns\.length > 0/);
});

test("TutorStage locks the presentation mode while a step is active", () => {
  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  assert.match(stage, /lockedShellMode/);
  assert.match(stage, /session\.status === "inStep" \|\| session\.status === "saving"/);
  assert.match(stage, /lockedShellMode\.current \?\? resolution\.mode/);
});
