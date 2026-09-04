# Acquisition Runbook — the immutable, rights-gated downloader and raw landing zone (CC-24)

- **Base SHA:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (branch `claude/implement-prompts-2uba3c`)
- **Code:** `ml/src/aivo_ml/acquisition/` — `plan_verification.py` (signed plan contract +
  the CC-11 raw-zone gate), `url_policy.py` (SSRF / DNS-rebinding / redirect / size / credential
  defences), `archive_guard.py`, `connectors/{http_bulk,api_json}.py`, `landing_zone.py`
  (write-once content-addressed raw zone; local test double + authoritative S3 store),
  `receipts_corpus.py` (signed receipt + exclusion ledger), `corpus_downloader.py`
  (`acquire_corpus()`), `registry_export.py` (`register-run`: RUN_DIR → the idempotent SQL script
  that ingests a run into the 0255 ledger); the plan schema `ml/src/aivo_ml/acquisition/schemas/acquisition_plan.schema.json`;
  CLI `ml/scripts/acquire_licensed_corpus.py`; registry migration
  `packages/db/drizzle/0255_acquisition_ledger.sql` (+ hand-written down) mirrored in
  `packages/db/src/schema/model-program.ts`.
- **Status:** implemented and proven on loopback fixtures only (`ml/tests/test_corpus_downloader_*.py`,
  `docs/aivo-model-program/evidence/cc-24/`). **No real source has been acquired**: no signed
  acquisition plan exists yet (CC-23), no card is decided in a real registry, and the
  authoritative object store is `BLOCKED_REAL_ENV` here (no credentials). The local store is a
  test double and says so on every receipt (`landingZone.authoritative: false`, `fixtureMode: true`).

## 1. What may run, and in which order

Nothing touches the network until every gate below holds; a refusal writes a `failed` receipt
naming every reason and fetches nothing.

| # | Gate | Where | Refusal (receipt `issues` / ledger `reason`) |
|---|---|---|---|
| 1 | Plan schema + cross-field rules (dates, budgets, connector config, network policy, unique entries, every URL inside its own allowlist) | `plan_verification.validate_plan_document` | `plan-invalid:<path>:<rule>` |
| 2 | Pinned digest: the operator passes the digest CC-23 published; the canonical payload must hash to it | `verify_plan` | `plan-digest-not-pinned`, `plan-digest-mismatch` |
| 3 | HMAC signature over the payload (`AIVO_TRAINING_RECEIPT_KEY_V<N>`); no keyring = UNVERIFIABLE | `verify_plan` | `plan-unsigned`, `plan-signature:signature-unverifiable`, `plan-signature:signature-mismatch` |
| 4 | Approvals: each a signed document over `(planId, entriesDigest)`, signer = approver; a plan with any training-like entry needs **two distinct approvers** holding `legal-compliance` / `platform-admin` | `verify_plan` | `approvals:training-acquisition-needs-2-distinct-rights-reviewers:<n>`, `approvals[i]:entries-digest-mismatch`, `approvals[i].signature:*` |
| 5 | Validity window `issuedAtUtc ≤ now ≤ validUntilUtc` (≤ 180 days) | `verify_plan` | `plan-not-yet-valid`, `plan-expired` |
| 6 | Landing zone is authoritative, or `fixture_mode` is explicitly recorded | `acquire_corpus` | `landing-zone-not-authoritative` |
| 7 | Per entry, against the LIVE card registry: card current; card digest = the one the plan was approved against; licence / robots snapshot digests = the terms the reviewers saw; not revoked; not tombstoned in the zone; `raw_zone_download_blockers` (CC-11: HOLD / REJECTED / undecided / revoked / robots-forbidden never fetch); effective classification admitted for the purpose; training purposes additionally pass the chain-aware training gate (two-person grant, descendants excluded by id, terms window) | `plan_verification.entry_card_blockers` | ledger row `source-card-gate:<first blocker>` with every blocker in `detail` |

Purpose → admitted effective classification (`PURPOSE_ADMITTED_CLASSIFICATIONS`):
`model_training` → `TRAINING_CANDIDATE` only; `kt_policy_research` → `TRAINING_CANDIDATE`,
`KT_POLICY_RESEARCH_CANDIDATE`; `reference_retrieval` → `TRAINING_CANDIDATE`,
`REFERENCE_OR_RAG_ONLY`, `KT_POLICY_RESEARCH_CANDIDATE`; `evaluation` → `EVALUATION_ONLY`.
`REFERENCE_OR_RAG_ONLY` and `EVALUATION_ONLY` can never be acquired for training.

