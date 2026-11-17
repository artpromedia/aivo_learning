#!/usr/bin/env node
/**
 * K12-7 objective-loop verifier for ONE authored content pack.
 *
 * Proves, from the pack SOURCE (no registry edit and no package build
 * needed), exactly what the release matrix later cites as "the production-
 * mode planner can select the reviewed activities":
 *
 *   1. `validateContentPack` and the publish floor
 *      (`validateAuthoredPackFloor`) report nothing;
 *   2. every activity teaches a skill of one of the pack's own graphs, and
 *      that skill's grade sits in the pack's band group (a pack never
 *      relabels another band's skill);
 *   3. every taught skill carries all seven instructional phases (a skill
 *      that appears ONLY as formative checks and is a direct graph
 *      prerequisite of a fully taught skill of the pack is a prerequisite
 *      probe — the planner's opening `prerequisite_check` reads it — and is
 *      reported as such, not as a taught skill);
 *   4. the REAL objective-bound planner (`composeLearningPlan`, production
 *      mode: `allowScaffold` off, drafts off) binds the loop for every taught
 *      skill at every functioning level the tutor declares;
 *   5. no activity prompt reuses a v3 assessment-bank item prompt for the
 *      skills it teaches (fresh assessment forms stay unexposed).
 *
 * Usage (TypeScript sources need the tutor service's tsx):
 *
 *   pnpm --dir services/tutor-svc exec tsx ../../scripts/curriculum/k12-7-verify-pack.mjs \
 *     packages/content-pack/src/seeds/<pack>.ts <exportName> <tutorKey> \
 *     [--skills id,id] [--expect-unbound skill@LEVEL,skill@LEVEL] [--json]
 *
 * `--skills` restricts checks 3-5 to the listed skills (a pack that also
 * carries older partial skills can be verified for the loops a change
 * claims to complete). `--expect-unbound` names the (skill, level) pairs a
 * pack deliberately does NOT claim because the skill cannot honestly be shown
 * at that level (oral fluency without speech, print decoding at a
 * pre-symbolic level): each must be refused by the planner — and one that
 * binds after all fails the run, so the list can never go stale. Exit 0 only
 * when every check passes.
 */
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { readBankV3 } from "./item-bank-v3.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const SEVEN_PHASES = [
  "instruction",
  "guided_practice",
  "independent_practice",
  "formative_check",
  "reteach",
  "transfer",
  "summative",
];
/** The instant every floor date check is evaluated at (review-of-record date). */
export const VERIFY_NOW = new Date("2026-11-16T23:59:59Z");

const bandGroup = (band) => {
  if (band === "PRE_K" || band === "K") return "K-2";
  const n = Number(band);
  if (!Number.isFinite(n)) return null;
  if (n <= 2) return "K-2";
  if (n <= 5) return "3-5";
  if (n <= 8) return "6-8";
  return "9-12";
};
const normText = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const normSkill = (id) => String(id).trim().toLowerCase().replace(/^([a-z0-9]+)-/, "$1.");

async function importFrom(rel) {
  const path = isAbsolute(rel) ? rel : join(REPO_ROOT, rel);
  if (!existsSync(path)) throw new Error(`not found: ${rel}`);
  return import(pathToFileURL(path).href);
}

/**
 * Verify one pack object. Pure given its inputs; returns
 * `{ ok, problems[], skills: { [skillId]: { phases, levels } } }`.
 */
