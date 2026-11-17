/**
 * Operational assessment-bank inventory (implementation contract §6; the
 * "inventory the winning approved deployed bank" requirement of review P01).
 *
 * Answers, from the bank tables alone, what a deployment can actually
 * measure: which version wins (the SAME rule `loadFrozenBank` serves by),
 * which won under the pre-semver lexical rule (flagged when a deploy would
 * move unpinned sessions to another bank),
 * every version with its review/freeze state, the stored content hash beside
 * a recomputed one plus a digest over every serving column, section × grade
 * counts against the four-area coverage blueprint, out-of-blueprint subjects,
 * access / language paths, calibration methods and sample sizes, the items
 * the serving clamp flattens, and the per-grade blueprint verdict with a gap
 * list.
 *
 * K12-7 (additive): for the version a NEW baseline would actually be served
 * from, the ELIGIBLE item counts per selection — by subject, grade,
 * difficulty band, content language, response mode and support mode — and
 * what is EXCLUDED and why: whole versions (`unfrozen`, `unapproved`,
 * `narrower_than_serving_default`, `superseded`) and items of the served
 * version (`wrong_language`, `measure_mismatch`, `out_of_blueprint`,
 * `section_without_learner_tasks`, `uncalibrated_no_irt`).
 *
 * Reads ONLY `assessment_bank_versions` and `assessment_bank_items` — never a
 * learner, session, profile or tenant table (the test pins the SQL touched).
 * Staff-only: exposed through the operator CLI
 * (services/assessment-svc/scripts/bank-inventory.ts,
 * `pnpm assessment:bank:inventory`), not through any learner-facing route.
 * `--file` runs the same report over a bank JSON for offline CI.
 */
import { createHash } from "node:crypto";
import { count, desc, eq, inArray } from "drizzle-orm";
import { assessmentBankItems, assessmentBankVersions } from "@aivo/db";
import { stableStringify, type CoverageReason, type DiscoverySectionKey } from "@aivo/aivo-intelligence-contracts";
import {
  BANK_DEFAULT_RULE,
  BASELINE_BANK_ID,
  SERVED_CONTENT_LANGUAGE,
  compareBankVersions,
  selectDefaultBankVersionFromDb,
  servesAsScoredAcademicItem,
  servesInDiscoverySection,
  type BankVersionCandidate,
  type BankVersionHeldReason,
} from "./assessment-bank-db.js";
import {
  ITEM_EXCLUSION_REASONS,
  discoveryItemExclusion,
  legacyItemExclusion,
  type ItemExclusionReason,
} from "./bank-item-eligibility.js";
import { summarizeReach } from "./bank-version-reach.js";
import { MAX_ABS_DIFFICULTY } from "./baseline-difficulty.js";
import {
  assessCoverageBlueprint,
  gradeLabel,
  parseGrade,
  type SectionAvailability,
} from "./baseline-bank-readiness.js";
import {
  DISCOVERY_COVERAGE_BLUEPRINT_V1,
  DISCOVERY_V1_PROVISIONAL_POLICY,
  coverageBlueprintHash,
  sectionForBankSubject,
  type DiscoveryCoverageBlueprint,
} from "./discovery-coverage-blueprint.js";

export const BANK_INVENTORY_VERSION = "bank-inventory/1";

/** Grades the inventory tabulates, K first; items outside them count as "ungraded". */
const INVENTORY_GRADES = Array.from({ length: 13 }, (_, g) => gradeLabel(g));
const UNGRADED = "ungraded";

/** One bank item's columns, as `assessment_bank_items` stores them. */
export interface InventoryItem {
  itemKey: string;
  subject: string;
  skillId: string;
  gradeBand: string | null;
  standardCode: string | null;
  surface: string;
  prompt: string;
  choices: unknown;
  answerKey: string;
  hints: unknown[];
  modalities: string[];
  lightReading: boolean;
  /**
   * IRT parameters. Always numbers for a DB row (NOT NULL columns); null only
   * for a bank-JSON item authored without `irt` — a non-academic (SEL /
   * Speech) task, which validate-bank allows and which is never scored on
   * the academic scale.
   */
  irtA: number | null;
  irtB: number | null;
  irtC: number | null;
  calibrationMethod: string;
  calibrationSampleSize: number;
  calibrationRunId: string | null;
  /**
   * Migration 0297 content columns — present ONLY when recorded (a NULL
   * column / an absent bank-JSON field leaves the key out), so a bank that
   * records none of them (v1 / v2) maps, hashes and digests exactly as before.
   */
  measure?: string;
  responseModes?: string[];
  contentLanguage?: string;
  rubric?: Record<string, unknown>;
}

export interface InventoryVersionRow {
  version: string;
  reviewState: string;
  frozen: boolean;
  frozenAt: string | null;
  contentHash: string | null;
  itemCount: number;
}

/** A checked-in bank JSON (packages/item-bank/data/assessment-bank-*.json). */
export interface BankJsonFile {
  bankId: string;
  version: string;
  calibration?: { method?: string; runId?: string };
  items: Array<Record<string, any>>;
}

/** Why a whole bank version is not the one a NEW baseline is served from in production/staging. */
export type VersionExclusionReason =
  /** Never frozen: not served anywhere, by any rule, pinned or not. */
  | "unfrozen"
  /** Frozen but not review-approved: never served in production/staging. */
  | "unapproved"
  /** Approved and frozen, newer than the default, but it would give up a pool the default serves (held). */
  | BankVersionHeldReason
  /** Approved and frozen, older than the default: served only to a session that pinned it. */
  | "superseded";

/** Authored-difficulty bands (IRT b), with the two bands the serving clamp flattens. */
export const DIFFICULTY_BAND_EDGES = [-MAX_ABS_DIFFICULTY, -2, -1, 0, 1, 2, MAX_ABS_DIFFICULTY] as const;
export const DIFFICULTY_BANDS = [
  `b < -${MAX_ABS_DIFFICULTY} (served at -${MAX_ABS_DIFFICULTY})`,
  `-${MAX_ABS_DIFFICULTY} <= b < -2`,
  "-2 <= b < -1",
  "-1 <= b < 0",
  "0 <= b < 1",
  "1 <= b < 2",
  `2 <= b <= ${MAX_ABS_DIFFICULTY}`,
  `b > ${MAX_ABS_DIFFICULTY} (served at ${MAX_ABS_DIFFICULTY})`,
] as const;
/** Items with no IRT parameters (a bank JSON only) have no difficulty band. */
export const NO_DIFFICULTY_BAND = "no IRT parameters";

