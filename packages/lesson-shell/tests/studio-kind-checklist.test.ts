/**
 * The studio-kind checklist (docs/teaching-studios/studio-kind-checklist.json)
 * is shared by the clients and the backend. The clients assert its
 * renderer_dispatch column; this suite holds its authored_prepare column to
 * what the authored catalogue actually composes, in both directions, so the
 * column can neither claim a studio no registered lesson reaches nor leave
 * out one that is reached.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { attestationProblem, isAcceptedAttestation, parseAttestation } from "../../../scripts/curriculum/attestation-rule.mjs";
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
      expect(["unverified", "compose-tested", "prepare-route-tested", "practice-route-tested"], key(row.tutor, row.model_kind)).toContain(row.authored_prepare);
    }
  });

  it("practice evidence is claimed for exactly the studios that have a compiled practice lesson, and never for an authored one", () => {
    const practice = STUDIO_PRACTICE_MANIFEST.map((entry) => key(entry.tutor, entry.kind)).sort();
    const claimed = checklist.rows.filter((row) => row.authored_prepare === "practice-route-tested").map((row) => key(row.tutor, row.model_kind)).sort();
    expect(claimed).toEqual(practice);
    expect(practice.filter((membership) => composed.has(membership))).toEqual([]);
  });

  it("states the denominators it is measured against", () => {
    expect(checklist.rows).toHaveLength(checklist.tutor_kind_count);
    expect(checklist.rows).toHaveLength(168);
    expect(composed.size).toBe(40);
    expect(STUDIO_PRACTICE_MANIFEST).toHaveLength(128);
    expect(checklist.rows.filter((row) => row.authored_prepare === "practice-route-tested")).toHaveLength(128);
    // Nova's finance_ledger and logic_graph, the topic-map kind of no serving
    // skill, are reached by a practice lesson that pins its studio; no row is
    // left unreached.
    expect(STUDIO_PRACTICE_MANIFEST.filter((entry) => entry.pinnedStudio).map((entry) => key(entry.tutor, entry.kind)).sort()).toEqual(["nova:finance_ledger", "nova:logic_graph"]);
    expect(checklist.rows.filter((row) => row.authored_prepare === "unverified")).toEqual([]);
  });
});

/**
 * The journey columns and the owner's studio-kind attestation.
 *
 * Each journey column holds one of three states, and summary counts them
 * apart:
 *   - "journey-tested": automated evidence, a real browser or device journey
 *     ran for that studio. Allowed only for a row that journey_evidence lists
 *     with its run; nothing is listed, so no row may say it.
 *   - the value of studio_kind_attestation.reviewer: a human approval, not a
 *     browser or device run. It follows the one attestation rule shared
 *     with the K12 bank validator (scripts/curriculum/attestation-rule.mjs,
 *     O9, owner-accepted default of 2026-11-15): "owner-attested:<YYYY-MM-DD>"
 *     (counted as "owner-attested"; the committed record) or
 *     "reviewer:<name>; role:<role>; date:<YYYY-MM-DD>" for a named human
 *     reviewer (counted as "reviewer-attested"). Placeholders and AI or
 *     system identities are refused.
 *   - "unverified": neither.
 * The attestation is bound to the kind list by digest, so a kind added,
 * removed or moved after the owner approved the list is not covered by it.
 */
