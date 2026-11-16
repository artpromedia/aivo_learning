# K12-7 v3 Assessment-Bank Calibration & Cache Policy (A3, C6)

## 1. Facts at baseline

- The v3 authoring bank (`packages/item-bank/data/assessment-bank-v3/`, **18,810** items: **201** multiple-choice, **18,609** constructed-response) carries an owner attestation (`owner-attested:2026-11-06`) and **zero** inline IRT fields (`k12-3-validate-bank.mjs` forbids unreviewed extra item fields).
- Zero v3 items have ever been served to learners; **zero response records exist** (`baseline_generated_items` / `adaptive_baseline_responses`).
- Nothing here fabricates learner responses, item statistics, or human reviews. Accepted-for-import stays **0** because `subject_specialist` and `assessment_reviewer` human reviews are still absent.

## 2. Provisional calibration by v2's `authored_provisional` method

`packages/item-bank/data/assessment-bank-v2.json` documents the repository's existing `authored_provisional` ladder (`calibration.method = "authored_provisional"`, `calibrationSampleSize: 0` on all 309 provisional v2 items):

- `gradeOrdinal`: `"K" -> 0`, `"1".."12" -> 1..12`
- `b = round2((gradeOrdinal - 4) * 0.55 + offset)`, with `offset`:
  - `easier`: `-0.30`
  - `on_level`: `0`
  - `harder`: `+0.30`
- `a` (discrimination): `easier: 1.0`, `on_level: 1.1`, `harder: 1.2`
- `c` (guessing): `0.2` for `multiple_choice` (matching all 4-choice authored MC items in v2), `0` for `constructed`
- `calibrationMethod`: `"authored_provisional"`
- `calibrationSampleSize`: `0`

Verified against v2 (`k12-7-v3-calibration.test.mjs`), then applied deterministically to every v3 item in a **separate versioned artifact directory** (`packages/item-bank/data/assessment-bank-v3-calibration/`, `calibration.json` + 16 subject shards, largest `math.json` at ~1.7 MiB < 5 MiB CI ceiling) without modifying any bank file:

- Bound to each item's `contentSha256` (`bankContentDigest([item])`) and the whole-bank digest `8d764a98d813b539d01d2a7f4b37f5e09ff03b516db91b76693e41d5a6f97861`.
- Checked by `node scripts/curriculum/k12-7-v3-calibration.mjs --check` (and CI `.github/workflows/import-assessment-bank.yml`); hash drift, tampered IRT parameters, or tampered sample size fail closed.

## 3. Field-calibration MLE pipeline (ready for data)

Implemented in `@aivo/item-bank` (`packages/item-bank/src/irt-calibration.ts`) and `services/assessment-svc` (`services/assessment-svc/src/services/v3-field-calibration.ts`, CLI `services/assessment-svc/scripts/calibrate-v3-items.ts`):

- **Model & scale:** Uses the serving 2PL/3PL logistic IRT metric (`P(θ) = c + (1 - c) / (1 + exp(-a(θ - b)))`) matching `@aivo/adaptive-baseline`.
- **Minimum sample rule:** Refuses field calibration for any item with `< 30` (`MIN_CALIBRATION_SAMPLE_SIZE = 30`) scored responses, emitting an explicit refusal reason (`insufficient_sample_size`).
- **Estimation & diagnostics:** Maximum-likelihood estimation (`fitSingleItemMle`, `fitBankItemsMle`) computing `a`, `b`, fixed/bounded `c`, asymptotic standard errors (`seA`, `seB`), `infit` / `outfit` mean-square fit statistics, convergence flags, and Mean-Sigma anchor linking (`linkScaleMeanSigma`) against common anchor items.
- **Simulated parameter recovery:** Proven on **SYNTHETIC / SIMULATED** Bernoulli responses (`packages/item-bank/src/__tests__/irt-calibration.test.ts` — explicitly labeled `SIMULATED`, never live learner data).
- **Real database CLI output:** Running `calibrate-v3-items.ts` against migrated PostgreSQL reports **0 field-calibrated items** and **18,810 refused (`insufficient_sample_size`, `< 30` responses)**, matching reality.

## 4. Handoff & conservative runtime handling

- `packages/db/scripts/lib/assessment-bank-v3-handoff.mjs` and `scripts/curriculum/k12-7-v3-review-handoff.mjs` track `calibrationStatus` (`provisionally_calibrated` | `field_calibrated` | `uncalibrated`) distinctly on every entry, shard, and report (`byCalibrationStatus`).
- Clearing `no_irt_parameters` (now **0** of 18,810) leaves `accepted: 0` unchanged because human `subject_specialist` (**18,810**) and `assessment_reviewer` (**18,810**) reviews, `constructed_response_not_storable` (**18,609**), and Speech `subject_not_importable` (**684**) still block import.
- `packages/db/scripts/import-assessment-bank.ts` (`--v3-handoff --calibration <dir>` or sibling `<bankDir>-calibration`) reads IRT parameters from the calibration artifact only after `validateCalibrationArtifact` proves bank hash, shard digests, and per-item `contentSha256` match.
- Runtime placement (`services/assessment-svc/src/services/subject-measurement.ts`, `authoredGradeLadderFor`): only `baseline-core` v2 carries a grade-ladder mapping; `assessment-bank-v3` items with `authored_provisional` resolve conservatively via `policy_band` when no scale artifact exists — never more generous than v2.

## 5. Constructed-response classification & schema design

- `scripts/curriculum/k12-7-v3-cr-classification.mjs` classifies all **18,609** CR items into `docs/assessment/k12-7-v3-cr-classification.json`:
  - `deterministic_exact_key`: **18**
  - `rule_scorable`: **3,890**
  - `rubric_needing_scorer`: **14,701**
- `docs/assessment/k12-7-v3-constructed-response-contract.md` defines the future `assessment_bank_items` columns (`response_kind`, nullable `choices`/`answer_key`, `response_contract`, `scoring_mode`, `rubric_spec`) and refusal boundaries. No migration or live scoring change is included here.

## 6. Bounded default-version cache (C6)

`services/assessment-svc/src/services/assessment-bank-db.ts` (`loadFrozenBank`) previously cached `bankId@latest` forever in process memory. Unpinned default resolution now uses a bounded TTL pointer cache (`latestCache`, default **60,000 ms**, configurable via `AIVO_BASELINE_BANK_CACHE_TTL_MS`), keyed by `(bankId, isProdLike, AIVO_BASELINE_BANK_ACCEPT_NARROWER)`, while immutable `cache` remains keyed strictly by `bankId@version`. Verified against PostgreSQL in `services/assessment-svc/test/bank-version-pinning.test.ts`: a cumulative `v3.0.0` approved mid-process becomes the default for new starts after TTL expiration without a restart, while an in-flight session pinned to `v2.0.0` stays on `v2.0.0`.
