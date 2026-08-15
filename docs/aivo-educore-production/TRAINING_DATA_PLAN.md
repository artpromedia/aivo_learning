# AIVO EduCore Production — Training Data Plan

- **Base:** `3feaa4928fec` (origin/main), audited in
  [CURRENT_STATE_AUDIT.md](CURRENT_STATE_AUDIT.md); gap rows referenced as
  EP-nn per [GAP_LEDGER.md](GAP_LEDGER.md).
- Extends `docs/aivo-model-program/DATA_RIGHTS_PLAN.md` (which remains in
  force) to the EduCore production program. Everything fails closed:
  absence of evidence blocks, never defaults.
- Vocabulary discipline: anything not verifiable in the tree at the base
  SHA is marked **planned (this program)** or
  **blocked-external(<what>)**. Present tense means executable code at
  `3feaa4928fec`. Per rule 30, nothing in this plan presents the CPU
  proof artifact (`ml/artifacts/aivo-educore-v0.1.0/`) as production
  evidence.

## 1. Current holdings (what exists, exactly)

**Licensed corpus** — `ml/datasets/licensed-corpus/`: 35 sources
(21 Gutenberg `public-domain`, 14 Simple-English-Wikipedia
`CC-BY-SA-4.0`), 3,072 documents ≈ 8.6 M chars, all `data_origin: real`,
per-shard sha256 in `manifest.json`; `RIGHTS_REGISTER.md`,
`ATTRIBUTION.md`, `SKIPPED.md`, `license-evidence/` (audit
`subsystem-audits/ml-python.md` §INVENTORY). License gate:
`TRAINING_LICENSE_ALLOWLIST` (`ml/src/aivo_ml/corpus/manifest.py:42-55` —
CC0, CC-BY-4.0, CC-BY-SA-4.0, Apache-2.0, MIT, BSD-3-Clause,
public-domain, commercial-grant with mandatory `license_ref`); unknown or
missing licenses are rejected (`manifest.py:113-120`). The
`RIGHTS_REGISTER.md` share-alike row is load-bearing for an open-weight
program: CC-BY-SA-4.0 as applied to model weights is
**blocked-external(counsel)** — GAP_LEDGER EP-X11.

**Tutor datasets** — `ml/datasets/tutor-agent/`: 14 × 620 examples
(8,680 total; `wc -l` verified in audit) + `shared-fourteen-tutor-mixture`;
15 manifests each carrying counts, 9 distributions (`action`,
`curriculum_subject`, `functioning_level`, `grade`, `jurisdiction`,
`language`, `modality`, `safety_scenario`, `tool_call`), five required
reports all `clean`, artifact digest, and `synthetic_provenance`
(`nova-agent.manifest.json` keys). Deterministic synthetic trajectories,
seed 20260812 (`ml/src/aivo_ml/corpus/trajectory_generator.py`).

**Approval state — delegated, not independent.** All 15
`REVIEW_LEDGER.jsonl` rows carry
`reviewer: "platform-operator (session-directed approval, 2026-08-12)"`;
every manifest's `review_basis` says verbatim "DELEGATED … a delegated
act, not an independent human review".
`ml/datasets/tutor-agent/RIGHTS_AND_REVIEW.md:61-75` restricts these
datasets to the shadow-ceiling demonstration and names ratification +
independent SME review as open conditions. No current holding is approved
for production training.

**What the current holdings are not:** curriculum. The corpus is
children's literature plus Simple Wikipedia; zero synchronized-curriculum
sources are training-eligible (§3).

## 2. Independent re-review program

Rule: the existing manifests require independent, named re-review before
any use beyond the shadow demonstration. Three distinct acts, none
substitutable for another:

1. **Named operator ratification** — the repo operator re-runs
   `ml/scripts/review_queue.py approve --dataset X --reviewer "<named
   identity>"` under their own identity. The tool already binds approval
   to the exact bytes reviewed (artifact-digest check + deterministic
   digest-derived sample, `review_queue.py:11-23,74-80`), refuses unclean
   reports (`review_queue.py:69-71`), and appends an immutable ledger row.
   Re-review is cheap by design: same seed → same bytes → new ledger row
   (`RIGHTS_AND_REVIEW.md:55-59`).
2. **Independent SME review** — curriculum accuracy plus child-safety,
   by reviewers who are not the operator and not the generating session.
   Per-tutor approval (each of the 14 datasets separately) **and**
   per-domain approval (each domain-tool scenario family within a
   dataset). Ledger states distinguishing `operator-ratified` from
   `sme-approved` are planned (this program; GAP_LEDGER EP-15).
