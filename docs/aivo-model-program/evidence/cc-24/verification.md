# CC-24 — Immutable Rights-Gated Downloader and Raw Landing Zone — verification

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (branch `claude/implement-prompts-2uba3c`; the
  working tree carries other missions' commits — HEAD `407f9fb03ede51755869d060054b3fe0657d9c06` at the
  first report, `9d9bd4b746c46ff13a33886e44cd70368dd2f416` at the second and at this one (see
  `artifact-digests.json#headShaAtReport`) — and their uncommitted edits; none of those files is in this
  mission's write set. The shared files `packages/db/src/schema/model-program.ts` and
  `docs/aivo-model-program/DATASET_RELEASE_RUNBOOK.md` reached HEAD with CC-24's additive edits inside the
  CC-28 commit `3156ef2`)
- **Program UTC start:** 2026-09-01T19:55:22Z · **mission window:** 2026-09-02T03:13:03Z → 2026-09-02T04:21:32Z
  (first report) · **review-fix round 1:** 2026-09-02T04:39:51Z → 2026-09-02T05:06:56Z · **review-fix
  round 2:** 2026-09-02T05:26:50Z → see `artifact-digests.json#missionEndUtc`
- **Toolchain:** python 3.11.15, ruff 0.15.8, mypy 1.19.1, pytest 8.x, node v22.22.2, PostgreSQL 16 (local,
  throwaway DBs `aivo_cc24_acq`, `aivo_cc24_register`), OpenSSL 3.0.13 CLI (mints the fixture TLS
  certificate at test time), boto3 1.43.86 and cryptography 50.0.1 importable in the shared image (both
  OPTIONAL to the code: the authoritative store is proven against a fake client; ed25519 verification is
  proven in both the available and the unavailable-is-a-blocker posture; the TLS test falls back to
  `cryptography` only when the `openssl` CLI is absent and FAILS — never skips — when neither exists). No
  GPU, no object store, no production signing key, no external network.
- **Overall status:** **PASS** for everything provable in the repository (signed, digest-pinned, bounded,
  source/version-specific plan verification before any request; the CC-11 raw-zone gate + purpose gate;
  SSRF / DNS-rebinding / redirect / traversal / archive-bomb / corrupt-archive / oversize / credential
  defences, now including the REAL pinned-TLS path against a loopback TLS listener; a byte / spend budget
  that is RESERVED before the wire and settled to it; write-once content-addressed landing zone with
  snapshot identity, approvals, tombstones and revocation propagation; signed receipts that cannot
  overstate and are written on EVERY exit; API pagination that resumes its cursor chain and never lands a
  page over the document budget; exclusion ledger; checkpoint / resume / cancel / concurrency; migration
  0255 with 17/17 planted defects refused AND a real ingestion path (`register-run`) proven against a
  throwaway database; 155 downloader tests, full `ml` suite — see the table); **HOLD** for any real
  acquisition (no signed plan from CC-23, no decided real cards, the legacy ungoverned fetch still exists
  behind an explicit opt-in, migration 0255 not yet journaled); **BLOCKED_REAL_ENV** for the authoritative
  encrypted object store (needs `AIVO_RAW_ZONE_*` credentials and a versioned + Object-Lock + SSE-KMS
  bucket) and the production signing key.

## Review-fix round 2 (independent review verdict FIX_REQUIRED → fixed)

