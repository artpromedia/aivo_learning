#!/usr/bin/env node
/**
 * D00 lesson coverage register: grade (K-12) x canonical domain (16) cells,
 * keeping three facts separate per cell:
 *   intended   — product capability metadata (@aivo/content-pack), NOT proof
 *   authored   — registered lesson-shell templates whose grade span covers it
 *   serving    — @aivo/serving-coverage matrix state for the model path
 *   measured   — the committed BX05 prepare measurement
 *                (docs/release/coverage-matrix.json, learning-svc
 *                coverage:matrix): what a real prepare served per tutor x
 *                learner grade in record and enforce mode
 * plus per-platform journey evidence, which a static generator can never
 * supply (always NOT_EXECUTED here; executed results are attached per
 * candidate SHA by the release evidence pipeline, never copied forward).
 *
 *   node scripts/release/lesson-coverage-report.mjs           print summary
 *   node scripts/release/lesson-coverage-report.mjs --write   update docs
 *   node scripts/release/lesson-coverage-report.mjs --check   exit 1 on drift
 *
 * Requires built packages (pnpm --filter @aivo/lesson-shell... build).
 */
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(import.meta.url);

export const GRADES = ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
export const PLATFORMS = ["web", "ios", "android"];

/** Canonical domain -> serving-matrix subject key. Unmapped keys read the pool default. */
export const SERVING_SUBJECT_KEY = {
  math: "math",
  reading: "reading",
  writing: "writing",
  science: "science",
  "social-studies": "social_studies",
  coding: "coding",
  speech: "speech",
  social: "sel",
  geography: "geography",
  music: "music",
  "physical-education": "pe",
  "world-languages": "languages",
  engineering: "stem",
  "executive-function": "executive_function",
  life: "life_skills",
  art: "creative",
};

const gradeIndex = (g) => (g === "K" ? 0 : Number(g));

/** "K-2" | "3" | "3-5" | "K-8" | "9-12" | "K-12" -> grade indices, or [] when unparseable. */
export function gradesInSpan(span) {
  if (typeof span !== "string") return [];
  const m = /^\s*(K|\d{1,2})\s*(?:-\s*(K|\d{1,2}))?\s*$/i.exec(span);
  if (!m) return [];
  const lo = gradeIndex(m[1].toUpperCase());
  const hi = gradeIndex((m[2] ?? m[1]).toUpperCase());
  if (!(lo >= 0 && hi <= 12 && lo <= hi)) return [];
  return GRADES.filter((g) => gradeIndex(g) >= lo && gradeIndex(g) <= hi);
}

/**
 * Domain a registered template teaches. Single-domain tutors map directly;
 * the dual-domain tutors (sage reading/writing, compass executive
 * function/life) are split by the graph skill ids the template declares, so
 * a reading lesson never counts as writing coverage (or vice versa).
 */
export function templateDomains(template, capabilities) {
  const subjects = capabilities.filter((c) => c.tutor === template.tutorSlug).map((c) => c.subject);
  if (subjects.length <= 1) return subjects;
  const ids = (template.graphSkillIds ?? []).join(" ");
  if (template.tutorSlug === "sage") {
    const writing = /\.W\.|\.L\.|writing/i.test(ids);
    const reading = /\.R[LIF]\.|reading|\.ela\.listen/i.test(ids);
    return [...(reading ? ["reading"] : []), ...(writing ? ["writing"] : [])];
  }
  if (template.tutorSlug === "compass") {
    const life = /(^|[\s.])life[.-]/i.test(ids);
    const ef = /executive-function/i.test(ids);
    return [...(ef ? ["executive-function"] : []), ...(life ? ["life"] : [])];
  }
  return [];
}

const contentHash = (template) =>
  "sha256:" + createHash("sha256").update(JSON.stringify(template.lesson)).digest("hex").slice(0, 16);

