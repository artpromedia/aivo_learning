# Evaluation registry manifests (CC-22)

This directory is the Git-resident half of the evaluation-only registry.
It carries **identities, digests, rights state and coverage requirements** —
never a question, an answer, a rubric, a hint, a private holdout or a
canary string. Every file is validated by
`python ml/scripts/eval_registry.py validate`, which fails closed on any
content-shaped key (`aivo_ml.evals.fingerprints.CONTENT_FIELD_NAMES`) and on
any private-holdout marker under `ml/evals` or `docs`.

| path | record kind | what it pins |
| --- | --- | --- |
| `stores.json` | `store-separation` | the five store identities (training / generation / retrieval / evaluation / interaction_research): principals, key prefixes, credential NAMES, signing-key env pattern; parity-checked against `aivo_ml.evals.registry.STORE_IDENTITIES` |
| `suites/<suiteId>-<semver>.json` | `evaluation-suite-version` | one frozen suite version: `suiteDigest` (probes + thresholds), `itemSetDigest`, `rubricDigest`, `evaluatorDigest` (AST-normalised evaluator files, `evaluatorDigestMethod`), the raw file digests at registration (provenance only), `supersedes` / `derivedFromCodeSuite`, item-bank kind, signature (or an honest `signingStatus`) |
| `benchmarks/<benchmarkId>.json` | `public-benchmark` | a public benchmark CANDIDATE: exact eligible version, publisher, the training-source card it rests on (`docs/aivo-model-program/evidence/cc-22/benchmark-cards/`), item-level rights, citation, evaluation-store key template, fingerprint-index digest + `fingerprintKeyId` (both null until acquired under the evaluation principal), admission state, and — for ids that are ordinary words — the source-family match rule (`sourceFamilyMatch: exact` + `sourceFamilyAliases`) |
| `holdouts/<setId>-<semver>.json` | `private-holdout-spec` | the private-holdout coverage SPEC (14 tutors × 16 domains × dimensions × curricula × grade bands × functioning levels × languages, minimum counts, three-role authoring rules); `fingerprintIndexDigest` and `fingerprintKeyId` are null until educator-authored items are released |

Rules:

* A **suite version is frozen**. Changing a probe, threshold, rubric or the
  *semantics* of an evaluator file changes a digest; `suite-record <suite>
  --check` then reports drift and the change must be registered as a NEW
  version (`ml/tests/test_eval_registry_suites.py` enforces this on every
  run). Evaluator files are digested by `python-ast-dump/1` — the AST of the
  module without line/column attributes — so a formatter run, a comment or
  a blank line never forces a version while every semantic edit does.
* **An evaluator-only change gets its new version from the CLI, not from a
  code edit or a hand-written record:**

  ```
  python ml/scripts/eval_registry.py suite-record edu-eval \
      --version edu-eval/1.0.1 --supersedes edu-eval/1.0.0 [--from edu-eval/1.0.0]
  ```

  The new record carries `derivedFromCodeSuite` (the code suite whose probes
  and thresholds it reuses under the new version string —
  `aivo_ml.evals.suite.derive_suite_version`) and `supersedes`. The
  superseded record is NEVER edited (its signature stays valid); the
  registry derives its `superseded` state (`EvaluationRegistry.effective_status`,
  `validate` → `supersededSuites`). `get_suite("edu-eval/1.0.1")` resolves the
  derived version from this directory only when the record's `suiteDigest`
  equals the derivation — a record that does not match its code is not a
  suite. The `aivo-ali-eval` record follows its JSON manifest's
  `suiteVersion`; bump the manifest to change it.
* The `release-eval` record (C8 release suite) is generated — never
  hand-written — by its committed, deterministic generator
  `ml/evals/release/make_registry_record.py`, which computes every digest
  through the same library functions and writes through
  `write_suite_record` (same-version drift refused). Its `--check` mode is
  the drift gate, run by `ml/tests/test_release_eval_suite.py`; the
  runnable/blocked evaluation procedure is
  `docs/aivo-model-program/RELEASE_EVALUATION_PROCEDURES.md`.
