# CC-21 — Discover and Classify Knowledge-Tracing and Adaptive-Policy Research Data — verification

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (branch `claude/implement-prompts-2uba3c`)
- **Program UTC start:** 2026-09-01T19:55:22Z · **first evidence fetch:** 2026-09-01T23:05:25Z · **last evidence fetch:** 2026-09-01T23:12:07Z · **bundle written:** 2026-09-01T23:35:21Z
- **Mission type:** discovery + rights classification + extraction-contract design. No bulk downloads, no training, no approvals, no code, migration or test changes. Only `docs/aivo-model-program/evidence/cc-21/**` and the new `docs/aivo-model-program/KT_POLICY_DATA_CONTRACT.md` were written.
- **Toolchain:** python 3.11 (`ml/scripts/source_cards.py`, `aivo_ml.corpus.source_cards` for issue/suggestion derivation), curl through the session proxy, node v22 for the large-weights gate. No pip/pnpm installs.

## 1. What was done

1. Read `MISSION_BRIEF.md`, the CC-21 prompt, `TRAINING_SOURCE_CARD.md` (+ `packages/curriculum-source-contract/schemas/TrainingSourceCard.schema.json`), `DATA_RIGHTS_PLAN.md`, `AUTHORITY_GRAPH.md`, `curriculum_authorities.json` (graphVersion `cag-f75e67554498d8f4`), the real event/outcome stores (`packages/db/src/schema/adaptive.ts`, `learner-skill-mastery.ts`, `data-governance.ts`, `responsible-ai.ts`), their writers (`services/learning-svc/src/services/adaptive-lesson-planner.ts`, `routes/lesson-shell.ts`, `routes/governance.ts`, `services/skill-sequencer.ts`, `services/shadow-ranker.ts`), the existing policy dataset code (`ml/src/aivo_ml/policy/dataset.py`, `promotion.py`), the tutor-trace de-identifier (`ml/src/aivo_ml/corpus/deidentify.py`) and the contracts vocabularies (`policy.ts`, `privacy.ts`).
2. Fetched **80 public pages/HEADs** (single-page `curl -sSL --max-time 30 --max-filesize 5000000 -D <headers> -o <body>`; one HEAD) from the original publishers and licence hosts: OU Analyse/OULAD, UCI (corroboration only), Nature Sci Data, ASSISTments (Google Sites pages, ToS, privacy, E-TRIALS), EdNet README (github.com itself is 403 through the session proxy), PSLC DataShop (terms, KDD Cup, Statics 2011, Junyi 1198), Eedi/MSR/CodaLab/Kaggle, Duolingo (shared-task page, Dataverse native API, HLR README), XES3G5M README/LICENSE, Creative Commons legal codes, robots.txt files. Outcome counts: {"RETRIEVED": 61, "RETRIEVED_EMPTY_2XX": 4, "RETRIEVED_NON_OK": 14, "UNRETRIEVED": 1}. Per fetch: final URL, HTTP status, retrieved_at_utc, ETag/Last-Modified, sha256, byte length, content type, curl exit, ≤400-character verbatim quotes (asserted to be substrings of the fetched text by the generator) — `fetch-log.json`. Bodies stayed in the session scratchpad; nothing but metadata is committed; contact e-mail addresses on the pages were not copied.
3. Authored **20 source cards** — one per (publisher, source, exact release, language), never one per country — with `automation.issues` / `suggestedClassification` computed by the CC-11 Python twin (`card_issues`, `suggest_classification`) so no card overstates. Suggestions: HOLD_RIGHTS_UNCLEAR 10, REJECTED 10, TRAINING_CANDIDATE 0 (correct: no learner-interaction set may be a generative candidate).
4. Wrote `kt-policy-sources-coverage.csv` (26 rows: 20 carded + 6 leads), `rights-blockers.json`, `recommended-acquisition-plan.json` (status "NOT_APPROVED — requires CC-23 human approval"), `eval-leads.json` (separate `ktEvalPlan` / `policyEvalPlan`; probe families only; private holdouts HOLD), `privacy-threat-model.json`, `authority-graph-gaps.json`, `evidence-store-status.json`, five `authority-outreach/*.md` packets (DRAFT, not sent), `cli/validate.log`, `cli/validate-strict.json`, this file and `artifact-digests.json`.
5. Designed the AIVO-owned extraction contract `docs/aivo-model-program/KT_POLICY_DATA_CONTRACT.md` against the real stores: opaque rotating HMAC surrogates + deletion-lineage index, explicit KT feature allowlist/denylist with coarsening and row-exclusion rules, purpose/consent/opt-out prerequisites (`DATA_PURPOSES`, `consents.purpose`, `rai_optouts`, `dpa_acceptances`), 180-day extraction window / 24-month retention, tenant-isolated + learner-disjoint + temporal splits with a 7-day gap and outcome closure, feature-version pins, k-floor = 20 and tenant-diversity gates, and — for policy data — logged candidate set, selected action, behaviour propensity, reason codes, outcome window and planner version with explicit refusal rules (missing propensity, post-outcome leakage, ambiguous join, truncated candidates, unpinned policy).

