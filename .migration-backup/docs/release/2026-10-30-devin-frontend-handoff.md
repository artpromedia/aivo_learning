# Devin frontend handoff — backend contracts live on `claude/fervent-thompson-90mq4f` (2026-10-30)

Companion to `AIVO_Devin_Frontend_Prompts_2026-10-29` (D01–D06) and to
`docs/release/2026-10-30-b00-integration-base.md` (what is done vs open per
backend prompt). Everything below is implemented, tested against a real
Postgres, and pushed on branch `claude/fervent-thompson-90mq4f` (base:
`main` @ `aae80ede` + `claude/busy-ride-8rg9wt`). Route names are final as
listed; response fields are spelled exactly as the server sends them.
Anything in the **Not available yet** section at the bottom has NO backend —
do not build UI that pretends it does.

## Global rules (apply to every D-prompt)

- **Server-owned learner context (B01).** On `POST /api/tutors/:tutorKey/plan`
  and `POST /api/tutor/:tutorKey/surface-beats`, a human (learner/parent)
  session may send `learnerId`, `maxActivities`, `consentRecordId`,
  `consentAgeBand`, `locale`. The server IGNORES client-sent
  `functioningLevel`, `gradeBand`, `masteryRecords`, `recentOutcomes`,
  `recentlyCovered`, `interestProfile` from human callers (it logs them) and
  resolves them from stored state. Never build UI that lets a learner/parent
  "choose their grade" into these calls — it will silently do nothing.
- **Authorization errors are typed (B06).** Admin/platform routes return
  `401 {"error":"missing_bearer_token"|"invalid_token"}` (session problem —
  re-auth), `403 {"error":"forbidden","required_capability":"<cap>","reason":
  "not_platform_role"|"impersonated_token"|"missing_permission"|"unknown_capability"}`
  (authorization denial — render the capability, do not retry), and 5xx
  (backend outage — retryable). Render these three differently.
- **Certification/readiness is never inferred from CI (B00/B09).** The
  candidate certification state is the agent-certification workflow run for
  the exact image digests plus its sealed scorecard. There is no backend API
  for it yet; any UI "ready to launch" claim is out of contract. Current
  state: **blocked**.

## D01 — profile-based teaching visibility (follows B01/B03)

