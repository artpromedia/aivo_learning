/**
 * Server-authoritative baseline item bank.
 *
 * The audit found the adaptive-baseline routes accepted the item `bank`
 * *from the client* on every request and returned the full `BaselineItem`
 * (difficulty + discrimination + skill/subject tags) for rendering, while the
 * client computed `correct`. That hands the client the psychometric authority
 * the brief (§6) says it must never have.
 *
 * This module makes the bank server-authoritative:
 *   - `ScoredBankItem` carries the psychometrics AND the answer key, both of
 *     which stay on the server.
 *   - `toRenderSafeItem` projects an item down to ONLY what a client needs to
 *     render the current activity (id, prompt, choices, modalities,
 *     lightReading) — never difficulty, discrimination, skill/subject tags, or
 *     the answer key. `assertRenderSafe` is a defense-in-depth guard.
 *   - `scoreResponse` scores a raw learner response against the server-held
 *     answer key. The client never sends `correct`.
 *   - `BankSnapshot` is immutable and content-addressed (`itemPoolSnapshotHash`)
 *     so a session can pin one bank version and detect drift on every request.
 *
 * Pure: depends only on the `@aivo/adaptive-baseline` *types*. No DB, no IO.
 */
import {
  snapshotFingerprintsEqual,
  type DiscoveryAreaKey,
  type DiscoverySectionKey,
} from "@aivo/aivo-intelligence-contracts";
import type { BaselineItem, Modality, SupportPromptType } from "@aivo/adaptive-baseline";

export interface RenderChoice {
  id: string;
  label: string;
}

/**
 * A fully-specified, server-side baseline item: the psychometric parameters
 * (`baseline`), the render content (`prompt`/`choices`/`surface`), and the
 * scoring key (`answerKey`). The last two groups are split by
 * `toRenderSafeItem` so the key/params never reach the client.
 */
export interface ScoredBankItem {
  baseline: BaselineItem;
  prompt: string;
  choices: RenderChoice[];
  surface: string; // e.g. "multiple_choice", "picture_choice"
  /** id of the correct choice (server-only). */
  answerKey: string;
  /**
   * Optional authored hint ladder. During the supported-retest pass the
   * FIRST hint is served alongside the item (promptType "hint"); items
   * without hints fall back to re-showing the prompt as a worked example.
   * Presentation-only — like `prompt`, hints are not part of the snapshot
   * hash (the hash pins the psychometrics + keys, not the copy).
   */
  hints?: string[];
  /**
   * TRUE for a wholly-generated item with no calibrated blueprint (WS4).
   * Uncalibrated items may sit in a snapshot as held-for-offline-calibration
   * material, but `bankBaselineItems` excludes them from the adaptive
   * engine's bank, so they are never served for scored measurement and can
   * never move theta. Part of the snapshot fingerprint when set.
   */
  uncalibrated?: boolean;
  /**
   * Calibration provenance of the blueprint this item's parameters come from
   * (e.g. "authored@bank-v2" or "elo@run-2026-07"). Null/absent = truthfully
   * unknown (legacy snapshots); uncalibrated items carry null by definition.
   */
  calibrationVersion?: string | null;
  /**
   * Discovery selection (`bankParams.selectionVersion === "discovery-v1"`)
   * only: the coverage-blueprint section the item belongs to and the role it
   * was selected for. Selection metadata, not content — like
   * `baseline.gradeBand`, neither enters `computeSnapshotHash`, so legacy
   * snapshots (which never carry them) hash exactly as before and an
   * in-flight session's pinned hash still verifies.
   */
  section?: DiscoverySectionKey;
  /** Authored grade for whole-bank first draws. Never part of a render payload. */
  openingGradeBand?: string;
  role?: SnapshotItemRole;
  /**
   * Skill-graph identity (BD-3): the @aivo/skill-graphs catalogue id this
   * item measures, the graph sub-domain grouping, and the authored standards
   * code. SERVER-SIDE metadata only — like `section`/`role`, none of the
   * three enters `computeSnapshotHash` (legacy pinned snapshots keep
   * verifying) and none ever reaches a render-safe payload. The finalizer
   * reads `graphSkillId` to write per-skill baseline evidence.
   */
  graphSkillId?: string | null;
  subDomain?: string | null;
  standardCode?: string | null;
  /**
   * K-T4: the language this item's copy is in, when it is not the snapshot's
   * `contentLanguage` — a reviewed translated placement item
   * (`placement-language.ts`). Absent = the snapshot's language.
   */
  contentLanguage?: string;
  /**
   * K-T4: the English item a translated item is the variant of (same skill,
   * evidence statement, answer key and choice ids). Its own `baseline.id` is
   * `<itemKey>@<locale>`, so it is a separate item for the engine, the
   * snapshot hash and the calibration feed. Selection metadata: neither field
   * enters `computeSnapshotHash` (the id already does).
   */
  variantOf?: string;
}

