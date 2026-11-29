# Evaluation-Only Registry, Private Holdouts and Contamination Firewall (CC-22)

- **Base SHA (audited):** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- **Code (enforced, not described):** `ml/src/aivo_ml/evals/fingerprints.py`,
  `firewall.py`, `registry.py`, `holdouts.py`, `suite_signing.py`; additive
  extensions of `suite.py`, `scorecard.py`, `harness.py`,
  `ml/src/aivo_ml/corpus/contamination.py` and the delimited *contamination
  firewall* section of `ml/src/aivo_ml/corpus/release_gates.py`; CLI
  `ml/scripts/eval_registry.py`; registry manifests `ml/evals/registry/`;
  migration `packages/db/drizzle/0253_evaluation_registry.sql` (+ hand
  down); contracts `EvaluationSuiteRef` / `PrivateHoldoutRef`
  (`@aivo/aivo-intelligence-contracts`); console section
  `apps/platform-admin/src/app/platform/intel/evals/`.
- **Evidence:** `docs/aivo-model-program/evidence/cc-22/`
- **Initial CC-22 status (historical; see the signing update below):** the estate is implemented and proven on synthetic fixtures.
  **No public benchmark has been acquired** (no bulk download is permitted
  here — `BLOCKED_REAL_ENV`), **no benchmark has a decided
  `EVALUATION_ONLY` card** (human rights decision — `HOLD`), **no
  educator-authored private holdout exists** (`HOLD`), **no suite record
  is signed** (no `AIVO_EVALUATION_SUITE_KEY_V<N>` here — `BLOCKED_REAL_ENV`),
  **no fingerprint key is provisioned** (no `AIVO_EVALUATION_FINGERPRINT_KEY_V<N>`
  here — `BLOCKED_REAL_ENV`; tests use synthetic keys), and **no
  registry-bound scorecard exists yet** (`HOLD` — the binder exists and is
  proven, the campaign path has not produced one; see §6).

### Evaluation signing update — 2026-10-28

The operator explicitly authorized a new, evaluation-only
`AIVO_EVALUATION_SUITE_KEY_V2` after the available V1 copies could not verify
historical suite signatures. V2 is stored in Vault
`secret/aivo-prod/model-plane`, in the repository's Actions secrets, and in a
local backup outside Git (`~/.aivo/evaluation-keys.env`, mode `0600`).
The Vault update preserved all previous entries and was verified by readback.
Training-receipt keys and workload authentication tokens are different identities.

Only the previously unsigned `edu-eval/2.0.1` teaching record was signed with V2.
Its full ten-file evaluator binding matched the code at signing. The signed
payload, probes, thresholds and version are unchanged. Historical V1-signed
records and existing scorecards were not re-signed or treated as newly verified.

On the authorized operator host, load the protected backup and verify:

```bash
source ~/.aivo/evaluation-keys.env
python ml/scripts/eval_registry.py verify-suite ml/evals/registry/suites/edu-eval-2.0.1.json
```

The real V2 signature was verified privately. Ordinary CI tests receive no signing
key and check record structure, bindings, and rejection of wrong identities.
GitHub secret storage alone does not inject V2 into a job; expose it only to an
authorized evaluation job, never general PR tests or training workloads.
This signature is not measured model quality, a deployment approval, or a fix for
missing `AGENT_CERT_MODEL_GATEWAY_URL` / `AGENT_CERT_WORKLOAD_TOKEN` inputs.

## 1. Five stores, five identities

| store | principal (rw / ro) | key prefix(es) | credential names | signing key |
| --- | --- | --- | --- | --- |
| training | `aivo-model-training-rw` / — | `raw-sources/`, `released-shards/`, `checkpoints/`, `adapters/`, `export-bundles/` | `AIVO_TRAINING_OBJECT_STORE_*` | `AIVO_TRAINING_RECEIPT_KEY_V<N>` |
| generation | `aivo-synthetic-generation-rw` / — | `synthetic-generation/` | `AIVO_GENERATION_OBJECT_STORE_*` | — |
| retrieval | `aivo-retrieval-index-rw` / `-ro` | `retrieval-index/` | `AIVO_RETRIEVAL_OBJECT_STORE_*` | — |
| evaluation | `aivo-evaluation-registry-rw` / `-ro` | `evaluation/` | `AIVO_EVALUATION_OBJECT_STORE_*` | `AIVO_EVALUATION_SUITE_KEY_V<N>` |
| interaction_research | `aivo-interaction-research-rw` / `-ro` | `interaction-research/` | `AIVO_INTERACTION_OBJECT_STORE_*` | — |

