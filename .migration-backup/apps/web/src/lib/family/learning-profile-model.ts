/**
 * Family learning-profile view-model — PURE honest-label mapping over the
 * family-view wire (lib/api/family-learning-profile). Shared web/native
 * through the `@/` alias, exactly like lib/onboarding/projection-model.ts.
 *
 * HONEST-LABEL INVARIANTS (hard product rules, unit-tested):
 *   1. A band-calibrated placement renders its BAND LABEL and nothing finer —
 *      a band like "3-5" is NEVER printed as an exact grade, and
 *      exactGradeEquivalent is ignored entirely unless calibration==="point".
 *   2. No sourceMode on the wire ⇒ NO source chip at all (assessmentMethod
 *      alone never fabricates one).
 *   3. "reviewed_bank" is neutral "Reviewed item bank" copy; nothing is ever
 *      labeled AI-personalized unless sourceMode explicitly says
 *      llm_personalized.
 *   4. The measured placement is display-only for guardians — this module
 *      exposes no mutation shape, and the acknowledge wire carries no levels.
 *
 * FOUR-AREA INVARIANTS (family-learning-profile/2.0, D01; implementation
 * contract §1–2 — unit-tested):
 *   5. Precision comes from ONE rule, the contracts'
 *      `resolvePlacementPrecisionDisplay`: a point renders only under a
 *      finite, ordered point claim backed by a calibration artifact
 *      (test-only → labelled "(test-only contract)"; production → approved).
 *      `exactGradeEquivalent` never decides precision, and nothing here
 *      re-implements the rule. (The retained 1.0 `placementLevelDisplay` is
 *      the one exception, deprecated — see its note.)
 *   6. A missing ELA subdomain is "not yet measured" — never its sibling's
 *      value; reading is never reused as writing.
 *   7. Exactly four Discovery areas, in DISCOVERY_AREA_KEYS order; anything
 *      else from the wire is dropped with a warning, never a fifth tile. A
 *      1.0 server's coverage comes from the contracts' single legacy rule.
 *      An area or subdomain a 2.0 server did not report has NO state (null,
 *      "Status unavailable") — never a default such as "not started".
 *   8. Coverage, staleness and conflicts are server facts; the chip only
 *      names them (derived chips qualify evidence that exists — they never
 *      replace a state that has none).
 *
 * PLACEMENT AREAS (family-learning-profile/2.1, BK-F3 — unit-tested):
 *   9. One row per subject the server REPORTED (`placementAreasOf`): a 2.1
 *      server's own rows; from a 2.0 / 1.0 server, only what it reported
 *      elsewhere (the Discovery subjects' coverage, each placed subject's own
 *      evidence level) through the contracts' `derivePlacementAreas`, the
 *      rule the server uses. A subject without a row has NO state — never a
 *      sibling's value, never "not started". Placement areas are subject rows
 *      beside the four Discovery areas (invariant 7), never a fifth area.
 */
import {
  DISCOVERY_AREA_KEYS,
  ELA_SUBDOMAIN_KEYS,
  derivePlacementAreas,
  discoveryAreaForSubject,
  isCountedCoverageState,
  isFamilyViewVersion2x,
  legacyInferredCoverage,
  resolvePlacementPrecisionDisplay,
  type CoverageBasis,
  type CoverageReason,
  type CoverageState,
  type DiscoveryAreaKey,
  type DiscoverySubdomainCoverage,
  type ElaSubdomainKey,
  type LegacyCoverageContext,
  type PlacementArea,
  type PlacementAreaBank,
  type PlacementAreaDiscoveryInput,
  type PlacementPrecisionDisplay,
  type PlacementPrecisionInput,
} from "@aivo/aivo-intelligence-contracts";
import {
  parseDiscoveryCoverage,
  parsePlacementAreas,
  type FamilyAcademicPlacement,
  type FamilyLearningProfileView,
  type ParsedDiscoveryArea,
} from "@/lib/api/family-learning-profile";

// ---------------------------------------------------------------------------
// Placement level display (invariant 1)
// ---------------------------------------------------------------------------
//
// The 1.0 tile display, kept byte-for-byte for the current
// FamilyLearningProfileView. Four-area surfaces use `precisionLabelFor`
// (invariant 5) instead.