/**
 * Why the Discovery selection chose an item: the near pool around the
 * learner's grade, one prerequisite probe per grade below it, or an SEL task
 * candidate. Metadata only: `sel_task` does not by itself keep an item out of
 * scoring (`bankBaselineItems` ignores roles) — the Phase 3 serving path must.
 */
export type SnapshotItemRole = "near" | "prerequisite_probe" | "sel_task";

export interface BankSnapshotRef {
  bankId: string;
  bankVersion: string;
  itemPoolSnapshotHash: string;
}

export interface BankSnapshot extends BankSnapshotRef {
  contentLanguage: string;
  items: ScoredBankItem[];
  /**
   * The frozen bank version's sha256 content hash (`sha256:…`) when the
   * snapshot was drawn from a frozen DB bank — measurement lineage and the
   * calibration-artifact applicability check read it. Absent for the dev
   * seed and an LLM-generated pool (no frozen bank behind them). Metadata
   * only: it never enters `computeSnapshotHash` or the session's pinned ref,
   * so every pinned session verifies exactly as before.
   */
  bankContentHash?: string;
}

/** Support prompt served with a retest item (render-safe: text only). */
export interface RenderSafeSupport {
  promptType: SupportPromptType;
  /** First authored hint, or null when promptType is "worked_example". */
  hint: string | null;
}

export interface RenderSafeItem {
  servedActivityId: string;
  prompt: string;
  choices: RenderChoice[];
  surface: string;
  modalities: Modality[];
  lightReading: boolean;
  /** Present ONLY on supported-retest servings. */
  support?: RenderSafeSupport;
  /**
   * Stable AREA KEY for the learner-facing "what is this about" chip
   * (design `Baseline Warm-up.dc.html`: Counting / Letter sounds / …).
   *
   * Derived server-side from the item's real curriculum metadata (see
   * `areaKeyForItem`) and deliberately NOT the raw `skillId`/`subjectId`: it
   * is a coarse, non-identifying topic key ("counting", "letter_sounds"),
   * carries no standard code, no psychometrics and no answer information, and
   * cannot be used to reconstruct the bank's selection vocabulary. The client
   * maps it to translated copy — a display STRING is never shipped from here,
   * so the chip localizes like the rest of the UI.
   */
  area?: string;
  /**
   * Four-area Discovery only: the coverage AREA this serving belongs to
   * (`math` | `ela` | `speech` | `sel`) so the learner-facing per-area progress
   * knows which area advanced. The AREA key only — never the section key
   * (`ela.reading`), the psychometrics, the answer information or the selection
   * `role`. Absent on a legacy (non-Discovery) serving, whose item carries no
   * section.
   */
  section?: DiscoveryAreaKey;
}

/** The Discovery AREA a section key belongs to (`ela.reading` → `ela`). */
export function areaKeyForSection(section: DiscoverySectionKey): DiscoveryAreaKey {
  return section.split(".")[0] as DiscoveryAreaKey;
}

/** Keys that must NEVER appear on a payload sent to the client. */
export const FORBIDDEN_RENDER_KEYS = [
  "difficulty",
  "discrimination",
  "answerKey",
  "skillId",
  "subjectId",
  "baseline",
  "correct",
] as const;

/**
 * Deterministic 64-bit FNV-1a content hash (hex). Not a cryptographic MAC —
 * the bank lives server-side, so this exists to detect *drift* (a bank whose
 * content changed under a stable version between a session's requests), not to
 * resist a forging adversary. Stable across runs and processes.
 */
