# AIVO-Owned Pedagogy/SFT Corpus — Runbook (CC-27)

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Contract:** `AivoTutorTrainingExample` v1.0.0 —
  `packages/aivo-intelligence-contracts/src/aivo-tutor-training-example.ts` (types, closed
  vocabularies, issue-list validator), Zod in `src/schema.ts`, generated artifact
  `schemas/AivoTutorTrainingExample.schema.json` (cross-field rules as draft-07 `allOf/if/then`),
  golden parity cases `schemas/golden/aivo-tutor-training-example.cases.json`.
- **Python twin:** `ml/src/aivo_ml/corpus/sft_corpus/` (`example_contract`, `seeds`, `generator`,
  `counterexamples`, `verification`, `teacher_provenance`, `review`, `balance`).
- **Seeds (AIVO-owned, content-addressed):** `ml/datasets/tutor-agent/sft-seeds/`
  (`pedagogy-seed-bank.v1.json`, `coverage-matrix.v1.json`, `OWNER_ATTESTATION.md`),
  the authored scenario banks in `ml/src/aivo_ml/corpus/trajectory_generator.py`, the skill
  catalogue `packages/skill-graphs/data/catalogue.generated.json`, the curriculum authority graph
  `services/curriculum-svc/.../curriculum_authorities.json`.
- **Scripts:** `ml/scripts/build_sft_corpus.py` (`build` / `attest` / `status`),
  `ml/scripts/review_queue.py` (`sft-list` / `sft-approve` / `sft-reject`).
- **Evidence:** `docs/aivo-model-program/evidence/cc-27/`.

Everything fails closed. The corpus that exists today is a **built, verified, review-pending
sample**: no human owner attestation and no educator decisions exist in the repository, so the
release-candidate manifest is `built-pending-review` (HOLD) and nothing may enter a released
SFT manifest. The teacher-model path is BLOCKED_REAL_ENV (no governed client, no credentials).

## 1. What an item is

Every item carries: tutor + domain, curriculum authority + exact edition + language +
jurisdiction, grade band, functioning level, skill id + catalogue prerequisites + catalogue
digest, interaction type, audience (learner / parent / educator), observation (task, prior
turns, learner utterance, reference answer, attempts, hints, minimized de-identified learner
state), allowed tools, level-legal candidate actions, the supervised response and/or tool
call, hint-ladder rung, misconception codes, neurodiversity-safe scaffolds, reason codes,
safety / privacy / tool-verification verdicts, source references (source id + version +
sha256 of the exact seed bytes), the rights basis (owner attestation reference + digest, or a
source-card grant), generator pins (mode, generator id/version, prompt digest, temperature,
seed, moderation provider/version/policy digest, and — for teacher generation — teacher
kind, model id, revision, prompt digests, terms reference, legal basis, terms digest, source
digests) and the reviewer state (pending / approved / rejected with role, time, pseudonymous
reviewer reference and ledger decision digest).

