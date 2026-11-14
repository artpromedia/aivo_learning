/**
 * Regenerate `docs/backend-prek12-adaptive-2026-11-08/runtime-band-matrix.{json,md}`
 * from the live tutor registry and the seeded content-pack registry.
 *
 * The matrix is ONE layer of the coverage record: per tutor × declared
 * grade, the `coverageMatrix` status and the pack the real band-tier
 * resolver (`resolvePlanContentPacks`, drafts denied) serves first. It says
 * nothing about item banks, scoring, renderers or qualification.
 *
 *   pnpm --filter @aivo/tutor-svc exec tsx scripts/runtime-band-matrix.ts [--check]
 *
 * `--check` fails when the committed files are stale (the `generatedAt`
 * stamp is ignored for the comparison).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { getPedagogyPack } from "../src/agent/pedagogy/registry.js";
import { TUTOR_REGISTRY } from "../src/modes/registry.js";
import { resolvePlanContentPacks } from "../src/routes/learningPlan.js";

const OUT = new URL("../../../docs/backend-prek12-adaptive-2026-11-08/runtime-band-matrix", import.meta.url);
const GRADES = ["PRE_K", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"] as const;
const DENY = { AIVO_DRAFT_TUTOR_CONTENT: "deny" } as const;

interface Row {
  tutor: string;
  subjects: string[];
  grade: string;
  coverageStatus: string;
  runtimeServable: boolean;
  contentBinding: "exact_pack" | "band_group_pack" | "starter_only" | "none";
  servingPackId: string | null;
  servingPackBand: string | null;
  servingPackSubject: string | null;
  activities: number;
  agentPedagogyPack: boolean;
}

const rows: Row[] = [];
for (const [tutor, def] of Object.entries(TUTOR_REGISTRY)) {
  for (const grade of def.gradeBands) {
    const candidates = resolvePlanContentPacks(tutor, undefined, grade, DENY);
    const lead = candidates[0];
    const coverageStatus = def.coverageMatrix?.[grade] ?? "undeclared";
    let contentBinding: Row["contentBinding"] = "none";
    if (lead) {
      if (lead.source === "starter") contentBinding = "starter_only";
      else contentBinding = lead.pack.gradeBand === grade ? "exact_pack" : "band_group_pack";
    }
    rows.push({
      tutor,
      subjects: [...def.subjects],
      grade,
      coverageStatus,
      runtimeServable: coverageStatus === "authored" && lead !== undefined,
      contentBinding,
      servingPackId: lead ? `${lead.pack.id}@${lead.pack.version}` : null,
      servingPackBand: lead ? lead.pack.gradeBand : null,
      servingPackSubject: lead ? lead.pack.subject : null,
      activities: lead ? lead.pack.activities.length : 0,
      agentPedagogyPack: getPedagogyPack(tutor) !== undefined,
    });
  }
}

const json = {
  generatedAt: new Date().toISOString(),
  baseline: "0d6c415fefcb36e942820a3bead9b417a45dda72",
  layer:
    "tutor-svc runtime content binding only: coverageMatrix status + the seeded/starter pack the band-tier resolver (exact -> band group -> starter) serves. Not item-bank, scoring, renderer or qualification coverage.",
  rows,
};

const cov = (s: string) => (s === "authored" ? "A" : s === "scaffold" ? "s" : "–");
const bind = (b: Row["contentBinding"]) => (b === "exact_pack" ? "E" : b === "band_group_pack" ? "G" : b === "starter_only" ? "S" : "–");
const L: string[] = [];
L.push("# Runtime band binding matrix (tutor-svc)", "");
L.push(
  "Layer: tutor `coverageMatrix` status + the content pack the band-tier resolver (exact → band group → starter) serves for that exact grade. This is ONE layer of the coverage record (runtime content binding). It says nothing about item banks, scoring, renderers, next-step planning or qualification — those layers are reported separately (see README). Generated from the registry by `services/tutor-svc/scripts/runtime-band-matrix.ts`; do not hand-edit.",
  "",
);
L.push(
  "Cell = coverage/binding. Coverage: A = authored, s = scaffold (never served in production), – = not declared. Binding: E = exact-band authored pack, G = band-group authored pack, S = starter only, – = none.",
  "",
);
L.push(`| Tutor (subjects) | ${GRADES.join(" | ")} |`);
L.push(`|---|${GRADES.map(() => "---").join("|")}|`);
for (const [tutor, def] of Object.entries(TUTOR_REGISTRY)) {
  const cells = GRADES.map((g) => {
    const row = rows.find((r) => r.tutor === tutor && r.grade === g);
    return row ? `${cov(row.coverageStatus)}/${bind(row.contentBinding)}` : "–/–";
  });
  L.push(`| ${tutor} (${def.subjects.join(", ")}) | ${cells.join(" | ")} |`);
}
L.push("", "## Exact-grade packs vs band-group packs", "", "| Tutor | exact-band packs | band-group only | starter only | none |", "|---|---|---|---|---|");
for (const tutor of Object.keys(TUTOR_REGISTRY)) {
  const of = (b: Row["contentBinding"]) =>
    rows
      .filter((r) => r.tutor === tutor && r.contentBinding === b && (GRADES as readonly string[]).includes(r.grade))
      .map((r) => r.grade)
      .join(" ") || "–";
  L.push(`| ${tutor} | ${of("exact_pack")} | ${of("band_group_pack")} | ${of("starter_only")} | ${of("none")} |`);
}
L.push("", "## Honest readings", "");
L.push(
  "- PRE_K is `scaffold` for every tutor and stays so. Every tutor now binds an exact PRE_K-labelled pack (K12-5 B09: 13 new `*-prek-fall-2026` packs beside Nova's `math-prek-fall-2026` and Echo's `speech-early-fall-2026`), but the `k12w5-prek-*` graphs are draft (not servable), the bank has no PreK items and no PreK observation protocol exists. The agent planner refuses PRE_K with `band_not_authored`, and the legacy plan route skips scaffold-band packs when no planning band is known; both plan PreK content only in a scaffold-preview environment (`AIVO_ALLOW_SCAFFOLD_CONTENT=true`), never in production. A PreK learner is no longer handed a K pack by band-group fallback in preview, and in production is refused honestly rather than served K content as PreK.",
);
L.push(
  "- Compass `executive_function`: the 6–8 band resolves through `life-skills-6-plus` (subject life_skills) ahead of `executive-function-6-8-fall-2026`; tutor-level coverage still conceals which subject's pack leads (B08). At PRE_K Compass binds `life-skills-prek-fall-2026` first and `executive-function-prek-fall-2026` second, one per PreK graph subject.",
);
L.push(
  "- A `G` cell means a grade-4 learner is served the 3–5 pack: acceptable by design (packs are authored per band group), but exact-grade OBJECTIVE coverage must be read from the K12 universe report, not from this matrix.",
);
L.push(
  "- Band binding ≠ instruction quality or assessment: an `E`/`G` pack may still lack a full teach → example → guided → independent → check loop for a given objective; the agent planner refuses (`no_usable_content`) rather than pad, and the open response reports that honestly (`planReadiness`). For the PRE_K packs the loop is bound for three skills per pack (`docs/curriculum/k12-5/objective-depth-ledger.md`: 42 PreK entries `loop_bound`), never for the whole graph.",
);
const md = L.join("\n") + "\n";

const stripStamp = (s: string) => s.replace(/"generatedAt": "[^"]+"/, '"generatedAt": ""');
if (process.argv.includes("--check")) {
  const jsonText = JSON.stringify(json, null, 2) + "\n";
  const currentJson = readFileSync(new URL(`${OUT.href}.json`), "utf8");
  const currentMd = readFileSync(new URL(`${OUT.href}.md`), "utf8");
  if (stripStamp(currentJson) !== stripStamp(jsonText) || currentMd !== md) {
    throw new Error("runtime-band-matrix is stale. Regenerate it with services/tutor-svc/scripts/runtime-band-matrix.ts");
  }
  console.log(`✓ runtime-band-matrix fresh (${rows.length} rows)`);
} else {
  writeFileSync(new URL(`${OUT.href}.json`), JSON.stringify(json, null, 2) + "\n");
  writeFileSync(new URL(`${OUT.href}.md`), md);
  console.log(`wrote runtime-band-matrix.{json,md}: ${rows.length} rows; PRE_K exact-bound tutors = ${rows.filter((r) => r.grade === "PRE_K" && r.contentBinding === "exact_pack").length}`);
}