export function computeSnapshotHash(items: ScoredBankItem[]): string {
  // Canonical, order-independent serialization: sort item fingerprints so a
  // reordered-but-equal bank hashes identically.
  const fingerprints = items
    .map((it) =>
      [
        it.baseline.id,
        it.baseline.skillId,
        it.baseline.subjectId ?? "",
        it.baseline.difficulty.toFixed(4),
        (it.baseline.discrimination ?? 1).toFixed(4),
        it.baseline.lightReading ? "1" : "0",
        [...it.baseline.modalities].sort().join(","),
        it.answerKey,
        it.choices.map((c) => c.id).join(","),
        // Legacy-stable: the term is empty unless the flag is set, so every
        // snapshot pinned before WS4 hashes identically.
        it.uncalibrated ? "uncalibrated" : "",
      ].join("|"),
    )
    .sort();
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const mask = 0xffffffffffffffffn;
  for (const ch of fingerprints.join("\n")) {
    h ^= BigInt(ch.codePointAt(0) ?? 0);
    h = (h * prime) & mask;
  }
  // Algorithm-marked form (GL-A5-5): a bare hex16 is indistinguishable from
  // a truncated digest; the marker makes the FNV fingerprint self-describing.
  return `fnv1a64-${h.toString(16).padStart(16, "0")}`;
}

export interface MakeSnapshotInput {
  bankId: string;
  bankVersion: string;
  contentLanguage?: string;
  items: ScoredBankItem[];
  /** Frozen DB bank content hash (lineage only — see `BankSnapshot`). */
  bankContentHash?: string;
}

export function makeSnapshot(input: MakeSnapshotInput): BankSnapshot {
  return {
    bankId: input.bankId,
    bankVersion: input.bankVersion,
    contentLanguage: input.contentLanguage ?? "en",
    itemPoolSnapshotHash: computeSnapshotHash(input.items),
    items: input.items,
    ...(input.bankContentHash ? { bankContentHash: input.bankContentHash } : {}),
  };
}

export function snapshotRef(s: BankSnapshot): BankSnapshotRef {
  return {
    bankId: s.bankId,
    bankVersion: s.bankVersion,
    itemPoolSnapshotHash: s.itemPoolSnapshotHash,
  };
}

/**
 * The bank version each subject's items came from (raw bank subject →
 * version), for the session's own record (K12-7). A snapshot is drawn from
 * one bank version, so every subject names `snapshot.bankVersion`; the map is
 * what a session persists so the source of each subject's pool is stated per
 * subject rather than implied. Sorted by subject; items without a subject are
 * not listed.
 */
export function subjectBankVersionsOf(snapshot: Pick<BankSnapshot, "bankVersion" | "items">): Record<string, string> {
  const subjects = new Set<string>();
  for (const it of snapshot.items) {
    if (it.baseline.subjectId) subjects.add(it.baseline.subjectId);
  }
  return Object.fromEntries([...subjects].sort().map((subject) => [subject, snapshot.bankVersion]));
}

/**
 * Re-pin a session to its bank. Throws if the rebuilt snapshot's id/version
 * differs or its content hash drifted — so a server can never silently score
 * a learner against a different bank than the one the session started on.
 */
export function verifySnapshot(snapshot: BankSnapshot, ref: BankSnapshotRef): void {
  if (snapshot.bankId !== ref.bankId || snapshot.bankVersion !== ref.bankVersion) {
    throw new Error(
      `bank_snapshot_mismatch: session pinned ${ref.bankId}@${ref.bankVersion}, got ${snapshot.bankId}@${snapshot.bankVersion}`,
    );
  }
  const fresh = computeSnapshotHash(snapshot.items);
  // Normalized comparison: sessions pinned before the marked form (bare
  // hex16) still match their unchanged bank.
  if (!snapshotFingerprintsEqual(fresh, ref.itemPoolSnapshotHash)) {
    throw new Error(
      `bank_snapshot_drift: ${ref.bankId}@${ref.bankVersion} hash ${ref.itemPoolSnapshotHash} != ${fresh}`,
    );
  }
}

/**
 * K-T4: the language one item's copy is in — its own `contentLanguage` (a
 * translated placement item) or the snapshot's.
 */