export type PlacementLevelDisplay =
  /** Band calibration: show the band label, explicitly marked as a range. */
  | { kind: "band"; label: string }
  /** Point calibration with a real exact equivalent. */
  | { kind: "point"; label: string }
  /** Nothing displayable — the tile says "not yet measured", never a guess. */
  | { kind: "unknown" };

/**
 * @deprecated The 1.0 tile display only. Under `calibration === "point"` it
 * reads `exactGradeEquivalent`, which the four-area point rule forbids
 * (implementation contract §2.4, invariant 5). It is kept unchanged for the
 * current FamilyLearningProfileView until that tile moves to
 * `precisionLabelFor` / `PlacementPrecisionLabel` (D01 Session B); new
 * callers use those.
 */
export function placementLevelDisplay(
  p: Pick<FamilyAcademicPlacement, "calibration" | "bandLabel" | "exactGradeEquivalent" | "currentIndependentLevel">,
): PlacementLevelDisplay {
  if (p.calibration === "point") {
    const label = p.exactGradeEquivalent ?? p.currentIndependentLevel;
    return label ? { kind: "point", label } : { kind: "unknown" };
  }
  // Band calibration: the band label is the ONLY legal display. A missing
  // band label may NOT fall back to exactGradeEquivalent (which the server
  // nulls for bands anyway) or to a level that would read as an exact grade.
  return p.bandLabel ? { kind: "band", label: p.bandLabel } : { kind: "unknown" };
}

// ---------------------------------------------------------------------------
// Assessment-method / source chip (invariants 2 + 3)
// ---------------------------------------------------------------------------

export type SourceChip =
  /** Neutral copy for the reviewed, human-curated item bank. */
  | { kind: "reviewed_bank" }
  /** Explicit llm_personalized* modes only. */
  | { kind: "ai_personalized" }
  /** Unknown mode: neutral humanized text, no AI claim. */
  | { kind: "other"; label: string };

export function sourceChipFor(sourceMode: string | null | undefined): SourceChip | null {
  if (!sourceMode) return null; // absent ⇒ no chip at all
  if (sourceMode === "reviewed_bank" || sourceMode === "reviewed_bank_fallback") {
    return { kind: "reviewed_bank" };
  }
  if (sourceMode === "llm_personalized" || sourceMode.startsWith("llm_personalized_")) {
    return { kind: "ai_personalized" };
  }
  return { kind: "other", label: sourceMode.replaceAll("_", " ") };
}

// ---------------------------------------------------------------------------
// Review-status leaves (guardian ack + professional review stay separate)
// ---------------------------------------------------------------------------

/** i18n leaf under parent.learningProfile.guardianStatus.* */
export function guardianStatusKey(
  status: "pending" | "acknowledged" | "changes_requested" | string,
): "pending" | "acknowledged" | "changesRequested" {
  if (status === "acknowledged") return "acknowledged";
  if (status === "changes_requested") return "changesRequested";
  return "pending";
}

/** i18n leaf under parent.learningProfile.professionalStatus.* */
export function professionalStatusKey(
  status: string | null | undefined,
): "notRequired" | "pending" | "approved" | "rejected" | "superseded" {
  switch (status) {
    case "pending":
      return "pending";
    case "approved":
      return "approved";
    case "rejected":
      return "rejected";
    case "superseded":
      return "superseded";
    default:
      return "notRequired";
  }
}

/** Subject key → i18n leaf under parent.learningProfile.subjects.* when
 *  known; null keeps the humanized machine key (never a wrong translation).
 *  snake_case never interpolates into catalog keys. */
const SUBJECT_LEAF: Record<string, string> = {
  math: "math",
  ela: "ela",
  reading: "reading",
  writing: "writing",
  science: "science",
  social_studies: "socialStudies",
};
export function subjectLeaf(subjectKey: string): string | null {
  return SUBJECT_LEAF[subjectKey] ?? null;
}

// ---------------------------------------------------------------------------
// Precision label (invariant 5)
// ---------------------------------------------------------------------------

/** i18n leaf under parent.learningProfile.fourAreas.precision.* */
export type PrecisionLabelKey = "point" | "pointTestOnly" | "band" | "none";

