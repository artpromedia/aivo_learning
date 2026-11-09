/**
 * F3 — content sufficiency forecast engine (product-success/f3@1).
 *
 * PURE: no I/O, no clock, no randomness. Input is a launch scope (with its
 * declared scenario), an `InventorySnapshot` built elsewhere from the real
 * inventories, and any approved-but-unfulfilled replenishment tasks. Output
 * is the forecast exactly as docs/product-success/feature-contracts.md
 * (§F3, "Cell semantics") describes it.
 *
 * Truth rules enforced here:
 *   - `eligible` counts only items the snapshot marks eligible AND that are
 *     compatible with the cell (language, response mode, accommodations);
 *     everything else lands in `excluded[{ reason, count }]` — never in the
 *     count;
 *   - demand is DECLARED usage (learners × sessions/week × items/session),
 *     corrected for the declared spaced-repetition share; nothing is
 *     predicted per learner and no probability is invented;
 *   - `confidence` is whatever the scenario DECLARES (default `low`) — it
 *     is never derived from an uncalibrated model;
 *   - an approved replenishment task's `approvedSupply` is a listed
 *     ASSUMPTION (`approved_replenishment_pending`) feeding `pendingSupply`,
 *     never part of `eligible`.
 */
import { createHash } from "node:crypto";
import { CONTENT_KINDS, CONTENT_SUFFICIENCY_HORIZONS, type ContentKind } from "@aivo/db";

export const ENGINE_VERSION = "sufficiency-engine/1";
export const F3_CONTRACT = "product-success/f3@1";
export const F3_SOURCE = { service: "admin-svc", contract: F3_CONTRACT } as const;

export type { ContentKind };
export const KINDS: readonly ContentKind[] = CONTENT_KINDS;
export const HORIZONS: readonly number[] = CONTENT_SUFFICIENCY_HORIZONS;
export const PLANNING_WINDOW_DAYS = 90;

/** Response mode wildcard: an item or scope that is not mode-specific. */
export const ANY_MODE = "any";

export const CONFIDENCE_LEVELS = ["low", "medium", "high"] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

export type InventorySourceStatus = "available" | "unavailable" | "empty";

export interface InventorySource {
  source: string;
  status: InventorySourceStatus;
  /** When the source was read (ISO-8601). */
  asOf: string;
  /** Source version / content hash when the source exposes one. */
  version: string | null;
  /** Rows the reader saw (before eligibility), when available. */
  counted?: number;
  /** Machine reason when `status === "unavailable"`. */
  reason?: string;
}

export interface InventoryItem {
  /** Opaque content reference (pack activity id, bank item key…) — never a learner. */
  ref?: string;
  skillId: string;
  kind: ContentKind;
  /** BCP-47 tag of the item's language. */
  language: string;
  /** Response modes the item supports; `["any"]` when not mode-specific. */
  responseModes: string[];
  /** Accommodations the item is qualified for. */
  accommodations: string[];
  /** False when the reader already disqualified it (license, review, quarantine…). */
  eligible: boolean;
  excludedReason?: string;
  source: string;
}

export interface InventorySnapshot {
  sources: InventorySource[];
  items: InventoryItem[];
}

export interface ScenarioInput {
  learners: number;
  sessionsPerWeek: number;
  itemsPerSession: Record<ContentKind, number>;
  maxExposuresPerItem: number;
  /** 0..1 share of exposures that are purposeful (declared) repetition. */
  spacedRepetitionShare: number;
  note?: string;
  /** Declared confidence of the scenario; never computed. */
  confidence?: ConfidenceLevel;
}

export interface TargetSkill {
  skillId: string;
  subject: string;
  gradeBand: string;
}

export interface ScopeInput {
  scopeKey: string;
  name: string;
  targetSkills: TargetSkill[];
  prerequisiteBand?: string | null;
  /** Prerequisite skills already resolved by the caller (skill graph); empty when unresolved. */
  prerequisiteSkillIds?: string[];
  language: string;
  responseModes: string[];
  requiredAccommodations: string[];
  scenario: ScenarioInput;
}

/** An approved, not-yet-fulfilled replenishment task feeding the NEXT forecast. */
export interface PendingReplenishment {
  taskId: string;
  skillId: string;
  kind: ContentKind;
  language: string;
  responseMode: string;
  approvedSupply: number;
  /** Confidence the reviewer declared on the task (0..1) or null when not given. */
  confidence: number | null;
}

export interface ExcludedBucket {
  reason: string;
  count: number;
}

