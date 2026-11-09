# AIVO Model Program — `aivo-policy` Shadow-Only Ranker Runbook (CC-33)

- **Audited base:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Scope:** training, off-policy evaluation, packaging, signing, ladder binding, rollback and the
  learning-svc SHADOW seam of the next-action ranker `aivo-policy`. The deterministic planner
  (`services/learning-svc/src/services/adaptive-lesson-planner.ts`) remains the ONLY production
  decision-maker; nothing in this runbook can change what a learner is served.
- **Status vocabulary:** `PASS`, `FAIL`, `HOLD`, `BLOCKED_REAL_ENV`, `NOT_APPLICABLE`. A CPU run over a
  tiny synthetic fixture proves the machinery; it is **never** a PASS for a GPU / production gate.
- **Program truth at the time of writing:** no released production-scale `aivo_policy_logged_decisions`
  manifest (CC-28 machinery only), no behaviour-propensity column in production
  (`KT_POLICY_DATA_CONTRACT.md` §10 F1 — the planner logs no propensity and explores nothing), no
  learning-science-approved reward configuration, no GPU / RunPod / object-store / registry credential,
  no container image for evaluation, no signing key outside test processes. Everything that needs one of
  those is **HOLD** or **BLOCKED_REAL_ENV** below, with the exact operator command.

Code: `ml/src/aivo_ml/policy/` (`features.py`, `dataset.py`, `ope.py`, `trainer.py`, `evaluate.py`,
`artifact.py`; the original `ranker.py` / `promotion.py` remain for the original linear scorecard and now
share the instant-ordered `temporal_split`), CLI
`ml/scripts/train_policy.py`, the seam `services/learning-svc/src/services/shadow-ranker.ts`, the shared
migration `packages/db/drizzle/0257_shadow_model_estimates.sql` (CC-33 section) + down, tests
`ml/tests/test_policy_*.py` and `services/learning-svc/tests/shadow-ranker*.test.ts`, synthetic fixtures
`ml/tests/fixtures/policy/` and `services/learning-svc/tests/fixtures/policy-shadow-export.json`.

## 0. Invariants this runbook enforces in code