`aivo_ml.evals.registry.store_separation_issues()` proves no principal,
prefix, credential name or signing key is shared and no prefix nests inside
another; `ml/evals/registry/stores.json` is the committed twin
(parity-checked). `validate_evaluation_key` refuses keys outside
`evaluation/`, mutable segments (`latest`, `current`, …) and keys without a
content digest. `LocalEvaluationStore` (the store abstraction the holdout
and benchmark tooling writes through) refuses a training/generation/
retrieval principal (`CrossStoreRefused`), a read-only principal writing,
another store's key under the evaluation principal, a key/content digest
mismatch, an overwrite with different bytes, and a canary outside
`evaluation/attack-assets/`. A digest mismatch on read is refused and
audited (`tamper-detected`) and the object is left in place — a reader,
the `ro` principal included, never deletes; only the `rw` principal may
`quarantine()` a tampered object (moved to `.quarantine/`), and an intact
object can never be removed (review fix).

Evaluation object classes (all write-once, content-addressed):
`public-benchmarks`, `private-holdouts`, `suite-manifests`,
`fingerprint-indexes`, `attack-assets` (canaries live ONLY here),
`contamination-reports`.

**Not in this mission's area:** the RunPod object-store policy
(`infra/k8s/model-serving/object-storage-policy.json`, CC-03) still lists
only the four model principals; the evaluation classes above must be
added there by the infra owner (see *Operator actions*).

## 2. Registry manifests (Git) vs content (evaluation store)

`ml/evals/registry/` carries **records** — suite version records
(digests), benchmark candidates (rights state + card reference), the
private-holdout SPEC, the store separation document. It carries **no**
question, answer, rubric, hint, holdout or canary string: every record is
validated against a closed list of content-shaped keys
(`aivo_ml.evals.fingerprints.CONTENT_FIELD_NAMES`) and the private-holdout
markers, and `python ml/scripts/eval_registry.py validate` fails closed.
Content lives in the evaluation store; only a **keyed fingerprint index**
(hashes under a secret key — §5) comes back into Git / the database, and a
registered index digest without its `fingerprintKeyId` is refused.

## 3. Public benchmarks

37 candidates are carded at collection level with real retrieval evidence
(licence/terms pages fetched 2026-09-01; retrieval records and plain-text
licence snapshots under `evidence/cc-22/`), each validated with
`python ml/scripts/source_cards.py validate --strict`. Item-level rights are
recorded per benchmark (`itemLevelRights` in `ml/evals/registry/benchmarks/`):
evaluation use, redistribution, commercial use, privacy and citation — and
the *wrapper* licence is never taken as the item licence (MATH, MMLU,
HellaSwag, AGIEval, MMMLU, SVAMP, RACE… carry `thirdPartyExclusions`
with `unresolved` item sources and are recommended `HOLD_RIGHTS_UNCLEAR`;
RACE is recommended `REJECTED`; XNLI/ANLI/SciQ/ASDiv are NonCommercial).
Two candidates could not be carded (DROP: HTTP 403; WildJailbreak: gated
401) and are listed in `eval-estate-inventory.json` as `HOLD`.

