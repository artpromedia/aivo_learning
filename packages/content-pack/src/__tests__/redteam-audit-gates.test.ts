import { describe, expect, it } from "vitest";
import {
  getSeededPack,
  validateContentPack,
  validateAuthoredPackFloor,
  type ContentPack,
} from "../index.js";

describe("Redteam audit regression gates (R11, R12, R13, R14, R15)", () => {
  it("R11: rejects answer-revealing choice labels and truncated ellipsis choices", () => {
    const base = getSeededPack("ela-6-8-loops-fall-2026");
    expect(base).toBeDefined();
    const firstMc = base!.activities.find((a) => a.type === "multiple_choice")!;
    const mutated: ContentPack = {
      ...base!,
      activities: base!.activities.map((a) =>
        a.id === firstMc.id
          ? {
              ...a,
              choices: [
                { id: "c1", label: "Misconception draft: ignores the text", correct: false },
                { id: "c2", label: "Verifies transfer and fresh-form criteria: full answer", correct: true },
                { id: "c3", label: "Truncated incomplete option ending in ellipsis…", correct: false },
              ],
            }
          : a,
      ),
    };
    const issues = validateContentPack(mutated).filter(
      (i) => i.code === "answer_revealing_choice_label",
    );
    expect(issues.length).toBeGreaterThanOrEqual(3);
  });

  it("R13: rejects accessible variants that truncate prompts or drop [Source note:]", () => {
    const base = getSeededPack("ela-6-8-loops-fall-2026")!;
    const first = base.activities[0]!;
    const mutated: ContentPack = {
      ...base,
      activities: base.activities.map((a) =>
        a.id === first.id
          ? {
              ...a,
              stimulus: undefined,
              prompt: "Read this passage. [Source note: Original historical quote.] What does it mean?",
              adaptations: {
                ...a.adaptations,
                variants: {
                  ...a.adaptations?.variants,
                  NON_VERBAL: {
                    prompt: "Read this passage…",
                    responseMode: "selection",
                    supports: ["fixed choices"],
                  },
                },
              },
            }
          : a,
      ),
    };
    const issues = validateContentPack(mutated).filter(
      (i) => i.code === "variant_omits_stimulus",
    );
    expect(issues.length).toBeGreaterThanOrEqual(2);

    // Every [Source note:] in ela-6-8-loops-fall-2026 lives in activity.stimulus and is never truncated.
    const sourceNoteActs = base.activities.filter((a) =>
      /\[source note:/i.test(a.stimulus ?? ""),
    );
    expect(sourceNoteActs.length).toBe(5);
    for (const act of sourceNoteActs) {
      for (const v of Object.values(act.adaptations?.variants ?? {})) {
        expect(v?.prompt.trim().endsWith("…")).toBe(false);
      }
    }
  });

  it("R12: marks performance/writing/speaking/motor/SLP selection checks with honest recognition evidenceClaim", () => {
    for (const { packId, filter } of [
      { packId: "world-languages-6-8-fall-2026", filter: () => true },
      {
        packId: "writing-6-8-loops-fall-2026",
        // Grades 6 & 7 are rubric_artifact_or_model production skills; Grade 8 (L.8.2b) is a scored ellipsis-mechanics check.
        filter: (id: string) => id.includes("-g6-") || id.includes("-g7-"),
      },
      { packId: "speech-1-2-fall-2026", filter: () => true },
    ]) {
      const pack = getSeededPack(packId)!;
      const scored = pack.activities.filter(
        (a) =>
          filter(a.id) &&
          (a.phase === "independent_practice" ||
            a.phase === "transfer" ||
            a.phase === "summative"),
      );
      expect(scored.length).toBeGreaterThan(0);
      for (const act of scored) {
        expect(act.evidenceClaim?.demand).toBe("recognition");
        expect(act.evidenceClaim?.note.length).toBeGreaterThan(20);
      }
    }

    const pePack = getSeededPack("pe-health-6-8-loops-fall-2026")!;
    const motorScored = pePack.activities.filter(
      (a) =>
        (a.id.includes("-g6-") || a.id.includes("-g7-")) &&
        (a.phase === "independent_practice" ||
          a.phase === "transfer" ||
          a.phase === "summative"),
    );
    expect(motorScored.length).toBeGreaterThan(0);
    for (const act of motorScored) {
      expect(act.evidenceClaim?.demand).toBe("recognition");
      expect(act.evidenceClaim?.note).toMatch(/authorized PE educator/i);
    }
    for (const act of pePack.activities) {
      for (const ch of act.choices ?? []) {
        expect(ch.label).not.toMatch(/^Authorized PE educator directly observes/i);
      }
    }
  });

  it("R14: NON_VERBAL variants declare selection + aac_symbol + switch_scan instead of pointing-only", () => {
    const pack = getSeededPack("ela-6-8-loops-fall-2026")!;
    for (const act of pack.activities) {
      const nv = act.adaptations?.variants?.NON_VERBAL;
      expect(nv).toBeDefined();
      expect(nv!.responseMode).toBe("selection");
      expect(nv!.responseModes).toContain("aac_symbol");
      expect(nv!.responseModes).toContain("switch_scan");
    }
    expect(
      validateAuthoredPackFloor(pack, { now: new Date("2026-11-16T23:59:59Z") }),
    ).toEqual([]);
  });

  it("R15: Grade 1 speech uses interactive drag_drop sorting, targetPhonemes, and non-praise diagnostic", () => {
    const pack = getSeededPack("speech-1-2-fall-2026")!;
    const g1Acts = pack.activities.filter((a) => a.skillId === "aivo.speech.1.produce-s-z-l");
    expect(g1Acts.length).toBeGreaterThanOrEqual(10);
    for (const act of g1Acts) {
      expect(act.targetPhonemes?.length).toBeGreaterThan(0);
    }

    const independent = g1Acts.find((a) => a.id.endsWith("-independent"))!;
    expect(independent.type).toBe("drag_drop");
    expect(independent.choices?.map((c) => [c.label, c.value])).toEqual([
      ["lantern", "Start Tent"],
      ["melon", "Middle Tent"],
      ["snail", "End Tent"],
    ]);

    const diagnostic = g1Acts.find((a) => a.id.endsWith("-formative-diagnostic"))!;
    expect(diagnostic.type).toBe("multiple_choice");
    const correctChoice = diagnostic.choices?.find((c) => c.correct);
    expect(correctChoice?.label).toMatch(/snai-lll|\/l\//i);
    expect(correctChoice?.label).not.toMatch(/^Great catch/i);
  });
});
