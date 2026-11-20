/**
 * F3 — unified inventory snapshot over the EXISTING content inventories
 * (read-only; admin-svc never writes to any of them).
 *
 * Each source is read inside its own guard: a missing table, a package that
 * is not linked into this service, or any read error yields
 * `status: "unavailable"` with a machine reason — never a silent zero. The
 * engine turns an unavailable source into `coverage: "partial"` plus an
 * `unknowns[]` entry.
 *
 * Qualification applied per item (first failing check is the reason):
 *   withdrawn / retired      → `withdrawn`
 *   active quarantine (F1)   → `quarantined`
 *   generated, unreviewed    → `unreviewed_generation` (no review marker
 *                               exists on generated_lesson_scripts today,
 *                               so every active script is excluded)
 *   license unknown/expired  → `license_unknown` / `license_expired`
 * Language / response-mode / accommodation compatibility is decided by the
 * engine per cell, so an item is emitted with its own language, modes and
 * accommodations and `eligible: true` when it passed the checks above.
 *
 * Content-kind mapping (item content-kind tags do not exist yet — the
 * mapping is declared, see `KIND_MAPPING_ASSUMPTIONS`):
 *   content pack activity phase: instruction | guided_practice → teaching,
 *     independent_practice → practice, formative_check | summative →
 *     independent_check, transfer → delayed_transfer_probe, reteach →
 *     teaching;
 *   assessment bank item (academic_irt / sel_task / communication_measure)
 *     → independent_check; certified authored variant → teaching;
 *     generated script → teaching (excluded anyway).
 */
import { and, eq } from "drizzle-orm";
import {
  assessmentBankItems,
  assessmentBankVersions,
  authoredVariantCertifications,
  contentPacks,
  contentServingQuarantines,
  generatedLessonScripts,
} from "@aivo/db";
import {
  ANY_MODE,
  type ContentKind,
  type ForecastAssumption,
  type ForecastUnknown,
  type InventoryItem,
  type InventorySnapshot,
  type InventorySource,
} from "./engine.js";

/** Drizzle handle (or transaction) — kept loose so tests can pass a stub. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type InventoryDb = any;

export const INVENTORY_SOURCES = [
  "item_bank",
  "assessment_bank",
  "content_packs",
  "authored_variants",
  "generated_scripts",
  "quarantine_registry",
  "skill_graph",
] as const;
export type InventorySourceName = (typeof INVENTORY_SOURCES)[number];

export const KIND_MAPPING_ASSUMPTIONS = [
  {
    kind: "content_kind_mapping",
    detail:
      "Item content-kind tags do not exist; kinds are derived: pack activity phase " +
      "(instruction/guided_practice/reteach→teaching, independent_practice→practice, " +
      "formative_check/summative→independent_check, transfer→delayed_transfer_probe), " +
      "assessment-bank items→independent_check, certified authored variants→teaching.",
  },
  {
    kind: "pack_language_undeclared",
    detail:
      "ContentPack carries no language field; published packs are counted under the platform default language `en`.",
  },
] as const;

type Phase =
  | "instruction"
  | "guided_practice"
  | "independent_practice"
  | "formative_check"
  | "reteach"
  | "transfer"
  | "summative";

const PHASE_TO_KIND: Record<Phase, ContentKind> = {
  instruction: "teaching",
  guided_practice: "teaching",
  reteach: "teaching",
  independent_practice: "practice",
  formative_check: "independent_check",
  summative: "independent_check",
  transfer: "delayed_transfer_probe",
};

const ACTIVITY_TYPE_MODES: Record<string, string[]> = {
  multiple_choice: ["selection"],
  tap: ["selection", "pointing"],
  match: ["selection", "manipulation"],
  drag_drop: ["manipulation"],
  voice: ["verbal", "single_word"],
  draw: ["drawing"],
  narration: [ANY_MODE],
  video: [ANY_MODE],
  audio: [ANY_MODE],
};

export const PACK_DEFAULT_LANGUAGE = "en";

/** Active quarantine registry keyed by `<scopeKind>\0<scopeValue>`. */
export interface QuarantineIndex {
  has(kind: string, value: string): boolean;
  size: number;
}