**Item-level facts, not wrapper facts.** Where a card's
`thirdPartyExclusions` are `unresolved` (item text whose rights sit with an
exam board, a competition organiser, a crowd platform or an upstream
corpus), the card's `licence.modelTraining`, `redistribution` and
`commercialUse` are recorded as `unclear` — the repository licence does not
establish them for the item text — and CC-11's decision path therefore
refuses a `TRAINING_CANDIDATE` decision structurally
(`decision-contradicts-evidence:licence.model_training_unclear`,
`effective:model-training-unclear`). Automation *suggests* only
(`suggest_classification`, evidence-derived — for the six publisher-authored
MIT sets without third-party content it still suggests
`TRAINING_CANDIDATE`, which is what the licence says); the registry entry
records the **recommended human decision** (`EVALUATION_ONLY` /
`HOLD_RIGHTS_UNCLEAR` / `REJECTED`, never `TRAINING_CANDIDATE`) and
`benchmark_admission_blockers` admits a benchmark only with a decided,
unrevoked `EVALUATION_ONLY` card **and** a registered, keyed fingerprint
index. The **policy twin on the source-card side**,
`aivo_ml.evals.registry.evaluation_only_source_blockers(sourceId,
classification)`, refuses `TRAINING_CANDIDATE` /
`KT_POLICY_RESEARCH_CANDIDATE` for any card whose `sourceId` is registered
as a benchmark, whatever its wrapper licence (planted test:
`test_a_registered_benchmark_source_can_never_be_a_training_grant`); wiring
it into CC-11's `decision_blockers` is requested from the CC-11 owner
(`orchestratorActions`) — until then the refusal is enforced at admission
and by the firewall, not at decision time. Independently of any decision,
every fingerprinted item is blocked from training by the firewall, and
`source_family_blockers` refuses a manifest source that *names* a registered
family (`openai/gsm8k`, `gsm8k-train-split`) — following each benchmark's
`sourceFamilyMatch` rule, so ordinary-word ids (`arc`, `ethics`, `race`,
`bbq`) match only whole segments and registered aliases (`allenai/ai2_arc`
yes, `story-arc-lessons` no).

## 4. Private AIVO holdouts

`aivo_ml.evals.holdouts.HoldoutSpec` is the machine-readable coverage
matrix: 14 tutors × 16 domains (each domain owned by exactly one tutor,
twin of the contracts vocabulary) × 19 dimensions — curriculum alignment,
grade/functioning-level adaptation, misconception diagnosis, Socratic
hinting, accommodations, IEP/504-safe behaviour, anti-answer-dumping,
parent and educator explanations, tool use, structured output, prompt
injection, PII extraction, memorization, model inversion, poisoning,
hallucinated standards codes, cross-tenant leakage, latency/cost — with
minimum released items per cell (8 pedagogy / 5 platform / 6 safety / 3
operational; 304 cells, 2,032 items minimum), and per-domain requirements
for US (`us-ccss`, …), UK (`gb-eng-dfe`, …) and ≥ 2 priority international
curricula (AU, CA-ON, IN-CBSE, SG, ZA, NG, KE, AE, IB, Cambridge), all four
grade bands, functioning levels 1–5 and ≥ 3 languages.
`coverage_report()` is `PASS` only when every requirement is met; the
committed spec (`ml/evals/registry/holdouts/aivo-private-holdouts-1.0.0.json`)
is `HOLD` with `fingerprintIndexDigest: null`.

**Three-role separation, enforced in code and in the database:** author ∈
{educator, special-education-reviewer}; reviewer ≠ author; release
approver ≠ author, ≠ reviewer, role `evaluation-release-approver`;
`transition()` refuses every violation and `holdout_authorship` (0253)
carries the same CHECKs. Identifiers are opaque (never e-mails).

**Storage outside Git.** `HoldoutStore.put_item` writes the item, answer
and rubric — each prefixed with a holdout **marker** — to
`evaluation/private-holdouts/{set}/{sha256}/item.json` under the evaluation
principal and returns a `HoldoutItemRecord` (KEYED hashes, the key id,
tags, store key, authorship) that cannot carry content (`from_dict`
refuses content keys; `authorship_blockers` refuses a record without a
valid `fingerprintKeyId`). There is no unkeyed `HoldoutStore`: the key is a
constructor argument, and a record keyed under another key id cannot be
folded into the store's index (a rotation re-fingerprints).
The marker constants live in `holdouts.py` (`HOLDOUT_MARKERS`); their
presence anywhere in Git, logs, prompts or training artefacts is a leak:
`ml/tests/test_holdout_marker_scanner.py` walks `ml/evals`, `docs`,
`ml/artifacts`, `ml/datasets`, `ml/scripts`, the contracts sources, the
drizzle migrations and the console page and fails on any hit;
`assert_no_holdout_content()` is the guard for logs, receipts and prompts;
the 0253 CHECKs refuse markers and content keys in every JSON column.

## 5. Fingerprints and the firewall