/** The contracts' precision display plus the copy leaf that names it. */
export interface PrecisionLabel extends PlacementPrecisionDisplay {
  labelKey: PrecisionLabelKey;
}

/**
 * Which precision a placement may display. Delegates the whole decision to
 * the contracts' `resolvePlacementPrecisionDisplay` (the rule the server
 * shares); this only picks the label leaf. A 1.0 server's placement goes
 * through the same rule: its band label renders as a range, and a 1.0
 * "point" (no claim, no artifact) is "not yet measured".
 */
export function precisionLabelFor(placement: PlacementPrecisionInput | null | undefined): PrecisionLabel {
  const display = resolvePlacementPrecisionDisplay(placement);
  const labelKey: PrecisionLabelKey =
    display.kind === "point" ? (display.testOnlyContract ? "pointTestOnly" : "point") : display.kind;
  return { ...display, labelKey };
}

// ---------------------------------------------------------------------------
// ELA subdomain rows (invariant 6)
// ---------------------------------------------------------------------------

/**
 * The ELA subdomain a placement measures, or null. A 2.0 placement carries
 * it (`baselineArea` + `subdomain`); a 1.0 placement is resolved from its
 * subject key through the contracts' vocabulary. The legacy umbrella `ela`
 * key is the historical READING key (contracts legacy rule) — it never
 * stands in for writing.
 */
function elaSubdomainOf(p: FamilyAcademicPlacement): { key: ElaSubdomainKey; umbrella: boolean } | null {
  if (p.baselineArea !== undefined) {
    return p.baselineArea === "ela" && p.subdomain ? { key: p.subdomain, umbrella: false } : null;
  }
  const assignment = discoveryAreaForSubject(p.subjectKey);
  if (assignment?.area !== "ela") return null;
  return assignment.subdomain
    ? { key: assignment.subdomain, umbrella: false }
    : { key: "reading", umbrella: true };
}

/**
 * The academic placement that measures a single-subject Discovery area (math),
 * or null. Uses the 2.0 `baselineArea` when present, otherwise the contracts'
 * vocabulary over the subject key. ELA is measured through `subdomainRows`, not
 * here — a Speech/SEL "area" never has an academic placement.
 */
export function academicPlacementForArea(
  view: Pick<FamilyLearningProfileView, "academicPlacements">,
  area: "math",
): FamilyAcademicPlacement | null {
  for (const p of view.academicPlacements) {
    const resolved = p.baselineArea !== undefined ? p.baselineArea : discoveryAreaForSubject(p.subjectKey)?.area ?? null;
    if (resolved === area) return p;
  }
  return null;
}

/**
 * The condition keys (`hint_given` / `visual_model_shown` /
 * `worked_example_shown`) a supported placement recorded, or null when the
 * placement carries no `supportedEvidence` (2.0). A supported LEVEL is shown
 * only when this is non-null — the 1.0 `currentSupportedLevel` (which equals
 * independent on legacy rows) never stands in as supported evidence.
 */
export function supportedConditionKeys(
  placement: Pick<FamilyAcademicPlacement, "supportedEvidence"> | null | undefined,
): string[] | null {
  const evidence = placement?.supportedEvidence;
  return evidence ? evidence.conditionKeys : null;
}

export interface SubdomainRow {
  key: ElaSubdomainKey;
  /** Null ⇒ "not yet measured" — a sibling's placement is never used. */
  placement: FamilyAcademicPlacement | null;
  precision: PrecisionLabel;
}

/**
 * Both ELA rows, always [reading, writing]. A subdomain with no placement
 * of its own renders "not yet measured". An exact subject key wins over the
 * legacy umbrella key for reading.
 */
export function subdomainRows(view: Pick<FamilyLearningProfileView, "academicPlacements">): SubdomainRow[] {
  const exact = new Map<ElaSubdomainKey, FamilyAcademicPlacement>();
  const umbrella = new Map<ElaSubdomainKey, FamilyAcademicPlacement>();
  for (const p of view.academicPlacements) {
    const sub = elaSubdomainOf(p);
    if (!sub) continue;
    const bucket = sub.umbrella ? umbrella : exact;
    if (!bucket.has(sub.key)) bucket.set(sub.key, p);
  }
  return ELA_SUBDOMAIN_KEYS.map((key) => {
    const placement = exact.get(key) ?? umbrella.get(key) ?? null;
    return { key, placement, precision: precisionLabelFor(placement) };
  });
}