## 2. The signed acquisition plan (what CC-23 emits)

Schema: `ml/src/aivo_ml/acquisition/schemas/acquisition_plan.schema.json` (`planVersion` `1.0.0`),
validated by the same fail-closed Draft-7 subset evaluator the training-source cards use — an
unknown schema keyword is a refusal, never a skip.

```json
{
  "planVersion": "1.0.0",
  "planId": "acq-plan-2026-09-first-wave",
  "issuedAtUtc": "…", "validUntilUtc": "…", "issuedBy": "cc-23-consolidation",
  "sourceDecisionLedgerDigest": "sha256:…",
  "budgets": {"maxTotalBytes": …, "maxTotalDocuments": …, "maxTotalRequests": …,
              "spend": {"maxUnits": …, "unitsPerRequest": …, "unitsPerMebibyte": …}},
  "approvals": [{"approver": "<opaque id>", "role": "legal-compliance", "approvedAtUtc": "…",
                 "entriesDigest": "sha256:…", "rationale": "…", "signature": {…sign_document…}}, …],
  "entries": [{
    "entryId": "e-0001",
    "sourceCardId": "…", "sourceCardVersion": "…", "sourceCardDigest": "sha256:…",
    "licenceSnapshotSha256": "<64 hex>", "robotsSnapshotSha256": "<64 hex, optional>",
    "purpose": "model_training", "modelFamilies": ["aivo-educore"],
    "authorityId": "…", "authorityVersion": "…",
    "connector": {"kind": "http_bulk" | "api_json", "version": "1.0.0", "config": {…}},
    "network": {"allowedSchemes": ["https"], "allowedHosts": ["host[:port]"], "allowedPathPrefixes": ["/…/"],
                "allowedMethods": ["GET"], "allowedContentTypes": ["text/plain", …], "maxRedirects": 3,
                "connectTimeoutSeconds": 10, "readTimeoutSeconds": 60, "totalTimeoutSeconds": 600,
                "auth": {"headerName": "Authorization", "envVar": "AIVO_ACQ_TOKEN_X"}},
    "budgets": {"maxDocuments": …, "maxBytes": …, "maxObjectBytes": …, "maxRequests": …,
                "rateLimitPerMinute": …, "concurrency": 1, "maxRetries": 2},
    "archiveBounds": {"maxDecompressedBytes": …, "maxRatio": 100, "maxMembers": …, "maxNestingDepth": 1},
    "stopConditions": {"maxFailures": 0, "maxConsecutiveFailures": 0, "stopOnChecksumMismatch": true, "stopOnTermsChange": true},
    "termsCheck": {"url": "https://…/licence", "expectedSha256": "<64 hex>"},
    "expectedExclusions": ["<descendant source id>", …]
  }],
  "signature": {"alg": "hmac-sha256", "keyVersion": 1, "signer": "…", "signedAt": "…", "payloadSha256": "sha256:…", "signature": "…"}
}
```

- `plan_digest(doc)` = `payload_digest(<doc without signature>)` — the value CC-23 publishes and
  the operator pins with `--plan-digest`.
- Connector configs: `http_bulk` names exact object URLs (optional `expectedSha256`, `checksumUrl`,
  ed25519 `signature`, media/kind hints); `api_json` names one endpoint, a STATIC signed query,
  `itemsPath`, `cursorPath` + `cursorParam`, `maxPages`. Every URL (objects, sidecars, signature
  files, terms page, endpoint) must already pass the entry's own allowlist or the plan is invalid.
- Helpers for CC-23: `sign_plan`, `make_plan_approval`, `entries_digest` in `plan_verification.py`.

## 3. Network policy (`url_policy.py`) — default deny

