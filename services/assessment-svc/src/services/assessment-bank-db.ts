/**
 * DB-backed baseline bank: the versioned, curriculum-reviewed assessment bank
 * with AUTHORED distractors and CALIBRATED IRT parameters (assessment_bank_*).
 *
 * This replaces the code-seed fallback (synthetic distractors + grade-band
 * proxy difficulty) as the production source. The seed remains available only
 * as a dev/test double; `buildBaselineSnapshotFromDb` fails closed in
 * production/staging when no frozen bank version is present, so a synthetic
 * bank can never ship.
 *
 * A frozen bank version is immutable, so its items are cached in-process by
 * bankId@version. Item selection per (subject, grade band) is deterministic by
 * learnerId, so the snapshot content hash is stable across start/respond/
 * finalize (verifySnapshot rejects drift).
 *
 * Two selection algorithms, chosen by the session's persisted
 * `bankParams.selectionVersion` (contract §1.9):
 *   - absent       → the legacy per-raw-subject near pool, byte-identical, so
 *                    every in-flight session's pinned snapshot hash verifies;
 *   - "discovery-v1" → the four-area coverage-blueprint selection
 *                    (`buildDiscoverySnapshot`): out-of-blueprint subjects
 *                    dropped, a prerequisite ladder below the enrolled grade,
 *                    SEL items tagged as `sel_task` candidates (a tag only —
 *                    see step 4 of `buildDiscoverySnapshot`), readiness
 *                    judged before AND after selection.
 *
 * Both consider only items the snapshot can honestly serve: an item whose
 * recorded `measure` (migration 0297) is not academic is never handed to the
 * legacy selection, which scores everything it serves, and an item recorded
 * in another content language is never put in an "en" snapshot. Items
 * imported before 0297 record neither (NULL) and are all eligible, so every
 * existing bank selects byte-identically (`servesAsScoredAcademicItem`).
 */
import { and, desc, eq } from "drizzle-orm";
import { assessmentBankVersions, assessmentBankItems } from "@aivo/db";
import type { DiscoverySectionKey } from "@aivo/aivo-intelligence-contracts";
import { makeSnapshot, type BankSnapshot, type ScoredBankItem, type SnapshotItemRole } from "./baseline-bank.js";
import { difficultyForItem } from "./baseline-difficulty.js";
import { snapshotContentLanguage } from "./placement-locale.js";
import {
  assessBankCoverage,
  assessCoverageBlueprint,
  assessSnapshotCoverage,
  blueprintReportAsBankCoverage,
  BankInsufficientError,
  GRADE_WINDOW,
  inBlueprintWindow,
  parseGrade,
  prerequisiteLadderGrades,
} from "./baseline-bank-readiness.js";
import {
  DISCOVERY_COVERAGE_BLUEPRINT_V1,
  sectionForBankSubject,
  type DiscoveryCoverageBlueprint,
} from "./discovery-coverage-blueprint.js";

export const BASELINE_BANK_ID = "baseline-core";

/**
 * Selection algorithms a session can pin in `bankParams.selectionVersion`.
 * Absence means the legacy algorithm; anything else is refused (fail closed),
 * never guessed.
 */
export const BASELINE_SELECTION_VERSIONS = ["discovery-v1"] as const;
export type BaselineSelectionVersion = (typeof BASELINE_SELECTION_VERSIONS)[number];

/** The coverage blueprint each selection version selects against. */
const SELECTION_BLUEPRINTS: Readonly<Record<BaselineSelectionVersion, DiscoveryCoverageBlueprint>> = {
  "discovery-v1": DISCOVERY_COVERAGE_BLUEPRINT_V1,
};

