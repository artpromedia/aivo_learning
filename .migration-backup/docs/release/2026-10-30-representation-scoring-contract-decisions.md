# Backend decisions on the D01/D02 proposed contracts (2026-10-30)

Review of the two frontend design drafts ("D01 representation requests" and
"D02 scoring / B05") against the backend as it exists on
`claude/fervent-thompson-90mq4f`. Verdicts are per item: **ACCEPTED**,
**ACCEPTED WITH ADJUSTMENTS** (the adjustment is binding), or **REPLACED**.
Where this document and a draft disagree, this document wins; where this
document is silent, the draft stands as proposed. Nothing here is implemented
yet unless explicitly marked DONE — the frontend keeps failing closed exactly
as the drafts describe.

## D01 — cross-service decisions (their §"decisions to settle first")

1. **Ownership — ACCEPTED, with one sharpening.** learning-svc owns lesson
   position/progress/offers/atomic apply; tutor-svc owns representation
   generation/projection and served-surface scoring provenance; profile,
   interest, consent stay with their owning authorities. Sharpening:
   learning-svc does not re-read interest/sensory stores and re-decide —
   generation is delegated to tutor-svc as a NAMED internal service call
   (`x-internal-service`, tenant-scoped), and tutor-svc applies the same
   stop/pause/caution/fatigue constraints it applies to planning
   (`resolveInterestContext`). One constraint engine, not two.
2. **Distinct operations — ACCEPTED.** `nature_example` / `plain_example` /
   `another_example` are change-example (theme) operations.
   Change-response-method stays on the EXISTING route
   (`POST /api/learning/lesson-shell/:sessionId/response-method`) and is not
   a representation kind. `simplify_words` is reserved as a kind name now but
   is OUT of v1 scope (it needs its own linguistic validation path); the v1
   `Kind` enum ships without it and clients must tolerate new kinds appearing.
3. **Three facts (request / artifact / applied receipt) — ACCEPTED.**
   Matches the repo's operation-receipt and effect-ledger conventions.
4. **Theme changes never rewrite history — ACCEPTED.** And: `show_me`,
   `read_aloud`, AAC/text access are ACCESS support, consistent with
   lesson-shell's existing access-barrier handling (an attempt under an
   access barrier is recorded, never scored, never a miss). Instructional
   exposure classification is D02 dependency 1's job.
5. **Idempotent intent/receipt — ACCEPTED.** `requestId` follows the
   lesson-shell attempt-key rules (1–128 chars, no whitespace/colon). Timeout
   is `uncertain`, recovered by GET then exact-body POST replay; never a
   fresh key.
6. **Atomic compatible revision — ACCEPTED, plus two binding additions.**
   (a) A generated representation is served only through the same gates as
   planned content: reviewed source material via the canonical engine,
   quarantine probe on the content digest, media through existing
   safety/media controls; a model-composed variant is validated before
   serving (B03.2) and never silently widens review coverage.
   (b) A delivered themed representation is a THEME DELIVERY: it must write
   `learner_theme_uses` (migration 0360) so repetition fatigue sees it.

## D01 — naming and schema rulings

- **Routes — ACCEPTED** as proposed under
  `/api/learning/lesson-shell/:sessionId/representations[...]`; they fit the
  existing namespace beside `/response-method`.