| # | Severity | Defect (as reproduced by the reviewer) | Fix | Proof |
|---|---|---|---|---|
| S1 | **P0** | A resumed `api_json` run reported a PARTIAL run as `completed`: the resume branch returned the checkpointed page WITHOUT its bytes, the pagination loop treated "no payload" as the end of the chain, `planned` was 1, later pages were never fetched, and `receipt.verify()` could not see it. A plain re-run of a COMPLETED 3-page run under its run id likewise yielded `completed` with one page and a DIFFERENT snapshot id (an approved API snapshot would have been spuriously superseded) | `corpus_downloader.py` 1.1.0: `_resume_object` reads a checkpointed API page BACK from the content-addressed zone (verified on read), parses it again (`follow_up`) and returns the next request, so the cursor chain continues where it stopped; a page that vanished or is unreadable in the zone is re-fetched (noted); `_acquire_object` now returns `(record, next request)` and the API loop walks the chain one page at a time, counting every page in `planned`. Checkpoint 1.1.0 stores each landed record WITH its item count and the budgets consumed PER ENTRY (written after every landed object and at the end of every entry); on resume the plan meter AND every entry meter are restored, so nothing is re-charged | `test_api_json_cancelled_mid_pagination_resumes_the_cursor_chain_and_lands_every_page` (cancel exactly when page 2 is requested — fixture `on_request` hook — → `cancelled` with one page; resume → `completed`, 3/3 pages, `resumed` `{page-00000: True, page-00001: False, page-00002: False}`, items `[2, 2, 1]`, only cursors `c2`/`c3` requested, documents 5 on the plan and entry meters, same snapshot id as an uninterrupted run, both write-once snapshots in the zone), `test_api_json_rerun_of_a_completed_run_with_the_same_run_id_is_idempotent` (all pages `resumed`, not one request, not one new byte, same snapshot id, identical `budgetsConsumed`); the reviewer's `api_resume_probe.py` now prints `completed` with three pages for both scenarios |
| S2 | **P1** | The signed byte / spend budget could be exceeded ON THE WIRE under concurrency: the per-fetch cap was `min(maxObjectBytes, remaining, remaining)` read WITHOUT a reservation and bytes were charged only after the whole body streamed, so N workers each saw the full remaining budget (four 1000-byte objects, `maxBytes` 1500: four requests served, one landed, 1000 charged) and the refused bytes were never charged to the spend meter | `BudgetMeter.reserve_bytes(requested) → granted` (atomic; bounded by the remaining bytes AND the remaining spend room at `unitsPerMebibyte`) and `settle_bytes(reserved, used)`; `_fetch_with_retries` takes ONE grant from the entry meter and then the plan meter before every attempt — the grant is the hard cap of the fetch — and settles it to the bytes the attempt accepted (`UrlRefused.transferred`, new in `url_policy` 1.1.0: a refused or retried stream charges exactly what it pulled; `_stream` reads at most `cap + 1` bytes — the probe byte of a close-delimited body is never accepted or charged — and accepts the part of an overflowing chunk that fits before refusing). Zero grant = `budget-exceeded:bytes:0-remaining` with NO request, and the request / document reservation of a fetch that never went out is given back (`release_unrequested`); a body outgrowing a grant smaller than `maxObjectBytes` is `budget-exceeded:bytes` (`grant=<n>`) and stops the entry. The same reservation covers robots / terms / sidecar fetches | `test_concurrent_workers_share_one_byte_budget_on_the_wire` (four 256 KiB close-delimited bodies, `maxBytes` 384 KiB, concurrency 4, a counting socket on the client: 1 landed, `budgetsConsumed.bytes == 384 KiB` exactly — the refused stream's 128 KiB charged —, bytes pulled from the kernel ≤ budget + one 8 KiB reader block per response, 2 requests sent / 2 never asked, `requests == 3`, `spendUnits == requests + bytes/MiB × 4`), `test_refused_stream_bytes_are_charged_and_spend_bounds_the_grant` (sequential: 1000 + 500 = 1500 charged, `grant=500` detail; spend as the binding constraint: grant = the spend room, `spendUnits ≤ maxUnits`); the reviewer's `budget_probe.py` now shows 2 requests, the second refused at the headers, 1000 charged |
| S3 | P2 | `FetchOutcome.tlsPeerCertSha256` was always null on real TLS: the digest was read after `getresponse()` had already closed the `Connection: close` socket; the pinned TLS path was `pragma: no cover` and untested | `PinnedHTTPSConnection.connect` captures the DER peer certificate at handshake time (`peer_cert_der`); `_peer_cert_sha256` reads it first and falls back to a live socket; the `no cover` pragma is gone | `test_pinned_https_connection_verifies_the_hostname_and_records_the_peer_certificate` — a loopback TLS listener (`FixtureServer(tls_context=…)`) with a self-signed certificate minted AT TEST TIME by `harness.self_signed_cert` (openssl CLI, `cryptography` fallback, never committed): status 200, `tlsPeerCertSha256 == sha256(DER)`, transport `https` with SNI / validation on the hostname and the socket on the screened address, the same listener under a name the certificate does not carry refused as `connection_error` / `tls:SSLCertVerificationError` with no request reaching the server |
| S4 | P2 | The `api_json` document budget was enforced AFTER the page had been landed and checkpointed: a 3-item page under `maxDocuments: 2` sat in the zone and in the snapshot | The page is parsed (cursor + item count) and charged to the entry and plan document meters BEFORE `put_raw_file`; over budget, unparseable or an unsafe cursor ⇒ the page is refused as a whole — never in the zone, never in a snapshot | `test_api_json_document_budget_and_unsafe_cursor_stop_pagination` (rewritten: `budget-exceeded:documents:3>2` on `page-00000`, entry `refused`, run `failed`, `raw/` empty, no snapshot, one request; the hostile-cursor page is refused whole) |
| S5 | P2 | The six 0255 tables had no writer anywhere in the repository (runbook §7 said "register the run" but named no tool) | `registry_export.py` + CLI `register-run --run-dir RUN_DIR --plan PLAN.json --registered-by <id> [--landing SPEC] [--out …]`: cross-checks RUN_DIR (receipt validates AND verifies, plan hashes to the receipt's plan digest, `exclusions.jsonl` hashes to the receipt's ledger digest, every manifest validates and names the receipt / plan / its entry, no content-shaped key) and renders ONE idempotent, single-transaction SQL script — every value dollar-quoted under a random tag proven absent from the data, every INSERT `ON CONFLICT DO NOTHING` on its natural key, exclusions only with a NEW run row, snapshots inserted `awaiting_review`, the `approved` transition emitted only when the zone holds both verified approval kinds from two distinct reviewers; with `--landing` the zone's write-once manifest for a snapshot id is what gets registered (an identical re-acquisition's own copy must be the same identity — the landing zone's own rule). `aivo-ml` carries no database driver on purpose: the operator applies the script with `psql -v ON_ERROR_STOP=1 -f` and the server's guards decide | `test_register_run_renders_an_idempotent_guarded_sql_script_and_refuses_tamper` (structure, quoting, no payload / secret / address, approvals only with `--landing`, approved transition only with both kinds, zone manifest registered for an identical re-run, tampered receipt / foreign plan / tampered ledger / edited manifest / email-shaped operator id refused); **`register-run-proof.sh` on throwaway `aivo_cc24_register`** (`register-run-proof.log`): journal + 0255 applied, two synthetic runs rendered by the CLI, both scripts applied → `2 plans, 2 runs, 2 snapshots (1 approved), 3 objects, 2 approvals, 1 exclusions` with the completed snapshot approved THROUGH `raw_snapshots_review_guard`; re-apply inserts nothing; a receipt forged to `completed` (re-signed with the test key) refused by the CLI; a SCRIPT forged to `completed` over partial rows refused by `acquisition_run_outcome_honest` with nothing of it landed; DB dropped; `sample-run/run-cli/register-run.sql` + `cli/register-run.json` (exit 0) |
| S6 | P2 | `sample-run/zone/raw/<sha256>` held 64-byte placeholders whose digest was not the key (`LocalRawObjectStore.get` would raise `ObjectCorrupt`) | The generator removes the raw objects and writes `zone/raw/README.md` naming every key with its size; `zone-keys.txt` lists the raw keys as "payload bytes omitted"; no file sits under a key it does not hash to | `sample-run/zone/raw/README.md`, `sample-run/zone-keys.txt` |

Also in this round: `url_policy` 1.1.0 (transferred bytes, cap-bounded reads, handshake-time peer certificate),
`corpus_downloader` 1.1.0, checkpoint 1.1.0 (an older checkpoint is refused `checkpoint-version-unsupported`
— no real run exists), `landing_zone.snapshot_identity_fields` (public alias of the write-once identity
rule, shared with `register-run`), the fixture harness gained `Route.on_request`, `FixtureServer(tls_context=…)`
and `self_signed_cert`. No file outside the assigned areas was touched; no dependency was added.

## Review-fix round 1 (independent review verdict FIX_REQUIRED → fixed)

| # | Severity | Defect (as reproduced by the reviewer) | Fix | Proof |
|---|---|---|---|---|
| R1 | **P0** | `archive_guard` let stdlib exceptions escape: `zipfile.BadZipFile` from `archive.open`/`read` (bad CRC, forged size, local/central name mismatch), `tarfile.ReadError` from tar iteration (truncated header/data). End to end a served zip with a zeroed CRC crashed `acquire_corpus` after 1-2 objects had landed: no `receipt.json`, no `exclusions.jsonl`, no zone receipt, `.part` + `checkpoint.json` left behind | `archive_guard.py` 1.1.0: every member read is wrapped and reported as `archive-corrupt:<label>:<zip|tar|gzip…>:<Type>`; truncated compressed streams and trailing garbage are `archive-corrupt:…:truncated` / `trailing-data`; every member of a concatenated gzip/bz2/xz stream is counted; `inspect_archive` is the last line of defence. `corpus_downloader.py`: `_acquire_object` wraps the whole object pipeline (`object-processing-error:<Type>`), landing-zone faults are `landing-zone:<Type>` rows, the staged `.part` is deleted in a `finally`; `acquire_corpus` wraps each entry (`entry-processing-error:<Type>`). The run always reaches the receipt + ledger + zone-receipt step | `test_corrupt_and_forged_archives_are_refused_without_raising` (10 crafted archives), `test_archive_guard_never_lets_an_exception_escape_and_accepts_legit_multi_member_gzip`, `test_corrupt_archives_from_upstream_fail_closed_with_receipt_and_ledger[1|3]`, `test_unexpected_processing_errors_are_ledgered_and_the_run_still_writes_evidence`; `archive-guard-planted-defects.py` + `.log` (RESULT: PASS) |
| R2 | **P1** | `RunOptions(fixture_mode=True)` / CLI `--fixture-mode` with `--landing local:` was accepted under `NODE_ENV=production` | `acquire_corpus` refuses, BEFORE any request, `fixture_mode`, `allow_unsigned` and `fixture_overrides` when `url_policy.is_production_like()`; `cmd_plan` refuses `--fixture-mode` with exit 2; runbook §4 states the CC-25 / CC-28 consumer rule | `test_fixture_mode_and_unsigned_output_are_refused_in_production_like_environments`, `test_plan_refusals_never_touch_the_network` |
| R3 | **P1** | Time bomb: `PLAN_VALID_UNTIL = 2026-10-01` while `acquire_corpus` and the CLI verify against the real clock | `harness.py` anchors every instant to the real clock at import | `test_harness_clock_is_anchored_to_the_real_clock` |
| R4 | P2 | `verify_plan` returned early with only `plan-invalid:*`, hiding `plan-digest-mismatch` / `plan-signature:*` for a tamper that also broke a cross-field rule | digest + signature checks always run and are appended | `test_verify_plan_reports_tamper_even_when_the_tamper_breaks_a_structural_rule` |
| R5 | P2 | Memory not bounded to something small in the archive guard and the S3 `put_file` | spooled streams / members (8 MiB in memory, then disk bounded by the budget), tar iterated from the handle, S3 put streams an open handle, remote digest in 1 MiB chunks | `test_authoritative_store_streams_files_and_digests_remote_objects_in_chunks`, bomb tests |
| R6 | P2 | `LocalRawObjectStore` staged into a deterministic `<key>.tmp` (race under concurrent identical puts); `LandingZoneRef.zone` process-global | unique `mkstemp` staging, commit/discard in `try/finally`; the zone travels in `_EntryContext.zone` | `test_local_store_concurrent_identical_puts_never_share_a_staging_file` |
| R7 | P2 (informational) | `schema-migration-parity` fails until the orchestrator journals 0255 | journal entry in `orchestratorActions`; proof on a scratch copy in `journal-entry-proof.log` | unchanged |

## Commands run (exact) and results — final bytes

| Command | Result |
|---|---|
| `cd ml && python -m pytest tests/test_corpus_downloader_url_policy.py tests/test_corpus_downloader_plan_and_zone.py tests/test_corpus_downloader_runs.py tests/test_corpus_downloader_cli.py -v` | **155 passed, 0 failed, 0 skipped** in 30 s (`downloader-tests.log`; 149 after round 1 + 6 new: the pinned-TLS test, the two API resume tests, the two byte-budget tests, the `register-run` CLI test; the API document-budget test rewritten) |
| `cd ml && python -m pytest tests -q` (full `ml` suite, shared tree) | **1611 passed, 0 failed, 0 skipped**, 8 warnings (torch deprecation notices), 6 min 45 s on the shared tree (`ml-full-suite.log`); the CC-23 self-check failure recorded in the previous report no longer reproduces (the reviewer observed the same) |
| `bash docs/aivo-model-program/evidence/cc-24/register-run-proof.sh` (throwaway `aivo_cc24_register`; `AIVO_PG_ADMIN_URL` / `AIVO_PG_BASE_URL` from the environment) | **RESULT: PASS** (`register-run-proof.log`): forged receipt refused by the CLI; rows in all six tables with the completed snapshot approved through the review guard; re-apply inserted nothing; forged script refused by `acquisition_run_outcome_honest`, nothing of it landed; database dropped |
| `cd ml && PYTHONPATH=src:tests/fixtures/downloader python ../docs/aivo-model-program/evidence/cc-24/archive-guard-planted-defects.py` | 10 crafted archives → typed issues, 1 legitimate two-member gzip accepted, **RESULT: PASS (no exception escaped)** (`archive-guard-planted-defects.log`, re-run on the final tree) |
| `cd ml && PYTHONPATH=src python ../docs/aivo-model-program/evidence/cc-24/generate-sample-run.py` | `sample-run/` regenerated: `run-completed` completed; `run-diverged` partial with a NEW snapshot in `awaiting_review` superseding the approved one; `run-refused` partial (REFERENCE_OR_RAG_ONLY-for-training, HOLD, unapproved version refused BEFORE any request, 0 requests for those hosts; budget-starved entry failed); CLI exit codes `0/1/0/1/2/2/0/0` (`cli/exit-codes.txt`, `register-run` included: `run-cli/register-run.sql`, zone manifest registered, 2 approvals, approved); `zone/raw/README.md` replaces the placeholder objects |
| `cd ml && python -m mypy` (whole package per `ml/pyproject.toml`) | `Success: no issues found in 116 source files` (`lint.log`) |
| `cd ml && ruff check <17 touched Python files under ml/>` / `ruff format --check <same>`; `ruff check` + `ruff format --check` on the three docs scripts from the repo root | All checks passed / 17 files already formatted / All checks passed / 3 files already formatted (`lint.log`) |
| `cd packages/db && npx tsc --noEmit` | 0 errors (schema, migration and down file unchanged this round) |
| `node scripts/check-no-placeholder-exports.mjs`, `check-no-not-wired-exports.mjs`, `check-prod-gaps.mjs`, `check-fabricated-reads.mjs`, `scripts/ci/check-model-program-truth.mjs` (repo root) | all PASS (total=0) |
| `bash docs/aivo-model-program/evidence/cc-24/migration-cycle.sh` (round 1; SQL unchanged since; the reviewer re-ran it twice with identical snapshot digests) | **S0==S2 PASS, S1==S3 PASS, planted defects refused 17 of 17** (`migration-cycle.json`, `migration-planted-defects.log`) |
| `cd packages/db && AIVO_TEST_DATABASE_URL=<throwaway> npx vitest run src/__tests__/schema-migration-parity.test.ts` (round 1) | 1 failed — exactly the six CC-24 tables, because `_journal.json` (orchestrator-owned) lists 0254 then 0256 and skips 0255 (R7); proof of the journal entry on a scratch copy: `journal-entry-proof.log` PASS |
| Leak scan over the bundle (the loopback literal, the test key value, `hf_…` tokens, temp-dir and home-dir paths, AWS-key / bearer shapes, database connection-string shapes, PEM private keys), excluding the two fixture generators (`generate-sample-run.py`, `register-run-proof.py` — the only places the TEST key value and the loopback literal legitimately live) | no hits (the two shell proofs keep the repository root as the default of their `ROOT` variable, a path, not a secret); `sample-run/zone/raw/` holds only `README.md`; the test logs have the loopback literal of the address-policy test ids replaced by `<loopback>`, temp paths by `<tmp>` and the repository root by `<repo>`; the proof logs have their scratch directory replaced by `<out>` |

Planted attacks exercised through the full path (loopback fixture server, resolver stub; every one fails
closed with a typed, redacted reason): redirect to private IP / cloud metadata / unlisted host / plain
http; redirect chain over max; DNS answers with one private record; DNS rebinding (second answer never
reaches the socket — connection pinned to the screened address, `Host`/SNI on the hostname, **now proven on
a real TLS handshake**); path traversal in URL, percent-encoded and double-encoded, in redirect Locations
and in archive members; gzip bomb, multi-member gzip bomb, zip declared-size / ratio / nesting /
member-count bombs, tar symlinks, zstd; corrupt / forged archives at concurrency 1 and 3; oversized
declared and undeclared bodies (sink never exceeds the cap; **the accepted part of a refused stream is
charged**); content-type / content-encoding mismatch; wrong plan checksum, wrong sidecar checksum, wrong
ed25519 signature; changed bytes and ETag after approval; terms (licence page) drift; robots.txt disallow
and robots-snapshot drift; unapproved source / version / card revision; HOLD / REJECTED / undecided /
revoked / tombstoned cards; REFERENCE_OR_RAG_ONLY and EVALUATION_ONLY planned for training; a collection
whose REJECTED descendant is not excluded by id; byte / document / request / spend budget exhaustion —
**four concurrent workers against one byte budget, spend as the binding constraint, an API page over the
document budget refused before it lands**; unsigned, tampered, tampered-and-invalid, unpinned, expired and
under-approved plans; partial runs (a receipt claiming `completed` is refused by `validate()`, by the 0255
trigger, and — as a forged `register-run` script — by the database end to end); planted `RuntimeError` /
`KeyError` inside the pipeline; **cancellation mid-pagination with resume of the cursor chain, re-run of a
completed API run under its run id**; cancellation mid-stream with resume; credential stripping on
cross-host redirect and on bounce-back; secrets never in logs / receipt / ledger / snapshots /
checkpoint / rendered SQL; fixture seam, fixture mode and unsigned output refused in production-like
environments; a hostname the TLS certificate does not name.

## Findings during the build (first round; each closed before that report)

| # | Finding | Fix | Proof |
|---|---|---|---|
| F1 | Credential was RE-ATTACHED when a redirect chain bounced back to the origin host | once a hop leaves the origin, `auth_allowed` is false for the rest of the fetch | `test_credential_rides_only_to_the_origin_host_and_is_stripped_on_redirect` |
| F2 | Eager CC-24 imports in `acquisition/__init__.py` created an import cycle that broke the offline CLIs as subprocesses | CC-24 names are resolved lazily (PEP 562 `__getattr__`) | `test_source_cards.py::test_cli_*`, `test_normalize_pipeline.py::test_fixture_cards_validate_and_the_builder_is_in_sync` |
| F3 | Auto run-ids collided within the same second and a resumed run rewrote its receipt key | run ids carry a random component; receipts/ledgers are keyed per ATTEMPT | `test_identical_rerun_…`, `test_cancellation_mid_stream_then_resume_from_checkpoint` |
| F4 | Concurrent workers each fetched `robots.txt` before the per-host cache filled | robots fetch serialized per entry | `test_concurrency_cap_is_honoured_and_budgets_stay_consistent` |
| F5 | API cursor charset admitted `../../etc`; identical pages produced duplicate snapshot objects | closed cursor charset; snapshots de-duplicate identical content | `test_api_json_document_budget_and_unsafe_cursor_stop_pagination` |
| F6 | Fixture seam recorded the loopback address on receipts | `FixtureOverrides.to_dict()` records a count, never addresses | `test_plan_run_verify_receipt_approve_and_tombstone`, leak scan |
| F7 | A directory-wide `ruff format` reflowed five pre-existing files outside the write set | restored byte-for-byte from HEAD | `git diff --stat` on the five files is empty |

## Acceptance criteria → proof

| Criterion (verbatim) | Status | Proof |
|---|---|---|
| The downloader cannot fetch an unapproved source/version or exceed its signed budget. | **PASS** (repo-local) | `test_plan_problems_refuse_before_any_network_request`; `test_training_acquisition_of_non_training_cards_is_refused_without_a_request` (REFERENCE_OR_RAG_ONLY, EVALUATION_ONLY, HOLD, REJECTED); `test_unapproved_version_and_stale_card_digest_are_refused_while_the_approved_entry_lands`; `test_entry_gate_admits_only_the_purpose_the_card_was_decided_for` (12-row matrix); `test_entry_gate_refuses_undecided_revoked_missing_and_stale_or_mismatched_evidence`; `test_collection_cannot_launder_an_ineligible_descendant_unless_excluded_by_id`; budgets ON THE WIRE: `test_concurrent_workers_share_one_byte_budget_on_the_wire`, `test_refused_stream_bytes_are_charged_and_spend_bounds_the_grant`, `test_signed_byte_budget_cannot_be_exceeded`, `test_document_request_and_spend_budgets_stop_the_run`, `test_concurrency_cap_…`, `test_api_json_document_budget_…` (over-budget page never lands); `test_plan_structural_rules_urls_budgets_connectors_duplicates`; `test_verify_plan_reports_tamper_even_when_the_tamper_breaks_a_structural_rule`; `test_fixture_mode_and_unsigned_output_are_refused_in_production_like_environments`; `sample-run/run-refused` (0 requests for refused hosts) |
| Raw objects are immutable, encrypted, content-addressed, and reproducible from receipts. | **PASS** (immutable + content-addressed + reproducible, repo-local) / **BLOCKED_REAL_ENV** (encryption at rest is a property of the authoritative store: SSE-KMS + versioning + Object Lock are REQUIRED and verified at open time, proven against a fake client; the local test double honestly reports `encryptionAtRest: "none"`, is accepted only in recorded fixture mode, and fixture mode is refused in production-like environments) | `test_local_store_is_write_once_content_addressed_and_honest_about_itself`, `test_local_store_concurrent_identical_puts_never_share_a_staging_file`, `test_authoritative_store_requires_versioning_lock_kms_and_writes_once`, `test_authoritative_store_streams_files_and_digests_remote_objects_in_chunks`, `test_open_raw_store_refuses_without_named_credentials_and_unknown_specs`, `test_snapshot_identity_is_content_derived_and_manifests_are_validated`, `test_completed_run_lands_content_addressed_objects_and_writes_signed_evidence`, `test_identical_rerun_…`, `test_api_json_rerun_of_a_completed_run_with_the_same_run_id_is_idempotent`, `test_api_json_cancelled_mid_pagination_…` (a resumed page is READ BACK from the content-addressed zone); 0255 `raw_objects_key_guard`, `raw_snapshots_review_guard`, planted defects; `register-run` mirrors the zone's write-once manifest rule into the registry (`register-run-proof.log`) |
| SSRF, hostile redirects/files, mutable terms, and partial runs fail closed. | **PASS** | `test_corpus_downloader_url_policy.py` (33 address-policy rows, 14 URL shapes, DNS screening, rebinding, redirects, chains, credential stripping, oversize, encoding, cancellation, production refusal of the fixture seam, **the pinned TLS path with peer-certificate digest and hostname refusal**); `test_hostile_payloads_and_redirects_fail_closed_end_to_end`; `test_corrupt_archives_from_upstream_fail_closed_with_receipt_and_ledger[1|3]`; `test_corrupt_and_forged_archives_are_refused_without_raising`; `test_archive_guard_never_lets_an_exception_escape_…`; `test_unexpected_processing_errors_are_ledgered_and_the_run_still_writes_evidence`; archive bomb / traversal / nesting / special-member tests; `test_live_terms_drift_and_robots_rules_refuse_the_entry`; `test_changed_bytes_after_approval_create_a_new_snapshot_that_reenters_review`; `test_partial_run_cannot_report_complete_and_retries_are_bounded_and_recorded`; **`test_api_json_cancelled_mid_pagination_resumes_the_cursor_chain_and_lands_every_page`** (a cancelled pagination is `cancelled`, never `completed`; the resume completes it for real); `test_receipt_outcome_cannot_overstate_its_rows`; planted defects `overstated-completed`, `overstated-partial`, `outcome-column-disagrees`; `register-run-proof.log` (forged receipt refused by the CLI, forged script refused by the trigger); `archive-guard-planted-defects.log` |
| Secrets and full payloads never enter logs/evidence/Git. | **PASS** | `test_credentials_and_payloads_never_enter_logs_or_evidence`, `test_unexpected_processing_errors_…` (exception TYPE only), `test_refusal_metadata_never_carries_secrets_or_queries`, `test_receipt_refuses_credentials_queries_and_tamper`, `test_plan_run_verify_receipt_approve_and_tombstone` (key value / IP absent from CLI output and receipt), `test_register_run_…` (rendered SQL carries no payload, no key value, no address, no `AIVO_TRAINING_RECEIPT_KEY`; content-shaped keys refused); URLs stored without query, credentials by env-var NAME, `find_credential_material` scan before every receipt write; the fixture TLS key is minted per test in `tmp_path` and never committed; sample-run raw payloads removed (README lists keys); leak scan over the bundle: no hits |

## HOLD / BLOCKED_REAL_ENV

- **HOLD — no real acquisition has run.** No signed acquisition plan exists (CC-23 emits it against this
  schema), no real card is decided in a registry, the licensed-corpus register's eight sources are
  still uncarded. Everything above is proven on synthetic fixtures against a loopback server.
- **HOLD — legacy ungoverned fetch still exists.** `ml/scripts/acquire_licensed_corpus.py legacy`
  (Gutenberg / Simple English Wikipedia, no cards) runs only with
  `AIVO_ACQUISITION_ALLOW_LEGACY_UNGOVERNED=1`; a bare invocation and `legacy` without the opt-in exit 2.
  It remains the documented exemption in CC-11's `test_planted_defect_every_corpus_fetcher_consults_the_raw_zone_gate`
  (that test file is outside this write set); delete the exemption when the eight sources are carded and
  the legacy subcommand is removed.
- **HOLD (orchestrator) — migration 0255 is not journaled.** `packages/db/drizzle/meta/_journal.json`
  lists 0254 then 0256; `schema-migration-parity` fails on exactly the six CC-24 tables until the entry
  from `orchestratorActions` is inserted (scratch-copy proof: `journal-entry-proof.log`). `register-run`
  scripts can be applied only to a database that carries 0255 (`register-run-proof.sh` applies the file
  itself when the journal lacks it).
- **BLOCKED_REAL_ENV — authoritative landing zone.** `--landing s3` needs `AIVO_RAW_ZONE_BUCKET`,
  `AIVO_RAW_ZONE_KMS_KEY_ID`, `AIVO_RAW_ZONE_ACCESS_KEY`, `AIVO_RAW_ZONE_SECRET_KEY` (+ optional
  `AIVO_RAW_ZONE_ENDPOINT`, `AIVO_RAW_ZONE_REGION`) and a bucket with versioning Enabled, Object Lock
  Enabled and default `aws:kms` encryption; the store refuses any other posture. Operator command:
  `python ml/scripts/acquire_licensed_corpus.py plan --plan PLAN.json --plan-digest sha256:<hex> --registry registry.json --landing s3 --out RUN_DIR`.
  The streamed `put_object(Body=<handle>)` path and the read-back of a resumed API page (`store.get`)
  are proven against the fake client only; the first real run should confirm the object's
  `ChecksumSHA256` is accepted by the bucket (single-request put, ≤ 5 GiB per object — `maxObjectBytes`
  in every plan must stay under that).
- **BLOCKED_REAL_ENV — production signing key.** Receipts / approvals / tombstones were signed with a test
  key inside the test process only; export `AIVO_TRAINING_RECEIPT_KEY_V<N>` on the operator workstation.
- **BLOCKED_REAL_ENV — registry database.** `register-run` renders the script; applying it needs the
  registry PostgreSQL with 0255 journaled and applied (`DATABASE_URL` on the operator workstation). Here it
  is proven on a throwaway local database only.
- **BLOCKED_REAL_ENV — ed25519 upstream signatures.** Verified for real here because `cryptography` is
  importable in the shared image; CI's `ml-validate` installs only `ml/requirements-dev.txt` (no
  `cryptography`), where the test proves the OTHER posture (unavailable verifier = blocker
  `signature-unavailable`). No dependency was added. (The pinned-TLS test needs the `openssl` CLI — present
  on `ubuntu-latest` — or `cryptography`; it fails loudly, never skips, when neither exists.)