/** The difficulty band of an authored b. */
export function difficultyBandOf(b: number | null): string {
  if (b === null || !Number.isFinite(b)) return NO_DIFFICULTY_BAND;
  if (b < -MAX_ABS_DIFFICULTY) return DIFFICULTY_BANDS[0];
  if (b > MAX_ABS_DIFFICULTY) return DIFFICULTY_BANDS[DIFFICULTY_BANDS.length - 1];
  for (let i = 1; i < DIFFICULTY_BAND_EDGES.length - 1; i += 1) {
    if (b < DIFFICULTY_BAND_EDGES[i]) return DIFFICULTY_BANDS[i];
  }
  return DIFFICULTY_BANDS[DIFFICULTY_BANDS.length - 2];
}

/**
 * The items ONE selection may put in a snapshot from the inspected version
 * (bank-item-eligibility.ts — the filters the snapshot builder applies), and
 * the items it leaves out, by reason. Counts are items of the whole version:
 * which of them a learner meets is then decided per grade by the window.
 */
export interface EligibleItemBreakdown {
  eligible: number;
  bySubject: Record<string, number>;
  byGrade: Record<string, number>;
  bySubjectGrade: Record<string, Record<string, number>>;
  byDifficultyBand: Record<string, number>;
  bySubjectDifficultyBand: Record<string, Record<string, number>>;
  /** Recorded language, or `unrecorded` (served as the source language). */
  byContentLanguage: Record<string, number>;
  /** Recorded response mode → items declaring it (an item can declare several), or `unrecorded`. */
  byResponseMode: Record<string, number>;
  /**
   * Support / access paths, NOT exclusive: the supported-retest prompt the
   * item serves (`support_prompt:hint` when it authors a hint, else
   * `support_prompt:worked_example`), an auditory delivery path
   * (`auditory_path`) and light reading (`light_reading`).
   */
  bySupportMode: Record<string, number>;
  byCalibrationMethod: Record<string, number>;
  excluded: {
    total: number;
    byReason: Partial<Record<ItemExclusionReason, number>>;
    /** Reason → raw subject → items. */
    byReasonSubject: Partial<Record<ItemExclusionReason, Record<string, number>>>;
  };
}

export interface BankInventoryReport {
  inventoryVersion: typeof BANK_INVENTORY_VERSION;
  source: { kind: "db" } | { kind: "file"; path: string };
  bankId: string;
  /** Every version of the bank, semver-descending. */
  versions: InventoryVersionRow[];
  /** The version `loadFrozenBank` serves, under the production/staging rule and the dev/test rule. */
  winning: { production: string | null; nonProduction: string | null };
  /**
   * The winners under the PRE-SEMVER rule (`preSemverServingVersion`) beside
   * this build's. `differs` = a deploy of the semver rule moves an unpinned
   * rebuild to another bank on this database (null in file mode).
   */
  versionOrdering: {
    preSemverWinning: { production: string | null; nonProduction: string | null };
    differs: boolean;
  } | null;
  /** The version the rest of the report describes, and why it was chosen. */
  inspected: {
    version: string;
    reviewState: string;
    frozen: boolean;
    selectedBy: "requested" | "winning_production" | "winning_non_production" | "file";
  } | null;
  integrity: {
    /** content_hash as stored (null in file mode). */
    storedContentHash: string | null;
    /** The importer's content hash (itemKey/subject/skillId/prompt/choices/answerKey/irt), recomputed. */
    recomputedContentHash: string;
    contentHashMatches: boolean | null;
    /** sha256 over EVERY serving column (grade, modalities, surface, hints, calibration, …) — the import hash covers fewer. */
    servingDigest: string;
  } | null;
  blueprint: {
    version: string;
    hash: string;
    provisionalPolicy: typeof DISCOVERY_V1_PROVISIONAL_POLICY;
  };
  items: {
    total: number;
    bySubject: Record<string, number>;
    /** Blueprint section → grade → items. */
    bySectionGrade: Record<DiscoverySectionKey, Record<string, number>>;
    /** Out-of-blueprint subject → grade → items (never administered by Discovery, never counted). */
    excludedBySubjectGrade: Record<string, Record<string, number>>;
    /** Items with no IRT parameters (non-academic tasks in a bank JSON; always 0 for DB rows). */
    withoutIrt: number;
  };
  surfaces: Record<string, number>;
  /**
   * Migration 0297 content columns, items per recorded value; `unrecorded`
   * counts NULL (read by serving as academic_irt / "en").
   */
  contentColumns: {
    measure: Record<string, number>;
    contentLanguage: Record<string, number>;
    /** Response mode → items declaring it, plus `unrecorded`. */
    responseModes: Record<string, number>;
    withRubric: number;
    /** Recorded as a non-academic measure or a language other than "en": never served as a scored academic item. */
    notServedAsScoredAcademic: number;
  };
  accessPaths: {
    lightReading: number;
    modalities: Record<string, number>;
    /** Blueprint section → items with an auditory delivery path. */
    auditoryBySection: Record<DiscoverySectionKey, number>;
  };
  calibration: {
    byMethod: Record<string, { items: number; sampleSizeMin: number; sampleSizeMax: number; zeroSample: number }>;
    runIds: string[];
  };
  servingClamp: {
    maxAbsDifficulty: number;
    /** Items whose authored |b| exceeds the clamp (served flattened to ±maxAbsDifficulty). */
    outside: number;
    bySubjectGrade: Record<string, Record<string, number>>;
  };
  /**
   * `assessCoverageBlueprint` for every grade K-12, over the items the
   * discovery-v1 selection may serve (`servesInDiscoverySection`: the served
   * language, and the academic measure or the section's own) — an item
   * recorded in another language never makes a section look covered.
   */
  gradeCoverage: Array<{
    grade: string;
    adequate: boolean;
    sections: Record<
      DiscoverySectionKey,
      { availability: SectionAvailability; reason: CoverageReason | null; inWindow: number; ladderMissing: string[] }
    >;
    blockers: string[];
  }>;
  /**
   * K12-7 — the default-selection decision (null in file mode: a file has no
   * versions to choose between). `excludedVersions` lists every version that
   * is NOT the production/staging default, with the typed reason and its item
   * count; `excludedItemsByReason` totals those items per reason.
   */
  selection: {
    rule: string;
    excludedVersions: Array<{
      version: string;
      reason: VersionExclusionReason;
      items: number;
      /** `narrower_than_serving_default` only: the version that keeps serving, and what would be given up. */
      keeps?: string;
      lostScopes?: string[];
      lostSummary?: string[];
    }>;
    excludedItemsByReason: Partial<Record<VersionExclusionReason, number>>;
    /** Narrower versions an operator accepted as the default (AIVO_BASELINE_BANK_ACCEPT_NARROWER). */
    acceptedNarrowing: Array<{ version: string; replaced: string; approvalRef: string; lostSummary: string[] }>;
  } | null;
  /** K12-7 — eligible and excluded items of the inspected version, per selection. */
  eligibility: {
    /**
     * What "uncalibrated" excludes: a frozen-bank row always carries IRT
     * parameters and is served whatever its calibration method (an
     * `authored_provisional` item can back only a provisional claim — it is
     * not excluded); only an item with NO IRT parameters is excluded, and
     * only a bank JSON can hold one.
     */
    uncalibratedPolicy: string;
    legacy: EligibleItemBreakdown;
    "discovery-v1": EligibleItemBreakdown;
  };
  /** Human-readable gaps, most severe first. */
  gaps: string[];
}

