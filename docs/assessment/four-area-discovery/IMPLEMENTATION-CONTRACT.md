# Four-area Discovery baseline: implementation contract

Status: **governing spec for the P01–P07 + D01 implementation** (review:
[`REVIEW-2026-09-23.md`](./REVIEW-2026-09-23.md); design handoff:
[`docs/design-handoffs/d01-subject-levels/`](../../design-handoffs/d01-subject-levels/README.md)).
Base: `main@d5540df30` (none of the reviewed files changed since the reviewed
`118063bca`; every finding B1–B8 was re-verified at this base — see
[`CODEBASE-MAP.md`](./CODEBASE-MAP.md)).

This document exists because the eight independent slice maps proposed
**incompatible** versions of the same things (four area vocabularies, five
estimate shapes, two coverage-column shapes, one migration number claimed four
times, two projection modules, three governing-revision selectors). Where this
document and a slice map disagree, **this document wins**. Anything it does not
settle is decided by the slice owner, conservatively (preserve behaviour), and
recorded in §9.

---

## 1. Non-negotiables (from the review preamble, restated as testable rules)

1. The Discovery baseline has **exactly four top-level areas**, in this order:
   `math`, `ela` (subdomains `reading`, `writing`), `speech`, `sel`.
   Science and social studies are never administered by the Discovery
   selection, never count toward coverage, never block completion.
2. Math/ELA use academic IRT measures; Speech and SEL use their own measures.
   No Speech/SEL grade, emotional age, IQ, diagnosis or academic score is ever
   produced. Enforced by type (no academic keys on their section types) and by
   test.
3. **Enrolled grade ≠ curriculum target ≠ measured ability ≠ operational
   instructional band.** Four distinct fields, never derived from each other
   on the client.
4. Precision is honest: a point value exists only with a validated, pinned,
   applicable calibration artifact and finite uncertainty. Otherwise a range /
   policy band, or `unmeasured`. Item-count heuristics are never shown as
   confidence.
5. Independent ≠ supported. Supported success never becomes independent
   mastery and never grants an automatic whole-grade gain.
6. Missing / partial / inaccessible / unsupported / deferred / stale /
   conflicting evidence is a **visible typed state**, never a blank, a zero, a
   fabricated value, or an aggregate default.
7. Preserve: server scoring, snapshot pinning (never change
   `computeSnapshotHash` inputs for in-flight sessions), transactional
   finalization + outbox idempotency, append-only revisions, skip/barrier/
   supported-ledger exclusions, Free plan + onboarding, formal IEP human
   authority, tenant/learner isolation, no private learner data in logs or
   cross-tenant training.
8. No invented normative cut scores. Reuse existing constants (named below);
   any new threshold is a named, versioned, documented policy constant marked
   provisional-pending-sign-off in §9.
9. Behaviour change is gated: new selection behaviour only for sessions whose
   `bankParams.selectionVersion === "discovery-v1"`; legacy sessions replay
   byte-identically.

---

## 2. Contract home — `@aivo/aivo-intelligence-contracts` **1.6.0** (additive)

One additive minor bump (core-lane rule, `CONTRACT_FREEZE_V1.md`), noted in
`docs/aivo-intelligence-engine/parallel/claude-to-codex-impact.md`. Types in the
zero-dependency `index` entry (React Native safe); zod in `./schema`
(registered in `CONTRACT_SCHEMAS`); JSON Schema artifacts regenerated
(`schemas:generate`, `schemas:check` green) for the Python consumers (ai-svc,
brain-svc) which get pydantic twins validated against the artifacts.

Web and mobile **import these types**; the handoff's local
`family-learning-profile.v2.ts` / `team.v2.ts` types become re-exports or
adapters over them (no second definition).

### 2.1 `src/discovery.ts`

```ts
export const DISCOVERY_AREA_KEYS = ["math", "ela", "speech", "sel"] as const;      // display + wire order
export type DiscoveryAreaKey = (typeof DISCOVERY_AREA_KEYS)[number];
export const ELA_SUBDOMAIN_KEYS = ["reading", "writing"] as const;
export type ElaSubdomainKey = (typeof ELA_SUBDOMAIN_KEYS)[number];

/** Area → canonical SubjectIds (vocabulary.ts). SEL's canonical subject id is "social"
 *  (Harmony); "social-studies" is a DIFFERENT subject and maps to NO area. */
export const DISCOVERY_AREA_SUBJECTS: Readonly<Record<DiscoveryAreaKey, readonly SubjectId[]>> =
  { math: ["math"], ela: ["reading", "writing"], speech: ["speech"], sel: ["social"] };

/** Any subject spelling (canonical, legacy alias, @aivo/scoring key) → area (+ELA subdomain) or null.
 *  Goes through canonicalizeSubject. science / social-studies / everything else → null. */
export function discoveryAreaForSubject(subject: string): { area: DiscoveryAreaKey; subdomain?: ElaSubdomainKey } | null;

export const COVERAGE_STATES = ["not_started","assessing","sufficient","provisional",
  "insufficient","inaccessible","unsupported","deferred"] as const;
export type CoverageState = (typeof COVERAGE_STATES)[number];
/** States that count toward "n of 4 areas" in the header. */
export const COUNTED_COVERAGE_STATES = ["sufficient", "provisional"] as const;

/** Closed reason vocabulary (machine codes; copy lives in i18n catalogs). */
export const COVERAGE_REASONS = [
  "section_pending", "section_active", "paused_below_minimum",
  "stopped_precise", "stopped_stable", "stopped_item_cap", "bank_exhausted",
  "floor_bound", "ceiling_bound", "finalized_early", "skip_streak",
  "access_barrier", "no_items_for_grade", "no_items_for_access_path",
  "no_items_for_language", "no_reviewed_speech_tasks", "no_age_appropriate_sel_tasks",
  "learner_tasks_only", "adult_observation_only", "learner_and_adult_evidence",
  "external_evidence_governed", "awaiting_external_evidence", "deferred_by_adult",
  "legacy_placement_inferred", "legacy_academic_items_only",
] as const;
export type CoverageReason = (typeof COVERAGE_REASONS)[number];

export const DISCOVERY_BUNDLE_STATUSES = ["not_started","in_progress","paused","complete"] as const;

export interface DiscoverySubdomainCoverage { key: ElaSubdomainKey; state: CoverageState;
  reason: CoverageReason; itemsIndependent: number; itemsNeeded: number; }
export interface DiscoveryAreaCoverage { key: DiscoveryAreaKey; state: CoverageState;
  reason: CoverageReason; itemsIndependent: number; itemsNeeded: number;
  subdomains?: DiscoverySubdomainCoverage[]; /* present iff key === "ela", exactly [reading, writing] */ }
export interface DiscoveryBundleCoverage {
  bundleId: string;                  // adaptive_baseline_sessions.id
  coverageBlueprintVersion: string;  // e.g. "discovery-coverage/1"
  coverageBlueprintHash: string;     // sha256 of the canonical blueprint JSON
  status: DiscoveryBundleStatus;
  resumable: boolean; breaksTaken: number; pausedAfterSection?: number;
  basis: "persisted" | "legacy_inferred";
  areas: DiscoveryAreaCoverage[];    // EXACTLY 4, in DISCOVERY_AREA_KEYS order (zod-refined)
  evaluatedAt: string;               // ISO
}

/** ELA roll-up — NEVER an average. Both counted → "sufficient" iff both sufficient, else
 *  "provisional". Otherwise the area takes the non-counted subdomain state with the highest
 *  precedence: assessing > insufficient > deferred > inaccessible > unsupported > not_started.
 *  Subdomains are always carried so UIs render the two-part label. */
export function rollUpElaCoverage(reading: DiscoverySubdomainCoverage, writing: DiscoverySubdomainCoverage): Pick<DiscoveryAreaCoverage, "state" | "reason">;

/** THE single legacy rule (1.0 revisions with no persisted coverage). Used by the server
 *  projector; clients use it ONLY when talking to a 1.0 server.
 *  math/reading/writing: an existing placement → "provisional" (reason legacy_placement_inferred),
 *  else "not_started". speech/sel → "not_started" (an academic "social" placement sets reason
 *  legacy_academic_items_only and is NEVER an SEL result). basis = "legacy_inferred". */
export function legacyInferredCoverage(placementSubjectKeys: readonly string[], ctx: {...}): DiscoveryBundleCoverage;
```

Persistence shape = `DiscoveryBundleCoverage` (array of exactly 4, `NULL` =
legacy row). The wire's `blueprintVersion` (handoff) is the
`coverageBlueprintVersion` field; the web adapter maps names, the server never
emits two spellings.

### 2.2 `src/subject-measurement.ts`