export interface ItemBankLoader {
  (): Promise<unknown>;
}

export interface BuildInventoryOptions {
  now?: Date;
  /** Override how `@aivo/item-bank` is loaded (tests). Default: dynamic import. */
  itemBankLoader?: ItemBankLoader;
  /** Override how `@aivo/skill-graphs` is loaded (tests). Default: dynamic import. */
  skillGraphLoader?: ItemBankLoader;
}

export interface InventoryScope {
  targetSkills: Array<{ skillId: string; subject: string; gradeBand: string }>;
  prerequisiteBand?: string | null;
}

export interface BuiltInventory extends InventorySnapshot {
  /** Prerequisite skills resolved from the skill graph (empty when unavailable). */
  prerequisiteSkillIds: string[];
  /** Declared mapping assumptions the readers rely on (merged into the forecast). */
  assumptions: ForecastAssumption[];
  /** What the readers could not establish (merged into the forecast). */
  unknowns: ForecastUnknown[];
}

/** Unknowns that hold for every snapshot until the source models change. */
export const INVENTORY_UNKNOWNS: readonly ForecastUnknown[] = [
  {
    kind: "generated_scripts_review_marker_absent",
    detail:
      "generated_lesson_scripts records no human-review marker (status 'active' is a machine gate); every active script is excluded as unreviewed_generation.",
  },
  {
    kind: "license_attribution_absent",
    detail:
      "assessment_bank_versions, authored_variant_certifications and item-bank fixtures carry no license attribution; their items are excluded as license_unknown until licensing is recorded.",
    sources: ["assessment_bank", "authored_variants", "item_bank"],
  },
];

type ReaderResult = { items: InventoryItem[]; counted: number; version: string | null };

function unavailableReason(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/does not exist/i.test(msg) && /relation/i.test(msg)) return "table_missing";
  if (/Cannot find (module|package)|ERR_MODULE_NOT_FOUND|ERR_PACKAGE_PATH_NOT_EXPORTED/i.test(msg)) {
    return "package_not_linked";
  }
  return `read_failed: ${msg.slice(0, 120)}`;
}

async function guarded(
  source: InventorySourceName,
  asOf: string,
  read: () => Promise<ReaderResult>,
): Promise<{ source: InventorySource; items: InventoryItem[] }> {
  try {
    const r = await read();
    return {
      source: {
        source,
        status: r.counted === 0 ? "empty" : "available",
        asOf,
        version: r.version,
        counted: r.counted,
      },
      items: r.items,
    };
  } catch (err) {
    return {
      source: { source, status: "unavailable", asOf, version: null, reason: unavailableReason(err) },
      items: [],
    };
  }
}

function asStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

/* ───────────────────────── quarantine registry (F1) ─────────────────────── */

async function readQuarantines(db: InventoryDb): Promise<{ index: QuarantineIndex; counted: number }> {
  const rows: Array<{ scopeKind: string; scopeValue: string }> = await db
    .select({
      scopeKind: contentServingQuarantines.scopeKind,
      scopeValue: contentServingQuarantines.scopeValue,
    })
    .from(contentServingQuarantines)
    .where(eq(contentServingQuarantines.status, "active"));
  const set = new Set(rows.map((r) => `${r.scopeKind}\u0000${r.scopeValue}`));
  return {
    index: { has: (k, v) => set.has(`${k}\u0000${v}`), size: set.size },
    counted: rows.length,
  };
}

/* ───────────────────────────── assessment bank ──────────────────────────── */