/* ------------------------------- Mapping -------------------------------- */

/**
 * A bank JSON's items as the importer writes them
 * (packages/db/scripts/import-assessment-bank.ts `insertItems`, column for
 * column: surface default "multiple_choice", per-item calibrationMethod over
 * the bank-level method, irt.c default 0, the bank-level calibration run id,
 * and the migration-0297 content fields the item carries).
 * A non-academic task authored without `irt` (validate-bank allows it) maps
 * to null IRT parameters instead of crashing the offline inventory.
 */
export function inventoryItemsFromBankJson(bank: BankJsonFile): InventoryItem[] {
  const calibration = bank.calibration ?? {};
  return bank.items.map((item) => ({
    itemKey: item.itemKey,
    subject: item.subject,
    skillId: item.skillId,
    gradeBand: item.gradeBand ?? null,
    standardCode: item.standardCode ?? null,
    surface: item.surface ?? "multiple_choice",
    prompt: item.prompt,
    choices: item.choices,
    answerKey: item.answerKey,
    hints: item.hints ?? [],
    modalities: item.modalities ?? [],
    lightReading: Boolean(item.lightReading),
    irtA: item.irt ? item.irt.a : null,
    irtB: item.irt ? item.irt.b : null,
    irtC: item.irt ? (item.irt.c ?? 0) : null,
    calibrationMethod: item.calibrationMethod ?? calibration.method ?? "authored",
    calibrationSampleSize: item.calibrationSampleSize ?? 0,
    calibrationRunId: calibration.runId ?? null,
    ...recordedContentColumns(item.measure, item.response_modes, item.content_language, item.rubric),
  }));
}

/** The 0297 columns that are recorded (non-null), keyed as InventoryItem — absent otherwise. */
function recordedContentColumns(
  measure: unknown,
  responseModes: unknown,
  contentLanguage: unknown,
  rubric: unknown,
): Pick<InventoryItem, "measure" | "responseModes" | "contentLanguage" | "rubric"> {
  return {
    ...(measure != null ? { measure: measure as string } : {}),
    ...(responseModes != null ? { responseModes: responseModes as string[] } : {}),
    ...(contentLanguage != null ? { contentLanguage: contentLanguage as string } : {}),
    ...(rubric != null ? { rubric: rubric as Record<string, unknown> } : {}),
  };
}

function inventoryItemFromRow(r: any): InventoryItem {
  return {
    itemKey: r.itemKey,
    subject: r.subject,
    skillId: r.skillId,
    gradeBand: r.gradeBand ?? null,
    standardCode: r.standardCode ?? null,
    surface: r.surface,
    prompt: r.prompt,
    choices: r.choices,
    answerKey: r.answerKey,
    hints: r.hints ?? [],
    modalities: r.modalities ?? [],
    lightReading: Boolean(r.lightReading),
    irtA: Number(r.irtA),
    irtB: Number(r.irtB),
    irtC: Number(r.irtC ?? 0),
    calibrationMethod: r.calibrationMethod,
    calibrationSampleSize: Number(r.calibrationSampleSize ?? 0),
    calibrationRunId: r.calibrationRunId ?? null,
    ...recordedContentColumns(r.measure, r.responseModes, r.contentLanguage, r.rubric),
  };
}

/* ------------------------------- Digests -------------------------------- */

/**
 * The values the importer's hash never covers — the import guard's
 * `HASH_NEUTRAL_VALUES` (packages/db/scripts/lib/assessment-bank-import-guard.mjs;
 * twin-tested): what an unrecorded column already means, so a bank that
 * states them hashes like one that leaves them out.
 */
export const HASH_NEUTRAL_VALUES: Readonly<Record<string, string>> = Object.freeze({
  measure: "academic_irt",
  content_language: SERVED_CONTENT_LANGUAGE,
});

/**
 * The guard's `discoveryHashMaterial` over the stored columns: the
 * migration-0297 fields the item records — present, not a hash-neutral value
 * — in the importer's key order, an object value (the rubric) as its
 * canonical JSON text (`stableStringify`, keys sorted at every depth). The
 * rubric column is jsonb, which does not keep the authored key order, so only
 * the canonical text recomputes to what the importer hashed from the file.
 */
function contentHashMaterial(item: InventoryItem): Record<string, unknown> {
  const recorded: Record<string, unknown> = {
    measure: item.measure,
    response_modes: item.responseModes,
    content_language: item.contentLanguage,
    rubric: item.rubric,
  };
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(recorded)) {
    if (value === undefined || value === null || value === HASH_NEUTRAL_VALUES[key]) continue;
    out[key] = typeof value === "object" && !Array.isArray(value) ? stableStringify(value) : value;
  }
  return out;
}

/**
 * The importer's `contentHashOf`, recomputed from item columns: items sorted
 * by itemKey, each `{itemKey, subject, skillId, prompt, choices, answerKey,
 * irt}` in that key order — then the migration-0297 fields the item records
 * (`contentHashMaterial`, the guard's `discoveryHashMaterial`) — over
 * `{bankId, version, items}`. `irt` is rebuilt as `{a, b, c}` — a bank
 * authored WITHOUT `irt.c` therefore recomputes to a different value and is
 * reported as a mismatch, never as silently equal. An item with no IRT
 * parameters has no `irt` key, as `JSON.stringify` drops the importer's
 * undefined `item.irt`. `choices` are hashed as stored: a bank whose choice
 * objects were authored in another key order than jsonb keeps (shorter keys
 * first — v1 / v2's `id`, `label`, `correct` already are) recomputes to a
 * different value from the database and is reported as a mismatch.
 */