export function buildLessonCoverage({ templates, capabilities, coverageCellFor, matrixVersion, measured = null }) {
  const subjectTemplates = templates.filter((t) => t.tutorSlug !== "homework");
  const unattributed = [];
  const byCell = new Map();
  for (const t of subjectTemplates) {
    const domains = templateDomains(t, capabilities);
    const grades = gradesInSpan(t.gradeBand);
    if (!domains.length || !grades.length) unattributed.push({ id: t.id, tutor: t.tutorSlug, gradeBand: t.gradeBand ?? null });
    for (const d of domains) for (const g of grades) {
      const key = `${g}|${d}`;
      if (!byCell.has(key)) byCell.set(key, []);
      byCell.get(key).push({
        templateId: t.id,
        version: t.version,
        gradeBand: t.gradeBand,
        objectiveIds: [...(t.graphSkillIds ?? [])],
        contentHash: contentHash(t),
      });
    }
  }

  const cells = [];
  for (const cap of capabilities) {
    const intendedGrades = new Set(cap.gradeBands.flatMap(gradesInSpan));
    for (const grade of GRADES) {
      const authored = byCell.get(`${grade}|${cap.subject}`) ?? [];
      const serving = coverageCellFor({
        pool: "aivo-tutor",
        subjectKey: SERVING_SUBJECT_KEY[cap.subject] ?? null,
        targetGrade: grade,
        language: "en",
        modality: "text",
        jurisdiction: "US",
        curriculum: "us-ccss",
      });
      cells.push({
        grade,
        domain: cap.subject,
        tutor: cap.tutor,
        intended: { advertised: intendedGrades.has(grade), productReadiness: cap.readiness, note: "capability metadata, not a qualification result" },
        authored: { count: authored.length, templates: authored },
        serving: { state: serving.cellState, effective: serving.modalityState === "unsupported" ? "unsupported" : serving.cellState, cellRef: serving.cellRef, matrixVersion },
        // An authored in-band template makes a cell a learning-case CANDIDATE
        // only; a cell with none is an expected-unavailable negative case and
        // never counts as a successful learning case.
        measuredPrepare: measured
          ? { record: measured.record?.[cap.tutor]?.[grade] ?? null, enforce: measured.enforce?.[cap.tutor]?.[grade] ?? null, scope: "tutor" }
          : null,
        caseKind: authored.length ? "learning_candidate" : "expected_unavailable",
        journey: Object.fromEntries(PLATFORMS.map((p) => [p, { status: "NOT_EXECUTED", completionId: null, reviewResult: null }])),
      });
    }
  }

  const count = (pred) => cells.filter(pred).length;
  const byDomain = capabilities.map((cap) => {
    const rows = cells.filter((c) => c.domain === cap.subject);
    return {
      domain: cap.subject,
      tutor: cap.tutor,
      gradesWithAuthored: rows.filter((c) => c.authored.count).map((c) => c.grade),
      gradesMissing: rows.filter((c) => !c.authored.count).map((c) => c.grade),
    };
  });
  return {
    schema: "aivo.lesson-coverage-register/v1",
    launchDecision: "HOLD",
    authority: "Static source inventory. Not content qualification, model qualification, executed journey, device, accessibility or release evidence.",
    dimensions: { grades: GRADES, domains: capabilities.map((c) => c.subject), platforms: PLATFORMS, language: "en", curriculum: "us-ccss" },
    totals: {
      cellsPerPlatform: cells.length,
      cellsAllPlatforms: cells.length * PLATFORMS.length,
      registeredSubjectTemplates: subjectTemplates.length,
      cellsWithAuthoredTemplate: count((c) => c.authored.count > 0),
      cellsExpectedUnavailable: count((c) => c.caseKind === "expected_unavailable"),
      servingSupported: count((c) => c.serving.effective === "supported"),
      servingEvaluatedLimited: count((c) => c.serving.effective === "evaluated-limited"),
      servingUnsupported: count((c) => c.serving.effective === "unsupported"),
      measuredEnforceObjectiveBound: count((c) => c.measuredPrepare?.enforce === "S"),
      measuredEnforceRefused: count((c) => c.measuredPrepare?.enforce === "E"),
      journeysExecuted: 0,
    },
    measuredSource: measured ? { path: "docs/release/coverage-matrix.json", policy: measured.policy, legend: "S objective-bound serve, P in-band unbound serve, E typed refusal, O off-band serve, U failure; tutor-level, so dual-domain tutors share one measurement" } : null,
    unattributedTemplates: unattributed,
    byDomain,
    cells,
  };
}