export async function verifyPack(pack, tutorKey, { onlySkills = null, expectUnbound = [] } = {}) {
  const expected = new Set(expectUnbound);
  const seenExpected = new Set();
  const cp = await importFrom("packages/content-pack/dist/index.js");
  const sg = await importFrom("packages/skill-graphs/dist/index.js");
  const registry = await importFrom("services/tutor-svc/src/modes/registry.ts");
  const planner = await importFrom("services/tutor-svc/src/agent/planner.ts");
  const adaptive = await importFrom("services/tutor-svc/src/agent/adaptive-state.ts");
  const pedagogy = await importFrom("services/tutor-svc/src/agent/pedagogy/registry.ts");

  const problems = [];
  const def = registry.getTutorDefinition(tutorKey);
  if (!def) return { ok: false, problems: [`unknown tutor "${tutorKey}"`], skills: {} };
  const pedagogyPack = pedagogy.getPedagogyPack(tutorKey);
  if (!pedagogyPack) problems.push(`tutor "${tutorKey}" has no pedagogy pack`);

  // Validator issues carry { code, refId?, detail }.
  const describe = (issue) => `${issue.code}${issue.refId ? ` (${issue.refId})` : ""}${issue.detail ? `: ${issue.detail}` : ""}`;
  const structuralIssues = cp.validateContentPack(pack);
  for (const issue of structuralIssues) problems.push(`validateContentPack: ${describe(issue)}`);
  const structural = new Set(structuralIssues.map(describe));
  for (const issue of cp.validateAuthoredPackFloor(pack, { now: VERIFY_NOW })) {
    if (structural.has(describe(issue))) continue;
    problems.push(`publish floor: ${describe(issue)}`);
  }

  // Graph membership and band group.
  const graphSkills = new Map();
  for (const ref of pack.skillGraphRefs ?? []) {
    const graph = sg.getSeedGraph(ref);
    if (!graph) {
      problems.push(`skill graph "${ref}" is not a seed graph`);
      continue;
    }
    if (graph.status === "draft") problems.push(`skill graph "${ref}" is draft (not servable)`);
    for (const skill of graph.skills) graphSkills.set(skill.id, { graph: ref, gradeBand: skill.gradeBand ?? null, prerequisites: skill.prerequisites ?? [] });
  }
  if (!def.gradeBands.includes(pack.gradeBand)) problems.push(`tutor ${tutorKey} does not declare band "${pack.gradeBand}"`);
  if (def.coverageMatrix?.[pack.gradeBand] !== "authored") {
    problems.push(`band "${pack.gradeBand}" is ${def.coverageMatrix?.[pack.gradeBand] ?? "undeclared"} for ${tutorKey}: production planning refuses it`);
  }
  for (const ref of pack.skillGraphRefs ?? []) {
    if (!def.skillGraphRefs.includes(ref)) problems.push(`tutor ${tutorKey} does not reference graph "${ref}"`);
  }

  const taught = new Map(); // skillId -> Set<phase>
  for (const a of pack.activities) {
    const meta = graphSkills.get(a.skillId);
    if (!meta) {
      problems.push(`${a.id}: skill "${a.skillId}" is not in the pack's skill graphs`);
    } else if (meta.gradeBand && bandGroup(meta.gradeBand) !== bandGroup(pack.gradeBand)) {
      problems.push(`${a.id}: skill "${a.skillId}" is grade ${meta.gradeBand}, outside the pack's ${bandGroup(pack.gradeBand)} band group`);
    }
    if (!taught.has(a.skillId)) taught.set(a.skillId, new Set());
    taught.get(a.skillId).add(a.phase ?? "unphased");
  }

  // Prerequisite probes: formative checks only, for a direct prerequisite of
  // a skill this pack teaches through the whole loop.
  const fullyTaught = [...taught.entries()].filter(([, phases]) => SEVEN_PHASES.every((p) => phases.has(p))).map(([id]) => id);
  const probes = new Map(); // probe skill -> [skills it is a prerequisite of]
  for (const [skillId, phases] of taught) {
    if (phases.size !== 1 || !phases.has("formative_check")) continue;
    const dependants = fullyTaught.filter((id) => (graphSkills.get(id)?.prerequisites ?? []).includes(skillId));
    if (dependants.length) probes.set(skillId, dependants);
  }

  const checked = (onlySkills ? [...taught.keys()].filter((id) => onlySkills.includes(id)) : [...taught.keys()]).filter((id) => !probes.has(id));
  for (const want of onlySkills ?? []) if (!taught.has(want)) problems.push(`--skills: "${want}" is not taught by this pack`);

  // v3 bank exposure: the prompts a lesson shows must not be the bank's.
  const bank = readBankV3(REPO_ROOT);
  const bankPrompts = new Map(); // normalized skill -> [normalized prompt]
  for (const item of bank?.items ?? []) {
    const id = normSkill(item.skillId);
    if (!bankPrompts.has(id)) bankPrompts.set(id, []);
    bankPrompts.get(id).push({ key: item.itemKey, text: normText(item.prompt) });
  }

  for (const level of Object.keys(pack.unclaimedLevels ?? {})) {
    if (!def.functioningLevels.includes(level)) continue;
    for (const skillId of checked) expected.add(`${skillId}@${level}`);
  }

  const skills = {};
  for (const skillId of checked) {
    const phases = taught.get(skillId);
    const missing = SEVEN_PHASES.filter((p) => !phases.has(p));
    if (missing.length) problems.push(`${skillId}: missing phase(s) ${missing.join(", ")}`);
    const levels = {};
    for (const level of def.functioningLevels) {
      try {
        const adaptiveState = adaptive.buildAdaptiveStateV2({
          brainContext: { grade_band: pack.gradeBand, functioning_level_profile: { level } },
          functioningLevel: level,
          def,
          aiPersonalizationConsent: false,
          now: () => VERIFY_NOW,
        });
        const plan = planner.composeLearningPlan({
          tutorKey, def, pedagogyPack, contentPack: pack, adaptiveState,
          tenantId: "verify", learnerId: "verify", tutorProfileVersion: "verify",
          allowScaffold: false, objectiveSkillIds: [skillId], draftSupplement: null,
          now: () => VERIFY_NOW, idFactory: () => "verify",
        });
        const bound = plan.objective.skillIds.includes(skillId);
        // The opening probe may sit on a prerequisite skill: show it, with the
        // skill it checks, ahead of the objective's own phases.
        const opening = plan.segments[0];
        const probe = opening && opening.skillId !== skillId ? `${opening.phase}[${opening.skillId}] > ` : "";
        const targetPhases = [...new Set(plan.segments.filter((s) => s.skillId === skillId).map((s) => s.phase))];
        levels[level] = bound ? `bound (${probe}${targetPhases.join(" > ")})` : "planner_chose_other_objective";
        if (!bound) problems.push(`${skillId} @ ${level}: planner chose another objective`);
        if (bound && expected.has(`${skillId}@${level}`)) {
          seenExpected.add(`${skillId}@${level}`);
          problems.push(`${skillId} @ ${level}: listed as intentionally unbound, but the planner binds it — remove it from --expect-unbound`);
        }
      } catch (err) {
        const code = err instanceof planner.PlannerError ? err.code : "error";
        if (code === "no_usable_content" && expected.has(`${skillId}@${level}`)) {
          seenExpected.add(`${skillId}@${level}`);
          levels[level] = "intentionally unbound (the pack does not claim this level for this skill)";
          continue;
        }
        levels[level] = `${code}: ${String(err?.message ?? err).slice(0, 220)}`;
        problems.push(`${skillId} @ ${level}: ${levels[level]}`);
      }
    }
    for (const a of pack.activities.filter((x) => x.skillId === skillId)) {
      const texts = [a.prompt, ...Object.values(a.adaptations?.variants ?? {}).map((v) => v?.prompt)].map(normText).filter((t) => t.length >= 24);
      for (const item of bankPrompts.get(normSkill(skillId)) ?? []) {
        if (item.text.length < 24) continue;
        if (texts.some((t) => t === item.text || t.includes(item.text))) {
          problems.push(`${a.id}: prompt reuses assessment-bank item ${item.key} (keep assessment forms unexposed)`);
        }
      }
    }
    skills[skillId] = { phases: SEVEN_PHASES.filter((p) => phases.has(p)), levels };
  }

  for (const pair of expected) {
    if (!seenExpected.has(pair)) problems.push(`--expect-unbound: "${pair}" names a skill or level this run did not check`);
  }

  return {
    ok: problems.length === 0,
    pack: { id: pack.id, version: pack.version, gradeBand: pack.gradeBand, contentDigest: pack.review?.contentDigest ?? null, activities: pack.activities.length },
    tutor: tutorKey,
    levels: [...def.functioningLevels],
    problems,
    skills,
    prerequisiteProbes: Object.fromEntries(probes),
    unboundCount: expected.size,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const skillsFlag = args.indexOf("--skills");
  const onlySkills = skillsFlag >= 0 ? String(args[skillsFlag + 1] ?? "").split(",").map((s) => s.trim()).filter(Boolean) : null;
  const unboundFlag = args.indexOf("--expect-unbound");
  const expectUnbound = unboundFlag >= 0 ? String(args[unboundFlag + 1] ?? "").split(",").map((s) => s.trim()).filter(Boolean) : [];
  const positional = args.filter((a, i) => !a.startsWith("--") && (skillsFlag < 0 || i !== skillsFlag + 1) && (unboundFlag < 0 || i !== unboundFlag + 1));
  const [source, exportName, tutorKey] = positional;
  if (!source || !exportName || !tutorKey) {
    console.error("usage: k12-7-verify-pack.mjs <pack source .ts> <exportName> <tutorKey> [--skills id,id] [--expect-unbound skill@LEVEL,...] [--json]");
    process.exit(2);
  }
  const mod = await importFrom(source);
  const pack = mod[exportName];
  if (!pack || !Array.isArray(pack.activities)) {
    console.error(`${source} has no content-pack export "${exportName}"`);
    process.exit(2);
  }
  const result = await verifyPack(pack, tutorKey, { onlySkills, expectUnbound });
  if (json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`${result.pack.id}@${result.pack.version} (band ${result.pack.gradeBand}, ${result.pack.activities} activities) — tutor ${tutorKey} [${result.levels.join(", ")}]`);
    for (const [skillId, s] of Object.entries(result.skills)) {
      console.log(`  ${skillId}: ${s.phases.length}/7 phases`);
      for (const [level, state] of Object.entries(s.levels)) console.log(`    ${level}: ${state}`);
    }
    for (const [skillId, dependants] of Object.entries(result.prerequisiteProbes ?? {})) {
      console.log(`  ${skillId}: prerequisite probe (formative check only) for ${dependants.join(", ")}`);
    }
    if (result.problems.length) {
      console.log(`\n${result.problems.length} problem(s):`);
      for (const p of result.problems) console.log(`  ✗ ${p}`);
    } else {
      console.log(`\n✓ structural + publish floor clean; every checked skill binds a full loop at every declared level${result.unboundCount ? ` except the ${result.unboundCount} intentionally unbound pair(s)` : ""}; no bank-prompt reuse.`);
    }
  }
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