export function recomputeImportContentHash(bankId: string, version: string, items: readonly InventoryItem[]): string {
  const material = [...items]
    .sort((left, right) => left.itemKey.localeCompare(right.itemKey))
    .map((item) => ({
      itemKey: item.itemKey,
      subject: item.subject,
      skillId: item.skillId,
      prompt: item.prompt,
      choices: item.choices,
      answerKey: item.answerKey,
      ...(item.irtA === null ? {} : { irt: { a: item.irtA, b: item.irtB, c: item.irtC } }),
      ...contentHashMaterial(item),
    }));
  return `sha256:${createHash("sha256").update(JSON.stringify({ bankId, version, items: material })).digest("hex")}`;
}

/** sha256 over every stored content column (canonical JSON, items by itemKey) — the serving path's inputs and the 0297 content columns. */
export function servingDigest(bankId: string, version: string, items: readonly InventoryItem[]): string {
  const material = [...items].sort((a, b) => a.itemKey.localeCompare(b.itemKey));
  return `sha256:${createHash("sha256").update(stableStringify({ bankId, version, items: material })).digest("hex")}`;
}

/* ------------------------------ Tabulation ------------------------------ */

function bump(map: Record<string, number>, key: string, by = 1): void {
  map[key] = (map[key] ?? 0) + by;
}

function gradeKey(gradeBand: string | null): string {
  const g = parseGrade(gradeBand);
  return g === null ? UNGRADED : gradeLabel(g);
}

/** ["K","1","2","5","6"] → "K-2, 5-6". */
export function compressGrades(grades: readonly string[]): string {
  const nums = [...new Set(grades.map((g) => parseGrade(g)).filter((g): g is number => g !== null))].sort(
    (a, b) => a - b,
  );
  const runs: string[] = [];
  for (let i = 0; i < nums.length; i++) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    runs.push(i === j ? gradeLabel(nums[i]) : `${gradeLabel(nums[i])}-${gradeLabel(nums[j])}`);
    i = j;
  }
  return runs.join(", ");
}

function emptyBySection<T>(bp: DiscoveryCoverageBlueprint, make: () => T): Record<DiscoverySectionKey, T> {
  const out = {} as Record<DiscoverySectionKey, T>;
  for (const s of bp.sections) out[s.key] = make();
  return out;
}

/**
 * The item-level half of the report (everything but versions / winner /
 * stored hash), shared by the DB and file sources.
 */
export function tabulateInventory(
  items: readonly InventoryItem[],
  bp: DiscoveryCoverageBlueprint = DISCOVERY_COVERAGE_BLUEPRINT_V1,
): Omit<
  BankInventoryReport,
  | "inventoryVersion"
  | "source"
  | "bankId"
  | "versions"
  | "winning"
  | "versionOrdering"
  | "inspected"
  | "integrity"
  | "selection"
