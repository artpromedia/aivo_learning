/**
 * Emit the K12-4 seeded coverage ledger from the live registries.
 * Run with the tutor service's tsx after building its workspace dependencies.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { getSeededPack } from "@aivo/content-pack";
import { SERVING_GRAPHS } from "@aivo/skill-graphs";
import {
  GRADE_BAND_GROUPS,
  gradeBandGroupOf,
  normalizeExtendedGradeBand,
} from "../../scoring/dist/index.js";
import { STARTER_CONTENT_PACKS } from "../../../services/tutor-svc/src/content-packs/index.ts";
import { TUTOR_REGISTRY } from "../../../services/tutor-svc/src/modes/registry.ts";

const outputDir = new URL("../../../docs/curriculum/k12-4/", import.meta.url);
const output = new URL("coverage-ledger.json", outputDir);

function groupOf(gradeBand) {
  const normalized = normalizeExtendedGradeBand(gradeBand ?? null);
  return normalized ? gradeBandGroupOf(normalized) : null;
}

function coverageForGrade(gradeBand, defaults, starter) {
  const group = groupOf(gradeBand);
  // D02 prefers an exact grade before the other packs in the group.
  const exact = defaults.filter((pack) => pack.gradeBand === gradeBand);
  const inGroup = defaults.filter(
    (pack) => pack.gradeBand !== gradeBand && groupOf(pack.gradeBand) === group,
  );
  return {
    gradeBand,
    packIds: [...exact, ...inGroup].map((pack) => pack.id),
    starterPackIds: starter && groupOf(starter.gradeBand) === group ? [starter.id] : [],
  };
}

function sliceStatus(grades) {
  if (grades.length === 0) return "missing";
  if (grades.every((grade) => grade.packIds.length > 0)) return "covered";
  if (grades.every((grade) => grade.packIds.length > 0 || grade.starterPackIds.length > 0)) {
    return "starter_only";
  }
  return "missing";
}

const slices = Object.entries(TUTOR_REGISTRY).flatMap(([tutorKey, tutor]) => {
  const defaults = tutor.defaultContentPackRefs.map((id) => getSeededPack(id)).filter(Boolean);
  const starter = STARTER_CONTENT_PACKS[tutorKey];
  return GRADE_BAND_GROUPS.map((bandGroup) => {
    const grades = tutor.gradeBands
      .filter((gradeBand) => groupOf(gradeBand) === bandGroup)
      .map((gradeBand) => coverageForGrade(gradeBand, defaults, starter));
    const status = sliceStatus(grades);
    // A graph header can span gaps between skills. Find same-subject skill
    // nodes in this group so the ledger lists viable authoring candidates.
    const candidates = status === "covered" ? [] : SERVING_GRAPHS.filter(
      (graph) =>
        tutor.subjects.includes(graph.subject) &&
        graph.skills.some(
          (skill) => skill.subject === graph.subject && groupOf(skill.gradeBand) === bandGroup,
        ),
    );
    return {
      tutorKey,
      bandGroup,
      status,
      grades,
      skillGraphRefs: candidates.map((graph) => graph.id).sort(),
      graphFirstSubjects: status === "covered" ? [] : tutor.subjects.filter(
        (subject) => !candidates.some((graph) => graph.subject === subject),
      ),
    };
  });
});

const json = JSON.stringify({ schemaVersion: 1, slices }, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8") !== json) {
    throw new Error("K12-4 coverage ledger is stale. Regenerate it with coverage-matrix.mjs.");
  }
} else {
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(output, json);
}
