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

describe("LessonTemplate.graphSkillIds (BX01)", () => {
  const templates = getAllTemplates();

  it("covers every registered template", () => {
    expect(templates.length).toBeGreaterThan(0);
    for (const t of templates) {
      expect(t.graphSkillIds, `${t.id} must declare graphSkillIds`).toBeDefined();
      if (t.evidenceRole === "practice_only") {
        expect(t.graphSkillIds, `${t.id} is practice_only, so it must declare []`).toEqual([]);
      } else {
        expect(
          (t.graphSkillIds ?? []).length,
          `${t.id} must name at least one graph skill or be marked practice_only`,
        ).toBeGreaterThan(0);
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
