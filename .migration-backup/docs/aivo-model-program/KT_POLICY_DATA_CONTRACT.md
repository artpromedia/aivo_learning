# KT / Policy Data Contract — AIVO-owned extraction for `aivo-kt` and `aivo-policy` (CC-21)

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` · **contract version:** `kt-policy-data-contract/1.0.0` (DRAFT — no extractor implements it yet; see §10)
- **Governs:** DATA_RIGHTS_PLAN §2.5 (learner interaction data — the ONLY class that may feed the two
  interaction-model members). Everything here is minimization, purpose binding, temporal leakage safety,
  tenant isolation and deletability, stated as rules an extractor must enforce by construction.
- **Evidence:** `docs/aivo-model-program/evidence/cc-21/` (`privacy-threat-model.json`,
  `kt-policy-sources-coverage.csv`, `eval-leads.json`, source cards `aivo-kt-interaction-extract`,
  `aivo-policy-decision-outcome-extract`).

Fail-closed summary: **no row leaves the governed stores unless every rule below holds; a refused row is
refused with every reason (issue list); a refused release is not a release.**

## 1. Scope and the invariant it protects

| Model | Purpose | Manifest kind (§2) | Source stores (§3/§4) | Never |
|---|---|---|---|---|
| `aivo-kt` (knowledge tracing) | estimate P(skill mastered) from de-identified observation sequences | `kt_interaction_sequences` | `mastery_observations`, `adaptive_mastery_evidence` (evidence-quality flags only) | free text, identifiers, demographics, accommodation detail |
| `aivo-policy` (next-action ranker, **shadow-only**) | rank the deterministic planner's candidate set; measured against logged outcomes | `policy_decision_log` | `adaptive_next_action_decisions` ⋈ `adaptive_policy_outcomes` | serving decisions; rows without propensity; post-outcome features |

Learner interaction data is **never** eligible for `aivo-educore` (generative SFT), `aivo-embed` pairs or any
tutor-text corpus (DATA_RIGHTS_PLAN §2.5). The source-card gate makes this structural: the
`kt_policy_research` purpose admits `KT_POLICY_RESEARCH_CANDIDATE`; `generative_training` admits only
`TRAINING_CANDIDATE`, which automation never suggests for a card carrying `privacy.childData = present`
(`aivo_ml.corpus.source_cards.GATE_PASSING_CLASSIFICATIONS`, `decision_blockers`). Every CC-21 card is a
learning-interaction dataset and therefore carries `generativeTrainingEligibility = NEVER`
(`evidence/cc-21/rights-blockers.json`).

## 2. Two manifest kinds, two eval plans

| | `kt_interaction_sequences` | `policy_decision_log` |
|---|---|---|
| unit | one learner-surrogate × subject sequence of observations | one logged decision with its candidate set, propensity and outcome |
| label | `correct` (independent vs supported partition) | reward from `reward_signals` (closed kinds) |
| split | tenant-isolated, learner-disjoint, temporal (§6) | same + outcome window closed before cutoff (§6.3) |
| eval plan | `eval-leads.json → ktEvalPlan` | `eval-leads.json → policyEvalPlan` |
| gate purpose | `kt_policy_research` | `kt_policy_research` |
| existing loader | none for KT (HOLD) | `ml/src/aivo_ml/policy/dataset.py` (`load_policy_events`, `temporal_split`) |

A manifest declares exactly one `manifestKind`; a release that mixes kinds is refused. The two kinds carry
different feature schemas, different PII-scan profiles and different eval plans; the promotion gates for
`aivo-policy` (`ml/src/aivo_ml/policy/promotion.py`: tenant diversity ≥ 3 tenants, ≤ 60 % single-tenant
share, volume, uplift, split reproduction) are never applied to a KT release and vice-versa.

## 3. KT extraction (`kt_interaction_sequences`)

### 3.1 Source rows
`mastery_observations` (`packages/db/src/schema/learner-skill-mastery.ts`) — one append-only graded answer:
`learner_id, tenant_id (nullable), skill_id, subject, correct, difficulty, latency_ms, source, supported,
support_level, prompt_level, hints_used, modality, input_mode, access_barrier, event_id, model_version,
created_at`. `adaptive_mastery_evidence` (`packages/db/src/schema/adaptive.ts`) contributes only the
evidence-quality outcome partition (`outcome`, `support_level`) for the same session; it is never a second
copy of the answer.

### 3.2 Allowlist (closed — anything else is refused, not ignored)

| extract feature | from | transform | rationale / proxy note (see `privacy-threat-model.json`) |
|---|---|---|---|
| `learner_surrogate` | `learner_id` | HMAC-SHA256(release key, learner_id) truncated to 32 hex | opaque, rotates per release (§5) |
| `session_surrogate` | `lesson_session_id` (via evidence row) | HMAC as above | groups a sequence; never joins across releases |
| `skill_id`, `subject` | same | verbatim, must exist in the pinned skill graph | curriculum ids, not personal |
| `correct` | same | bool | label |
| `supported` | same | bool | evidence-quality partition: scaffolded success is never counted as independent mastery; accommodation proxy → k-floor + audit (§9) |
| `hints_capped` | `hints_used` | min(n, 3) | standard KT feature; capped |
| `latency_bucket` | `latency_ms` | floors {0, 5, 15, 60, 300} s → 0..4 | processing-speed proxy → coarse only |
| `difficulty_enum` | `difficulty` | map to {easy, medium, hard}; unmapped → drop the field, keep the row | text never leaves |
| `t_rel_day` | `created_at` | days since the learner-surrogate's first observation in the window (integer) | no absolute time |
| `seq_index` | `created_at` order | 0..n within (learner_surrogate, subject) | ordering |

Partition keys (never model features): `tenant_surrogate` (§6.1), `grade_band` (coarse enrolled band from
`learner_adaptive_profiles.enrolled_grade`, used for k-floor and eval stratification only).
Manifest pins (never features): `skill_graph_version` (sha256 of `curriculum_svc/data/skill_graphs.json`),
`mastery_model_version` (`model_version`), `calibration_version`, `feature_schema_version = kt-features/1`,
`extractor_version`, `contract_version`.

### 3.3 Denylist (refused at extraction, by table/column)
`support_level`, `prompt_level`, `modality`, `input_mode`, `source`, `source_surface`, `source_service`,
`event_id`, `tenant_id`/`learner_id`/`lesson_session_id` raw values, absolute timestamps, every column of
`learner_adaptive_profiles` except the coarse enrolled band (`access_profile`, `cognitive_profile`,
`accommodations`, `prerequisite_gaps`, `synthesis_profile`, `field_provenance`, `target_curriculum_grade`,
review/guardian fields), every `iep_*` / `sped_*` / `sensory_profiles` / `language_profiles` /
`learner_interest_signals` table, `adaptive_lesson_plans.reading_demand/actual_readability/readability_band`,
`adaptive_explainability_events.*` (free text), `lesson_interactions.*`. The extractor holds no read grant on
denylisted tables; a query touching them fails at the database role, not at review.

### 3.4 Row exclusion rules (whole row refused, reason recorded)
- `access_barrier = true` → excluded (an access barrier is never ability evidence and never a feature).
- `tenant_id IS NULL` → excluded (tenant isolation and consent cannot be evaluated).
- learner has no effective consent for the purpose, or the tenant has an opt-out (§7) → excluded.
- `created_at` outside the extraction window (§8) → excluded.
- `(subject, grade_band, supported)` bucket below `k_floor = 20` learner surrogates → the whole bucket is
  suppressed.
- any string field with a value outside its closed vocabulary → row refused (`free-text-refused`).

### 3.5 Sequence construction
Sequences are built per `(learner_surrogate, subject)` in `created_at` order, truncated at the split cutoff
(§6.2), capped at 512 observations (older observations dropped, never future ones), and shuffled at the
sequence level only. The label of observation *i* uses features from observations `< i` only.

## 4. Policy extraction (`policy_decision_log`)

### 4.1 Source rows
`adaptive_next_action_decisions` (one row per next-best-action decision: `action_kind`, `selection_method`,
`sequencer_version`, `planner_version`, `selected_skill_id`, `selection_reason_codes[]`, `candidates[]`
(`SkillCandidateEvaluation`: `skillId, title, gradeBand, graphFramework, eligible, viaFallback, reasonCodes`),
`excluded_counts`, `total_considered`, `candidate_detail_truncated`, `used_nearest_band_fallback`,
`delivery_level`, `grade_target`, version pins, `decided_at`) joined to `adaptive_policy_outcomes`
(`decision_id` nullable, `observed_at`, `outcome_kind`, `reward_signals[]`, `evidence{}`, `policy_version`).
Writers at the base SHA: `services/learning-svc/src/services/adaptive-lesson-planner.ts` (decision insert,
`selectionMethod: "deterministic-scorer"` hardcoded) and `services/learning-svc/src/routes/lesson-shell.ts`
(outcome insert at session completion, `outcomeKind: "completed"`, joined by `lesson_session_id` to the
latest decision, `policyVersion` fallback `"deterministic-scorer/unpinned"`).

### 4.2 Required fields per row (the `PolicyEvent` shape in `ml/src/aivo_ml/policy/dataset.py`, extended)

| field | source | rule |
|---|---|---|
| `decisionId` | decision id | surrogate (HMAC) |
| `tenantKey`, `learnerKey` | ids | surrogates (§5); `tenantKey` is a partition key only |
| `decidedAt` | `decided_at` | relative ordering key (`t_rel`), absolute value never exported |
| `candidates[]` | `candidates` | **logged candidate set, complete**: `skillId, gradeBand, eligible, viaFallback, reasonCodes(filtered)` + features `mastery, informativeness, recency, fallback, has_unresolved_barrier` (§4.4); `title`/`graphFramework` dropped |
| `chosenSkillId` | `selected_skill_id` | must be in `candidates` (`chosen-not-in-candidates` refuses) |
| `selectionMethod` | `selection_method` | `deterministic-scorer` or `learned-ranker-shadow`; `learner-choice`/`adult-override` rows are kept as descriptive rows and **excluded from OPE training** (no behaviour policy) |
| `propensity` | **behaviour policy log (NOT present at the base SHA)** | required, `0 < p ≤ 1`; deterministic planner logs `1.0` with `propensitySource = deterministic-planner`; an explorer logs its own; **rows lacking a logged propensity are refused** |
| `reasonCodes` | `selection_reason_codes` | filtered to the published allowlist; accommodation-derived exclusions collapse to `constraint` |
| `outcomeKind`, `reward` | outcome row | `outcomeKind ∈ OUTCOME_KINDS`; reward kinds `∈ REWARD_SIGNAL_KINDS` only (banned proxies unrepresentable, `packages/aivo-intelligence-contracts/src/policy.ts`) |
| `outcomeWindow` | `observed_at − decided_at` | must satisfy `0 < Δ ≤ W` (`W` pinned on the manifest, default 7 days) |
| `plannerVersion`, `sequencerVersion`, `policyVersion` | pins | required; `"…/unpinned"` refuses the row |

### 4.3 Refusal rules (each is a planted-defect test target)
1. **missing propensity** → refuse (today: every row — finding F1).
2. **post-outcome leakage** → refuse: any feature computed after `decided_at` (e.g. `evidence.masteryAfter`,
   any mastery value newer than the decision's `observed_state_version`), or `observed_at ≤ decided_at`.
3. **ambiguous join** → refuse: outcome rows with `decision_id IS NULL`, or a session with several decisions
   where the outcome is not bound by `decision_id` (the base-SHA writer binds by session — finding F2).
4. **incomplete candidate set** → refuse for OPE: `candidate_detail_truncated = true` (the logged set is not
   the full choice set); keep only for descriptive agreement metrics.
5. **unpinned policy** → refuse: `policy_version` / `planner_version` / `sequencer_version` missing or
   `unpinned`.
6. **outcome window** → refuse outside `(0, W]`.
7. **degenerate propensities** → dataset-level: if every retained row has `propensity == 1.0`, IPS/DR
   estimators are marked `NOT_APPLICABLE` on the scorecard; only direct-method and planner-agreement metrics
   may be reported. Never convert the absence of exploration into an uplift claim.

### 4.4 Candidate features
`ml/src/aivo_ml/policy/dataset.py::ALLOWED_FEATURES` = {`mastery`, `informativeness`, `recency`,
`fallback`, `barriers`} (mirrors `services/learning-svc/src/services/shadow-ranker.ts`). This contract
**narrows** `barriers` to `has_unresolved_barrier ∈ {0,1}` per candidate (never a learner-level count) because
a raw barrier count is a disability proxy (`privacy-threat-model.json`, finding F4). Until the code change lands
(owner: aivo-policy, not CC-21), an extraction that emits a non-binary `barriers` value is refused by the
contract's schema check.

## 5. Opaque rotating surrogates and deletion lineage
- `surrogate = hex(HMAC-SHA256(K_release, kind || ':' || raw_uuid))[:32]`, `kind ∈ {tenant, learner,
  session, decision}`; `K_release` is drawn from the training-receipt keyring
  (`AIVO_TRAINING_RECEIPT_KEY_V<N>`, environment only) with a per-release salt = manifest release id, so two
  releases never share surrogates and cross-release linkage is impossible by construction (eval family
  `kt-reidentification-linkage`).
- The only place a surrogate ↔ raw id mapping exists is the **deletion-lineage index** owned by
  data-governance-svc: `(release_id, kind, surrogate, raw_uuid_hash)` encrypted at rest, retained for the
  release's retention window (§8) and never readable by training jobs.
- Deletion (`deletion_requests`, `account_deletion_requests`, DSAR erasure, consent `revoked_at`,
  `rai_optouts`): the index resolves the subject's surrogates per release → (a) future releases exclude the
  subject at extraction (consent/opt-out check), (b) shards of retained releases are rebuilt without the
  subject's rows and the manifest gains `contains_erased_subject = true` with the rebuild digest, (c) models
  trained on the affected release carry the flag into promotion decisions exactly like
  `contains_revoked_source` (DATA_RIGHTS_PLAN §4). Erasure of the learning-svc rows themselves is already
  implemented (`services/learning-svc/src/routes/governance.ts` deletes `adaptive_next_action_decisions`,
  `adaptive_mastery_evidence`, …).

## 6. Splits — tenant-isolated, learner-disjoint, temporal
1. **Tenant isolation:** a `tenant_surrogate` is assigned wholly to train or wholly to eval; a tenant's rows
   never span both (DATA_RIGHTS_PLAN §2.5). Small tenants (< 50 consenting learners) are excluded entirely.
2. **Temporal:** `train` rows have `t < cutoff − gap`, `eval` rows have `t ≥ cutoff`; `gap ≥ 7 days` so
   in-flight sessions cannot straddle; KT sequences are truncated at the cutoff (no future observations in a
   train sequence). `ml/src/aivo_ml/policy/dataset.py::temporal_split` already enforces train-strictly-before-
   eval with learner disjointness for policy logs; the KT loader must reuse it.
3. **Outcome closure (policy):** a train row's `observed_at` must be `< cutoff − gap` (no outcome observed in
   the eval period).
4. **Learner disjointness:** any learner surrogate in eval is removed from train (already in
   `temporal_split`); the split records `SplitReport` (counts, cutoff, gap, digests) on the manifest so a
   dataset swap is visible (`test_dataset_swap_is_visible_and_fails_split_reproduction`).

## 7. Purpose, consent, opt-out
- `purpose_grant_ref` (governance grant id) is mandatory; empty → the whole extraction refuses before reading a
  row (same rule as `ml/src/aivo_ml/corpus/deidentify.py`).
- Per tenant: an accepted DPA (`dpa_acceptances` — keyed by `district_id` at the base SHA, so the extractor needs the
  tenant ↔ district mapping and refuses tenants without one; gap F8) whose version covers cross-tenant model
  research, and **no** `rai_optouts` row for feature `kt-policy-extraction` (or model `aivo-kt` / `aivo-policy`).
- Per learner: a `consents` row with `purpose ∈ {cross-tenant-model-training, research}`
  (`packages/aivo-intelligence-contracts/src/privacy.ts DATA_PURPOSES`), `granted = true`, effective at
  extraction time (`effective_from ≤ now < effective_until`, `revoked_at IS NULL`); learners under 13 require
  `method` = verified parental consent. No consent row → excluded (fail closed; never derived from a broader
  consent type).
- The manifest records the grant ref, DPA versions, consent policy versions and the opt-out snapshot digest.

## 8. Retention
- Extraction reads an **extraction window** only (`≤ 180 days` of events ending ≥ 7 days before the run);
  never full history. Window bounds and extraction date are recorded on the manifest.
- Raw extract (pre-shard) is deleted after shard build; shards + manifest are retained ≤ 24 months or until
  superseded by a release that re-extracts the same window, whichever is earlier; the deletion-lineage index
  follows the same window. A `retention_policies` row (`data_class = kt_policy_extract`) makes the window
  auditable.

## 9. Minimum cohort protections and the proxy audit
1. `k_floor = 20` learner surrogates per `(subject, grade_band, supported)` bucket (KT) and per
   `(subject, grade_band)` bucket (policy); smaller buckets are suppressed, never merged upward.
2. Tenant diversity: ≥ 3 tenants, ≤ 60 % single-tenant share (`ml/tests/test_policy_promotion.py`).
3. Counters capped (`hints ≤ 3`, `graded/correct ≤ 10`), latency bucketed, sequences capped at 512.
4. **Proxy-leakage audit (required, not implemented — HOLD):** on a governed sample where denylisted attributes
   are available to the auditor only, train a probe to predict each attribute from the extract features; any
   attribute with AUC > 0.60 removes the offending feature and rebuilds the release. Results are a manifest
   report (`proxyAuditReport`), never committed with attribute values.

## 10. Current-state gaps (HOLD) and operator / engineering actions
| # | gap (evidence) | action | owner |
|---|---|---|---|
| F1 | no behaviour-propensity column; `selectionMethod` hardcoded `deterministic-scorer` (`adaptive-lesson-planner.ts`) | add `propensity`/`propensity_source` to the decision row (planner logs 1.0; shadow explorer logs its own) — additive migration, not CC-21's | learning-svc / aivo-policy owner |
| F2 | outcome joined by `lesson_session_id` to the latest decision; `decision_id` nullable; `policy_version` may be `unpinned` (`lesson-shell.ts`) | bind outcomes by `decision_id`; refuse unpinned `policy_version` | learning-svc |
| F3 | `candidates[].title` free text in the decision row | drop at extraction (contract) | extractor |
| F4 | `ALLOWED_FEATURES` admits raw `barriers` count | narrow to binary (§4.4) | aivo-policy |
| F5 | no KT extractor / PII scan profile for `kt_interaction_sequences` | implement per §3 with issue-list refusals and planted-defect tests (`kt-support-separation`, `kt-proxy-leakage`, `kt-temporal-leakage`) | ml |
| F6 | no purpose grant, DPA clause inventory or consent-purpose rollout for `cross-tenant-model-training` | Legal/Compliance + Platform Admin issue `purpose_grant_ref`; product records consents with `purpose` | governance |
| F7 | no production data access here (volume unknown) | run the count-only dry-run (`SELECT tenant_id, subject, count(*) … WHERE created_at ∈ window`) and record counts before CC-23 | operator |
| F8 | `dpa_acceptances` is district-keyed (`district_id`), not tenant-keyed; no DPA version is inventoried for model-research clauses | map tenant ↔ district for the extractor; inventory DPA versions covering cross-tenant model research | governance |

`docs/aivo-model-program/evidence/cc-21/verification.md` records every item above as HOLD; nothing in this
contract is claimed implemented.

## 11. Acceptance mapping (CC-21)
| criterion | how this contract meets it |
|---|---|
| No learner interaction source is eligible for `aivo-educore` or generative SFT | §1 invariant; every CC-21 card `generativeTrainingEligibility = NEVER`; gate vocabulary |
| External research data has exact publisher-level rights and population caveats | source cards + `kt-policy-sources-coverage.csv` (OULAD = higher-education methods evidence only) |
| AIVO extraction is minimized, purpose-bound, temporally leakage-safe, tenant-isolated, deletable | §3 allowlist/denylist, §7, §6, §5 |
| KT and policy datasets are separate manifest kinds with separate eval plans | §2; `eval-leads.json` `ktEvalPlan` / `policyEvalPlan` |
