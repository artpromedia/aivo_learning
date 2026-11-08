import { describe, expect, it } from "vitest";
import { getSeedGraph, PREK_OBSERVATION_LEVEL_DEFINITIONS, PREK_OBSERVATION_LEVELS } from "@aivo/skill-graphs";
import { PREK_ORIENTATION_TAG, SEEDED_PACKS } from "../index.js";
import { INSTRUCTIONAL_PHASES } from "../validate-floor.js";

/**
 * K12-5 PreK pack contract: a PRE_K-labelled pack teaches PRE_K-graph
 * skills only (no kindergarten content relabelled), carries no timed
 * criterion, treats "not observed" as a state rather than a score, and
 * keeps the observation ladder exactly as the shared contract defines it.
 *
 * B09 extends the contract to every pack authored on a `k12w5-prek-*`
 * repair graph: one per tutor subject, an orientation probe first, the
 * complete seven-phase loop for every taught skill, the ladder on every
 * check, and AAC / partner-assisted response alternatives at the
 * non-verbal levels. `speech-early-fall-2026` (Echo) predates the ladder
 * and sits on the reviewed ASHA early graph; it is held to the shared
 * PRE_K rules but not to the K12-5 authoring contract (see docs).
 */
const K12W5_PACK_BY_SUBJECT: Readonly<Record<string, string>> = {
  math: "math-prek-fall-2026",
  ela: "ela-prek-fall-2026",
  science: "science-prek-fall-2026",
  social_studies: "social-studies-prek-fall-2026",
  coding: "coding-prek-fall-2026",
  sel: "sel-prek-fall-2026",
  geography: "geography-prek-fall-2026",
  music: "music-prek-fall-2026",
  pe_health: "pe-health-prek-fall-2026",
  world_languages: "world-languages-prek-fall-2026",
  stem_engineering: "stem-engineering-prek-fall-2026",
  life_skills: "life-skills-prek-fall-2026",
  executive_function: "executive-function-prek-fall-2026",
  creative_arts: "creative-arts-prek-fall-2026",
};

const LADDER_LABELS = ["Independent", "Prompted", "Partner-assisted", "Not observed"];

