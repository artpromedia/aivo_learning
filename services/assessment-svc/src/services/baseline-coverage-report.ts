/**
 * The baseline coverage report (onboarding decision 5): for PreK, K and 1-12,
 * can the approved production bank measure a baseline, per subject and
 * overall? Rendered by scripts/baseline-coverage-report.ts to stdout and to
 * docs/onboarding/baseline-coverage.md.
 *
 * Which bank: the one the PRODUCTION serving rule picks from the checked-in
 * bank files — `selectServingBankVersion` with prodLike (coverage-monotonic over the
 * frozen, review-approved versions), every file treated as imported and
 * frozen, each file's review state computed the way the importer computes it.
 * A deployed database serves whatever was imported there; the live answer is
 * the internal bank-coverage route, which reads the database's own winner.
 *
 * Every verdict comes from baseline-coverage.ts, i.e. from the readiness
 * validator. Nothing here judges coverage on its own.
 */
import { createHash } from "node:crypto";
import { SUBJECT_THETA_MIN_ITEMS } from "@aivo/adaptive-baseline";
import { compareBankVersions, selectServingBankVersion } from "./assessment-bank-db.js";
import { bankVersionReach } from "./bank-version-reach.js";
import { MIN_ITEMS_IN_WINDOW, MIN_SUBJECTS_IN_WINDOW } from "./baseline-bank-readiness.js";
import { baselineGradeWindow } from "./baseline-grade-window.js";
import {
  BASELINE_COVERAGE_GRADES,
  BASELINE_COVERAGE_VERSION,
  baselineCoverageForGrade,
  type GradeBaselineCoverage,
} from "./baseline-coverage.js";
import { inventoryItemsFromBankJson, type BankJsonFile } from "./bank-inventory.js";
import { DISCOVERY_COVERAGE_BLUEPRINT_V1 } from "./discovery-coverage-blueprint.js";

/** A checked-in bank file as the report reads it. */
export interface CoverageBankFile {
  /** Repo-relative path, for the report only. */
  path: string;
  /** File bytes, or canonical assembled JSON for a sharded bank, for the report hash. */
  raw: string;
}

interface ParsedBankFile extends CoverageBankFile {
  bank: BankJsonFile & { reviewedAt?: string | null; contentReview?: { status?: string } };
  reviewState: "approved" | "pending_review";
  sha256: string;
}

/**
 * The version's review state as the importer computes it
 * (packages/db/scripts/import-assessment-bank.ts `computeReviewState`): an
 * item with its own review block speaks for itself; an item without one
 * inherits the bank-level claim (reviewedAt set and not pending review).
 */
export function bankFileReviewState(bank: {
  reviewedAt?: string | null;
  contentReview?: { status?: string };
  items: Array<{ review?: { status?: string } }>;
}): "approved" | "pending_review" {
  const bankLevelApproved = bank.contentReview?.status !== "pending_human_review" && Boolean(bank.reviewedAt);
  const itemApproved = (i: { review?: { status?: string } }) =>
    i.review ? i.review.status === "approved" : bankLevelApproved;
  return bank.items.every(itemApproved) ? "approved" : "pending_review";
}

export interface BankCoverageColumn {
  bankId: string;
  version: string;
  path: string;
  reviewState: "approved" | "pending_review";
  sha256: string;
  itemCount: number;
  grades: Array<{ label: string; stored: string; coverage: GradeBaselineCoverage }>;
}

export interface BaselineCoverageReport {
  version: typeof BASELINE_COVERAGE_VERSION;
  /** The bank the production serving rule picks; null when no file is approved. */
  serving: BankCoverageColumn | null;
  /** Every other checked-in bank, newest first (for deployments that imported only those). */
  others: BankCoverageColumn[];
  window: { below: number; above: number };
}

function column(file: ParsedBankFile): BankCoverageColumn {
  const items = inventoryItemsFromBankJson(file.bank);
  return {
    bankId: file.bank.bankId,
    version: file.bank.version,
    path: file.path,
    reviewState: file.reviewState,
    sha256: file.sha256,
    itemCount: items.length,
    // Both selections are computed per grade; `measurable` follows the
    // selection a new /start runs by default (legacy).
    grades: BASELINE_COVERAGE_GRADES.map((g) => ({
      label: g.label,
      stored: g.stored,
      coverage: baselineCoverageForGrade(items, g.stored, { selection: "legacy" }),
    })),
  };
}

