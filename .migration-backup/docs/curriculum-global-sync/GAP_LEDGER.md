# Global Curriculum Authority Synchronization — Gap Ledger

- **Audited base:** `39a0a5ba0ddac93b5ae9182c9fdfa19bc053c01e`
- **Companion:** `CURRENT_STATE_AUDIT.md` (what was real; not reimplemented)
- Status values: `open`, `closed@<work>`, `blocked-external` (truthfully
  waiting on something outside this repository).

Every row was VERIFIED against source at the audited base.

## Closed by this change

| id | Verified gap | Status |
|---|---|---|
| GCS-1 | No machine contract for curriculum sources: `curriculum_sources` carried free-form `source_url` + a validated-but-flat `licensing` jsonb; no connector kinds, host allowlists, transfer bounds, parser/normalizer versions, cadences, or separated instructional-vs-training rights anywhere | closed — `@aivo/curriculum-source-contract` (closed vocabularies, issue-list validator, fail-closed sync gates incl. `rights-not-established`, Zod schemas + JSON Schema artifacts, 4 launch fixtures, 36 tests) |
| GCS-2 | No durable sync domain: nothing represented a scheduled check, a retrieved artifact, or a source diff; `curriculum_parse_jobs` is upload-parsing and must not be overloaded | closed — migration 0213 (5 tables: connectors, sync_runs, artifacts, diffs, sync_events) with reviewed down, journal entry, up→down→up exercised on Postgres 16, exported via `@aivo/db` |
| GCS-3 | No hostile-input fetcher: no SSRF guard, no DNS-rebinding defense, no redirect re-validation, no streamed size caps, no decompression bounds anywhere in the repo | closed — `@aivo/curriculum-sync` `net/` (default-deny address policy incl. v4-mapped/NAT64 embeddings, pinned-address connects, bounded redirects/timeouts/bytes, media-type validation, typed redacted errors; 33 tests) |
| GCS-4 | No connector SDK or execution engine (discover/fetch/parse/normalize, idempotency, retries, dead-letter, stale-claim recovery, unchanged receipts) | closed — `@aivo/curriculum-sync` engine (SKIP LOCKED claims + lease recovery, jittered backoff → dead_letter, content-sha + parser/normalizer idempotency keys, ETag/Last-Modified 304 fast path, blocked receipts naming every gate; 8 DB-backed pipeline tests) |
| GCS-5 | CCSS refresh was manual vendoring only (fetch by hand, re-run importer, commit) | closed (sync path) — `CcssConnector` pins the 18 official set ids from the vendored artifacts and turns refresh into a scheduled, change-detecting, review-gated pipeline; the deterministic snapshot vendoring path REMAINS the catalogue's authority (see IMPLEMENTATION_PLAN §7 for how the two relate) |
| GCS-6 | No England connector | closed (fixture-verified + live-reachable) — `GbNationalCurriculumConnector` over the documented GOV.UK Content API, pinned programmes + extraction anchors, recorded live fixtures (944 statutory statements), OGL v3.0 attribution carried |
| GCS-7 | No Nigeria/UAE connectors | closed (adapter + fixture contract), **blocked-external** for operation — pdf_publication adapters with pinned extraction rules exist and are tested against labeled synthetic fixtures + a real PDF text path; the descriptors ship `rights-not-established` + paused, and `discover()` blocks without human-pinned publications. External requirement (exact): a written NERDC / UAE MoE rights agreement recorded on the source licensing, then operator-pinned official publications |
| GCS-8 | No normalization gates for authority content (framework identity, scheme resolution, duplicate/unknown ids, cycles, shrink/growth tripwires, license fail-closed) | closed — `normalize/gates.ts` (22 gate codes, every gate fail-closed, rides the platform grade-scheme registry; 15 tests) |
| GCS-9 | No semantic diff or impact analysis for source changes | closed — per-facet semantic diff (upstream-id matched, position-independent) + immutable content-addressed diff documents + aggregate-only impact counts (8 + engine tests) |
| GCS-10 | No platform APIs for sync operation or synced-draft review; no rollback; revocation did not touch automation | closed — 24 typed identity-svc routes with refined permissions, two-person publish, diff-acceptance gate, rollback with reason, revocation → connector pause; 15-step E2E green |
| GCS-11 | No worker | closed — `identity.curriculum-source-sync` safeCron job (registered, leader-elected, `AIVO_CURRICULUM_SYNC_WORKER=off` lever) |
| GCS-12 | No live-connector verification path separate from PR CI | closed — `.github/workflows/curriculum-live-connectors.yml` (workflow_dispatch only) + `packages/curriculum-sync/scripts/live-verify.mjs` dry-run evidence tool |

## Open / blocked-external (honest remainders)

| id | Remainder | Status |
|---|---|---|
| GCS-R1 | NERDC + UAE MoE operation | **blocked-external**: rights agreements + officially obtained publications; the platform is ready the day both exist (pin publications → verify source → enable schedule) |
| GCS-R2 | Staging live verification of CCSS + GB connectors | open (ops): the live workflow exists and the endpoints were verified reachable from this environment on 2026-08-11, but a STAGING run with the staging egress policy has not been executed — release acceptance criterion 4 is therefore not yet met (see final report) |
| GCS-R3 | Platform-admin UI for the new APIs | open (product lane): the curriculum-ops console renders the existing feeds; sync surfaces (connector table, review queue, diff viewer) are an apps/platform-admin task. The APIs are complete and typed |
| GCS-R4 | Catalogue-side consumption of approved synced artifacts (regenerating `catalogue.imported.json` from an approved artifact instead of hand-vendored files) | open (deliberate): the snapshot compiler's inputs stay human-reviewed committed files; the runbook documents the human step. Automating it would move a review gate, so it needs its own decision |
| GCS-R5 | Prometheus-native metrics export | open (small): the engine emits through the injectable SyncMetrics seam (log-backed in identity-svc today); binding to a Prometheus registry is wiring, not design. The alert conditions are all queryable from the domain tables now (stale report, consecutive_failures, dead_letter counts, license horizon) |
| GCS-R6 | Jurisdiction kill switch UI | open (small): the switch exists (env `AIVO_CURRICULUM_SYNC_PAUSED_JURISDICTIONS` read per run + per-connector pause APIs); a bulk "pause jurisdiction" button is product-lane UI |