describe("studio kind checklist: journey states and the owner's attestation", () => {
  interface Attestation { scope: string; reviewer: string; tutor_kind_count: number; kinds_sha256: string; context: string; limits: string }
  interface EvidenceRef { tutor: string; model_kind: string; run: string }
  interface Full {
    tutor_kind_count: number;
    summary: Record<string, Record<string, number>>;
    studio_kind_attestation?: Attestation;
    journey_evidence: { web: EvidenceRef[]; native: EvidenceRef[] };
    rows: Row[];
  }
  const full = checklist as unknown as Full;
  const ATTESTATION_FIELDS = ["context", "kinds_sha256", "limits", "reviewer", "scope", "tutor_kind_count"];
  const JOURNEY_STATES = ["journey-tested", "owner-attested", "unverified"] as const;
  const kindsDigest = (rows: Row[]) => createHash("sha256").update(rows.map((row) => key(row.tutor, row.model_kind)).sort().join("\n")).digest("hex");
  const state = (value: string) => {
    const parsed = parseAttestation(value);
    return parsed === null ? value : parsed.form === "owner" ? "owner-attested" : "reviewer-attested";
  };

  /** Every rule, as a list of problems, so planted defects can be shown to fail. */
  function problems(doc: Full): string[] {
    const out: string[] = [];
    const attestation = doc.studio_kind_attestation;
    if (attestation) {
      const fields = Object.keys(attestation).sort();
      if (fields.join() !== ATTESTATION_FIELDS.join()) out.push(`attestation fields ${fields.join()} are not ${ATTESTATION_FIELDS.join()}`);
      const reviewerProblem = attestationProblem(attestation.reviewer);
      if (reviewerProblem) out.push(`attestation reviewer ${reviewerProblem}`);
      if (attestation.tutor_kind_count !== doc.rows.length) out.push(`attestation covers ${attestation.tutor_kind_count} kinds, the checklist lists ${doc.rows.length}`);
      if (attestation.kinds_sha256 !== kindsDigest(doc.rows)) out.push("the kind list changed after the attestation");
    }
    for (const column of ["web", "native"] as const) {
      const evidenced = new Set(doc.journey_evidence[column].filter((ref) => ref.run?.trim()).map((ref) => key(ref.tutor, ref.model_kind)));
      for (const row of doc.rows) {
        const value = row[`${column}_journey`];
        const where = `${key(row.tutor, row.model_kind)} ${column}_journey`;
        if (value === "unverified") continue;
        if (value === "journey-tested") {
          if (!evidenced.has(key(row.tutor, row.model_kind))) out.push(`${where} claims an automated journey that journey_evidence does not record`);
          continue;
        }
        if (isAcceptedAttestation(value)) {
          if (value !== attestation?.reviewer) out.push(`${where} names ${value}, which no attestation records`);
          continue;
        }
        out.push(`${where} has unknown state ${value}`);
      }
    }
    const recount = (column: keyof Row, states: readonly string[]) => {
      const counted = Object.fromEntries(states.map((s) => [s, 0]));
      for (const row of doc.rows) counted[state(row[column])] = (counted[state(row[column])] ?? 0) + 1;
      return counted;
    };
    const expected = {
      renderer_dispatch: recount("renderer_dispatch", ["registry-tested", "unverified"]),
      authored_prepare: recount("authored_prepare", ["prepare-route-tested", "compose-tested", "practice-route-tested", "unverified"]),
      web_journey: recount("web_journey", JOURNEY_STATES),
      native_journey: recount("native_journey", JOURNEY_STATES),
    };
    if (JSON.stringify(doc.summary) !== JSON.stringify(expected)) out.push(`summary ${JSON.stringify(doc.summary)} is not the rows' ${JSON.stringify(expected)}`);
    return out;
  }
  const planted = (mutate: (doc: Full) => void) => {
    const copy = structuredClone(full);
    mutate(copy);
    return problems(copy).join("\n");
  };

  it("the committed checklist satisfies every rule", () => {
    expect(problems(full)).toEqual([]);
  });

  it("records the owner's 2026-11-14 approval of all 168 kinds, and no automated journey", () => {
    expect(full.studio_kind_attestation).toMatchObject({ reviewer: "owner-attested:2026-11-14", tutor_kind_count: 168 });
    expect(full.journey_evidence).toEqual({ web: [], native: [] });
    expect(full.summary.web_journey).toEqual({ "journey-tested": 0, "owner-attested": 168, unverified: 0 });
    expect(full.summary.native_journey).toEqual({ "journey-tested": 0, "owner-attested": 168, unverified: 0 });
    // The approval is the owner's, about kinds: it moves no backend evidence.
    expect(full.summary.authored_prepare).toEqual({ "prepare-route-tested": 22, "compose-tested": 18, "practice-route-tested": 128, unverified: 0 });
    expect(full.studio_kind_attestation!.limits).toMatch(/not journey evidence/);
    // The approval itself is unchanged; its limits say truthfully how the two
    // kinds that had no serving skill are reached now, and that their lesson
    // copy has no review.
    expect(full.studio_kind_attestation!.limits).toContain(
      "nova logic_graph and finance_ledger are approved as kinds. When the owner approved them they were reached by no serving skill; on 2026-11-14, at the owner's written instruction to build skill maps for them, each of the two kinds gained one practice-route lesson whose copy is generated and not yet owner-reviewed (practice_copy_review.pending_review).",
    );
    expect(full.studio_kind_attestation!.limits).not.toMatch(/no learner can open them/);
    expect(full.studio_kind_attestation).toMatchObject({ scope: expect.stringContaining("The 168 tutor-kind studios"), kinds_sha256: "364b50fd4fa8b93482537aa659a4548d2f05c5cc53bdab9196f907109c75847e" });
  });

  it("refuses a relabel to automated evidence, an unrecorded attestation and a stale count or kind list", () => {
    expect(planted((doc) => { doc.rows[0]!.web_journey = "journey-tested"; })).toMatch(/claims an automated journey that journey_evidence does not record/);
    expect(planted((doc) => { doc.rows[0]!.native_journey = "route-tested"; })).toMatch(/unknown state route-tested/);
    expect(planted((doc) => { doc.journey_evidence.web.push({ tutor: doc.rows[0]!.tutor, model_kind: doc.rows[0]!.model_kind, run: "" }); doc.rows[0]!.web_journey = "journey-tested"; })).toMatch(/does not record/);
    expect(planted((doc) => { doc.rows[0]!.web_journey = "owner-attested:2026-11-15"; })).toMatch(/which no attestation records/);
    expect(planted((doc) => { delete doc.studio_kind_attestation; })).toMatch(/which no attestation records/);
    expect(planted((doc) => { doc.studio_kind_attestation!.reviewer = "Pat Teacher, certified teacher"; })).toMatch(/reviewer must be owner-attested/);
    // O9: the shared rule refuses placeholders, impossible dates and AI or system identities.
    expect(planted((doc) => { doc.studio_kind_attestation!.reviewer = "TBD"; })).toMatch(/attestation reviewer placeholder text/);
    expect(planted((doc) => { doc.studio_kind_attestation!.reviewer = "owner-attested:2026-02-30"; })).toMatch(/not a calendar date/);
    expect(planted((doc) => { doc.studio_kind_attestation!.reviewer = "reviewer:Claude; role:content reviewer; date:2026-11-20"; })).toMatch(/AI or system identity/);
    expect(planted((doc) => { doc.studio_kind_attestation!.reviewer = "reviewer:Pat Teacher; role:AI assistant; date:2026-11-20"; })).toMatch(/AI or system identity/);
    expect(planted((doc) => { doc.rows.push({ ...doc.rows[0]!, model_kind: "new_kind" }); })).toMatch(/kind list changed after the attestation/);
    expect(planted((doc) => { doc.rows[0]!.tutor = "sage"; })).toMatch(/kind list changed after the attestation/);
    expect(planted((doc) => { doc.rows[0]!.web_journey = "unverified"; })).toMatch(/summary .* is not the rows'/);
    expect(planted((doc) => { (doc.studio_kind_attestation as unknown as Record<string, unknown>).journeyRun = true; })).toMatch(/attestation fields/);
  });

  it("an automated journey, once recorded with its run, is counted apart from the attestation", () => {
    const copy = structuredClone(full);
    const row = copy.rows[0]!;
    copy.journey_evidence.web.push({ tutor: row.tutor, model_kind: row.model_kind, run: "synthetic-run-id" });
    row.web_journey = "journey-tested";
    copy.summary.web_journey = { "journey-tested": 1, "owner-attested": 167, unverified: 0 };
    expect(problems(copy)).toEqual([]);
  });

  it("O9: a named human reviewer with a role and a date is an accepted attestation, counted apart from the owner's", () => {
    const named = "reviewer:Pat Teacher; role:certified math teacher; date:2026-11-20";
    const copy = structuredClone(full);
    copy.studio_kind_attestation!.reviewer = named;
    for (const row of copy.rows) {
      row.web_journey = named;
      row.native_journey = named;
    }
    const counted = { "journey-tested": 0, "owner-attested": 0, unverified: 0, "reviewer-attested": copy.rows.length };
    copy.summary.web_journey = counted;
    copy.summary.native_journey = { ...counted };
    expect(problems(copy)).toEqual([]);
    // A row that names a different reviewer than the attestation is still refused.
    copy.rows[0]!.web_journey = "reviewer:Sam Lee; role:teacher; date:2026-11-21";
    expect(problems(copy).join("\n")).toMatch(/which no attestation records/);
  });
});
