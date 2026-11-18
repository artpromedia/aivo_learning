#!/usr/bin/env node
/**
 * K12-7 sequence fixtures — the machine-readable handoff from curriculum to
 * the experience and runtime workstreams.
 *
 * For every objective of the K12-7 content sequences this records what the
 * REAL plan route would compose (the candidate resolver and the objective-
 * bound planner, production content flags: drafts denied, no scaffold) for
 * five synthetic personas:
 *
 *   on_target              enrolled at the skill's grade, STANDARD
 *   supported_response     the same objective at every other level the tutor
 *                          declares (what changes: representation, response
 *                          methods, supports — never the skill)
 *   prerequisite_bridge    a learner with a gap in the direct prerequisite:
 *                          the bridge plan for the prerequisite and the
 *                          re-entry plan for the original objective
 *   stretch                a learner with strong evidence: the next objective
 *                          the sequence offers (a skill that names this one as
 *                          its prerequisite), or `null` when the authored
 *                          sequence ends here
 *   insufficient_evidence  no prior evidence: the plan starts on grade and
 *                          opens with a probe; nothing is assumed mastered
 *
 * plus the typed refusal for a functioning level the tutor does not declare.
 *
 * These are STATIC AUDITS of committed content: what the planner composes,
 * not what a learner did. Learner ids are synthetic. Ids, versions and
 * digests are the exact revisions a consumer should pin.
 *
 *   pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-sequence-fixtures.mjs [--check]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT_DIR = join(REPO_ROOT, "docs/curriculum/k12-7/fixtures");
const NOW = () => new Date("2026-11-16T12:00:00Z");
const PRODUCTION = { NODE_ENV: "production" };
const ALL_LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"];

/** The K12-7 content sequences: tutor, the skills in teaching order, and the universe objectives they cover. */
export const SEQUENCES = [
  {
    id: "k2-coding-csta-1a-band-repair",
    title: "CSTA 1A band standards taught at grade 1 and grade 2",
    tutor: "pixel",
    skills: ["csta.depth.1.AP.11", "csta.depth.1.AP.12", "csta.depth.1.DA.05", "csta.depth.2.AP.13", "csta.depth.2.AP.15", "csta.depth.2.NI.04"],
  },
  {
    id: "k2-social-studies-c3-band-repair",
    title: "C3 K-2 band indicators taught at grade 1 and grade 2",
    tutor: "chrono",
    skills: ["c3.depth.1.Eco.1", "c3.depth.1.Geo.1", "c3.depth.1.His.1", "c3.depth.2.Civ.1", "c3.depth.2.His.2"],
  },
  {
    id: "g1-2-math-numeracy-ladder",
    title: "Grades 1-2 numeracy ladder",
    tutor: "nova",
    skills: ["ccss-math.1.OA.A.1", "ccss-math.1.NBT.B.2", "ccss-math.1.NBT.C.4", "ccss-math.2.OA.B.2", "ccss-math.2.NBT.A.1", "ccss-math.2.NBT.B.5"],
  },
  {
    id: "g1-2-math-measurement-geometry",
    title: "Grades 1-2 measurement and geometry loops",
    tutor: "nova",
    skills: ["ccss-math.1.MD.B.3", "ccss-math.1.G.A.2", "ccss-math.2.MD.A.1", "ccss-math.2.G.A.1"],
  },
  {
    id: "g1-2-reading-foundations",
    title: "Grades 1-2 reading foundations: blending, decoding, vowel patterns, first connected text",
    tutor: "sage",
    skills: ["ccss-ela.1.RF.2b", "ccss-ela.1.RF.3b", "ccss-ela.1.RF.3c", "ccss-ela.1.RF.4a", "ccss-ela.2.RF.3a", "ccss-ela.2.RF.3b"],
  },
  {
    id: "g1-2-writing-first-units",
    title: "Grades 1-2 writing: sentence conventions and opinion pieces",
    tutor: "sage",
    skills: ["ccss-writing.1.L.2a", "ccss-writing.1.L.2b", "ccss-writing.1.W.1", "ccss-writing.1.W.5.topic-focus", "ccss-writing.2.W.1.reasons-closure", "ccss-writing.2.L.2a"],
  },
  // Band exemplar objectives of the learner-experience release. These are
  // NOT teaching sequences: each list is the exemplar objectives one tutor
  // owns across bands, audited through the same resolver and planner so the
  // record shows what the tutor planner composes for each, or that it
  // composes nothing.
  {
    id: "band-exemplars-sage",
    title: "Band exemplar objectives, Sage: Pre-K find named pictures; high-school textual evidence and argument writing",
    tutor: "sage",
    skills: ["aivo.reading.prek.find-named-pictures", "ccss-ela.RL.9-10.1", "ccss-writing.9.W.1"],
  },
  {
    id: "band-exemplars-nova",
    title: "Band exemplar objectives, Nova: Pre-K subitize to three; kindergarten count to 100; high-school linear versus exponential models",
    tutor: "nova",
    skills: ["aivo.math.prek.subitize-to-three", "ccss-math.K.CC.A.1", "ccss-math.HSF.LE.A.1"],
  },
  {
    id: "band-exemplars-spark",
    title: "Band exemplar objectives, Spark: Grade 5 mixing investigation; high-school force, mass and acceleration",
    tutor: "spark",
    skills: ["ngss.5-PS1-4", "ngss.HS-PS2-1"],
  },
];