export function itemContentLanguage(snapshot: Pick<BankSnapshot, "contentLanguage">, item: ScoredBankItem): string {
  return item.contentLanguage ?? snapshot.contentLanguage ?? "en";
}

export function resolveItem(snapshot: BankSnapshot, id: string): ScoredBankItem | undefined {
  return snapshot.items.find((it) => it.baseline.id === id);
}

/**
 * The psychometric view the adaptive engine consumes. UNCALIBRATED items are
 * structurally absent here (WS4): the engine can neither select them for
 * serving nor count them as theta evidence — a wholly-generated item without
 * a calibrated blueprint is held-for-calibration material, not measurement.
 * Legacy snapshots carry no flag and pass through unchanged.
 */
export function bankBaselineItems(snapshot: BankSnapshot, includeOpeningGrades = false): BaselineItem[] {
  return snapshot.items.filter((it) => it.uncalibrated !== true).map((it) =>
    includeOpeningGrades && it.openingGradeBand ? { ...it.baseline, gradeBand: it.openingGradeBand } : it.baseline);
}

/** Count of uncalibrated (theta-excluded) items held in a snapshot. */
export function uncalibratedItemCount(snapshot: BankSnapshot): number {
  return snapshot.items.reduce((n, it) => n + (it.uncalibrated === true ? 1 : 0), 0);
}

/**
 * CCSS math domain / ELA strand → coarse area key. These are the standards'
 * OWN top-level groupings (the segment between the grade and the standard
 * number in `ccss-math.K.CC.B.5` / `ccss-ela.1.RF.3`), so the chip says what
 * the bank actually says — nothing is inferred from the prompt text.
 */
const CCSS_MATH_DOMAIN_AREA: Record<string, string> = {
  CC: "counting",
  OA: "operations",
  NBT: "place_value",
  NF: "fractions",
  MD: "measurement",
  G: "shapes",
  RP: "ratios",
  NS: "numbers",
  EE: "expressions",
  F: "functions",
  SP: "data",
};
const CCSS_ELA_STRAND_AREA: Record<string, string> = {
  RF: "letter_sounds",
  RL: "story_reading",
  RI: "fact_reading",
  L: "words",
  W: "writing",
  SL: "speaking_listening",
};
/** Bank `subjectId` → area key, the fallback when no standard is parseable. */
const SUBJECT_AREA: Record<string, string> = {
  math: "math",
  mathematics: "math",
  ela: "reading",
  english: "reading",
  reading: "reading",
  literacy: "reading",
  writing: "writing",
  science: "science",
  social_studies: "social_studies",
  "social-studies": "social_studies",
  speech: "speech",
  sel: "feelings",
  life_skills: "life_skills",
  "life-skills": "life_skills",
  executive_function: "focus",
  "executive-function": "focus",
};

/**
 * Coarse, non-identifying AREA KEY for an item's learner-facing chip.
 *
 * Reads the item's real curriculum metadata in order of specificity:
 * CCSS math domain / ELA strand → PRE-K foundation subject → NGSS (science)
 * → bank subject → `"general"`. Never returns the standard code itself.
 */
export function areaKeyForItem(item: ScoredBankItem): string {
  const skillId = (item.baseline.skillId ?? "").trim();
  const parts = skillId.split(".");
  const head = (parts[0] ?? "").toLowerCase();
  if (/^ccss[-_]?math$/.test(head) && parts[2]) {
    const area = CCSS_MATH_DOMAIN_AREA[parts[2].toUpperCase()];
    if (area) return area;
  }
  if (/^ccss[-_]?ela$/.test(head) && parts[2]) {
    const area = CCSS_ELA_STRAND_AREA[parts[2].toUpperCase()];
    if (area) return area;
  }
  if (head === "prek" && parts[1]) {
    const area = SUBJECT_AREA[parts[1].toLowerCase()];
    if (area) return area;
  }
  if (head === "ngss") return "science";
  const subject = (item.baseline.subjectId ?? "").trim().toLowerCase();
  return SUBJECT_AREA[subject] ?? "general";
}

