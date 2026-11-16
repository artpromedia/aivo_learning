#!/usr/bin/env node
/**
 * K12-7 measurement scope by subject.
 *
 * For each of the 16 curriculum subjects: what CAN be measured today, by
 * which instrument, under which contract the services actually read — and
 * what cannot. It restates nothing: every value is read from the code or data
 * the service uses.
 *
 *   Discovery v1        services/assessment-svc discovery-coverage-blueprint.ts
 *                       (sections, measure, item floors and caps, prerequisite
 *                       depth, which sections gate the start, governed external
 *                       evidence) and the contracts' coverage states
 *   entry checks        services/learning-svc entry-check/policy.ts (policy
 *                       version, constructs, bound, content review status)
 *   Pre-K observation   the four-state ladder (@aivo/skill-graphs) and the
 *                       progression policy version (@aivo/pedagogy)
 *   authored evidence   the v3 item bank and the Pre-K observation bank (slots
 *                       authored) and the v3 review handoff (accepted for
 *                       import) — authoring state, never a measurement
 *
 * The interpretation each instrument supports is stated once, next to the
 * contract that defines it. A subject with no instrument says so: a missing
 * estimate is never filled from the enrolled grade or from another subject.
 *
 *   pnpm --dir services/assessment-svc exec tsx ../../scripts/curriculum/k12-7-measurement-scope.mjs [--check]
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT_DIR = join(REPO_ROOT, "docs/assessment");
const readJson = (p) => JSON.parse(readFileSync(join(REPO_ROOT, p), "utf8"));
const importFrom = (rel) => import(pathToFileURL(join(REPO_ROOT, rel)).href);

/**
 * Supported interpretation per instrument: a short summary of the contract it
 * cites (the contract governs). Kept here, in one place, so a change to what
 * an instrument may be read as is one reviewed edit.
 */
const INTERPRETATION = {
  academic_irt: {
    supports: "a per-section placement estimate with its sufficiency state, for the section's own subjects, inside the grade window the session pinned",
    doesNotSupport: "a statement about any other subject, a diagnosis, growth over time, or mastery of a specific objective",
    contract: "docs/assessment/four-area-discovery/IMPLEMENTATION-CONTRACT.md",
  },
  sel_task: {
    supports: "a task profile for the social-emotional section, at most provisional from learner tasks alone",
    doesNotSupport: "a grade placement, an academic estimate, or a clinical judgement",
    contract: "docs/assessment/four-area-discovery/IMPLEMENTATION-CONTRACT.md",
  },
  communication_measure: {
    supports: "governed therapist evidence standing for the section; there is no learner task and no learner score",
    doesNotSupport: "any judgement of how a learner's speech sounds, or an academic estimate",
    contract: "docs/assessment/four-area-discovery/IMPLEMENTATION-CONTRACT.md",
  },
  entry_check: {
    supports: "per-construct readiness evidence for the first lesson of one concept; provisional while the check's content is pending review",
    doesNotSupport: "a subject placement, a grade change, or mastery",
    contract: "services/learning-svc/src/services/entry-check/policy.ts",
  },
  prek_observation: {
    supports: "the observation ladder per skill; only `independent` is a demonstrated skill, `prompted` and `partner_assisted` inform support, `not_observed` is a state and never a score",
    doesNotSupport: "a score, a grade, or a school-enrollment decision; adult-reported evidence is never relabelled as the learner's independent performance",
    contract: "docs/backend-prek12-adaptive-2026-11-08/contracts-b07-prek-observation.md",
  },
};

