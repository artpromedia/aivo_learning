import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MATH_TOPIC_MAP,
  NOVA_CANONICAL_SKILLS,
  NOVA_PROPOSED_TOPICS,
  NOVA_TOPIC_FAMILY_DEFINITIONS,
  generateTeachingSegment,
  getNovaFamilyReadiness,
  normalizeMathSkillId,
  teachingSegmentSchema,
  topicTeachingSpec,
} from "../src/index.js";
import { generateTopicMathScene } from "../src/teaching-topic-generators.js";
import { NOVA_PROPOSED_TOPICS as DIST_PROPOSED_TOPICS, proposedTopicTeachingSpec } from "../dist/index.js";
import { generateTeachingSegment as generateFromDist, teachingSegmentSchema as distSegmentSchema } from "../dist/client.js";
import { withoutPreKObservationSkills } from "./helpers/prek-observation-skills.js";

const catalogue = withoutPreKObservationSkills(JSON.parse(readFileSync(new URL("../../skill-graphs/data/catalogue.generated.json", import.meta.url), "utf8")) as {
  skills: { id: string; subject: string }[];
});

describe("Nova canonical topic crosswalk", () => {
  it("crosswalks, resolves, and compiles all 500 catalogue math skills", () => {
    const mathIds = catalogue.skills.filter((skill) => skill.subject === "math").map((skill) => skill.id).sort();
    expect(mathIds).toHaveLength(500);
    expect(NOVA_CANONICAL_SKILLS.filter((skill) => skill.previewJourney === "passed")).toHaveLength(500);
    expect(NOVA_PROPOSED_TOPICS).toHaveLength(14);
    expect(NOVA_CANONICAL_SKILLS.filter((skill) => skill.previewJourney === "passed").length + NOVA_PROPOSED_TOPICS.length).toBe(514);
    expect(NOVA_CANONICAL_SKILLS.map((skill) => skill.canonicalSkillId).sort()).toEqual(mathIds);
    for (const skill of NOVA_CANONICAL_SKILLS) {
      const key = normalizeMathSkillId(skill.mapKey);
      expect(key, skill.canonicalSkillId).not.toBeNull();
      const row = MATH_TOPIC_MAP.find((candidate) => candidate.key === key);
      expect(row, skill.canonicalSkillId).toBeDefined();
      const spec = topicTeachingSpec(row!);
      expect(spec, skill.canonicalSkillId).not.toBeNull();
      const segment = generateTeachingSegment(spec!, { segmentId: `crosswalk-${skill.canonicalSkillId.replaceAll(".", "-")}` });
      expect(segment, skill.canonicalSkillId).not.toBeNull();
      expect(teachingSegmentSchema.safeParse(segment).success, skill.canonicalSkillId).toBe(true);
      expect(skill).toMatchObject({
        mapped: true, compiled: true, semanticallyValidated: true,
        renderedWeb: true, renderedNative: true,
        previewJourney: "passed",
        learnerJourney: skill.canonicalSkillId === "ccss.math.3.nf.a.1" ? "server_program_gated_off" : "blocked_backend",
      });
      if (skill.canonicalSkillId === "ccss.math.3.nf.a.1") {
        expect(skill.learnerJourneyNote).toContain("nova.unit-fractions.v1");
        expect(skill.learnerJourneyNote).toContain("AIVO_FEATURE_TEACHING_PROGRAMS");
      }
    }
  });

  it("derives primary family readiness and flags the three zero-evidence rows", () => {
    const expected = [35, 58, 31, 18, 39, 20, 37, 24, 48, 35, 25, 22, 6, 12, 32, 29, 16, 13, 0, 0];
    expect(NOVA_TOPIC_FAMILY_DEFINITIONS).toHaveLength(20);
    expect(NOVA_TOPIC_FAMILY_DEFINITIONS.map((family) => getNovaFamilyReadiness(family.id).canonicalSkillCount)).toEqual(expected);
    expect(NOVA_CANONICAL_SKILLS.filter((skill) => skill.zeroEvidenceStatements).map((skill) => skill.canonicalSkillId).sort()).toEqual([
      "ccss.math.hsf.if.c.8", "ccss.math.hsg.co.b.7", "prek.math.notice-quantity",
    ].sort());
    expect(getNovaFamilyReadiness("M19").readiness).toBe("proposed_unbound");
    expect(getNovaFamilyReadiness("M20").secondarySkillCount).toBe(1);
  });

  it("keeps all proposed topics unbound and records their demo specs", () => {
    expect(NOVA_PROPOSED_TOPICS).toHaveLength(14);
    expect(NOVA_PROPOSED_TOPICS.every((topic) => topic.status === "proposed_unbound")).toBe(true);
    expect(NOVA_PROPOSED_TOPICS.filter((topic) => topic.family === "M19")).toHaveLength(6);
    expect(NOVA_PROPOSED_TOPICS.filter((topic) => topic.family === "M20")).toHaveLength(8);
  });

  it("generates schema-valid proposed tasks whose choices match independent answers", () => {
    const round = (n: bigint, d: bigint) => Number((n * 2n + d) / (d * 2n));
    const money = (cents: number) => `$${Math.floor(cents / 100).toLocaleString("en-US")}.${String(cents % 100).padStart(2, "0")}`;
    for (const topic of NOVA_PROPOSED_TOPICS) {
      const segment = generateTeachingSegment({ kind: topic.kind, focus: topic.focus, ...topic.spec }, { segmentId: `proposed-${topic.id.replaceAll(":", "-")}` });
      if (!segment) generateTopicMathScene({ kind: topic.kind, focus: topic.focus, ...topic.spec }, `proposed-${topic.id.replaceAll(":", "-")}`);
      expect(teachingSegmentSchema.safeParse(segment).success, topic.id).toBe(true);
      const model = segment!.model as unknown as {
        guided: { choices: { label: string; state?: { showAnswer?: boolean } }[]; correct: number; prompt: string; right: string; hints: string[]; state: { logic?: { focus: string; values: number[]; nodes: string[]; edges: [string, string, number][] }; finance?: { focus: string; values: number[] } } };
        beats: { caption: string; why?: string; state?: { showAnswer?: boolean } }[];
        misconception: { prompt: string; feedbackYes: string; feedbackNo: string; fresh: { choices: { label: string; state?: { showAnswer?: boolean } }[]; correct: number; prompt: string; right: string; hints: string[]; state: { logic?: { focus: string; values: number[]; nodes: string[]; edges: [string, string, number][] }; finance?: { focus: string; values: number[] } } }; state: Record<string, unknown>; reteach: { caption: string; why?: string }[] };
      };
      const copy = [
        ...model.beats.flatMap((beat) => [beat.caption, beat.why ?? ""]),
        model.guided.prompt, model.guided.right, ...model.guided.hints,
        ...model.guided.choices.map((choice) => choice.label),
        model.misconception.prompt, model.misconception.feedbackYes, model.misconception.feedbackNo,
        ...model.misconception.reteach.flatMap((beat) => [beat.caption, beat.why ?? ""]),
        model.misconception.fresh.prompt, model.misconception.fresh.right, ...model.misconception.fresh.hints,
        ...model.misconception.fresh.choices.map((choice) => choice.label),
      ].join(" ");
      expect(model.beats[0]?.state?.showAnswer, topic.id).not.toBe(true);
      const captions = [
        ...model.beats.map((beat) => beat.caption),
        ...model.misconception.reteach.map((beat) => beat.caption),
      ];
      const whys = [
        ...model.beats.map((beat) => beat.why),
        ...model.misconception.reteach.map((beat) => beat.why),
      ].filter((why): why is string => Boolean(why));
      expect(captions.some((caption) => whys.includes(caption)), topic.id).toBe(false);
      expect(copy).not.toMatch(/result of|\(s\)|\+ -| - -/i);
      expect(copy).not.toMatch(/Read every value from the task state\.|Use the engine result for this exact state\.|Use the same rule to check each part of the logic state\.|The displayed numbers come from the task state\.|Check the stated values before accepting that claim\./i);
      expect(copy).not.toMatch(/\$\d{4,}\.\d{2}/);
      expect([
        ...model.beats.map((beat) => beat.why ?? ""),
        ...model.misconception.reteach.map((beat) => beat.why ?? ""),
      ].join(" ")).not.toMatch(/^\s*(Right|No)\b/im);
      for (const task of [model.guided, model.misconception.fresh]) {
        const choiceCount = task.state.finance?.focus === "loan_total" ? 4 : 3;
        expect(task.choices).toHaveLength(choiceCount);
        expect(new Set(task.choices.map((choice) => choice.label)).size).toBe(choiceCount);
        expect(task.choices.every((choice) => choice.state?.showAnswer !== true)).toBe(true);
        const correct = task.choices[task.correct]!.label;
        if (topic.kind === "finance_ledger") {
        const s = task.state.finance!;
        const [a = 0, b = 0, c = 0] = s.values;
        let answer = 0;
        if (s.focus === "make_change") answer = b - a;
        else if (s.focus === "budget") answer = a - s.values.slice(2).reduce((sum, n) => sum + n, 0) - b;
        else if (s.focus === "discount_tax") {
          const discounted = a - round(BigInt(a) * BigInt(b), 10000n);
          answer = discounted + round(BigInt(discounted) * BigInt(c), 10000n);
        } else if (s.focus === "simple_interest") answer = round(BigInt(a) * BigInt(b) * BigInt(c), 10000n);
        else if (s.focus === "compound_interest" || s.focus === "inflation") {
          const denominator = 10000n ** BigInt(c);
          const total = round(BigInt(a) * BigInt(10000 + b) ** BigInt(c), denominator);
          answer = total;
        } else if (s.focus === "insurance_ev") answer = round(BigInt(a) * BigInt(b), 10000n);
        else {
          const rate = BigInt(b);
          const count = BigInt(c);
          const factor = (10000n + rate) ** count;
          answer = round(BigInt(a) * rate * factor, 10000n * (factor - 10000n ** count)) * Number(count);
        }
        expect(correct, topic.id).toBe(money(answer));
      } else {
        const s = task.state.logic!;
        const [a = 0, b = 0, c = 0] = s.values;
        if (s.focus === "conditional") expect(correct).toBe("No");
        if (s.focus === "truth_table") expect(correct).toBe(a === 0 || b === 1 ? "True" : "False");
        if (s.focus === "recursion_trace") expect(correct).toBe(String(a + (c - 1) * b));
        if (s.focus === "venn_sets") {
          const common = Array.from({ length: a }, (_, i) => i + 1).filter((n) => n % 2 === 0 && n % 3 === 0);
          expect(correct).toBe(`{${common.join(", ")}}`);
        }
        if (s.focus === "shortest_path") {
          const start = s.nodes[0]!;
          const goal = s.nodes.at(-1)!;
          const distances = new Map(s.nodes.map((node) => [node, Number.POSITIVE_INFINITY]));
          const previous = new Map<string, string>();
          const remaining = new Set(s.nodes);
          distances.set(start, 0);
          while (remaining.size) {
            const current = [...remaining].sort((left, right) => distances.get(left)! - distances.get(right)!)[0]!;
            remaining.delete(current);
            for (const [from, to, weight] of s.edges) {
              const next = from === current ? to : to === current ? from : "";
              if (next && remaining.has(next) && distances.get(current)! + weight < distances.get(next)!) {
                distances.set(next, distances.get(current)! + weight);
                previous.set(next, current);
              }
            }
          }
          const shortestPath = [goal];
          while (shortestPath[0] !== start) shortestPath.unshift(previous.get(shortestPath[0]!)!);
          expect(correct).toBe(`${shortestPath.join(" → ")} (${distances.get(goal)})`);
          const parsedRoutes = task.choices.map(({ label }) => {
            const match = label.match(/^(.*) \((\d+)\)$/);
            expect(match, label).not.toBeNull();
            const path = match![1]!.split(" → ");
            expect(path[0]).toBe(start);
            expect(path.at(-1)).toBe(goal);
            const cost = path.slice(1).reduce((total, node, index) => {
              const from = path[index]!;
              const edge = s.edges.find(([left, right]) => left === from && right === node || left === node && right === from);
              expect(edge, `${from} to ${node}`).toBeDefined();
              return total + edge![2];
            }, 0);
            expect(cost).toBe(Number(match![2]));
            return path;
          });
          const greedyEdge = s.edges.filter(([from, to]) => from === start || to === start).sort((left, right) => left[2] - right[2])[0]!;
          const greedyNext = greedyEdge[0] === start ? greedyEdge[1] : greedyEdge[0];
          expect(parsedRoutes.some((path) => path[1] === greedyNext && path.join(" → ") !== shortestPath.join(" → "))).toBe(true);
        }
        if (s.focus === "pattern_vs_proof") {
          const value = c * c + c + 41;
          expect(correct).toBe(`No; n = ${c} gives ${value} = 41².`);
        }
      }
      }
    }
  });

  it("generates all proposed topics through the public dist exports", () => {
    expect(DIST_PROPOSED_TOPICS).toHaveLength(14);
    for (const topic of DIST_PROPOSED_TOPICS) {
      const spec = proposedTopicTeachingSpec(topic);
      const segment = generateFromDist(spec, { segmentId: `dist-${topic.id}` });
      expect(segment, topic.id).not.toBeNull();
      expect(distSegmentSchema.safeParse(segment).success, topic.id).toBe(true);
      expect(segment?.model.kind, topic.id).toBe(topic.kind);
    }
  });
});
