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
import { assessmentBankVersions, assessmentBankItems, auditEvents, appendAudit } from "@aivo/db";
import type { DiscoverySectionKey } from "@aivo/aivo-intelligence-contracts";
import { makeSnapshot, type BankSnapshot, type ScoredBankItem, type SnapshotItemRole } from "./baseline-bank.js";
import { difficultyForItem } from "./baseline-difficulty.js";
import { snapshotContentLanguage } from "./placement-locale.js";
import { servesAsScoredAcademicItem, servesInDiscoverySection } from "./bank-item-eligibility.js";
import { bankVersionReach, lostReach, summarizeReach } from "./bank-version-reach.js";
import { baselineGradeWindow } from "./baseline-grade-window.js";
import {
  assessBankCoverage,
  assessCoverageBlueprint,
  assessLegacySelectionPool,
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
const DEFAULT_BANK_LATEST_CACHE_TTL_MS = 60_000;
interface LatestBankCacheEntry {
  bank: LoadedBank;
  expiresAt: number;
}
const latestCache = new Map<string, LatestBankCacheEntry>();

/** Bounded refresh interval for unpinned default-bank lookups (C6); 0 disables caching. */
export function defaultBankLatestCacheTtlMs(env: Record<string, string | undefined> = process.env): number {
  const raw = env.AIVO_BASELINE_BANK_CACHE_TTL_MS;
  if (raw === undefined || raw.trim() === "") return DEFAULT_BANK_LATEST_CACHE_TTL_MS;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : DEFAULT_BANK_LATEST_CACHE_TTL_MS;
}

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
 * The default-selection rule this build serves by (K12-7). Recorded on the
 * inventory so an operator can tell which rule produced a winner.
 */
export const BANK_DEFAULT_RULE = "coverage-monotonic/1";

/**
 * Why an approved, frozen version is NOT the default although it is newer
 * than the one that serves. Closed set.
 */
export type BankVersionHeldReason = "narrower_than_serving_default";

/** An approved frozen version the default rule passed over, with what it would have given up. */
export interface HeldBankVersion<V> {
  row: V;
  reason: BankVersionHeldReason;
  /** The version that keeps serving instead. */
  keeps: string;
  /** Reach scopes (bank-version-reach.ts) the serving default holds and this version does not. */
  lostScopes: string[];
}

/** A version that became the default although narrower, because an operator named it with an approval reference. */
export interface AcceptedNarrowerBankVersion<V> {
  row: V;
  /** The default it replaced. */
  replaced: string;
  /** Required operator approval reference from `AIVO_BASELINE_BANK_ACCEPT_NARROWER`. */
  approvalRef: string;
  lostScopes: string[];
}

export interface RejectedNarrowerBankAcceptance {
  raw: string;
  bankId: string | null;
  version: string | null;
  reason: "malformed_entry" | "missing_approval_reference";
}

export interface ParsedNarrowerBankEnv {
  accepted: Map<string, string>;
  rejected: RejectedNarrowerBankAcceptance[];
}

export interface ServingBankSelection<V> {
  row: V;
  unreviewed: boolean;
  /** Newer approved versions that were not selected (empty for a pinned load and without `reachOf`). */
  held: HeldBankVersion<V>[];
  /** Narrowings an operator explicitly accepted with an approval reference on the way to `row`. */
  acceptedNarrowing: AcceptedNarrowerBankVersion<V>[];
  /** Entries in `AIVO_BASELINE_BANK_ACCEPT_NARROWER` refused for missing approval reference or malformed syntax. */
  rejectedNarrowing?: RejectedNarrowerBankAcceptance[];
}

export interface SelectServingBankVersionOptions<V> {
  version?: string;
  prodLike: boolean;
  /**
   * The reach of a version (`bankVersionReach` over ALL its items). Given, the
   * default is COVERAGE-MONOTONIC; absent, it is the plain semver-latest
   * approved row (callers that cannot see items — none in the serving path).
   */
  reachOf?: (row: V) => readonly string[];
  /**
   * Versions (`version -> approvalRef`) of this bank an operator accepted as
   * the default although narrower — `AIVO_BASELINE_BANK_ACCEPT_NARROWER`.
   * Entries without a non-empty approval reference are ignored/refused.
   */
  acceptNarrower?: ReadonlyMap<string, string>;
}

/**
 * Operator acceptance of a narrower default, requiring BOTH the exact version
 * AND a non-empty approval reference:
 * `AIVO_BASELINE_BANK_ACCEPT_NARROWER="<bankId>@<version>;approval=<ref>[,…]"`.
 *
 * Unset (every deployment today) accepts nothing. Entries omitting
 * `;approval=<ref>` or providing a blank reference are refused with
 * `missing_approval_reference`; syntactically invalid entries are refused with
 * `malformed_entry`.
 */
export function parseAcceptedNarrowerEnv(
  bankId: string,
  env: Record<string, string | undefined> = process.env,
): ParsedNarrowerBankEnv {
  const accepted = new Map<string, string>();
  const rejected: RejectedNarrowerBankAcceptance[] = [];
  for (const entry of String(env.AIVO_BASELINE_BANK_ACCEPT_NARROWER ?? "").split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const parts = trimmed.split(";").map((p) => p.trim()).filter(Boolean);
    const target = parts[0] ?? "";
    const at = target.indexOf("@");
    if (at <= 0 || at === target.length - 1) {
      rejected.push({ raw: trimmed, bankId: null, version: null, reason: "malformed_entry" });
      continue;
    }
    const entryBankId = target.slice(0, at).trim();
    const entryVersion = target.slice(at + 1).trim();
    if (!entryBankId || !entryVersion) {
      rejected.push({ raw: trimmed, bankId: entryBankId || null, version: entryVersion || null, reason: "malformed_entry" });
      continue;
    }
    if (entryBankId !== bankId) continue;

    let approvalRef: string | null = null;
    for (const attr of parts.slice(1)) {
      const eqIdx = attr.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = attr.slice(0, eqIdx).trim();
      const val = attr.slice(eqIdx + 1).trim();
      if (key === "approval" && val.length > 0) {
        approvalRef = val;
        break;
      }
    }
    if (!approvalRef) {
      rejected.push({
        raw: trimmed,
        bankId: entryBankId,
        version: entryVersion,
        reason: "missing_approval_reference",
      });
      continue;
    }
    accepted.set(entryVersion, approvalRef);
  }
  return { accepted, rejected };
}

/**
 * Convenience accessor returning only the accepted versions of `bankId` that
 * passed both exact `<bankId>@<version>` matching and the `;approval=<ref>`
 * requirement. Entries without an approval reference are refused.
 */
export function acceptedNarrowerVersions(
  bankId: string,
  env: Record<string, string | undefined> = process.env,
): Set<string> {
  return new Set(parseAcceptedNarrowerEnv(bankId, env).accepted.keys());
}

/**
 * THE serving rule, shared by `loadFrozenBank`, the served placement areas
 * and the operational bank inventory so all of them always name the same
 * winner:
 *   - pinned (`version` given): exactly that frozen row; served when
 *     approved, or — outside production/staging only — when pending (with the
 *     same loud warning as the latest rule);
 *   - default: over the APPROVED frozen rows in semver order, oldest first,
 *     a newer version takes over only when it keeps every reach scope the
 *     current default validly serves (`reachOf`; see bank-version-reach.ts).
 *     A newer version that would give a scope up is HELD with the typed
 *     reason `narrower_than_serving_default` and the older default keeps
 *     serving — publishing a pool for one subject can never remove another
 *     subject's pool, or turn a start that worked into `bank_insufficient`.
 *     An operator can accept a deliberate narrowing only by naming BOTH the
 *     exact version AND an approval reference (`acceptNarrower`). Outside
 *     production/staging, the semver-highest frozen row of any review state
 *     when none is approved.
 * A snapshot is always drawn from ONE version, approved and frozen: the rule
 * never mixes versions and never promotes pending or unfrozen material.
 * `frozenVersions` must already be the FROZEN rows of one bankId.
 */
export function selectServingBankVersion<V extends BankVersionCandidate>(
  frozenVersions: readonly V[],
  opts: SelectServingBankVersionOptions<V>,
): ServingBankSelection<V> | null {
  if (opts.version !== undefined) {
    const row = frozenVersions.find((v) => v.version === opts.version);
    if (!row) return null;
    if (row.reviewState === "approved") return { row, unreviewed: false, held: [], acceptedNarrowing: [] };
    return opts.prodLike ? null : { row, unreviewed: true, held: [], acceptedNarrowing: [] };
  }
  const ordered = [...frozenVersions].sort((a, b) => compareBankVersions(b.version, a.version));
  const approved = ordered.filter((v) => v.reviewState === "approved");
  if (approved.length === 0) {
    if (ordered.length > 0 && !opts.prodLike) return { row: ordered[0], unreviewed: true, held: [], acceptedNarrowing: [] };
    return null;
  }
  if (!opts.reachOf || approved.length === 1) {
    return { row: approved[0], unreviewed: false, held: [], acceptedNarrowing: [] };
  }
  // Oldest first: each newer version is judged against the default it would replace.
  const ascending = [...approved].reverse();
  let serving = ascending[0];
  const held: HeldBankVersion<V>[] = [];
  const acceptedNarrowing: AcceptedNarrowerBankVersion<V>[] = [];
  for (const candidate of ascending.slice(1)) {
    const lostScopes = lostReach(opts.reachOf(serving), opts.reachOf(candidate));
    const approvalRef = opts.acceptNarrower?.get(candidate.version)?.trim() ?? "";
    if (lostScopes.length === 0) {
      serving = candidate;
    } else if (approvalRef.length > 0) {
      acceptedNarrowing.push({ row: candidate, replaced: serving.version, approvalRef, lostScopes });
      serving = candidate;
    } else {
      held.push({ row: candidate, reason: "narrower_than_serving_default", keeps: serving.version, lostScopes });
    }
  }
  // A version held against an older default is still held once a later one serves.
  return { row: serving, unreviewed: false, held: held.map((h) => ({ ...h, keeps: serving.version })), acceptedNarrowing };
}

function loadedItemFromRow(r: any): LoadedItem {
  return {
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
  };
}

/** A frozen version row with the columns the loader reads. */
interface FrozenVersionRow extends BankVersionCandidate {
  id: string;
  contentHash: string;
}

/**
 * One frozen version's items, cached by bankId@version (a frozen version is
 * immutable). The caller has already decided the version may be read here
 * (it is pinned-servable, or approved and being weighed for the default).
 */
async function loadVersionBank(db: any, bankId: string, row: FrozenVersionRow): Promise<LoadedBank> {
  const cacheKey = `${bankId}@${row.version}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;
  const versionId = row.id;
  const rows = await db.select().from(assessmentBankItems).where(eq(assessmentBankItems.bankVersionId, versionId));
  const bank: LoadedBank = { version: row.version, contentHash: row.contentHash, items: rows.map(loadedItemFromRow) };
  cache.set(cacheKey, bank);
  return bank;
}

/** Reach per bankId@version and resolved grade window (the legacy gate reads the window from the environment). */
const reachCache = new Map<string, string[]>();

/**
 * THE default serving rule over a database: `selectServingBankVersion` with
 * each approved version's reach computed from its own items. Reads only the
 * bank tables. With no approved version, or exactly one, no item is read to
 * decide (there is nothing to compare). `frozenVersions` must be the FROZEN
 * rows of `bankId` (with `id`, `version`, `reviewState`, `contentHash`).
 */
export async function selectDefaultBankVersionFromDb<V extends FrozenVersionRow>(
  db: any,
  bankId: string,
  frozenVersions: readonly V[],
  opts: { prodLike: boolean },
): Promise<ServingBankSelection<V> | null> {
  const parsedNarrower = parseAcceptedNarrowerEnv(bankId);
  const attachRejected = (sel: ServingBankSelection<V> | null): ServingBankSelection<V> | null => {
    if (!sel) return null;
    return parsedNarrower.rejected.length > 0 ? { ...sel, rejectedNarrowing: parsedNarrower.rejected } : sel;
  };
  const approved = frozenVersions.filter((v) => v.reviewState === "approved");
  if (approved.length < 2) {
    return attachRejected(selectServingBankVersion(frozenVersions, { prodLike: opts.prodLike }));
  }
  const window = baselineGradeWindow();
  const reach = new Map<string, string[]>();
  for (const row of approved) {
    const key = `${bankId}@${row.version}|${window.below}/${window.above}`;
    let scopes = reachCache.get(key);
    if (!scopes) {
      scopes = bankVersionReach((await loadVersionBank(db, bankId, row)).items);
      reachCache.set(key, scopes);
    }
    reach.set(row.version, scopes);
  }
  return attachRejected(
    selectServingBankVersion(frozenVersions, {
      prodLike: opts.prodLike,
      reachOf: (row) => reach.get(row.version) ?? [],
      acceptNarrower: parsedNarrower.accepted,
    }),
  );
}

async function auditNarrowerBankDecision(
  db: any,
  eventType: "BASELINE_NARROWER_BANK_ACCEPTED" | "BASELINE_NARROWER_BANK_REFUSED",
  resourceId: string,
  details: Record<string, unknown>,
): Promise<void> {
  if (!db || typeof db.transaction !== "function") return;
  try {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: null,
      userId: null,
      onBehalfOfId: null,
      eventType,
      resourceType: "assessment_bank_version",
      resourceId,
      details,
      ipAddress: null,
      userAgent: "assessment-svc/loadFrozenBank",
    });
  } catch (err) {
    console.warn(
      `[assessment-svc] failed to record ${eventType} audit event for ${resourceId}: ${(err as Error).message}`,
    );
  }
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
 *   4. Reach (K12-7). The unpinned default is coverage-monotonic
 *      (`selectDefaultBankVersionFromDb`): a newer approved version that
 *      would give up a pool or a start the serving default validly measures
 *      is HELD (typed `narrower_than_serving_default`, logged here, listed by
 *      the inventory) and the older default keeps serving.
 */
export async function loadFrozenBank(
  db: any,
  bankId = BASELINE_BANK_ID,
  version?: string,
): Promise<LoadedBank | null> {
  if (version !== undefined) {
    const pinnedKey = `${bankId}@${version}`;
    if (cache.has(pinnedKey)) return cache.get(pinnedKey)!;
  } else {
    const latestKey = `${bankId}@latest|prod=${isProdLike()}|acc=${process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER ?? ""}`;
    const hit = latestCache.get(latestKey);
    if (hit && Date.now() < hit.expiresAt) return hit.bank;
  }
  // The SQL order is only a deterministic pre-order; `selectServingBankVersion`
  // decides by semver precedence.
  const frozenVersions = await db
    .select()
    .from(assessmentBankVersions)
    .where(and(eq(assessmentBankVersions.bankId, bankId), eq(assessmentBankVersions.frozen, true)))
    .orderBy(desc(assessmentBankVersions.version));
  const serving =
    version !== undefined
      ? selectServingBankVersion<any>(frozenVersions, { version, prodLike: isProdLike() })
      : await selectDefaultBankVersionFromDb<any>(db, bankId, frozenVersions, { prodLike: isProdLike() });
  if (!serving) return null;
  const selected = serving.row;
  if (serving.unreviewed) {
    console.warn(
      `[assessment-svc] serving UNREVIEWED bank ${bankId}@${selected.version} ` +
        `(review_state=${selected.reviewState}) because NODE_ENV is not production/staging.`,
    );
  }
  for (const rejected of serving.rejectedNarrowing ?? []) {
    console.warn(
      `[assessment-svc] refused AIVO_BASELINE_BANK_ACCEPT_NARROWER entry "${rejected.raw}" ` +
        `(${rejected.reason}): requires "<bankId>@<version>;approval=<ref>".`,
    );
    await auditNarrowerBankDecision(
      db,
      "BASELINE_NARROWER_BANK_REFUSED",
      rejected.version ? `${bankId}@${rejected.version}` : bankId,
      {
        bankId,
        requestedVersion: rejected.version,
        reason: rejected.reason,
        rawEntry: rejected.raw,
      },
    );
  }
  for (const held of serving.held) {
    console.warn(
      `[assessment-svc] bank ${bankId}@${held.row.version} is approved and frozen but is NOT the default ` +
        `(${held.reason}): it would give up ${held.lostScopes.length} scope(s) that ${bankId}@${held.keeps} serves — ` +
        `${summarizeReach(held.lostScopes).join("; ")}. ${bankId}@${held.keeps} keeps serving. Publish a version that ` +
        `also carries those pools, or accept the narrowing with AIVO_BASELINE_BANK_ACCEPT_NARROWER=${bankId}@${held.row.version};approval=<ref>.`,
    );
  }
  for (const accepted of serving.acceptedNarrowing) {
    const lostSummary = summarizeReach(accepted.lostScopes);
    console.warn(
      `[assessment-svc] bank ${bankId}@${accepted.row.version} replaced ${bankId}@${accepted.replaced} as the default ` +
        `by operator acceptance (AIVO_BASELINE_BANK_ACCEPT_NARROWER, approval=${accepted.approvalRef}) although it gives up ` +
        `${accepted.lostScopes.length} scope(s): ${lostSummary.join("; ")}.`,
    );
    await auditNarrowerBankDecision(
      db,
      "BASELINE_NARROWER_BANK_ACCEPTED",
      `${bankId}@${accepted.row.version}`,
      {
        bankId,
        acceptedVersion: accepted.row.version,
        replacedVersion: accepted.replaced,
        approvalRef: accepted.approvalRef,
        lostScopeCount: accepted.lostScopes.length,
        lostScopes: accepted.lostScopes,
        lostSummary,
      },
    );
  }
  const bank = await loadVersionBank(db, bankId, selected);
  if (version === undefined) {
    const ttlMs = defaultBankLatestCacheTtlMs();
    const latestKey = `${bankId}@latest|prod=${isProdLike()}|acc=${process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER ?? ""}`;
    if (ttlMs > 0) latestCache.set(latestKey, { bank, expiresAt: Date.now() + ttlMs });
    else latestCache.delete(latestKey);
  }
  return bank;
}

/* ------------------------ Serving eligibility ---------------------------- */

// The item-level filters live in bank-item-eligibility.ts (shared with the
// reach guard and the inventory); re-exported for every existing importer.
export { SERVED_CONTENT_LANGUAGE, servesAsScoredAcademicItem, servesInDiscoverySection } from "./bank-item-eligibility.js";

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
   * The bank version each subject's items were drawn from, as the session
   * recorded it at start (raw bank subject → version; K12-7). A snapshot is
   * drawn from ONE version, so every entry equals `bankVersion`; an entry
   * naming another version means the session was composed by a build that
   * mixes versions, which this one cannot rebuild — a typed
   * `BankVersionUnavailableError`, never a single-version substitute. Absent
   * on every session started before it was recorded.
   */
  subjectBankVersions?: Readonly<Record<string, string>>;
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

/**
 * No frozen, review-approved bank version is servable in production/staging
 * (an empty bank database, only pending versions, only unfrozen ones). Typed
 * (K12-7) so `/start` can answer the refusal by code: it used to be a plain
 * `Error`, which reached the client as an untyped 500.
 */
export class BankUnavailableError extends Error {
  readonly code = "bank_unavailable";
  readonly reason = "no_servable_bank";

  constructor(readonly bankId: string) {
    super(
      "assessment-svc: no frozen assessment bank found — refusing to serve a baseline from synthetic content in production. Import a curriculum-reviewed bank (pnpm assessment:bank:import).",
    );
    this.name = "BankUnavailableError";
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
    if (isProdLike()) throw new BankUnavailableError(BASELINE_BANK_ID);
    return null;
  }
  for (const sourceVersion of Object.values(params.subjectBankVersions ?? {})) {
    if (sourceVersion !== bank.version) throw new BankVersionUnavailableError(BASELINE_BANK_ID, sourceVersion);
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

  // POOL ADEQUACY (K12-7). The gate above counts items inside the
  // ENV-resolved window (delivery-policy/2 reaches down to K), but the pool
  // below is drawn from the FIXED ±GRADE_WINDOW. With a widened gate a bank
  // holding only far-below-grade items passed it and the selection then held
  // nothing: the run opened with no item to serve. The pool the learner will
  // actually draw from must meet the same floors. Under the default window
  // this is the gate's own verdict, so nothing changes there.
  if (coverage.adequate) {
    const pool = assessLegacySelectionPool(legacyItems, gradeBand);
    if (!pool.adequate) {
      if (isProdLike()) {
        throw new BankInsufficientError(pool, assessCoverageBlueprint(legacyItems, gradeBand, DISCOVERY_COVERAGE_BLUEPRINT_V1));
      }
      console.warn(
        `[assessment-svc] the legacy selection pool is inadequate for grade band "${gradeBand ?? "unknown"}": ` +
          `${pool.blockers.join("; ")}. Serving anyway because NODE_ENV is not production/staging.`,
      );
    }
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
  const items = chosen.map((it) => ({
    ...toScored(it, gradeBand),
    // Keep legacy baseline tags and the pinned bank hash unchanged. Only
    // newly planned subject openings consult this server-side metadata.
    ...(it.gradeBand ? { openingGradeBand: it.gradeBand } : {}),
  }));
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
  latestCache.clear();
  reachCache.clear();
}
