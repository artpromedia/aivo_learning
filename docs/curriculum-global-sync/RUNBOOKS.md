# Global Curriculum Authority Synchronization — Runbooks

Operator-facing procedures. Every mutation below happens through the
audited platform APIs (`/api/platform/curriculum-sync/*`,
`/api/platform/curriculum-sources/*`) — never by editing rows. All state
referenced here is queryable from the sync domain tables and the endpoints
named per section.

## 1. Onboarding a new country

1. Confirm an ADAPTER exists for the source (`GET
   /api/platform/curriculum-sync/connectors` → `registeredAdapters`).
   No adapter ⇒ engineering work first (§2) — there is deliberately no
   generic crawler to point at a ministry site.
2. Confirm the jurisdiction's grade scheme is authored in
   `packages/scoring/src/grade-scheme.ts` (unmapped schemes are listed in
   `UNMAPPED_SCHEME_CODES`). An unmapped scheme fails normalization closed.
3. Establish rights: a license the contract knows
   (`KNOWN_LICENSE_IDENTIFIERS`) with written evidence; for
   `proprietary-agreement`, the agreement reference. **No rights evidence ⇒
   author the descriptor with `rights-not-established` — it will be
   representable but blocked, which is the correct state.**
4. Author the descriptor (start from
   `@aivo/curriculum-source-contract/fixtures`) and create the connector:
   `POST /api/platform/curriculum-sync/connectors`. The platform
   `curriculum_sources` row is created UNVERIFIED.
5. Run the live verification workflow (§Live verification) and review its
   evidence artifact.
6. A platform operator verifies the source (dated human decision):
   `PATCH /api/platform/curriculum-sources/:id/verification
   {status:"verified"}`.
7. `POST .../connectors/:id/run-now`; review the resulting draft + semantic
   diff (first sync is all-adds); accept the diff, approve, and have a
   SECOND operator publish.
8. Enable the schedule: `POST .../connectors/:id/schedule {enabled:true}`.
9. District assignment of the published platform version remains a
   district decision on the existing district library surface.

## 2. Adding a connector (engineering)

1. Implement `CurriculumSourceConnector` in
   `packages/curriculum-sync/src/adapters/` — discovery must be PINNED
   (exact set ids / publication paths / pinnedPublications), parse must
   carry official text VERBATIM with stable upstream ids, and the only
   network capability is `context.safeFetch`.
2. Register it in `adapters/registry.ts`; add recorded fixtures under
   `fixtures/<jurisdiction>/` (record from the live API where lawful;
   otherwise clearly-labeled synthetic fixtures exercising the pinned
   extraction rules — NEVER paraphrased official text).
3. Ship deterministic tests: parse twice → deep-equal; normalize → zero
   gate issues; adapter-specific anchor rules.
4. Add the source's descriptor fixture to the contract package.
5. Bump `parserVersion` on ANY extraction-rule change — the engine treats
   a parser bump on unchanged content as a `parser_only` diff.

## 3. Rotating credentials

Connectors for public authorities need none (CCSS + GOV.UK are keyless).
For a future keyed source: the descriptor never stores secrets — the
engine injects auth headers from the environment by NAME. Rotate by
updating the environment secret and restarting identity-svc; the fetcher
never logs header values, so rotation needs no log hygiene pass. S3
artifact-store credentials rotate with the platform's standard
SYLLABUS_S3_* secret rotation.

## 4. Source website/API breakage

Symptoms: runs in `failed` → `dead_letter`, `consecutive_failures` ≥ 3 on
the connector, the stale report (`GET .../stale`) flags it.

1. `GET .../runs/:runId` — the typed `error_code` says what broke
   (`fetch_http_status`, `fetch_media_type_mismatch`,
   `fetch_host_not_allowlisted`, `parse_failed`…). Error meta is redacted
   by construction; correlate with the sync event ledger.
2. Upstream outage → wait; `POST .../runs/:runId/requeue` after recovery.
3. Structure change (parse_failed, content shrink/growth gate) → treat as
   §7 Unexpected source changes.
4. A GB collection-membership failure (`connector_descriptor_incomplete`
   naming the publication) means GOV.UK moved/withdrew a programme —
   re-verify the publication paths by hand before re-pinning.
5. If the authority now serves from a different host: that is a
   DESCRIPTOR change (edit → re-validate → a human re-verifies the source)
   — the allowlist is never widened operationally. Host/TLS identity
   changes should be treated as potential compromise until verified.

## 5. License revocation / expiry

- Queue: `GET .../license-review` (`compliance:read`) — expired, expiring
  within the horizon, not-yet-effective, `rights-not-established`.