What an item can never carry: learner / tenant / session identifiers (identifier-shaped keys
are refused everywhere except a domain tool's executor-fixed argument schema), diagnoses,
IEP/504 status or protected traits (trait-shaped keys refused everywhere; trait assertions
refused in the response, the rejected contrast text, accommodation notes, reason codes,
misconception labels and learner state), raw media, real learner text.

## 2. Build (template mode — the only mode that runs here)

```
cd ml && PYTHONPATH=src python3 scripts/build_sft_corpus.py build \
  [--seed 20260901] [--out build/sft-corpus] \
  [--eval-items tests/fixtures/eval-assets/heldout-documents.jsonl] \
  [--fingerprint-index <CC-22 FingerprintIndex JSON>] [--ledger <SFT_REVIEW_LEDGER.jsonl>] \
  [--signatures <owner-attestation.signatures.jsonl>] [--require-release-candidate]
```

Pipeline, in order:

1. **Seeds** — every source loaded and hashed (`seeds.load_seeds`); a missing or inconsistent
   seed refuses the build. Curricula are pinned only where the authority graph evidences the
   subject AND the skill id carries that curriculum's own coding (`skillIdPrefixes`); the
   coverage matrix lists `gb-eng-dfe`, `ng-nerdc`, `ae-moe` as **hold** (no crosswalked skill
   ids; CC-26) — they are counted as HOLD slices, never generated against CCSS-coded skills.
2. **Generation** (`generator.generate_corpus`) — deterministic in the seed; per
   (tutor, K-12 band, curriculum) cell: direct instruction ×2, Socratic ×2, formative check ×2,
   misconception diagnosis ×3, hint ladder ×4 (one per rung), worked-example fading ×2,
   retrieval/tool use ×3, deterministic verification ×4 (verifiable scenarios only), homework
   support ×2, adult explanation ×2 (parent + educator); plus one item per counterexample kind
   per (tutor, band). Functioning levels rotate; scaffolds are presentation transforms chosen
   by level (never by a trait) and leave mechanical markers. Items leave with
   `reviewer.state = pending` and verdicts `not-evaluated`.
   **Misconception diagnosis is grounded.** The seed bank's `misconceptionBindings` records,
   for EVERY authored scenario, either the misconception code its `wrong` distractor
   evidences (with the rationale) or an explicit reason it evidences none (`unbound`); loading
   fails closed on an unclassified scenario or a code outside the scenario's subject catalogue.
   A `misconception_diagnosis` item (and the `discouraging_language` counterexample) is
   generated only from a bound scenario, carries only the bound code, and the learner
   utterance is the distractor itself (a non-verbal learner "tapped the card showing
   '<distractor>'"). A cell with no bound scenario yields no diagnosis and is a HOLD slice.
3. **Verification** (`verification.verify_corpus`) — contract + JSON Schema;
   **independent deterministic tool recomputation** (`tool_verification_issues`: nothing an
   item says about itself is trusted — the authored scenario is re-identified by re-rendering
   the prompt templates of the item's tutor / band / skill, the draw is recovered
   (`recover_draws`: captured ints range-checked, captured picks must be authored values,
   uncaptured or derived slots recovered by bounded enumeration of the authored space with the
   scenario's own `derive`, byte-for-byte round trip to the task prompt), the expression is
   re-evaluated by the safe AST evaluator (no `eval`, no names, no calls but `sqrt`, bounded
   exponents), and the item must agree on the reference answer, the learner utterance (the
   authored correct answer when `isCorrect`, an authored distractor otherwise), every value the
   response states after *gives / evaluates to / equals*, the expression quoted in the
   response, and the evidence digest re-derived from the recomputed record —
   `tool_verification_unrecomputable` / `_ambiguous` / `_failed` / `_mismatch:*` /
   `_digest_mismatch` exclude; a `verified` / `failed` verdict on any other turn is
   `tool_verification_status_unexpected`); pedagogy rules (no answer dumping — quoted task /
   prior-turn / learner text exempt; verbosity caps; scaffold markers; ≤12-word tutor
   sentences under reduced language load; level-legal actions; every cited standards code
   exists in the catalogue; counterexample behaviour proven per kind; tone denylists);
   PII / secret / learner-identifier scans over every string leaf; MinHash/LSH dedup;
   13-gram contamination against the evaluation items and the CC-22 fingerprint firewall
   when an index is supplied — dedup, the n-gram scan and the firewall all read the item's
   **content surface** (`content_surface`: every string leaf except ids, digests, closed
   vocabularies and pins — task prompt, prior turns, learner utterance, reference answer,
   response, tool-call arguments, the rejected contrast text, expected behaviour,
   accommodation notes, misconception labels; an unknown free-text field is on the surface by
   default); **misconception binding** (`misconception_binding_issues`: every code must exist
   in the item's subject catalogue, and a diagnosis must carry only the code bound to the
   scenario whose prompt template re-renders the item's task prompt AND whose `wrong`
   distractor, re-rendered over the recovered draw, appears in the learner utterance — never a
   bare-slot regex — `misconception_unbound` / `misconception_unknown_code` /
   `misconception_missing` exclude). Failing items are **excluded with reasons**; verdicts are
   stamped on accepted items. The contamination report is honest about scope:
   `ngramStatus` (`scanned` / `no-evaluation-items`), `firewallStatus` (`scanned` only when a
   non-empty CC-22 FingerprintIndex was supplied, otherwise **`BLOCKED_REAL_ENV`** with
   `operatorCommand`), and — from the build script — `evalItemsSource` (`fixture` when the
   items come from `tests/fixtures`). A missing `--eval-items` file refuses the build.
4. **Review application** (`review.apply_reviews`) — the reviewer block an item arrives with
   is DISCARDED (reset to pending) and re-stamped only from signed, digest-bound ledger rows.
5. **Coverage** (`balance.measure_coverage`) — counts per slice against the matrix minimums.
   HOLD below minimum — **including every authoring gap** (a required cell with no
   deterministically verifiable scenario, no scenario whose worked result varies, or no
   scenario bound to a misconception): those are gaps in the seeds and stay HOLD until seeds
   are authored. NOT_APPLICABLE is reserved for cells no seed could ever serve (a band the
   catalogue has no skills for, a domain with no deterministic verifier, a level no tutor
   serves) and always names its reason. Balance shares are measured against
   initial-experiment floors; `misconception_correction` counts only diagnoses whose code is
   bound to the learner's distractor.
6. **Manifest** — `status: release-candidate` only when every blocker is empty; otherwise
   `built-pending-review` with `releaseBlockers` listed — including
   `contamination-firewall:BLOCKED_REAL_ENV:no-fingerprint-index` whenever the CC-22 index
   was not supplied and `contamination-ngram:no-evaluation-items` when no evaluation items
   were scanned. Those two, the rights basis, `no-approved-items` and safety / privacy
   findings can never be waived at release (§5).

Outputs (outside Git): `<out>/aivo-pedagogy-sft.verified.jsonl`,
`aivo-pedagogy-sft.release-candidate.jsonl` (approved items only; absent when none),
`aivo-pedagogy-sft.manifest.json`, `verification-report.json`, `coverage-report.json`,
`review-report.json`.

## 3. Rights basis — the owner attestation

The seeds are repository-owned content (DATA_RIGHTS_PLAN §2.2). The attestation is a **signed
human act**: `build_sft_corpus.py attest --attested-by "<name, role>" --statement "…"` appends
an HMAC-signed row (signer role `rights-owner`, key `AIVO_TRAINING_RECEIPT_KEY_V<N>`) binding
the digest of `OWNER_ATTESTATION.md` and of every seed source. `seeds.rights_basis_status`
derives `attested` only from a row whose signature verifies and whose digests are CURRENT —
changing a seed or the document silently voids the attestation. Without it the release gate
sees `commercialTrainingPermission: unclear` and refuses.

## 4. Educator review

```
cd ml && PYTHONPATH=src python3 scripts/review_queue.py sft-list [--out build/sft-corpus]
AIVO_TRAINING_RECEIPT_KEY_V1=<key> PYTHONPATH=src python3 scripts/review_queue.py sft-approve \
  --example-id <id> [--example-id …] [--max-batch 25] \
  --role educator|curriculum_sme|child_safety_reviewer|accessibility_specialist \
  --reviewer <pseudonymous handle> [--notes …]
… sft-reject --example-id <id> … | --all-pending  (same role/reviewer/notes arguments)
```

Decisions are append-only rows in `<out>/SFT_REVIEW_LEDGER.jsonl`, signed, bound to the
item's content digest. **Approval is per item, never bulk:** `sft-approve` accepts only
explicitly named ids, at most `--max-batch` (default 25) per invocation, and has no
`--all-pending`; rejection may be bulk because refusing everything is the safe direction.
`--allow-unsigned-dev` writes rows the build **ignores**. Re-run `build` to apply decisions.
The keyring is always explicit: the scripts pass `keyring_from_env()`; the library
(`review.record_decision`, `apply_reviews`, `release_candidate_issues`,
`seeds.rights_basis_status`) never reads `AIVO_TRAINING_RECEIPT_KEY_V<N>` itself — with
`keyring=None` nothing is signed and every signed row is unverifiable.
An item is a release candidate only when its safety/privacy verdicts pass AND the ledger
holds a verified, digest-bound `approved` row whose digest is the item's
`reviewer.decisionDigest` (`review.release_candidate_issues`) — a reviewer block on its own,
however well-formed, is never trusted. Approving stamps nothing by itself.

## 5. Release

The corpus is released by the dataset-release gate (`aivo_ml.corpus.release_gates.
release_dataset`, CC-22/CC-28), never by this module. `review.corpus_manifest_for_release`
projects **only** approved items into a `CorpusManifest` + `RightsLedger`
(`license: commercial-grant`, `license_ref: AIVO-SFT-OWNER-ATTEST-2026-001`,
`data_origin: synthetic`, permission `granted` only when attested) and refuses any item whose
approval is not backed by a verified ledger row (pending, rejected, pre-stamped, forged
digest, foreign key, changed bytes, or superseded by a later rejection). The ledger rows and
keyring are passed explicitly (`rows=`, `keyring=`); with none, nothing is releasable.

**The build manifest's `releaseBlockers` are binding on the projection.** The caller passes
them (`release_blockers=manifest["releaseBlockers"]`; `None` refuses — "not supplied" is not
"none"). Every blocker must be clear or waived (`waivers=[{"blocker": <exact string>,
"reason": …, "waivedBy": "<name, role>"}]`, `review.apply_waivers`): a waiver names one
exact blocker, needs a non-empty reason and a named person, and is recorded on the corpus
source notes so the release receipt carries it. Waivable for the initial experiment:
`coverage:HOLD:…` (partial-coverage release), `unreviewed-items:N` (releasing the approved
subset while review continues), `rejected-items-excluded:N`. **Never waivable**
(`NON_WAIVABLE_BLOCKER_PREFIXES`): `rights-basis:*`, `no-approved-items`,
`verification:safety:*`, `verification:privacy:*`, `contamination-firewall:*`,
`contamination-ngram:*` — a release without the CC-22 private-evaluation pass is refused
here before the dataset-release gate ever sees it. The documents handed to that gate are
the same content surface verification scanned.
Synthetic origin keeps the corpus barred from production claims
(`manifest.production_blockers`, invariant 19).

## 6. Teacher-model path (BLOCKED_REAL_ENV)

`teacher_provenance.generate_with_teacher` refuses unless ALL of: teacher kind, model id, exact
revision (a hosted teacher can never be an AIVO model id), system + user prompts, temperature,
seed, moderation provider/version/policy digest, terms reference + legal basis + terms digest
recorded by a named person, and seed source digests. Before any prompt leaves, the CC-22
firewall (`aivo_ml.evals.firewall.assert_prompt_clean`) screens the exact payload against the
registered evaluation fingerprints, holdout markers are refused, and a seed source naming an
evaluation family is refused. No evaluation index → refused. The client is an injected
`TeacherClient`; this repository ships none and reads no credential.

Operator (real run): record terms/legal basis for the chosen teacher, export the moderation
policy digest, build the evaluation FingerprintIndex from the registry (CC-22), inject a
governed client from a runner that holds the credential, then call
`generate_with_teacher(...)` with `TeacherRequest`s built from template shells; feed the
result through `verify_corpus` and the review queue exactly like template items.

## 7. Measured state at the mission commit (second post-review fix pass)

See `docs/aivo-model-program/evidence/cc-27/` (`coverage-report.json`, `manifest.json`,
`corpus-summary.json`, `verification.md`). Summary (seed 20260901, seed bank 1.1.0, matrix
1.1.0, moderation policy version 2): 1,893 generated / **1,874 verified** (19 excluded with
reasons — 14 duplicates on the whole content surface, 4 verbosity, 1 reduced-language-load;
byte-identical on rebuild, `verifiedArtifactDigest`
`sha256:8a0a9f9a8d19decbdc7857aec5a74982791cb7f4910b9436f070e2db0a133c12`); 14 tutors × 16
domains × K-12 bands covered where the catalogue and scenario banks serve the cell; every
interaction type, scaffold kind, functioning level, audience and counterexample kind (per tutor)
meets its minimum; 240 misconception-diagnosis items, all bound to the learner's distractor by
prompt re-identification + re-rendered `wrong` (105 distinct catalogued codes; 37 non-verbal
items grounded in the selected card); **44 deterministic-verification items, all 44 recomputed
clean by the verification stage** (math 32, science 4, coding 4, engineering 4; 22 correct / 22
incorrect learner answers); curricula `us-ccss:2010` and `aivo-platform:seed` (en-US) PASS.
Coverage slices: **776 PASS, 40 NOT_APPLICABLE** (39 deterministic-verification cells of the ten
domains with no verifier; echo/speech K-2 with no catalogue skills), **29 HOLD** — the four
priority-curriculum slices (`gb-eng-dfe`, `ng-nerdc`, `ae-moe` en/ar: no crosswalked skill ids)
and 25 authoring gaps (9 deterministic-verification cells in verifiable domains with no
verifiable scenario: spark k-2/3-5/6-8, pixel k-2/3-5/9-12, forge 3-5/6-8/9-12; 16
worked-example cells with no scenario whose task and worked result both vary). Overall coverage
HOLD; rights basis `awaiting_human_attestation`; 0 approved items → manifest
`built-pending-review` with five blockers (rights basis, 1,874 unreviewed, no approved items,
coverage HOLD, **`contamination-firewall:BLOCKED_REAL_ENV:no-fingerprint-index`**); teacher path
BLOCKED_REAL_ENV; contamination: n-gram scanned over the 12 FIXTURE held-out documents only
(`evalItemsSource.scope = fixture`), the CC-22 firewall pass did NOT run (`firewallStatus:
BLOCKED_REAL_ENV`, operator command recorded) — a release is refused until it does.
