# Complete Learning Experience — frontend handoff (Devin)

Owner of this contract: backend/routing (Claude). Consumer: `apps/web` and
`apps/mobile` (Devin, master prompt §9). Every route below is served on
branch `claude/confident-turing-aa7rbp` and covered by a real-Postgres suite
(see [integration-record.md](./integration-record.md)). Types, state
machines and pure decision helpers live in
`@aivo/aivo-intelligence-contracts` → `learning-experience.ts` (zero
dependency, safe for React Native). Use **those** types, not re-declared
copies.

## Ground rules (wire facts, not suggestions)

1. **The server owns every state machine.** Render the `status` you are
   given and offer only the actions the server lists (`options[].available`,
   `nextActions`, `actions`, `recovery`). Never advance a status locally,
   never infer mastery, never invent a success state.
2. **Authorization is re-checked on every call.** A 403/404 mid-session is a
   real outcome (relationship revoked, enrollment removed, share revoked):
   close the view and show the human-readable recovery, keep local work.
3. **Errors** are `{ error: { code, message, retryable, currentVersion?, recovery? } }`.
   Map `code` to localized copy; `message` is diagnostics, never UI text.
   `409 stale_version` → re-read, never overwrite; `409 idempotency_key_conflict`
   → a client bug (same key, different body). `503 feature_disabled` → the
   feature is off for this deployment: hide the entry point, keep existing
   work readable.
4. **Idempotency keys** (`clientRequestId`, `clientEventId`, `clientRevisionId`,
   `clientCommandId`, `uploadKey`, `opId`): generate once per user intent,
   persist with the queued request, resend unchanged on retry. Format
   `[A-Za-z0-9._:-]{1,128}`.
5. **Adult-only data never reaches learner markup.** Fields named or flagged
   adult/answer-bearing (co-learning `CoLearningCoachView`, classroom access
   needs, teacher signals) must not be rendered, announced, or present in the
   accessibility tree of a learner surface. On a shared device the boundary is
   the **adult token** (fresh adult sign-in), not a visual toggle.
6. **Rollout flags** (`@aivo/feature-flags`, all default OFF):
   `coLearningCoach`, `learnerProjectsPortfolio`, `classroomLiveSessions`,
   `offlineLearningPackages`, `learnerVoice`. Off = no new work; reads,
   revoke, export continue.
7. **Transport.** Web: through the existing BFF (`/api/bff/learning/...`,
   `/api/bff/family/...`) via `viaService` / `viaServiceWrite`
   (`apps/web/src/lib/api/wire/transport.ts`); every new export in
   `apps/web/src/lib/api/index.ts` must hit a registered route
   (`pnpm backend:parity`). Mobile: the shared `@/lib/api` aliases.

## Navigation placement (one connected experience, not five destinations)

| Experience | Learner | Parent / caregiver | Teacher |
|---|---|---|---|
| E1 co-learning | Lesson help controls: **"Ask a grown-up"** (child-initiated code) and an accept/decline banner for an adult's offer. Visible "A grown-up is helping" chip while active. | Parent home learner card: **"Join lesson"** when `GET /co-learning/learners/:id/live` lists a live lesson; code entry screen on the adult phone. Coach view = adult-only screen. Debrief on end. | (same adult routes when the teacher is the helper) |
| E2 projects/portfolio | Today shows the **next project milestone** (one item, from the day plan). Progress → **My projects** (workspace) and **My portfolio**. | Learner profile → Projects (read, feedback) and "Shared with me". | Student work → project feedback, rubric review; Shared with me. |
| E3 classroom | Today → "Your class is live" card (`GET /learner/classroom-sessions`) → joins the existing assignment lesson; in-lesson class banner (paused / group / ended) driven by `/me`. "Ask my teacher" + access-issue buttons. | — | Teacher home class switcher (`GET /teacher/classes`) → **Prepare / Teach / Review** tabs on the existing assignment. Tablet-first Teach view. |
| E4 offline | Lesson / unit cards: **"Download for later"**; Settings → **Downloads** (storage used, remove, update needed, expired). | Same on the child's device under the parent account (grant is bound to the signed-in account). | — |
| E5 learner voice | Progress → **My goals**; My Learning Setup → **My support card** (+ share). Optional reflection prompt after a lesson / milestone (always skippable). | Learner profile → "Shared by your child", acknowledge. | Prepare tab shows a shared support card when one exists; acknowledge. |