// ---------------------------------------------------------------------------
// Discovery areas (invariant 7)
// ---------------------------------------------------------------------------

/**
 * Where a row's state came from: the server's persisted coverage, the
 * contracts' legacy rule (1.0 server), or nothing — a 2.0 server that did not
 * report this area/subdomain (malformed or partial wire).
 */
export type DiscoveryRowBasis = CoverageBasis | "not_reported";

/**
 * A row's coverage facts. A not-reported row has NO state, reason or counts
 * (the chip says "Status unavailable"): it is never presented as a state the
 * server did not send — not even "not started".
 */
export type DiscoveryRowFacts =
  | {
      state: CoverageState;
      reason: CoverageReason;
      basis: CoverageBasis;
      /** Persisted coverage only: legacy counts are never evidence volume. */
      counts: { independent: number; needed: number } | null;
    }
  | { state: null; reason: null; basis: "not_reported"; counts: null };

export type DiscoverySubdomainRow = { key: ElaSubdomainKey } & DiscoveryRowFacts;

export type DiscoveryAreaRow = {
  key: DiscoveryAreaKey;
  /** ELA only: always [reading, writing]; null for the other areas. */
  subdomains: DiscoverySubdomainRow[] | null;
} & DiscoveryRowFacts;

/**
 * A 1.0 server serves no bundle identity, blueprint or item minimums, so the
 * contracts' legacy rule is handed explicit empty values for them. Only the
 * STATES and REASONS of its result are surfaced — never counts, identity or
 * bundle status (legacy rows carry `counts: null`).
 */
const LEGACY_CLIENT_CONTEXT: LegacyCoverageContext = {
  bundleId: "",
  coverageBlueprintVersion: "",
  coverageBlueprintHash: "",
  status: "not_started",
  resumable: false,
  breaksTaken: 0,
  evaluatedAt: "",
  itemsNeeded: { math: 0, "ela.reading": 0, "ela.writing": 0, speech: 0, sel: 0 },
};

const NOT_REPORTED = { state: null, reason: null, basis: "not_reported", counts: null } as const;

function notReportedArea(key: DiscoveryAreaKey): DiscoveryAreaRow {
  return {
    key,
    ...NOT_REPORTED,
    subdomains: key === "ela" ? ELA_SUBDOMAIN_KEYS.map((k) => ({ key: k, ...NOT_REPORTED })) : null,
  };
}

function areaRow(area: ParsedDiscoveryArea, basis: CoverageBasis): DiscoveryAreaRow {
  const counts = (c: { itemsIndependent: number; itemsNeeded: number }) =>
    basis === "persisted" ? { independent: c.itemsIndependent, needed: c.itemsNeeded } : null;
  let subdomains: DiscoverySubdomainRow[] | null = null;
  if (area.key === "ela") {
    subdomains = ELA_SUBDOMAIN_KEYS.map((key): DiscoverySubdomainRow => {
      const sub = area.subdomains?.[key];
      if (!sub) {
        console.warn(`[learning-profile] Discovery ELA subdomain "${key}" not reported`);
        return { key, ...NOT_REPORTED };
      }
      return { key, state: sub.state, reason: sub.reason, basis, counts: counts(sub) };
    });
  }
  return { key: area.key, state: area.state, reason: area.reason, basis, counts: counts(area), subdomains };
}

/**
 * Exactly four Discovery rows, in DISCOVERY_AREA_KEYS order.
 *   - Served coverage (2.0) is used as served; extras are dropped with a
 *     console warning by the parser, and an area (or ELA subdomain) the
 *     server did not report becomes a not-reported row (warned) with no
 *     state, never a guessed one.
 *   - A 1.0 server (no coverage on the wire) goes through the contracts'
 *     `legacyInferredCoverage` — the one rule the server projector uses too:
 *     academic placements count as provisional, Speech/SEL never do, and
 *     science / social studies never count.
 */