| invariant | where enforced | proof |
|---|---|---|
| The learned ranker cannot alter learner delivery: the seam imports nothing from the planner / sequencer / database and nothing on the decision path imports it; the planner hard-pins `selectionMethod: "deterministic-scorer"`; the database refuses `learned-ranker-active` and any decision / outcome attributed to `aivo-policy` (trigger `adaptive_decision_shadow_only_guard`) | `shadow-ranker.ts`, migration 0257 CC-33 section | `shadow-ranker-artifact.test.ts` "architecture" suite (4 tests); migration planted defects 1–4, 10 (`evidence/cc-33/migration/planted.log`); `node scripts/check-adaptive-no-bypass.mjs` |
| **Call-site truth (HOLD):** no production module calls `rankInShadow` / `shadowRankingLogRecord` / `shadowModelEstimateInsert` / `inputWindowHash`, and no writer inserts `aivo-policy` rows into `shadow_model_estimates` — nothing ranks in shadow or logs counterfactuals in production yet. The seam is exercised only by its tests and the Python replay. The zero-caller state is PINNED by a test so the claim cannot drift | `shadow-ranker.ts` header, `shadowModelEstimateInsert` doc | `shadow-ranker-artifact.test.ts::no production module calls the shadow seam yet (CC-33 review F10 — recorded HOLD, not PASS)`; precondition 10 below |
| The only learned route into the shadow log is the content-addressed export: the MTO Phase 9 injection `AIVO_POLICY_RANKER_WEIGHTS_JSON` (unsigned, unpinned, unversioned) is RETIRED — a value under it is ignored, `loadTrainedRanker` no longer exists | `shadow-ranker.ts` (`RETIRED_LEGACY_WEIGHTS_ENV` kept only for the tests) | `shadow-ranker.test.ts` "the MTO Phase 9 env injection is RETIRED" suite (4 tests); `shadow-ranker-artifact.test.ts::the retired env injection is ignored…` |
| Planner binding is fail-CLOSED: with an artifact loaded, a candidate set whose planner version is missing from the context abstains `planner-version-unknown`; one the export was not trained against abstains `planner-version-unsupported` (both codes mirrored in the Python replay vocabulary) | `rankInShadow` | `::planner-version-unknown: no planner version in the context is fail-CLOSED…`, `::planner-version-unsupported…` |
| Kill switch `AIVO_POLICY_RANKER=off` → the documented heuristic prior everywhere (seam, CLI replay) | `shadowEnabled` (TS), `shadow_enabled` (py) | `::kill switch AIVO_POLICY_RANKER=off stays on the heuristic…`, `test_policy_artifact.py::test_shadow_replay_honours_the_kill_switch…`, CLI run `30-shadow-replay-kill-switch-off` |
| Fail safe: any exception inside the trained path yields the heuristic ranking or an abstention, never a throw | `rankInShadow` try/catch | `::fail-safe: an exception inside the trained path yields the heuristic, never a throw` |
| The seam loads ONLY a versioned `shadow-export.json`: exact-bytes SHA-256 compared with the document's digest AND the operator's pin `AIVO_POLICY_RANKER_ARTIFACT_SHA256`; no pin → no load; tamper (re-signed or not) refused; `shadowOnly:true` / `executes:false` / `modelId` / feature schema version + order / finite parameters of a known model type / planner versions / staleness / forbidden keys all checked | `verifyShadowExport`, `loadShadowArtifact` | tamper, unsupported-feature, stale-version, cross-tenant, malformed-source tests (`shadow-ranker-artifact.test.ts`) |
| Features are a CLOSED allowlist (`barriers`, `fallback`, `informativeness`, `mastery`, `recency`) with a categorised DENYLIST that runs first (demographic, disability, diagnosis, IEP/504, protected trait, school/district shortcut, precise geography, free text, post-outcome, identifier); `barriers` is BINARY (CC-21 F4); candidate keys are closed (`title` / `graphFramework` refused) | `features.py` | `test_policy_features.py` (27 planted fields, one per category + more) |
| Only complete contract rows train: candidate set complete (`candidateDetailTruncated` refused), chosen action in the set, logged propensity in (0, 1] with its source, pinned planner / sequencer / policy versions, feature version, outcome kind / definition / window in (0, W], reward kinds from the closed vocabulary (banned proxies refused by name), subject + grade band; `learner-choice` / `adult-override` rows are descriptive-only (`ope_admissible == False`) | `dataset.py::validate_event(…, contract)` | `test_policy_dataset.py` (23 parametrised refusals + more) |
| Inputs are ONLY a CC-28 released `aivo_policy_logged_decisions` manifest read through CC-28's verification (receipt signature, every shard re-hashed, both approvals, record index); data origin may only NARROW | `dataset.py::load_released_policy_log` | `::test_the_released_log_loads_only_through_cc28_verification`, `::test_a_corrupted_shard_a_missing_approval_or_a_wrong_key_loads_nothing`, `::test_data_origin_can_only_narrow` |
| Splits are temporal on parsed INSTANTS (a log with mixed UTC offsets is ordered by instant, never by the timestamp string; the recorded cutoff is normalised to UTC `Z`), train STRICTLY before eval (a tie at the cutoff instant is eval-side as a whole, never one row on each side — also for the legacy `ranker.py` / `promotion.py` callers), gapped, outcome-closed (no train outcome observed at/after the cutoff), learner-disjoint, optionally tenant-disjoint; an empty eval set after disjointness is REFUSED, never silently emptied; an independent re-check runs before training and before any claim; a post-outcome feature (|corr| ≥ 0.98 with the reward) refuses the run | `dataset.py::temporal_split`, `leakage_issues`; `trainer.py::future_feature_probe` | `::test_temporal_split_orders_by_instant_not_by_timestamp_string`, `::test_temporal_split_puts_a_tie_at_the_cutoff_instant_on_the_eval_side`, `::test_temporal_split_is_gapped_outcome_closed_and_learner_disjoint`, `::test_planted_leaks_are_detected_by_the_independent_check`, `test_policy_trainer.py::test_a_future_feature_is_detected_and_training_refused` |
| Reward is multi-objective from an APPROVED CONFIG INPUT: weights over the closed vocabulary (mastery-gain, goal-progress, retention, productive-engagement, learner-agency, regulation-recovery), banned proxies unrepresentable, engagement share ≤ 0.34 and a positive learning-outcome weight required, no-harm cap (harmful outcome kind or frustration below the floor caps the reward), approval block with approver / date / reference; `PENDING_HUMAN_REVIEW` → execute HOLD; `SYNTHETIC_TEST` only on a log whose origin is `synthetic` (the fixture's records are stamped so at the source; on a real-posture log the config is HOLD — proven on a PLANTED real-posture control) | `trainer.py::RewardConfig`, CLI `_execute_posture` | `test_policy_trainer.py` (reward tests), CLI runs 02, 10, 11 |
| The fixture cannot masquerade as real data: every fixture record carries `dataOrigin: synthetic` plus CC-28's six synthetic item-provenance fields (reviewer / safety posture `unreviewed`), the un-narrowed loader reports `synthetic`, widening towards `real` is refused, and `preflight` reports HOLD (check `data-origin-real`) — never an overall PASS — on any synthetic / mixed log, with the approval detail naming approver + reference | `policy_testkit.py::SYNTHETIC_ITEM_PROVENANCE`, `dataset.py::narrow_data_origin`, CLI `cmd_preflight` | `test_policy_dataset.py::test_the_released_log_loads_only_through_cc28_verification`, `test_policy_cli.py::test_reward_config_template_is_pending_and_preflight_reports_honestly`, CLI runs 03 (HOLD), 10 (planted control) |
| Baselines (linear IPS policy gradient, logistic direct-method, pairwise RankNet-style) + the proposed CPU tanh-MLP ranker (torch, one thread, fixed seed) are trained on the same split; same seed → identical models digest; receipt written by the loop (planted crash → `failed` + reason + unsigned; no key → unsigned) | `trainer.py::train_policy` | `test_policy_trainer.py` (training tests) |
| OPE: IPS, SNIPS, DM, DR with support / ESS / ESS-fraction / logged-action support / unsupported mass / clipping evidence and seeded bootstrap CIs; report `invalid` below the floors; `NOT_APPLICABLE` when every propensity is 1.0 (no exploration is NEVER converted into an uplift); `require_valid` refuses any claim from an invalid / N/A report | `ope.py` | `test_policy_ope.py` (hand-computed values) |
| Evaluation: calibration (ECE), action coverage, planner agreement / disagreement, per-slice regressions with `k_floor` suppression, constraint compliance (an ineligible top-1 is a violation), leakage probes, reward objective, baseline comparison on DR WITH the interval (`measurableValue` only when the proposed model's DR CI LOWER bound exceeds EVERY baseline's DR point by `minBaselineMargin`, default 0.01 — a point difference inside overlapping CIs never selects the more complex model; rule and per-baseline inputs recorded in the evaluation); bound into the EXISTING `ModelScorecard`; a `local-process` runtime, a non-`real` data origin and a non-APPROVED reward config each BLOCK qualification | `evaluate.py` | `test_policy_evaluate.py` (incl. `::test_measurable_value_needs_the_dr_ci_lower_bound_to_clear_every_baseline_point`) |
| Bundle (`models.json`, `features.json`, `reward-config.json`, `split.json`, `receipt.json`, `scorecard.json`, `evaluation.json`, `shadow-export.json`, `bundle.json`) is content-addressed and signed; load re-hashes every file, recomputes the bundle digest, verifies the signature AND the receipt, cross-checks scorecard / export bindings and refuses a stale feature schema | `artifact.py` | `test_policy_artifact.py` (tamper, stale, write refusals) |
| Registration only through the EXISTING ladder at `offline` (or `shadow` with passed offline gates); canary / production structurally absent; `policyShadow` block pins the export sha, the kill switch and `executesDecisions: false`; rollback only to a prior shadow bundle with the same feature schema (or the kill switch) | `artifact.py::build_binding`, `rollback_plan` | `::test_binding_goes_through_the_existing_ladder…`, `::test_rollback_only_to_a_prior_shadow_bundle…` |
| Counterfactual log records (TS seam and Python replay) carry ranked candidates, the planner's choice, its rank, the score gap, the logged propensity (or `propensity-missing`), `servedBy: deterministic`, `executes: false` — and never an identifier; the shared-table row (`shadow_model_estimates`, `model_id = aivo-policy`, `estimate_kind = action_ranking`) is refused by the database for a mastery kind, a traffic stage, a non-deterministic `served_by`, an identifier inside JSON, or a mutation | `shadowRankingLogRecord`, `shadowModelEstimateInsert`, `artifact.py::shadow_replay`; migration | seam log-record tests; `test_policy_artifact.py::test_shadow_replay…`; migration planted defects 5–9 |
| Cross-language parity: one shared fixture (`services/learning-svc/tests/fixtures/policy-shadow-export.json`, generated by `policy_testkit.parity_fixture`) is re-derived by the Python test and scored by the TS test; reason-code, forbidden-key, feature-schema-version and feature-order vocabularies are byte-identical | both test suites | `test_policy_artifact.py::test_the_cross_language_parity_fixture…`, `shadow-ranker-artifact.test.ts` "feature contract parity" suite |

## 1. Preconditions (all HOLD / BLOCKED_REAL_ENV today)

| # | precondition | status | operator command / runbook step |
|---|---|---|---|
| 1 | A behaviour-propensity log in production: `adaptive_next_action_decisions` carries `propensity` + `propensity_source` (planner logs 1.0; an explorer logs its own) and outcomes are bound by `decision_id` | HOLD | `KT_POLICY_DATA_CONTRACT.md` §10 F1 / F2 — an additive learning-svc migration owned by the planner team, not this mission. Until an EXPLORING behaviour policy exists, every production row has propensity 1.0 and OPE is `NOT_APPLICABLE` by construction (CLI run `32-evaluate-deterministic-log-not-applicable`). |
| 2 | A released, two-person-approved **production-scale** `aivo_policy_logged_decisions` manifest (CC-28) built by the §4 extractor with a purpose grant, DPA inventory and consent rollout | HOLD | `DATASET_RELEASE_RUNBOOK.md` §5: `python ml/scripts/release_dataset.py release --request … --store <authoritative spec>` then `approve --kind legal_rights` / `--kind educational_data` by two distinct people; contract gaps F3–F8 per `KT_POLICY_DATA_CONTRACT.md` §10. |
| 3 | A learning-science-APPROVED reward configuration | HOLD | `python ml/scripts/train_policy.py reward-config-template --out reward-config.json`; learning science reviews the weights and the no-harm block and sets `approval = {status: APPROVED, approver, approvedAt, reference}`. Until then `train --execute` exits 1 (HOLD). |
| 4 | Signing / verification key `AIVO_TRAINING_RECEIPT_KEY_V<N>` on the operator workstation | BLOCKED_REAL_ENV | Every `train_policy.py` step that signs or verifies exits 2 without it. Never commit or echo the value. |
| 5 | An authoritative release store credential (`--store` other than `local:<dir>`) | BLOCKED_REAL_ENV | `open_release_store` refuses a real spec here (CLI run `05-preflight-real-store-blocked`). |
| 6 | GPU capacity (RunPod Pod) for a real-scale run and its hourly rate for the cost line | BLOCKED_REAL_ENV | `RUNPOD_DEPLOYMENT_RUNBOOK.md`; `preflight --target gpu` exits 2 here; telemetry `cost.usd` stays `null` with the reason. |
| 7 | A pinned container image for evaluation (`runtimeDescriptor.kind == oci-image`) | BLOCKED_REAL_ENV | Without it the scorecard records `local-process` and qualification returns `runtime-not-container-image:local-process` — by design. |
| 8 | Ladder registration (`POST /internal/deployments` on model-serving-svc) and the seam configuration on learning-svc (`AIVO_POLICY_RANKER_ARTIFACT_PATH`, `AIVO_POLICY_RANKER_ARTIFACT_SHA256`) | BLOCKED_REAL_ENV | `SHADOW_CANARY_RUNBOOK.md`; the binding payload is built by `train_policy.py binding` and carries `stageCeiling: shadow`. |
| 9 | The 0257 journal entry (orchestrator-owned `_journal.json`) so the shared migration is applied by `db:migrate` | HOLD | see the mission report's `orchestratorActions` (`idx: 257` — the live journal already carries idx 255 / 256); proven here with `psql -f` on the throwaway DB `aivo_cc33_policy`. |
| 10 | **A production call site for the shadow seam.** `rankInShadow` / `shadowRankingLogRecord` / `shadowModelEstimateInsert` have NO caller under `services/learning-svc/src`, and no writer inserts `aivo-policy` rows into `shadow_model_estimates`, so today nothing ranks in shadow, logs ranked candidates or records a counterfactual in production; "replace the hand-weighted shadow heuristic" has no observable production effect until this lands | HOLD | Owner: the learning-svc planner team, as an additive, non-decision-path hook (an after-commit / outbox job reading the persisted decision + candidate set, calling `rankInShadow` with the decision's `plannerVersion`, and inserting `shadowModelEstimateInsert(...)` under the `aivo_policy_shadow_writer` role) — separately approved; `adaptive-lesson-planner.ts` itself must stay untouched. The zero-caller state is pinned by `shadow-ranker-artifact.test.ts::no production module calls the shadow seam yet`; that test is to be REPLACED (not deleted) by one pinning the hook's location off the decision path. |

## 2. Procedure (exit codes: 0 done — `preflight` reports `PASS` only for "every check passed in this environment on a REAL-origin log"; a synthetic / mixed log is `HOLD` via `data-origin-real` · 1 refused / HOLD · 2 usage / BLOCKED_REAL_ENV)

```
export AIVO_TRAINING_RECEIPT_KEY_V1=<never in Git>           # BLOCKED_REAL_ENV here
python ml/scripts/train_policy.py reward-config-template --out reward-config.json   # → learning science
python ml/scripts/train_policy.py preflight --release <release dir> --store <spec> --reward-config reward-config.json [--data-origin synthetic|mixed] [--target gpu]
python ml/scripts/train_policy.py train --release … --store … --out run/ --reward-config reward-config.json            # DRY RUN
python ml/scripts/train_policy.py train … --execute                                                                    # APPROVED config only
python ml/scripts/train_policy.py evaluate --run run/ --release … --store … --out eval/ [--require-qualified]
python ml/scripts/train_policy.py package --run run/ --evaluation eval/ --out bundle/ --planner-version <planner version pinned in the log>
python ml/scripts/train_policy.py verify --artifact bundle/
python ml/scripts/train_policy.py binding --artifact bundle/ --stage offline            # then shadow with offline-gate evidence
python ml/scripts/train_policy.py shadow-replay --artifact bundle/ --release … --store … --out replay.json
python ml/scripts/train_policy.py rollback-plan --current-artifact bundle-v2/ --previous-artifact bundle/
```

Seam configuration (learning-svc), only after a `shadow` binding through the ladder:
`AIVO_POLICY_RANKER_ARTIFACT_PATH=<bundle>/shadow-export.json` and
`AIVO_POLICY_RANKER_ARTIFACT_SHA256=<bundle.json shadowExportSha256>`. Kill switch: `AIVO_POLICY_RANKER=off`.
Rollback: point the path + pin at the previous bundle (`rollback-plan` output) or set the kill switch; the
served decision is unaffected either way (`servedDecisionsAffected: 0`). The former
`AIVO_POLICY_RANKER_WEIGHTS_JSON` injection is retired: a value under it is ignored, never scored.
Until precondition 10 closes, this configuration is consumed by nothing in production.

## 3. The fixture run, honestly (SYNTHETIC; proves machinery, qualifies nothing)

Release: `aivo_policy_logged_decisions/fx-policy-logged-decisions/1.0.0` through CC-28's `release_family`
(240 invented decisions, 60 learner surrogates, 4 tenant surrogates, 3 skills per candidate set, an
ε-greedy behaviour policy around a deliberately sub-optimal "lowest mastery first" planner, multi-signal
outcomes with a barrier-interruption harm path; two signed approvals; every record stamped `dataOrigin:
synthetic` with CC-28's item-provenance fields, so the loader reports `synthetic` on its own and `--data-origin
synthetic` is a no-op narrowing; `preflight` on it is `HOLD`, CLI run 03). Split (gap 0 for the hours-long fixture; 7 days is the contract default): 182 train / 48
eval, 46 / 12 learners, 10 train rows dropped for outcome closure, 0 learner leaks. Training: 40 epochs,
hidden 8, MLP final loss 0.497, 2.5 s wall, peak RSS 319 MB, cost `null` (no hourly rate), receipt
`completed` + signed, `SYNTHETIC_TEST` reward approval recorded on receipt, telemetry and scorecard.

| proposed MLP on the 48-row holdout | value |
|---|---|
| support | 48 admissible rows, propensities 0.1–0.8, share at 1.0 = 0, logged-action support 1.0, ESS 20.2 (0.42), max raw weight 4.04, 0 clipped (clip 10) |
| IPS / SNIPS / DM / DR (95 % bootstrap, 200 samples, seed 7) | 0.239 [0.113, 0.372] / 0.203 [0.112, 0.264] / 0.154 [0.132, 0.173] / 0.187 [0.148, 0.224] |
| behaviour value / DR uplift | the CI lower bound of the DR uplift does not clear 0 → `ope_uplift` failed |
| baselines (DR) | linear 0.186, logistic 0.191, pairwise 0.184; the MLP's DR CI lower bound 0.148 is below every baseline point (`clearedByCiLower: false` ×3, margin 0.01) → `measurableValue: false`, recommended model `logistic` (the MLP earned nothing here; the ±0.004 point differences are noise inside overlapping intervals) |
| calibration ECE | 0.469 (> 0.15) → failed |
| action coverage | 1.0 (3 / 3) → passed |
| planner agreement | top-1 agreement 0.19 / disagreement 0.81 (> 0.7) → failed — expected: the fixture planner is deliberately sub-optimal |
| slices (k_floor 5) | 1 published, 4 suppressed, worst delta −0.008 → passed |
| constraint compliance | 0 violations → passed |
| leakage probes | 0 flagged features, 0 learner leaks → passed |
| qualification | **HOLD** — `category-failed:{baseline_comparison, calibration, ope_uplift, planner_agreement, reward_objective}`, `log-data-origin-not-real:synthetic`, `runtime-not-container-image:local-process` |

Shadow replay over all 240 fixture decisions: 240 ranked, agreement rate 0.167, `servedBy: deterministic`,
`executes: false`; with `AIVO_POLICY_RANKER=off`: every record `abstained` / `kill-switch-off`. A
deterministic-only release (every propensity 1.0) trains but evaluates `NOT_APPLICABLE` for IPS / SNIPS / DR
with the reason recorded (`evidence/cc-33/fixture-run/deterministic-log-evaluation.json`).

## 4. Migration 0257 (shared with CC-32) — CC-33 section

Adds, additively and idempotently: CHECK `shadow_model_estimates_policy_kind_ck` (an `aivo-policy` row is an
`action_ranking`), partial index `shadow_model_estimates_policy_idx`, the guard function
`adaptive_decision_shadow_only_guard()` + triggers on `adaptive_next_action_decisions` (refuses
`selection_method = 'learned-ranker-active'` and any `planner_version` / `sequencer_version` attributed to
`aivo-policy`) and `adaptive_policy_outcomes` (refuses `policy_version` attributed to `aivo-policy`), and the
NOLOGIN role `aivo_policy_shadow_writer` (INSERT / SELECT / DELETE + UPDATE(withdrawn_*) on the shared table;
SELECT only on the two decision-log tables). Activating a learned ranker in production requires a separately
approved migration that drops this guard — that is the point. Down: `down/0257_….down.sql` CC-33 section
(reversed first). Proven on throwaway DB `aivo_cc33_policy` (re-run on the current shared files): up idempotent,
up→down→up reproducible, down restores the pre-state exactly (no residual grant — both sections split REVOKE and
DROP ROLE), 10 / 10 planted defects refused, 5 / 5 controls accepted (`evidence/cc-33/migration/`).

## 5. What would change this runbook's status

`PASS` for `aivo-policy` shadow consumption requires, in order: preconditions 1–3 closed (propensity logging
with an exploring behaviour policy, a production-scale approved release, an APPROVED reward config); a
GPU-or-CPU run under the signing key whose evaluation reports `ope_validity` valid with ESS / support above
the floors, `ope_uplift` with a positive CI lower bound, calibration, coverage, agreement, slices, compliance
and leakage passed, and `measurableValue: true` against the baselines (DR CI lower bound above every baseline's
point by the margin) on REAL data in a container runtime;
a `shadow` binding through the ladder with passed offline gates; the seam pinned to that bundle's
`shadowExportSha256`; and the separately approved, non-decision-path call site of precondition 10 (without
it no counterfactual is logged in production at all). Even then the ranker only logs counterfactuals: any traffic stage remains structurally
absent from this pipeline and refused by the database.
