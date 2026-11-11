/**
 * The studio-kind checklist (docs/teaching-studios/studio-kind-checklist.json)
 * is shared by the clients and the backend. The clients assert its
 * renderer_dispatch column; this suite holds its authored_prepare column to
 * what the authored catalogue actually composes, in both directions, so the
 * column can neither claim a studio no registered lesson reaches nor leave
 * out one that is reached.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { composeLesson } from "../src/compose.js";
import { TEACHING_STUDIOS } from "../src/teaching-segment.js";
import { getAllTemplates } from "../src/templates/index.js";
import { STUDIO_PRACTICE_MANIFEST } from "../src/templates/studio-practice-manifest.js";
import type { TutorAdaptationProfile } from "../src/types.js";

interface Row { tutor: string; model_kind: string; renderer_dispatch: string; authored_prepare: string; web_journey: string; native_journey: string }
const checklist = JSON.parse(readFileSync(resolve(__dirname, "../../../docs/teaching-studios/studio-kind-checklist.json"), "utf8")) as { tutor_kind_count: number; rows: Row[] };
const key = (tutor: string, kind: string) => `${tutor}:${kind}`;

/** Every (tutor, studio kind) a registered template composes, as a target or a bridge serve of each skill it declares. */
function composedMemberships(): Set<string> {
  const out = new Set<string>();
  for (const template of getAllTemplates()) {
    if (template.tutorSlug === "homework") continue;
    const adaptation = {
      learnerTenantId: "t", tutorSlug: template.tutorSlug, subject: "x", gradeLevel: null, targetGradeLevel: null,
      currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {},
      strengths: [], needs: [], accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
      provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
    } as unknown as TutorAdaptationProfile;
    const objectives: ({ skillId: string; role: "target" | "bridge" } | null)[] = [null];
    for (const skillId of template.graphSkillIds ?? []) objectives.push({ skillId, role: "target" }, { skillId, role: "bridge" });
    for (const objective of objectives) {
      const { lesson, teachingAttachment } = composeLesson({ template, adaptation, mode: "lesson", objective });
      if (teachingAttachment.status !== "attached" || teachingAttachment.path !== "segment") continue;
      const segment = lesson.steps.find((step) => step.id === teachingAttachment.stepId)!.teaching!;
      // The segment is owned by the serving tutor: the key the clients dispatch on.
      expect(TEACHING_STUDIOS[segment.domain].tutor, template.id).toBe(template.tutorSlug);
      out.add(key(template.tutorSlug, segment.model.kind));
    }
  }
  return out;
}

describe("studio kind checklist (backend)", () => {
  const composed = composedMemberships();
  const rows = new Map(checklist.rows.map((row) => [key(row.tutor, row.model_kind), row]));

  it("every studio the authored catalogue composes is a kind the clients register", () => {
    // A composed kind missing from the checklist would be a studio the
    // server serves and no client can mount.
    expect([...composed].filter((membership) => !rows.has(membership))).toEqual([]);
  });

  it("authored_prepare names authored evidence for exactly the studios the authored catalogue composes", () => {
    const authored = checklist.rows.filter((row) => ["compose-tested", "prepare-route-tested"].includes(row.authored_prepare)).map((row) => key(row.tutor, row.model_kind)).sort();
    expect(authored).toEqual([...composed].sort());
    for (const row of checklist.rows) {
      expect(["unverified", "compose-tested", "prepare-route-tested", "practice-route-tested", "practice-compiled"], key(row.tutor, row.model_kind)).toContain(row.authored_prepare);
    }
  });

  it("practice evidence is claimed for exactly the studios that have a compiled practice lesson, and never for an authored one", () => {
    const practice = STUDIO_PRACTICE_MANIFEST.map((entry) => key(entry.tutor, entry.kind)).sort();
    // 'practice-route-tested' where the route served the lesson, 'practice-compiled'
    // where the tutor has no authored lesson at that grade and the route refuses;
    // services/learning-svc/tests/studio-practice-prepare.integration.test.ts holds
    // each value to what the route did.
    const claimed = checklist.rows.filter((row) => ["practice-route-tested", "practice-compiled"].includes(row.authored_prepare)).map((row) => key(row.tutor, row.model_kind)).sort();
    expect(claimed).toEqual(practice);
    expect(practice.filter((membership) => composed.has(membership))).toEqual([]);
  });

  it("states the denominators it is measured against", () => {
    expect(checklist.rows).toHaveLength(checklist.tutor_kind_count);
    expect(checklist.rows).toHaveLength(168);
    expect(composed.size).toBe(40);
    expect(STUDIO_PRACTICE_MANIFEST).toHaveLength(126);
    expect(checklist.rows.filter((row) => row.authored_prepare === "practice-route-tested")).toHaveLength(114);
    expect(checklist.rows.filter((row) => row.authored_prepare === "practice-compiled")).toHaveLength(12);
    // The two that remain have no serving skill mapped to them at all.
    expect(checklist.rows.filter((row) => row.authored_prepare === "unverified").map((row) => key(row.tutor, row.model_kind)).sort()).toEqual(["nova:finance_ledger", "nova:logic_graph"]);
  });
});
