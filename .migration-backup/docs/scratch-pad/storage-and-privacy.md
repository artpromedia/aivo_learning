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

**BFF fallback (apps/web)** stores vector JSON + preview SVG inline on the
artifact row (PGlite/dev) — no object storage dependency; identical API
contract.

## Access model — no public URLs

There are **no presigned public URLs**. All artifact reads stream through
authenticated routes (`GET .../preview`, `GET .../exports/:exportId`) that:

1. run the relationship-aware learner-scope check
   (`requireScratchPadAccess`: learner self, parent of record, tenant-scoped
   staff role, platform admin, or internal service — 503 when the DB is
   unavailable, never a silent bypass);
2. re-verify the storage key belongs to that tenant + learner;
3. ledger every adult access in `scratch_pad_review_events` AND the
   hash-chained audit trail (`SCRATCH_PAD_REVIEW_ACCESSED`);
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
- **Minimum-necessary AI input.** The math-recognizer delegation sends stroke
  counts/tools only — never full coordinates or unrelated content
  (`scratch-pad-recognizer.ts`).
- **No training on identifiable learner artifacts** — artifacts live only in
  the private store; nothing exports them to model-training paths.

## Consent, retention, deletion

- Sessions carry `deletedAt` (soft delete); deleted sessions disappear from
  every read path. Hard deletion of artifacts follows the platform
  data-governance flows (data-governance-svc owns retention/erasure
  orchestration; scratch pad rows are tenant + learner keyed so subject
  erasure can sweep them).
- Exports are actor-attributed (`requested_by`, `requested_by_role`) and
  ledgered; parent/school consent gating rides the same entitlement checks
  as every learner surface (learner scope + tenant scope on all routes).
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