export function renderMarkdown(report) {
  const t = report.totals;
  const lines = [
    "# Lesson coverage register (K-12 x 16 domains)",
    "",
    "Generated by `node scripts/release/lesson-coverage-report.mjs --write`. Do not edit by hand.",
    "",
    `Launch decision: **${report.launchDecision}**. ${report.authority}`,
    "",
    "Intended capability, authored inventory and serving qualification are separate columns; none of them is executed-journey evidence. Every platform journey column is `NOT_EXECUTED` in this static register.",
    "",
    "## Totals",
    "",
    "| Measure | Value |",
    "|---|---|",
    `| Grade x domain cells per platform | ${t.cellsPerPlatform} |`,
    `| Cells across web/iOS/Android | ${t.cellsAllPlatforms} |`,
    `| Registered subject templates (excl. homework) | ${t.registeredSubjectTemplates} |`,
    `| Cells with at least one authored in-span template | ${t.cellsWithAuthoredTemplate} |`,
    `| Cells that are expected-unavailable (no authored template) | ${t.cellsExpectedUnavailable} |`,
    `| Serving cells supported / evaluated-limited / unsupported | ${t.servingSupported} / ${t.servingEvaluatedLimited} / ${t.servingUnsupported} |`,
    `| Cells whose measured enforce-mode prepare is objective-bound (S) / refused (E) | ${t.measuredEnforceObjectiveBound} / ${t.measuredEnforceRefused} |`,
    `| Executed journeys recorded here | ${t.journeysExecuted} |`,
    "",
    "## Authored grade coverage by domain",
    "",
    "Legend: `A` authored template registered for the grade, `·` none (expected-unavailable). Serving: `L` evaluated-limited, `-` unsupported, `S` supported.",
    "",
    `| Domain (tutor) | ${GRADES.join(" | ")} |`,
    `|---|${GRADES.map(() => "---").join("|")}|`,
  ];
  for (const d of report.dimensions.domains) {
    const rows = report.cells.filter((c) => c.domain === d);
    const mark = (c) => (c.authored.count ? "A" : "·") + ({ supported: "S", "evaluated-limited": "L", unsupported: "-" }[c.serving.effective] ?? "?");
    lines.push(`| ${d} (${rows[0].tutor}) | ${rows.map(mark).join(" | ")} |`);
  }
  if (report.measuredSource) {
    lines.push(
      "",
      "## Measured prepare (record / enforce) by domain",
      "",
      `Source: \`${report.measuredSource.path}\` (${report.measuredSource.policy}). ${report.measuredSource.legend}.`,
      "",
      `| Domain (tutor) | ${GRADES.join(" | ")} |`,
      `|---|${GRADES.map(() => "---").join("|")}|`,
    );
    for (const d of report.dimensions.domains) {
      const rows = report.cells.filter((c) => c.domain === d);
      lines.push(`| ${d} (${rows[0].tutor}) | ${rows.map((c) => `${c.measuredPrepare?.record ?? "?"}/${c.measuredPrepare?.enforce ?? "?"}`).join(" | ")} |`);
    }
  }
  lines.push("", "## Content-owner backlog (cells with no authored template)", "");
  for (const d of report.byDomain) {
    lines.push(`- **${d.domain}** (${d.tutor}): missing ${d.gradesMissing.length ? d.gradesMissing.join(", ") : "none"}${d.gradesWithAuthored.length ? `; authored ${d.gradesWithAuthored.join(", ")}` : ""}`);
  }
  if (report.unattributedTemplates.length) {
    lines.push("", "## Templates that could not be attributed to a domain/grade", "");
    for (const u of report.unattributedTemplates) lines.push(`- \`${u.id}\` (${u.tutor}, gradeBand ${u.gradeBand ?? "none"})`);
  }
  lines.push(
    "",
    "## Proposed release scope",
    "",
    "No cell is releasable on this register alone: zero serving cells are supported and no exact-candidate journey is recorded. A cell may enter a release scope only when it has (1) an authored or qualified generated sequence, (2) a serving decision that permits traffic where a model path is used, and (3) executed web/iOS/Android entry-to-review evidence for the candidate SHA.",
    "",
  );
  return lines.join("\n");
}

export function loadInputs() {
  const ls = require(resolve(ROOT, "packages/lesson-shell/dist/index.js"));
  const cp = require(resolve(ROOT, "packages/content-pack/dist/domain-capabilities.js"));
  const sc = require(resolve(ROOT, "packages/serving-coverage/dist/index.js"));
  return {
    templates: ls.getAllTemplates(),
    capabilities: cp.DOMAIN_EXPERIENCE_CAPABILITIES,
    coverageCellFor: sc.coverageCellFor,
    matrixVersion: sc.COVERAGE_MATRIX.version,
    measured: JSON.parse(readFileSync(resolve(ROOT, "docs/release/coverage-matrix.json"), "utf8")),
  };
}

const JSON_OUT = resolve(ROOT, "docs/release/lesson-coverage-register.json");
const MD_OUT = resolve(ROOT, "docs/release/lesson-coverage-register.md");

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = buildLessonCoverage(loadInputs());
  const json = JSON.stringify(report, null, 2) + "\n";
  const md = renderMarkdown(report);
  if (process.argv.includes("--write")) {
    writeFileSync(JSON_OUT, json);
    writeFileSync(MD_OUT, md);
  } else if (process.argv.includes("--check")) {
    const stale = [[JSON_OUT, json], [MD_OUT, md]].filter(([p, body]) => !existsSync(p) || readFileSync(p, "utf8") !== body);
    if (stale.length) {
      console.error(`lesson coverage register is stale: ${stale.map(([p]) => p).join(", ")} — run with --write`);
      process.exit(1);
    }
  }
  console.log(JSON.stringify(report.totals, null, 2));
  if (report.unattributedTemplates.length) console.log("unattributed:", report.unattributedTemplates);
}