/** Project to render-safe content. No psychometrics, no answer key. */
export function toRenderSafeItem(item: ScoredBankItem): RenderSafeItem {
  return {
    servedActivityId: item.baseline.id,
    prompt: item.prompt,
    choices: item.choices.map((c) => ({ id: c.id, label: c.label })),
    surface: item.surface,
    modalities: [...item.baseline.modalities],
    lightReading: item.baseline.lightReading,
    area: areaKeyForItem(item),
    // Four-area Discovery: the coverage AREA of the item's section, never the
    // section key or the selection role. Absent on a legacy serving.
    ...(item.section ? { section: areaKeyForSection(item.section) } : {}),
  };
}

/**
 * The engine bank for ONE Discovery section (four-area Discovery): the section's
 * items only, uncalibrated ones excluded (like `bankBaselineItems`). This is how
 * a section run is scoped to its own subject: the run's engine never sees another
 * section's items, so a section answer can only ever move that section's run —
 * an SEL task can never touch a math θ. A legacy snapshot carries no `section`,
 * so this is only used on discovery-v1 snapshots.
 */
export function discoverySectionItems(
  snapshot: BankSnapshot,
  section: DiscoverySectionKey,
): BaselineItem[] {
  return snapshot.items
    .filter((it) => it.uncalibrated !== true && it.section === section)
    .map((it) => it.baseline);
}

/**
 * The engine bank of the ACADEMIC sections only (`math`, `ela.reading`,
 * `ela.writing`) — the universe the combined bundle θ is finalized over. SEL and
 * Speech are structurally absent, so the combined placement can never carry a
 * `social` / `speech` academic score (contract §1.2). Legacy snapshots (no
 * `section`) return no items here and never go through the combined path.
 */
export function academicDiscoveryItems(snapshot: BankSnapshot): BaselineItem[] {
  const academic: ReadonlySet<DiscoverySectionKey> = new Set<DiscoverySectionKey>([
    "math",
    "ela.reading",
    "ela.writing",
  ]);
  return snapshot.items
    .filter((it) => it.uncalibrated !== true && it.section !== undefined && academic.has(it.section))
    .map((it) => it.baseline);
}

/**
 * The support the server serves (and records) for a retested item: the
 * item's FIRST non-empty authored hint when one exists, else the prompt is
 * re-shown as a worked example. Deterministic per item so the recorded
 * `promptType` always matches what the client rendered.
 */
export function supportForItem(item: ScoredBankItem): RenderSafeSupport {
  const hint = item.hints?.find((h) => typeof h === "string" && h.trim().length > 0) ?? null;
  return hint ? { promptType: "hint", hint } : { promptType: "worked_example", hint: null };
}

/** Throws if a payload bound for the client carries a forbidden key. */
export function assertRenderSafe(payload: unknown): void {
  const seen: string[] = [];
  const visit = (v: unknown, path: string, depth: number) => {
    if (v === null || typeof v !== "object" || depth > 6) return;
    if (Array.isArray(v)) {
      v.forEach((x, i) => visit(x, `${path}[${i}]`, depth + 1));
      return;
    }
    for (const k of Object.keys(v as Record<string, unknown>)) {
      if ((FORBIDDEN_RENDER_KEYS as readonly string[]).includes(k)) {
        seen.push(`${path}.${k}`);
      }
      visit((v as Record<string, unknown>)[k], `${path}.${k}`, depth + 1);
    }
  };
  visit(payload, "$", 0);
  if (seen.length) {
    throw new Error(`render_safety_violation: forbidden key(s) in client payload — ${seen.join(", ")}`);
  }
}

/**
 * Normalize whatever the client sent into a comparable choice token. Accepts a
 * bare string or `{ choiceId }` / `{ id }` / `{ value }`.
 */
export function normalizeResponse(response: unknown): string | null {
  if (typeof response === "string") return response.trim().toLowerCase();
  if (response && typeof response === "object") {
    const r = response as Record<string, unknown>;
    const v = r.choiceId ?? r.id ?? r.value ?? r.selected;
    if (typeof v === "string") return v.trim().toLowerCase();
  }
  return null;
}

/** Server-side scoring against the held answer key. Client never sends correctness. */
export function scoreResponse(item: ScoredBankItem, response: unknown): boolean {
  const got = normalizeResponse(response);
  if (got === null) return false;
  return got === item.answerKey.trim().toLowerCase();
}