Python twin of `packages/curriculum-sync/src/net/{ip-policy,safe-fetch}.ts`. Exact scheme (https
only), host (optional port), segment-aware path-prefix, method and bare media-type allowlists —
no wildcards. Every DNS answer of every hop is screened (loopback, link-local incl. cloud
metadata, RFC1918, CGNAT, reserved/test/benchmark/documentation, multicast, broadcast, IPv6
unique-local, and the IPv4-mapped / NAT64 / deprecated v4-compatible embeddings); one blocked
answer fails the fetch. The socket connects to the exact screened address while `Host` and TLS
SNI/certificate validation stay on the hostname (`PinnedHTTPSConnection`) — a rebinding answer
never moves the connection. Redirects are re-validated from scratch, bounded by `maxRedirects`;
the credential (injected by environment-variable NAME) rides only to the origin host and is
dropped for the rest of the chain the moment a hop leaves it. Bodies stream through an
incremental sha256 with the byte cap enforced before each chunk is written; `Content-Encoding`
other than identity is refused; `Retry-After` is honoured but capped at 120 s. Refusals are
typed and redacted (`UrlRefused.code`, `meta` = hosts / codes / counts only).

Fixture seam: `FixtureOverrides(allow_insecure_http, allowed_addresses, resolver)` downgrades the
TRANSPORT to plain http for explicitly allowed loopback addresses and stubs DNS; it is refused
when `NODE_ENV` / `ENV` / `AIVO_ENV` is production or staging (CLI: `--fixture-host-address`).

## 4. Landed bytes: verification, archive guard, landing zone

- Declared checksum (`expectedSha256`), `.sha256` sidecar, or ed25519 signature (`cryptography`;
  an unavailable verifier is a blocker `signature-unavailable`, never a warning) — a mismatch
  deletes the staged bytes and, with `stopOnChecksumMismatch`, halts the entry.
- `archive_guard.inspect_archive` (by magic bytes; guard version `1.1.0`): bounded streaming
  decompression for gzip/bz2/xz (every member of a concatenated stream counted; a truncated
  stream or trailing garbage is `archive-corrupt`), zip/tar member counts, declared sizes,
  ratio, nesting depth, traversal / absolute / special members, encrypted zip members;
  zstd/7z/rar refused outright. Memory is bounded independently of the plan's
  `maxDecompressedBytes` (streams and nested members are spooled — 8 MiB in memory, then a
  temporary file bounded by the budget; tar archives are iterated from their handle; only a
  512-byte probe is read per member). Corrupt or forged archives — bad CRC, forged sizes,
  local/central name mismatch, truncated headers, unsupported methods — are `archive-corrupt:…`
  issues, never exceptions: the guard is the last line of defence and the object is refused.
- Anything that still raises while an object or an entry is processed (a parser, a store
  fault, a stdlib surprise) becomes a `failed` exclusion row `object-processing-error:<Type>` /
  `entry-processing-error:<Type>` (exception TYPE only — a message could quote payload or URL
  fragments), the staged `.part` is deleted, and the run still writes its signed receipt and
  ledger. Objects already landed stay in the zone and the checkpoint; the run is at most
  `partial`.
- An API page (`api_json`) is additionally PARSED before it lands: the cursor and the item count
  are read from the staged bytes, the items are charged to the entry and plan document budgets,
  and a page that would exceed the signed document budget — or whose cursor is unsafe / whose
  body is unparseable — is refused as a whole (`budget-exceeded:documents:…`, `parser:…`):
  never in the zone, never in a snapshot. Landed material therefore never exceeds the signed
  document budget by even one page.
- Landing zone keys (closed layout, every segment path-safe):
  `raw/<source_card_id>/<version>/<sha256>` (bytes as served),
  `snapshots/<sid>/<ver>/<snapshot_id>.json`, `approvals/<sid>/<ver>/<snapshot_id>/<digest>.json`,
  `tombstones/<sid>/<ver>/<digest>.json`, `receipts/<run_id>/<digest>.json`,
  `ledgers/<run_id>/<digest>.exclusions.jsonl`. A key is written ONCE (identical re-put is a
  no-op; different bytes are `WriteOnceViolation`); a `raw/` key's digest is checked on write and
  on read (`ObjectCorrupt`).
