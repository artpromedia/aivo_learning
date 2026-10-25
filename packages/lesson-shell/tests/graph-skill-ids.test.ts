/**
 * BX01 registry completeness: every registered template declares the
 * skill-graph ids its completions give evidence for, and at least one of
 * them resolves in a planner graph for the tutor's subject
 * (`graphsForSubject` in learning-svc = SEED_GRAPHS filtered by the
 * subject's canonical keys — mirrored here so the package test needs no
 * service import). A template that teaches no graph skill must say so
 * (`evidenceRole: "practice_only"`, empty graphSkillIds) instead of
 * silently emitting display-code evidence nothing downstream can read.
 */
import { describe, it, expect } from "vitest";
import { SEED_GRAPHS } from "@aivo/skill-graphs";
import { canonicalSubjectKey, umbrellaSubjectKeys } from "@aivo/scoring";
import { getAllTemplates } from "../src/templates/index.js";
import { TUTOR_SHELLS } from "../src/registry.js";
import type { TutorKey } from "@aivo/billing-entitlements";

function graphSkillIdsForSubject(subject: string): Set<string> {
  const keys = umbrellaSubjectKeys(subject);
  const ids = new Set<string>();
  for (const g of SEED_GRAPHS) {
    const key = canonicalSubjectKey(g.subject);
    if (key !== null && keys.includes(key)) {
      for (const s of g.skills) ids.add(s.id);
    }
  }
  return ids;
}

/**
 * Templates that teach a REAL academic skill the planner graphs do not model
 * yet (launch red-team review): an empty annotation here is honest — the
 * evidence stays on the display key as an unbound serve — where the nearest
 * graph node would be semantically wrong or bands below the work. Remove an
 * entry the moment a matching node lands in the graph.
 */
const GRAPH_GAP_TEMPLATES: ReadonlySet<string> = new Set([
  // 4.MD.C.5 angle measure: no angle node exists near grade 4; the former
  // ccss-math.2.G.A.1 annotation (grade-2 "recognise shapes") mis-keyed
  // on-grade evidence two grades down (confirmed P2).
  "nova.right-angles.v1",
]);

describe("LessonTemplate.graphSkillIds (BX01)", () => {
  const templates = getAllTemplates();

  it("covers every registered template", () => {
    expect(templates.length).toBeGreaterThan(0);
    for (const t of templates) {
      expect(t.graphSkillIds, `${t.id} must declare graphSkillIds`).toBeDefined();
      if (t.evidenceRole === "practice_only") {
        expect(t.graphSkillIds, `${t.id} is practice_only, so it must declare []`).toEqual([]);
      } else if (GRAPH_GAP_TEMPLATES.has(t.id)) {
        expect(t.graphSkillIds, `${t.id} is a declared graph gap, so it must declare []`).toEqual([]);
      } else {
        expect(
          (t.graphSkillIds ?? []).length,
          `${t.id} must name at least one graph skill or be marked practice_only`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("annotates within reach of the template's own band (no below-window evidence)", () => {
    // Evidence lands where the walk can SEE it: an annotated node more than
    // one grade below the template's lowest serving grade sits outside every
    // [deliveryLevel..gradeTarget] window the template can be served in, so
    // the work would credit a node the learner's plan never consults
    // (confirmed P2 — nova.right-angles.v1 once declared a grade-2 node
    // under a grade-4 lesson).
    const gradeNum = (band: string): number | null => {
      if (band === "PRE_K" || band === "K") return 0;
      const n = Number.parseInt(band, 10);
      return Number.isFinite(n) ? n : null;
    };
    const nodeByIdForSubject = (subject: string) => {
      const keys = umbrellaSubjectKeys(subject);
      const map = new Map<string, string>();
      for (const g of SEED_GRAPHS) {
        const key = canonicalSubjectKey(g.subject);
        if (key !== null && keys.includes(key)) {
          for (const s of g.skills) map.set(s.id, s.gradeBand);
        }
      }
      return map;
    };
    for (const t of templates) {
      if (t.tutorSlug === "homework" || !t.graphSkillIds?.length) continue;
      const subject = TUTOR_SHELLS[t.tutorSlug as TutorKey]?.subject;
      if (!subject) continue;
      const bands = nodeByIdForSubject(subject);
      const [lowRaw, highRaw] = String(t.gradeBand).split("-");
      const low = gradeNum(lowRaw!);
      const high = gradeNum(highRaw ?? lowRaw!);
      if (low === null) continue;
      for (const id of t.graphSkillIds) {
        const nodeBand = bands.get(id);
        if (nodeBand === undefined) continue; // the resolve test owns existence
        const nodeGrade = gradeNum(nodeBand);
        if (nodeGrade === null) continue;
        expect(
          nodeGrade >= low - 1 && (high === null || nodeGrade <= high),
          `${t.id} (band ${t.gradeBand}): "${id}" sits at grade ${nodeBand}, outside [${low - 1}..${high ?? low}]`,
        ).toBe(true);
      }
    }
  });

  it("resolves every declared id in a planner graph for the tutor's subject", () => {
    for (const t of templates) {
      if (t.tutorSlug === "homework" || !t.graphSkillIds?.length) continue;
      const subject = TUTOR_SHELLS[t.tutorSlug as TutorKey]?.subject;
      expect(subject, `${t.id}: unknown tutor ${t.tutorSlug}`).toBeTruthy();
      const known = graphSkillIdsForSubject(subject!);
      for (const id of t.graphSkillIds) {
        expect(known.has(id), `${t.id}: "${id}" does not resolve in a ${subject} graph`).toBe(true);
      }
    }
  });

  it("marks only homework frames practice_only", () => {
    for (const t of templates) {
      if (t.evidenceRole === "practice_only") {
        expect(t.tutorSlug).toBe("homework");
      }
    }
  });
});