> {
  const bySubject: Record<string, number> = {};
  const bySectionGrade = emptyBySection(bp, () => ({}) as Record<string, number>);
  const excludedBySubjectGrade: Record<string, Record<string, number>> = {};
  const surfaces: Record<string, number> = {};
  const modalities: Record<string, number> = {};
  const auditoryBySection = emptyBySection(bp, () => 0);
  const byMethod: BankInventoryReport["calibration"]["byMethod"] = {};
  const runIds = new Set<string>();
  const clampBySubjectGrade: Record<string, Record<string, number>> = {};
  let lightReading = 0;
  let outside = 0;
  let withoutIrt = 0;
  const measures: Record<string, number> = {};
  const contentLanguages: Record<string, number> = {};
  const responseModes: Record<string, number> = {};
  let withRubric = 0;
  let notServedAsScoredAcademic = 0;

  for (const it of items) {
    bump(bySubject, it.subject);
    bump(measures, it.measure ?? "unrecorded");
    bump(contentLanguages, it.contentLanguage ?? "unrecorded");
    if (it.responseModes) for (const m of it.responseModes) bump(responseModes, m);
    else bump(responseModes, "unrecorded");
    if (it.rubric) withRubric += 1;
    if (!servesAsScoredAcademicItem({ measure: it.measure ?? null, contentLanguage: it.contentLanguage ?? null })) {
      notServedAsScoredAcademic += 1;
    }
    const grade = gradeKey(it.gradeBand);
    const section = sectionForBankSubject(it.subject);
    if (section) {
      bump(bySectionGrade[section], grade);
      if (it.modalities.includes("auditory")) auditoryBySection[section] += 1;
    } else {
      bump((excludedBySubjectGrade[it.subject] ??= {}), grade);
    }
    bump(surfaces, it.surface);
    for (const m of it.modalities) bump(modalities, m);
    if (it.lightReading) lightReading += 1;
    const method = (byMethod[it.calibrationMethod] ??= {
      items: 0,
      sampleSizeMin: Number.POSITIVE_INFINITY,
      sampleSizeMax: 0,
      zeroSample: 0,
    });
    method.items += 1;
    method.sampleSizeMin = Math.min(method.sampleSizeMin, it.calibrationSampleSize);
    method.sampleSizeMax = Math.max(method.sampleSizeMax, it.calibrationSampleSize);
    if (it.calibrationSampleSize === 0) method.zeroSample += 1;
    if (it.calibrationRunId) runIds.add(it.calibrationRunId);
    if (it.irtB === null) {
      // No IRT: never scored on the academic scale, so outside the clamp question.
      withoutIrt += 1;
    } else if (Math.abs(it.irtB) > MAX_ABS_DIFFICULTY) {
      outside += 1;
      bump((clampBySubjectGrade[it.subject] ??= {}), grade);
    }
  }

  const eligibility = {
    uncalibratedPolicy: UNCALIBRATED_POLICY,
    legacy: eligibleBreakdown(items, (it) => legacyItemExclusion(it)),
    "discovery-v1": eligibleBreakdown(items, (it) => discoveryItemExclusion(it, bp)),
  };

  // Judged over what discovery-v1 would actually serve (its readiness gate
  // filters the same way before `assessCoverageBlueprint`).
  const servable = items.filter((it) =>
    servesInDiscoverySection(
      { subject: it.subject, measure: it.measure ?? null, contentLanguage: it.contentLanguage ?? null },
      bp,
    ),
  );
  const coverageItems = servable.map((it) => ({
    subject: it.subject,
    gradeBand: it.gradeBand,
    modalities: it.modalities,
    lightReading: it.lightReading,
    irtB: it.irtB ?? undefined,
    calibrationMethod: it.calibrationMethod,
  }));
  const gradeCoverage = INVENTORY_GRADES.map((grade) => {
    const r = assessCoverageBlueprint(coverageItems, grade, bp);
    const sections = emptyBySection(bp, () => ({
      availability: "unsupported" as SectionAvailability,
      reason: null as CoverageReason | null,
      inWindow: 0,
      ladderMissing: [] as string[],
    }));
    for (const s of r.sections) {
      sections[s.section] = {
        availability: s.availability,
        reason: s.reason,
        inWindow: s.inWindow,
        ladderMissing: s.ladder?.missing ?? [],
      };
    }
    return { grade, adequate: r.adequate, sections, blockers: r.blockers };
  });

  const gaps: string[] = [];
  const notAdequate = gradeCoverage.filter((g) => !g.adequate);
  if (notAdequate.length > 0) {
    gaps.push(
      `start blocked (math/reading floors) at grade(s) ${compressGrades(notAdequate.map((g) => g.grade))}: ` +
        [...new Set(notAdequate.flatMap((g) => g.blockers))].join("; "),
    );
  }
  for (const section of bp.sections) {
    for (const availability of ["unsupported", "thin"] as const) {
      const at = gradeCoverage.filter((g) => g.sections[section.key].availability === availability);
      if (at.length === 0) continue;
      const codes = [...new Set(at.map((g) => g.sections[section.key].reason ?? ""))].filter(Boolean).join(", ");
      const detail =
        availability === "unsupported" && !section.learnerTasks
          ? `no learner tasks in ${bp.version}${section.externalEvidence ? "; governed external evidence only" : ""}`
          : section.measure === "academic_irt" && availability === "thin"
            ? `fewer than ${section.minItems} in-window items or a prerequisite-ladder grade missing`
            : `${availability === "unsupported" ? "no" : `fewer than ${section.minItems}`} in-window item(s)`;
      gaps.push(`${section.key}: ${availability} at grade(s) ${compressGrades(at.map((g) => g.grade))} (${codes}: ${detail})`);
    }
  }
  if (outside > 0) {
    gaps.push(
      `serving clamp: ${outside} item(s) have authored |b| > ${MAX_ABS_DIFFICULTY} and are served flattened to ` +
        `±${MAX_ABS_DIFFICULTY} (estimates at the clamp are floor/ceiling-bound)`,
    );
  }
  for (const [method, m] of Object.entries(byMethod)) {
    if (m.zeroSample > 0) {
      gaps.push(`calibration: ${m.zeroSample} of ${items.length} item(s) are ${method} with sample size 0 (not field-calibrated)`);
    }
  }
  if (withoutIrt > 0) {
    gaps.push(
      `no IRT: ${withoutIrt} item(s) carry no IRT parameters (non-academic tasks); the bank tables cannot store them ` +
        `(irt_a / irt_b are NOT NULL) and the importer refuses them`,
    );
  }
  if (notServedAsScoredAcademic > 0) {
    gaps.push(
      `not served as scored academic items: ${notServedAsScoredAcademic} item(s) record a non-academic measure or a ` +
        `content language other than "${SERVED_CONTENT_LANGUAGE}" — legacy selection never serves them; discovery-v1 serves an ` +
        `SEL task only in the SEL section (no Speech learner tasks in ${bp.version}) and nothing outside "${SERVED_CONTENT_LANGUAGE}"`,
    );
  }

  return {
    blueprint: {
      version: bp.version,
      hash: coverageBlueprintHash(bp),
      provisionalPolicy: DISCOVERY_V1_PROVISIONAL_POLICY,
    },
    items: { total: items.length, bySubject, bySectionGrade, excludedBySubjectGrade, withoutIrt },
    surfaces,
    contentColumns: {
      measure: measures,
      contentLanguage: contentLanguages,
      responseModes,
      withRubric,
      notServedAsScoredAcademic,
    },
    accessPaths: { lightReading, modalities, auditoryBySection },
    calibration: { byMethod, runIds: [...runIds].sort() },
    servingClamp: { maxAbsDifficulty: MAX_ABS_DIFFICULTY, outside, bySubjectGrade: clampBySubjectGrade },
    gradeCoverage,
    eligibility,
    gaps,
  };
}

const UNCALIBRATED_POLICY =
  "frozen-bank rows always carry IRT parameters and are served whatever their calibration method " +
  "(authored_provisional items back only a provisional claim); only an item with no IRT parameters " +
  "(a bank JSON only) is excluded, as uncalibrated_no_irt";

/** Tally the items a selection may serve, and the ones it leaves out by reason. */
function eligibleBreakdown(
  items: readonly InventoryItem[],
  exclusionOf: (it: { subject: string; measure: string | null; contentLanguage: string | null; hasIrt: boolean }) => ItemExclusionReason | null,
): EligibleItemBreakdown {
  const out: EligibleItemBreakdown = {
    eligible: 0,
    bySubject: {},
    byGrade: {},
    bySubjectGrade: {},
    byDifficultyBand: {},
    bySubjectDifficultyBand: {},
    byContentLanguage: {},
    byResponseMode: {},
    bySupportMode: {},
    byCalibrationMethod: {},
    excluded: { total: 0, byReason: {}, byReasonSubject: {} },
  };
  for (const it of items) {
    const reason = exclusionOf({
      subject: it.subject,
      measure: it.measure ?? null,
      contentLanguage: it.contentLanguage ?? null,
      hasIrt: it.irtB !== null,
    });
    if (reason !== null) {
      out.excluded.total += 1;
      out.excluded.byReason[reason] = (out.excluded.byReason[reason] ?? 0) + 1;
      bump((out.excluded.byReasonSubject[reason] ??= {}), it.subject);
      continue;
    }
    out.eligible += 1;
    const grade = gradeKey(it.gradeBand);
    const band = difficultyBandOf(it.irtB);
    bump(out.bySubject, it.subject);
    bump(out.byGrade, grade);
    bump((out.bySubjectGrade[it.subject] ??= {}), grade);
    bump(out.byDifficultyBand, band);
    bump((out.bySubjectDifficultyBand[it.subject] ??= {}), band);
    bump(out.byContentLanguage, it.contentLanguage ?? "unrecorded");
    if (it.responseModes && it.responseModes.length > 0) for (const m of it.responseModes) bump(out.byResponseMode, m);
    else bump(out.byResponseMode, "unrecorded");
    // The supported-retest prompt the item serves (baseline-bank.ts `supportForItem`).
    const hasHint = it.hints.some((h) => typeof h === "string" && h.trim().length > 0);
    bump(out.bySupportMode, hasHint ? "support_prompt:hint" : "support_prompt:worked_example");
    if (it.modalities.includes("auditory")) bump(out.bySupportMode, "auditory_path");
    if (it.lightReading) bump(out.bySupportMode, "light_reading");
    bump(out.byCalibrationMethod, it.calibrationMethod);
  }
  return out;
}