interface LoadedItem {
  itemKey: string;
  subject: string;
  skillId: string;
  /**
   * Skill-graph identity (BD-3): the @aivo/skill-graphs catalogue id this
   * item measures (null = not adjudicated yet — never guessed), the graph
   * sub-domain grouping, and the authored standards code (stored since the
   * schema existed and previously DROPPED at this boundary).
   */
  graphSkillId: string | null;
  subDomain: string | null;
  standardCode: string | null;
  gradeBand: string | null;
  surface: string;
  prompt: string;
  choices: Array<{ id: string; label: string }>;
  answerKey: string;
  hints: string[];
  modalities: string[];
  lightReading: boolean;
  irtA: number;
  irtB: number;
  /** IRT 3-PL guessing (GL-A5-3). Stored since the bank schema existed
   *  (assessment_bank_items.irt_c) and previously dropped on load. */
  irtC: number;
  /**
   * WS4 — calibration provenance, previously dropped at the DB boundary
   * (assessment_bank_items.calibration_method / calibration_run_id existed
   * but were never selected). "authored" is the reviewed-authored default.
   */
  calibrationMethod: string;
  calibrationRunId: string | null;
  /**
   * Four-area Discovery content columns (migration 0297). NULL = not
   * recorded — every item imported before 0297 (all of v1 / v2), which is
   * served exactly as before: an academic_irt item in "en".
   */
  measure: string | null;
  contentLanguage: string | null;
}

interface LoadedBank {
  version: string;
  contentHash: string;
  items: LoadedItem[];
}

const cache = new Map<string, LoadedBank>();

/** Production / staging: only approved banks serve, and the dev seed never does. */
export function isProdLike(): boolean {
  return process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging";
}

/* --------------------------- Version ordering ---------------------------- */

interface ParsedBankVersion {
  core: [number, number, number];
  prerelease: string[];
}

/** `v1.2.3`, `1.2.3`, `v1.2.3-rc.1`, `v1.2.3+build` → parts; anything else → null. */
function parseBankVersion(raw: string): ParsedBankVersion | null {
  const m = /^[vV]?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(raw).trim());
  if (!m) return null;
  return {
    core: [Number(m[1]), Number(m[2]), Number(m[3])],
    prerelease: m[4] ? m[4].split(".") : [],
  };
}

/** SemVer 2.0.0 §11 prerelease precedence (a release outranks its prereleases). */
function comparePrerelease(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return (a.length === 0 ? 1 : 0) - (b.length === 0 ? 1 : 0);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const an = /^\d+$/.test(a[i]);
    const bn = /^\d+$/.test(b[i]);
    if (an && bn) {
      const d = Number(a[i]) - Number(b[i]);
      if (d !== 0) return Math.sign(d);
    } else if (an !== bn) {
      return an ? -1 : 1; // numeric identifiers rank below alphanumeric ones
    } else if (a[i] !== b[i]) {
      return a[i] < b[i] ? -1 : 1;
    }
  }
  return 0;
}

/**
 * Bank-version precedence, SEMVER-correct (critic S10): `v10.0.0` outranks
 * `v2.0.0`, a release outranks its own prereleases. `assessment_bank_versions
 * .version` is a varchar, so the SQL `ORDER BY version DESC` the loader used
 * to trust is LEXICAL — it sorts `v10.0.0` BELOW `v2.0.0` and would serve the
 * older bank forever once a tenth major version existed. A version string
 * that is not semver ranks below every semver one (a malformed label never
 * wins); ties (and two malformed labels) fall back to lexical order so the
 * result is always deterministic. Returns <0 / 0 / >0 like a comparator.
 */
export function compareBankVersions(a: string, b: string): number {
  const pa = parseBankVersion(a);
  const pb = parseBankVersion(b);
  if (pa && !pb) return 1;
  if (!pa && pb) return -1;
  if (pa && pb) {
    for (let i = 0; i < 3; i += 1) {
      const d = pa.core[i] - pb.core[i];
      if (d !== 0) return Math.sign(d);
    }
    const pre = comparePrerelease(pa.prerelease, pb.prerelease);
    if (pre !== 0) return pre;
  }
  return a === b ? 0 : a < b ? -1 : 1;
}

/** A frozen version row as the loader (and the bank inventory) sees it. */
export interface BankVersionCandidate {
  version: string;
  reviewState: string;
}