async function readAssessmentBank(db: InventoryDb, q: QuarantineIndex | null): Promise<ReaderResult> {
  const rows: Array<{
    id: string;
    itemKey: string;
    skillId: string;
    responseModes: unknown;
    contentLanguage: string | null;
    bankId: string;
    version: string;
    contentHash: string;
  }> = await db
    .select({
      id: assessmentBankItems.id,
      itemKey: assessmentBankItems.itemKey,
      skillId: assessmentBankItems.skillId,
      responseModes: assessmentBankItems.responseModes,
      contentLanguage: assessmentBankItems.contentLanguage,
      bankId: assessmentBankVersions.bankId,
      version: assessmentBankVersions.version,
      contentHash: assessmentBankVersions.contentHash,
    })
    .from(assessmentBankItems)
    .innerJoin(assessmentBankVersions, eq(assessmentBankItems.bankVersionId, assessmentBankVersions.id))
    .where(and(eq(assessmentBankVersions.reviewState, "approved"), eq(assessmentBankVersions.frozen, true)));

  const versions = [...new Set(rows.map((r) => `${r.bankId}@${r.version}`))].sort();
  const items: InventoryItem[] = rows.map((r) => {
    const modes = asStringArray(r.responseModes);
    const base: InventoryItem = {
      ref: `${r.bankId}@${r.version}/${r.itemKey}`,
      skillId: r.skillId,
      kind: "independent_check",
      // NULL = not recorded, which serving reads as an English multiple-choice item.
      language: r.contentLanguage ?? "en",
      responseModes: modes.length > 0 ? modes : ["selection"],
      accommodations: [],
      eligible: true,
      source: "assessment_bank",
    };
    if (q && (q.has("item", r.id) || q.has("item", r.itemKey))) {
      return { ...base, eligible: false, excludedReason: "quarantined" };
    }
    // The assessment bank carries NO license attribution (neither the
    // version nor the item records one). Licensing is unknown ⇒ excluded
    // until the bank records it; this is reported, never assumed.
    return { ...base, eligible: false, excludedReason: "license_unknown" };
  });
  return { items, counted: rows.length, version: versions.length > 0 ? versions.join(",") : null };
}

/* ───────────────────────────── content packs ────────────────────────────── */

interface PackVariant {
  responseMode?: string;
  responseModes?: string[];
}

interface PackActivity {
  id?: string;
  skillId?: string;
  type?: string;
  phase?: string;
  functioningLevels?: string[];
  variants?: Record<string, PackVariant>;
  adaptations?: {
    functioningLevels?: string[];
    variants?: Record<string, PackVariant>;
    [key: string]: unknown;
  };
}

interface PackJson {
  id?: string;
  version?: string;
  license?: unknown;
  licenseEffectiveUntil?: unknown;
  activities?: PackActivity[];
  review?: { contentDigest?: string };
}

function activityModes(a: PackActivity): string[] {
  const modes = new Set<string>(ACTIVITY_TYPE_MODES[a.type ?? ""] ?? []);
  const variantMaps = [a.variants, a.adaptations?.variants];
  for (const map of variantMaps) {
    if (!map || typeof map !== "object") continue;
    for (const v of Object.values(map)) {
      if (!v || typeof v !== "object") continue;
      if (typeof v.responseMode === "string") modes.add(v.responseMode);
      if (Array.isArray(v.responseModes)) {
        for (const m of v.responseModes) {
          if (typeof m === "string") modes.add(m);
        }
      }
    }
  }
  return [...modes].sort();
}

function activityAccommodations(a: PackActivity, pack: PackJson): string[] {
  const out = new Set<string>();
  for (const lvl of a.functioningLevels ?? []) out.add(String(lvl));
  for (const lvl of a.adaptations?.functioningLevels ?? []) out.add(String(lvl));
  const adapt = { ...(((pack as { defaultAdaptations?: Record<string, unknown> }).defaultAdaptations) ?? {}), ...(a.adaptations ?? {}) };
  if (adapt.forceSubtitles === true) out.add("captions");
  if (adapt.reducedMotion === true) out.add("reduced_motion");
  if (typeof adapt.maxOnScreenChoices === "number") out.add("reduced_choices");
  if (typeof adapt.extraThinkingTimeMs === "number") out.add("extended_time");
  return [...out].sort();
}

/** License status for a pack: known | unknown | expired (expiry only where the pack carries it). */
export function packLicenseStatus(pack: PackJson, now: Date): "known" | "unknown" | "expired" {
  const lic = pack.license;
  if (typeof lic !== "string" || lic.trim().length === 0) return "unknown";
  if (/^(unknown|rights-not-established)$/i.test(lic.trim())) return "unknown";
  const until = pack.licenseEffectiveUntil;
  if (typeof until === "string" && until.length >= 10) {
    const today = now.toISOString().slice(0, 10);
    if (today > until.slice(0, 10)) return "expired";
  }
  return "known";
}

