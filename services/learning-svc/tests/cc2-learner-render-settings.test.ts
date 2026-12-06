/**
 * Special-needs fix CC2 (audit CS1, CS3, CS7), learning-svc half.
 *
 * Pure: drives the support-delivery functions lesson prepare uses.
 *   - The dyslexia font is read from `dyslexiaFriendlyFont` (and an older
 *     blob's `dyslexiaFont`) and is the `dyslexia_font` support, never larger
 *     text (CS1).
 *   - Low stimulation is set from the stored settings and the sensory profile
 *     (CS3), with calm motion.
 *   - Haptics and extra hints are carried on the render profile (CS7).
 *   - Every case of the shared parity fixture the web store and mobile test
 *     against gives the same flags here.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";
import { standardRenderProfile } from "@aivo/lesson-shell";
import type { GoverningProfileLookup } from "@aivo/db";
import {
  enforceRequiredRenderFlags,
  learnerPreferencesFromPrefs,
  resolveSessionSupports,
  servedSupportFacts,
} from "../src/services/support-delivery.js";

const NONE_ON_FILE: Extract<GoverningProfileLookup, { status: "none_on_file" }> = { status: "none_on_file" };

const here = path.dirname(fileURLToPath(import.meta.url));
const parity = JSON.parse(
  readFileSync(path.resolve(here, "../../../packages/accessibility-contract/fixtures/render-settings-parity.json"), "utf8"),
) as {
  cases: Array<{
    name: string;
    prefs: unknown;
    sensory: { visual?: string; auditory?: string; mode?: string } | null;
    expected: { dyslexiaFont: boolean; lowStimulation: boolean; hapticsEnabled: boolean; extraHints: boolean };
  }>;
};

function supportsFor(prefs: unknown, activeAccommodations: string[] = []) {
  return resolveSessionSupports({
    lookup: NONE_ON_FILE,
    tutorSlug: "nova",
    skillCode: null,
    activeAccommodations,
    accessPlan: null,
    prefs,
  }).supports;
}

test("CS1: dyslexiaFriendlyFont is the dyslexia_font support, not larger text", () => {
  const tokens = learnerPreferencesFromPrefs({ dyslexiaFriendlyFont: true }).map((p) => p.token);
  assert.ok(tokens.includes("dyslexia_font"));
  assert.ok(!tokens.includes("large_text"));
  const legacy = learnerPreferencesFromPrefs({ dyslexiaFont: true }).map((p) => p.token);
  assert.deepEqual(legacy, ["dyslexia_font"]);

  const supports = supportsFor({ dyslexiaFriendlyFont: true });
  const font = supports.requirements.find((r) => r.key === "dyslexia_font");
  assert.equal(font?.level, "learner_selected");
  assert.equal(font?.taskValidity, "valid");
  assert.ok(!supports.requirements.some((r) => r.key === "large_text"));

  const profile = enforceRequiredRenderFlags(standardRenderProfile(), supports, { dyslexiaFriendlyFont: true });
  assert.equal(profile.dyslexiaFont, true);
  assert.equal(profile.largeText, false);
  assert.ok(profile.supports.includes("Easy-read letters"));
});

test("CS3: low stimulation comes from the stored settings and from the sensory profile", () => {
  for (const prefs of [{ lowStimulation: true }, { photosensitive: true }, { cviPresentation: true }]) {
    assert.ok(learnerPreferencesFromPrefs(prefs).some((p) => p.token === "low_stimulation"), JSON.stringify(prefs));
    const profile = enforceRequiredRenderFlags(standardRenderProfile(), supportsFor(prefs), prefs);
    assert.equal(profile.lowStimulation, true, JSON.stringify(prefs));
    assert.equal(profile.reducedMotion, true, JSON.stringify(prefs));
  }
  for (const sensory of [{ visual: "hyper" }, { auditory: "hyper" }, { mode: "calm" }]) {
    const profile = enforceRequiredRenderFlags(standardRenderProfile(), supportsFor(null), null, sensory);
    assert.equal(profile.lowStimulation, true, JSON.stringify(sensory));
  }
  const typical = enforceRequiredRenderFlags(standardRenderProfile(), supportsFor(null), null, {
    visual: "hypo",
    auditory: "typical",
    mode: "high-contrast",
  });
  assert.equal(typical.lowStimulation, undefined);
});

test("CS3: a low_stimulation or dyslexia_font plan token reaches the renderer as a required flag", () => {
  const supports = resolveSessionSupports({
    lookup: {
      status: "approved",
      requiredAccommodationSources: [
        { accommodation: "low_stimulation", authority: "iep" },
        { accommodation: "dyslexia_font", authority: "iep" },
      ],
    } as never,
    tutorSlug: "nova",
    skillCode: null,
    activeAccommodations: [],
    accessPlan: null,
    prefs: null,
  }).supports;
  assert.deepEqual(
    supports.requirements.filter((r) => r.level === "required").map((r) => r.key).sort(),
    ["dyslexia_font", "low_stimulation"],
  );
  assert.equal(supports.unmappedRequired.length, 0);
  const profile = enforceRequiredRenderFlags(standardRenderProfile(), supports);
  assert.equal(profile.dyslexiaFont, true);
  assert.equal(profile.lowStimulation, true);
  const facts = servedSupportFacts({ renderProfile: profile, explainerServed: false, describedVariant: false });
  assert.equal(facts.renderFlags.dyslexiaFont, true);
  assert.equal(facts.renderFlags.lowStimulation, true);
});

test("CS7: haptics and extra hints are carried, and change nothing academic", () => {
  const prefs = { hapticsEnabled: true, extraHints: true };
  const base = standardRenderProfile();
  const profile = enforceRequiredRenderFlags(base, supportsFor(prefs), prefs);
  assert.equal(profile.hapticsEnabled, true);
  assert.equal(profile.extraHints, true);
  for (const flag of ["readAloudAuto", "chunking", "reducedChoices", "largeText", "simplifiedCopy"] as const) {
    assert.equal(profile[flag], base[flag], flag);
  }
});

test("the shared parity fixture gives the same flags in learning-svc", () => {
  assert.ok(parity.cases.length > 0);
  for (const c of parity.cases) {
    const profile = enforceRequiredRenderFlags(standardRenderProfile(), supportsFor(c.prefs), c.prefs, c.sensory);
    assert.equal(profile.dyslexiaFont === true, c.expected.dyslexiaFont, `${c.name}: dyslexiaFont`);
    assert.equal(profile.lowStimulation === true, c.expected.lowStimulation, `${c.name}: lowStimulation`);
    assert.equal(profile.hapticsEnabled === true, c.expected.hapticsEnabled, `${c.name}: hapticsEnabled`);
    assert.equal(profile.extraHints === true, c.expected.extraHints, `${c.name}: extraHints`);
  }
});

test("audioOff still turns automatic read-aloud off alongside the new settings", () => {
  const prefs = { audioOff: true, dyslexiaFriendlyFont: true };
  const base = { ...standardRenderProfile(), readAloudAuto: true, supports: ["Read aloud"] };
  const profile = enforceRequiredRenderFlags(base, supportsFor(prefs), prefs);
  assert.equal(profile.readAloudAuto, false);
  assert.equal(profile.dyslexiaFont, true);
  assert.ok(!profile.supports.includes("Read aloud"));
});
