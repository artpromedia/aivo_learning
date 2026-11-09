# Global Curriculum Authority Synchronization — Implementation Plan (as built)

- **Audited base:** `39a0a5ba0ddac93b5ae9182c9fdfa19bc053c01e`
- Written before implementation, updated to record the decisions as made.
  Read `CURRENT_STATE_AUDIT.md` first; every decision below is anchored to
  something that audit found.

## 1. Architectural placement

**The sync system populates the canonical curriculum-alignment domain
(main DB), not the curriculum-svc catalogue.** ADR 0013 already assigns
tenancy, RBAC, audit and the lifecycle tables to the TS services on the
main DB and keeps curriculum-svc a tenant-blind snapshot catalogue with a
separate optional DB. A ministry sync produces reviewable
`curriculum_versions` drafts exactly like the teacher pipeline does —
so it reuses that domain, its review states, its publication semantics and
its resolver, rather than inventing a parallel store.

**identity-svc owns both the platform APIs and the worker.** It already
owns the platform source registry (verification — the human decision the
sync gates on), the district lifecycle console, main-DB access, the
hash-chained audit rails, and a safeCron job. Adding a second service
would duplicate all of that for no gain.

**Logic lives in packages; the service wires.**
- `@aivo/curriculum-source-contract` — the frozen machine contract.
- `@aivo/curriculum-sync` — SDK + engine + adapters, DB via injected
  drizzle handle, storage via an interface, network ONLY through the
  hardened fetcher. Everything unit-testable without identity-svc.

## 2. Pipeline shape

```
schedule (safeCron leader) ──► curriculum_source_sync_runs (pending)
claim (SKIP LOCKED + lease) ──► CHECK  gates: verification (live from
                                       curriculum_sources), pause,
                                       jurisdiction kill switch, license
                                       windows — ANY blocker ⇒ status
                                       'blocked' with the full list
                        └─────► FETCH  discover() pinned parts → safeFetch
                                       each (allowlist/DNS/redirect/size/
                                       media caps) → deterministic bundle →
                                       content sha
                                       • 304 or same sha ⇒ 'unchanged'
                                         receipt, NOTHING created
                                       • same sha + same parser+normalizer
                                         version ⇒ idempotent replay
                        └─────► PARSE  source-specific, official text
                                       VERBATIM, stable upstream ids
                        └─────► NORMALIZE shared normalizer → 22 fail-closed
                                       gates (scheme registry, cycles,
                                       shrink/growth tripwires…)
                        └─────► DIFF   per-subject semantic diff vs the
                                       previous normalized draft; immutable
                                       diff document; aggregate impact
                        └─────► curriculum_versions rows (NEEDS_REVIEW) +
                                curriculum_source_diffs (pending review)
                                ── AUTOMATION ENDS HERE ──
human (content:manage): accept/reject diff → approve → publish (two-person)
human (PLATFORM_ADMIN): verify/revoke source, pause, schedule, retry, requeue
human (compliance:read): license review queue
```

Failures retry with jittered backoff (1m/10m/60m) up to 3 attempts, then
`dead_letter`; a `running` claim past its 15-minute lease is reclaimable
(stale-worker recovery); `consecutive_failures` on the connector feeds the
stale report and alerting.

## 3. Contract decisions

- Connector kinds are CLOSED and match implemented adapters only; the
  registry parity is testable (`registeredSourceIds`).
- Verification state in the descriptor **mirrors** the DB and can never be
  minted by automation; the engine re-reads `curriculum_sources` at run
  time so a revocation is effective on the very next run.
- `rights-not-established` is a KNOWN license identifier that
  unconditionally blocks — so an authority with no rights evidence is
  representable without being syncable (NG/AE ship this way).
- `modelTrainingUseAllowed` is carried but consumed by NOTHING in this
  pipeline; `trainingUseBlockers` exists so the ml/ corpus gates can ask
  the separate question. Sync never feeds a training corpus.