/**
 * THE serving rule, shared by `loadFrozenBank` and the operational bank
 * inventory so both always name the same winner:
 *   - pinned (`version` given): exactly that frozen row; served when
 *     approved, or — outside production/staging only — when pending (with the
 *     same loud warning as the latest rule);
 *   - latest: the semver-highest APPROVED frozen row; outside
 *     production/staging, the semver-highest frozen row of any review state
 *     when none is approved.
 * `frozenVersions` must already be the FROZEN rows of one bankId.
 */
export function selectServingBankVersion<V extends BankVersionCandidate>(
  frozenVersions: readonly V[],
  opts: { version?: string; prodLike: boolean },
): { row: V; unreviewed: boolean } | null {
  if (opts.version !== undefined) {
    const row = frozenVersions.find((v) => v.version === opts.version);
    if (!row) return null;
    if (row.reviewState === "approved") return { row, unreviewed: false };
    return opts.prodLike ? null : { row, unreviewed: true };
  }
  const ordered = [...frozenVersions].sort((a, b) => compareBankVersions(b.version, a.version));
  const approved = ordered.find((v) => v.reviewState === "approved");
  if (approved) return { row: approved, unreviewed: false };
  if (ordered.length > 0 && !opts.prodLike) return { row: ordered[0], unreviewed: true };
  return null;
}

/**
 * Load a FROZEN, REVIEW-APPROVED bank version + items (cached per
 * bankId@version).
 *
 * Fixes that live here (AIVO-P0-06 follow-through):
 *   1. Latest-version selection. The old query ordered by version ASCENDING
 *      and took the first row — correct only while exactly one version
 *      existed; the moment v2 was imported it would have served the OLDEST
 *      bank forever. "Latest" is now SEMVER-latest (`compareBankVersions`),
 *      not the varchar's lexical order.
 *   2. The review gate. Production/staging serve ONLY review_state='approved'
 *      versions: a frozen-but-pending bank (e.g. v2's 309 AI-authored items
 *      awaiting human curriculum review) is pinned and reviewable but must
 *      not reach children. Dev/test fall back to the latest frozen version
 *      with a loud warning so the pending bank is exercisable locally.
 *   3. Pinning (contract §6). With `version`, EXACTLY that frozen row is
 *      loaded — so a session rebuilding its snapshot keeps the bank it
 *      started on even after a newer version is approved — or null when it
 *      is not servable here; the latest rule is never substituted for it.
 *      The cache is keyed bankId@version (`@latest` for the unpinned rule),
 *      so a pinned load never answers from another version's entry.
 */
export async function loadFrozenBank(
  db: any,
  bankId = BASELINE_BANK_ID,
  version?: string,
): Promise<LoadedBank | null> {
  const cacheKey = `${bankId}@${version ?? "latest"}`;
  if (cache.has(cacheKey)) return cache.get(cacheKey)!;
  // The SQL order is only a deterministic pre-order; `selectServingBankVersion`
  // decides by semver precedence.
  const frozenVersions = await db
    .select()
    .from(assessmentBankVersions)
    .where(and(eq(assessmentBankVersions.bankId, bankId), eq(assessmentBankVersions.frozen, true)))
    .orderBy(desc(assessmentBankVersions.version));
  const serving = selectServingBankVersion<any>(frozenVersions, { version, prodLike: isProdLike() });
  if (!serving) return null;
  const selected = serving.row;
  if (serving.unreviewed) {
    console.warn(
      `[assessment-svc] serving UNREVIEWED bank ${bankId}@${selected.version} ` +
        `(review_state=${selected.reviewState}) because NODE_ENV is not production/staging.`,
    );
  }
  const rows = await db
    .select()
    .from(assessmentBankItems)
    .where(eq(assessmentBankItems.bankVersionId, selected.id));
  const items: LoadedItem[] = rows.map((r: any) => ({
    itemKey: r.itemKey,
    subject: r.subject,
    skillId: r.skillId,
    graphSkillId: typeof r.graphSkillId === "string" && r.graphSkillId ? r.graphSkillId : null,
    subDomain: typeof r.subDomain === "string" && r.subDomain ? r.subDomain : null,
    standardCode: typeof r.standardCode === "string" && r.standardCode ? r.standardCode : null,
    gradeBand: r.gradeBand ?? null,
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
    calibrationMethod: typeof r.calibrationMethod === "string" && r.calibrationMethod ? r.calibrationMethod : "authored",
    calibrationRunId: r.calibrationRunId ?? null,
    measure: typeof r.measure === "string" ? r.measure : null,
    contentLanguage: typeof r.contentLanguage === "string" ? r.contentLanguage : null,
  }));
  const bank: LoadedBank = { version: selected.version, contentHash: selected.contentHash, items };
  cache.set(cacheKey, bank);
  return bank;
}

