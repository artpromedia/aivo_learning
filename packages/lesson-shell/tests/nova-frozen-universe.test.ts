/**
 * O14 (owner accepted the recommended default on 2026-11-15): keep the
 * owner-frozen K12 math universe as it is.
 *
 *   - no M19 or M20 skills: no catalogue math skill is crosswalked to the
 *     M19 (logic) or M20 (finance) families; M20 stays the secondary family
 *     of the one money skill that already names it;
 *   - personal finance stays with the 36 reviewed Chrono (social studies)
 *     skills: no math skill, universe entry or topic-map row is personal
 *     finance;
 *   - discount_tax, recursion_trace and HSS.MD.B.5b stay out of Nova until
 *     reviewed: those focuses are proposed_unbound topics that no topic-map
 *     row binds to a skill, and HSS-MD.B.5b keeps its probability scene
 *     (not finance_ledger insurance_ev).
 *
 * This holds the crosswalk and topic map to that scope. It is not the drift
 * test O14 asks for: the generator's inputs (`crosswalk_json`,
 * `family_matrix_csv` of scripts/generate-nova-topic-crosswalk.py) are not in
 * the repository, so the crosswalk cannot be regenerated here.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MATH_TOPIC_MAP, NOVA_CANONICAL_SKILLS, NOVA_PROPOSED_TOPICS } from "../src/index.js";

const readJson = <T,>(rel: string) => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8")) as T;
const catalogue = readJson<{ skills: { id: string; subject: string; subDomain?: string }[] }>("../../skill-graphs/data/catalogue.generated.json");
const mathUniverse = readJson<{ counts: { entries: number; bySubDomain: Record<string, number> }; entries: { subDomain?: string }[] }>(
  "../../skill-graphs/data/k12-universe/math.json",
);

const UNREVIEWED_FOCUSES = ["discount_tax", "recursion_trace", "insurance_ev"] as const;
const focusOf = (spec: unknown) => (spec && typeof spec === "object" ? (spec as { focus?: unknown }).focus : undefined);

describe("Nova scope stays the owner-frozen K12 math universe (O14)", () => {
  it("no catalogue math skill belongs to M19 or M20; M20 stays only the money skill's secondary family", () => {
    expect(NOVA_CANONICAL_SKILLS.filter((skill) => skill.family === "M19" || skill.family === "M20")).toEqual([]);
    expect(NOVA_CANONICAL_SKILLS.filter((skill) => skill.secondaryFamily === "M19")).toEqual([]);
    expect(NOVA_CANONICAL_SKILLS.filter((skill) => skill.secondaryFamily === "M20").map((skill) => skill.canonicalSkillId)).toEqual(["ccss.math.2.md.c.8"]);
    expect(NOVA_CANONICAL_SKILLS.filter((skill) => skill.kind === "logic_graph" || skill.kind === "finance_ledger")).toEqual([]);
  });

  it("the M19 and M20 topics stay proposed and unbound", () => {
    expect(NOVA_PROPOSED_TOPICS.map((topic) => topic.family).every((family) => family === "M19" || family === "M20")).toBe(true);
    expect(NOVA_PROPOSED_TOPICS.every((topic) => topic.status === "proposed_unbound")).toBe(true);
    for (const focus of UNREVIEWED_FOCUSES) {
      expect(NOVA_PROPOSED_TOPICS.filter((topic) => topic.focus === focus).map((topic) => topic.status), focus).toEqual(["proposed_unbound"]);
    }
  });

  it("no topic-map row binds a skill to a logic or finance scene, or to discount_tax, recursion_trace or insurance_ev", () => {
    expect(MATH_TOPIC_MAP.filter((row) => row.kind === "logic_graph" || row.kind === "finance_ledger").map((row) => row.key)).toEqual([]);
    expect(MATH_TOPIC_MAP.filter((row) => (UNREVIEWED_FOCUSES as readonly unknown[]).includes(focusOf(row.spec))).map((row) => row.key)).toEqual([]);
  });

  it("HSS-MD.B.5b keeps its probability scene", () => {
    const rows = MATH_TOPIC_MAP.filter((row) => row.key === "HSS-MD.B.5b");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "probability", spec: { view: "expected_value" } });
  });

  it("personal finance stays with the 36 reviewed Chrono skills, outside the math universe", () => {
    const finance = catalogue.skills.filter((skill) => skill.subDomain === "personal-finance");
    expect(finance).toHaveLength(36);
    expect(new Set(finance.map((skill) => skill.subject))).toEqual(new Set(["social-studies"]));
    const financeIds = new Set(finance.map((skill) => skill.id));
    expect(NOVA_CANONICAL_SKILLS.filter((skill) => financeIds.has(skill.canonicalSkillId))).toEqual([]);
    expect(Object.keys(mathUniverse.counts.bySubDomain).filter((sub) => /financ|logic/i.test(sub))).toEqual([]);
    expect(mathUniverse.entries.filter((entry) => /financ/i.test(entry.subDomain ?? ""))).toEqual([]);
    expect(mathUniverse.counts.entries).toBe(549);
    expect(mathUniverse.entries).toHaveLength(549);
  });
});