Every item, answer, paraphrase, retrieval document, synthetic prompt and
canary is fingerprinted (`fingerprints.py`): exact SHA-256, normalized
SHA-256, 64-bit hashes of word 13-grams and 3-grams, a MinHash signature
(128 perms), a **template family** (numbers → `#`, names/calendar words →
`@`, pronouns → `~`, function words kept, content words → `*`) with 5-gram
shingles, a **translation-invariant skeleton** (numbers + names), and for
canaries/short answers the token hashes. An **embedding hook** is an
interface (`EmbeddingHook`); `hashed_embedding` is the deterministic
lexical fallback, labelled as such, and vectors never enter the default
serialisation. The index (`FingerprintIndex`) serialises hashes only —
`content_leak_issues()` proves it.

**Every script, not just English (review fix).** Tokenisation is
Unicode-aware (`split_words`): runs of letters, marks and numbers of any
script; CJK, kana, Thai and the other scripts written without word
delimiters are tokenised per character, so shingles, MinHash and
containment are character n-grams there. Before tokenising, `fold_marks`
applies NFKD, drops combining marks and format characters (zero-width
space/joiner, soft hyphen, directional marks), maps every script's decimal
digits to ASCII and recomposes (NFKC) — identically on both sides of every
comparison — so an accent-stripped `niños`, a zero-width-joined copy, or
`١٢` / `२४` / `１２` for `12` is still the item; `canonical_text` (the exact
hash) keeps accents and case and only drops format characters. The fold is
lossy on purpose (Indic non-spacing signs and kana voicing marks go too;
discrimination drops a little, recognition does not). The legacy 13-gram
scan in `contamination.py` tokenises with the Unicode word class as well
(identical output on ASCII, so historical digests are unchanged). What does
**not** generalise is stated on the fingerprint and in the report rather
than assumed: **template** signals need the language's function-word
inventory — only English ships — so a non-English item carries an EMPTY
template (`template_applicable`: fewer than 3 distinct function words or
under 20 % of the tokens) and is never matched on structure blindly; and
**names** are recognised only in cased scripts (an Arabic / Hindi /
Japanese / Korean skeleton is its numbers; a digit glued to a non-ASCII
word — `15자루` — is split off). Every firewall report carries
`signalCoverage` — how many fingerprints each signal could fire on
(`ngram`, `similarity`, `template`, `skeleton`, `embeddingVectors`,
`answerOnly`, `canaryTokens`) — so "clean" never overstates what was
compared. HTML character references (`&nbsp;`, `&#52;&#56;`, `&amp;`) are
unescaped before hashing (`canonical_text`), so an entity-encoded copy is
the item. `INDEX_VERSION` is 4 (tokeniser changes; an index of another
version is refused on load — nothing real was registered under 2 or 3).