## 2. Commands run (exact) and results

| command | result |
|---|---|
| `python ml/scripts/source_cards.py validate docs/aivo-model-program/evidence/cc-21/source-cards/` | **20 ok, 0 failed**, exit 0 (`cli/validate.log`) |
| `python ml/scripts/source_cards.py --json validate --strict docs/aivo-model-program/evidence/cc-21/source-cards/` | **20 ok, 0 failed**, exit 0, no overstatement notes (`cli/validate-strict.json`) |
| `node scripts/ci/check-no-large-weights.mjs` | `check-no-large-weights — self-test passed` / `PASS: total=0`, exit 0 |
| `find docs/aivo-model-program/evidence/cc-21 docs/aivo-model-program/KT_POLICY_DATA_CONTRACT.md -type f -size +200k` | 0 files (largest: `fetch-log.json` 71,637 B) |
| `find docs/aivo-model-program/evidence/cc-21 -type f \| sed 's/.*\.//' \| sort \| uniq -c` | csv 1, json 28, log 1, md 5 — no fetched bytes, no HTML/PDF/CSV corpus samples committed |
| e-mail / IPv4 / secret-token grep over the evidence dir and the contract | 0 e-mails, 0 IPs, 0 secret hits |
| every `*.json` in the bundle parsed with `json.load` | ok |
| first two runs of `validate` (before fixes) | 4 cards failed `$.licence.name:longer-than-255` → names shortened, re-validated to 0 failures (recorded honestly; no schema or CLI change) |

No tests were added or modified (no code was touched). No pytest/vitest suites apply to this mission; no database was created.

## 3. Status by item

| item | status | why |
|---|---|---|
| Source cards validate against the CC-11 schema/CLI (0 errors, also `--strict`) | **PASS** | §2 |
| Deliverables present with the exact required names (`source-cards/*.json`, `kt-policy-sources-coverage.csv`, `rights-blockers.json`, `recommended-acquisition-plan.json`, `eval-leads.json`, `authority-outreach/*.md`, `privacy-threat-model.json`, `verification.md`, `artifact-digests.json`) | **PASS** | listing in `artifact-digests.json` |
| Gates: no file > 200 KB; no fetched bytes; `check-no-large-weights`; no secrets/e-mails | **PASS** | §2 |
| Acceptance: no learner-interaction source is eligible for `aivo-educore` or generative SFT | **PASS** | 0 TRAINING_CANDIDATE suggestions; every card is a learning-interaction dataset with `generativeTrainingEligibility = NEVER` in `rights-blockers.json`; gate vocabulary (`GATE_PASSING_CLASSIFICATIONS`) admits `KT_POLICY_RESEARCH_CANDIDATE` only for `kt_policy_research` |
| Acceptance: external research data has exact publisher-level rights and population caveats | **PASS (for retrieved terms) / HOLD (unretrieved terms)** | every card pins the exact release and publisher licence text digest; OULAD is typed higher-education methodology evidence only; Eedi 2020/2024, ASSISTments 2017 testbed terms and DataShop per-dataset terms are UNRETRIEVED/login-gated and carded HOLD/REJECTED accordingly |
| Acceptance: AIVO extraction is minimized, purpose-bound, temporally leakage-safe, tenant-isolated, deletable | **PASS (contract designed) / HOLD (nothing implemented)** | `KT_POLICY_DATA_CONTRACT.md` §3–§9; implementation gaps F1–F8 in §10 |
| Acceptance: KT and policy datasets are separate manifest kinds with separate eval plans | **PASS (design)** | contract §2; `eval-leads.json` `ktEvalPlan` vs `policyEvalPlan` |
| Rights decisions / training approvals | **HOLD** | all `decisions: []`, `review: {}`; two-person human decisions pending for every card |
| Raw evidence object store (`evidenceObjectRef` URIs) | **BLOCKED_REAL_ENV** | no rights-evidence store or credentials; cards carry `blocked-real-env://aivo-rights-evidence/cc-21/<kind>/<sha256>` with REAL measured digests; `evidence-store-status.json` lists `evidence_object_ref: null` per card |
| AIVO-owned extracts (SRC-050/SRC-051) | **HOLD** | no purpose grant, no release, no PII scan; `adaptive_next_action_decisions` has no propensity column; outcomes joined by session; canonical repo URL answered 403 through this session (recorded as `evidence.http_not_ok`) |
| Hosts unreachable/unreadable through the proxy: github.com (403, session policy), www.open.ac.uk terms (403), www.assistmentstestbed.org (connection reset), dataverse.harvard.edu HTML (202 empty — API used instead), eedi.com project/terms pages (404), Kaggle (JS shells; robots 404), CodaLab rules (login), DataShop dataset metadata (JS/login) | **BLOCKED_REAL_ENV / HOLD** | recorded honestly in `fetch-log.json`; operator runbook §5 |
| Migrations / DB / code / platform-admin | **NOT_APPLICABLE** | none in scope |

