// Special-needs fix CC2: the shared stored-settings → render-flags rule.
// The same cases are the parity fixture learning-svc, web and mobile test against.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { learnerRenderSettings, type LearnerRenderSettings, type StoredSensoryProfile } from "./index.js";

interface ParityCase {
  name: string;
  prefs: unknown;
  sensory: StoredSensoryProfile | null;
  expected: LearnerRenderSettings;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(
  readFileSync(path.resolve(here, "../fixtures/render-settings-parity.json"), "utf8"),
) as { version: number; cases: ParityCase[] };

describe("learnerRenderSettings: the shared parity fixture", () => {
  it("has cases for every flag turning on and staying off", () => {
    expect(fixture.version).toBe(1);
    for (const flag of ["dyslexiaFont", "lowStimulation", "hapticsEnabled", "extraHints"] as const) {
      expect(fixture.cases.some((c) => c.expected[flag]), `${flag} on`).toBe(true);
      expect(fixture.cases.some((c) => !c.expected[flag]), `${flag} off`).toBe(true);
    }
  });

  for (const c of fixture.cases) {
    it(c.name, () => {
      expect(learnerRenderSettings(c.prefs, c.sensory)).toEqual(c.expected);
    });
  }
});

describe("learnerRenderSettings: rules outside the fixture", () => {
  it("never throws on hostile input", () => {
    for (const prefs of [undefined, 0, "x", [], [true], { __proto__: { lowStimulation: true } }]) {
      expect(() => learnerRenderSettings(prefs, "calm" as never)).not.toThrow();
    }
    expect(learnerRenderSettings({ __proto__: { lowStimulation: true } }).lowStimulation).toBe(false);
  });

  it("reads a sensory value case-insensitively and trimmed", () => {
    expect(learnerRenderSettings(null, { visual: " Hyper " }).lowStimulation).toBe(true);
    expect(learnerRenderSettings(null, { mode: "CALM" }).lowStimulation).toBe(true);
  });
});