/* ------------------------ Serving eligibility ---------------------------- */

/**
 * The source language items are authored in, and so the language every
 * snapshot is served in today: the snapshot's `contentLanguage` is decided per
 * subject by the locale certification gate (`snapshotContentLanguage`,
 * K-T0), which serves the source language until a subject's placement items
 * are certified AND reviewed in the learner's language (K-T4).
 */
export const SERVED_CONTENT_LANGUAGE = "en";

/**
 * Whether an item may be served as a SCORED ACADEMIC item in a snapshot
 * (legacy selection scores every item it serves; the adult capability counts
 * what legacy selection could serve): its measure is the academic one and its
 * content is in the served language. NULL = not recorded = an item imported
 * before migration 0297 — eligible, so every existing bank (v1 / v2 and any
 * deployed one) selects byte-identically and in-flight snapshot hashes keep
 * verifying. Only an item whose recorded measure / language says otherwise —
 * a reviewed Speech or SEL task, content in another language — is excluded:
 * contract §1.2 forbids an academic Speech / SEL score.
 */
export function servesAsScoredAcademicItem(it: { measure: string | null; contentLanguage: string | null }): boolean {
  return (it.measure === null || it.measure === "academic_irt") && servesInSnapshotLanguage(it);
}

function servesInSnapshotLanguage(it: { contentLanguage: string | null }): boolean {
  return it.contentLanguage === null || it.contentLanguage === SERVED_CONTENT_LANGUAGE;
}

/**
 * `discovery-v1` eligibility: in the served language, and either academic
 * (NULL / academic_irt) or carrying exactly its blueprint section's measure
 * (an SEL task in the SEL section). A Speech task's section has no learner
 * tasks, so it is never selected either way. The bank inventory judges its
 * per-grade blueprint coverage over the same items.
 */
export function servesInDiscoverySection(
  it: { subject: string; measure: string | null; contentLanguage: string | null },
  bp: DiscoveryCoverageBlueprint,
): boolean {
  if (!servesInSnapshotLanguage(it)) return false;
  if (it.measure === null || it.measure === "academic_irt") return true;
  const key = sectionForBankSubject(it.subject);
  return key !== null && bp.sections.some((s) => s.key === key && s.measure === it.measure);
}

/** Deterministic 32-bit hash for stable per-learner item selection. */
function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function toScored(item: LoadedItem, learnerGradeBand: string | null): ScoredBankItem {
  // AUTHORED calibrated IRT drives difficulty (activates the authored_irt
  // path); no runtime synthesis.
  const { difficulty, discrimination, guessing } = difficultyForItem({
    skillId: item.skillId,
    learnerGradeBand,
    authoredIrt: { a: item.irtA, b: item.irtB, c: item.irtC },
  });
  const modalities = (item.modalities.length > 0 ? item.modalities : ["visual"]) as ScoredBankItem["baseline"]["modalities"];
  return {
    baseline: {
      id: item.itemKey,
      skillId: item.skillId,
      difficulty,
      modalities,
      lightReading: item.lightReading,
      discrimination,
      ...(guessing !== undefined ? { guessing } : {}),
      subjectId: item.subject,
    },
    prompt: item.prompt,
    choices: item.choices,
    surface: item.surface,
    answerKey: item.answerKey,
    // Calibration provenance travels with the item into the snapshot, the
    // frozen serving instance, and the finalize disclosure (WS4).
    calibrationVersion: item.calibrationRunId
      ? `${item.calibrationMethod}@${item.calibrationRunId}`
      : item.calibrationMethod,
    ...(item.hints.length > 0 ? { hints: item.hints } : {}),
    // Skill-graph identity (BD-3) — hash-excluded server-side metadata; the
    // finalizer writes per-skill evidence from it.
    ...(item.graphSkillId ? { graphSkillId: item.graphSkillId } : {}),
    ...(item.subDomain ? { subDomain: item.subDomain } : {}),
    ...(item.standardCode ? { standardCode: item.standardCode } : {}),
  };
}

