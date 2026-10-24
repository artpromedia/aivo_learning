/**
 * Red-team HW-09 regression: Speech Buddy start resolves the learner's
 * GOVERNED support level and never defaults unknown context to the least
 * supported presentation.
 *
 * The pre-fix start path forwarded no functioning/support context at all, so
 * ai-svc served every learner — AAC users included — the STANDARD directive.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolveSpeechBuddyFunctioningLevel } from "../src/routes/speechBuddy.js";

test("governed profile levels map onto the buddy's three levels", () => {
  const usable = (level: string) => ({
    state: "usable" as const,
    context: { functioning_level_profile: { level } },
  });
  assert.deepEqual(resolveSpeechBuddyFunctioningLevel(usable("STANDARD")), {
    level: "STANDARD",
    source: "governed_profile",
  });
  assert.deepEqual(resolveSpeechBuddyFunctioningLevel(usable("SUPPORTED")), {
    level: "SUPPORTED",
    source: "governed_profile",
  });
  for (const raw of ["LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"]) {
    assert.deepEqual(resolveSpeechBuddyFunctioningLevel(usable(raw)), {
      level: "INTENSIVE",
      source: "governed_profile",
    });
  }
});

test("unknown context resolves to SUPPORTED, never silently STANDARD", () => {
  // Unreadable / absent profile states.
  for (const state of ["not_assessed", "unauthorized", "unavailable", "stale"] as const) {
    const out = resolveSpeechBuddyFunctioningLevel({ state, context: {} });
    assert.equal(out.level, "SUPPORTED");
    assert.equal(out.source, `profile_${state}_safe_default`);
  }
  // A usable profile carrying an unrecognized level.
  const out = resolveSpeechBuddyFunctioningLevel({
    state: "usable",
    context: { functioning_level_profile: { level: "SOMETHING_NEW" } },
  });
  assert.deepEqual(out, { level: "SUPPORTED", source: "unknown_level_safe_default" });
});

test("start route forwards the resolved level to ai-svc (source contract)", () => {
  const src = readFileSync(
    fileURLToPath(new URL("../src/routes/speechBuddy.ts", import.meta.url)),
    "utf8",
  ).replace(/\r\n/g, "\n");
  const start = src.slice(src.indexOf('"/speech-buddy/sessions"'), src.indexOf('"/speech-buddy/sessions/:id/turn"'));
  assert.ok(start.includes("fetchBrainContextDetailed(user.sub)"), "start resolves the governed profile");
  assert.ok(start.includes("functioningLevel: functioning.level"), "start forwards the level");
  assert.ok(start.includes("functioningLevelSource: functioning.source"), "start forwards provenance");
});