- Stores: `local:<dir>` — the test double, `authoritative: false`, `encryptionAtRest: "none"`,
  accepted only with `--fixture-mode` (recorded on the receipt as `fixtureMode: true` and
  `landingZone.authoritative: false`). `--fixture-mode`, `--allow-unsigned` (library:
  `RunOptions.fixture_mode` / `allow_unsigned`) and the fixture network seam are TEST
  relaxations: all three are refused before any request when `NODE_ENV` / `ENV` / `AIVO_ENV`
  is `production`, `prod` or `staging` (CLI exit 2; library
  `fixture-mode-forbidden-in-production-like-environment`,
  `unsigned-output-forbidden-in-production-like-environment`,
  `fixture-overrides-forbidden-in-production-like-environment`). **Downstream rule (CC-25 /
  CC-28):** a receipt with `fixtureMode: true` or `landingZone.authoritative: false` describes
  bytes on a Pod filesystem and must be refused as an input to any real normalization run or
  dataset release — only `authoritative: true` (`encryptionAtRest: sse-kms`) receipts qualify.
  `s3` — the authoritative store
  (boto3): opening it requires `AIVO_RAW_ZONE_BUCKET`, `AIVO_RAW_ZONE_KMS_KEY_ID`,
  `AIVO_RAW_ZONE_ACCESS_KEY`, `AIVO_RAW_ZONE_SECRET_KEY` (+ optional `AIVO_RAW_ZONE_ENDPOINT`,
  `AIVO_RAW_ZONE_REGION`) and verifies bucket posture — versioning **Enabled**, Object Lock
  **Enabled**, default encryption **aws:kms** — before any write; every put is a conditional
  (`If-None-Match: *`) SSE-KMS write with a SHA-256 checksum. Missing credentials =
  `RealObjectStoreUnavailable` → `BLOCKED_REAL_ENV`, never a fallback.
- Snapshot identity `raw-<sha256(sourceCard, version, sorted object digests, terms digests)[:32]>`:
  identical re-acquisition = the same snapshot (idempotent); any change of bytes or terms = a NEW
  snapshot in `awaiting_review`. Divergence from the reviewed evidence is recorded
  (`content-sha256-changed`, `etag-changed`, `final-url-changed`, `redirect-host-changed`,
  `differs-from-approved-snapshot:<id>`), the entry is `landed_review_required`, and the run is
  at most `partial`. An approved snapshot is never overwritten (write-once) — only tombstoned or
  superseded by a new id.
- Approvals (`approve-snapshot`): `legal_rights` + `educational_data`, two distinct opaque
  approver ids, each a signed document over the exact snapshot digest; unverifiable approvals
  count as absent. Tombstones (`tombstone`, `propagate-revocations`): signed, append-only,
  edition-exact; a tombstoned edition refuses approvals and any further acquisition. The registry
  twin (`raw_snapshot_tombstone()` in 0255) is the DB hook.

## 5. Receipt, ledger, checkpoint, budgets