/* ------------------------------- Sources -------------------------------- */

/** The inventory of a bank JSON file (offline CI; no database). */
export function bankInventoryFromFile(bank: BankJsonFile, filePath: string): BankInventoryReport {
  const items = inventoryItemsFromBankJson(bank);
  return {
    inventoryVersion: BANK_INVENTORY_VERSION,
    source: { kind: "file", path: filePath },
    bankId: bank.bankId,
    versions: [],
    winning: { production: null, nonProduction: null },
    versionOrdering: null,
    selection: null,
    inspected: { version: bank.version, reviewState: "file", frozen: false, selectedBy: "file" },
    integrity: {
      storedContentHash: null,
      recomputedContentHash: recomputeImportContentHash(bank.bankId, bank.version, items),
      contentHashMatches: null,
      servingDigest: servingDigest(bank.bankId, bank.version, items),
    },
    ...tabulateInventory(items),
  };
}

/**
 * The winner under the PRE-SEMVER serving rule — `loadFrozenBank` before it
 * ordered by `compareBankVersions`: the database's own `ORDER BY version
 * DESC` over the varchar (collation order: `v2.0.0` above `v10.0.0`,
 * `v2.0.0-hotfix` above `v2.0.0`), then the first approved frozen row;
 * outside production/staging, the first frozen row when none is approved.
 * `dbOrderedFrozen` must be the bank's frozen rows in exactly that database
 * order.
 *
 * Reported because sessions persist no `bankVersion` until Phase 3: where
 * this winner differs from the semver one, deploying the semver rule moves
 * every unpinned in-flight session's rebuild to another bank, and its pinned
 * snapshot hash then fails verification (bank_snapshot_mismatch).
 */
export function preSemverServingVersion<V extends BankVersionCandidate>(
  dbOrderedFrozen: readonly V[],
  opts: { prodLike: boolean },
): V | null {
  const approved = dbOrderedFrozen.find((v) => v.reviewState === "approved");
  if (approved) return approved;
  if (dbOrderedFrozen.length > 0 && !opts.prodLike) return dbOrderedFrozen[0];
  return null;
}

/**
 * The inventory of a bank in the database. Reads only the two bank tables:
 * the bank's version rows, per-version item counts, and the inspected
 * version's items. `version` inspects that version whatever its state;
 * otherwise the production-rule winner (falling back to the dev/test-rule
 * winner when nothing is approved, which the report says).
 */