```ts
export const EVIDENCE_SUFFICIENCY_LEVELS = ["sufficient","provisional","insufficient","not_assessed"] as const; // spelling: not_assessed (matches pedagogy types)
export const MEASUREMENT_CLAIM_KINDS = ["point","range","policy_band","legacy_uncalibrated","unmeasured"] as const;
export interface CalibrationArtifactRef { artifactId: string; key: string; version: string;
  digest: string /* sha256:… */; scope: "test_only" | "production"; approvedAt?: string; }
export interface MeasurementClaim {
  kind: MeasurementClaimKind;
  value: number | null;            // reporting-scale value (e.g. 5.5) — ONLY for kind "point"
  lower: number | null; upper: number | null;   // reporting-scale bounds (point: θ±z·SE mapped; range: range)
  resolution: number | null;       // artifact resolution (0.5 ⇒ halves allowed)
  unit: "grade_equivalent" | "scale_score" | null;
  bandLabel: string | null;        // policy band / range label for kinds range | policy_band
  storedPolicyLevel: string | null;// legacy_uncalibrated only
  reason: string;                  // closed code, e.g. no_artifact | artifact_not_applicable | se_too_wide | floor_bound | legacy_revision | no_evidence
  artifact: CalibrationArtifactRef | null;
}
export interface SupportedEvidence { attempted: number; helped: number;
  promptTypes: string[];           // existing SupportPromptType values
  conditionKeys: string[];         // catalog keys for UI ("directions_read_aloud", …) — projector maps promptTypes
}
export interface SubjectMeasurement {   // SERVER-SIDE persisted record; θ/SE never go on family wires
  subjectKey: string; area: DiscoveryAreaKey | null; subdomain?: ElaSubdomainKey;
  basis: "estimated" | "insufficient" | "prior_only";
  mode: "sgd" | "posterior"; fallbackReason?: string;
  theta: number | null; standardError: number | null; information: number | null;
  independentCount: number; supportedCount: number; distinctSkills: number;
  floorBound: boolean; ceilingBound: boolean; converged: boolean;
  sufficiency: { level: EvidenceSufficiencyLevel; reasons: string[]; version: string };
  claim: MeasurementClaim;
  operational: { band: string /* GradeBand */; policyVersion: string; clampedAtTarget: boolean;
                 clampedAtFloor: boolean; shadow?: { policyVersion: string; band: string } };
  supportedEvidence: SupportedEvidence;
  lineage: { kernelVersion: string; estimatorVersion: string; sufficiencyVersion: string;
             bankId: string; bankVersion: string; bankContentHash: string | null;
             seed: number; seedSource: "none" | "prior_profile" | "enrolled_grade_ladder" | "legacy_unrecorded" };
}
```

### 2.3 `src/learner-profile-sections.ts` (Speech / SEL typed sections)

The handoff shapes (`20-DATA-CONTRACT-MAP.md`), with an `observation` /
`self_report` / `external_assessment` measure kind added so provenance is
honest. **Compile-time guard**: `AssertNoAcademicKeys<CommunicationProfile>`
and `<SelProfile>` (no `exactGradeEquivalent`, `bandLabel`,
`current*Level`, `targetGrade`, `gradeLevel`, `score`, `percentile`, `theta`).
`gradeEquivalent` on the communication profile exists only when the measure
record says the measure yields one (`measure.yieldsGradeEquivalent === true`,
approved) — no producer sets it today.

```ts
export interface MeasureRef { id: string; version: string;
  kind: "criterion_referenced" | "dynamic" | "norm_referenced" | "observation" | "self_report" | "external_assessment";
  yieldsGradeEquivalent?: boolean; }
export interface CommunicationProfile {   // 2.0 wire key: communicationProfile (MEASURED Speech section)
  measure: MeasureRef;
  dimensions: Array<{ key: "receptive"|"expressive"|"classroom_demands"|"speech_sounds"; level: string /* catalog key, descriptive */; note?: string; independent: boolean }>;
  accessMode: string; supports: string[];
  evidence: { taskCount: number; sources: Array<"learner"|"slp"|"teacher"|"caregiver">; assessedAt: string };
  gradeEquivalent?: { value: string; measureId: string };
}
export interface SelProfile {
  strengths: string[];
  skills: Array<{ key: "emotional_awareness"|"regulation"|"social_interaction"; description: string | null;
    sources: Array<{ role: "learner"|"caregiver"|"teacher"|"therapist"; setting: "discovery"|"home"|"class"|"clinic"; observedAt: string }>;
    conflict?: { entries: Array<{ role; setting; description: string }> } }>;
  supports: string[]; observedAt: string;
  learnerTaskEvidence?: { tasksResponded: number; bySkill: Record<string, number> }; // counts only, never a score
}
```

**Key decision:** on the 2.0 wire, `communicationProfile` is the **measured
Speech section** (handoff key). The 1.0 adult-reported synthesis communication
shape moves to `reportedCommunication`. The handoff's structural parser
(`parseCommunicationProfile` requires `measure` + `dimensions`) makes an old
server's value parse to `null`, so a web/server version skew degrades to the
typed "not yet" state, never a crash or a fake section.

### 2.4 `src/family-profile.ts` (wire 2.0 + care-team DTO)

`FAMILY_VIEW_VERSION_2 = "family-learning-profile/2.0"`. All 1.0 fields keep
their names/types (`calibration` stays `"point" | "band"`; `confidence` stays
on the wire and is `null` for new rows). Additive per placement:

```ts
precision: MeasurementClaim            // server claim, projected (no θ/SE)
estimate: { independentCount; supportedCount; evidenceCount }  // counts only
calibrationArtifact: { artifactId; scope; approvedAt? } | null
evidence: { assessedAt: string | null; stale: boolean; staleSince: string | null; sufficiency: EvidenceSufficiencyLevel }
supportedEvidence: { conditionKeys: string[] } | null
baselineArea: DiscoveryAreaKey | null; subdomain?: ElaSubdomainKey
source: "baseline" | "carried_forward" | "recommendation" | "legacy"
baselineScope: "in_blueprint" | "out_of_blueprint"
```

Header additive: `assessment: { assessedAt; startedAt? } | null`,
`discovery: DiscoveryBundleCoverage` (always 4 areas; `basis` says whether
persisted or legacy-inferred), `communicationProfile`, `reportedCommunication`,
`selProfile`, `newerRevisions: { newestPending: {revisionId, profileVersion, createdAt} | null; newerNonGoverningCount: number }`,
`authorization: { audience; fingerprint }`.

**Point rule (UI and server agree):** render a point iff
`precision.kind === "point"` AND `precision.value`, `precision.lower`,
`precision.upper` are finite AND `calibrationArtifact` present AND
(`scope === "test_only"` → label "(test-only contract)"; `scope ===
"production"` → `approvedAt` present). Anything else degrades to
`precision.bandLabel` (range/policy band) or "Not yet measured". The UI never
reads `exactGradeEquivalent` to decide precision.

Care-team DTO (`GET …/profile/care-team-view?role=`):

```ts
export const CARE_TEAM_ROLES = ["teacher","therapist","caregiver"] as const;
export const OMITTED_GROUPS = ["academic_levels","independent_vs_supported","guardian_notes",
  "evidence_provenance","sel_skills","communication_dimensions","clinical_supports"] as const;
export interface RoleScopedPlacementSummary {
  role: CareTeamRole; learnerLabel: string; revisionId: string; profileVersion: number;
  approvedAt: string | null;          // ISO — clients format labels
  areas: Array<{ key: DiscoveryAreaKey; classTarget: string | null; instructionalStart: string | null;
                 supports: string[]; evidence: { assessedAt: string | null; state: CoverageState } }>; // EXACTLY 4
  communication: { dimensions: Array<{ key; level }>; accessMode: string | null; measureId: string | null } | null;
  sel: { supports: string[]; strengths: string[] | null } | null;
  readingDemand: string | null;
  omitted: OmittedGroup[];            // every withheld group — drives locked rows
  authorization: { audience: CareTeamRole; fingerprint: string };
}
```

Built **by allowlist** from the governing revision, never by deleting keys
from the parent payload. `?role=` is an optional disambiguator: it can only
select among the caller's own proven audiences, never widen, and is echoed.

### 2.5 `src/instructional-context.ts` (P04)

`SubjectInstructionalContext` — one resolved per-subject context shared by
lesson shell, tutor chat, homework adaptation, homework chat:
`{ contractVersion, fingerprint, governedProfileRevisionId, profileVersion,
subjectRequested, subjectCanonical, area, subdomain,
classObjective{enrolledGrade, targetCurriculumGrade, curriculumFramework},
academic{ state: "measured"|"provisional"|"legacy_uncalibrated"|"not_assessed"|"not_applicable",
independentBand, supportedBand, instructionalBand, claimKind, assessedAt, sufficiency },
operational{ deliveryBand, deliveryBandSource, readingDemandBand, languageComplexity, policyVersion },
access{ supports, responseModes, audioSupport, accessPlan },
communication{ state, accessMode, supports }, sel{ state, supports, strengths },
missingEvidence: string[] }`. Python gets a pydantic twin + shared golden
fixtures (`schemas/golden/instructional-context.cases.json`) proving parity.
**No grade computation in Python.**

---

## 3. Logic homes (contracts stay logic-light)

| Logic | Home |
|---|---|
| Estimation kernel (`estimateSubjects`, `sgdStep`, posterior per subject) | `packages/adaptive-baseline/src/kernel.ts` |
| Sufficiency evaluator (one), claim resolver, operational band projection, scale-artifact validation, `BASELINE_EVIDENCE_MAX_AGE_DAYS` | `packages/scoring` |
| Governing-revision selector (`selectGoverningRevision`, `selectNewerRevisionContext`, `selectRevisionForBaselineSession`) | `packages/db/src/governed-profile.ts` |
| Canonical learner policy engine (moved verbatim from family-svc; family-svc re-export shims) | `packages/db/src/learner-policy/` |
| Coverage blueprint + coverage evaluator + bank inventory | `services/assessment-svc` |
| Family-view 2.0 projector + care-team projector (ONE module) | `services/assessment-svc/src/services/family-profile-projection.ts` |
| Instructional-context resolver | `packages/pedagogy/src/adaptive/instructional-context.ts` |