export function buildBaselineCoverageReport(
  files: readonly CoverageBankFile[],
  env: Record<string, string | undefined> = process.env,
): BaselineCoverageReport {
  const parsed: ParsedBankFile[] = files.map((f) => {
    const bank = JSON.parse(f.raw) as ParsedBankFile["bank"];
    return {
      ...f,
      bank,
      reviewState: bankFileReviewState(bank as never),
      sha256: createHash("sha256").update(f.raw).digest("hex"),
    };
  });
  // The serving rule is coverage-monotonic (K12-7): a newer approved file
  // that would give up a pool an older approved one serves does not win.
  const winner = selectServingBankVersion(
    parsed.map((p) => ({ version: p.bank.version, reviewState: p.reviewState, file: p })),
    {
      prodLike: true,
      reachOf: (row) =>
        bankVersionReach(
          inventoryItemsFromBankJson(row.file.bank).map((it) => ({
            subject: it.subject,
            gradeBand: it.gradeBand,
            measure: it.measure ?? null,
            contentLanguage: it.contentLanguage ?? null,
          })),
        ),
    },
  );
  const serving = winner ? column(winner.row.file) : null;
  const others = parsed
    .filter((p) => p !== winner?.row.file)
    .sort((a, b) => compareBankVersions(b.bank.version, a.bank.version))
    .map(column);
  return { version: BASELINE_COVERAGE_VERSION, serving, others, window: baselineGradeWindow(env) };
}

/* ------------------------------- Rendering ------------------------------ */

const yesNo = (b: boolean) => (b ? "yes" : "no");
const gate = (c: GradeBaselineCoverage) => (c.measurable ? "`baseline_required`" : "`placement_deferred`");

function subjectsOf(col: BankCoverageColumn): string[] {
  return [...new Set(col.grades.flatMap((g) => g.coverage.subjects.map((s) => s.subject)))].sort();
}

function cellFootnotes(col: BankCoverageColumn): Map<string, number> {
  const notes = new Map<string, number>();
  for (const g of col.grades) for (const n of g.coverage.notes) if (!notes.has(n)) notes.set(n, notes.size + 1);
  return notes;
}