export async function buildScope() {
  const blueprintMod = await importFrom("services/assessment-svc/src/services/discovery-coverage-blueprint.ts");
  const contracts = await importFrom("packages/aivo-intelligence-contracts/dist/index.js");
  const entry = await importFrom("services/learning-svc/src/services/entry-check/policy.ts");
  const sg = await importFrom("packages/skill-graphs/dist/index.js");
  const pedagogy = await importFrom("packages/pedagogy/dist/index.js");
  const blueprint = blueprintMod.DISCOVERY_COVERAGE_BLUEPRINT_V1;

  const universeDir = "packages/skill-graphs/data/k12-universe";
  const subjects = readdirSync(join(REPO_ROOT, universeDir)).filter((f) => f.endsWith(".json")).map((f) => readJson(`${universeDir}/${f}`)).filter((d) => Array.isArray(d.entries)).map((d) => d.subject).sort();

  const v3 = readJson("packages/item-bank/data/assessment-bank-v3/bank.json");
  const handoffPath = "packages/item-bank/data/assessment-bank-v3-review/handoff.json";
  const handoff = existsSync(join(REPO_ROOT, handoffPath)) ? readJson(handoffPath) : null;
  const acceptedBySubject = new Map((handoff?.shards ?? []).map((s) => [s.subject, { items: s.items, accepted: s.byDecision?.accepted ?? 0 }]));
  const prekBankDir = "packages/item-bank/data/assessment-bank-prek";
  const prekSubjects = new Set(existsSync(join(REPO_ROOT, prekBankDir)) ? readdirSync(join(REPO_ROOT, prekBankDir)).map((f) => f.replace(/\.json$/, "")) : []);

  // The entry-check registry is keyed by a domain name; the universe subject
  // IS that name for the registered policies (music, science).
  const rows = subjects.map((subject) => {
    const sections = blueprint.sections.filter((s) => s.subjects.includes(subject));
    const domainWide = entry.entryCheckPolicyFor(subject, null);
    const concept = entry.conceptEntryChecksFor(subject);
    const checks = [domainWide, ...concept].filter(Boolean).map((p) => ({
      policy: p.version,
      scope: p.conceptId ? `concept ${p.conceptId}` : "domain-wide",
      bound: p.bound,
      contentReviewStatus: p.contentReviewStatus,
      constructs: p.constructs.map((c) => ({ id: c.constructId, rubric: c.rubricVersion, qualified: c.qualified, ...(c.skillId ? { evidenceFor: c.skillId } : {}) })),
      interpretation: INTERPRETATION.entry_check,
    }));
    const bankItems = acceptedBySubject.get(subject) ?? null;
    return {
      subject,
      discoveryV1: sections.length
        ? sections.map((s) => ({
          section: s.key, measure: s.measure, learnerTasks: s.learnerTasks, minItems: s.minItems, maxItems: s.maxItems,
          prerequisiteDepth: s.prerequisiteDepth, gatesStart: s.gatesStart, externalEvidence: s.externalEvidence,
          interpretation: INTERPRETATION[s.measure],
        }))
        : null,
      discoveryV1Note: sections.length ? null : "outside the Discovery v1 blueprint: no placement estimate exists for this subject, and none is inferred from the enrolled grade or from another subject",
      entryChecks: checks,
      prekObservation: {
        applies: "Pre-K objectives only",
        contract: "prek-observation/1",
        ladder: [...sg.PREK_OBSERVATION_LEVELS],
        transitionPolicy: pedagogy.PROGRESSION_POLICY_VERSION,
        observationBank: prekSubjects.has(subject) || prekSubjects.size === 0 ? "packages/item-bank/data/assessment-bank-prek" : null,
        interpretation: INTERPRETATION.prek_observation,
      },
      adultContribution: sections.some((s) => s.externalEvidence)
        ? sections.filter((s) => s.externalEvidence).map((s) => ({ section: s.key, ...s.externalEvidence }))
        : null,
      authoredItems: bankItems
        ? { bank: v3.bankId, reviewStatus: v3.status, reviewer: v3.reviewer, items: bankItems.items, acceptedForImport: bankItems.accepted, note: "authored evidence slots; an item measures nothing until it is accepted, imported into an approved frozen bank and (for a scale claim) calibrated" }
        : null,
      firstLessonStart: sections.some((s) => s.measure === "academic_irt")
        ? "from the section's placement estimate when it is sufficient or provisional; otherwise on the enrolled grade with the lesson's own prerequisite probe"
        : checks.length
          ? "on the enrolled grade; a registered entry check may precede the first lesson of its concept and stays provisional while its content is pending review"
          : "on the enrolled grade with the lesson's own prerequisite probe; no placement instrument exists for this subject",
    };
  });

  return {
    kind: "aivo.k12-7-measurement-scope/1",
    note: "Generated by scripts/curriculum/k12-7-measurement-scope.mjs — do not hand-edit. Sections, floors, caps, policies, states and review status are read from the contracts the services use. The `interpretation` statements summarise the contract each one cites; where a summary and its contract differ, the contract governs.",
    discovery: {
      blueprint: blueprint.version,
      gradeWindow: blueprint.gradeWindow,
      sectionOrder: blueprint.sections.map((s) => s.key),
      coverageStates: [...contracts.COVERAGE_STATES],
      countedStates: [...contracts.COUNTED_COVERAGE_STATES],
      note: "`provisional` and `sufficient` are distinct states end to end; `insufficient`, `deferred` and a section that was never administered are never reported as a low result.",
    },
    subjects: rows,
    summary: {
      subjects: rows.length,
      withDiscoveryV1Estimate: rows.filter((r) => r.discoveryV1?.some((s) => s.measure === "academic_irt")).map((r) => r.subject),
      withDiscoveryV1NonAcademicSection: rows.filter((r) => r.discoveryV1?.some((s) => s.measure !== "academic_irt")).map((r) => r.subject),
      withEntryCheck: rows.filter((r) => r.entryChecks.length).map((r) => `${r.subject} (${r.entryChecks.map((c) => `${c.policy}: ${c.contentReviewStatus}`).join(", ")})`),
      withNoPlacementInstrument: rows.filter((r) => !r.discoveryV1 && r.entryChecks.length === 0).map((r) => r.subject),
    },
  };
}