export function discoveryAreasFor(
  view: Pick<FamilyLearningProfileView, "familyViewVersion" | "academicPlacements" | "discovery">,
): DiscoveryAreaRow[] {
  const served = parseDiscoveryCoverage(view.discovery);
  if (served) {
    return DISCOVERY_AREA_KEYS.map((key) => {
      const area = served.areas[key];
      if (area) return areaRow(area, served.basis);
      console.warn(`[learning-profile] Discovery area "${key}" not reported`);
      return notReportedArea(key);
    });
  }
  if (isFamilyViewVersion2x(view.familyViewVersion)) {
    // A 2.x server (2.0, 2.1, …) always serves coverage; an unusable value is
    // reported as such rather than re-inferred as if it came from a 1.0
    // revision.
    console.warn("[learning-profile] 2.0 view without usable Discovery coverage");
    return DISCOVERY_AREA_KEYS.map(notReportedArea);
  }
  const legacy = legacyInferredCoverage(
    view.academicPlacements.map((p) => p.subjectKey),
    LEGACY_CLIENT_CONTEXT,
  );
  return legacy.areas.map(({ subdomains, ...area }) =>
    areaRow({ ...area, subdomains: subdomains && keyedSubdomains(subdomains) }, "legacy_inferred"),
  );
}

function keyedSubdomains(
  subdomains: readonly DiscoverySubdomainCoverage[],
): Partial<Record<ElaSubdomainKey, DiscoverySubdomainCoverage>> {
  return Object.fromEntries(subdomains.map((s) => [s.key, s]));
}

/**
 * "n of 4 areas": only counted states (sufficient / provisional) count. Null
 * when any area was not reported — "n of 4" needs all four states, so an
 * unknown area is never silently counted as uncounted.
 */
export function discoveryCoverageCount(rows: readonly Pick<DiscoveryAreaRow, "state">[]): number | null {
  if (rows.some((r) => r.state === null)) return null;
  return rows.filter((r) => r.state !== null && isCountedCoverageState(r.state)).length;
}

// ---------------------------------------------------------------------------
// Placement areas (invariant 9)
// ---------------------------------------------------------------------------

/** The subject rows a view reports, and where they came from. */
export interface PlacementAreasView {
  /**
   * `served`: a 2.1 server's own rows (its area set includes the served
   * bank's subjects). `derived`: a 2.0 / 1.0 server, or an unusable 2.1
   * list — only the Discovery subjects and placed subjects, by the contracts
   * rule; a subject the server never mentioned is simply absent.
   */
  basis: "served" | "derived";
  /** The bank the server read its area set from; null when derived or unknown. */
  servedBank: PlacementAreaBank | null;
  /** Reported subjects only, in SUBJECT_IDS order. */
  areas: PlacementArea[];
}

/**
 * The view's placement areas (FE-S4 renders from this). A subject without a
 * row was not reported: it has no state, and no caller may fill one in.
 */
export function placementAreasOf(
  view: Pick<FamilyLearningProfileView, "familyViewVersion" | "academicPlacements" | "discovery" | "placementAreas">,
): PlacementAreasView {
  const served = parsePlacementAreas(view.placementAreas);
  if (served) return { basis: "served", servedBank: served.servedBank, areas: served.areas };
  if (view.placementAreas !== undefined) {
    console.warn("[learning-profile] unusable placement areas; reading only what the server reported elsewhere");
  }
  // The Discovery rows as reported (or by the 1.0 legacy rule): a row or
  // subdomain with no state stays out, so its subject gets no row either.
  const discoveryAreas: PlacementAreaDiscoveryInput[] = [];
  for (const row of discoveryAreasFor(view)) {
    if (row.state === null) continue;
    const subdomains = (row.subdomains ?? []).flatMap((s) => (s.state === null ? [] : [{ key: s.key, state: s.state, reason: s.reason }]));
    discoveryAreas.push({ key: row.key, state: row.state, reason: row.reason, ...(row.subdomains ? { subdomains } : {}) });
  }
  return {
    basis: "derived",
    servedBank: null,
    areas: derivePlacementAreas({ discoveryAreas, placements: view.academicPlacements, bankSubjects: null }),
  };
}

// ---------------------------------------------------------------------------
// Coverage chip (invariant 8)
// ---------------------------------------------------------------------------

/** i18n leaf under parent.learningProfile.fourAreas.coverage.* (and
 *  fourAreas.coverageMeaning.*). */