- Expiry blocks the pipeline automatically (fail-closed at run time).
- On revocation by the rights holder: `PATCH
  /api/platform/curriculum-sources/:id/verification {status:"revoked",
  note, endActiveAssignments:true}` — refuses (409) until the operator
  explicitly decides about live assignments; ends them with
  `ended_reason: source_revoked`, pauses every connector on the source,
  and the next run (if forced) is `blocked`. Historical lesson provenance
  is untouched. Districts see ended assignments through their existing
  library views and decide replacements — learners are never silently
  disconnected, and nothing auto-reassigns.

## 6. Parser failure

`error_code: parse_failed` or `normalization_gate_failed` (the run's
`error_meta.issues` lists every gate that tripped).

1. Fetch the immutable raw artifact (`GET .../artifacts/:id` → storage
   key) and reproduce locally against the adapter tests.
2. Fix extraction rules; bump `parserVersion`; PATCH the connector
   descriptor; `run-now`. The idempotency key includes the parser version,
   so the fixed parser re-processes the same content into a fresh draft
   with a `parser_only`/`content` diff as appropriate.
3. Never hand-edit a draft to "fix" parser output — reject its diff and
   re-run under the fixed parser.

## 7. Unexpected source changes

The shrink/growth tripwires (`content_shrink_exceeded` /
`content_growth_exceeded`) fail the run rather than creating a
mostly-deleted draft. On a legitimate large change (e.g. a full curriculum
replacement):

1. Confirm against the authority's own publication that the change is
   real (the diff document shows exact adds/removes with anchors).
2. Re-run after review; if the change is genuine, the reviewer accepts
   the resulting large diff EXPLICITLY — the tripwire exists so scale is a
   human decision. (Thresholds are engine parameters; loosening them for
   one run is a code-reviewed change, not an env flip.)
3. A change in authority host or TLS identity → §4.5 posture.

## 8. Rollback

- Published synced version misbehaving:
  `POST .../versions/:currentId/rollback {toVersionId, reason}` — current
  → SUPERSEDED, target (a SUPERSEDED/APPROVED prior version of the same
  source+subject) → PUBLISHED. Resolution follows on the next lesson start
  (the resolver is deliberately uncached). Assignments keep pointing at
  their pinned version ids; district-scope assignment changes remain
  district decisions.
- Infrastructure rollback: `AIVO_CURRICULUM_SYNC_WORKER=off` stops
  execution fleet-wide (rows queue harmlessly); per-connector pause and
  the jurisdiction kill switch (`AIVO_CURRICULUM_SYNC_PAUSED_JURISDICTIONS`)
  narrow it; migration 0213 has a reviewed, exercised down.

## 9. Disaster recovery

- **Domain tables**: standard main-DB PITR; every stage transition is also
  in the append-only `curriculum_source_sync_events` ledger and the
  hash-chained `admin_audit_log`.
- **Artifacts**: content-addressed under
  `curriculum-sync/<sourceId>/<kind>/<sha256>.json` in the SYLLABUS_S3_*
  bucket — re-derivable identity (the sha is in the DB row), so a restored
  DB can verify artifact integrity byte-for-byte.
- **Lost artifact store**: raw artifacts for still-published upstream
  content can be re-fetched (new run; identical content ⇒ identical
  content sha ⇒ artifact row reattaches); artifacts for content the
  authority no longer serves are only in backups — the bucket must be in
  the standard backup set.
- **Worker fleet loss**: nothing is lost; pending runs are claimed on the
  next tick, `running` claims expire their lease and are reclaimed.

## 10. Rebuilding the deterministic snapshot (CCSS hand-off)

When a CCSS sync draft is approved and published and the CATALOGUE should
follow:

1. Fetch the approved run's raw artifact; its `parts` are the exact
   official standard-set JSONs (per-part sha256 in provenance).
2. Replace the corresponding files under
   `packages/content-pack/data/sources/ccss/` with those parts, verbatim.
3. `python services/curriculum-svc/scripts/import_ccss.py` then
   `python services/curriculum-svc/scripts/build_snapshot.py`; review the
   diff (this is a review gate, deliberately human).
4. Commit; CI's `--check` gates keep the chain deterministic. The new
   `curriculumVersion` (cv-hash) changes only if content changed.

## Alert conditions → where to look

| Alert | Source of truth | First move |
|---|---|---|
| Source stale beyond SLA | `GET .../stale` (`staleBySla`) | §4 |
| ≥3 consecutive failures | connector `consecutive_failures` / stale report (`failing`) | §4 |
| Dead-letter run | runs?status=dead_letter | §4 / §6, then requeue |
| Authority host/TLS change | fetch errors `fetch_host_not_allowlisted` / TLS `fetch_connection_error` | §4.5 |
| License near expiry / expired | `GET .../license-review` | §5 |
| Major content shrink | run `normalization_gate_failed` + `content_shrink_exceeded` | §7 |
| Publication backlog | `GET .../review-queue` age | review staffing |
| Read-model concerns | none to reload — the resolver reads the domain tables uncached by design | ADR 0013 §Decision 3 |