function renderMarkdown(doc) {
  const t = (headers, body) => [`| ${headers.join(" | ")} |`, `|${headers.map(() => "---").join("|")}|`, ...body.map((r) => `| ${r.join(" | ")} |`)].join("\n");
  const L = [
    "# K12-7 · What can be measured, by subject",
    "",
    "Generated by `scripts/curriculum/k12-7-measurement-scope.mjs`. Do not edit by hand. Every value is read from the",
    "contract the service uses; this page defines nothing.",
    "",
    `Discovery blueprint \`${doc.discovery.blueprint}\`, grade window ±${doc.discovery.gradeWindow}. Coverage states: ${doc.discovery.coverageStates.map((s) => `\`${s}\``).join(", ")}; only ${doc.discovery.countedStates.map((s) => `\`${s}\``).join(" and ")} count as measured.`,
    "",
    t(["Subject", "Discovery v1", "Entry check", "Adult contribution", "v3 items accepted for import / authored", "First lesson starts"], doc.subjects.map((r) => [
      r.subject,
      r.discoveryV1 ? r.discoveryV1.map((s) => `\`${s.section}\` ${s.measure}${s.learnerTasks ? ` (${s.minItems}–${s.maxItems ?? "engine cap"} items${s.gatesStart ? ", gates start" : ""})` : " (no learner task)"}`).join("<br>") : "none",
      r.entryChecks.length ? r.entryChecks.map((c) => `\`${c.policy}\` ${c.scope}: ${c.contentReviewStatus}`).join("<br>") : "none",
      r.adultContribution ? r.adultContribution.map((a) => `${a.evidenceTypes.join(", ")} (${a.discipline})`).join("<br>") : "none",
      r.authoredItems ? `${r.authoredItems.acceptedForImport} / ${r.authoredItems.items}` : "n/a",
      r.firstLessonStart,
    ])),
    "",
    "Pre-K objectives in every subject are observed on the four-state ladder " + doc.subjects[0].prekObservation.ladder.map((l) => `\`${l}\``).join(" / ") + ` (\`${doc.subjects[0].prekObservation.contract}\`, transition \`${doc.subjects[0].prekObservation.transitionPolicy}\`).`,
    "",
    "## What each instrument supports",
    "",
    t(["Instrument", "Supports", "Does not support", "Contract"], Object.entries(INTERPRETATION).map(([k, v]) => [`\`${k}\``, v.supports, v.doesNotSupport, `\`${v.contract}\``])),
    "",
    `Subjects with no placement instrument: ${doc.summary.withNoPlacementInstrument.join(", ") || "none"}.`,
    "",
  ];
  return L.join("\n");
}

async function main() {
  const doc = await buildScope();
  const files = { "k12-7-measurement-scope.json": `${JSON.stringify(doc, null, 1)}\n`, "k12-7-measurement-scope.md": renderMarkdown(doc) };
  if (process.argv.includes("--check")) {
    const stale = Object.entries(files).filter(([name, body]) => !existsSync(join(OUT_DIR, name)) || readFileSync(join(OUT_DIR, name), "utf8") !== body).map(([name]) => name);
    if (stale.length) { console.error(`k12-7 measurement scope is stale: ${stale.join(", ")}`); process.exit(1); }
    console.log("k12-7 measurement scope fresh.");
    return;
  }
  mkdirSync(OUT_DIR, { recursive: true });
  for (const [name, body] of Object.entries(files)) writeFileSync(join(OUT_DIR, name), body);
  console.log(`measurement scope: ${doc.summary.withDiscoveryV1Estimate.length} subjects with a Discovery v1 estimate, ${doc.summary.withNoPlacementInstrument.length} with no placement instrument`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