export interface BuildFromDbParams {
  learnerId: string;
  gradeBand?: string | null;
  countPerSubject?: number;
  /**
   * The bank version the session pinned at start. Absent = the latest
   * servable version (every session persisted before pinning existed).
   * Present = exactly that version or a `BankVersionUnavailableError` —
   * never another version, never the dev seed.
   */
  bankVersion?: string;
  /**
   * The selection algorithm the session pinned at start. Absent = the legacy
   * algorithm, byte-identical (in-flight snapshot hashes keep verifying);
   * `"discovery-v1"` = the four-area coverage-blueprint selection. Typed as a
   * string because it arrives from persisted session JSON: an unknown value
   * is refused, never guessed.
   */
  selectionVersion?: BaselineSelectionVersion | (string & {});
  /**
   * K-T0: the learner's instruction language, when the caller resolved it.
   * Absent = not resolved (every caller today; K-T4 passes it), so the
   * placement gate is asked for the source language. Either way the
   * snapshot's `contentLanguage` comes from the gate, which serves English
   * until a subject's placement items are reviewed in that language.
   */
  instructionalLocale?: string | null;
}

/**
 * A session pinned a bank version this process cannot serve (absent,
 * unfrozen, or not review-approved in production/staging). Thrown in every
 * environment: substituting another version would score the learner against a
 * bank they did not start on, and the snapshot pin exists to prevent exactly
 * that.
 */
export class BankVersionUnavailableError extends Error {
  readonly code = "bank_version_unavailable";

  constructor(
    readonly bankId: string,
    readonly bankVersion: string,
  ) {
    super(
      `assessment-svc: pinned assessment bank ${bankId}@${bankVersion} is not servable here ` +
        `(absent, unfrozen, or not review-approved in production/staging); refusing to substitute another version.`,
    );
    this.name = "BankVersionUnavailableError";
  }
}

function isBaselineSelectionVersion(v: unknown): v is BaselineSelectionVersion {
  return typeof v === "string" && (BASELINE_SELECTION_VERSIONS as readonly string[]).includes(v);
}

/**
 * Build the baseline snapshot from the frozen DB bank. Returns null when no
 * frozen bank exists AND we're not production (caller falls back to the seed).
 * In production/staging a missing bank throws — the baseline fails closed
 * rather than serving synthetic distractors.
 */