export async function bankInventoryReport(
  db: any,
  opts: { bankId?: string; version?: string } = {},
): Promise<BankInventoryReport> {
  const bankId = opts.bankId ?? BASELINE_BANK_ID;
  // In the database's own version order: the pre-semver rule is judged on it.
  const rows: any[] = await db
    .select()
    .from(assessmentBankVersions)
    .where(eq(assessmentBankVersions.bankId, bankId))
    .orderBy(desc(assessmentBankVersions.version));
  const counts: Array<{ bankVersionId: string; n: number }> =
    rows.length === 0
      ? []
      : await db
          .select({ bankVersionId: assessmentBankItems.bankVersionId, n: count() })
          .from(assessmentBankItems)
          .where(
            inArray(
              assessmentBankItems.bankVersionId,
              rows.map((r) => r.id),
            ),
          )
          .groupBy(assessmentBankItems.bankVersionId);
  const itemCount = new Map(counts.map((c) => [c.bankVersionId, Number(c.n)]));
  const ordered = [...rows].sort((a, b) => compareBankVersions(b.version, a.version));
  const versions: InventoryVersionRow[] = ordered.map((r) => ({
    version: r.version,
    reviewState: r.reviewState,
    frozen: Boolean(r.frozen),
    frozenAt: r.frozenAt ? new Date(r.frozenAt).toISOString() : null,
    contentHash: r.contentHash ?? null,
    itemCount: itemCount.get(r.id) ?? 0,
  }));
  const frozen = ordered.filter((r) => r.frozen === true);
  // THE serving rule (the coverage-monotonic default `loadFrozenBank` serves
  // by): a newer approved version that would give up a pool is held.
  const productionSelection = await selectDefaultBankVersionFromDb<any>(db, bankId, frozen, { prodLike: true });
  const production = productionSelection?.row ?? null;
  const nonProduction = (await selectDefaultBankVersionFromDb<any>(db, bankId, frozen, { prodLike: false }))?.row ?? null;
  const heldByVersion = new Map((productionSelection?.held ?? []).map((h) => [h.row.version as string, h]));
  const excludedVersions: NonNullable<BankInventoryReport["selection"]>["excludedVersions"] = [];
  for (const r of ordered) {
    if (production && r.version === production.version) continue;
    const items = itemCount.get(r.id) ?? 0;
    const held = heldByVersion.get(r.version);
    if (r.frozen !== true) excludedVersions.push({ version: r.version, reason: "unfrozen", items });
    else if (r.reviewState !== "approved") excludedVersions.push({ version: r.version, reason: "unapproved", items });
    else if (held) {
      excludedVersions.push({
        version: r.version,
        reason: held.reason,
        items,
        keeps: held.keeps,
        lostScopes: held.lostScopes,
        lostSummary: summarizeReach(held.lostScopes),
      });
    } else excludedVersions.push({ version: r.version, reason: "superseded", items });
  }
  const excludedItemsByReason: Partial<Record<VersionExclusionReason, number>> = {};
  for (const v of excludedVersions) excludedItemsByReason[v.reason] = (excludedItemsByReason[v.reason] ?? 0) + v.items;
  const dbOrderedFrozen = rows.filter((r) => r.frozen === true);
  const preSemverWinning = {
    production: preSemverServingVersion(dbOrderedFrozen, { prodLike: true })?.version ?? null,
    nonProduction: preSemverServingVersion(dbOrderedFrozen, { prodLike: false })?.version ?? null,
  };
  const flips = (
    [
      ["production/staging", production?.version ?? null, preSemverWinning.production],
      ["dev/test", nonProduction?.version ?? null, preSemverWinning.nonProduction],
    ] as const
  ).filter(([, now, before]) => now !== before);

  let inspectedRow: any = null;
  let selectedBy: "requested" | "winning_production" | "winning_non_production" = "winning_production";
  if (opts.version !== undefined) {
    inspectedRow = ordered.find((r) => r.version === opts.version) ?? null;
    if (!inspectedRow) throw new Error(`bank inventory: ${bankId}@${opts.version} does not exist`);
    selectedBy = "requested";
  } else if (production) {
    inspectedRow = production;
  } else if (nonProduction) {
    inspectedRow = nonProduction;
    selectedBy = "winning_non_production";
  }

  const items: InventoryItem[] = inspectedRow
    ? (
        await db
          .select()
          .from(assessmentBankItems)
          .where(eq(assessmentBankItems.bankVersionId, inspectedRow.id))
      ).map(inventoryItemFromRow)
    : [];
  const tabulated = tabulateInventory(items);
  const report: BankInventoryReport = {
    inventoryVersion: BANK_INVENTORY_VERSION,
    source: { kind: "db" },
    bankId,
    versions,
    winning: { production: production?.version ?? null, nonProduction: nonProduction?.version ?? null },
    versionOrdering: { preSemverWinning, differs: flips.length > 0 },
    selection: {
      rule: BANK_DEFAULT_RULE,
      excludedVersions,
      excludedItemsByReason,
      acceptedNarrowing: (productionSelection?.acceptedNarrowing ?? []).map((a) => ({
        version: a.row.version,
        replaced: a.replaced,
        approvalRef: a.approvalRef,
        lostSummary: summarizeReach(a.lostScopes),
      })),
    },
    inspected: inspectedRow
      ? {
          version: inspectedRow.version,
          reviewState: inspectedRow.reviewState,
          frozen: Boolean(inspectedRow.frozen),
          selectedBy,
        }
      : null,
    integrity: null,
    ...tabulated,
  };
  for (const [rule, now, before] of [...flips].reverse()) {
    report.gaps.unshift(
      `version order (${rule} rule): this build serves ${now ?? "nothing"}; the pre-semver (lexical) rule served ` +
        `${before ?? "nothing"}. Sessions persist no bankVersion until Phase 3, so after deploy an unpinned ` +
        `in-flight session started on ${before ?? "nothing"} rebuilds on ${now ?? "nothing"} and fails snapshot ` +
        `verification (bank_snapshot_mismatch)`,
    );
  }
  for (const v of excludedVersions) {
    if (v.reason !== "narrower_than_serving_default") continue;
    report.gaps.push(
      `default rule (${BANK_DEFAULT_RULE}): ${v.version} is approved and frozen but is NOT served (${v.reason}) — it would ` +
        `give up ${v.lostScopes?.length ?? 0} scope(s) ${v.keeps} serves: ${(v.lostSummary ?? []).join("; ")}. ${v.keeps} keeps serving`,
    );
  }
  for (const r of productionSelection?.rejectedNarrowing ?? []) {
    report.gaps.push(
      `default rule (${BANK_DEFAULT_RULE}): refused AIVO_BASELINE_BANK_ACCEPT_NARROWER entry "${r.raw}" (${r.reason}); requires "<bankId>@<version>;approval=<ref>"`,
    );
  }
  for (const a of report.selection?.acceptedNarrowing ?? []) {
    report.gaps.push(
      `default rule (${BANK_DEFAULT_RULE}): ${a.version} replaced ${a.replaced} by operator acceptance ` +
        `(AIVO_BASELINE_BANK_ACCEPT_NARROWER, approval=${a.approvalRef}) although narrower: ${a.lostSummary.join("; ")}`,
    );
  }
  if (inspectedRow) {
    const recomputed = recomputeImportContentHash(bankId, inspectedRow.version, items);
    const stored = inspectedRow.contentHash ?? null;
    report.integrity = {
      storedContentHash: stored,
      recomputedContentHash: recomputed,
      contentHashMatches: stored === null ? null : stored === recomputed,
      servingDigest: servingDigest(bankId, inspectedRow.version, items),
    };
    if (stored !== null && stored !== recomputed) {
      report.gaps.unshift(
        `integrity: stored content hash ${stored} != recomputed ${recomputed} — the frozen rows no longer match what was imported`,
      );
    }
  }
  if (rows.length === 0) report.gaps.unshift(`no versions of bank ${bankId} exist`);
  else if (!production) report.gaps.unshift(`no frozen APPROVED version of ${bankId}: production/staging serve nothing`);
  return report;
}

/* ------------------------------ Rendering ------------------------------- */