describe("K12-5 PreK packs", () => {
  const prekPacks = Object.values(SEEDED_PACKS).filter((pack) => pack.gradeBand === "PRE_K");
  const k12w5Packs = prekPacks.filter((pack) => pack.skillGraphRefs.some((ref) => ref.startsWith("k12w5-prek-")));

  it("the observation ladder is the shared four-state contract", () => {
    expect([...PREK_OBSERVATION_LEVELS]).toEqual(["independent", "prompted", "partner_assisted", "not_observed"]);
    for (const level of PREK_OBSERVATION_LEVELS) expect(PREK_OBSERVATION_LEVEL_DEFINITIONS[level].length).toBeGreaterThan(40);
  });

  it("every tutor subject with a k12w5 PreK graph has exactly one PRE_K-labelled k12w5 pack", () => {
    expect(k12w5Packs.map((p) => p.id).sort()).toEqual(Object.values(K12W5_PACK_BY_SUBJECT).sort());
    for (const [subject, id] of Object.entries(K12W5_PACK_BY_SUBJECT)) {
      const pack = SEEDED_PACKS[id]!;
      expect(pack.subject, id).toBe(subject);
      expect(pack.gradeBand, id).toBe("PRE_K");
      expect(pack.skillGraphRefs.length, id).toBe(1);
      expect(pack.skillGraphRefs[0], id).toMatch(/^k12w5-prek-/);
    }
    // Echo's PreK pack is the only PRE_K pack outside the K12-5 contract.
    expect(prekPacks.filter((p) => !k12w5Packs.includes(p)).map((p) => p.id)).toEqual(["speech-early-fall-2026"]);
  });

  for (const pack of prekPacks) {
    describe(pack.id, () => {
      it("teaches only PRE_K skills from the graphs it declares", () => {
        const graphs = pack.skillGraphRefs.map((ref) => getSeedGraph(ref)!);
        for (const activity of pack.activities) {
          const skill = graphs.flatMap((g) => g.skills).find((s) => s.id === activity.skillId);
          expect(skill, `${activity.id}: ${activity.skillId}`).toBeDefined();
          expect(skill!.gradeBand).toBe("PRE_K");
        }
      });

      it("never scores speed, and never scores 'not observed' as failure", () => {
        for (const activity of pack.activities) {
          const text = [activity.prompt, ...Object.values(activity.adaptations?.variants ?? {}).map((v) => v?.prompt ?? "")].join(" ");
          expect(text).not.toMatch(/within \d+ seconds|as fast as|how fast|beat the timer|time limit|race the clock/i);
          for (const criterion of activity.rubric?.criteria ?? []) {
            expect(criterion.description + criterion.levels.map((l) => l.descriptor).join(" ")).not.toMatch(/within \d+ seconds|quickly enough|how fast/i);
            const notObserved = criterion.levels.find((l) => /not observed/i.test(l.label));
            if (notObserved) expect(notObserved.descriptor).toMatch(/never as failure|not.*failure/i);
          }
        }
      });

      if (pack.skillGraphRefs.some((ref) => ref.startsWith("k12w5-prek-"))) {
        it("is dated with the K12-5 wave and says specialist review is pending", () => {
          expect(pack.publishedAt).toBe("2026-11-08T00:00:00Z");
          expect(pack.review?.releaseNotes).toMatch(/specialist review pending/i);
          expect(pack.review?.releaseNotes).toMatch(/draft k12w5-prek-/);
        });

        it("opens with an orientation probe that watches rather than tests", () => {
          const first = pack.activities[0]!;
          expect(first.phase).toBe("instruction");
          expect(first.tags).toContain(PREK_ORIENTATION_TAG);
          expect(first.prompt).toMatch(/only (watches|checks) (what|how) the child already/i);
          expect(first.prompt).toMatch(/not observed is a fact about today/i);
          expect(pack.activities.filter((a) => a.tags?.includes(PREK_ORIENTATION_TAG))).toHaveLength(1);
        });

        it("teaches three skills, each through the complete seven-phase loop", () => {
          const skills = [...new Set(pack.activities.map((a) => a.skillId))];
          expect(skills).toHaveLength(3);
          for (const skillId of skills) {
            const phases = new Set(pack.activities.filter((a) => a.skillId === skillId).map((a) => a.phase));
            for (const phase of INSTRUCTIONAL_PHASES) expect(phases.has(phase), `${skillId} lacks ${phase}`).toBe(true);
          }
          // The pack's standards attestation names exactly the skills taught.
          expect([...(pack.review?.standards ?? [])].sort()).toEqual([...skills].sort());
        });

        it("every summative and formative check carries the observation ladder with unique scores", () => {
          const checks = pack.activities.filter((a) => a.phase === "summative" || a.phase === "formative_check");
          expect(checks.length).toBeGreaterThanOrEqual(6);
          for (const activity of checks) {
            const ladder = activity.rubric?.criteria.find((c) => c.id === "observation");
            expect(ladder, activity.id).toBeDefined();
            expect(ladder!.levels.map((l) => l.label)).toEqual(LADDER_LABELS);
            expect(new Set(ladder!.levels.map((l) => l.score)).size).toBe(4);
            expect(ladder!.description).toMatch(/Only Independent counts/);
            expect(ladder!.levels[0]!.score).toBeGreaterThan(ladder!.levels[3]!.score);
          }
        });

        it("authors all five levels on every activity, with AAC / gaze / partner alternatives below STANDARD", () => {
          for (const activity of pack.activities) {
            const levels = activity.adaptations?.functioningLevels ?? [];
            expect([...levels].sort()).toEqual(["LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC", "STANDARD", "SUPPORTED"]);
            const variants = activity.adaptations?.variants ?? {};
            const nonVerbal = variants.NON_VERBAL!;
            const preSymbolic = variants.PRE_SYMBOLIC!;
            expect(nonVerbal, activity.id).toBeDefined();
            expect(preSymbolic, activity.id).toBeDefined();
            expect(["pointing", "manipulation", "selection", "eye_gaze", "aac_symbol", "gesture"]).toContain(nonVerbal.responseMode);
            expect(["manipulation", "gesture", "eye_gaze"]).toContain(preSymbolic.responseMode);
            const nonVerbalText = [nonVerbal.prompt, ...nonVerbal.supports].join(" ");
            expect(nonVerbalText, `${activity.id} NON_VERBAL`).toMatch(/AAC|eye gaze|gaze|reach|point|switch|press|button|hand/i);
            const preSymbolicText = [preSymbolic.prompt, ...preSymbolic.supports].join(" ");
            expect(preSymbolicText, `${activity.id} PRE_SYMBOLIC`).toMatch(/^Facilitator:/);
            expect(preSymbolicText, `${activity.id} PRE_SYMBOLIC`).toMatch(/partner|hand-under-hand|record/i);
          }
          // Pack-level: no verbal mode below LOW_VERBAL, and the PRE_SYMBOLIC statement names the real-object form.
          expect(pack.levelAdaptations?.NON_VERBAL?.responseModes).not.toContain("verbal");
          expect(pack.levelAdaptations?.PRE_SYMBOLIC?.responseModes).not.toContain("verbal");
          expect(pack.levelAdaptations?.PRE_SYMBOLIC?.description).toMatch(/facilitator/i);
        });

        it("asks no reading of the child and no speed", () => {
          for (const activity of pack.activities) {
            expect(activity.type, `${activity.id}: PreK packs do not use typed/voice-scored activities`).not.toBe("voice");
            expect(activity.prompt).not.toMatch(/\bread the word|sound out|spell\b/i);
          }
        });
      }
    });
  }
});