Every run writes `receipt.json` (signed `CorpusAcquisitionReceipt`, digest =
`digest_of(<whole document>)` = what CC-28's `--receipts` expects), `exclusions.jsonl`, a
`checkpoint.json`, and one CC-25-shaped snapshot manifest per entry
(`snapshotManifestVersion 1.0.0`, `acquisitionPlanDigest`, `acquisitionReceiptDigest`, objects
with `objectKey == path`, `sourceCardId/Version`, `authorityId/Version`). Per object: content
address, size, media type, HTTP status, canonical requested/final URLs (no query — its digest
is kept), redirect hosts, ETag / Last-Modified, retrieval UTC, reproducibility headers,
TLS peer-certificate digest, attempts + retry history, checksum / signature verification,
archive-guard version, connector + parser versions.

Outcome honesty (`derived_outcome`, mirrored by the `acquisition_run_outcome_honest` trigger):
`completed` only when every planned object of every entry landed and nothing was refused /
failed / cancelled; `partial` when some landed; `failed` when nothing landed; `cancelled` when
cancelled. A receipt claiming more than its rows support fails `validate()` and the INSERT.

Budgets: requests and (for bulk objects) documents are reserved BEFORE each request; the byte
budget is RESERVED before any byte crosses the wire — one atomic grant from the entry meter
(`maxBytes`) and then the plan meter (`maxTotalBytes`), both bounded by the remaining spend
room (`spend.unitsPerMebibyte`), never more than `maxObjectBytes` — and that grant is the hard
cap of the fetch, so N concurrent workers share what remains instead of each seeing all of it.
After the fetch the grant is settled to the bytes the wire actually carried: a landed object
charges its size, a refused or retried stream charges exactly the bytes it accepted before it
was stopped (`transferred`; a body that outgrows a grant smaller than `maxObjectBytes` is
`budget-exceeded:bytes` and stops the entry), and a fetch that never went out because its grant
was zero gives its request / document reservation back. `budgetsConsumed.bytes` on the receipt
is therefore the wire, never just the landed objects, and it never exceeds the signed budget
(the fetcher reads at most one probe byte past a grant to detect an oversized close-delimited
body; that byte is never accepted or charged). The same reservation covers robots.txt, terms
and checksum / signature sidecar fetches. `rateLimitPerMinute` is a per-entry token bucket;
`concurrency` (1..8) bounds the worker pool; retries repeat only transient failures up to
`maxRetries`, each attempt under its own reservation and recorded in `retryHistory` with the
bytes it transferred. Cancellation is honoured between chunks and objects (`outcome: cancelled`).

A resumed run (`--run-id`) restores the plan meter AND every entry meter from the checkpoint
(`checkpointVersion 1.1.0`: landed objects with their item counts, consumed budgets per entry),
verifies each checkpointed object is still in the zone and never re-fetches or re-charges it;
a landed API page is READ BACK from the content-addressed zone (verified on read) and parsed
again, so the cursor chain continues exactly where the interrupted run stopped — every page of
a cancelled-then-resumed pagination lands, and re-running a completed run under its run id is
idempotent (same snapshot id, every page `resumed`, not one request). The receipt records
`resumed`.
Secrets never enter logs, receipts, ledgers or snapshots: URLs lose their query, credentials
ride by NAME, refusal metadata is redacted at the source, and the receipt is credential-scanned
before it is written.

## 6. CLI

```
python ml/scripts/acquire_licensed_corpus.py verify-plan --plan PLAN.json --plan-digest sha256:<hex>
python ml/scripts/acquire_licensed_corpus.py plan --plan PLAN.json --plan-digest sha256:<hex> \
    --registry registry.json --landing s3 --out RUN_DIR [--run-id acqrun-<hex>]
python ml/scripts/acquire_licensed_corpus.py verify-receipt RUN_DIR/receipt.json
python ml/scripts/acquire_licensed_corpus.py approve-snapshot --landing s3 --source-card-id ID --version V \
    --snapshot-id raw-<hex> --kind legal_rights|educational_data --approver <opaque id> --rationale "…"
python ml/scripts/acquire_licensed_corpus.py tombstone --landing s3 --source-card-id ID --version V --reason "…" --actor <id>
python ml/scripts/acquire_licensed_corpus.py propagate-revocations --landing s3 --registry registry.json --actor <id>
python ml/scripts/acquire_licensed_corpus.py register-run --run-dir RUN_DIR --plan PLAN.json \
    --registered-by <opaque operator id> [--landing s3] [--out RUN_DIR/register-run.sql]
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f RUN_DIR/register-run.sql
```

`register-run` is the ingestion path into the registry mirror (migration 0255): it cross-checks
RUN_DIR (the signed receipt must verify, the plan must hash to the receipt's plan digest, the
ledger file to the receipt's ledger digest, every snapshot manifest must validate and name the
receipt, the plan and its entry, nothing may carry a content-shaped key) and renders ONE
idempotent SQL script — every value dollar-quoted under a random tag proven absent from the
data, every INSERT `ON CONFLICT DO NOTHING` on its natural key, snapshots inserted
`awaiting_review` with the `approved` transition emitted only when the zone holds both verified
approval kinds from two distinct reviewers (with `--landing`). `aivo-ml` carries no database
driver on purpose: the operator applies the script with `psql` (the script is one transaction),
and the server's own guards (`acquisition_run_outcome_honest`, `raw_snapshots_review_guard`,
`raw_objects_key_guard`, the append-only and no-content triggers) decide — a forged script is
refused as a whole. Proof on a throwaway database:
`docs/aivo-model-program/evidence/cc-24/register-run-proof.sh`.

Exit codes: 0 completed / valid; 1 refused, partial, failed, cancelled or invalid (the receipt or
`issues` say why); 2 usage, missing inputs, `BLOCKED_REAL_ENV` store, or `--fixture-mode` /
`--fixture-host-address` in a production-like environment (refused before anything loads). The pre-registry fetch (Project Gutenberg / Simple English
Wikipedia, no cards, no plan) is the documented ungoverned exemption: it runs only as `legacy`
with `AIVO_ACQUISITION_ALLOW_LEGACY_UNGOVERNED=1`, and remains listed in
`test_planted_defect_every_corpus_fetcher_consults_the_raw_zone_gate` until those eight sources
are carded and planned.