/** The markdown written to docs/onboarding/baseline-coverage.md (deterministic: no timestamps). */
export function renderBaselineCoverageMarkdown(report: BaselineCoverageReport): string {
  const out: string[] = [];
  out.push("# Baseline coverage by grade");
  out.push("");
  out.push(
    "Generated by `pnpm assessment:baseline:coverage` " +
      "(`services/assessment-svc/scripts/baseline-coverage-report.ts`). Do not edit by hand: " +
      "rerun the script after a bank changes.",
  );
  out.push("");
  const s = report.serving;
  if (!s) {
    out.push("No checked-in bank is review-approved, so the production serving rule serves none: no grade can start a baseline.");
    return `${out.join("\n")}\n`;
  }
  out.push("## Which bank");
  out.push("");
  out.push(
    `\`${s.bankId}@${s.version}\` (\`${s.path}\`, ${s.itemCount} items, review state \`${s.reviewState}\`, ` +
      `sha256 \`${s.sha256.slice(0, 16)}\`). Of the checked-in banks, it is the one the production serving rule ` +
      "picks: over the frozen, review-approved versions oldest first, a newer version takes over only when it keeps every reach scope the serving default has (`coverage-monotonic/1`; `selectServingBankVersion` in " +
      "`assessment-bank-db.ts`). A deployed database serves whatever was imported into it. The live answer for a " +
      "deployment is `GET /api/assessments/baseline/internal/bank-coverage?grade=<grade>` on assessment-svc, which " +
      "reads that database's own winner.",
  );
  out.push("");
  out.push("## How a grade is judged");
  out.push("");
  out.push(
    `- **Legacy selection** (what a new baseline runs by default): \`assessBankCoverage\` needs at least ` +
      `${MIN_ITEMS_IN_WINDOW} items within the grade window and at least ${MIN_SUBJECTS_IN_WINDOW} subjects.`,
  );
  out.push(
    `- **discovery-v1 selection** (when \`AIVO_BASELINE_DISCOVERY_SECTIONS\` is on): \`assessCoverageBlueprint\` ` +
      `(\`${DISCOVERY_COVERAGE_BLUEPRINT_V1.version}\`) needs the math and reading floors, including one item at ` +
      "each prerequisite grade below the enrolled grade.",
  );
  out.push(
    `- **Grade window:** items from ${report.window.below} grade(s) below to ${report.window.above} grade(s) above ` +
      "the enrolled grade (`baselineGradeWindow`).",
  );
  out.push(
    `- **Per subject:** a subject is measured when it has at least ${SUBJECT_THETA_MIN_ITEMS} items in the window ` +
      "(`SUBJECT_THETA_MIN_ITEMS`, the engine's floor for a subject estimate).",
  );
  out.push(
    "- **Lesson gate:** a learner with no baseline gets `baseline_required` when the grade can be measured, and " +
      "`placement_deferred` (a first lesson at the enrolled grade, placement retried later) when it cannot.",
  );
  out.push("");

  const notes = cellFootnotes(s);
  const mark = (c: GradeBaselineCoverage) =>
    c.notes.length > 0 ? ` (see note${c.notes.length > 1 ? "s" : ""} ${c.notes.map((n) => notes.get(n)).join(", ")})` : "";

  out.push("## Overall");
  out.push("");
  out.push("| Grade | Baseline can start (legacy, default) | Baseline can start (discovery-v1) | Lesson gate with no baseline |");
  out.push("|---|---|---|---|");
  for (const g of s.grades) {
    const c = g.coverage;
    out.push(`| ${g.label}${mark(c)} | ${yesNo(c.legacy.adequate)} | ${yesNo(c.discovery.adequate)} | ${gate(c)} |`);
  }
  out.push("");

  const subjects = subjectsOf(s);
  out.push("## Per subject (legacy selection)");
  out.push("");
  out.push("Each cell: measured or not, then the items in the grade window (items tagged at exactly this grade).");
  out.push("");
  out.push(`| Grade | ${subjects.join(" | ")} |`);
  out.push(`|---|${subjects.map(() => "---").join("|")}|`);
  for (const g of s.grades) {
    const cells = subjects.map((subject) => {
      const sc = g.coverage.subjects.find((x) => x.subject === subject);
      return sc ? `${yesNo(sc.measurable)}, ${sc.itemsInWindow} (${sc.itemsAtGrade})` : "no, 0 (0)";
    });
    out.push(`| ${g.label} | ${cells.join(" | ")} |`);
  }
  out.push("");

  const sections = s.grades[0]?.coverage.discovery.sections.map((x) => x.section) ?? [];
  out.push("## Per section (discovery-v1 selection)");
  out.push("");
  out.push(
    "Each cell: the blueprint's availability, then the items in the window. Only math and reading gate the start; " +
      "the other sections are reported, never blockers.",
  );
  out.push("");
  out.push(`| Grade | ${sections.join(" | ")} |`);
  out.push(`|---|${sections.map(() => "---").join("|")}|`);
  for (const g of s.grades) {
    const cells = sections.map((key) => {
      const sec = g.coverage.discovery.sections.find((x) => x.section === key)!;
      return `${sec.availability}, ${sec.inWindow}`;
    });
    out.push(`| ${g.label} | ${cells.join(" | ")} |`);
  }
  out.push("");

  if (report.others.length > 0) {
    out.push("## Other checked-in banks");
    out.push("");
    out.push(
      "These columns describe coverage, not authorization to import or serve. A deployment is judged by " +
        "the eligible bank actually imported there; `pending_review` banks are not production-serving candidates. " +
        "This is the importer's review state, which is separate from an authoring review attestation.",
    );
    out.push("");
    const header = report.others.map((o) => `${o.version} (${o.itemCount} items, ${o.reviewState})`);
    out.push(`| Grade | ${header.join(" | ")} |`);
    out.push(`|---|${report.others.map(() => "---").join("|")}|`);
    for (let i = 0; i < s.grades.length; i++) {
      const cells = report.others.map((o) => {
        const c = o.grades[i].coverage;
        return `legacy ${yesNo(c.legacy.adequate)}, discovery-v1 ${yesNo(c.discovery.adequate)}`;
      });
      out.push(`| ${s.grades[i].label} | ${cells.join(" | ")} |`);
    }
    out.push("");
  }

  if (notes.size > 0) {
    out.push("## Notes");
    out.push("");
    for (const [text, n] of notes) out.push(`${n}. ${text.charAt(0).toUpperCase()}${text.slice(1)}.`);
    out.push("");
  }
  return `${out.join("\n")}\n`;
}

/** A compact terminal table (the script's stdout). */
export function renderBaselineCoverageText(report: BaselineCoverageReport): string {
  const s = report.serving;
  if (!s) return "baseline coverage: no checked-in bank is review-approved; no grade can start a baseline.\n";
  const lines = [
    `baseline coverage (${report.version}) — ${s.bankId}@${s.version} (${s.path}, ${s.reviewState}), ` +
      `window -${report.window.below}/+${report.window.above}`,
    "grade  legacy  discovery-v1  gate                 subjects measured (legacy)",
  ];
  for (const g of s.grades) {
    const c = g.coverage;
    const measured = c.subjects.filter((x) => x.measurable).map((x) => x.subject).join(",") || "-";
    lines.push(
      `${g.label.padEnd(6)} ${yesNo(c.legacy.adequate).padEnd(7)} ${yesNo(c.discovery.adequate).padEnd(13)} ` +
        `${(c.measurable ? "baseline_required" : "placement_deferred").padEnd(20)} ${measured}`,
    );
  }
  for (const o of report.others) {
    const unmeasurable = o.grades.filter((g) => !g.coverage.legacy.adequate).map((g) => g.label);
    lines.push(
      `other bank ${o.bankId}@${o.version} (${o.reviewState}): legacy cannot measure ` +
        `${unmeasurable.length === 0 ? "none" : unmeasurable.join(", ")}`,
    );
  }
  return `${lines.join("\n")}\n`;
}