async function readContentPacks(db: InventoryDb, q: QuarantineIndex | null, now: Date): Promise<ReaderResult> {
  const rows: Array<{ packKey: string; version: string; status: string; pack: unknown }> = await db
    .select({
      packKey: contentPacks.packKey,
      version: contentPacks.version,
      status: contentPacks.status,
      pack: contentPacks.pack,
    })
    .from(contentPacks)
    .where(eq(contentPacks.status, "published"));

  const items: InventoryItem[] = [];
  for (const row of rows) {
    const pack = (row.pack ?? {}) as PackJson;
    const license = packLicenseStatus(pack, now);
    const digest = pack.review?.contentDigest;
    const packQuarantined =
      !!q &&
      !!digest &&
      (q.has("content_version", `cv1:${digest}`) || q.has("content_version", digest));
    for (const a of pack.activities ?? []) {
      if (!a.skillId) continue;
      const phase = a.phase as Phase | undefined;
      const kind: ContentKind = phase && PHASE_TO_KIND[phase] ? PHASE_TO_KIND[phase] : "teaching";
      const base: InventoryItem = {
        ref: `${row.packKey}@${row.version}/${a.id ?? "?"}`,
        skillId: a.skillId,
        kind,
        language: PACK_DEFAULT_LANGUAGE,
        responseModes: activityModes(a),
        accommodations: activityAccommodations(a, pack),
        eligible: true,
        source: "content_packs",
      };
      if (packQuarantined) items.push({ ...base, eligible: false, excludedReason: "quarantined" });
      else if (!pack.review) items.push({ ...base, eligible: false, excludedReason: "unreviewed" });
      else if (license === "expired") items.push({ ...base, eligible: false, excludedReason: "license_expired" });
      else if (license === "unknown") items.push({ ...base, eligible: false, excludedReason: "license_unknown" });
      else items.push(base);
    }
  }
  const versions = rows.map((r) => `${r.packKey}@${r.version}`).sort();
  return { items, counted: rows.length, version: versions.length > 0 ? versions.join(",") : null };
}

/* ──────────────────────────── authored variants ─────────────────────────── */

async function readAuthoredVariants(db: InventoryDb, q: QuarantineIndex | null): Promise<ReaderResult> {
  const rows: Array<{
    id: string;
    skillCode: string;
    locale: string;
    responseMode: string;
    templateId: string;
    contentVersion: string;
    accessibilityMetadata: unknown;
  }> = await db
    .select({
      id: authoredVariantCertifications.id,
      skillCode: authoredVariantCertifications.skillCode,
      locale: authoredVariantCertifications.locale,
      responseMode: authoredVariantCertifications.responseMode,
      templateId: authoredVariantCertifications.templateId,
      contentVersion: authoredVariantCertifications.contentVersion,
      accessibilityMetadata: authoredVariantCertifications.accessibilityMetadata,
    })
    .from(authoredVariantCertifications)
    .where(eq(authoredVariantCertifications.certificationStatus, "certified"));

  const items: InventoryItem[] = rows.map((r) => {
    const meta = (r.accessibilityMetadata ?? {}) as Record<string, unknown>;
    const accommodations = Object.keys(meta)
      .filter((k) => meta[k] === true || (typeof meta[k] === "string" && meta[k] !== ""))
      .sort();
    const base: InventoryItem = {
      ref: `${r.templateId}@${r.contentVersion}`,
      skillId: r.skillCode,
      kind: "teaching",
      language: r.locale,
      responseModes: [r.responseMode || ANY_MODE],
      accommodations,
      eligible: true,
      source: "authored_variants",
    };
    if (q && (q.has("template", r.templateId) || q.has("content_version", r.contentVersion))) {
      return { ...base, eligible: false, excludedReason: "quarantined" };
    }
    // Certifications record the human review but NO license attribution for
    // the authored text ⇒ licensing unknown ⇒ excluded, reported as such.
    return { ...base, eligible: false, excludedReason: "license_unknown" };
  });
  return { items, counted: rows.length, version: null };
}