async function importFrom(rel) {
  return import(pathToFileURL(join(REPO_ROOT, rel)).href);
}

export async function buildFixtures() {
  const sg = await importFrom("packages/skill-graphs/dist/index.js");
  const registry = await importFrom("services/tutor-svc/src/modes/registry.ts");
  const planner = await importFrom("services/tutor-svc/src/agent/planner.ts");
  const adaptive = await importFrom("services/tutor-svc/src/agent/adaptive-state.ts");
  const pedagogy = await importFrom("services/tutor-svc/src/agent/pedagogy/registry.ts");
  const learningPlan = await importFrom("services/tutor-svc/src/routes/learningPlan.ts");
  const catalogue = JSON.parse(readFileSync(join(REPO_ROOT, "packages/skill-graphs/data/catalogue.generated.json"), "utf8"));

  const norm = (id) => String(id).trim().toLowerCase().replace(/^([a-z0-9]+)-/, "$1.");
  const universeRefs = new Map(catalogue.skills.map((s) => [s.id, s.universeRefs ?? []]));
  const skillMeta = new Map();
  for (const graph of sg.SEED_GRAPHS) {
    for (const skill of graph.skills) {
      if (!skillMeta.has(skill.id)) skillMeta.set(skill.id, { grade: String(skill.gradeBand), label: skill.label, prerequisites: skill.prerequisites ?? [], graph: graph.id, graphVersion: graph.version ?? null });
    }
  }

  /** The plan route's candidate loop; returns a receipt or a typed refusal. */
  function compose(tutorKey, enrolledBand, skillId, level) {
    const def = registry.getTutorDefinition(tutorKey);
    if (!def.functioningLevels.includes(level)) {
      return { outcome: "refused", reason: "functioning_level_not_declared", detail: `${tutorKey} declares ${def.functioningLevels.join(", ")}; a ${level} learner is not planned by relabelling another level` };
    }
    const adaptiveState = adaptive.buildAdaptiveStateV2({
      brainContext: { grade_band: enrolledBand, functioning_level_profile: { level } },
      functioningLevel: level, def, aiPersonalizationConsent: false, now: NOW,
    });
    const gaps = [];
    for (const candidate of learningPlan.resolvePlanContentPacks(tutorKey, undefined, enrolledBand, PRODUCTION)) {
      try {
        const plan = planner.composeLearningPlan({
          tutorKey, def, pedagogyPack: pedagogy.getPedagogyPack(tutorKey), contentPack: candidate.pack, adaptiveState,
          tenantId: "synthetic-tenant", learnerId: "synthetic-learner", tutorProfileVersion: "synthetic-profile",
          allowScaffold: false, objectiveSkillIds: [skillId], draftSupplement: candidate.draft,
          now: NOW, idFactory: () => "synthetic-plan",
        });
        const byId = new Map(candidate.pack.activities.map((a) => [a.id, a]));
        return {
          outcome: "planned",
          enrolledBand,
          functioningLevel: level,
          pack: { id: candidate.pack.id, version: candidate.pack.version, gradeLabel: candidate.pack.gradeBand, contentDigest: candidate.pack.review?.contentDigest ?? null, source: candidate.source, draftContent: candidate.draft !== null },
          skippedPacks: gaps,
          objective: plan.objective.skillIds,
          opensWith: { phase: plan.segments[0].phase, role: plan.segments[0].objectiveRole, skillId: plan.segments[0].skillId, activityRefs: plan.segments[0].activityRefs },
          segments: plan.segments.map((s) => ({
            phase: s.phase, role: s.objectiveRole, skillId: s.skillId, evidenceChannel: s.evidenceChannel,
            activityRefs: s.activityRefs, responseMethodOptions: s.responseMethodOptions,
            rubricScored: s.activityRefs.some((id) => Boolean(byId.get(id)?.rubric)),
          })),
        };
      } catch (err) {
        if (err instanceof planner.PlannerError && (err.code === "no_usable_content" || (err.code === "band_not_authored" && candidate.pack.gradeBand !== enrolledBand))) {
          gaps.push({ packId: candidate.pack.id, reason: err.code });
          continue;
        }
        return { outcome: "refused", reason: err instanceof planner.PlannerError ? err.code : "error", detail: String(err?.message ?? err).slice(0, 300) };
      }
    }
    return { outcome: "refused", reason: "no_usable_content", detail: `no reviewed pack teaches ${skillId} for ${tutorKey} at ${enrolledBand}/${level}`, skippedPacks: gaps };
  }

  const files = {};
  for (const sequence of SEQUENCES) {
    const def = registry.getTutorDefinition(sequence.tutor);
    const objectives = sequence.skills.map((skillId) => {
      const meta = skillMeta.get(skillId);
      if (!meta) throw new Error(`${sequence.id}: ${skillId} is not a seed-graph skill`);
      const levels = def.functioningLevels;
      const next = sequence.skills.filter((other) => (skillMeta.get(other)?.prerequisites ?? []).includes(skillId));
      const prerequisite = meta.prerequisites[0] ?? null;
      return {
        skillId,
        label: meta.label,
        grade: meta.grade,
        graph: { id: meta.graph, version: meta.graphVersion },
        universeObjectives: universeRefs.get(norm(skillId)) ?? [],
        prerequisites: meta.prerequisites,
        personas: {
          on_target: compose(sequence.tutor, meta.grade, skillId, "STANDARD"),
          supported_response: Object.fromEntries(levels.filter((l) => l !== "STANDARD").map((l) => [l, compose(sequence.tutor, meta.grade, skillId, l)])),
          prerequisite_bridge: prerequisite
            ? {
              prerequisite,
              prerequisiteGrade: skillMeta.get(prerequisite)?.grade ?? null,
              bridge: compose(sequence.tutor, meta.grade, prerequisite, "STANDARD"),
              reentry: compose(sequence.tutor, meta.grade, skillId, "STANDARD"),
              returnTo: skillId,
              note: "The enrolled grade and the original objective are unchanged while the prerequisite is taught; re-entry is a new plan for the original objective after a fresh independent check on the prerequisite.",
            }
            : null,
          stretch: next.length
            ? { nextObjectives: next.map((id) => ({ skillId: id, grade: skillMeta.get(id)?.grade ?? null, plan: compose(sequence.tutor, skillMeta.get(id)?.grade ?? meta.grade, id, "STANDARD") })) }
            : null,
          insufficient_evidence: (() => {
            const plan = compose(sequence.tutor, meta.grade, skillId, "STANDARD");
            return {
              priorEvidence: "none",
              start: "on_grade",
              opensWith: plan.outcome === "planned" ? plan.opensWith : null,
              note: "With no prior evidence nothing is assumed mastered: the plan starts at the enrolled grade and its first segment is a probe whose result is supported evidence, never independent mastery of the target.",
            };
          })(),
        },
        undeclaredLevels: Object.fromEntries(ALL_LEVELS.filter((l) => !levels.includes(l)).map((l) => [l, compose(sequence.tutor, meta.grade, skillId, l)])),
      };
    });
    const doc = {
      kind: "aivo.k12-7-sequence-fixture/1",
      note: "Generated by scripts/curriculum/k12-7-sequence-fixtures.mjs — do not hand-edit. Static audit of committed content through the real candidate resolver and planner with production content flags. Synthetic learner; not an executed journey and not evidence of learning.",
      evidenceClass: "static-audit",
      sequence: { id: sequence.id, title: sequence.title, tutor: sequence.tutor, declaredLevels: def.functioningLevels },
      objectives,
    };
    files[`${sequence.id}.json`] = `${JSON.stringify(doc, null, 1)}\n`;
  }
  return files;
}

async function main() {
  const files = await buildFixtures();
  if (process.argv.includes("--check")) {
    const stale = Object.entries(files).filter(([name, body]) => !existsSync(join(OUT_DIR, name)) || readFileSync(join(OUT_DIR, name), "utf8") !== body).map(([name]) => name);
    if (stale.length) { console.error(`k12-7 sequence fixtures are stale: ${stale.join(", ")}`); process.exit(1); }
    console.log(`k12-7 sequence fixtures fresh (${Object.keys(files).length} sequences).`);
    return;
  }
  mkdirSync(OUT_DIR, { recursive: true });
  for (const [name, body] of Object.entries(files)) writeFileSync(join(OUT_DIR, name), body);
  console.log(`wrote ${Object.keys(files).length} sequence fixtures to docs/curriculum/k12-7/fixtures/`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