## 7. Real-environment steps (operator) — `BLOCKED_REAL_ENV` here

1. Provision the raw landing zone bucket with versioning, Object Lock (compliance) and a default
   SSE-KMS key; export the four `AIVO_RAW_ZONE_*` credentials on the operator workstation.
2. Export `AIVO_TRAINING_RECEIPT_KEY_V<N>` (the production signing key) for the same shell.
3. Obtain CC-23's `approved-acquisition-plan.json` and its published digest; run `verify-plan`.
4. `source_cards.py import` the decided cards into `registry.json` (or export from model-serving-svc).
5. `plan … --landing s3 --out RUN_DIR`; archive `RUN_DIR` (receipt, ledger, snapshots) as evidence.
6. Review each landed snapshot; record `approve-snapshot` twice (legal + educational, distinct
   reviewers). Only approved snapshots are inputs to `normalize_snapshot.py` (CC-25).
7. Journal migration 0255 (orchestrator), then `register-run … --landing s3` for each RUN_DIR
   and apply the rendered script with `psql -v ON_ERROR_STOP=1 -f` against the registry
   database (re-apply after `approve-snapshot` to record the approvals and the `approved`
   transition; re-application is idempotent).

## 8. Tests (all loopback / offline)

`ml/tests/test_corpus_downloader_url_policy.py` (address policy, URL shapes, DNS screening and
rebinding pinning, redirects to private / metadata / unlisted hosts, chains over max, credential
stripping incl. bounce-back, oversized declared and undeclared bodies, content-type / encoding /
status / 304, cancellation mid-stream, rate limiter, production refusal of the fixture seam, the
REAL pinned TLS path against a loopback TLS listener with a certificate minted at test time —
peer-certificate digest recorded, a hostname the certificate does not name refused),
`test_corpus_downloader_plan_and_zone.py` (schema, signature, digest pin, approvals, window,
structural rules, the card gate matrix, descendant laundering, store write-once / corruption,
snapshot identity + CC-25 compatibility, approvals, tombstones + revocation propagation, the
authoritative store's posture, conditional STREAMED writes and chunked remote digests against
a fake client, receipt honesty and credential scanning, archive bombs / traversal / nesting /
special members, corrupt and forged archives — bad CRC, forged sizes, name mismatch,
truncated tar and tar.gz, multi-member gzip bomb, trailing garbage — refused without an
exception, the guard's last line of defence, tamper reported alongside structural problems,
concurrent identical puts on the local store, the fixture clock anchored to the real clock),
`test_corpus_downloader_runs.py` (end to end: completed run and evidence, refusals before any
request, non-training cards for training, unapproved version / stale digest, budgets, wrong
checksum, sidecar + ed25519, hostile payloads and redirects, corrupt archives from upstream
with receipt + ledger + no `.part` left behind at concurrency 1 and 3, unexpected object /
entry processing errors ledgered by type, fixture mode / unsigned output refused in
production-like environments, changed bytes after approval, idempotent re-run, partial +
retries, cancellation + resume, concurrency, API pagination — the over-budget page refused
before it lands, cancel mid-pagination then resume landing every page with the same snapshot
as an uninterrupted run, idempotent re-run of a completed API run, concurrent workers sharing
ONE byte budget on the wire (kernel-side byte count ≤ budget + one reader block per response),
refused-stream bytes charged, spend bounding the grant — terms / robots drift, tombstoned and
revoked sources, secrets never in logs or evidence, the planted-defect wiring guard),
`test_corpus_downloader_cli.py` (the CLI as a subprocess, incl. both test relaxations refused
with exit 2 under `NODE_ENV` / `ENV` / `AIVO_ENV`, and `register-run`: idempotent guarded SQL,
approvals and the approved transition only with both kinds, tampered receipt / foreign plan /
tampered ledger / email-shaped operator id refused).

The fixture harness (`ml/tests/fixtures/downloader/harness.py`) anchors every instant to the
real clock at import (decisions −8 h / −7 h, plan issue −1 h, expiry +90 days): the end-to-end
and CLI suites verify the plan window against `datetime.now`, so a fixed expiry would have
silently failed every proof after that date. `test_harness_clock_is_anchored_to_the_real_clock`
guards it.