/* ─────────────────────────── generated scripts ──────────────────────────── */

async function readGeneratedScripts(db: InventoryDb, q: QuarantineIndex | null): Promise<ReaderResult> {
  const rows: Array<{ id: string; skillCode: string; locale: string; accessPlanClass: string; contentHash: string | null }> =
    await db
      .select({
        id: generatedLessonScripts.id,
        skillCode: generatedLessonScripts.skillCode,
        locale: generatedLessonScripts.locale,
        accessPlanClass: generatedLessonScripts.accessPlanClass,
        contentHash: generatedLessonScripts.contentHash,
      })
      .from(generatedLessonScripts)
      .where(eq(generatedLessonScripts.status, "active"));

  const items: InventoryItem[] = rows.map((r) => {
    const base: InventoryItem = {
      ref: r.id,
      skillId: r.skillCode,
      kind: "teaching",
      language: r.locale,
      responseModes: [ANY_MODE],
      accommodations: r.accessPlanClass && r.accessPlanClass !== "standard" ? [r.accessPlanClass] : [],
      eligible: false,
      source: "generated_scripts",
    };
    if (q && (q.has("generated_script", r.id) || (r.contentHash && q.has("content_version", r.contentHash)))) {
      return { ...base, excludedReason: "quarantined" };
    }
    // generated_lesson_scripts has no human-review marker (status 'active'
    // is the machine-gate outcome, not a review) ⇒ never counted.
    return { ...base, excludedReason: "unreviewed_generation" };
  });
  return { items, counted: rows.length, version: null };
}

/* ───────────────────────────── item bank (pkg) ──────────────────────────── */

const ITEM_BANK_SPECIFIER = "@aivo/item-bank";
const SKILL_GRAPHS_SPECIFIER = "@aivo/skill-graphs";

async function defaultItemBankLoader(): Promise<unknown> {
  // Variable specifier: the package is not linked into admin-svc today, so a
  // literal import would not resolve; the failure is reported as
  // `package_not_linked`, never as an empty bank.
  return import(/* @vite-ignore */ ITEM_BANK_SPECIFIER);
}

async function defaultSkillGraphLoader(): Promise<unknown> {
  return import(/* @vite-ignore */ SKILL_GRAPHS_SPECIFIER);
}

interface ItemBankLike {
  getProductionItemsForSubject?: (subject: string) => ReadonlyArray<{
    id?: string;
    skillId?: string;
    locale?: string;
    accessibility?: Record<string, unknown>;
    variants?: ReadonlyArray<{ status?: string; responseModes?: string[] }>;
  }>;
}

async function readItemBank(
  scope: InventoryScope,
  loader: ItemBankLoader,
  q: QuarantineIndex | null,
): Promise<ReaderResult> {
  const mod = (await loader()) as ItemBankLike;
  if (typeof mod.getProductionItemsForSubject !== "function") {
    throw new Error("Cannot find module @aivo/item-bank: getProductionItemsForSubject missing");
  }
  const subjects = [...new Set(scope.targetSkills.map((t) => t.subject))];
  const items: InventoryItem[] = [];
  let counted = 0;
  for (const subject of subjects) {
    for (const item of mod.getProductionItemsForSubject(subject)) {
      counted += 1;
      if (!item.skillId) continue;
      const active = (item.variants ?? []).some((v) => v.status === "active");
      const acc = item.accessibility ?? {};
      const accommodations = Object.keys(acc)
        .filter((k) => acc[k] === true || (typeof acc[k] === "string" && acc[k] !== ""))
        .sort();
      const base: InventoryItem = {
        ref: item.id,
        skillId: item.skillId,
        kind: "independent_check",
        language: item.locale ?? "en",
        responseModes: [ANY_MODE],
        accommodations,
        eligible: true,
        source: "item_bank",
      };
      if (!active) items.push({ ...base, eligible: false, excludedReason: "withdrawn" });
      else if (q && item.id && q.has("item", item.id)) items.push({ ...base, eligible: false, excludedReason: "quarantined" });
      // Item-bank fixtures carry no license attribution either.
      else items.push({ ...base, eligible: false, excludedReason: "license_unknown" });
    }
  }
  return { items, counted, version: null };
}

