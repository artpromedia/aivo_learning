# Scratch Pad Storage and Privacy

Scratch pad artifacts contain learner writing and drawings — treated as
sensitive learner content end to end.

## Storage layout

**Canonical (learning-svc)** — `services/learning-svc/src/lib/scratch-pad-storage.ts`:

- S3-compatible private bucket when `SCRATCH_PAD_S3_BUCKET` is set
  (`SCRATCH_PAD_S3_ENDPOINT/_REGION/_ACCESS_KEY_ID/_SECRET_ACCESS_KEY/
  _FORCE_PATH_STYLE`, matching the platform's `AVATAR_S3_*` convention);
  local-disk fallback (`SCRATCH_PAD_LOCAL_DIR`) for dev/test.
- Keys are tenant + learner + session scoped:
  `scratch-pad/<tenantId>/<learnerId>/<sessionId>/<name>` — validated against
  a strict regex; traversal is rejected; reads re-verify the key belongs to
  the session's tenant + learner (`keyBelongsTo`).
- Stored objects: vector stroke JSON (source of truth, versioned
  `vector-v1.json`), SVG preview (fast review), exports (`export-<id>.svg|json`).
  Content-type allowlist: `application/json`, `image/svg+xml`,
  `application/pdf`. 4 MB per-artifact cap (`SCRATCH_PAD_MAX_ARTIFACT_BYTES`).
- `CacheControl: private, no-store` on every put. No ACL grants, no public
  listing; encryption at rest is the bucket's SSE configuration.

**Postgres also holds the raw points today:** `scratch_pad_pages.strokes_json`
and the autosave ledger `scratch_pad_strokes.payload_json` keep full stroke
coordinates. Decision HW-D2 (2026-12-13) moves raw points to the object store
only, with the rows keeping a reference and digest (work item HW-DV1-2). The
current record of every store is `docs/privacy/handwriting.md`.

**BFF fallback (apps/web)** stores vector JSON + preview SVG inline on the
artifact row (PGlite/dev) — no object storage dependency; identical API
contract.

## Access model — no public URLs

There are **no presigned public URLs**. All artifact reads stream through
authenticated routes (`GET .../preview`, `GET .../exports/:exportId`) that:

1. run the learner-scope check (`requireScratchPadAccess`: learner self,
   the parent recorded as `parentId`, any teacher, therapist, caregiver or
   admin role in the same tenant, platform admin, or internal service; 503
   when the DB is unavailable, never a silent bypass). This is tenant-wide,
   not relationship-based: it has no roster or caseload check. HW-D2
   (2026-12-13) requires relationship-based access (HW-DV1-2);
2. re-verify the storage key belongs to that tenant + learner;
3. ledger adult views, previews, exports and feedback in
   `scratch_pad_review_events` AND the hash-chained audit trail
   (`SCRATCH_PAD_REVIEW_ACCESSED`). Downloading an export
   (`GET .../exports/:exportId`) is not ledgered yet;
4. respond `cache-control: private, no-store`.

This satisfies the expiring-URL requirement by construction: the only URLs
are session-authenticated same-origin routes whose authorization is
re-evaluated on every request.

## Data minimization

- **Audit + analytics payloads carry counts only.** Every audit detail and
  event payload passes through `sanitizeAnalyticsPayload`
  (`packages/scratch-pad/src/analytics.ts`), which drops strokes, points,
  recognized text, prompts, feedback text, previews, nested structures, and
  over-long strings. Unit tests assert the redaction.
- **No raw artifact data in logs.** Route handlers never log payload bodies;
  descriptions are count-based (`describeSnapshot`: "3 strokes, 2 labels").
  No test yet asserts that coordinates stay out of logs, and the logger and
  Sentry scrubbers have no stroke or point key family (HW-DV1-2).
- **Recognizer input is not yet minimal.** The math-recognizer delegation
  (`scratch-pad-recognizer.ts`) sends full x, y and t points with the learner
  id, the prompt and the expected answer to `/api/math-recognizer/recognize`.
  The owned handwriting reader route (`/handwriting/read`) forwards strokes
  only; moving ink reads there is HW-DV1-2.
- **No training or evaluation on learner artifacts.** The privacy policy
  forbids training or evaluating any model on learner information, even
  de-identified; artifacts live only in the private store.

## Consent, retention, deletion

- Sessions carry `deletedAt`, and read paths hide deleted sessions, but
  nothing sets it yet: there is no delete route and no retention sweep.
- learning-svc's own export and erase refuse learners with scratch pad rows
  (`owner_review_required:scratch_pad_sessions`). data-governance's family
  erasure deletes the scratch pad tables and queues their objects for family
  tenants only.
- Decided (HW-D2, 2026-12-13): turned-in work is kept 12 months after
  turn-in, or the shorter period a school tenant sets, and erase covers it
  for every tenant (HW-DV1-2).
- Exports are actor-attributed (`requested_by`, `requested_by_role`) and
  ledgered when created. No consent purpose is checked on the scratch pad
  routes; decision HW-D3 (open) settles consent and the privacy notice.
- Recognition results store confidence, model version, scoring rule, and
  the human-confirmation flags (`learner_confirmed`, `adult_confirmed`) so
  any scored outcome is auditable after the fact.

## Rate limits and abuse

- Autosave: 60 payloads/min per session sliding window in learning-svc
  (429 beyond); payload validation caps strokes (500/payload,
  4000 points/stroke), objects (500), and removal lists.
- Stroke colors are `#hex`-validated at the model layer AND re-validated in
  the SVG renderer; prompts/feedback reject markup (`<` patterns) instead of
  attempting sanitization.