/** The operator-facing text rendering (the CLI's default output). */
export function renderBankInventory(r: BankInventoryReport): string {
  const lines: string[] = [];
  const kv = (m: Record<string, number>) =>
    Object.entries(m)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([k, v]) => `${k} ${v}`)
      .join(", ") || "none";
  lines.push(`Assessment bank inventory (${r.inventoryVersion}) — source: ${r.source.kind === "file" ? `file ${r.source.path}` : "database"}`);
  lines.push(`bank: ${r.bankId}`);
  if (r.source.kind === "db") {
    lines.push(
      `versions: ${
        r.versions.map((v) => `${v.version} [${v.reviewState}${v.frozen ? ", frozen" : ", NOT frozen"}, ${v.itemCount} items]`).join("; ") ||
        "none"
      }`,
    );
    lines.push(`winning (production/staging rule): ${r.winning.production ?? "none"}; (dev/test rule): ${r.winning.nonProduction ?? "none"}`);
    if (r.versionOrdering) {
      const before = r.versionOrdering.preSemverWinning;
      lines.push(
        `winning before the semver rule (lexical order): ${before.production ?? "none"}; (dev/test rule): ${before.nonProduction ?? "none"}` +
          (r.versionOrdering.differs ? " — DIFFERS from this build (see gaps)" : " — same"),
      );
    }
  }
  if (r.inspected) lines.push(`inspected: ${r.inspected.version} (${r.inspected.selectedBy})`);
  if (r.integrity) {
    lines.push(
      `content hash: stored ${r.integrity.storedContentHash ?? "n/a"}; recomputed ${r.integrity.recomputedContentHash}` +
        (r.integrity.contentHashMatches === null ? "" : r.integrity.contentHashMatches ? " (match)" : " (MISMATCH)"),
    );
    lines.push(`serving digest: ${r.integrity.servingDigest}`);
  }
  lines.push(`coverage blueprint: ${r.blueprint.version} ${r.blueprint.hash} (provisional: ${r.blueprint.provisionalPolicy.signOff})`);
  lines.push(
    `items: ${r.items.total} (${kv(r.items.bySubject)})` +
      (r.items.withoutIrt > 0 ? `; ${r.items.withoutIrt} without IRT parameters (non-academic)` : ""),
  );
  const header = ["section".padEnd(18), ...INVENTORY_GRADES.map((g) => g.padStart(3)), UNGRADED.padStart(9), "total".padStart(6)];
  lines.push("section x grade:");
  lines.push(`  ${header.join("")}`);
  const row = (label: string, cells: Record<string, number>) => {
    const total = Object.values(cells).reduce((a, b) => a + b, 0);
    return `  ${label.padEnd(18)}${INVENTORY_GRADES.map((g) => String(cells[g] ?? 0).padStart(3)).join("")}${String(cells[UNGRADED] ?? 0).padStart(9)}${String(total).padStart(6)}`;
  };
  for (const [section, cells] of Object.entries(r.items.bySectionGrade)) lines.push(row(section, cells));
  for (const [subject, cells] of Object.entries(r.items.excludedBySubjectGrade)) lines.push(row(`(${subject})`, cells));
  lines.push(`  (parenthesised rows are out of the Discovery blueprint: never administered, never counted)`);
  lines.push(`surfaces: ${kv(r.surfaces)}`);
  lines.push(`measure: ${kv(r.contentColumns.measure)} (unrecorded = academic_irt)`);
  lines.push(`response modes: ${kv(r.contentColumns.responseModes)}`);
  lines.push(`language: ${kv(r.contentColumns.contentLanguage)} (unrecorded = served as "${SERVED_CONTENT_LANGUAGE}")`);
  lines.push(
    `rubric: ${r.contentColumns.withRubric} item(s); not served as scored academic items: ${r.contentColumns.notServedAsScoredAcademic}`,
  );
  lines.push(`access paths: lightReading ${r.accessPaths.lightReading}; modalities ${kv(r.accessPaths.modalities)}`);
  lines.push(
    `calibration: ${
      Object.entries(r.calibration.byMethod)
        .map(([m, c]) => `${m} ${c.items} (sample size ${c.sampleSizeMin}-${c.sampleSizeMax}, ${c.zeroSample} at 0)`)
        .join("; ") || "none"
    }; run ids: ${r.calibration.runIds.join(", ") || "none"}`,
  );
  lines.push(`serving clamp |b| <= ${r.servingClamp.maxAbsDifficulty}: ${r.servingClamp.outside} item(s) outside`);
  lines.push("per-grade blueprint coverage (A available, t thin, - unsupported; * = start blocked):");
  lines.push(`  grade ${Object.keys(r.gradeCoverage[0]?.sections ?? {}).map((s) => s.padStart(12)).join("")}`);
  const mark = { available: "A", thin: "t", unsupported: "-" } as const;
  for (const g of r.gradeCoverage) {
    lines.push(
      `  ${(g.grade + (g.adequate ? "" : "*")).padEnd(6)}${Object.values(g.sections)
        .map((s) => `${mark[s.availability]}(${s.inWindow})`.padStart(12))
        .join("")}`,
    );
  }
  if (r.selection) {
    lines.push(`default rule: ${r.selection.rule} (a newer approved version serves only when it keeps every pool the default serves)`);
    lines.push(
      `versions NOT served to a new baseline (production/staging): ${
        r.selection.excludedVersions
          .map((v) => `${v.version} [${v.reason}, ${v.items} items${v.keeps ? `, ${v.keeps} keeps serving` : ""}]`)
          .join("; ") || "none"
      }`,
    );
    lines.push(`  items excluded with their version, by reason: ${kv(r.selection.excludedItemsByReason as Record<string, number>)}`);
  }
  const inOrder = (m: Record<string, number>, order: readonly string[]) =>
    [...order.filter((k) => k in m), ...Object.keys(m).filter((k) => !order.includes(k)).sort()]
      .map((k) => `${k} ${m[k]}`)
      .join(", ") || "none";
  for (const [selection, e] of [
    ["legacy", r.eligibility.legacy],
    ["discovery-v1", r.eligibility["discovery-v1"]],
  ] as const) {
    lines.push(`eligible items, ${selection} selection: ${e.eligible} of ${r.items.total}`);
    lines.push(`  by subject: ${kv(e.bySubject)}`);
    lines.push(`  by grade: ${inOrder(e.byGrade, [...INVENTORY_GRADES, UNGRADED])}`);
    lines.push(`  by difficulty band: ${inOrder(e.byDifficultyBand, [...DIFFICULTY_BANDS, NO_DIFFICULTY_BAND])}`);
    lines.push(`  by content language: ${kv(e.byContentLanguage)} (unrecorded = served as "${SERVED_CONTENT_LANGUAGE}")`);
    lines.push(`  by response mode: ${kv(e.byResponseMode)}`);
    lines.push(`  by support mode (not exclusive): ${kv(e.bySupportMode)}`);
    lines.push(`  by calibration method: ${kv(e.byCalibrationMethod)}`);
    lines.push(
      `  excluded: ${e.excluded.total}` +
        (e.excluded.total > 0
          ? ` — ${ITEM_EXCLUSION_REASONS.filter((reason) => e.excluded.byReason[reason])
              .map((reason) => `${reason} ${e.excluded.byReason[reason]} (${kv(e.excluded.byReasonSubject[reason] ?? {})})`)
              .join("; ")}`
          : ""),
    );
  }
  lines.push(`  uncalibrated policy: ${r.eligibility.uncalibratedPolicy}`);
  lines.push("gaps:");
  for (const gap of r.gaps) lines.push(`  - ${gap}`);
  if (r.gaps.length === 0) lines.push("  (none)");
  return lines.join("\n");
}