- **`planVersion` / `contentVersion` — ACCEPTED with a definition.** These
  are the LESSON-SHELL versions that already exist in that service
  (`state.adaptive.planVersion`, the served `contentVersion` string the
  quarantine probe consumes) — NOT tutor-svc's `TutorLearningPlanV2
  .planVersion`. The receipt's `contentVersion` must be the same value
  `activeQuarantinesFor({contentVersion})` is probed with, so a quarantined
  revision can never be re-applied.
- **`stepBinding.objectiveRole` — ADJUSTED.** Use the canonical vocabulary
  from `@aivo/aivo-intelligence-contracts`:
  `"target" | "prerequisite_bridge" | null`. `"bridge"` is not a contract
  value.
- **`unavailableReason` — ACCEPTED**, with quarantined/withdrawn content
  mapped to `content_unavailable` in learner-facing offers (incident detail
  is operator data, not learner copy).
- **Adult explanation addition — ACCEPTED** as an additive, adult-read-only
  top-level `representations` section on the existing
  adaptation-explanation route, strict objects, absent = not exposed.
- **Receipt statuses, Failure codes, Delivery shape, client-step
  projection rules, BFF allowlist entries — ACCEPTED** as drafted.

## D02 — rulings

- **Restated real contract — CONFIRMED**, including: `surface-submit` is not
  idempotent today. That is a real defect on my side, and it is the first
  thing being implemented from this review (see "Implementation order").
- **Dependency 1 (support-delivery channel) — ACCEPTED WITH ADJUSTMENTS.**
  - The write-before-disclosure invariant (ledger commit before any hint
    payload returns; persistence failure → 503 with no disclosure; a lost
    response may over-count exposure, never erase it) is endorsed and
    binding on every assistance channel.
  - ADJUSTMENT: this is not a second ledger. The lesson-shell event log is
    already the server-owned support record for lesson sessions
    (`hint_requested` / `scaffold_applied` events; `resolveLessonShellVerdict`
    derives hintsUsed/scaffoldsUsed from it, never from the body, and
    lesson_shell_step receipts already resolve
    `supportRecord:"server_recorded"`). The new route APPENDS to that same
    event system with the richer closed vocabulary (classification
    `access_support|instructional_assistance|unrecorded`; exposure
    `none|hint|worked_example|answer_reveal|partner_assistance`), rather
    than creating a parallel store that can drift.
  - `supportEvidence` on scoring responses ships only after the server-side
    join exists, exactly as drafted; until then surface receipts stay
    `unrecorded` (non-certifying) and `needs_confirmation` takes precedence.
- **Dependency 2 (served binding + idempotent submit) — ACCEPTED WITH
  ADJUSTMENTS.**
  - Idempotent submit: ACCEPTED. `operationId` + `Idempotency-Key`, replay
    returns the same receipt, same key + different body → 409
    `idempotency_conflict`, recovery GET
    `/api/tutor/surface-submissions/:operationId`. Implementation follows
    the repo's operation-receipt pattern (unique (tenant, learner,
    operationId) row storing body hash + the receipt/response).
  - ADJUSTMENT on the binding: tutor-svc already persists the serve-time
    truth in `tutor_served_surfaces` (activity + exact pack version, PF04).
    The pin is `servedSurfaceId` — the uuid of that row, returned on the
    serving response and accepted on submit — not a new
    `surfaceRevision`/`served-surface.v1` envelope. Submitting a
    `servedSurfaceId` pins that exact serve (no "latest serve wins" for
    pinned work); omitting it keeps today's latest-serve resolution for
    compatibility during rollout. Cross-tenant/learner/session mismatches
    on the pin are refused.
  - `surface.scoring` as `{mode}` only — already compatible; the server-held
    spec grades whenever a serve exists.
- **Dependency 3 (confirmation/rescore) — ACCEPTED WITH ADJUSTMENTS.**
  - Route name stands: `POST /api/tutor/scoring-receipts/:receiptId/confirmation`.
  - The amendment is interpretation-only, re-scored against the ORIGINAL
    pinned spec and artifact digest; the original receipt is never mutated;
    the outcome is a NEW receipt row linked by `originalReceiptId`, with
    `verdict:"confirmed"` and attributed confirmer identity/role. Who may
    confirm is server policy (learner self-confirmation only where policy
    allows; adult review → 403 `reviewer_required` when required). A
    confirmation never clears support exposure and never self-certifies
    mastery — the linked receipt flows through the normal observation path
    with its support record intact.
- **Typed error table, auth rules, allowlist requests — ACCEPTED** as
  drafted (no step-up for learner representation requests; step-up only
  where existing HIGH_RISK policy requires it on operator actions).

## Implementation order (backend)

1. **DONE (on the branch):** idempotent `surface-submit` with `operationId`
   replay + `GET /api/tutor/surface-submissions/:operationId` +
   `servedSurfaceId` pinning (closes the live duplicate-receipt defect).
   Migration 0361; contract spelled out in the frontend handoff doc.
2. Support-delivery route on the lesson-shell event system
   (write-before-disclosure), then the scoring join + `supportEvidence`.
3. **DONE (on the branch):** receipt confirmation/rescore route (linked
   receipts, migration 0362; contract in the frontend handoff doc).
4. Representation offers/request/apply family (D01 v1), delegating
   generation to tutor-svc; theme deliveries recorded to
   `learner_theme_uses`.

Until each lands, the frontend's fail-closed behavior in the drafts is
exactly right: 404/501 = unavailable, never a success claim.