- Readiness per tutor cell: learning-svc `decideLessonReadiness` contract
  (already consumed by PR #326): `state ∈ ready | practice_only | preparing |
  unavailable | locked`, `reasons ∈ not_entitled | no_inventory |
  objective_unaligned | model_unqualified | support_not_ready |
  baseline_required | consent_required`, `preparation.status ∈ requested |
  running | ready | failed | outdated`. "Preparing" is backed by a durable
  `lesson_preparation_requests` row — render it as a job, not a spinner
  promise.
- Governed-profile refusals on learner-facing channels:
  `409 {"error":"profile_authority_withdrawn","code":"profile_authority_withdrawn",
  "retryable":false,"workPreserved":true,"reason":...}` and
  `503 {"error":"profile_temporarily_unavailable","code":"profile_temporarily_unavailable",
  "retryable":true,"workPreserved":true}`. `workPreserved` is a promise the UI
  should repeat: saved work is never discarded by these refusals.
- Interests/themes: the learner's stop/pause controls and sensory cautions
  are enforced server-side on EVERY planning path, including service-supplied
  profiles. Themed activities carry a `themed:<slug>` entry in
  `activity.tags`. New nature taxonomy slugs: `nature`, `plants`,
  `habitats`, `ecosystems` (age-banded; `ecosystems` reaches 9–12). Theme
  deliveries are recorded server-side (`learner_theme_uses`) and repetition
  fatigue rotates themes automatically — the UI needs no "seen recently"
  bookkeeping of its own.
- **Representation requests (handoff P4 — IMPLEMENTED, `representation.v1`):**
  the proposed D01 family, as ruled:
  - `GET /api/learning/lesson-shell/:sessionId/representations?stepId=&planVersion=`
    → offers with server-issued `stepBinding` (`stepIndex`, canonical
    `objectiveRole ∈ "target"|"prerequisite_bridge"|null`, opaque
    `objectiveDigest`), `profile` freshness, per-kind availability
    (`nature_example`/`plain_example`/`another_example` from the ONE tutor-svc
    constraint engine; `show_me`/`read_aloud`/`break` ride existing shell
    affordances), `responseMethods`, `current` (last applied revision) — and
    `pending` (the newest open request WITH its original body) so a reloaded
    client resumes the same receipt instead of minting a twin.
  - `POST …/representations` `{requestId, stepId, planVersion, contentVersion,
    kind}` → the durable Receipt. Attempt-key rules on `requestId`; exact
    replay returns the same receipt, body drift is `409 idempotency_conflict`;
    `409 stale_step` / `plan_version_conflict` on scope drift; the REAL
    governed-profile 409/503 payloads (`workPreserved: true`); quarantined
    served content fails `content_unavailable`; a non-generatable kind is a
    durable `refused` receipt with live `alternatives`.
  - `GET …/representations/:requestId` → the same durable Receipt.
  - `POST …/representations/:requestId/apply` `{revisionId, planVersion}` →
    `{status:"applied", requestId, revisionId, planVersion}`; idempotent;
    splice ONLY after every ack field matches. `planVersion` is the
    lesson-shell adaptive ledger's version (bumped by the delivery) —
    never TutorLearningPlanV2's.
  - The delivered `replacementStep` is the client projection (no answer keys,
    no mastery fields); media (visual + narration + responseActivity) is
    revision-bound. `simplify_words` stays reserved and is NOT offered;
    response-method changes stay on the existing `/response-method` route.
  - Adult explanation: the adaptation-explanation read now carries the
    additive, adult-only `representations` section
    (`representation-explanation.v1`) — recorded history only; absent means
    none, never invented.
  - The four BFF allowlist entries already exist in the frontend — do not
    duplicate them.

## D02 — honest tutor discovery, coverage and response states (follows B02/B04/B05)

- **Per-tutor availability (B04) — use this, never `tutor.capabilities`:**
  `GET /api/tutors/:tutorKey/availability?gradeBand=&learnerId=` →

  ```json
  {
    "tutorKey": "nova",
    "gradeBand": "3",
    "content": { "state": "available|starter_floor_only|unavailable|unsupported_band", "sources": ["cms:packId@1.2.0", "default:math-k-fall-2026"] },
    "agenticSession": { "state": "available|disabled|unreviewed|not_configured|unsupported", "reason": "...", "stage": "production|canary|…|null", "rolloutPercent": 0 },
    "tools": [{ "toolId": "read_math_work", "state": "available|disabled", "reason": "operator kill switch" }],
    "session": { "state": "allowed|quota_exhausted|not_entitled", "detail": { "…denial payload…" } },
    "asOf": "ISO"
  }
  ```

  `session` appears only when `learnerId` was sent (the call is then
  scope-gated exactly like a session open; a 403 here is an authorization
  problem, not an availability state). `starter_floor_only` is NOT coverage —
  render it as practice-only, never as a covered subject. `unreviewed` on the
  agentic surface means evidence missing/stale; `disabled` means an operator
  switch; show the `reason` verbatim to operators, a generic message to
  learners.
- **Coverage (B02):** the machine-readable matrix comes from
  `services/tutor-svc/src/tools/coverage-matrix-cli.ts` (JSON:
  `cells[{tutorKey,subject,gradeBand,declared,resolution,candidateSources}]`,
  `resolution ∈ covered_exact | covered_band_group | starter_only |
  unresolvable`, plus `summary` and `includesCmsCatalog`). D05's coverage
  register should read these statuses verbatim; a seeds-only run
  (`includesCmsCatalog:false`) is not the production answer.
- **Plan provenance:** plans pin exact content (`packId`, `version`,
  `contentDigest`); a revision against content that is no longer servable
  returns `409 {"code":"pinned_content_unavailable"}` — offer "start a new
  plan", never silently reuse.
- **Idempotent submit + recovery (D02 decisions, item 1 — IMPLEMENTED):**
  send `operationId` in the body or as the `Idempotency-Key` header (1–128
  chars, no whitespace/colon; both present must agree). A replay with the
  same body returns the same receipt; the same key with a different body is
  `409 {"code":"idempotency_conflict"}`. Recover a lost response with
  `GET /api/tutor/surface-submissions/:operationId?learnerId=` →
  `{contractVersion:"surface-operation.v1", operationId, status:"confirmed",
  receipt:<the submit payload>}`, or a typed 404 `operation_not_found`
  (after which an exact-body POST replay is safe). Surface-beats responses
  now include `servedSurfaces: [{surfaceId, servedSurfaceId}]`; submit with
  `servedSurfaceId` to pin the exact serve ("latest serve wins" never
  applies to pinned work; a foreign/stale pin is
  `409 {"code":"stale_surface_revision"}`). Submit responses echo
  `operationId` and `servedSurfaceId`.
- **Canonical scope binding + learning pin projection (handoff P2 —
  IMPLEMENTED):** a serve pin can be BOUND to its canonical scope
  (migration 0363: `session_id`, `segment_id`, `plan_version`,
  `content_version` on `tutor_served_surfaces`). Surface-beats accepts
  optional `sessionId`/`planVersion` and records them on the pins it mints;
  a pinned submit whose `sessionId` or `segmentId` disagrees with a stated
  binding (absent included) is `409 stale_surface_revision`, and unpinned
  latest-serve resolution never resolves a serve bound to a different
  session. The learning stage now closes the handoff's BACKEND GAP: the
  stage create response and `GET /api/learning/sessions/:sessionId` carry a
  top-level `servedSurfaces: [{surfaceId, servedSurfaceId}]` map for the
  plan's gradable (keyed recall) surfaces, persisted when the plan was
  served — join by REAL surface id only and submit pinned with the lesson
  `sessionId` and the beat id as `segmentId`. A session served before pin
  persistence carries no `servedSurfaces` key; its surfaces stay honestly
  unpinned and unscored by this consumer.
- **Engagement lifecycle write (handoff P3 — IMPLEMENTED):**
  `POST /api/learning/lesson-shell/:sessionId/engagement-events`
  (`lesson-engagement-events.v1`, ≤50 events, `Idempotency-Key: <batchId>`).
  Events append to the lesson-shell event system (`engagement.<type>` rows,
  per-event idempotency on run-scoped client ids); an exact batch replay
  returns the SAME results, a reused key with a different body is 409
  `idempotency_conflict`. Per-event rejection is in-band
  (`status:"rejected"`, codes incl. `unknown_field` — durations/affect/
  answers never land). Typed denials: 422 envelope, 404 session, 409
  `not_a_lesson_shell_session`/`session_closed`, 403 service principals.
  Add the BFF allowlist entry
  (`learning: POST /api/learning/lesson-shell/:param/engagement-events`)
  when enabling.
- **Operator cohort outcomes (handoff P7 — IMPLEMENTED):**
  `GET /api/engagement/operator/cohort-outcomes?windowDays=` →
  `engagement-cohort-outcomes.v1`. Tenant from the operator token only
  (district-oversight roles; impersonation is a typed 403). Abandonment is
  server-defined (lesson-shell runs whose 7-day resumable window elapsed,
  never completed; basis string names it); zero classifiable runs reads
  `{status:"not_measured"}`, and `interventions` stays
  `{status:"not_measured"}` until B10.3–B10.5. Add the BFF allowlist entry
  (`engagement: GET /api/engagement/operator/cohort-outcomes`) when
  enabling.
- **Platform staff v1 (handoff P5 — IMPLEMENTED):**
  `GET /api/admin/staff?contract=v1` (legacy shape untouched without the
  flag) with per-row opaque `version`, `accountState`, invitation states and
  bound/expiring `actions[]` grants; `POST /api/admin/staff/:id/lifecycle`
  (`platform-staff-lifecycle.v1` — expectedVersion, Idempotency-Key,
  flag-gated `role:change` step-up; suspend/role_change revoke sessions and
  report the count; hashed-token resets/resends via the outbox);
  `POST /api/admin/staff/invitations` (account created invited, no usable
  password, 409 `EMAIL_IN_USE`, 403 `PRIVILEGED_SEAT`);
  `GET /api/admin/staff/operations/:idempotencyKey` (creating actor only,
  404 `OPERATION_NOT_FOUND`). Error codes exactly per the d04 contract
  (`VERSION_CONFLICT{currentVersion}`, `IDEMPOTENCY_KEY_REUSED`,
  `LAST_ADMIN`, `SELF_ACTION`, `INVALID_TRANSITION`, `VALIDATION`).
  Invite acceptance activates the pending operator account through the
  existing `/accept-invite` flow and routes to the platform login. Add the
  three platform-admin BFF allowlist entries from the d04 doc when
  enabling.
- **Adult confirmation of uncertain work (D02 decisions, item 3 —
  IMPLEMENTED):** `POST /api/tutor/scoring-receipts/:receiptId/confirmation`
  with `{operationId, interpretation:{text, rubricScores?}}` (operationId
  also accepted as `Idempotency-Key`). Adult-only: a learner token or
  service principal gets `403 {"code":"reviewer_required"}`. Only
  `needs_confirmation` receipts qualify (`409 not_confirmable` otherwise);
  one confirmation per receipt (`409 already_confirmed`); replays return the
  stored payload. The response is submit-payload-shaped plus
  `originalReceiptId`, with `verdict:"confirmed"` re-scored against the
  ORIGINAL pinned serve's spec. A legacy receipt without a pin is
  `422 artifact_unavailable`. Render confirmations as resolved
  participation — they never become mastery evidence.
- **Surface submit verdicts (B05):** `POST /api/tutor/surface-submit` →
  `{ surfaceId, learnerId, sessionId, tutorKey, receiptId, correct, score,
  feedback, misconceptions, mode, verdict }` where
  `verdict ∈ "confirmed" | "needs_confirmation"`. On `needs_confirmation`
  the response's `correct` is `null`: render neither right nor wrong — show
  "your work is saved; your tutor will confirm it", keep the artifact
  visible, and count participation only. `receiptId: null` means the result
  is UX-only (unserved surface) and can never back mastery; don't render it
  as progress evidence. Celebrations for participation must stay visually
  distinct from mastery claims.

## D03 — engagement, choice, reliable resume (follows B10)

- Engagement report (`GET /api/internal/reports/engagement`, via your BFF):
  new fields alongside the old ones —
  `dau/wau/mau` (activity-based: lesson work counts without XP),
  `xpDau/xpWau/xpMau` (reward-only, labelled as such),
  `enrolledLearners` (full cohort; `null` = unknown, show "unknown", never 0
  or 100%), `cohortReturn30dPct` (denominator includes inactive learners),
  `learningMinutes` + `learningMinutesBasis` (bounded elapsed time — display
  the basis string near the number; it is NOT verified active time),
  `attendanceProxyPct` (active-learners-only proxy; keep its "proxy" label).
- Homework correction read/version contract (busy-ride `6938a607`, consumed
  by PR #328) is unchanged by this branch.

## D04 — admin access and operator workflows (follows B06/B07)

- **Assignable roles are server-owned:** `GET /api/admin/staff/assignable-roles`
  → `{ roles: [{ role, policy: "credential_invite"|"privileged_seat",
  provisionable: boolean, description }] }` (all nine operator roles;
  `PLATFORM_ADMIN` is listed with `provisionable:false` and a reason).
  Render the form options FROM this endpoint — never a hardcoded list.
- **Directory:** `GET /api/admin/staff` rows now cover all nine roles and
  carry `manageable: boolean`; hide lifecycle actions on non-manageable rows
  (PLATFORM_ADMIN seats are visible, not mutable here).
- **Provisioning / reset responses:** `credentialDelivery ∈ "email_queued" |
  "email_failed"` (plus `"response"` with `tempPassword` in dev only). On
  `email_failed` also: `credentialDeliveryReason` (e.g. `comms_http_500`,
  `comms_timeout`, `comms_unreachable`), `credentialDeliveryRetryable`
  (boolean), `credentialDeliveryRetryAction: "reset-password"`. NEVER render
  "email sent" from a 201 alone — the account exists (that part succeeded),
  the email state is exactly what the field says; offer the retry action when
  retryable.
- Errors: creating a `PLATFORM_ADMIN` → `403` with a "privileged seat"
  message (render as policy, not a bug); unknown role → `400`; duplicate
  email → `409`; self-deactivation → `409 "You cannot deactivate your own
  account"`; targeting a PLATFORM_ADMIN account → `404`.
- Support console (B06): CUSTOMER_CARE sessions can now list/work cases;
  read-only sessions (bag `support:read` only) get `403
  required_capability:"support.manage"` on mutations — disable those buttons
  from the capability list, and treat the 403 shape above as the fallback.

## D05 — admin content, compliance, privacy, release queues (follows B08/B02)

- **Compliance controls:** each control now has
  `evidenceState ∈ configured | observed | verified | stale | unknown` next
  to `status`. Rendering rules: a green check requires `status:"pass"` AND
  `evidenceState` verified/observed; `configured` renders as "configured —
  not verified" (amber at best) with the evidence text that names the missing
  receipt; `unknown` is grey, never green. The tenant-isolation control is an
  OBSERVATION feed (denial counts) — zero denials shows "no verification
  evidence", not a pass. Two MFA controls now exist: `mfa-adoption`
  (internal nine-role roster) and `mfa-adoption-customer-admins` — show them
  separately.
- **Release evidence:** `pnpm release:evidence-manifest` (optionally
  `--scorecard <sealed scorecard> --coverage <matrix json> --out <file>`)
  produces `{ sections: {integration, migrations, corpus, certification,
  coverage}, blockers: [{section, reason}], verdict: "blocked" |
  "evidence_complete" }`. A release/launch console must render `blockers`
  verbatim and treat `verdict` as the only green/red source. There is no
  override input, on purpose.
- **Operator evidence reads + content workflow (handoff P6 — IMPLEMENTED):**
  - `GET /api/governance/execution/policies?status=approved` →
    `privacy-policies/v1` (status derived from the approval record:
    `draft | approved | revoked`; `approved` requires a dated approver other
    than the proposer; rows carry `externalOwners` and `classCount`).
  - `GET /api/governance/execution/jobs?tenantId=&status=&cursor=` →
    `privacy-jobs/v1`, scoped to the REQUESTED tenant only (missing tenantId
    is `400 tenant_context_required`; opaque cursor, page 50).
  - `GET /api/governance/execution/jobs/:id` now carries derived camelCase
    evidence beside the legacy row: `scopeKind:"scoped"`,
    `fullDsarConfirmed:false` (a scoped job can never claim a full DSAR),
    `owners[]` (pending until a receipt exists), `legalHolds[]`,
    `unclassified[]`, `objectStores[]`, `checkpoints[]`, `blockReason`,
    `allowedActions[]`. Render owners/holds as blocking facts; never infer
    completion client-side.
  - `GET /api/impersonation/sessions/:sessionId/consent` →
    `support-consent-state/v1` (reviewer capability `impersonation.start`
    required; an impersonation token is a typed 403). The consent is joined
    by the session's `consent_id` and withheld on subject mismatch;
    `revocations[]` comes from the authoritative `support.consent.revoked`
    audit events.
  - Content workflow under `/api/admin/content-cms/packs/:id`:
    `GET …/workflow` → `content-workflow/v1` (head version + recomputed
    `contentDigest`, tasks/reviews/publication, serving eligibility
    `servable | not_published | snapshot_missing | digest_mismatch |
    future_published_at | quarantined | unknown`, caller capabilities,
    `allowedActions`). `POST …/tasks` (`content.author`), `POST …/reviews`
    (`content.review`; the import-audited author gets
    `403 reviewer_is_author`), `POST …/publications` (`content.publish` plus
    a fresh `content:publish` step-up → `401 step_up_required` without it;
    the approving reviewer gets `403 publisher_is_reviewer`; review must bind
    the exact version + digest), `POST …/withdrawals` (`content.withdraw` +
    step-up; quarantines the digest through the existing serving register and
    opens a correction incident). All writes take the W profile:
    `Idempotency-Key` required (`428 idempotency_key_required`), exact replay
    returns the stored receipt, reuse with a different body is
    `409 idempotency_conflict`; head drift is `409 stale_version
    {currentVersion}` / `409 digest_mismatch`. The legacy
    `POST …/:id/publish` is now guarded identically (capability + step-up) —
    it is not a weaker path around the workflow.

## D06 — final-candidate evidence

Run against the integrated branch; the acceptance surface is the contracts
above plus the existing certify workflow. The release manifest's live verdict
on this branch is **blocked** (no real post-image certification run; 138
open coverage cells) — D06 evidence collection should expect and show that
honestly until those close.

## Reconciliation of `89f0e33a` — backend corrections landed

The frontend reconciliation report's required corrections are implemented on
this branch (commits `ab2d733e`, `37ac6cfc` and the P6 commit `c29ac9be`),
each with acceptance tests:

1. **P5 reset redemption** — an ACTIVE operator redeems the
   `reset_credential` link at `/api/auth/accept-invite`: old credential and
   sessions untouched until redemption; redemption atomically consumes the
   token, enforces policy + history, replaces the credential, revokes every
   session and audits; single-use; revoked/expired links refuse. The success
   body is `{ reset: true, next }` (vs `{ activated: true, next }` for a
   first activation) — route both to the platform door with no customer
   session.
2. **P5 atomic CAS + operation identity** — target/invite rows lock before
   the version compare (one winner, one `VERSION_CONFLICT`); the idempotency
   digest binds route + URL target + body, including the unique-key-race
   replay. A key reused at a different target is `409 IDEMPOTENCY_KEY_REUSED`.
3. **P5 invite claims** re-verify token hash/revocation/expiry/accepted and
   account eligibility INSIDE the activation transaction; parallel accepts
   activate exactly once.
4. **P5 durable revocation** — staff reads/writes consult the current
   account row and (for sid-bound tokens) the live session row; a captured
   token after suspend/revoke/role-change gets
   `401 {"code":"AUTHORITY_REVOKED"}` — treat it as a sign-in-again, never a
   retry.
5. **P3 post-close replay** — a batch accepted while open replays its stored
   results after `session_closed` (only a NEW key is 409); impersonation
   markers are a typed `403 operator_write_refused`; unknown session is
   `404 {"code":"session_not_found"}` (distinguishable from
   route-not-deployed).
6. **P1 enforcement fail-closed** — an unreadable lifecycle store or
   kill-switch register refuses agent session open with
   `503 {"code":"AGENTIC_UNAVAILABLE","reasonCode":"tutor_authority_unavailable"}`
   (retryable outage, NOT an operator disable) and withholds tools; stale
   caches are bounded; `AIVO_ALLOW_UNGATED_TUTORS` refuses to boot in
   production/staging.
7. **P7/P9 pins** — see
   `docs/release/2026-10-30-cohort-outcomes-and-summary-pins.md` (abandonment
   timestamps/resume semantics, `attempted`, `nextReview`).

F9 stands: served pins stay OPTIONAL on lesson-shell steps until the P8b
apply bridge exists — do not require them client-side.

**Second-review findings (on `5b3b667c`), both fixed on this branch:**
the content publication now re-verifies the head version/digest INSIDE the
publish transaction (a concurrent import aborts everything with
`409 stale_version` — no unreviewed snapshot can commit), and every content
workflow write binds its Idempotency-Key to the URL pack target (the same
body/key at a different pack is `409 idempotency_conflict`, never another
target's receipt); unique-key races recover deterministically. Findings 3–4
(reset-only success handling, string privacy-policy versions) are frontend
adaptations — on this wire, `POST /api/auth/accept-invite` reset success is
`{reset: true, next}` with NO session, and privacy-policy `version` is an
opaque server string, never an integer.

## Not available yet — do not build against

- B03 explanation-strategy, the parts beyond representation.v1:
  change-example now ships as `representation.v1` (above);
  change-response-method stays on the existing `/response-method` route;
  `simplify_words` remains reserved pending its linguistic validation path,
  and the full versioned strategy-object contract stays open.
- B05 per-attempt support ledger (`supported` / `unverified` states on
  attempts, hint/answer-exposure downgrades) — backend open; today
  `verdict` + `receiptId` are the only trustworthy submit states, and
  support use remains "unrecorded" (non-certifying) server-side.
- A backend API for candidate certification state / retry eligibility /
  evidence URL — open; the workflow run + sealed scorecard remain the
  authority.
- Per-action ALTERNATIVES in the availability contract (compatible
  alternate representations) — the states exist, alternatives don't yet.

Mismatches you find go back to the owning backend prompt (see the overlap
map), not into client-side workarounds.