### Suggested classifications (automation only — humans decide)
- HOLD_RIGHTS_UNCLEAR (10): ou-oulad-2017-sci-data-4-170171 (privacy: quasi-identifiers/disability; adult HE), wpi-assistments-2009-2010-skill-builder, wpi-assistments-2012-2013-school-data-with-affect, wpi-assistments-2015-skill-builder, wpi-etrials-public-data-sets-index, eedi-neurips-2020-education-challenge, eedi-kaggle-2024-mining-misconceptions-in-mathematics, tal-ai4ed-xes3g5m-2023, aivo-kt-interaction-extract, aivo-policy-decision-outcome-extract
- REJECTED (10): wpi-assistments-2017-data-mining-competition (E-TRIALS successor terms: no commercial use), riiid-ednet-kt1-kt4 (CC BY-NC 4.0), junyi-academy-kaggle-2020-learning-activity (CC BY-NC-SA 4.0), cmu-datashop-1198-junyi-math-practicing-log-to-2015-01, cmu-datashop-kddcup-2010 (+ algebra-i-2008-2009, bridge-to-algebra-2008-2009), cmu-datashop-507-oli-engineering-statics-fall-2011 (DataShop terms: research only, not commercial; no redistribution), duolingo-slam-2018-dataverse, duolingo-hlr-2016-learning-traces-dataverse (CC BY-NC 4.0)
- TRAINING_CANDIDATE: none (by design)

## 4. Key findings

