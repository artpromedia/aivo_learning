/**
 * @aivo/accessibility-evidence — typed access to the governed accessibility
 * evidence store (WS13).
 *
 * results.json is the single source of truth for assistive-technology test
 * evidence, entered from the product-approved design handoff
 * (design-handoff-2026-08-15) through code review — never inferred or
 * fabricated at render time. The public /accessibility page's tested-AT table
 * is verified against this store by src/published-page-drift.test.ts, so a
 * drifted table fails the build.
 *
 * Honesty invariants enforced by `storeProblems()`:
 *   - a "passes"/"partial" claim exists ONLY as a result row carrying both an
 *     evaluator and an evaluatedAt date — no claim without provenance;
 *   - a "not_yet_tested" row must NOT carry an evaluatedAt date — no fake
 *     test dates for tests that never ran;
 *   - every requiredManualCoverage status is re-derived from the referenced
 *     result rows and must match what is stored.
 *
 * ACR publication is gated by approvals.json: `acrPublishAllowed()` is true
 * only when an approval record with an externalAuditRef exists. approvals.json
 * ships empty, so publishing an ACR from code alone is impossible — an
 * authorized operator must record the external audit first.
 *
 * Row `version` is the monthly test cycle the evidence belongs to (e.g.
 * "2026.07"); `sha` pins the register lineage the evidence was approved
 * against (the design-handoff sourceSha).
 */
import rawResults from "./results.json" with { type: "json" };
import rawApprovals from "./approvals.json" with { type: "json" };

export type A11yProduct = "web" | "mobile" | "help-center";
export type A11yResultValue = "passes" | "partial" | "fails" | "not_yet_tested";
export type CoverageStatus = "tested" | "partial" | "not_yet_tested";

export interface A11yResult {
  product: A11yProduct;
  version: string;
  sha: string;
  surface: string;
  os: string;
  browser: string | null;
  assistiveTechnology: string;
  atVersion: string | null;
  journey: string;
  /** WCAG success-criterion id (e.g. "2.4.7") when the row evidences one; null for journey-level AT evidence. */
  criterion: string | null;
  result: A11yResultValue;
  issueRefs: string[];
  evaluator: string;
  evaluatedAt: string | null;
  /**
   * Evidence Program binding (EVIDENCE-A11Y-MATRIX §4). Optional on the legacy
   * public-ACR rows; REQUIRED on the release-gating matrix rows (see matrix.ts),
   * where a passes/partial result cannot exist without the full binding. `sha`
   * above is the Git SHA; these add the rest of the exact-build identity.
   */
  appVersion?: string;
  signedBuildId?: string;
  device?: string;
  evidenceRef?: string;
}

export interface RequiredManualCoverage {
  assistiveTechnology: string;
  /** assistiveTechnology values of the result rows that ground currentStatus. */
  resultRefs: string[];
  currentStatus: CoverageStatus;
}

export interface AccessibilityEvidenceStore {
  storeVersion: string;
  sourceSha: string;
  note: string;
  results: A11yResult[];
  requiredManualCoverage: RequiredManualCoverage[];
}

export interface AcrApproval {
  /** Reference to the completed external audit (report id / auditor engagement). Required for publication. */
  externalAuditRef: string;
  auditor: string;
  approvedBy: string;
  approvedAt: string;
}

export interface AcrApprovalRecord {
  approvals: AcrApproval[];
}

export const ACCESSIBILITY_EVIDENCE = rawResults as unknown as AccessibilityEvidenceStore;
export const ACR_APPROVALS = rawApprovals as unknown as AcrApprovalRecord;

const RESULT_VALUES: readonly A11yResultValue[] = ["passes", "partial", "fails", "not_yet_tested"];
const PRODUCTS: readonly A11yProduct[] = ["web", "mobile", "help-center"];

/** All test-evidence rows. */
export function evidenceRows(): A11yResult[] {
  return ACCESSIBILITY_EVIDENCE.results;
}

/** Coverage status re-derived from the referenced result rows — never trusted from storage alone. */
export function deriveCoverageStatus(resultRefs: string[], rows: A11yResult[] = ACCESSIBILITY_EVIDENCE.results): CoverageStatus {
  const matched = rows.filter((r) => resultRefs.includes(r.assistiveTechnology));
  const evaluated = matched.filter((r) => r.result !== "not_yet_tested");
  if (evaluated.length === 0) return "not_yet_tested";
  if (evaluated.every((r) => r.result === "passes")) return "tested";
  return "partial";
}