export type CoverageChipLabelKey =
  | "notReported"
  | "notStarted"
  | "assessing"
  | "sufficient"
  | "provisional"
  | "insufficient"
  | "inaccessible"
  | "unsupported"
  | "deferred"
  | "stale"
  | "sourcesDiffer";

/**
 * Chip tone — a meaning, not a colour (components map it to token classes).
 * `failure` does not exist here: red is reserved for service failure, never
 * for learner evidence.
 */
export type CoverageTone = "neutral" | "active" | "good" | "caution" | "attention";

export interface CoverageChipModel {
  /** The chip shown: the served state, a derived qualifier of it, or
   *  `not_reported` when the server sent no state. */
  kind: CoverageState | "stale" | "sources_differ" | "not_reported";
  /** The served state underneath — never replaced by a derived chip; null
   *  when the server did not report one. */
  state: CoverageState | null;
  labelKey: CoverageChipLabelKey;
  tone: CoverageTone;
  /** ELA: both subdomain states for the two-part label (never one averaged
   *  word); a subdomain with no served state is "notReported", never its
   *  sibling's. Null for the other areas, under a derived chip (which names
   *  the qualifier instead) and for an area with no served state. */
  parts: { reading: CoverageChipLabelKey; writing: CoverageChipLabelKey } | null;
}

const COVERAGE_CHIP: Record<
  CoverageChipModel["kind"],
  { labelKey: CoverageChipLabelKey; tone: CoverageTone }
> = {
  not_reported: { labelKey: "notReported", tone: "neutral" },
  not_started: { labelKey: "notStarted", tone: "neutral" },
  assessing: { labelKey: "assessing", tone: "active" },
  sufficient: { labelKey: "sufficient", tone: "good" },
  provisional: { labelKey: "provisional", tone: "caution" },
  insufficient: { labelKey: "insufficient", tone: "caution" },
  inaccessible: { labelKey: "inaccessible", tone: "attention" },
  unsupported: { labelKey: "unsupported", tone: "attention" },
  deferred: { labelKey: "deferred", tone: "attention" },
  stale: { labelKey: "stale", tone: "caution" },
  sources_differ: { labelKey: "sourcesDiffer", tone: "attention" },
};

/**
 * The coverage chip for one area (or one skill row). The two derived chips
 * are server facts too — `stale` from a placement's `evidence.stale` flag,
 * `sourcesDiffer` from a served conflict — and they QUALIFY evidence that
 * exists: they replace only a counted state (sufficient / provisional). An
 * area with no usable evidence keeps its own state ("stale" evidence that
 * does not exist would be a false claim). When both apply, staleness wins:
 * it qualifies every report, the conflicting ones included. A null state (not
 * reported by the server) is named as such, never defaulted.
 *
 * ELA subdomains, when given, become the two-part label: each part is that
 * subdomain's own served state, and a subdomain missing from the list (or
 * with a null state) is "notReported" — reading never stands in for writing.
 */
export function coverageChipFor(
  area: {
    state: CoverageState | null;
    subdomains?: readonly { key: ElaSubdomainKey; state: CoverageState | null }[] | null;
  },
  flags: { stale?: boolean; sourcesDiffer?: boolean } = {},
): CoverageChipModel {
  const counted = area.state !== null && isCountedCoverageState(area.state);
  const kind: CoverageChipModel["kind"] =
    area.state === null
      ? "not_reported"
      : counted && flags.stale
        ? "stale"
        : counted && flags.sourcesDiffer
          ? "sources_differ"
          : area.state;
  const partLabel = (key: ElaSubdomainKey): CoverageChipLabelKey =>
    COVERAGE_CHIP[area.subdomains?.find((s) => s.key === key)?.state ?? "not_reported"].labelKey;
  return {
    kind,
    state: area.state,
    ...COVERAGE_CHIP[kind],
    parts:
      kind === area.state && area.subdomains && area.subdomains.length > 0
        ? { reading: partLabel("reading"), writing: partLabel("writing") }
        : null,
  };
}

/** The server's staleness flag for one placement (policy lives server-side;
 *  no client date arithmetic). */
export function isEvidenceStale(p: Pick<FamilyAcademicPlacement, "evidence"> | null | undefined): boolean {
  return p?.evidence?.stale === true;
}