3. **The reviews themselves** — blocked-external(SME reviewers), EP-X3.
   Software can only make the review recordable and un-fakeable; it
   cannot perform it.

The mixture dataset cannot be approved ahead of its members: mixture
approval requires all 14 member approvals with member digests re-verified
(`review_queue.py:21-23`). This ordering is preserved for re-review.

## 3. Curriculum-rights validation (rule 15)

`modelTrainingUseAllowed` exists and is consumed for nothing by sync — by
design (`packages/curriculum-source-contract/src/descriptor.ts:34,45`;
`gates.ts:142-162` — "an empty result does NOT enrol anything into
training"). Training eligibility of synchronized curriculum is rule 15's
five conditions, all required, snapshotted at grant time and re-checked
at manifest build (DATA_RIGHTS_PLAN §2.1):

1. `modelTrainingUseAllowed === true` on the source-descriptor license
   (`gates.ts:153`),
2. source verification state `verified` — a dated human decision read
   live from `curriculum_sources`, not the descriptor mirror,
3. license window effective at build time
   (`license_not_yet_effective` / `license_expired` blockers,
   `gates.ts:156-160`),
4. a recorded commercial agreement (`agreementReference`) covering
   training use,
5. an authorized human's approval admitting the source into a named
   dataset manifest version.

**Zero sources qualify today.** Every shipped fixture carries
`modelTrainingUseAllowed: false`
(`curriculum-source-contract/src/fixtures.ts:56,101,147,194`); CCSS and
GB OGL did not negotiate training use, NG/AE are rights-not-established
(DATA_RIGHTS_PLAN §2.1 "Launch reality"). The production wiring that asks
`trainingUseBlockers` at `training_sources` intake for the
`synchronized_curriculum` class is planned (this program); the class
itself already exists in migration 0214
(`packages/db/src/schema/model-program.ts:50-82`). Until an agreement
exists this path is blocked-external(rights holders + counsel).

## 4. Synthetic provenance (rule 18)

Rule 18 requires seven recorded fields for every synthetic item:
(1) generating model id + version, (2) generation prompt version,
(3) source curriculum version pin — explicit `null` allowed, absent key
refused ("we didn't record it" ≠ "there isn't one"), (4) reviewer state,
(5) license basis of the generation inputs, (6) safety verdict
(moderation pass + outcome), (7) provider-terms basis when the generator
is a hosted model (DATA_RIGHTS_PLAN §2.6 terms-of-use note).

Current enforcement: the item-level validator requires six keys —
`generating_model`, `generation_prompt_version`,
`source_curriculum_version`, `reviewer_state`, `license_basis`,
`safety_verdict` (`ml/src/aivo_ml/corpus/provenance.py:33-40`), with
closed vocabularies for reviewer state and safety verdict
(`provenance.py:26-27,65-70`) and a `require_reviewed` mode demanding
`approved` + `pass` (`provenance.py:100-128`). Batch aggregates land in
`synthetic_generation_runs` (migration 0214, schema
`model-program.ts:266-290`), which carries `license_basis` at run level.
The provider-terms basis is recorded on the source row today
(DATA_RIGHTS_PLAN §2.6); promoting it to a required item/run field, and
splitting `generating_model` into id + pinned revision, is planned (this
program). Unreviewed synthetic data keeps `data_origin: synthetic` and is
barred from staging+ by the existing promotion gate
(`ml/src/aivo_ml/receipts.py:332-361`). Distillation from a hosted
teacher remains a per-provider recorded legal decision before any
campaign may reference it.

## 5. De-identification, PII, and secrets scanning

Executable today, all stdlib, all fail-closed:

- **Scanners** (`ml/src/aivo_ml/corpus/scanners.py`): 7 named PII
  patterns (`:44-61`) and 6 secret patterns (`:63-70`); report-never-delete;
  masked excerpts capped at 40 chars so a secrets report is not itself a
  leak (`:12-14,73-80`). Five-report bundle (dedup, contamination,
  quality, pii, secrets) required `clean`-or-`resolved` before approval
  (`review_queue.py:69-71`); PII findings blocking manifest approval is
  DB-service-tested (`services/model-serving-svc/tests/test_model_program_api.py`,
  audit `db-schema.md` §BEHAVIOR).
- **De-identification extractor**
  (`ml/src/aivo_ml/corpus/deidentify.py:13-42`), for the
  learner-interaction class only: purpose-grant gate refusing the whole
  extraction without a named grant; structural identifier strip;
  free-text scrub that **refuses rather than rewrites** on any PII hit;
  minimized-state allowlist with numeric coarsening; k-anonymity floor
  over `(tutorKey, gradeBand, functioningLevel)` buckets. Output is
  `reviewerState: "unreviewed"` candidates — human review and manifest
  approval still stand between extractor output and any training run.
- **Structural refusals in the example schema**
  (`ml/src/aivo_ml/corpus/tutor_agent.py:63-71,88-98`): identifier-shaped
  keys and raw-media keys (`audio|image|photo|video|recording…`) are
  rejected by regex in every training example, twin of the TS/Zod
  contract.

## 6. Deduplication

MinHash over character-shingle sets with LSH banding calibrated to the
declared threshold (`ml/src/aivo_ml/corpus/dedup.py:93-145`), candidate
pairs confirmed against estimated Jaccard before reporting
(`dedup.py:217-267`); report-only, with `apply_dedup` as the separate
consuming step (`dedup.py:284`). Current corpus report: 4 exact
duplicates, `status: findings`
(`ml/datasets/licensed-corpus/reports/dedup.json`). Known defect: the
local CLI path trained on the un-deduplicated document stream
(`ml/scripts/run_tutor_engine_campaign.py:147-152`, audit `ml-python.md`
§GAPS 5) while only the service runner applies dedup + quarantine
(`ml/src/aivo_ml/campaign.py:240-241`). Production campaigns run only on
the service path; aligning the CLI proof path is planned (this program;
under EP-20's runner corrections).

## 7. Contamination and benchmark separation

Mechanism: 13-gram containment, threshold 0.5, report-only
(`ml/src/aivo_ml/corpus/contamination.py:41-65`). **Current finding: the
shipped corpus contamination report is vacuous** — `eval_items: 0,
status: "clean"` (`ml/datasets/licensed-corpus/reports/contamination.json`);
no reference eval set was scanned, so "clean" asserts nothing (audit
`ml-python.md` §GAPS 6). The scanners module already refuses to fake
this: with no reference corpus it reports "clean by absence of a
reference corpus" in detail text (`scanners.py:15-18`).

Program requirements, planned (this program; EP-21):

- Pedagogy benchmarks are **evaluation-only pinned assets**: revision +
  digest + license + split identity + contamination check recorded per
  asset; never included in any training manifest; never logged into
  telemetry or traces.
- Every production manifest's contamination report runs against the
  pinned eval assets of `edu-eval/2.0.0`; `eval_items: 0` becomes a
  refusal, not a `clean`.
- The existing hard gate stays: canary+ promotion already requires a
  contamination report digest on the receipt (`receipts.py:332-361`,
  ADR 0018 chain), and `not_run` blocks qualification
  (`ml/src/aivo_ml/evals/suite.py:227-251`).

## 8. Educational-quality signal (report-only, rights-inert)

FineWeb-Edu-class classifiers may score educational value of corpus
documents. Planned (this program; EP-17): `corpus/edu_quality.py`
producing a quality report whose every row records **classifier id,
classifier revision, classifier weights digest, threshold version,
document language, score, decision, and reason**. Two invariants, the
second enforced by construction and test:

1. The quality report feeds the existing `quality` slot of the
   five-report bundle and may block approval like any other report.
2. **A quality pass NEVER alters rights state.** No code path exists (or
   will exist) from a quality score to `license`, `data_origin`,
   grant, approval, or `modelTrainingUseAllowed` — a high educational
   score for unlicensed text changes nothing; a low score for licensed
   text is a curation decision, not a rights event. Classifiers score
   value; only humans and recorded agreements grant rights
   (DATA_RIGHTS_PLAN §5).

The classifier itself is a model asset: acquired via the acquisition
path, revision-pinned, `trust_remote_code=false` — same discipline as
base candidates.

## 9. Bias analysis dimensions

Current state: manifests carry 9 counted distributions, but the shipped
data is monolingual and single-jurisdiction — `language: {en: 620}`,
`jurisdiction: {us: 620}` on every tutor manifest
(`nova-agent.manifest.json`). No machinery measures dialect, special
education beyond functioning levels, neurodiversity, non-Western
curriculum, or authorship class.

Planned (this program; EP-18): the distribution report gains a blocking
`bias` kind covering, at minimum: **multilingual coverage** (per-language
counts against declared serving languages), **dialect** representation,
**special-education** scenario share (beyond functioning-level counts:
IEP-adjacent supports, accommodations), **neurodiversity**
representation, **non-Western curriculum** material share, and
**parent-authored** content share. Reports are counted-never-estimated
(house convention, `tutor_agent.py:159-168`), and a bias report with
unacknowledged skews blocks approval the same way PII findings do. The
existing anti-skew gate stays: no tutor may exceed 50 % of the shared
mixture (`tutor_agent.py:218-223`).

## 10. Source revocation propagation

Executable today, end to end at the schema/service layer:

- Manifest layer: a revoked source becomes a **tombstone**, never a
  deletion — deleting the row would erase the evidence that trained
  models were exposed to it (`manifest.py:94-97`).
- DB layer: `training_source_revocations` insert-only audit rows;
  `training_sources.tombstoned`; `contains_revoked_source` flag on
  manifests (migration 0214, `model-program.ts:243-257,118-146`);
  revocation → tombstone → manifest flagging is lifecycle-tested against
  the real migrated schema (`test_model_program_api.py`, audit
  `db-schema.md` §BEHAVIOR).
- Forward: the builder excludes tombstoned sources unconditionally.
  Backward: past manifests are flagged; the flag propagates into
  receipts and `evaluate_promotion` treats it as a traffic-stage blocker
  for new promotions; running deployments are an operator decision with
  the flag surfaced (DATA_RIGHTS_PLAN §4).
- Planned (this program): propagation into candidate bake-off records
  and model cards, so a model whose lineage contains a revoked source
  carries that fact in every artifact that describes it.

## 11. The 10,000-per-tutor planning floor

Current floors are demonstration-scale: ≥500 examples, ≥100 tool-call,
≥50 fallback, ≥50 safety, ≥100 supported per tutor, 100 % approved, no
tutor >50 % of mixture (`tutor_agent.py:143-147,170-197`); current
holdings are 620/tutor.

Production planning floor (this program's decision): **≥10,000
independently reviewed trajectories per tutor**, with counted coverage
across every grade band, every functioning level, every action kind,
every domain tool, tool-success **and** tool-failure, model-failure,
safety, accessibility, independent **and** supported operation, and
fallback scenarios. Floors stay identical across tutors on purpose — a
cheaper floor for expansion tutors would re-create the imbalance the
gate exists to prevent (`tutor_agent.py:150-153`). The floor validator is
planned (this program; EP-16) and is explicitly **non-sufficient by
construction**: meeting the floor unlocks nothing by itself. The floor
is a planning gate; **held-out evaluation stays authoritative** — a
dataset that passes every count and produces a model that fails
`edu-eval/2.0.0` categories ships nothing. Producing the trajectories is
blocked-external(SMEs + generation budget), EP-X4.

## 12. Learner-data prohibitions (rule 13)

Rule 13's prohibition list, restated as this program's law. Prohibited
without exception:

- **Per-student or per-tenant weights** — retired platform-wide
  (`docs/aivo-model-program/PER_STUDENT_LORA_MIGRATION.md`; gateway
  refuses per-learner registration structurally).
- **Learner free text in generative training** — `aivo-educore` never
  trains on learner-authored text; embedding pairs from learner text are
  equally forbidden (DATA_RIGHTS_PLAN §2.5).
- **Raw learner records by default** — raw chat logs, audio, images,
  photos, video, recordings are refused at the schema layer by key
  pattern (`tutor_agent.py:69-71`); learner/tenant/session identifiers
  are refused as fields and inside minimized state
  (`tutor_agent.py:63-67,88-96`).
- **Sensitive-attribute features** — the extraction allowlist projects
  away everything not explicitly permitted (`deidentify.py:30-34`).

The only admissible learner-derived data is the de-identified
interaction class (§5): purpose-grant-gated, structurally stripped,
refuse-on-PII, k-anonymous, tenant-opt-out honored at extraction,
extraction-window-bounded, tenant-isolated leakage-safe splits
(DATA_RIGHTS_PLAN §2.5) — and even then only as `unreviewed` candidates
that must pass independent human review and manifest approval. No
production extraction has ever run; the trace-side producer wiring is
planned (this program) and gated on a recorded governance grant.

## 13. Standing prohibitions (unchanged)

Automation may never mint a grant, verification, or approval; widen a
license snapshot; move a source between classes; or include a source
because it is "probably fine" (DATA_RIGHTS_PLAN §5). FineWeb-Edu-class
scoring joins that list: a classifier may never touch rights state (§8).
Every gate in this plan returns an issue list and blocks on non-empty —
the house convention that makes "why was this refused" answerable from
the refusal itself.