export async function buildBaselineSnapshotFromDb(
  db: any,
  params: BuildFromDbParams,
): Promise<BankSnapshot | null> {
  const selectionVersion = params.selectionVersion;
  if (selectionVersion !== undefined && !isBaselineSelectionVersion(selectionVersion)) {
    throw new Error(
      `assessment-svc: unknown baseline selectionVersion "${String(selectionVersion)}" ` +
        `(known: ${BASELINE_SELECTION_VERSIONS.join(", ")}); refusing to guess a selection algorithm.`,
    );
  }
  const bank = db ? await loadFrozenBank(db, BASELINE_BANK_ID, params.bankVersion) : null;
  if (!bank) {
    if (params.bankVersion !== undefined) throw new BankVersionUnavailableError(BASELINE_BANK_ID, params.bankVersion);
    if (isProdLike()) {
      throw new Error(
        "assessment-svc: no frozen assessment bank found — refusing to serve a baseline from synthetic content in production. Import a curriculum-reviewed bank (pnpm assessment:bank:import).",
      );
    }
    return null;
  }
  if (selectionVersion !== undefined) {
    return buildDiscoverySnapshot(bank, params, SELECTION_BLUEPRINTS[selectionVersion]);
  }
  const gradeBand = params.gradeBand ?? null;
  const countPerSubject = params.countPerSubject ?? 6;

  // BANK ADEQUACY GATE (P0). The check above proves a bank EXISTS; it does not
  // prove the bank can measure THIS learner. The production bank covers 12 of
  // 78 K-12 subject x grade cells with grades 7-12 empty, and selection below
  // buckets by subject only — so without this gate a 9th grader was served
  // kindergarten counting and scored as if it placed them.
  //
  // Fails closed in production/staging (mirroring the missing-bank branch); in
  // dev/test it warns and proceeds so the 12-item demo bank stays usable.
  // Only items legacy selection may score (see servesAsScoredAcademicItem):
  // for every bank imported before migration 0297 this is every item.
  const legacyItems = bank.items.filter(servesAsScoredAcademicItem);
  const coverage = assessBankCoverage(legacyItems, gradeBand);
  if (!coverage.adequate) {
    // The refusal also names each four-area section's gap (additive report
    // field); the legacy decision itself stays `assessBankCoverage`'s.
    if (isProdLike()) {
      throw new BankInsufficientError(
        coverage,
        assessCoverageBlueprint(legacyItems, gradeBand, DISCOVERY_COVERAGE_BLUEPRINT_V1),
      );
    }
    console.warn(
      `[assessment-svc] bank coverage is inadequate for grade band "${gradeBand ?? "unknown"}": ` +
        `${coverage.blockers.join("; ")}. Serving anyway because NODE_ENV is not production/staging.`,
    );
  }

  // GRADE-WINDOW SELECTION. The pool a learner draws from is bounded to
  // +/-GRADE_WINDOW grades of their band (the same window the adequacy gate
  // proved covered): with a full K-12 bank, subject-only rotation would put a
  // kindergarten counting item in a 9th grader's draw. Ungraded items and
  // unknown learner grades keep the whole bank in scope — the gate's rules,
  // mirrored exactly. Within the window, nearest-grade items are preferred so
  // the pool centres on the learner before the CAT walks outward via theta.
  const learnerGrade = parseGrade(gradeBand);
  const inWindow = legacyItems.filter((it) => {
    if (learnerGrade === null) return true;
    const g = parseGrade(it.gradeBand);
    if (g === null) return true;
    // Fixed ±GRADE_WINDOW here on purpose, NOT the env-resolved BX02 window:
    // a legacy session's pinned itemPoolSnapshotHash is re-verified against
    // this rebuild on every respond/finalize, so this selection must stay
    // byte-identical whatever AIVO_DELIVERY_POLICY says at replay time.
    return Math.abs(g - learnerGrade) <= GRADE_WINDOW;
  });

  const bySubject = new Map<string, LoadedItem[]>();
  for (const it of inWindow) {
    const list = bySubject.get(it.subject) ?? [];
    list.push(it);
    bySubject.set(it.subject, list);
  }
  const chosen: LoadedItem[] = [];
  for (const [subject, list] of [...bySubject.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    // Nearest-grade first, then a deterministic rotation seeded by
    // (learnerId, subject) INSIDE each distance band — the same learner
    // always sees the same items (stable content hash) while different
    // learners spread across the band's pool.
    const distance = (it: LoadedItem) => {
      const g = parseGrade(it.gradeBand);
      return learnerGrade === null || g === null ? 0 : Math.abs(g - learnerGrade);
    };
    const sorted = [...list].sort(
      (a, b) => distance(a) - distance(b) || a.itemKey.localeCompare(b.itemKey),
    );
    const offset = hash32(`${params.learnerId}:${subject}`) % sorted.length;
    const take = Math.min(countPerSubject, sorted.length);
    // Rotate within the nearest `take * 2` candidates so selection stays
    // centred on the learner's band instead of wrapping to the window edge.
    const poolSize = Math.min(sorted.length, Math.max(take, take * 2));
    for (let i = 0; i < take; i++) {
      chosen.push(sorted[(offset + i) % poolSize]);
    }
  }
  const items = chosen.map((it) => toScored(it, gradeBand));
  return makeSnapshot({
    bankId: BASELINE_BANK_ID,
    bankVersion: bank.version,
    contentLanguage: snapshotContentLanguage(items, params.instructionalLocale),
    items,
    bankContentHash: bank.contentHash,
  });
}

/* ----------------------- discovery-v1 selection -------------------------- */

/**
 * The near pool of one section: the legacy per-subject rule applied to the
 * section's items — window filter (± the blueprint's `gradeWindow`, which is
 * the legacy GRADE_WINDOW in v1; unknown grades in scope), nearest grade
 * first then itemKey, `take` items rotated by `seed` inside the nearest
 * `2 × take`. Seeded by the section's canonical subject id, so for a bank
 * whose raw subjects are the canonical ids (v2: math, reading, writing) the
 * academic near pools are item-for-item the ones legacy selection drew.
 */
function nearPoolForSection(
  list: readonly LoadedItem[],
  learnerGrade: number | null,
  gradeWindow: number,
  seed: string,
  countPerSubject: number,
): LoadedItem[] {
  const inWindow = list.filter((it) => inBlueprintWindow(learnerGrade, it.gradeBand, gradeWindow));
  if (inWindow.length === 0) return [];
  const distance = (it: LoadedItem) => {
    const g = parseGrade(it.gradeBand);
    return learnerGrade === null || g === null ? 0 : Math.abs(g - learnerGrade);
  };
  const sorted = [...inWindow].sort((a, b) => distance(a) - distance(b) || a.itemKey.localeCompare(b.itemKey));
  const offset = hash32(seed) % sorted.length;
  const take = Math.min(countPerSubject, sorted.length);
  const poolSize = Math.min(sorted.length, Math.max(take, take * 2));
  const out: LoadedItem[] = [];
  for (let i = 0; i < take; i++) out.push(sorted[(offset + i) % poolSize]);
  return out;
}

/**
 * The deterministic prerequisite ladder of one academic section: one approved
 * item per grade g-1 … max(0, g-depth) — below the ±GRADE_WINDOW window when
 * depth > window — rotated inside each grade cell by
 * hash(learnerId:section:grade) and never repeating an item already chosen.
 * A grade with no remaining item is skipped here; the post-selection check
 * (`assessSnapshotCoverage`) reports it.
 */
function prerequisiteLadderForSection(
  list: readonly LoadedItem[],
  learnerGrade: number,
  depth: number,
  learnerId: string,
  section: DiscoverySectionKey,
  taken: ReadonlySet<string>,
): LoadedItem[] {
  const out: LoadedItem[] = [];
  for (const grade of prerequisiteLadderGrades(learnerGrade, depth)) {
    const cell = list
      .filter((it) => parseGrade(it.gradeBand) === grade)
      .sort((a, b) => a.itemKey.localeCompare(b.itemKey));
    if (cell.length === 0) continue;
    const start = hash32(`${learnerId}:${section}:${grade}`) % cell.length;
    for (let j = 0; j < cell.length; j++) {
      const candidate = cell[(start + j) % cell.length];
      if (!taken.has(candidate.itemKey)) {
        out.push(candidate);
        break;
      }
    }
  }
  return out;
}

/**
 * `discovery-v1` selection (contract §6), for sessions whose persisted
 * `bankParams.selectionVersion` names it — never for a legacy session.
 *
 *   0. Only items in the served language whose measure fits their section
 *      (`servesInDiscoverySection`) are judged and selected.
 *   1. Blueprint readiness BEFORE selection (`assessCoverageBlueprint`):
 *      math + reading floors incl. their prerequisite ladders; fails closed
 *      in production/staging exactly like the legacy gate, warns in dev/test.
 *      This is the IN-WINDOW floor: step 6 counts below-window ladder probes
 *      toward `minItems`, so it cannot stand in for this gate.
 *   2. Out-of-blueprint subjects (science, social studies, …) are dropped:
 *      they can be neither administered nor counted.
 *   3. Per academic section: the near pool (as legacy) PLUS the prerequisite
 *      ladder, tagged `near` / `prerequisite_probe`.
 *   4. SEL: in-window items only, tagged `sel_task` (no ladder). The tag is
 *      selection metadata and nothing reads it yet: `bankBaselineItems`
 *      still hands these MCQs, answer keys and all, to the engine. SEL
 *      responses must never move θ (§1.2, §9 Q5), so Phase 3 must keep
 *      role `sel_task` items out of the academic θ and `subjectThetas` —
 *      with a test — before any session persists `selectionVersion:
 *      "discovery-v1"`. Speech: no learner tasks in this blueprint version —
 *      none selected (reading items are never relabelled as speech).
 *   5. Every item carries its `gradeBand`, `section` and `role`; none of the
 *      three enters `computeSnapshotHash`.
 *   6. Blueprint readiness AFTER selection (`assessSnapshotCoverage`) over
 *      what the snapshot actually holds; fails closed in production/staging.
 */
function buildDiscoverySnapshot(
  bank: LoadedBank,
  params: BuildFromDbParams,
  bp: DiscoveryCoverageBlueprint,
): BankSnapshot {
  const gradeBand = params.gradeBand ?? null;
  const countPerSubject = params.countPerSubject ?? 6;
  const servable = bank.items.filter((it) => servesInDiscoverySection(it, bp));

  const readiness = assessCoverageBlueprint(servable, gradeBand, bp);
  if (!readiness.adequate) {
    if (isProdLike()) throw new BankInsufficientError(blueprintReportAsBankCoverage(readiness), readiness);
    console.warn(
      `[assessment-svc] bank ${bank.version} does not meet coverage blueprint ${bp.version} for grade band ` +
        `"${gradeBand ?? "unknown"}": ${readiness.blockers.join("; ")}. Serving anyway because NODE_ENV is not production/staging.`,
    );
  }

  const learnerGrade = parseGrade(gradeBand);
  const bySection = new Map<DiscoverySectionKey, LoadedItem[]>();
  for (const it of servable) {
    const key = sectionForBankSubject(it.subject);
    if (key === null) continue;
    const list = bySection.get(key) ?? [];
    list.push(it);
    bySection.set(key, list);
  }

  const items: ScoredBankItem[] = [];
  const tag = (it: LoadedItem, section: DiscoverySectionKey, role: SnapshotItemRole): ScoredBankItem => {
    const scored = toScored(it, gradeBand);
    return {
      ...scored,
      baseline: { ...scored.baseline, ...(it.gradeBand ? { gradeBand: it.gradeBand } : {}) },
      section,
      role,
    };
  };
  for (const section of bp.sections) {
    if (!section.learnerTasks) continue;
    const list = bySection.get(section.key) ?? [];
    if (list.length === 0) continue;
    const near = nearPoolForSection(
      list,
      learnerGrade,
      bp.gradeWindow,
      `${params.learnerId}:${section.subjects[0]}`,
      countPerSubject,
    );
    const nearRole: SnapshotItemRole = section.measure === "sel_task" ? "sel_task" : "near";
    for (const it of near) items.push(tag(it, section.key, nearRole));
    if (section.measure === "academic_irt" && learnerGrade !== null && section.prerequisiteDepth > 0) {
      const taken = new Set(near.map((it) => it.itemKey));
      const ladder = prerequisiteLadderForSection(
        list,
        learnerGrade,
        section.prerequisiteDepth,
        params.learnerId,
        section.key,
        taken,
      );
      for (const it of ladder) items.push(tag(it, section.key, "prerequisite_probe"));
    }
  }

  const snapshot = makeSnapshot({
    bankId: BASELINE_BANK_ID,
    bankVersion: bank.version,
    contentLanguage: snapshotContentLanguage(items, params.instructionalLocale),
    items,
    bankContentHash: bank.contentHash,
  });
  const selected = assessSnapshotCoverage(snapshot, bp, { gradeBand });
  if (!selected.adequate) {
    if (isProdLike()) throw new BankInsufficientError(blueprintReportAsBankCoverage(selected), selected);
    console.warn(
      `[assessment-svc] discovery snapshot for grade band "${gradeBand ?? "unknown"}" does not meet coverage ` +
        `blueprint ${bp.version}: ${selected.blockers.join("; ")}. Serving anyway because NODE_ENV is not production/staging.`,
    );
  }
  return snapshot;
}

/** Test seam: clear the in-process frozen-bank cache. */
export function clearBankCacheForTest(): void {
  cache.clear();
}