## 4. Evidence sufficiency vs coverage (one evaluator, two layers)

* **Sufficiency** (per measured subject, `@aivo/scoring`
  `assessEvidenceSufficiency`, version `evidence-sufficiency/1`), reusing
  existing constants only: `SUBJECT_THETA_MIN_ITEMS = 4`, `SE_STOP = 0.5`.
  `not_assessed` (n = 0 / prior-only) · `insufficient` (n < 4) · `provisional`
  (SE > 0.5, floor/ceiling bound, not converged, or < 2 distinct skills) ·
  `sufficient`.
* **Coverage** (per area, assessment-svc) = workflow layer
  (`not_started`/`assessing`/`inaccessible`/`unsupported`/`deferred`) **on top
  of** sufficiency for academic sections: a closed academic section's coverage
  state **is** its sufficiency level (`not_assessed`→`insufficient` once
  closed). A `placement_stable` stop with SE 0.8 is therefore `provisional` in
  both places — never "sufficient" in one and "provisional" in the other.
* Speech / SEL coverage come from their own evidence rules (§6).

## 5. Measurement decisions (P02)

1. One versioned kernel (`aivo-irt-kernel/1.0.0`) honouring authored a/b/**c**
   and the configured mode (`AIVO_BASELINE_ESTIMATOR`, default `sgd`),
   applied **independently per canonical subject**; never borrows another
   subject's evidence; below 4 items → `basis: "insufficient"`, θ null.
   Guessing-aware subject θ **will move new placements** (every v2 item has
   c = 0.2) — intended by the review; the legacy 2-PL subject value stays in
   `estimatorShadow` for comparison.
2. **Seed / prior: unchanged in the serving path** (seed 0, recorded
   `seedSource: "none"` / legacy `"legacy_unrecorded"`). The critic proved a
   ladder seed alone moves a 6-wrong Grade-7 learner from band 5 to band 7;
   it ships only together with delivery-policy/2.
3. **Delivery policy stays `delivery-policy/1` operationally.**
   `projectOperationalBand` wraps today's `deliveryLevelFromTheta`
   (every consumer unchanged). **delivery-policy/2** (ladder-relative, for
   banks whose parameter scale is the authored grade ladder) is computed in
   **shadow** and persisted in `operational.shadow` — no cutover without
   product + psychometric sign-off (§9 Q2).
4. The **measurement record is never clamped to enrollment**; only the
   operational band clamps (and records `clampedAtTarget/Floor`).
5. `MAX_ABS_DIFFICULTY = 3` and the enrolled-grade prior are **not changed**
   (both alter snapshot/stop behaviour); items with |b| > 3 are reported by the
   bank inventory as "outside serving clamp" (74 in v2) and the claim resolver
   marks estimates at the clamp as `ceilingBound`/`floorBound`.
6. **Supported level:** the automatic one-band boost is removed. Supported =
   independent unless ≥ 2 helped successes whose median difficulty projects
   to a higher operational band (capped at target); the evidence is recorded
   either way (`supportedEvidence`). (§9 Q3 for sign-off.)
7. `confidence` (item-count ramp) → `null` on new rows (type `number | null`,
   `@deprecated`); `evidence.sufficiency` replaces it everywhere it was shown.
8. **Calibration artifacts:** immutable `measurement_scale_artifacts` table +
   env pins `AIVO_SCALE_ARTIFACT_PINS="key@version#sha256:…"`; digest
   recomputed at load; production/staging refuse `test_only`, unapproved,
   withdrawn or mismatched artifacts and **fail closed to band output** (never
   crash a baseline). `registerExactGradeCutScores` (test-only registry) is
   deleted. **No production artifact ships.** Test-only fixtures live only
   under `__tests__/fixtures/*.test-only.json`.
9. Fractional values only via an artifact whose `resolution` divides them;
   `normalizeGradeBand("5.5")` stays `null` (whole-band consumers go through
   the explicit operational projection).
10. Legacy producer `/api/assessments/learner/discovery/*/complete` is **not
    retired** (no owner decision) but stamps
    `delivery_levels_source: "discovery_accuracy_logit"` (the global
    `delivery_level_source` stays `"baseline_theta"`, which identity-svc's
    grade-change re-projection depends on — §9 N-C) and never contributes
    coverage.

## 6. Coverage decisions (P01) — blueprint `discovery-coverage/1`

| Section | Measure | Items | Evidence rule |
|---|---|---|---|
| `math` | academic_irt | min 4 (`SUBJECT_THETA_MIN_ITEMS`), per-section cap 8 | sufficiency (§4) |
| `ela.reading` | academic_irt | min 4, cap 8 | sufficiency |
| `ela.writing` | academic_irt | min 4, cap 6 | sufficiency |
| `sel` | sel_task (learner responses, **not scored**) + governed adult observations | min 4 tasks | learner tasks only → at most `provisional` (`learner_tasks_only`); learner + ≥1 adult observation → `sufficient`; adult only → `provisional` (`adult_observation_only`); no in-window SEL items and no observations → `unsupported` (`no_age_appropriate_sel_tasks`) |
| `speech` | communication_measure | no learner tasks exist | governed external evidence (therapist/SLP assessment) → `provisional`/`sufficient` per its own record; pending requirement → `deferred`; otherwise `unsupported` (`no_reviewed_speech_tasks`) |

* Bundle cap = existing `MAX_ITEMS` × sections is **not** used; the bundle
  keeps brief sections with breaks at section boundaries (the existing web
  every-5 break stays). Per-section caps above are provisional (§9 Q4).
* **Prerequisite exploration:** for `discovery-v1`, each academic section's
  candidate snapshot = today's near pool (nearest-12 / take-6, hash-rotated)
  **plus** a deterministic ladder of one approved item per grade from
  `g-1` down to `max(0, g-4)` (depth 4, provisional §9 Q4), rotated by
  `hash(learnerId:section:grade)`, tagged `role: "prerequisite_probe"`
  (role/grade never enter `computeSnapshotHash`).
* Blueprint-aware readiness **before and after** selection
  (`assessCoverageBlueprint`, `assessSnapshotCoverage`); `assessBankCoverage`
  and its constants stay for existing callers. Missing writing/SEL/speech
  never blocks start; they become explicit states. Math + reading floors
  still gate start (fail closed in prod, as today).
* `loadFrozenBank(db, bankId, version?)` pins the session's bank version and
  orders versions **semver-correctly** (today `desc(version)` on varchar sorts
  `v10` below `v2`).
* Skips, barriers, unsupported audio and supported answers are never
  independent wrong answers (existing ledgers).
* Finalize of an unfinished bundle stays allowed (current behaviour) but
  coverage shows the truth; the finalizer **re-reads state under `FOR
  UPDATE`** and recomputes (or 409s on `servedCount` change) — fixing the
  stale-state spread, the `completedAt` overwrite, and the raw-key `nObs`
  lookup in one PR.
* Operational bank inventory: `pnpm assessment:bank:inventory [--json]
  [--bank] [--version] [--file]` — bank/version/digest, section×grade
  coverage, access/language paths, calibration state, gaps. **No learner
  records read.** Staff-only; any workflow wrapper registered in
  `scripts/ci/production-mutation-inventory.json`.
* Bank pipeline accepts future reviewed Speech/SEL content (`speech`
  subject, `measure`, `response_modes`, `content_language`, `rubric`);
  **reading MCQs are never relabelled as speech**.

## 7. Authorization decisions (P05)

* family-view: owner or guardian seat (primary **and** valid secondary
  guardians) via the canonical engine. LEARNER tokens → 403
  `learner_token_refused` on every adult/raw profile surface (confirmed leak
  fixed). PLATFORM_ADMIN → requires `x-support-reason` + audit.
  SCHOOL_/DISTRICT_ADMIN, SPED_LEAD → no family-view/care-team-view; raw review
  surfaces only with school assignment.
* care-team-view: teacher = accepted teacher relationship; therapist = active
  caseload / therapist grant; caregiver = caregiver grant; expired / revoked /
  suspended / narrowed canonical grants override stale ACCEPTED legacy links.
  Tier allowlists anchored to the existing permission catalogue.
  **Caregiver is supports-only in v1** (design 1j: `academic_levels` always
  omitted for caregiver). Teacher gets class target + instructional start;
  `independent_vs_supported`, `guardian_notes`, `evidence_provenance` are
  omitted for all care-team roles in v1.
* Every revision/evidence query tenant-scoped to `learner.tenantId`.
  `cache-control: private, no-store`. `authorization_unavailable` → **503**
  (maps to the designed "service unavailable + retry" state); policy denials →
  403 with `policy.*` code.
* Client caches keyed `learnerId + revisionId + authorization.fingerprint`;
  cleared on any policy 403, account switch, child switch.
* The web care-team brain summary route (`api/team/learners/[id]/brain-summary`)
  reads an arbitrary `brain_states` row (no ORDER BY / approval filter) — fixed
  to the governing/approved brain so one page never shows two revisions.

## 8. Migration allocation (merge order; each: SQL + down file + journal
entry with `when` > previous + `down/destructive-exports.json` +
`verify-finalize-objects.mjs` update where finalize writes)

| # | Owner | Contents |
|---|---|---|
| 0296 | P03 | `learner_adaptive_profiles`: `assessed_at`, `assessment_started_at`, `source_baseline_session_id`, `measured_from_revision_id`, `discovery_coverage jsonb NULL`, `estimator_version`, `measurement_lineage jsonb NULL`; `uq_lap_baseline_session`; declare existing `uq_learner_adaptive_profiles_version`; partial governing index `(learner_id, profile_version DESC) WHERE review_status='approved'` |
| 0297 | P01 | `adaptive_baseline_sessions`: `coverage jsonb NULL`, `coverage_blueprint_version`, `paused_at`, `breaks_taken`; one-in-progress partial unique index (dedupe first, recorded in destructive-exports); `assessment_bank_items`: `measure`, `response_modes`, `content_language`, `rubric` (nullable) |
| 0298 | P02 | `measurement_scale_artifacts` (immutable); `learner_profiles.subject_estimates jsonb NULL` |
| 0299 | P04 | lesson-cache `reading_demand` key + instructional-context fingerprint/revision columns on `homework_assignments` |
| 0300 | Speech/SEL producer | `speech_profile jsonb NULL`, `sel_profile jsonb NULL` on `learner_adaptive_profiles` — only together with a real producer |

## 9. Decisions taken by default — need owner sign-off (not blockers)

| # | Decision (default shipped) | Owner |
|---|---|---|
| Q1 | Deployed winning bank contents unknown; inventory command shipped, not run against prod. It also names the winner under the pre-semver (lexical) order and flags a difference: until sessions persist `bankVersion` (Phase 3), such a flip moves unpinned in-flight sessions to another bank at deploy (`bank_snapshot_mismatch`) — run it before deploying the semver rule | ops (authorized operator) |
| Q2 | delivery-policy/2 + ladder seed: **shadow only**; no operational band change | product + psychometrics |
| Q3 | Supported level: ≥ 2 helped successes above the independent band, capped at target | assessment owner |
| Q4 | Section caps (8/8/6), SEL min 4 tasks, prerequisite depth 4 | product + psychometrics |
| Q5 | SEL learner MCQs served as unscored `sel_task` evidence; never described/interpreted into strengths; sufficiency requires adult observation | SEL/clinical owner |
| Q6 | Speech: no reviewed tasks → `unsupported` unless governed SLP evidence | SLP/clinical owner + content |
| Q7 | Caregiver care-team view supports-only; teacher no independent/supported | product + privacy |
| Q8 | Legacy discovery-chapter route kept, relabelled, excluded from coverage | product |
| Q9 | Staleness window = existing `REBASELINE_MAX_AGE_DAYS` (90) moved to `@aivo/scoring` | product |
| Q10 | ELA umbrella for chat/homework = requested subdomain when evidenced, else minimum of evidenced subdomains (labelled) | education owner |
| Q11 | Educationally reviewed end-to-end generated-content evaluation set — not produced (needs educators) | education owner |
| Q12 | A pending synthesis **below** a newer approved head (a later baseline or recommendation_effect row — the latter now built on the governing base, never on the pending content, critic S11) stays below it: the review route still approves it (200) but does not re-head, so it never governs, and the family view (which reports only pending rows *above* the head) stops listing it. Behaviour kept as shipped. Options for the owner: approve → 409 `newer_approved_head` or re-head (new approved revision on top); or recommendation apply refuses with a typed reason while a synthesis is pending | product + SPED/assessment owner |
| Q20 | **Enrollment-relative adaptation band (P04 N-B part 2) — DEFERRED.** `bandFromMastery` (`packages/lesson-shell/src/adaptation.ts` + the brain-svc `adaptation_profile.py` mirror) feeds lesson-shell TEMPLATE selection (the generated cell keys on `difficultyBand`). Making it enrollment-relative and unclamped served above-grade templates to an above-baseline learner (a Grade-3 learner at θ 0.1 got an algebra template), which violates the delivery-policy clamp (§1.3, §5.4: served/instructional content stays at the enrolled curriculum target; measured ability adjusts support, not the topic). Reverted to the absolute-scale band; **kept** N-B part 1 (read θ under the canonical `reading`/`writing` keys, not the never-present `ela` family key). To make the band enrollment-relative for the tutor/render adaptation path *without* escalating the served template, drive template selection from the operational (clamped) band (`projectOperationalBand`, P02-K3) and let the relative band inform only support/pacing. | product + assessment owner |
| P02-K1 | Kernel (`aivo-irt-kernel/1.0.0`) structural rules — no thresholds. Bound flags describe the evidence (§5.5): `floorBound` = no correct independent answer, θ at/below −`servingDifficultyClamp` (the caller passes assessment-svc `MAX_ABS_DIFFICULTY`; absent ⇒ not checked), or the posterior ran into its lower bound (it then falls back to SGD, `posterior_not_converged`); `ceilingBound` mirrors it. Deliberately NOT "θ below the easiest administered item": a seed-0 SGD walk or the N(0,1) posterior lags on-level learners (1000 simulated on-level Grade-7 learners, 8 items at b ∈ {1.1, 1.65, 2.2}, c 0.2: 970 flagged by that rule, 1 — no correct answer — by this one) — that is imprecision, reported by the SE (`se_above_stop`), not a bound. SGD `converged` = the subject's pattern holds both a correct and an incorrect answer (posterior: the estimator's own `converged`, fallback codes as the serving path). Posterior per subject uses the unchanged default prior N(0,1) (map P02 open question 1). Below-minimum subjects are reported (`insufficient` / `prior_only`), never omitted; zero independent responses is `prior_only` (θ null) whatever `minItems` says. The pre-kernel 2-PL subject value survives only as the frozen `legacySubjectThetas2pl`, recorded by `finalizeServerSession` as `estimatorShadow.legacySubjectThetas2pl` (§5.1) | psychometrics |
| P02-K2 | Claim resolver (`measurement-claim/1`), never clamped to enrollment (§5.4) on any path. `policy_band` label = the WS5 ±1 neighbourhood around the delivery-policy/1 band WITHOUT the enrollment cap; a side the policy cannot see past (its open top class = `clampedAtTarget`, its open bottom class or the K floor = `clampedAtFloor`) or the estimate is bound on is open-ended (θ=+100 enrolled 7 ⇒ `≥6`; θ=−100 enrolled 12 ⇒ `≤10`; both sides ⇒ `K-12`), and `floor_bound` / `ceiling_bound` take precedence over `no_artifact` / `artifact_not_applicable` / `no_standard_error` as the reason. Artifacts may only tighten the kept platform point gates (`MIN_ITEMS_FOR_EXACT_GRADE` 6, `MAX_SE_FOR_EXACT_GRADE` 0.35) and exist only for math / reading / writing. A range leaving the calibrated θ range, or bound on a side, runs to the scale's end there and is labelled open-ended (`≤` / `≥`). The 1.0 adapter `resolveGradePrecision` (now `grade-precision/2.0.0`) keeps 1.0 fields in the 1.0 vocabulary (`K` \| `n` \| `a-b`): a reporting-scale range or a non-whole point (5.5 — 1.0 clients print a point from `exactGradeEquivalent`) widens outward to whole K–12 grades (0 ⇒ K, open side ⇒ K / 12; a non-grade scale ⇒ the 1.0 policy band), and a policy band keeps the WS5 1.0 label the writer already writes (`operationalPolicyBand`, capped at enrollment — a 1.0 display field only; the uncapped claim travels in `claim` and is what the 2.0 wire carries once Phase 3 writes it) | assessment owner + psychometrics |
| P02-K3 | `projectOperationalBand` flags: `clampedAtTarget` = θ in the policy's open top class (band = target); `clampedAtFloor` = the open bottom class or the K floor. delivery-policy/2 shadow = the v1 offsets applied to θ made enrollment-relative on the bank's documented ladder (`BASELINE_CORE_V2_GRADE_LADDER`: anchor 4, 0.55/grade) — see Q2 | product + psychometrics |
| P01a-1 | `discovery-v1` start floor: math and reading each need `SUBJECT_THETA_MIN_ITEMS` in-window items **and** an item at every prerequisite-ladder grade g-1 … max(0, g-4); any ladder gap blocks start in production/staging (fail closed, like the existing gate) | product + psychometrics |
| P01a-2 | SEL in `discovery-coverage/1`: no per-section cap (the contract sets none; the engine's MAX_ITEMS still bounds a run). `sufficient` needs ≥ 4 unscored tasks **and** ≥ 1 governed adult observation; fewer tasks with an observation → `provisional` (`learner_and_adult_evidence`) | SEL/clinical owner |
| P01a-3 | A closed academic section below its minimum that recorded any access barrier is `inaccessible` (`access_barrier`), not `insufficient` | assessment owner |
| P01a-4 | An ELA-umbrella bank subject (`ela`, `English Language Arts`) counts as **reading** evidence, never writing (same fold as `legacyInferredCoverage`) | education owner |
| P01a-5 | A pinned bank version that is not servable is a typed refusal (`bank_version_unavailable`) in every environment — never the latest version, never the dev seed; a `discovery-v1` session never falls back to the dev seed | assessment owner |
| P01a-6 | Since migration 0297 both bank importers persist `measure` / `response_modes` / `content_language` / `rubric` as the item states them (NULL when the item does not carry the field or sets `measure: null` — never a claimed default). The frozen content hash covers a field only when it is recorded AND is not `measure: "academic_irt"` / `content_language: "en"` — the values NULL already means, which the pre-0297 guard accepted outside the hash — so v1 / v2, and any bank frozen before 0297 whose items stated those two values, hash exactly as before and re-import as a no-op (such a version keeps NULL in those columns; a first import stores the stated values); any other change under a frozen version is refused. A rubric (an object) enters the hash as its canonical JSON text (keys sorted at every depth — the contracts' `stableStringify`), never in the file's key order: the column is jsonb, which keeps no key order, so only the canonical text can be recomputed from the stored row (no bank frozen before 0297 carries a rubric, so no frozen hash moves). The bank inventory's hash recomputation applies the same rule (its neutral values, served language and canonical text are twin-tested against the import guard, and a DB test runs the real importer and verifies the frozen bank), and its per-grade blueprint coverage counts only what discovery-v1 may serve (served language, the section's own measure). The inventory still hashes `choices` as stored: a bank whose choice objects are authored in another key order than jsonb's (shorter keys first; v1 / v2's `id`, `label`, `correct` already are) reports an integrity mismatch it does not have — the pre-0297 hash covers `choices` as authored, so that cannot change without moving every frozen hash. Refused before any write: a subject not spelled exactly as validate-bank's SUBJECTS (`speech` included; every other Speech spelling — `Speech`, `speech_language`, `Speech & Language Therapy` — is refused); a `speech` item without measure `communication_measure` and a `speech.` skill (an academic item is never relabelled as Speech); a measure labelling another subject (`sel_task` → `sel`, `communication_measure` → `speech` only); malformed response modes / language / rubric; no IRT, no choices or no answer key (those columns are NOT NULL: the tables hold multiple-choice items only, so a voice-response Speech task waits for a later migration). The database also refuses any Speech-named subject (any spelling containing "speech") without `communication_measure` — an explicit `academic_irt` or a NULL (`assessment_bank_items_speech_measure_ck`, 0297); a stored legacy Speech-named row leaves that constraint NOT VALID (new rows still refused, the row untouched, a NOTICE with the count) until the version holding it is retired and the constraint is validated. Serving: legacy selection and the adult capability never use an item recorded as non-academic or in a language other than `en` (NULL = today's item, so every existing bank selects byte-identically), and discovery-v1 serves an SEL task only in the SEL section (no Speech learner tasks). The 0297 rollback refuses while such items exist | assessment owner + content |
| M-0296 | `measurement_lineage` stays server-side: the two raw review reads that send a stored revision row whole (`GET …/profile/revisions/latest`, `GET /api/baseline/:learnerId/adaptive-profile` — notes and provenance included, those surfaces' purpose) drop it (assessment-svc `rawRevisionWire`), so the Phase 3 writer's lineage reaches no wire by default; every other 0296 column is sent as stored | assessment owner + privacy |
| M-0297 | One in-progress bundle per learner, enforced by the database. The 0297 dedupe keeps each learner's most recently active in-progress session (by `updated_at`, which every answer bumps, then `started_at`, `created_at`, `id`) and marks the others `abandoned`: when a double-fired start opened two rows and the client kept answering the older one, that run stays resumable, never the untouched newer row (the start route resumed by `started_at` alone; with one row left it resumes that one). Each abandoned row is recorded in `adaptive_baseline_session_dedupes`; its down exports that table and does not re-open the rows (a stale resumable run). 0297 is flagged **unsafe for an assessment-svc image rollback** (author-time register, `docs/devops/rollback-runbook.md`): a pre-0297 image answers 500 against the index on an unresumable-run `/start`, a concurrent-start loser, an abandoned-run `/respond` while a newer run is in progress, and the flag-gated legacy start — its 5xx body echoing the driver's query parameters (the serialized run state); old pods serve the new schema during the rollout; recovery is roll-forward, or the 0297 down migration before a pre-0297 image runs. `breaks_taken` is `NOT NULL DEFAULT 0` as §8 asks; on a session written before 0297 (`coverage_blueprint_version` NULL) that 0 means "not tracked in this column" — `/finalize` kept the learner's exit-ticket count in `state.exitTicket.breaksTaken` — and is never presented as a measured count (§1.6). `/start` abandons an in-progress run it cannot resume before opening a new one. A concurrent start that loses the insert race resumes the winner; if the winner cannot be resumed, the loser gets a typed `409 baseline_session_in_progress` (retryable). The retired client-authoritative start (flag-gated) abandons the learner's previous in-progress run in the same transaction, and answers the same typed 409 when a concurrent start commits first. `/respond` never re-opens a run: a run that is not in progress is refused before any scoring (`409 baseline_session_not_in_progress`, carrying its `status`, `retryable: false` — `/start` resumes the current run; a completed run keeps `409 "Session already completed"`), and the answer's state write commits only while the run is still in progress (an abandon that lands meanwhile rolls the whole answer back to the same 409). `discovery_coverage` / session `coverage` are CHECKed, when present, to hold exactly the four area keys `math`, `ela`, `speech`, `sel` in that order; the rest of the shape (states, reasons, counts, ELA subdomains) is the writer's contracts schema | assessment owner |
| M-0298 | `measurement_scale_artifacts` stores the artifact `document` (every digest-covered field), so a loader recomputes the digest from the row; every typed projection is CHECKed against it — the instants (validity window, approval time) as the document's own ISO-8601 strings cast to `timestamptz` (a string without an offset is refused), which is also how the importer writes them, so they agree to the microsecond. An exported row is restored by INSERT from the migrate-down JSONL; the importer can re-import only an artifact that still validates (it refuses a withdrawn or expired one). `artifactId` is unique, so each version needs its own id and a claim's `calibrationArtifact.artifactId` names one version. The importer validates at import time with `validateScaleArtifact`, so an expired or not-yet-valid artifact is refused like any other invalid one. `--production` (or NODE_ENV production/staging) refuses `test_only`. The table refuses UPDATE (except one withdrawal), DELETE and TRUNCATE | psychometrics + assessment owner |
| Q13 | Care-team tiers `care-team-profile-tiers/1` (assessment-svc `lib/profile-read-authorization.ts`, existing catalogue keys only): base read = caregiver/therapist `profile`/`progress`/`assessments.view`, a live teacher link or an active caseload; `academic_levels` = `*.assessments.view` (forced off for caregivers, Q7); `communication_dimensions` and `sel_skills` = `*.profile.view`; `clinical_supports` = a fresh copy of `IEP_PROFILE_READ` (teachers keep the accommodations they implement). No `teacher.*` keys exist, so a live teacher link holds every teacher-eligible tier; narrowing a teacher = revoke / suspend / expire | product + privacy |
| Q14 | Profile reads adopt the canonical engine's cross-tenant semantics: a valid cross-tenant collaborator (family collaboration is cross-tenant by design) is admitted, an unrelated foreign-tenant user is not. Baseline **writes** keep the staff tenant-equality rule | product + privacy |
| Q15 | PLATFORM_ADMIN needs `x-support-reason` (audited `PROFILE_SUPPORT_ACCESS_READ`) on the family view and every raw revision **read**; the review POST keeps its role gate without a reason (audited `PROFILE_REVISION_*`, actor now recorded). The web profile-review screen asks a platform admin for the reason before any raw read and sends it as `x-support-reason` on the revision and evidence reads, percent-encoded UTF-8 (header values are ByteStrings; assessment-svc decodes it before auditing, and keeps a value that is not percent-encoding as sent) so a reason in any UI language reaches the audit; a service `403 admin_requires_reason` brings the form back (the code keeps the repo-wide `admin_requires_reason` spelling of iep-svc / tutor-svc / @aivo/db). The SERVICE principal reads raw revisions only (no family / care-team audience; no known family-view consumer) | product + support ops |
| Q16 | Care-team `communication` / `sel` and the Speech / SEL area supports come only from governed measured sections (`speech_profile` / `sel_profile`, §8 0300) — `null` until that producer lands; the 1.0 adult-reported synthesis is never relabelled as a Speech/SEL result. ELA class target / instructional start only when reading AND writing are both evidenced (roll-up counted); the start is then the lower of the two (Q10) | product + SLP/SEL owners |
| Q17 | Care-team support vocabulary: AccessProfile flags → `read_aloud`, `audio_support`, `visual_schedule`, `sensory_breaks`, `aac`, `reduced_motion`, `short_instruction_chunks`, `extended_processing_time`, plus accommodation text (IEP / therapist-sourced only with `clinical_supports`); `readingDemand` is `null` in v1 for every role: the only governed value on a revision, `accessProfile.readingAccessLevel` (the planner's reading-demand floor), is set by the baseline writer to the reading placement's independent level, which `independent_vs_supported` withholds from every care-team role — sending it would contradict `omitted`. P04's resolved `readingDemandBand` (only with `academic_levels`) fills it; owner to confirm, or to decide that the independent band may be shown to teachers. A blank learner name projects the neutral label `Learner` (the services' fallback). Legacy area states are the contracts legacy rule's (a parity test pins them); a persisted coverage that fails the schema is logged (paths and codes) before the legacy rule decides | product + design + privacy |
| Q18 | An unknown learner on the family view / acknowledge answers the uniform `403 policy.denied_no_grant` (was 404) — no existence oracle; `404 no_profile_revision` is answered only after authorization. A denial names another surface (`policy.denied_not_in_scope`) only when the caller's live authority proves the learner exists (its guardian, a reviewer assigned to its campus, a care-team member): a reviewer role alone, any foreign tenant and a learner session (refused from its claims before the lookup, acknowledge included) answer a real and a missing learner byte-identically. An owner or guardian seat decides before a staff role claim on the READ surfaces (a school admin who is the learner's parent reads the family view; the reviewer role itself still grants no family / care-team view). The professional review POST (approve / reject a pending revision) is decided by school assignment alone (`authorizeSchoolReview`): a guardian relationship never stands in for it, so a parent holding a reviewer role on another campus gets the uniform `403 policy.denied_no_grant` a missing learner gets (a guardian who is ALSO assigned to the learner's campus is admitted — whether a guardian may professionally review their own child is an open owner question). The synthesis trigger and the baseline writes (start / respond / finalize) answer a missing learner exactly like an unauthorized one (403); only the SERVICE principal (synthesis) and platform support still get 404 | product + privacy |
| Q19 | The care-team brain summary (`api/team/learners/[id]/brain-summary`) decides on the teach gate's own row (web `services/brain/governing.ts`, shared with lesson-shell `latestBrainState`: newest version, then updatedAt, then id). Only an approved / amended clone governs. When the newest clone is not teach-ready nothing governs, and the route answers a typed `review_required` summary with no clone content and no revision, never an older approved clone the gate would not teach from. Its `reviewState` says why: `awaiting_family_review` for a clone pending the family's review (the card shows "In review" and says the update awaits the family's review) or `not_in_use` for a declined one (the card shows "Not in use" and says no approved profile is in use — never that the family still has to review it) | product + design |
| P03-W1 | Baseline measurement persistence (`finalizeServerSession` + `subject-measurement.ts`). Per canonical subject the kernel runs in the configured `AIVO_BASELINE_ESTIMATOR` mode, seed 0 (`lineage.seedSource: "none"`), with the serving clamp `MAX_ABS_DIFFICULTY`; the compat `subject_thetas` is the SAME kernel run (raw keys, 0.1) — so in `posterior` mode it now carries posterior values. SEL (`social`) and `speech` get no measurement record, placement, compat θ, mastery seed or delivery band (their answers stay only in the frozen 2-PL shadow). `learner_profiles.subject_estimates` holds every other subject the kernel saw: a full `SubjectMeasurement` when estimated; a subject below the item floor is still reported (sufficiency + `unmeasured` claim) with `operational: null` — there is no θ to project and the enrolled band is never substituted (a documented deviation from the contract type, which has no unestimated form). Delivery bands now project the unrounded subject θ (the same value the placement's operational band came from; previously the 0.1-rounded compat value — identical except at a policy boundary). The serving run's own seed (prior profile / ladder) is not persisted on sessions, so the revision lineage records it as `servingRunSeedSource: "legacy_unrecorded"`. `estimator_version` = the configured mode's estimator version (per-subject fallbacks are on each record). A subject the kernel did not estimate (`basis` ≠ `estimated`: below the item floor, prior only) has no estimator of its own, but the contract lineage type requires a string: its `lineage.estimatorVersion` names the configured mode's estimator that was REQUESTED, and `basis` (plus `theta: null`) is what says nothing ran — a reader must never take that lineage field as evidence that an estimate was produced; `assessment_method` = `adaptive-baseline-3pl/<kernel>/<serving estimator version>`. The delivery-policy/2 shadow is recorded only for baseline-core v2.x (the documented authored ladder). The no-SEL/Speech compat θ rule holds for EVERY `learner_profiles.subject_thetas` writer (`withoutNonAcademicSubjectThetas`): the flag-gated legacy client-baseline finalize and the legacy Discovery chapter route drop those keys too, and both set `subject_estimates` to null — it describes the kernel run behind the row's placement, so it never sits beside a placement another run wrote. The legacy client-baseline finalize also keeps the run's own `completed_at` | assessment owner + psychometrics |
| P03-W2 | Placement writer (`adaptive-profile-writer/2`). `supported-level/1`: supported = independent unless `SUPPORTED_LEVEL_MIN_HELPED` (2) helped successes whose median authored difficulty projects (delivery-policy/1) to a higher band, capped at the target (§9 Q3); instructional stays = supported, as before. `confidence: null` on new rows. Placements carry `measurement` (server-side, θ/SE), `claim`, `operational`, `evidenceSufficiency`, `supportedEvidence` (prompt types mapped to condition keys `hint_given` / `visual_model_shown` / `worked_example_shown`), `independentItemCount`, `assessedAt`, `source: "baseline"`, `baselineScope` (`out_of_blueprint` for science / social studies); the 1.0 fields come from the grade-precision 2.0 adapter over the same estimate + artifact. `readingAccessLevel` reads the freshly measured reading placement only (unchanged). Carry-forward runs inside `writeAdaptiveProfile` after the advisory lock (`selectGoverningRevision` on the tx): a subject the governing revision placed and this run did not is copied verbatim with `source: "carried_forward"`, `carriedFromRevisionId` (first carrier, else the synthesis/recommendation base's `measured_from_revision_id`, else the prior revision) and its original `assessedAt` (the placement's, else the prior revision's, else null). An ADULT decision is not a measurement: a placement whose own source is neither `baseline` nor `carried_forward` (e.g. `parent_approved_recommendation`) is carried with `carriedFromRevisionId` = the prior revision that RECORDED the decision (never the baseline it was measured from) and its own source kept as `carriedSource`; the evidence extractor copies `carriedSource` into the carried evidence value. SEL / Speech keys and the legacy `all` key are never carried. The evidence extractor ledgers a carried placement under the revision that carries it, flagged `validityFlags: ["carried_forward"]` with `carriedFromRevisionId` + `assessedAt` in its value — a synthesis bundle reads only the latest baseline revision's evidence, so skipping it would leave that subject's copied placement citing nothing; the flag keeps it from reading as fresh direct evidence. `measurement` (θ / SE) is server-side like `measurement_lineage` (M-0296): the raw review reads (`rawRevisionWire`) drop it from every placement; the family and care-team projectors are allowlists that never read it | assessment owner |
| P03-W3 | Finalizer (critic S2, §B7, §B16). The session row is re-read under `FOR UPDATE` and the placement RECOMPUTED from that state (not a 409): an answer committed between the caller's read and the lock is measured and the locked state is what is written back; a locked state that no longer verifies against the pinned bank rolls back as the typed `bank_integrity` refusal. `completed_at` = the run's own completion (`row.completedAt ?? finalizedAt`), and `assessed_at` = that instant; `assessment_started_at` = `started_at`. Mastery seed `nObs` is looked up by the canonical key (skill id keeps the raw subject for upsert continuity). Replay answers the session's own revision via `selectRevisionForBaselineSession` (@aivo/db, `source_baseline_session_id`), falling back to the learner's latest revision only for a session finalized before 0296. LOCK ORDER: the finalizer takes the revision writers' advisory lock (`lockLearnerRevisionWriters`) right after the session row lock and BEFORE its first learner-scoped row lock (the `learner_profiles` upsert, the `learners` alignment update) — recommendation-svc's apply takes the advisory lock first and then updates those rows, so any later acquisition closes a deadlock cycle. Every revision writer takes that lock before learner row locks. Delivery-band labels: `delivery_level_estimator` = the SERVING estimator's version (the global θ; it falls back from the posterior to SGD when the posterior is prior-only / not converged), `delivery_levels_estimator` = the configured per-subject mode's; both keys are always written (null when a caller names no estimator) so a later write never inherits an earlier writer's label | assessment owner |
| P03-W4 | Calibration pins (`AIVO_SCALE_ARTIFACT_PINS`, `services/scale-artifacts.ts`): `key@version#sha256:…`; the digest is recomputed from the stored document and must equal the stored digest and the pin; `validateScaleArtifact` with production = NODE_ENV production/staging; two pins for one subject → neither is used; loaded once per process (an unreadable table is retried, not cached), so a pin change or withdrawal takes effect on restart — expiry does NOT wait for a restart: every claim re-checks the validity window at the finalize clock (`isArtifactApplicable`); any refusal is band output, never a failed boot or finalize; boot line lists pins + reason codes only | psychometrics + ops |
| P03-W5 | Other revision writers. Synthesis runs in ONE transaction that first takes `pg_advisory_xact_lock(hashtext('adaptive_profile:'||learnerId))`; the pending revision copies `assessed_at`, `assessment_started_at`, `assessment_method`, `calibration_version`, `discovery_coverage`, `estimator_version`, `measurement_lineage` from the baseline revision it was built on and sets `measured_from_revision_id`; the review notification is written after commit (best-effort, as before). Review approve sets `effective_at` (never `assessed_at`). Recommendation apply takes the same lock first, copies the governing base's measurement facts (`measured_from_revision_id` = the base's own link, else the base), sets `effective_at`, and stores a subject-less delivery change as `accessProfile.instructionalOverride = { instructionalLevel, source, recommendationId }` — never `academicPlacements.all`; a legacy base's `all` moves to the override on the new revision (`recommendationId: null`, history not rewritten). A NEW BASELINE RETIRES the subject-less override (the prior governing `accessProfile.instructionalOverride`, or a legacy `all`): the override was a decision against the old measurement, the baseline revision's access profile is composed fresh, and the same finalize's curriculum alignment replaces the global delivery level with the measured one — carrying it on the revision alone would make profile and delivery disagree. The retirement is cited in the new revision's `evidence_provenance` (level, source, the revision and recommendation that set it); subject overrides follow the subject (carried when not re-measured, replaced when re-measured). Synthesis's lock and atomicity are pinned by DB tests (it queues on the lock before its first read; a failed revision insert rolls back its snapshot and evidence). Readers: the 1.0 family view drops `all`; the care-team projector already maps it to no area; no Python service reads placement content (brain-svc reads revision ids / versions only) | product + assessment owner |
| N-C | Legacy SEL / Speech delivery bands: `buildBaselineAlignmentPatch` (every baseline writer: adaptive finalize, the legacy learner-profile finalize, the legacy Discovery chapter route) never writes a `social` / `speech` band and drops those keys (and their `delivery_levels_theta` twins) from the prior alignment on its next write — readers then fall back to the global level. Earlier brain_states / audit rows are not rewritten. Academic bands are stamped `delivery_levels_policy: "delivery-policy/1"`; the legacy Discovery chapter route stamps `delivery_levels_source: "discovery_accuracy_logit"` + `delivery_level(s)_estimator: "discovery-accuracy-logit/1"` and writes no revision or coverage. The GLOBAL `delivery_level_source` stays `"baseline_theta"` for every θ-derived writer, Discovery included: its reader, identity-svc `alignmentAfterGradeChange` (enrollment-alignment.ts), re-projects a recorded θ against the new grade only for that value and resets any other source to the enrolled grade — so the producer of the global θ is named by `delivery_level_estimator`, never by the source key (pinned by assessment-svc curriculum-alignment / discovery-curriculum-provenance tests and identity-svc tests/enrollment-alignment.test.ts). SCOPE (open; the read-side filter is an explicit PREREQUISITE of P04's instructional-context resolver — until it lands, "ignored by readers" holds only for learners re-baselined after this slice): (1) the ignore rule is applied where a baseline writer merges, not by readers — a learner who never re-baselines keeps a legacy `social` / `speech` band, which learning-svc (grade-target, lesson-shell, sessions) still honours, and recommendation-svc's `delivery_level_change` merge carries existing `delivery_levels` forward unfiltered; (2) the global fallback SEL / Harmony / Echo lessons now land on is `result.finalTheta` over EVERY administered item, SEL / Speech answers included (scored as academic IRT, as before this slice) — it also feeds `thetaPlacement`, the global independent level, `languageComplexityLevel` and the `readingAccessLevel` fallback. Neither is changed here | product + assessment owner |
| P03-F1 | Family view 2.0 (`projectFamilyLearningProfile`, assessment-svc `family-profile-projection.ts`) reads a placement's persisted measurement record at `academicPlacements[key].measurement` (contracts `SubjectMeasurement`, its `subjectKey` equal to the placement key — a record naming another subject, or failing the schema, is logged as paths and codes and ignored). Only its claim, counts, sufficiency level and supported-condition keys reach the wire; θ, SE, information, lineage and the operational record have no field on it (Zod-strict + a closed Fastify response schema). The Phase 3 writer must persist the record there for the 2.0 fields to carry it. `supportedEvidence.conditionKeys` = the record's `promptTypes` mapped `hint`→`hint_given`, `visual_model`→`visual_model_shown`, `worked_example`→`worked_example_shown` (UI catalog keys, no copy yet) plus the record's own keys; null when nothing was attempted with support | assessment owner + design |
| P03-F2 | A placement WITHOUT a measurement record (every row written before the Phase 3 writer): a WS5 1.0 precision record is NOT a claim — its stored 1.0 label is `operationalPolicyBand`'s, capped at enrollment and closed where the policy cannot see (P02-K2: a 1.0 display field only), and the uncapped `policyBandClaimLabel` cannot be rebuilt without θ and the bound flags, so the row projects `legacy_uncalibrated` with `storedPolicyLevel` = its stored independent level, reason `legacy_revision` (no band label ⇒ `unmeasured`, reason `no_evidence`); its 1.0 `bandLabel` / `precisionReason` fields are unchanged, and 2.0 clients render it as the stored level (the point rule's `none`/`legacy`), never as that band (review r1: the earlier `policy_band`-with-1.0-label projection turned an enrollment-capped label into a claim, against §5.4); a 1.0 `calibration: "point"` carries no artifact reference that could satisfy the point rule, so it is a band on BOTH wires (`calibration: "band"`, `exactGradeEquivalent` null — none exists in production: no artifact ever shipped); a legacy placement (no calibration record) is `legacy_uncalibrated` with `storedPolicyLevel` = its stored independent level (`unmeasured` when it has none), never an enrollment band. Such rows carry `estimate` counts of 0 — counts are RECORDED counts, the rule the contracts legacy coverage applies to `itemsIndependent`; the claim kind says why — and `evidence.sufficiency` `provisional` (the legacy rule's reading of an existing placement) or `not_assessed` when unmeasured. `confidence` is kept as stored on record-less rows and null on rows with a record | assessment owner |
| P03-F3 | Staleness (`BASELINE_EVIDENCE_MAX_AGE_DAYS`, server-side): anchored on the placement's evidence date — its own `assessedAt` (a carried-forward placement keeps its own), else the measuring revision's `assessed_at`; a placement with neither (legacy) ages from its own `lastUpdatedAt` while `evidence.assessedAt` stays null. An unmeasured placement is never stale. Measurement dates of a non-baseline governing revision come from its `measured_from_revision_id` row (tenant-scoped); without that row only the revision's own 0296 columns count — never its review or creation date. The `lastUpdatedAt` fallback is not reset by a recommendation effect (recommendation-svc `apply-persistence` spreads the base placement and changes only `currentInstructionalLevel` / `source`); a future writer that restamps `lastUpdatedAt` without new evidence must write `assessedAt` instead. Pending sign-off | product |
| P03-F6 | The family view and the care-team view resolve measurement ONE way (`family-profile-projection.ts`): the measuring revision (`measuringRevisionOf` — the governing baseline, else its `measured_from_revision_id` row loaded tenant- and learner-scoped by the shared `lib/measured-from-revision.ts`, else the governing row's own columns), the persisted coverage (`persistedCoverageOf` — the governing row's, else the measuring row's; invalid ⇒ reported, then the legacy rule) and each placement's evidence date (`placementEvidenceDate`). The care-team area `evidence.assessedAt` is the oldest evidenced placement's evidence-date anchor (its recorded `assessedAt`, else the measuring revision's `assessed_at`, else — legacy — its `lastUpdatedAt`, as it served before); the family view shows the recorded date and ages staleness from the same anchor. A stored section present but failing its strict schema (measured Speech, SEL, the reported communication) is reported through `onInvalidProfileSection` (paths and codes) and withheld. `selectNewerRevisionContext` (@aivo/db) reads the newest pending revision and the newer non-governing count in ONE statement (a window count), so a concurrent approval cannot make the family view's pair fail its schema refine | assessment owner |
| P03-F4 | Legacy coverage on the family wire (`basis: "legacy_inferred"`, THE contracts rule): identity `bundleId` = the measuring revision's `source_baseline_session_id`, else `legacy:<revisionId>`; judged against `discovery-coverage/1` (its version, hash and minimums); `status` `complete` iff the revision holds a math/reading/writing placement (a finished run wrote it), else `not_started`; `resumable` false, `breaksTaken` 0 (not tracked, as M-0297), `evaluatedAt` = the governing revision's `created_at` (the instant the judged placement set was fixed — never the request clock, so an unchanged revision serves byte-identical coverage on every read; review r1) | assessment owner |
| Q21 | **Enabling `AIVO_BASELINE_DISCOVERY_SECTIONS=1` is gated on reconciling the measurement path — NOT yet done.** The flag is OFF by default and the whole tree is green in that (CI) configuration: assessment-svc 644/644 with the flag off, and `discovery-bundle-sections.test.ts` sets the flag itself per-test (self-contained). With the flag forced ON for the WHOLE suite, 3 `baseline-measurement-persistence.test.ts` cases fail on item-count mismatches (e.g. expected 3 measured, actual 11): the sectioned finalize administers a different item set (per-section runs + prerequisite probes) than the P02/P03 measurement/S2 tests (written for the non-sectioned finalize) assume. This is an unreconciled interaction between the sections stage (P01) and the measurement-persistence path (P02/P03-W1..W3), not a broken default. Before the owner flips the flag on: verify the sectioned finalize produces CORRECT per-subject measurements (it administers more items, so likely correct-but-more, needing the measurement/S2 tests re-expressed against the sectioned walk) and make the full suite green with the flag on. | assessment owner + psychometrics |
| P03-F5 | Family `selProfile` = the governing (approved) revision's ADULT synthesis facts only: `strengths`, `regulationSupports` → `supports` — each list shown only when an adult source backs THAT field (a strength recorded only by the learner / official records / the system never rides in on the regulation supports' adult sources; review r1) — and the `regulation` skill's sources — each adult role in `fieldProvenance[...regulationSupports].sourceRoles` (parent/caregiver → caregiver, teacher, therapist; learner / official / system never) in that role's ledger setting (home / class / clinic) when the provenance records it (the synthesizer records `sourceRoles` and `settings` as two sets per FIELD, not per evidence item, so attribution is by field: a role counts when its ledger setting is among the field's recorded settings — a per-evidence role/setting pair needs a writer change), dated by that role's latest `completedAt` in the bundle snapshot's `contributorSummary` (roles and dates only — contributor ids are never selected). Descriptions stay null (adult supports are never interpreted into one); the other two skills say "not yet described". Retained contradictions of domain `regulation` become `conflict` entries (≥ 2, numbers and non-adult positions dropped). Known gap: the synthesizer's contradiction scan today covers only EF-01, ADL-01/02, COM-03 and APA-01/02 (none of domain `regulation`; REG-01..03 are not scanned), so no conflict entry surfaces on production data until that scan covers the regulation constructs — the path is exercised by fixtures only. No datable adult source ⇒ `selProfile` null (the facts stay on the 1.0 `strengths` / `regulationSupports`). The governed `sel_profile` (0300) is not read yet. `fieldProvenanceSummary.contradiction` now reports the synthesizer's `"range_published"` (it compared against `true` and was always false). The 1.0 `contradictions` passthrough still carries the synthesizer's positions as 1.0 served them — evidence ids and raw values, a bare number included (unchanged 1.0 field; `selProfile` drops both) — until 1.0 is retired or privacy asks for an allowlist projection of it | SEL/clinical owner + privacy |
| P07-CERT | **Four-area journey certification landed** (review §P07 cases 1-8). `services/assessment-svc/test/p07-four-area-certification.test.ts` (acceptance group `p07-four-area-journey-certification`, minCases 8 in `scripts/ci/db-certification-manifest.json` and the release floor `scripts/ci/candidate-evidence-policy.json`) runs the REAL baseline → finalize → persist → family/care-team projection code against the pinned reviewed v2 bank and a `test_only` calibration fixture, on the existing assessment-svc DB cert leg (the smaller change; no new job). It sets `AIVO_BASELINE_DISCOVERY_SECTIONS=1` per-file and restores it (the self-contained pattern, never global — Q21), and records SANITIZED evidence per case (`test/helpers/p07-evidence.ts`, schema `aivo.p07-four-area-certification-case/v1`: executed case ids, source SHA, bank + calibration digests, HASHED profile revision, four-area coverage states, consumer-contract versions — no learner answers, item text, prompts, names, e-mails, tokens or raw ids; a record that trips the scan fails the case). The leg FAILS (never green-skips) when the DB / role / bank prerequisite is missing (`AIVO_REQUIRE_DB_CERTIFICATION=1` via `test/helpers/db-gate.ts`), a case skips, or a listed suite drops below its floor. **PROVEN IN-REPO:** C1 one four-area bundle (Math/ELA[reading+writing]/Speech/SEL) with distinct per-subject academic estimates, class target retained, typed Speech/SEL evidence, no forced 5.5; C2 a test-only calibrated math contract flows unchanged into the authorized family report while a parallel subject stays band-only and a production-class env REFUSES the test-only pin (the fixture never certifies real validity); C3 science/social-studies never served, never satisfy/block completion, no inferred science ability or section; C4 partial/unsupported/provisional typed states with no false sufficiency, no invented four numbers, safe resume in one bundle; C5 guessing-aware per-subject estimation with estimator + posterior provenance and supported ≠ independent; C6 the family-view 2.0 + care-team DTOs the downstream channels read resolve ONE governing revision with per-subject MEASURED bands (no grade-12 or aggregate fallback) and never cross learners; C7 role-scoped authorized reads (parent/co-parent/teacher/therapist/caregiver) over the governing revision past a legacy low placement and MORE THAN 10 newer non-governing revisions; C8 idempotent finalize retry, concurrent finalize, parked-session recovery and exactly-once outbox delivery. **NOT ESTABLISHED — do NOT claim production GO from this suite:** deployed winning-bank coverage (needs the authorized inventory run, Q1); production grade-equivalent / psychometric validity (needs a calibration study + an approved production artifact — the shipped fixture is `test_only` and refused in production, §5.8); Speech/SEL construct validity (§10); and the C6 GENERATION-side prompt / validator / cache wiring of lesson-shell, tutor chat and both homework paths (this suite proves the consumer CONTRACTS assessment-svc emits — the shared `packages/pedagogy` instructional-context resolver unit tests + the learning-svc / ai-svc legs prove the generation channels themselves, and generated-content quality needs the educator-reviewed evaluation set, Q11). | assessment owner + psychometrics + education owner |
| P0300 | **Speech / SEL producer landed** (migration 0300: `learner_adaptive_profiles.speech_profile` / `sel_profile` jsonb NULL, additive/nullable, object-shape CHECKed; the finalizer writes them, validated against the contracts `.strict()` zod schemas — fail-closed to NULL, never a malformed section). WIRED governed evidence (`services/assessment-svc/src/services/speech-sel-producer.ts`, pure `buildCommunicationProfile` / `buildSelProfile`): **Speech** = the learner's latest COMPLETED `therapist_assessments` row with `therapy_discipline='speech'` → `measure` kind `external_assessment` (id/version parsed from `instrument_version`), `dimensions` classified from `areasOfFocus` / `challenges` / `communicationNotes` (level `area_of_focus`, a focus signal wins) and `strengths` (level `strength`, independent) — DESCRIPTIVE catalog levels, never a grade; `accessMode` `aac` when the record indicates AAC else `verbal` (the medium, never ability); `supports` from `recommendedAccommodations`; `evidence` `{ taskCount: 0, sources: ["slp"], assessedAt: completedAt }`; NULL when no completed assessment, no `instrument_version`, or no derivable dimension. **SEL** = STRUCTURED adult `therapist_assessments` rows with `therapy_discipline='behavioral'` (COMPLETED, with structured content) → top-level `strengths` (verbatim), the `regulation` skill's `sources` `{role: therapist, setting: clinic, observedAt: completedAt}` (behavioral discipline evidences `regulation` only), `supports` from `regulationStrategies` + `recommendedAccommodations`; `skill.description` stays NULL (never invented from the structured lists) and the other two skills stay "not yet described"; a single governed description would be shown and two disagreeing kept side by side as a `conflict` (the description/conflict path is exercised by fixtures only until a skill-tagged governed description source exists). `learnerTaskEvidence` = the Discovery SEL section's UNSCORED per-skill counts, mapped by CASEL construct token (`emotion` / `emotion_recognition` / `empathy` → `emotional_awareness`; `self_management` / `goal_setting` / `responsible_decisions` → `regulation`; `perspective_taking` / `conflict_resolution` / `social_problem_solving` / `kindness_sharing` → `social_interaction`) — counts only, never a score. Carried verbatim on synthesis (`measurementFactsFrom`) and recommendation-apply (`inheritedMeasurementFacts`) revisions like the other measurement facts (P03-W2); never refreshed by an adult acknowledgement. Coverage: `evaluateDiscoveryCoverage` now reads the real SEL adult observations (behavioral) and the governed speech evidence (its own sufficiency: completed+renderable → `sufficient`, present-but-not → `provisional`), producing §6's SEL `learner_tasks_only` / `learner_and_adult_evidence` / `adult_observation_only` and Speech `external_evidence_governed` / `awaiting_external_evidence` / `no_reviewed_speech_tasks`. Projector: `communicationProfile` reads the governed `speech_profile`; `selProfile` now reads the governed `sel_profile` when the revision carries one (invalid → `onInvalidProfileSection`, withheld), and falls back to the adult-synthesis facts (P03-F5) only when the revision has NO governed section — the 1.0 synthesis is never relabelled as a governed result (§9 Q16). **Q5 FOLLOW-UP (left, not wired, no fabrication):** free-text `caregiver_observations.notes` (category + mood free text) are NOT parsed into SEL skills; `teacher_assessments` observations / strengths / challenges are NOT wired as SEL adult observations in this slice; a per-skill governed SEL description (and therefore any production `conflict`) awaits a skill-tagged governed source — descriptions stay NULL on wired data. This supersedes P03-F5's "the governed `sel_profile` (0300) is not read yet" clause | SEL/clinical owner + SLP owner + privacy |

## 10. What can NOT be claimed from this repo alone

Production grade-equivalent accuracy (needs a real calibration study + an
approved artifact), deployed bank coverage (needs the authorized inventory
run), Speech/SEL construct validity (needs reviewed content / governed
clinical measures), generated-content quality (needs the educator-reviewed
evaluation set). Wiring and contract tests prove plumbing, not psychometrics.
The P07 four-area journey certification (§9 `P07-CERT`) is exactly such a
wiring/contract proof: it runs the real baseline → profile → lesson-contract →
care-team journey end-to-end and fails closed on a missing DB / role / bank
prerequisite, but it does NOT imply a production GO for exact grade-equivalent
accuracy, deployed bank coverage, Speech/SEL construct validity or
generated-content quality — those remain the dependencies listed above.