1. **OULAD is the only rights-clear publisher-hosted set** — "This dataset is released under CC-BY 4.0 license" on the OU Analyse dataset page, corroborated by the Sci Data paper and the UCI mirror — but it is adult higher education (age bands 0-35/35-55/55<=), k=5 anonymised with gender/region/highest_education/imd_band/age_band/disability quasi-identifiers, students were informed at admission with **no opt-out**, and the legacy download endpoint now 301s to the OU Analyse home page. Classified HOLD (privacy), methods research only, never K-12 outcome validation.
2. **Every K-12 interaction set is rights-blocked for commercial use**: ASSISTments public releases are under WPI IRB terms (purpose-bound, no redistribution, "data and algorithms will be made public", silent on commercial use) and the successor E-TRIALS terms say "You will not use or reference ASSISTments data for any commercial purpose"; PSLC DataShop terms (effective 2012-01-16) say "Data is for research purposes, not commercial purposes" and forbid redistribution (KDD Cup 2010, Statics 2011, Junyi 1198); EdNet, Junyi (Kaggle) and both Duolingo deposits are CC BY-NC(-SA) 4.0; Eedi's competition terms could not be retrieved; XES3G5M's licence is ambiguous (MIT for "the Software" vs "agree to the license when you download the data").
3. **Child data and free text are pervasive**: ASSISTments 2012-2013 carries `answer_text`, a raw `actions` column and model-inferred affect states; ASSISTments 2017 joins middle-school logs to later career/STEM labels; XES3G5M and Eedi 2024 ship question text/images; Duolingo SLAM ships learner-typed tokens. All are quarantined for any generative use and denylisted at feature level.
4. **AIVO policy log cannot be extracted today (F1/F2)**: `adaptive_next_action_decisions` has no behaviour-propensity column and `selectionMethod` is hardcoded `deterministic-scorer`; outcomes are joined by `lesson_session_id` to the latest decision with `decision_id` nullable and `policy_version` falling back to `deterministic-scorer/unpinned`. The contract refuses every such row; with a deterministic planner (all propensities 1.0) only direct-method/agreement metrics are admissible — never an uplift claim.
5. **Sensitive proxies in the raw KT stores**: `input_mode` (AAC/switch/voice), `access_barrier`, `support_level`/`prompt_level`, `modality`, enrolled-vs-target grade gap, `reading_demand`/`actual_readability`, plus `candidates[].title` free text and a raw `barriers` count admitted by `ALLOWED_FEATURES` (F4). The threat model denylists them, narrows `barriers` to binary, keeps `supported`/`latency_bucket` only with coarsening + a required proxy audit (AUC ≤ 0.60) and k-floor.
6. **Governance plumbing exists but is not wired for this purpose**: `DATA_PURPOSES` already contains `cross-tenant-model-training` and `research`; `consents.purpose/effective_*/revoked_at` and `rai_optouts` exist; `dpa_acceptances` is district-keyed (F8); no `purpose_grant_ref` has ever been issued.

## 5. Operator actions / runbook

1. **Evidence store (BLOCKED_REAL_ENV):** upload the scratch bodies — or re-fetch and verify the sha256 values in `fetch-log.json` — into the governed rights-evidence store; re-issue the cards with real `evidenceObjectRef` URIs as a new evidence revision (`(sourceId, version, evidenceDigest)` import key; decisions do not carry over).
2. **Unretrieved terms (browser, non-proxied network):** OU "Conditions of use"; the current OULAD ZIP URL + MD5; ASSISTments TestBed `termsofusefordata`; the 2015 and 2017 ASSISTments column dictionaries; DataShop per-dataset terms/citation for datasets 507 and 1198 and the KDD Cup sets (login); CodaLab NeurIPS 2020 "Rules, Terms and Conditions"; Kaggle rules for Eedi 2024 and the Junyi dataset; Dataverse dataset pages (202 bot challenge). Record digests and re-issue cards.
3. **Outreach:** a rights reviewer decides whether to send `authority-outreach/{ou-oulad,wpi-assistments,cmu-pslc-datashop,eedi,riiid-ednet}.md` (DRAFT — NOT SENT; channel types only).
4. **AIVO extraction prerequisites (contract §10, F1–F8):** propensity logging and decision-id outcome binding in learning-svc; `barriers` narrowed to binary in `aivo_ml.policy.dataset`; KT extractor + PII profile + proxy auditor; purpose grant, DPA inventory (district↔tenant mapping) and consent-purpose rollout; count-only dry run for volume estimates before CC-23.
5. **CC-12:** consider `authority-graph-gaps.json` (`tw-moe`, `cn-moe` registered_only) only if Taiwan/China crosswalks are prioritised (CC-26 questions listed there).
6. **CC-23/24:** the first wave in `recommended-acquisition-plan.json` is NOT APPROVED; every fetch must pass `raw_zone_download_blockers` and be ledgered; OULAD ingestion must drop the six denylisted columns.

## 6. Rollback

`rm -rf docs/aivo-model-program/evidence/cc-21/ docs/aivo-model-program/KT_POLICY_DATA_CONTRACT.md` — the mission created only these; no other file, migration, package, test or configuration was touched.

## 7. Remaining blockers

- Every card awaits a two-person human decision (HOLD); no source may be fetched into the raw zone before then.
- Evidence object store BLOCKED_REAL_ENV.
- AIVO-owned extracts blocked on F1–F8 (contract §10) — including the missing propensity column, which makes every current policy row refusable.
- Unretrieved/unreadable terms listed in §3 and `fetch-log.json`.
- Legal questions: whether WPI IRB terms admit commercial research use; whether OU's CC BY 4.0 grant covers commercial ML use and whether the 0-35 age band contains minors; MIT-vs-data ambiguity for XES3G5M; consent basis for minors on every external set.