/* ─────────────────────────────── skill graph ────────────────────────────── */

interface SkillGraphShape {
  id?: string;
  skills?: ReadonlyArray<{ id: string }>;
}

interface SkillGraphLike {
  prerequisiteClosure?: (graph: unknown, skillId: string) => string[];
  [seed: string]: unknown;
}

/**
 * The package exports its graphs as named seed objects (no loader); the
 * graph that contains a target skill is the one its closure is taken from.
 */
async function resolvePrerequisites(scope: InventoryScope, loader: ItemBankLoader): Promise<ReaderResult & { skillIds: string[] }> {
  const mod = (await loader()) as SkillGraphLike;
  if (typeof mod.prerequisiteClosure !== "function") {
    throw new Error("Cannot find module @aivo/skill-graphs: prerequisiteClosure missing");
  }
  const graphs = Object.values(mod).filter(
    (v): v is SkillGraphShape => !!v && typeof v === "object" && Array.isArray((v as SkillGraphShape).skills),
  );
  const out = new Set<string>();
  for (const t of scope.targetSkills) {
    const graph = graphs.find((g) => g.skills!.some((s) => s.id === t.skillId));
    if (!graph) continue;
    for (const id of mod.prerequisiteClosure(graph, t.skillId)) out.add(id);
  }
  return { items: [], counted: out.size, version: null, skillIds: [...out].sort() };
}

/* ──────────────────────────────── builder ───────────────────────────────── */

export async function buildInventorySnapshot(
  db: InventoryDb,
  scope: InventoryScope,
  opts: BuildInventoryOptions = {},
): Promise<BuiltInventory> {
  const now = opts.now ?? new Date();
  const asOf = now.toISOString();
  const sources: InventorySource[] = [];
  const items: InventoryItem[] = [];

  // Quarantine registry first: it qualifies every other source.
  let quarantine: QuarantineIndex | null = null;
  try {
    const r = await readQuarantines(db);
    quarantine = r.index;
    sources.push({
      source: "quarantine_registry",
      status: r.counted === 0 ? "empty" : "available",
      asOf,
      version: null,
      counted: r.counted,
    });
  } catch (err) {
    sources.push({
      source: "quarantine_registry",
      status: "unavailable",
      asOf,
      version: null,
      reason: unavailableReason(err),
    });
  }

  const readers: Array<Promise<{ source: InventorySource; items: InventoryItem[] }>> = [
    guarded("item_bank", asOf, () => readItemBank(scope, opts.itemBankLoader ?? defaultItemBankLoader, quarantine)),
    guarded("assessment_bank", asOf, () => readAssessmentBank(db, quarantine)),
    guarded("content_packs", asOf, () => readContentPacks(db, quarantine, now)),
    guarded("authored_variants", asOf, () => readAuthoredVariants(db, quarantine)),
    guarded("generated_scripts", asOf, () => readGeneratedScripts(db, quarantine)),
  ];
  for (const r of await Promise.all(readers)) {
    sources.push(r.source);
    items.push(...r.items);
  }

  let prerequisiteSkillIds: string[] = [];
  if (scope.prerequisiteBand) {
    try {
      const r = await resolvePrerequisites(scope, opts.skillGraphLoader ?? defaultSkillGraphLoader);
      prerequisiteSkillIds = r.skillIds;
      sources.push({
        source: "skill_graph",
        status: r.counted === 0 ? "empty" : "available",
        asOf,
        version: null,
        counted: r.counted,
      });
    } catch (err) {
      sources.push({ source: "skill_graph", status: "unavailable", asOf, version: null, reason: unavailableReason(err) });
    }
  }

  return {
    sources,
    items,
    prerequisiteSkillIds,
    assumptions: KIND_MAPPING_ASSUMPTIONS.map((a) => ({ ...a })),
    unknowns: INVENTORY_UNKNOWNS.map((u) => ({ ...u })),
  };
}
