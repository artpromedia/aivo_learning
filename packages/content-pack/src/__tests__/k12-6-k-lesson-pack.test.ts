import { describe, expect, it } from "vitest";
import { getSeedGraph } from "@aivo/skill-graphs";
import { SEEDED_PACKS } from "../index.js";

const PHASES = ["instruction", "guided_practice", "independent_practice", "formative_check", "reteach", "transfer", "summative"] as const;
const LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

/**
 * K12-6 kindergarten skill-lesson contract: a generated `<subject>-k-lessons-fall-2026`
 * pack is labelled K, teaches only K skills of the graphs it declares, carries
 * the whole seven-phase loop for EVERY skill at all five functioning levels,
 * keys every scored step, puts a rubric on every summative check, never
 * times anything, and records the owner's review attestation of 2026-11-14
 * together with the variant regeneration that followed it.
 */
describe("K12-6 kindergarten skill-lesson packs", () => {
  const packs = Object.values(SEEDED_PACKS).filter((pack) => /-k-lessons-fall-2026$/.test(pack.id));

  it("at least one generated K lesson pack is registered", () => {
    expect(packs.length).toBeGreaterThan(0);
  });

  for (const pack of packs) {
    describe(pack.id, () => {
      const graphs = pack.skillGraphRefs.map((ref) => getSeedGraph(ref)!);
      const skills = new Map(graphs.flatMap((g) => g.skills.map((s) => [s.id, s] as const)));

      it("is labelled K and teaches only kindergarten skills of its declared, non-draft graphs", () => {
        expect(pack.gradeBand).toBe("K");
        for (const g of graphs) expect(g.status, g.id).not.toBe("draft");
        for (const activity of pack.activities) {
          const skill = skills.get(activity.skillId);
          expect(skill, `${activity.id}: ${activity.skillId}`).toBeDefined();
          expect(skill!.gradeBand, activity.skillId).toBe("K");
        }
      });

      it("carries every phase for every skill, at all five levels", () => {
        const bySkill = new Map<string, Set<string>>();
        for (const a of pack.activities) {
          if (!bySkill.has(a.skillId)) bySkill.set(a.skillId, new Set());
          bySkill.get(a.skillId)!.add(a.phase!);
          expect(a.adaptations?.functioningLevels, a.id).toEqual([...LEVELS]);
          for (const level of LEVELS.slice(1)) expect(a.adaptations?.variants?.[level]?.prompt, `${a.id} ${level}`).toBeTruthy();
        }
        for (const [skillId, phases] of bySkill) {
          for (const phase of PHASES) expect(phases.has(phase), `${skillId} lacks ${phase}`).toBe(true);
        }
      });

      it("keys every scored step, puts a rubric on every summative check, and never scores speed", () => {
        for (const a of pack.activities) {
          if (a.type !== "narration") {
            expect(a.choices?.some((c) => c.correct), `${a.id} has no keyed choice`).toBe(true);
          }
          if (a.phase === "summative") {
            expect(a.rubric?.criteria.map((c) => c.id), a.id).toEqual(["accuracy", "independence"]);
          }
          const text = [a.prompt, ...Object.values(a.adaptations?.variants ?? {}).map((v) => v?.prompt ?? "")].join(" ");
          expect(text).not.toMatch(/as fast as|beat the (timer|clock)|within \d+ seconds|how fast/i);
          expect(text).not.toMatch(/\bTODO\b|\bTBD\b|lorem|\[insert/i);
        }
      });

      it("keeps the whole question (or teaching script) in every level-variant prompt", () => {
        // The lesson shell serves a level's variant prompt in place of the base
        // prompt, so a variant that drops the question is unanswerable for that
        // learner. Compare case-insensitively: PRE_SYMBOLIC lower-cases the first
        // letter after "with the real … on the table,".
        const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();
        for (const a of pack.activities) {
          const base = norm(a.prompt.split(" Hint: ")[0]!);
          for (const level of LEVELS.slice(1)) {
            const variant = norm(a.adaptations?.variants?.[level]?.prompt ?? "");
            expect(variant.includes(base), `${a.id} ${level} lost the base prompt`).toBe(true);
          }
        }
      });

      it("records the owner's review attestation and the variant regeneration that followed it", () => {
        expect(pack.review.releaseNotes).toMatch(/owner attestation owner-attested:2026-11-14/);
        expect(pack.review.releaseNotes).toMatch(/level-variant prompts were regenerated after that statement/);
        expect(pack.review.releaseNotes).not.toMatch(/PENDING/i);
      });
    });
  }
});