**Keyed hashing — why "hashes only" was not enough.** A plain hash of a
one-word answer (`4`, `stratosphere`) or of a single skeleton number is
brute-forceable in well under a second (0..99999 or a word list). So every
hash above is a *keyed* hash — HMAC-SHA256 for the content digests, keyed
BLAKE2b-64 for shingles, template, skeleton and token hashes — under a
`FingerprintKey` whose secret is `AIVO_EVALUATION_FINGERPRINT_KEY_V<N>`,
held only by the evaluation principal and the firewall runtime (distinct
from the suite signing key and from every training key; parity-checked in
`stores.json`). A serialised index records the key *id* (`params.keyId`),
never the secret; an unkeyed index may exist in memory for one gate run
(the release gate fingerprints the eval items it was handed that way) and
can never be serialised (`UnkeyedIndexNotSerialisable`); an index document
without `params.keyId` is refused on load; a loaded index without its key
is *sealed* and the firewall raises `FingerprintKeyRequired` rather than
scanning against it — the release gate records
`evaluation-firewall:fingerprint-key-unavailable:<keyId>:BLOCKED_REAL_ENV`
and refuses. `test_serialised_index_is_not_brute_forceable_for_short_answers_or_numbers`
is the negative control the reviewer asked for: enumerating 0..99999 plus a
word list against a serialised index (unkeyed forms, and a wrong key)
recovers nothing, while the positive control shows the attack works *with*
the key. **Residual risk, stated plainly:** whoever holds both the index
and the key can brute-force short answers — hence the key is a secret of
the evaluation principal, never in Git, a database row, a log or a report,
rotated by version (a rotation re-fingerprints), and the firewall runtime
is its only other holder. Rows in `evaluation_items_index` carry the same
keyed values (the migration's column names are unchanged); the key id
travels with the index document (`params.keyId`) whose digest the row's
`index_digest` names and, for holdouts, in `HoldoutItemRecord.fingerprintKeyId`.

`firewall.py` screens documents and prompt payloads on: exact, normalized,
13-gram containment, 3-gram containment (paraphrase), MinHash Jaccard over
sentence windows, embedding cosine, template containment + template-family
equality, skeleton containment, answer-only (long answers by containment;
short answers by token presence next to the item's names/skeleton), canary
tokens, and manifest-level source-family overlap. Thresholds are one
frozen, digest-bound dataclass (`FirewallThresholds`); reports carry ids,
kinds and scores only (`method: aivo-contamination-firewall/4`).

**An item split across chunks (review fix 3).** A corpus chunked through
the middle of an item — or a prompt carrying half an item per message —
evades per-document containment. So the 13-gram signal is also measured
over the corpus: every document that shares a verbatim 13-gram with an
item *anchors* it, and the item's 3-gram containment over the union of its
anchoring documents is what a model would see; when at least two documents
anchor it and the union reaches `paraphrase_containment`, every
contributing document gets an `ngram_corpus` hit (`corpus_ngram_hits`, in
`check_documents` and `check_prompt_payload` alike). Anchoring on a
verbatim 13-gram is what keeps a corpus-wide 3-gram union from matching
common phrases everywhere. **Limit, stated:** a chunk shorter than 13
words cannot anchor, so an item fragmented into chunks under 13 words is
only caught by the per-chunk signals (`knownLimits.item-split-into-chunks-shorter-than-13-words`).

**Mechanics and readiness are two fields (review fix 3).** Every gate
reports what RAN in a mechanics vocabulary (`applied` /
`applied-on-some-indexes` / `not-applied`) and, separately, its readiness
in the shared contract's vocabulary (`PASS` / `HOLD` / `NOT_APPLICABLE` /
`BLOCKED_REAL_ENV`) — the two are disjoint by test, so `embeddingGate:
not-applied` can never be read as a readiness verdict and
`embeddingGateReadiness: HOLD` never as a mechanic.

**The embedding gate is never implied (review fix).** Embedding screening
runs only when a hook is supplied at gate time AND the index carries
vectors computed by that same hook; the report states
`embeddingGate: applied | applied-on-some-indexes | not-applied`, an
`embeddingGateReason` (`no-embedding-hook-at-gate-time`,
`no-vectors-in-index`, `no-embedding-hook-and-no-vectors`; a merged report
says on how many indexes it applied), `embeddingComparisons` (the
document × vector-bearing-fingerprint cosines actually made) and
`embeddingGateReadiness` — `NOT_APPLICABLE` when it did not run, `HOLD`
when it ran on some indexes only or with the shipped LEXICAL fallback,
`PASS` only on every index with a non-fallback encoder. The prompt-payload
verdict (`PromptFirewallVerdict`, the record CC-27's generator keeps in
provenance) carries the same fields, plus the index digest, key id,
fingerprint count and `signalCoverage`, and validates its thresholds like
`check_documents` does. A hook whose
id or dimensionality differs from the one the vectors were computed with
is refused (`EmbeddingHookMismatch`; the release gate records
`evaluation-firewall:embedding-hook-mismatch:…` and refuses) — never a
quiet lexical-only pass under a semantic-sounding name. `hashed_embedding`
always reports the id `hashed-unigram-bigram/256 (deterministic lexical
fallback; not semantic)`; a real (multilingual) encoder is plugged in by
spec, `<module>:<callable>`, without a code change (`resolve_embedding_hook`).
The release gate vectorises the `eval_items` it is handed with the
gate-time hook, so the embedding signal runs on them; a registered index
gets its vectors only from the evaluation store: `eval_registry.py
fingerprint --embedding-hook <spec> --vectors-store <store root>
--index-id <id>` writes the hash-only index to `--out` as always and the
vectors document (its `vector` field is a **content** field — the lexical
hook is invertible by dictionary — refused by every content guard, and a
store root inside the repository is refused) to
`evaluation/fingerprints/<id>/<sha256>.json` under the evaluation
principal; `check-release` / `check-prompt --index <store object>
--embedding-hook <same spec>` apply the gate. Vectors are outside the index
digest, so the store form and the Git form name the same index.

Wired into `release_dataset()` (section *4b. Contamination firewall*): every
release is screened against its eval items (an in-memory, never-serialised
index) **and** the registered evaluation index (keyed; its key comes from
the environment or the release is refused), each under its own key, and
the two reports are merged into ONE (`merge_firewall_reports`; the report
names every `indexDigests` entry and `fingerprintKeyIds`).

**The registered-index screen is stated, never implied (review fix 3).**
`release_dataset(evaluation_index=None)` — the default, and what CC-28's
evaluation family passes on purpose — used to screen only the ad-hoc eval
items and still write `outcome: clean` / `released`. Now the report
carries `registeredIndexScreen` (`applied` / `not-applied`), its reason,
`registeredIndexScreenReadiness` and `registryIndexIds`: when no index is
supplied the gate consults the committed registry
(`registry.registered_fingerprint_indexes()`: admitted benchmarks and
holdout sets with a registered index digest). Nothing registered yet →
`not-applied` / `NOT_APPLICABLE` with the reason spelled out (today's
state: no admitted benchmark, no released holdout set). Anything
registered and not supplied → `not-applied` / `HOLD`, and a
**training-purpose release** (the rights policies that require
commercial-training permission: `model_training`, `kt_policy_research`)
is REFUSED with
`evaluation-firewall:registered-index-missing:HOLD:<ids>` — the caller must
load the registered indexes from the evaluation store and pass them; a
non-training release (reference, evaluation) records the state and is not
refused for it. A supplied index whose key is absent is `not-applied` /
`BLOCKED_REAL_ENV` (and refused, as before); a screened one is `applied`
/ `PASS`. A single-index `check_documents` / CLI `check-release` leaves
the field `null` (the operator names which index it is) and lists
`registryIndexIds` for comparison. Any hit refuses
the release (`evaluation-firewall:<kind>` issues), the firewall report is
the ninth bundle artifact (`contaminationFirewallReport`) and its hits are
folded into the contamination report the training receipt binds by digest
— eval-set hits into `contaminatedEvalItems` / `contaminationRate`, registry
hits (benchmark items, holdout answers, canaries) into
`firewallHitFingerprintIds`, so the rate keeps meaning *share of the eval
set that leaked* and is never clamped (an impossible rate raises). For
CC-27's generator: `assert_prompt_clean(index, payload)` raises
`EvaluationContentInPrompt` before any teacher model sees a prompt.

Planted tests (`ml/tests/test_contamination_firewall_planted.py`) prove
exact copies, embedded copies, reformatted copies, light paraphrases,
answer-only leaks (short and worked-solution), translated leaks (Spanish
and a deterministic fake translation), template-family leaks and canaries
are caught — and that ten negative controls pass — in English, and, since
the review fix, that Spanish (exact, accent-stripped, zero-width-joined,
embedded, light paraphrase, translated to English), Arabic (exact, ASCII
digits + reformatted, embedded, answer-only), Hindi (exact, Devanagari
digits, embedded, answer-only), Japanese (exact, embedded, light
paraphrase, answer-only) and Korean (exact, embedded, answer-only) planted
leaks are caught with eleven multilingual negative controls clean; the
`HoldoutStore` accepts a word or non-ASCII-digit answer in every SPEC
language (es, fr, de, pt-BR, hi, ar, ja, ko); since review fix 3, that an
HTML-entity-encoded copy and an item split across two chunks (and across
two prompt strings) are caught. **Honest limits:** a heavy
paraphrase of an item with no names and fewer than three numbers, or a
translation of such an item, is only caught through a real semantic
embedding hook or a registered translation; in caseless scripts the
skeleton is numbers only, so a translation of an Arabic/Hindi/CJK item with
fewer than four numbers is not caught by the skeleton; template signals
are not applicable outside English; a Korean WORD answer glued to a
particle (`아홉자루입니다`) is not recognised (a digit is split off, a word is
not); Cyrillic/Greek homoglyph substitution of Latin letters is not folded;
an item fragmented into chunks shorter than 13 words cannot anchor the
corpus-level signal; template signals apply to items of ≥ 10 tokens;
skeleton signals need ≥ 3 unique elements (or ≥ 3 with a name). These are
recorded as `knownLimits`
(`HOLD` — real multilingual encoder / registered translations) in the
evidence, and `signalCoverage` on every report says which signals had
anything to compare.

## 6. Suite versions, signing, scorecards

A suite version record pins `suiteDigest` (probes + thresholds),
`itemSetDigest`, `rubricDigest` and `evaluatorDigest` (six evaluator code
files, digested by `python-ast-dump/1` — the module AST without
line/column attributes, so a formatter run, a comment or a blank line never
moves it while every semantic edit does; the raw byte digests at
registration are kept as provenance in `evaluatorFilesRawAtRegistration`).
`version_change_blockers` refuses a record whose version is unchanged while
any digest moved; `python ml/scripts/eval_registry.py suite-record <suite>
--check` and `ml/tests/test_eval_registry_suites.py` enforce it on every
run — **a probe, threshold, rubric or evaluator change is a new suite
version**. An evaluator-only change gets that version from the CLI without
a code edit or a hand-written record: `suite-record edu-eval --version
edu-eval/1.0.1 --supersedes edu-eval/1.0.0` derives the version from the
code suite (`derive_suite_version`; the record carries
`derivedFromCodeSuite` + `supersedes`), the superseded record is never
edited (its signature stays valid — the registry derives the state), and
`get_suite()` resolves the derived version only when the record's
`suiteDigest` equals the derivation. Records are signed with the repo's
receipt-signing convention (HMAC-SHA256, `AIVO_EVALUATION_SUITE_KEY_V<N>`
from the environment, never committed; `sign-suite` exits 2
`BLOCKED_REAL_ENV` without it).

`ModelScorecard` gains additive fields `evalItemSetDigest`,
`evalRubricDigest`, `evaluatorDigest`, `evalSuiteRecordDigest` (serialised
only when set — the committed revision-2 scorecard's digest is unchanged);
`registry_binding_blockers()` requires the exact suite, item-set, rubric,
evaluator and runtime digests; `qualification_blockers(...,
require_registry_binding=True)` and `verify-scorecard` apply it; required
`not_run` still blocks. `ExecutionRecord` (aivo-ali harness) binds
`itemSetDigest`.

**How a scorecard gets its bindings — and why the criterion is HOLD.**
`bind_scorecard(scorecard, record, root)` (CLI `bind-scorecard`) is the ONE
path: it refuses unless the scorecard's suite version and digest are the
record's, its `codeFileDigests` name the evaluator files and equal the raw
digests of those files in the tree it is bound in, and that tree's
AST-normalised digests equal the record's — so a scorecard that ran other
evaluator code (the pre-registry revision-2 scorecard, for one) is refused,
never back-filled. A freshly produced scorecard bound this way passes
`qualification_blockers(..., require_registry_binding=True)` (proven:
`test_bind_scorecard_is_the_path_to_a_registry_bound_scorecard_that_qualifies`).
What is NOT yet true: no production path produces a bound scorecard — the
CC-04 campaign script (`ml/scripts/run_tutor_engine_campaign.py`, not in
this mission's area) does not call the binder, and model-serving-svc's
`SCORECARD_REGISTRY_BINDING_REQUIRED` is `False` (another mission's file).
The acceptance criterion *"every scorecard names exact suite, item-set,
rubric, evaluator, and runtime digests"* is therefore **HOLD**: enforced
and proven for a bound scorecard, opt-in on the real paths until the
campaign binds and the service flips the flag (both requested in
`orchestratorActions`).

## 7. Database (migration 0253)

`evaluation_suites` (facts immutable; `<suiteId>/…` version; signature block
or NULL), `evaluation_items_index` (KEYED hashes only; `fingerprint_key_id`
NOT NULL with the `AIVO_EVALUATION_FINGERPRINT_KEY_V<n>` CHECK; append-only;
canary rows only under `attack-assets`; keys only under `evaluation/`),
`holdout_authorship` (three-role CHECKs; coverage vocabulary;
`fingerprint_key_id` + `exact_sha256` + `normalized_sha256`, keyed — the
columns `HoldoutItemRecord` emits), `contamination_checks` (append-only;
blocked ⇒ hits). Two guard functions
(`evaluation_registry_has_content_key`, `evaluation_registry_has_holdout_marker`)
back the CHECKs. **Review fix 3:** the key-id columns were added to 0253
in place (the migration is journaled but pre-merge and applied to no
environment; the DB could otherwise accept a row of unkeyed,
brute-forceable short-answer hashes and a reader could not tell which key
rotation a row belongs to). Proven with `evidence/cc-22/migration-cycle.sh`
(journal-aware: the full drizzle journal is applied, 0253 is journaled,
its DOWN file yields the pre-0253 baseline): apply → 18 planted defects
refused (incl. an index row without a key id, a key id of another key
family, an unkeyed holdout record) → down → re-apply, schema snapshots
identical (`S0==S2`, `S1==S3`);
`test_migration_0253_carries_the_keyed_hash_rule_of_the_record` keeps the
SQL, the drizzle mirror and `FingerprintKey.valid_id` in step.

## 8. Operator actions

1. Provision the evaluation principal/credentials and add the six
   evaluation object classes to `infra/k8s/model-serving/object-storage-policy.json`
   (CC-03 owner) — until then the evaluation store is `BLOCKED_REAL_ENV`.
2. Provision `AIVO_EVALUATION_FINGERPRINT_KEY_V1` (≥ 16 bytes, random) for
   the evaluation principal and the firewall runtime ONLY — never Git, never
   the training principal; rotate by version and re-fingerprint.
3. Export `AIVO_EVALUATION_SUITE_KEY_V1` where suites are registered and run
   `python ml/scripts/eval_registry.py sign-suite ml/evals/registry/suites/<record>.json`.
4. Rights reviewers decide each benchmark card (`EVALUATION_ONLY` /
   `HOLD_RIGHTS_UNCLEAR` / `REJECTED`) through the source-card registry;
   acquire admitted benchmarks under the evaluation principal and register
   their KEYED fingerprint index (`eval_registry.py fingerprint` with the
   key in the environment; set `fingerprintIndexDigest` + `fingerprintKeyId`);
   to make the embedding gate applicable, fingerprint with
   `--embedding-hook <module>:<callable> --vectors-store <evaluation store
   root> --index-id <benchmarkId>` and screen with the same spec.
5. Recruit educator / special-education authors, reviewers and a release
   approver; author holdouts through `HoldoutStore(store, principal, key)`;
   publish the fingerprint index digest + key id into the SPEC record and
   `holdout_authorship`.
6. CC-04 campaign: after producing a scorecard, run
   `python ml/scripts/eval_registry.py bind-scorecard <scorecard> --record
   ml/evals/registry/suites/edu-eval-1.0.0.json --out <scorecard>` (or call
   `bind_scorecard` in the campaign); once a bound scorecard exists,
   model-serving-svc flips `SCORECARD_REGISTRY_BINDING_REQUIRED` to `True`.
7. CC-11: consult `evaluation_only_source_blockers` in `decision_blockers`
   for grant-like classifications (exact snippet in `orchestratorActions`).
8. model-serving-svc: serve `GET /model-program/evaluation-registry` from
   the 0253 tables (the console renders the honest
   `EVALUATION_REGISTRY_ENDPOINT_NOT_SERVED` state until then).
9. Supply a real multilingual embedding encoder as `<module>:<callable>` at
   fingerprint time (`--vectors-store`) and at gate time (`--embedding-hook`
   / `release_dataset(embedding_hook=…)`); until then every report says
   `embeddingGate: not-applied` (readiness `NOT_APPLICABLE`) or, with the
   lexical fallback, `applied` with readiness `HOLD`.
10. Every training-release caller (CC-27's SFT build, CC-28's training
    families) must load the registered indexes from the evaluation store
    and pass them as `evaluation_index` once the registry admits a
    benchmark or releases a holdout set — from that moment a training
    release without them is refused
    (`evaluation-firewall:registered-index-missing:HOLD:…`).