- `pinnedPublications` makes publication-kind connectors human-pinned by
  construction: no pins ⇒ `ConnectorBlockedError` receipt, never a crawl.

## 4. Draft mapping decision

One reviewable `curriculum_versions` draft **per canonical subject** per
sync (CCSS ⇒ math + ela; GB ⇒ math + ela + science), spanning the grade
range via `grade_level`/`grade_level_high` with native band labels; units
are (band × source grouping); objectives carry the verbatim official text,
official codes as `curriculum_objective_standards` rows born `pending`
(the existing catalogue-validation flow in review keeps sole authority
over "valid"), and the full normalization detail (upstream id, bands,
prerequisites, source anchors) in `skill_refs` + provenance. Subjects with
NO semantic change produce NO draft — an unchanged subject never re-enters
review.

`created_by` on scheduled drafts is the connector's creating operator
(accountable human), with `provenance.automated=true` + the run id;
manual runs attribute to the requesting operator.

## 5. RBAC mapping (repository equivalents of the brief's roles)

| Brief role | Repository equivalent | Enforced at |
|---|---|---|
| PLATFORM_ADMIN operates sync | wire role PLATFORM_ADMIN | `requirePlatformAdmin` on every route |
| CURRICULUM_REVIEWER | `content:manage` permission on the JWT's effective set | diff review, approve, publish, rollback |
| LEGAL/COMPLIANCE | `compliance:read` (queue) + existing licensing surface | license-review endpoint |
| District/school admins | unchanged, tenant-scoped `/api/district/*` | untouched |

Explicit permission sets are authoritative (`effectivePermissions`): a
narrowed delegated operator is refused with 403 naming the permission.

## 6. Idempotency & immutability invariants

- Run identity: `sourceId | bundleContentSha | parserVersion |
  normalizerVersion` (partial unique index) — same content + same code can
  never produce a second draft.
- Artifacts: unique `(connector_id, sha256)`, insert-only rows,
  content-addressed storage keys, `put()` refuses to overwrite different
  bytes (`ArtifactImmutabilityError`) at every backend.
- License snapshot frozen on the artifact row at retrieval time.
- Published history: supersede/rollback only ever flip `status`; row
  content and all `curriculum_version_id` pins in lesson/tutor/homework/
  assessment provenance are untouched (E2E-pinned).

## 7. Relationship to the deterministic catalogue (CCSS vendoring)

The snapshot compiler (`build_snapshot.py` + `import_ccss.py --check`)
remains the catalogue's authority and its inputs remain committed,
human-reviewed files. The sync pipeline gives the SAME source a scheduled
change detector and a review queue in the alignment domain. When a CCSS
change is approved, the runbook (`RUNBOOKS.md` §"Rebuilding the
deterministic snapshot") tells the operator to refresh the vendored files
from the retrieved immutable artifact, re-run the importer, and review the
diff — the compile gates in CI keep that path deterministic. Automating
that hand-off would move a review gate and is deliberately out of scope
(GCS-R4).

## 8. Test strategy (as landed)

- Contract: 36 (validators, gates, fixtures, schema agreement).
- curriculum-sync: 90 — 33 net-security (SSRF, rebinding pin, private-IP,
  redirects, caps, bombs, encodings, 304s), storage immutability, diff
  accuracy, 15 gate codes, adapters against vendored official CCSS +
  recorded GOV.UK fixtures + labeled synthetic NG/AE fixtures + a real PDF
  path, 8 DB-backed engine pipeline tests (unchanged/304/idempotent
  replay/blocked/dead-letter/stale-claim/https-only posture).
- identity-svc: +15-step E2E lifecycle proof (bypass attempts refused,
  two-person publish, publication event, resolver truth condition, exact
  version pin across supersede AND rollback, revocation semantics);
  full suite 382/0/0.
- CI: package suites ride `verify` automatically (workspace glob);
  DB-backed suites added to `billing-integration`; live connectors run
  ONLY in the dispatch-only workflow — ordinary PR CI never touches a live
  authority site.