* A suite record is **signed** with `AIVO_EVALUATION_SUITE_KEY_V<N>` (repo
  receipt-signing convention: HMAC-SHA256, key from the environment, never
  committed). Records committed here are unsigned and say so
  (`signingStatus: unsigned:BLOCKED_REAL_ENV …`); signing happens where the
  key exists (`sign-suite`).
* A **scorecard acquires its registry bindings through
  `bind-scorecard`** (`aivo_ml.evals.suite_signing.bind_scorecard`) and in no
  other way: the scorecard's `codeFileDigests` must equal the raw digests of
  the evaluator files in the tree it is bound in, and that tree's
  AST-normalised digests must equal the record's — a scorecard that ran
  other evaluator code (the pre-registry revision-2 scorecard, for one) is
  refused, never back-filled.
* A benchmark is **admitted** only when its training-source card is a
  decided, unrevoked `EVALUATION_ONLY` card AND its (keyed) fingerprint
  index is registered (`aivo_ml.evals.registry.benchmark_admission_blockers`).
  Every entry here is a candidate awaiting that human decision. The twin
  rule on the source-card side —
  `aivo_ml.evals.registry.evaluation_only_source_blockers` — refuses a
  `TRAINING_CANDIDATE` / `KT_POLICY_RESEARCH_CANDIDATE` decision on any
  card whose `sourceId` is registered here, whatever its wrapper licence.
* Benchmark items and private holdouts live in the **evaluation object
  store** (`evaluation/…`, principal `aivo-evaluation-registry-rw/ro`),
  never here. What comes back is a **keyed fingerprint index**: every hash
  in it (exact, normalized, shingles, template, skeleton, token) is an
  HMAC-SHA256 / keyed BLAKE2b under `AIVO_EVALUATION_FINGERPRINT_KEY_V<N>`,
  a secret held only by the evaluation principal and the firewall runtime.
  A serialised index names the key *id* (`params.keyId`), never the secret;
  an unkeyed index cannot be serialised at all
  (`UnkeyedIndexNotSerialisable`); a registered digest without a
  `fingerprintKeyId` is refused by `validate`. Without the key a loaded index
  is *sealed* — the release gate refuses the release
  (`evaluation-firewall:fingerprint-key-unavailable:…:BLOCKED_REAL_ENV`)
  rather than screening partially. This is what a training release, a
  synthetic-generation prompt or a retrieval index is screened against
  (`aivo_ml.evals.firewall`). Hashes are computed over Unicode-aware
  tokens (every script; CJK per character; accents, format characters and
  non-ASCII digits folded; HTML references unescaped — `indexVersion` 4;
  an index of another version is refused). **Embedding vectors never come here:** `fingerprint --out`
  is always hash-only; `--embedding-hook … --vectors-store <store root>
  --index-id <id>` writes the vectors document (a content field, refused
  by every guard, refused inside the repository) only to
  `evaluation/fingerprints/<id>/<sha256>.json` in the evaluation store,
  and the firewall report states whether the embedding gate was
  `applied` / `applied-on-some-indexes` / `not-applied` and why, with its
  readiness (`PASS` / `HOLD` / `NOT_APPLICABLE`) in a separate field —
  and whether the REGISTERED index was screened at all
  (`registeredIndexScreen`; a training release not screened against a
  registered index is refused).
* **Source-family overlap** at the manifest level follows each benchmark's
  rule: `segment` (default — `openai/gsm8k`, `gsm8k-train-split`) or
  `exact` for ordinary-word ids (`arc`, `ethics`, `race`, `bbq`), which match
  only a whole identifier segment or a registered alias, so
  `story-arc-lessons` is not an evaluation source while `allenai/ai2_arc` is.
