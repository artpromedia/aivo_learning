#!/usr/bin/env node
/**
 * K12-7 high-school mathematics course inventory (open item A7).
 *
 * Joins the 216 high-school mathematics universe entries from
 * `packages/skill-graphs/data/k12-universe/math.json` (192 CCSS-HS band
 * standards flagged `hs_band_scope_sequence_pending` plus 24 AIVO-scope
 * elective entries across AP Statistics and Calculus) with the pinned
 * CCSS Mathematics Appendix A source record (or labelled failure fixture
 * when official retrieval is blocked) and release row `seq.hs.math.course-spine`.
 *
 * Records, per objective:
 *   - pathway course (Traditional / Integrated)
 *   - unit
 *   - split status (whole standard vs split across courses/units)
 *   - (+) advanced standard status
 *   - Appendix A page or table reference
 *
 * Marks the artifact `draft_pending_review` and keeps release row
 * `seq.hs.math.course-spine` blocked until units, entry/exit evidence,
 * and human curriculum review exist.
 *
 *   node scripts/curriculum/k12-7-hs-math-course-inventory.mjs            write
 *   node scripts/curriculum/k12-7-hs-math-course-inventory.mjs --check    exit 1 on drift
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const MATH_UNIVERSE_PATH = join(REPO_ROOT, "packages/skill-graphs/data/k12-universe/math.json");
const RELEASE_SCOPE_PATH = join(REPO_ROOT, "docs/release/adaptive-learning-scope-matrix.json");
const DEFAULT_FIXTURE_PATH = join(
  REPO_ROOT,
  "docs/curriculum/k12-7/fixtures/ccss-math-appendix-a-fixture.json",
);
const OUT_DIR = join(REPO_ROOT, "docs/curriculum/k12-7");
const OUT_JSON = join(OUT_DIR, "hs-math-course-inventory.json");
const OUT_MD = join(OUT_DIR, "hs-math-course-inventory.md");

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

function parseAssignment(entry, rawMapping) {
  if (!rawMapping || typeof rawMapping !== "object") {
    return {
      course: null,
      unit: null,
      split: null,
      reference: null,
    };
  }
  return {
    course: rawMapping.course ?? null,
    unit: rawMapping.unit ?? null,
    split: rawMapping.split ?? null,
    reference: rawMapping.reference ?? null,
  };
}

export function buildHsMathCourseInventory({ mathUniverse, appendixASource, releaseScope }) {
  const hsEntries = (mathUniverse.entries ?? []).filter(
    (e) =>
      e.grade !== "ADULT" &&
      ((e.flags ?? []).includes("hs_band_scope_sequence_pending") ||
        Number(e.grade) >= 9),
  );

  const mappings = appendixASource?.mappings ?? {};
  const retrieved = Boolean(appendixASource?.retrieved);
  const scopeRow =
    (releaseScope?.rows ?? []).find((r) => r.id === "seq.hs.math.course-spine") ??
    null;

  const objectives = hsEntries
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((entry) => {
      const isCcssBand = (entry.flags ?? []).includes(
        "hs_band_scope_sequence_pending",
      );
      const code = entry.source?.code ?? null;
      const mapped = code && mappings[code] ? mappings[code] : null;
      const plusStatus = mapped && typeof mapped.plus === "boolean"
        ? mapped.plus
        : null;

      if (!isCcssBand) {
        return {
          id: entry.id,
          code,
          subDomain: entry.subDomain,
          anchorGrade: String(entry.grade),
          framework: entry.source?.aivoScope ? "AIVO" : (entry.source?.framework ?? null),
          descriptor: entry.descriptor,
          classification: "aivo_elective_scope",
          plusStatus: null,
          traditional: {
            course: entry.subDomain === "ap-statistics" ? "AP Statistics" : entry.subDomain === "calculus" ? "Calculus" : null,
            unit: null,
            split: null,
            reference: null,
          },
          integrated: {
            course: entry.subDomain === "ap-statistics" ? "AP Statistics" : entry.subDomain === "calculus" ? "Calculus" : null,
            unit: null,
            split: null,
            reference: null,
          },
          assignmentState: "aivo_scope_units_pending_review",
        };
      }

      if (!mapped) {
        return {
          id: entry.id,
          code,
          subDomain: entry.subDomain,
          anchorGrade: String(entry.grade),
          framework: entry.source?.framework ?? "CCSS-M",
          descriptor: entry.descriptor,
          classification: "ccss_hs_band",
          plusStatus,
          traditional: parseAssignment(entry, null),
          integrated: parseAssignment(entry, null),
          assignmentState: retrieved
            ? "unmapped_in_source"
            : "source_retrieval_blocked",
        };
      }

      return {
        id: entry.id,
        code,
        subDomain: entry.subDomain,
        anchorGrade: String(entry.grade),
        framework: entry.source?.framework ?? "CCSS-M",
        descriptor: entry.descriptor,
        classification: "ccss_hs_band",
        plusStatus,
        traditional: parseAssignment(entry, mapped.traditional),
        integrated: parseAssignment(entry, mapped.integrated),
        assignmentState: "mapped_draft_pending_review",
      };
    });

  const ccssBandCount = objectives.filter(
    (o) => o.classification === "ccss_hs_band",
  ).length;
  const aivoElectiveCount = objectives.filter(
    (o) => o.classification === "aivo_elective_scope",
  ).length;
  const mappedCount = objectives.filter(
    (o) => o.assignmentState === "mapped_draft_pending_review",
  ).length;
  const blockedCount = objectives.filter(
    (o) => o.assignmentState === "source_retrieval_blocked",
  ).length;

  const bySubDomain = {};
  for (const o of objectives) {
    bySubDomain[o.subDomain] = (bySubDomain[o.subDomain] ?? 0) + 1;
  }

  return {
    kind: "aivo.k12-7-hs-math-course-inventory/1",
    status: "draft_pending_review",
    note:
      "Generated by scripts/curriculum/k12-7-hs-math-course-inventory.mjs — do not hand-edit. " +
      "Marks every HS math assignment draft_pending_review until official Appendix A retrieval and curriculum-math review complete.",
    releaseRow: {
      id: "seq.hs.math.course-spine",
      status: scopeRow?.status ?? "blocked",
      reason:
        scopeRow?.blocked?.missingDependency ??
        "Stays blocked until Appendix A source retrieval, units, entry/exit evidence, and human curriculum review exist.",
    },
    source: {
      framework: appendixASource?.framework ?? "CCSS-Math-Appendix-A",
      title:
        appendixASource?.title ??
        "Common Core State Standards for Mathematics — Appendix A",
      authority: appendixASource?.authority ?? {
        jurisdiction: "US",
        framework: "CCSS-M",
        publisher: "Common Core State Standards Initiative",
        officialPortalUrl: "https://www.thecorestandards.org/Math/",
      },
      retrieved,
      fixtureLabel: appendixASource?.fixtureLabel ?? null,
      retrievalAttempt: appendixASource?.retrievalAttempt ?? null,
    },
    totals: {
      objectives: objectives.length,
      ccssHsBand: ccssBandCount,
      aivoElectiveScope: aivoElectiveCount,
      mappedDraftPendingReview: mappedCount,
      sourceRetrievalBlocked: blockedCount,
      bySubDomain,
    },
    objectives,
  };
}

export function renderHsMathCourseInventoryMarkdown(doc) {
  const lines = [
    "# K12-7 · High-school mathematics course inventory (A7)",
    "",
    `- **Inventory status:** \`${doc.status}\``,
    `- **Release row:** \`${doc.releaseRow.id}\` → **${doc.releaseRow.status}** (${doc.releaseRow.reason})`,
    `- **Official source:** ${doc.source.title}`,
    `- **Retrieved from official publisher:** \`${String(doc.source.retrieved)}\`${doc.source.fixtureLabel ? ` (fixture: \`${doc.source.fixtureLabel}\`)` : ""}`,
    `- **Totals:** ${doc.totals.objectives} high-school math objectives (${doc.totals.ccssHsBand} CCSS-HS band standards; ${doc.totals.aivoElectiveScope} AIVO elective entries across AP Statistics & Calculus; ${doc.totals.mappedDraftPendingReview} mapped draft; ${doc.totals.sourceRetrievalBlocked} awaiting official source retrieval)`,
    "",
  ];

  if (!doc.source.retrieved && doc.source.retrievalAttempt) {
    lines.push("## Official source retrieval failure record", "");
    lines.push(
      `Attempted at \`${doc.source.retrievalAttempt.attemptedAt}\` using \`${doc.source.retrievalAttempt.client}\`. No mirror or third-party substitute was used.`,
      "",
      "| URL probed | Status | Result |",
      "|---|---|---|",
    );
    for (const p of doc.source.retrievalAttempt.probes ?? []) {
      const target = p.redirectTarget ? ` -> ${p.redirectTarget} (${p.redirectStatus})` : "";
      lines.push(`| \`${p.url}\` | \`${p.status}\`${target} | ${p.detail} |`);
    }
    lines.push("");
  }

  lines.push("## Sub-domain breakdown", "");
  lines.push("| Sub-domain | Objectives |", "|---|---:|");
  for (const [sub, count] of Object.entries(doc.totals.bySubDomain).sort(([a], [b]) => a.localeCompare(b))) {
    lines.push(`| \`${sub}\` | ${count} |`);
  }
  lines.push("");

  lines.push("## Objective inventory (`draft_pending_review`)", "");
  lines.push(
    "| Universe ID | Code | Sub-domain | (+) Status | Traditional course / unit | Integrated course / unit | Split | Reference | State |",
    "|---|---|---|---|---|---|---|---|---|",
  );
  for (const o of doc.objectives) {
    const plus = o.plusStatus === null ? "—" : o.plusStatus ? "(+)" : "core";
    const trad = o.traditional.course
      ? `${o.traditional.course}${o.traditional.unit ? ` · ${o.traditional.unit}` : ""}`
      : "—";
    const integ = o.integrated.course
      ? `${o.integrated.course}${o.integrated.unit ? ` · ${o.integrated.unit}` : ""}`
      : "—";
    const split = o.traditional.split ?? o.integrated.split ?? "—";
    const ref = o.traditional.reference ?? o.integrated.reference ?? "—";
    lines.push(
      `| \`${o.id}\` | \`${o.code ?? "AIVO"}\` | \`${o.subDomain}\` | ${plus} | ${trad} | ${integ} | ${split} | ${ref} | \`${o.assignmentState}\` |`,
    );
  }
  lines.push("");
  return `${lines.join("\n")}\n`;
}

function main() {
  const args = new Set(process.argv.slice(2));
  const check = args.has("--check");
  const sourceIdx = process.argv.indexOf("--source");
  const sourcePath = sourceIdx >= 0 ? resolve(process.argv[sourceIdx + 1]) : DEFAULT_FIXTURE_PATH;

  const doc = buildHsMathCourseInventory({
    mathUniverse: readJson(MATH_UNIVERSE_PATH),
    appendixASource: readJson(sourcePath),
    releaseScope: existsSync(RELEASE_SCOPE_PATH) ? readJson(RELEASE_SCOPE_PATH) : null,
  });
  const jsonText = `${JSON.stringify(doc, null, 2)}\n`;
  const mdText = renderHsMathCourseInventoryMarkdown(doc);

  if (check) {
    for (const [path, expected] of [[OUT_JSON, jsonText], [OUT_MD, mdText]]) {
      if (!existsSync(path) || readFileSync(path, "utf8") !== expected) {
        console.error(`FAIL hs-math-course-inventory drift: ${path}`);
        process.exit(1);
      }
    }
    console.log(`PASS hs-math-course-inventory (${doc.totals.objectives} objectives, status=${doc.status}, releaseRow=${doc.releaseRow.id}:${doc.releaseRow.status})`);
    return;
  }

  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(OUT_JSON, jsonText, "utf8");
  writeFileSync(OUT_MD, mdText, "utf8");
  console.log(`WROTE ${OUT_JSON} and ${OUT_MD} (${doc.totals.objectives} objectives)`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
