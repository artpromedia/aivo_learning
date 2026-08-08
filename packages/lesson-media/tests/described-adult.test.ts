import { describe, expect, it } from "vitest";
import { composeExplainerScript } from "../src/compose.js";
import {
  EXPLAINER_MAX_DURATION_MS,
  EXPLAINER_MIN_DURATION_MS,
  explainerScriptSchema,
} from "../src/schema.js";
import { buildExplainerAdultRollup } from "../src/adult.js";
import { composeArgs, neutralProfile, novaLesson } from "./fixtures.js";

describe("described-narration variant (design §19)", () => {
  it("weaves visual descriptions into narration as leading cues", () => {
    const standard = composeExplainerScript(composeArgs());
    const described = composeExplainerScript({
      ...composeArgs(),
      profile: neutralProfile({ audioDescriptionPreferred: true }),
    });
    // The concept scene carries fraction bars — its described variant leads
    // with the bars description, spoken in the same voice.
    const stdConcept = standard.scenes.find((s) => s.kind === "concept")!;
    const descConcept = described.scenes.find((s) => s.kind === "concept")!;
    expect(descConcept.cues.length).toBe(stdConcept.cues.length + 1);
    expect(descConcept.cues[0].text).toContain("Bars shown side by side");
    expect(descConcept.cues[0].text).toBe(descConcept.accessibilityDescription);
    // Every woven script still passes the strict schema + duration policy.
    expect(explainerScriptSchema.safeParse(described).success).toBe(true);
    expect(described.totalDurationMs).toBeGreaterThanOrEqual(EXPLAINER_MIN_DURATION_MS);
    expect(described.totalDurationMs).toBeLessThanOrEqual(EXPLAINER_MAX_DURATION_MS);
  });

  it("scenes without describable visuals are identical in both variants", () => {
    const standard = composeExplainerScript(composeArgs());
    const described = composeExplainerScript({
      ...composeArgs(),
      profile: neutralProfile({ audioDescriptionPreferred: true }),
    });
    const stdGoal = standard.scenes.find((s) => s.kind === "objective")!;
    const descGoal = described.scenes.find((s) => s.kind === "objective")!;
    expect(descGoal.cues.map((c) => c.text)).toEqual(stdGoal.cues.map((c) => c.text));
  });

  it("ONLY scenes with describable visuals differ from the standard render", () => {
    const standard = composeExplainerScript(composeArgs());
    const described = composeExplainerScript({
      ...composeArgs(),
      profile: neutralProfile({ audioDescriptionPreferred: true }),
    });
    const DESCRIBABLE = new Set(["bars", "sentence", "scene", "compare", "codeTrace"]);
    for (const [i, std] of standard.scenes.entries()) {
      const desc = described.scenes[i];
      const stdTexts = std.cues.map((c) => c.text);
      const descTexts = desc.cues.map((c) => c.text);
      if (std.visual && DESCRIBABLE.has(std.visual.type)) {
        // Described variant = the visual description, then the SAME narration.
        expect(descTexts.slice(1)).toEqual(stdTexts);
      } else {
        // No describable visual → identical (served without duplication).
        expect(descTexts).toEqual(stdTexts);
      }
    }
  });

  it("caption/transcript parity holds for the described variant too", () => {
    const described = composeExplainerScript({
      ...composeArgs(),
      profile: neutralProfile({ audioDescriptionPreferred: true }),
    });
    for (const [i, block] of described.transcript.entries()) {
      expect(block.text).toBe(described.scenes[i].cues.map((c) => c.text).join(" "));
    }
  });
});

describe("adult rollup (design §23)", () => {
  const base = {
    playbackState: "not_started" as const,
    progressMs: null,
    durationMs: 90_000,
    fallbackUsed: null,
  };

  it("watched / skipped / partial map from the ledger", () => {
    expect(buildExplainerAdultRollup({ ...base, playbackState: "completed" }).explainerOutcome).toBe("watched");
    expect(buildExplainerAdultRollup({ ...base, playbackState: "skipped" }).explainerOutcome).toBe("skipped");
    const partial = buildExplainerAdultRollup({ ...base, playbackState: "in_progress", progressMs: 45_000 });
    expect(partial.explainerOutcome).toBe("partial");
    expect(partial.explainerSupports).toContain("Watched about 50%");
  });

  it("offered-but-unengaged reports the offer with NO outcome", () => {
    const rollup = buildExplainerAdultRollup(base);
    expect(rollup.explainerOffered).toBe(true);
    expect(rollup.explainerOutcome).toBeUndefined();
  });

  it("fallback and unavailable outrank playback state", () => {
    expect(
      buildExplainerAdultRollup({ ...base, playbackState: "completed", fallbackUsed: "transcript" }).explainerOutcome,
    ).toBe("fallback");
    expect(
      buildExplainerAdultRollup({ ...base, playbackState: "completed", assetUnavailable: true }).explainerOutcome,
    ).toBe("unavailable");
  });

  it("supports carry captions/speed only from an accepted completion event", () => {
    const rollup = buildExplainerAdultRollup({
      ...base,
      playbackState: "completed",
      completionStats: { captionsOn: true, speedUsed: 1.25 },
    });
    expect(rollup.explainerSupports).toEqual(["Captions on", "Watched at 1.25× speed"]);
    // 1× speed is not a "support" — nothing to report.
    const plain = buildExplainerAdultRollup({
      ...base,
      playbackState: "completed",
      completionStats: { captionsOn: false, speedUsed: 1 },
    });
    expect(plain.explainerSupports).toEqual([]);
  });

  it("percent is bucketed to 10s and capped below 100 (never a precise trace)", () => {
    const rollup = buildExplainerAdultRollup({
      ...base,
      playbackState: "in_progress",
      progressMs: 89_999,
    });
    expect(rollup.explainerSupports.join(" ")).toMatch(/about 90%/);
  });
});