export interface ForecastCell {
  skillId: string;
  kind: ContentKind;
  language: string;
  responseMode: string;
  /** Current, qualified inventory only. */
  eligible: number;
  /** Items an approved replenishment is expected to add — an assumption, not inventory. */
  pendingSupply: number;
  demand30: number;
  demand60: number;
  demand90: number;
  sufficient30: boolean;
  sufficient60: boolean;
  sufficient90: boolean;
  /** First day (1-based) on which demand exceeds supply, within the planning window; null when never. */
  firstInsufficientDay: number | null;
  /** Items short at the end of the planning window (0 when sufficient). */
  shortfall: number;
  excluded: ExcludedBucket[];
}

export interface FirstShortage {
  skillId: string;
  kind: ContentKind;
  language: string;
  responseMode: string;
  day: number;
  /** The horizon (30/60/90) in which the shortage first appears. */
  planningWindowDays: number;
  shortfall: number;
}

export interface ForecastAssumption {
  kind: string;
  detail: string;
  [key: string]: unknown;
}

export interface ForecastUnknown {
  kind: string;
  detail: string;
  [key: string]: unknown;
}

export type RiskKind = "held_out_leakage" | "accidental_repetition" | "unqualified_generator";

export interface ForecastRisk {
  kind: RiskKind;
  skillId: string;
  kind_cell: ContentKind;
  language: string;
  responseMode: string;
  detail: string;
  count: number;
}

export interface ForecastResult {
  engineVersion: string;
  coverage: "complete" | "partial";
  inventorySources: InventorySource[];
  cells: ForecastCell[];
  firstShortage: FirstShortage | null;
  assumptions: ForecastAssumption[];
  unknowns: ForecastUnknown[];
  confidence: ConfidenceLevel;
  risks: ForecastRisk[];
  digest: string;
}

/* ────────────────────────────── helpers ─────────────────────────────── */

const DAYS_PER_WEEK = 7;

/** Language compatibility: exact tag, or the item's primary subtag equals the scope's ("es-MX" serves "es"). */
export function languageMatches(itemLanguage: string, scopeLanguage: string): boolean {
  const a = itemLanguage.trim().toLowerCase();
  const b = scopeLanguage.trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;
  return a.split("-")[0] === b.split("-")[0] && b.split("-").length === 1;
}

export function responseModeMatches(itemModes: readonly string[], required: string): boolean {
  if (required === ANY_MODE) return true;
  return itemModes.includes(ANY_MODE) || itemModes.includes(required);
}

function accommodationsSatisfied(itemAccommodations: readonly string[], required: readonly string[]): boolean {
  return required.every((a) => itemAccommodations.includes(a));
}

function nonNegative(n: unknown): number {
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0;
}

function clamp01(n: unknown): number {
  const v = typeof n === "number" && Number.isFinite(n) ? n : 0;
  return Math.min(1, Math.max(0, v));
}

/** Canonical JSON (sorted keys) so the digest is independent of key order. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = sortKeys((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

/** sha256 over cells + sources (asOf excluded so identical inventories reproduce). */
export function forecastDigest(cells: ForecastCell[], sources: InventorySource[]): string {
  const payload = canonicalJson({
    engineVersion: ENGINE_VERSION,
    cells,
    sources: sources.map((s) => ({
      source: s.source,
      status: s.status,
      version: s.version,
      counted: s.counted ?? null,
    })),
  });
  return `sha256:${createHash("sha256").update(payload).digest("hex")}`;
}

/** Daily new-exposure demand for one kind (declared usage, SRS-corrected). */
export function dailyDemand(scenario: ScenarioInput, kind: ContentKind): number {
  const perSession = nonNegative(scenario.itemsPerSession?.[kind]);
  const raw =
    (nonNegative(scenario.learners) * nonNegative(scenario.sessionsPerWeek) * perSession) /
    DAYS_PER_WEEK;
  return raw * (1 - clamp01(scenario.spacedRepetitionShare));
}

/* ─────────────────────────────── engine ─────────────────────────────── */

export interface ComputeForecastInput {
  scope: ScopeInput;
  snapshot: InventorySnapshot;
  pendingReplenishments?: PendingReplenishment[];
}