- **Orchestrator:** journal entry for 0255 (see `migration-cycle.json`); no new npm/Python dependencies;
  no workflow change (ml-validate already runs `cd ml && python -m pytest -q`); CC-25 / CC-28 consumer
  rule for `fixtureMode` / non-authoritative receipts (runbook §4) to be carried into their gates.

## Rollback

- Code: delete the new modules under `ml/src/aivo_ml/acquisition/` (`url_policy.py`, `archive_guard.py`,
  `plan_verification.py`, `landing_zone.py`, `receipts_corpus.py`, `corpus_downloader.py`,
  `registry_export.py`, `connectors/`, `schemas/`), the four `ml/tests/test_corpus_downloader_*.py` files
  and `ml/tests/fixtures/downloader/`, and revert the additive edits to
  `ml/src/aivo_ml/acquisition/__init__.py` (lazy export block), `ml/scripts/acquire_licensed_corpus.py`
  (CLI block incl. `register-run`; `legacy_main` → `main`) and
  `docs/aivo-model-program/DATASET_RELEASE_RUNBOOK.md` (the `ACQUISITION_RUNBOOK.md` link bullet). No
  other file changes behaviour.
- Database: `pnpm --filter @aivo/db run db:migrate:down` for 0255 (hand-written down proven S0==S2), then
  remove the six `acquisition*`/`raw*` tables from `packages/db/src/schema/model-program.ts` and the
  journal entry. Rows written by `register-run` scripts live only in those tables.
- Docs/evidence: remove `docs/aivo-model-program/ACQUISITION_RUNBOOK.md` and `docs/aivo-model-program/evidence/cc-24/`.