/**
 * The environment string the public /accessibility table publishes for a row.
 * Browser rows publish "<browser>, <os>". Rows without a browser are the
 * native apps; the published app label is derived from product + platform.
 */
export function publishedEnvironment(r: A11yResult): string {
  if (r.browser) return `${r.browser}, ${r.os}`;
  if (r.product === "mobile" && /^iPadOS/i.test(r.os)) return `Learner app, ${r.os}`;
  if (r.product === "mobile") return `AIVO app, ${r.os}`;
  return r.os;
}

/** The technology string the public table publishes ("NVDA 2026.1", "VoiceOver", …). */
export function publishedTechnologyLabel(r: A11yResult): string {
  return r.atVersion ? `${r.assistiveTechnology} ${r.atVersion}` : r.assistiveTechnology;
}

/** The result string the public table publishes — never softer than the row. */
export function publishedResultLabel(r: A11yResult): string {
  switch (r.result) {
    case "passes":
      return `Passes ${r.surface}`;
    case "partial":
      return `Partial, ${r.issueRefs.length === 1 ? "one known issue" : `${r.issueRefs.length} known issues`}`;
    case "fails":
      return `Fails ${r.surface}`;
    case "not_yet_tested":
      return "Not yet tested";
  }
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

/** The tested-date string the public table publishes ("July 2026"; "Not yet tested" for untested rows). */
export function publishedTestedLabel(r: A11yResult): string {
  if (r.evaluatedAt === null) return "Not yet tested";
  const m = /^(\d{4})-(\d{2})$/.exec(r.evaluatedAt);
  if (!m) throw new Error(`evaluatedAt must be YYYY-MM, got "${r.evaluatedAt}"`);
  return `${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

export function storeProblems(): string[] {
  const problems: string[] = [];
  for (const r of ACCESSIBILITY_EVIDENCE.results) {
    const id = `${r.assistiveTechnology} / ${publishedEnvironment(r)}`;
    if (!PRODUCTS.includes(r.product)) problems.push(`${id}: unknown product ${r.product}`);
    if (!RESULT_VALUES.includes(r.result)) problems.push(`${id}: unknown result ${String(r.result)}`);
    if (!r.assistiveTechnology || !r.os || !r.surface || !r.journey) problems.push(`${id}: missing required field`);
    if (!r.version || !r.sha) problems.push(`${id}: missing version/sha provenance`);
    // A "Supports"-style claim exists ONLY with provenance: who tested, and when.
    if ((r.result === "passes" || r.result === "partial") && (!r.evaluator || !r.evaluatedAt)) {
      problems.push(`${id}: result "${r.result}" requires evaluator + evaluatedAt`);
    }
    // An untested row must never carry a test date.
    if (r.result === "not_yet_tested" && r.evaluatedAt !== null) {
      problems.push(`${id}: not_yet_tested must not carry evaluatedAt`);
    }
    // A partial result must point at its known issue(s), matching the published limitation.
    if (r.result === "partial" && r.issueRefs.length === 0) {
      problems.push(`${id}: partial result requires at least one issueRef`);
    }
  }
  for (const c of ACCESSIBILITY_EVIDENCE.requiredManualCoverage) {
    const derived = deriveCoverageStatus(c.resultRefs);
    if (derived !== c.currentStatus) {
      problems.push(`requiredManualCoverage ${c.assistiveTechnology}: stored status "${c.currentStatus}" but results derive "${derived}"`);
    }
    for (const ref of c.resultRefs) {
      if (!ACCESSIBILITY_EVIDENCE.results.some((r) => r.assistiveTechnology === ref)) {
        problems.push(`requiredManualCoverage ${c.assistiveTechnology}: resultRef "${ref}" matches no result row`);
      }
    }
  }
  if (ACCESSIBILITY_EVIDENCE.note !== "design-handoff-2026-08-15") {
    problems.push("store note must record the design-handoff provenance");
  }
  return problems;
}

/**
 * ACR publication gate. True ONLY when an authorized approval record carrying
 * an externalAuditRef exists in approvals.json. The file ships with zero
 * approvals, so this is false until an operator records a completed external
 * audit through code review — code alone can never publish an ACR.
 */
export function acrPublishAllowed(): boolean {
  return ACR_APPROVALS.approvals.some(
    (a) =>
      typeof a.externalAuditRef === "string" &&
      a.externalAuditRef.trim().length > 0 &&
      typeof a.approvedBy === "string" &&
      a.approvedBy.trim().length > 0 &&
      typeof a.approvedAt === "string" &&
      a.approvedAt.trim().length > 0,
  );
}

export interface WcagCriterion {
  id: string;
  name: string;
  level: "A" | "AA";
}

/** WCAG 2.2 Level A + AA success criteria (4.1.1 Parsing is removed in 2.2). */
export const WCAG22_AA_CRITERIA: readonly WcagCriterion[] = [
  { id: "1.1.1", name: "Non-text Content", level: "A" },
  { id: "1.2.1", name: "Audio-only and Video-only (Prerecorded)", level: "A" },
  { id: "1.2.2", name: "Captions (Prerecorded)", level: "A" },
  { id: "1.2.3", name: "Audio Description or Media Alternative (Prerecorded)", level: "A" },
  { id: "1.2.4", name: "Captions (Live)", level: "AA" },
  { id: "1.2.5", name: "Audio Description (Prerecorded)", level: "AA" },
  { id: "1.3.1", name: "Info and Relationships", level: "A" },
  { id: "1.3.2", name: "Meaningful Sequence", level: "A" },
  { id: "1.3.3", name: "Sensory Characteristics", level: "A" },
  { id: "1.3.4", name: "Orientation", level: "AA" },
  { id: "1.3.5", name: "Identify Input Purpose", level: "AA" },
  { id: "1.4.1", name: "Use of Color", level: "A" },
  { id: "1.4.2", name: "Audio Control", level: "A" },
  { id: "1.4.3", name: "Contrast (Minimum)", level: "AA" },
  { id: "1.4.4", name: "Resize Text", level: "AA" },
  { id: "1.4.5", name: "Images of Text", level: "AA" },
  { id: "1.4.10", name: "Reflow", level: "AA" },
  { id: "1.4.11", name: "Non-text Contrast", level: "AA" },
  { id: "1.4.12", name: "Text Spacing", level: "AA" },
  { id: "1.4.13", name: "Content on Hover or Focus", level: "AA" },
  { id: "2.1.1", name: "Keyboard", level: "A" },
  { id: "2.1.2", name: "No Keyboard Trap", level: "A" },
  { id: "2.1.4", name: "Character Key Shortcuts", level: "A" },
  { id: "2.2.1", name: "Timing Adjustable", level: "A" },
  { id: "2.2.2", name: "Pause, Stop, Hide", level: "A" },
  { id: "2.3.1", name: "Three Flashes or Below Threshold", level: "A" },
  { id: "2.4.1", name: "Bypass Blocks", level: "A" },
  { id: "2.4.2", name: "Page Titled", level: "A" },
  { id: "2.4.3", name: "Focus Order", level: "A" },
  { id: "2.4.4", name: "Link Purpose (In Context)", level: "A" },
  { id: "2.4.5", name: "Multiple Ways", level: "AA" },
  { id: "2.4.6", name: "Headings and Labels", level: "AA" },
  { id: "2.4.7", name: "Focus Visible", level: "AA" },
  { id: "2.4.11", name: "Focus Not Obscured (Minimum)", level: "AA" },
  { id: "2.5.1", name: "Pointer Gestures", level: "A" },
  { id: "2.5.2", name: "Pointer Cancellation", level: "A" },
  { id: "2.5.3", name: "Label in Name", level: "A" },
  { id: "2.5.4", name: "Motion Actuation", level: "A" },
  { id: "2.5.7", name: "Dragging Movements", level: "AA" },
  { id: "2.5.8", name: "Target Size (Minimum)", level: "AA" },
  { id: "3.1.1", name: "Language of Page", level: "A" },
  { id: "3.1.2", name: "Language of Parts", level: "AA" },
  { id: "3.2.1", name: "On Focus", level: "A" },
  { id: "3.2.2", name: "On Input", level: "A" },
  { id: "3.2.3", name: "Consistent Navigation", level: "AA" },
  { id: "3.2.4", name: "Consistent Identification", level: "AA" },
  { id: "3.2.6", name: "Consistent Help", level: "A" },
  { id: "3.3.1", name: "Error Identification", level: "A" },
  { id: "3.3.2", name: "Labels or Instructions", level: "A" },
  { id: "3.3.3", name: "Error Suggestion", level: "AA" },
  { id: "3.3.4", name: "Error Prevention (Legal, Financial, Data)", level: "AA" },
  { id: "3.3.7", name: "Redundant Entry", level: "A" },
  { id: "3.3.8", name: "Accessible Authentication (Minimum)", level: "AA" },
  { id: "4.1.2", name: "Name, Role, Value", level: "A" },
  { id: "4.1.3", name: "Status Messages", level: "AA" },
];

export interface AcrCell {
  conformance: "Supports" | "Partially supports" | "Does not support" | "Not evaluated";
  remarks: string;
}

/**
 * Maps one WCAG criterion to its ACR conformance cell from evidence rows.
 * "Supports" can ONLY come from a "passes" row carrying evaluator +
 * evaluatedAt — a claim without that provenance throws instead of rendering.
 * A criterion with no evidence rows is always "Not evaluated".
 */
export function acrConformanceCell(criterionId: string, rows: A11yResult[] = ACCESSIBILITY_EVIDENCE.results): AcrCell {
  const evidence = rows.filter((r) => r.criterion === criterionId && r.result !== "not_yet_tested");
  if (evidence.length === 0) {
    return { conformance: "Not evaluated", remarks: "No test evidence recorded for this criterion." };
  }
  for (const r of evidence) {
    if (!r.evaluator || !r.evaluatedAt) {
      throw new Error(
        `refusing to map criterion ${criterionId}: result "${r.result}" for ${r.assistiveTechnology} lacks evaluator/evaluatedAt provenance`,
      );
    }
  }
  const cite = evidence
    .map((r) => `${publishedTechnologyLabel(r)} (${publishedEnvironment(r)}, ${r.evaluator}, ${r.evaluatedAt})`)
    .join("; ");
  if (evidence.some((r) => r.result === "fails")) return { conformance: "Does not support", remarks: cite };
  if (evidence.some((r) => r.result === "partial")) return { conformance: "Partially supports", remarks: cite };
  return { conformance: "Supports", remarks: cite };
}

/**
 * Renders the INTERNAL ACR draft markdown (docs/compliance/acr-draft-internal.md).
 * The committed file is asserted equal to this render by acr-draft.test.ts, so
 * a stale draft fails the build. This draft is NOT a publishable ACR — see the
 * header it emits and `acrPublishAllowed()`.
 */
export function renderAcrDraftMarkdown(): string {
  const store = ACCESSIBILITY_EVIDENCE;
  const lines: string[] = [];
  lines.push("# INTERNAL DRAFT - not for publication");
  lines.push("");
  lines.push(
    "No external audit has occurred; an ACR may be published only after an authorized approval record (external audit) exists in packages/accessibility-evidence/src/approvals.json.",
  );
  lines.push("");
  lines.push(
    `Generated by \`packages/accessibility-evidence/scripts/generate-acr-draft.mjs\` from the governed evidence store (storeVersion ${store.storeVersion}, sourceSha ${store.sourceSha}, provenance ${store.note}). Do not edit by hand — regenerate instead. Publication gate at generation time: acrPublishAllowed() = ${String(acrPublishAllowed())}.`,
  );
  lines.push("");
  lines.push("## WCAG 2.2 Level A + AA criteria");
  lines.push("");
  lines.push(
    'A conformance value appears ONLY where a result row exists in results.json with evaluator and date; every criterion without evidence is honestly marked "Not evaluated".',
  );
  lines.push("");
  lines.push("| Criterion | Name | Level | Conformance | Remarks |");
  lines.push("|---|---|---|---|---|");
  for (const c of WCAG22_AA_CRITERIA) {
    const cell = acrConformanceCell(c.id, store.results);
    lines.push(`| ${c.id} | ${c.name} | ${c.level} | ${cell.conformance} | ${cell.remarks} |`);
  }
  lines.push("");
  lines.push("## Assistive-technology journey evidence");
  lines.push("");
  lines.push(
    "Journey-level manual test evidence (criterion column null in the store — this is AT-journey evidence, not per-criterion evidence). It matches the public /accessibility table, verified by published-page-drift.test.ts.",
  );
  lines.push("");
  lines.push("| Technology | Environment | Result | Tested | Evaluator |");
  lines.push("|---|---|---|---|---|");
  for (const r of store.results) {
    lines.push(
      `| ${publishedTechnologyLabel(r)} | ${publishedEnvironment(r)} | ${publishedResultLabel(r)} | ${publishedTestedLabel(r)} | ${r.result === "not_yet_tested" ? "-" : r.evaluator} |`,
    );
  }
  lines.push("");
  lines.push("## Required manual coverage");
  lines.push("");
  lines.push("| Assistive technology | Current status |");
  lines.push("|---|---|");
  for (const c of store.requiredManualCoverage) {
    lines.push(`| ${c.assistiveTechnology} | ${c.currentStatus.replace(/_/g, " ")} |`);
  }
  lines.push("");
  return lines.join("\n");
}

/* Evidence Program accessibility test matrix (release-gating, full binding). */
export * from "./matrix.js";
export * from "./launchMatrix.js";