## E1 — co-learning (`learning-svc`, contract `co-learning/v1`)

| Call | Who | Use |
|---|---|---|
| `POST /api/learning/co-learning/sessions` `{clientRequestId, lessonSessionId, mode}` | learner (child asks) / linked adult (offers) | Child-initiated returns `invite.code` **once** (8 chars, 10 min). Adult-initiated waits for learner accept. |
| `POST /api/learning/co-learning/sessions/:id/invite-code` | learner | Re-show = rotate (old code dies). GET never returns a code. |
| `POST /api/learning/co-learning/join` `{code}` | adult | `410 invite_expired`, `429 invite_attempts_exhausted`, `403 adult_relationship_required / adult_not_invited`. |
| `POST .../sessions/:id/accept` · `/decline` | learner | Adult offer. |
| `GET .../sessions/:id` | learner → `CoLearningLearnerView`; adult → status | Poll ~5 s while `invited`/`active`. `nextActions` always has a usable path when nobody joins / the adult left. The adult status (also returned by `join` and by an adult's offer) carries `lesson: {title, subject, goal: {objective, whyItMatters}} \| null` so the confirm step can name the child **and** what they are learning; heartbeat/actions/end responses omit it. |
| `GET .../sessions/:id/coach` | joined adult only | `CoLearningCoachView` (`Cache-Control: no-store`). Answer-bearing fields flagged — adult surface only. They are served **only while `status: active`**; serving them marks that item `unconfirmed` (the child's attempt on it is supported practice). In `handed_back` / `paused` they are withheld (`answerBearingWithheld: true`, `lookFor: null`) so the next item stays a fresh independent check — show "Answers are hidden while your child works on their own". |
| `POST .../sessions/:id/actions` `{clientEventId, action, stepId?, helpGiven?, expectedVersion?}` | joined adult | wait · ask_question · demonstrate_example · offer_hint · take_break · hand_back · resume_coaching · request_human_support (`supportRequest.status` may be `unavailable` → show next actions). |
| `POST .../sessions/:id/observations` `{clientEventId, stepId?, observation, helpGiven[], note?}` | joined adult | Low-effort chips; `evidenceStatus: adult_observation_not_validated` — never show as a score. |
| `POST .../sessions/:id/heartbeat` | joined adult | Every ~30 s (presence window 120 s). Reconnect = same session id; never search "latest session". |
| `POST .../sessions/:id/end` · `GET .../debrief` | adult or learner / adult | Adults receive `co-learning-debrief/v1` (demonstrated vs needed support, observations, optional follow-up, next check); a **learner** ending the session receives only the learner view — never render the debrief on a learner surface. Help chips sent with `hand_back` / `take_break` still count (e.g. `showed_answer` exposes the item). |
| `POST /api/learning/co-learning/followups/:id` `{status, observation?, expectedVersion}` | adult | Follow-up is optional (`optional: true`). |
| `GET /api/learning/co-learning/learners/:learnerId/live` | linked adult | Parent-home entry point. |

Evidence rule you must reflect in copy: while the adult is coaching, answers
are **supported** practice; after hand-back only a **fresh** item can show
independent understanding (`freshCheckRequired`). Follow-up templates are
`draft_pending_review` until a qualified reviewer approves them — read
`reviewStatus` on each follow-up (never hard-code it) and label draft ones as
suggestions. The generic cue policy's `contentReview` works the same way.

## E2 — projects and portfolio (`learning-svc`, `learner-project/v1`, `learner-portfolio/v1`)

See the E2 route table in the integration record (filled from the E2
implementer's verified report). Client duties:

- Show `GET /api/learning/projects/capabilities` **before** the learner
  invests work: unsupported subject × response-method cells carry an
  explanation; respect it.
- Every artifact save sends `baseRevisionId` (the head you edited from) and a
  `clientRevisionId`. `409 revision_conflict` returns **both** versions:
  show them side by side and call `/reconcile`; never discard either.
- Keep unsaved edits locally (draft store) until the server returns the
  revision; queue offline saves through the existing outbox.
- Media: `POST .../media/intents` (declare kind/mime/bytes/sha256) →
  `PUT /api/learning/media/:id/content` (raw bytes; retry the same PUT on
  failure) → `ready` | `rejected` (reason). Offer accessible alternatives
  (alt text, transcript) at intent time.
- Template and rubric `reviewStatus` in the capability matrix, and
  `rubricReviewStatus` / `evidenceClass` on a rubric review, change when a
  qualified human review is recorded (no deploy). Show draft rubrics as
  "feedback only — not counted as learning evidence" and read the status
  from the response every time.
- Operator console (optional, platform admin only):
  `GET /api/learning/content-reviews/items` lists each item's status and the
  reviewer groups still missing. Recording (`POST /api/learning/content-reviews`)
  is the signed-in reviewer's own deliberate action (since migration 0451 the
  server records the caller as the reviewer and refuses anyone else's
  decision); never auto-submit it or prefill a reviewer.
- Feedback carries `currency: current | stale` — present stale feedback as
  "about an earlier version".
- Suggestions: only the **learner** accepts/rejects; label tutor (AI) and
  adult suggestions distinctly; `409 suggestion_stale` → refresh.
- Portfolio entries are private by default; sharing **always** goes
  preview → share; show the pinned revision and audience names; revoke is one
  tap; show `copyNotice` (downloaded copies cannot be recalled).

## E3 — teacher prepare / teach / review (`learning-svc`, `classroom-live/v1`)

| Call | Who | Use |
|---|---|---|
| `GET /api/learning/teacher/classes` | teacher | Class switcher. Never cache authority across classes; re-read on switch. |
| `GET /api/learning/classes/:classroomId/roster` · `/prepare?assignmentId=` | lead / co-teacher | Prepare: objective, evidence freshness, **adult-only** access needs, preview pointer, shared support-card pointer. |
| `POST /api/learning/classes/:classroomId/groups` · `PATCH /api/learning/groups/:id` · `POST .../dissolve` | lead / co-teacher | Neutral names enforced (`422 group_name_not_neutral`). |
| `POST /api/learning/classes/:classroomId/live-sessions` `{clientRequestId, assignmentId}` | lead / co-teacher | `409 session_already_live` returns the existing id. |
| `POST /api/learning/classroom-sessions/:id/commands` `{clientCommandId, kind, targetKind, groupId?, learnerId?}` | lead / co-teacher | pause_class · resume_class · start/end_group_instruction · stop/resume_learner · end_session. `409 stale_session` after end. |
| `GET .../:id/signals` | teacher | Poll ~10 s; render each signal kind distinctly with its `freshness` (never one "struggling" label). |
| `GET .../:id/review` | teacher | Each `nextTeaching` item has its own `title` (English, never names a learner); `kind` is the stable key for localized copy (`small_group_reteach` · `catch_up_for_missed_session` · `address_misconception` · `continue_to_next_objective`). `approveVia.body.title` is the name of the assignment approval would create — not the suggestion's title. Approve via the provided `approveVia` (existing assignment route); `approveVia: null` means there is nothing to approve here. |
| `POST .../:id/lead` · `/end` | co-teacher / teacher | Takeover; end. |
| `GET /api/learning/learner/classroom-sessions` | learner | "Class is live" card → existing lesson-shell prepare with the assignment. |
| `POST .../:id/join` `{lessonSessionId?}` · `GET .../:id/me` · `POST .../me/ack|break|access-issue|heartbeat` · `POST .../:id/help-requests` | learner | `/me.effectiveState` drives the banner (`working · class_paused · group_instruction · personal_break · stopped · access_hold · not_joined · ended`). The learner's break, a teacher stop and an access hold are independent: ending a break can reveal an earlier teacher stop; the hold lifts only when every access issue is resolved. Ack the highest applied seq. Essential access controls stay usable in every paused state. |
| `GET .../:id/stream` (SSE) | teacher / learner | Optional push; `/me` polling (~5 s) is the baseline. Ignore any event whose session id ≠ the current session. |

## E4 — download for later (`learning-svc`, `offline-package/v1`, `offline-manifest/v1`, `offline-reconcile/v1`)

Client lifecycle (native first; web shows `limited` with the reasons the
catalog returns — never claim native parity):

1. `GET /api/learning/offline/catalog?learnerId=` → size, objectives,
   languages, access modes, what works offline / what does not, platform row.
2. `POST /api/learning/offline/grants` `{clientRequestId, learnerId, packageId, deviceId, platform, freeBytes}`
   → signed `manifest` + asset URLs. Verify the Ed25519 signature with
   `GET /api/learning/offline/manifest-keys`: each key has `publicKeyRaw`
   (32 bytes, base64) for device libraries such as `@noble/curves/ed25519`;
   the signing input is canonical JSON (sorted keys, no `signature`,
   `undefined` dropped, UTF-8). Check your verifier against
   `services/learning-svc/tests/fixtures/offline-manifest-signature-vector.json`
   (must accept it and reject any tampered field). Never trust a key with
   `ephemeral: true` in a production build. Store the manifest in secure
   storage scoped to **the signed-in account** (SecureStore values are ~2 KB:
   store assets in the file system, the manifest + keys in SecureStore).
3. Download assets with `GET .../grants/:id/assets/:assetId` (supports
   `Range` for resume); verify each sha256 + size.
4. `POST .../grants/:id/ready` with the verified list → **only show "Ready"
   when the server says `ready`** (missing / mismatched / storage are listed).
5. Offline: enforce `evaluateOfflineValidity` locally with the monotonic
   clock; local feedback only where `localFeedback: practice_only`; mark items
   whose practice feedback was shown as `supported` in the completion
   observation; unavailable interactions get the honest alternative.
6. Reconnect: `POST .../grants/:id/contact` **first** → follow `actions`
   (`continue`, `stop_activity_preserve_work`, `renew`, `update_package`,
   `remove_download`, fix clock). Then `POST .../reconcile` (≤200 ops, each
   with a stable `opId`) → per-op dispositions; `completion_ready` returns the
   session to complete through the existing
   `POST /api/learning/sessions/:sessionId/complete` (v2 observation). Show
   **pending validation** until that returns; `offline.evidenceState` is
   `validated` or `saved_not_scored`.
7. Logout / account switch: purge the previous account's manifests, assets
   and queued ops from this device (server refuses cross-account access with
   `403 account_mismatch` / `device_mismatch`; unknown grant → `404
   grant_not_found` + `remove_download_preserve_work`). Reflections are not
   offline ops — post them to E5 with their own key on reconnect.
   `artifact_revision` ops carry `{artifactId, clientRevisionId, baseRevisionId, content, mediaIds?, changeNote?}`;
   provenance is derived server-side (an adult account must add
   `adultContribution: "entered_for_learner" | "scribed_learner_words"`).
   Never send `contributions` — they are ignored.

## E5 — my learning, my voice (`family-svc`, `learner-voice/v1`)

| Call | Who | Use |
|---|---|---|
| `GET /api/family/learner/voice` | learner | Goals, current support card, shares (ack status), open review items. |
| `POST /api/family/learner/voice/goals` · `PATCH .../goals/:id` | learner | Statement as `LearnerExpression` (text, speech transcript, picture, selection, AAC symbols). `422 objective_not_authorized`; `409 workload_conflict` → offer reduce / save without time / ask an adult (`onWorkloadConflict: "save_paused_and_ask_adult"`). |
| `POST /api/family/learner/voice/reflections` | learner | Optional, every prompt skippable; `skipped: true` is a valid submit. Never gate credit on it. |
| `GET` / `POST /api/family/learner/voice/support-card[/revisions]` | learner | CAS on `expectedRevision`. Response `conflicts[]` carry an accessible `learnerMessage` — show it; the support stays the same until an adult decides. |
| `POST .../shares/preview` → `POST .../shares` · `POST .../shares/:id/revoke` | learner | Always preview first (exact projection + audience names + `policyNotice`); the share pins what was previewed (`409 stale_version` if it changed). |
| `GET /api/family/learners/:id/voice/shared` · `POST .../shares/:id/acknowledge` · `GET .../support-card/shared-view` · `GET .../review-items` | linked adults | Acknowledge closes the loop the learner sees. |
| `POST /api/family/learners/:id/voice/{goals,reflections,support-card/revisions}` | linked adults | Adult-assisted expression, attributed as such — show "written with help from …". |

## States you must design (master prompt §6)

empty · loading · first use · denied (403) · waiting for participant
(co-learning `invited`) · unavailable support (`supportRequest.status:
unavailable`) · offline · storage full (`storage_insufficient`) · expired
(`invite_expired`, grant `expired`) · conflict (`revision_conflict`,
`stale_version`) · partial save (media `pending_validation`) · cancelled ·
recovered (replay responses carry `replayed`/`duplicate`).

## Device / evidence holds owned by the frontend

VoiceOver/TalkBack/keyboard, RTL, text expansion, rotation/split-screen,
shared-device adult re-authentication UX, account-scoped purge of web
`aivo.lesson-shell.event-outbox.v1` and the pending-attempt stores (not
account-scoped today), mobile learner-switch purge, and screenshots/recordings
tied to build ids. None of these are claimed by the backend.