export function computeForecast(input: ComputeForecastInput): ForecastResult {
  const { scope, snapshot } = input;
  const scenario = scope.scenario;
  const pending = input.pendingReplenishments ?? [];
  const assumptions: ForecastAssumption[] = [];
  const unknowns: ForecastUnknown[] = [];
  const risks: ForecastRisk[] = [];

  const maxExposures = Math.max(1, Math.floor(nonNegative(scenario.maxExposuresPerItem)) || 1);
  const srs = clamp01(scenario.spacedRepetitionShare);
  const language = scope.language;
  const modes = scope.responseModes.length > 0 ? [...scope.responseModes] : [ANY_MODE];
  const required = scope.requiredAccommodations ?? [];

  // Declared scenario, verbatim, first.
  assumptions.push({
    kind: "declared_scenario",
    detail: "Demand is the declared usage scenario, not a per-learner prediction.",
    learners: nonNegative(scenario.learners),
    sessionsPerWeek: nonNegative(scenario.sessionsPerWeek),
    itemsPerSession: Object.fromEntries(KINDS.map((k) => [k, nonNegative(scenario.itemsPerSession?.[k])])),
    maxExposuresPerItem: maxExposures,
    spacedRepetitionShare: srs,
    ...(scenario.note ? { note: scenario.note } : {}),
  });
  assumptions.push({
    kind: "demand_formula",
    detail:
      "demandN = learners × sessionsPerWeek × itemsPerSession[kind] × N/7 × (1 − spacedRepetitionShare); " +
      "supply = (eligible + pendingSupply) × maxExposuresPerItem; sufficientN = supply ≥ demandN.",
  });
  if (srs > 0) {
    assumptions.push({
      kind: "spaced_repetition_declared",
      detail: `${Math.round(srs * 100)}% of exposures are declared purposeful repetition and do not consume new items.`,
      share: srs,
    });
  }

  // Skills: targets first (declared order), then resolved prerequisites.
  const skillIds: string[] = [];
  const seen = new Set<string>();
  for (const t of scope.targetSkills) {
    if (!seen.has(t.skillId)) {
      seen.add(t.skillId);
      skillIds.push(t.skillId);
    }
  }
  const prereqs = scope.prerequisiteSkillIds ?? [];
  for (const id of prereqs) {
    if (!seen.has(id)) {
      seen.add(id);
      skillIds.push(id);
    }
  }
  if (scope.prerequisiteBand && prereqs.length === 0) {
    unknowns.push({
      kind: "prerequisite_band_unresolved",
      detail: `prerequisiteBand "${scope.prerequisiteBand}" declared but no prerequisite skills were resolved; only target skills are forecast.`,
      prerequisiteBand: scope.prerequisiteBand,
    });
  }

  // Coverage + source unknowns.
  const unavailable = snapshot.sources.filter((s) => s.status === "unavailable");
  const coverage: "complete" | "partial" = unavailable.length > 0 ? "partial" : "complete";
  for (const s of unavailable) {
    unknowns.push({
      kind: "inventory_source_unavailable",
      detail: `Inventory source "${s.source}" could not be read${s.reason ? ` (${s.reason})` : ""}; its items are not counted and coverage is partial.`,
      source: s.source,
      ...(s.reason ? { reason: s.reason } : {}),
    });
  }

  // Index items by (skill, kind) once.
  const byCell = new Map<string, InventoryItem[]>();
  for (const item of snapshot.items) {
    const key = `${item.skillId}\u0000${item.kind}`;
    const list = byCell.get(key);
    if (list) list.push(item);
    else byCell.set(key, [item]);
  }

  // Pending replenishment index.
  const pendingByCell = new Map<string, PendingReplenishment[]>();
  for (const p of pending) {
    if (!(p.approvedSupply > 0)) continue;
    const key = `${p.skillId}\u0000${p.kind}\u0000${p.language}\u0000${p.responseMode}`;
    const list = pendingByCell.get(key);
    if (list) list.push(p);
    else pendingByCell.set(key, [p]);
  }

  const cells: ForecastCell[] = [];
  let first: FirstShortage | null = null;

  for (const skillId of skillIds) {
    for (const kind of KINDS) {
      const candidates = byCell.get(`${skillId}\u0000${kind}`) ?? [];
      for (const responseMode of modes) {
        let eligible = 0;
        const excluded = new Map<string, number>();
        const bump = (reason: string) => excluded.set(reason, (excluded.get(reason) ?? 0) + 1);

        for (const item of candidates) {
          if (!item.eligible) {
            bump(item.excludedReason ?? "disqualified");
            continue;
          }
          if (!languageMatches(item.language, language)) {
            bump("language_mismatch");
            continue;
          }
          if (!responseModeMatches(item.responseModes, responseMode)) {
            bump("response_mode_unsupported");
            continue;
          }
          if (!accommodationsSatisfied(item.accommodations, required)) {
            bump("accommodation_unqualified");
            continue;
          }
          eligible += 1;
        }

        // Approved replenishment feeding this cell (assumption, not inventory).
        let pendingSupply = 0;
        const cellKey = `${skillId}\u0000${kind}\u0000${language}\u0000${responseMode}`;
        for (const p of pendingByCell.get(cellKey) ?? []) {
          pendingSupply += Math.floor(p.approvedSupply);
          assumptions.push({
            kind: "approved_replenishment_pending",
            detail: `Approved replenishment task ${p.taskId} is expected to add ${p.approvedSupply} ${kind} item(s) for ${skillId} (${language}/${responseMode}); counted as pending supply, not inventory.`,
            taskId: p.taskId,
            skillId,
            contentKind: kind,
            language,
            responseMode,
            approvedSupply: p.approvedSupply,
            confidence: p.confidence,
          });
        }

        const rate = dailyDemand(scenario, kind);
        const supply = (eligible + pendingSupply) * maxExposures;
        const demand = (days: number) => Math.ceil(rate * days - 1e-9);
        const demand30 = demand(30);
        const demand60 = demand(60);
        const demand90 = demand(90);
        const sufficient30 = supply >= demand30;
        const sufficient60 = supply >= demand60;
        const sufficient90 = supply >= demand90;

        let firstInsufficientDay: number | null = null;
        if (rate > 0) {
          // Smallest integer day d with ceil(rate·d) > supply.
          const d = Math.floor(supply / rate + 1e-9) + 1;
          if (d <= PLANNING_WINDOW_DAYS) firstInsufficientDay = d;
        }
        const shortfall =
          demand90 > supply ? Math.ceil((demand90 - supply) / maxExposures) : 0;

        const cell: ForecastCell = {
          skillId,
          kind,
          language,
          responseMode,
          eligible,
          pendingSupply,
          demand30,
          demand60,
          demand90,
          sufficient30,
          sufficient60,
          sufficient90,
          firstInsufficientDay,
          shortfall,
          excluded: [...excluded.entries()]
            .map(([reason, count]) => ({ reason, count }))
            .sort((a, b) => a.reason.localeCompare(b.reason)),
        };
        cells.push(cell);

        if (firstInsufficientDay !== null) {
          const planningWindowDays =
            HORIZONS.find((h) => firstInsufficientDay! <= h) ?? PLANNING_WINDOW_DAYS;
          if (first === null || firstInsufficientDay < first.day) {
            first = {
              skillId,
              kind,
              language,
              responseMode,
              day: firstInsufficientDay,
              planningWindowDays,
              shortfall,
            };
          }

          // Risks on a short cell.
          risks.push({
            kind: "accidental_repetition",
            skillId,
            kind_cell: kind,
            language,
            responseMode,
            detail: `Demand (${demand90} exposures by day 90) exceeds eligible × maxExposuresPerItem (${supply}); the gap would be absorbed by repeating items beyond the declared exposure budget.`,
            count: demand90 - supply,
          });
          const unreviewed = excluded.get("unreviewed_generation") ?? 0;
          if (unreviewed > 0) {
            risks.push({
              kind: "unqualified_generator",
              skillId,
              kind_cell: kind,
              language,
              responseMode,
              detail: `${unreviewed} generated-but-unreviewed item(s) exist for this short cell; they are excluded and must not be used to fill the gap.`,
              count: unreviewed,
            });
          }
          if (kind === "practice") {
            const probes = (byCell.get(`${skillId}\u0000delayed_transfer_probe`) ?? []).filter(
              (item) =>
                item.eligible &&
                languageMatches(item.language, language) &&
                responseModeMatches(item.responseModes, responseMode) &&
                accommodationsSatisfied(item.accommodations, required),
            ).length;
            if (probes > 0) {
              risks.push({
                kind: "held_out_leakage",
                skillId,
                kind_cell: kind,
                language,
                responseMode,
                detail: `${probes} held-out delayed-transfer probe(s) would be consumed as practice if the practice shortage is filled from them; probes are not counted as practice supply.`,
                count: probes,
              });
            }
          }
        }
      }
    }
  }

  const confidence: ConfidenceLevel = CONFIDENCE_LEVELS.includes(
    scenario.confidence as ConfidenceLevel,
  )
    ? (scenario.confidence as ConfidenceLevel)
    : "low";
  if (!scenario.confidence) {
    assumptions.push({
      kind: "confidence_default",
      detail: "The scenario declared no confidence; the forecast reports the default `low`.",
    });
  }

  return {
    engineVersion: ENGINE_VERSION,
    coverage,
    inventorySources: snapshot.sources,
    cells,
    firstShortage: first,
    assumptions,
    unknowns,
    confidence,
    risks,
    digest: forecastDigest(cells, snapshot.sources),
  };
}

/** Cells that need a replenishment task (insufficient within the planning window). */
export function shortCells(cells: readonly ForecastCell[]): ForecastCell[] {
  return cells.filter((c) => c.firstInsufficientDay !== null);
}

/** Dedup key per contract: `<scopeId>:<skillId>:<kind>:<language>:<responseMode>`. */
export function replenishmentDedupKey(
  scopeId: string,
  cell: Pick<ForecastCell, "skillId" | "kind" | "language" | "responseMode">,
): string {
  return `${scopeId}:${cell.skillId}:${cell.kind}:${cell.language}:${cell.responseMode}`;
}
