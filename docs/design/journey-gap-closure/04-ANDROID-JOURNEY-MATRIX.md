# 04 — Android journeys: screen / state / transition matrix

Board 3h. All seven require `[web, android]` at 4651262; Android-only evidence tags are fine where noted, without removing web or iOS coverage elsewhere. Reuse complete screens; change only missing or misleading transitions. Native interactions (Pressables ≥48dp, hardware Back, TalkBack), not desktop pages in a frame.

Legend per journey: **Entry** (route parity row → screen) · **Screens** in order · **States** that must render · **Transitions** to add/fix · **API / auth / persistence / error** · **Test IDs** (existing in `code`, proposed in *italics*) · **Evidence layer** · **Fixture / lease**.

---

## 1. `collaboration-invitation-acceptance` (parent, existing account)

- **Entry:** invitation link (email/push) → `parseDeepLink` → `{kind:"accept-invite", token}` → `pendingInviteToken` (persisted) → `InviteGate`.
- **Screens:** `InviteGate` (probing → signin) → `Login` (existing account; token held) → `AcceptInvite` (preview scoped to the token) → accepted → Continue → `Assessment` (`/assessment/[learnerId]`) or role home.
- **States:** probing · signin · unavailable-{expired, consumed, revoked, invalid, unknown, rate_limited, offline, server_error} · mismatch (Switch account keeps the token) · empty · consumed (409) · acceptFailed · accepted.
- **Transitions:** "Not now" on the signin branch leaves the token unconsumed; Accept disabled while mismatch shows; after accept, `listPendingInvites` must no longer include it; Continue lands on the assessment for that learner, never a generic home when a learnerId exists.
- **API:** `previewInvite(token)` (none) · `listPendingInvites()` (signed-in verified email) · `api.acceptInvite(token,{role,learnerId})` → row ACCEPTED + grant, audit `invitation.accepted` · `api.declineInvite` · `requestNewInvite(token)`. Errors: 409 → consumed; network → acceptFailed with Try again.
- **Test IDs:** `auth-invite-gate`, `auth-invite-gate-signin`, `auth-invite-gate-signin-cta`, `auth-invite-accept`, `auth-invite-mismatch`, `auth-invite-accepted`, `auth-invite-accepted-continue`, `auth-invite-unavailable-consumed`, `auth-invite-empty`, `auth-invite-back-to-sign-in`.
- **Evidence:** Maestro on the installed app against family-svc staging; fresh token minted immediately before (C4 fixture); granted learner/role verified by authoritative read; expired/used handled.
- **Fixture / lease:** `invite.collaboration_existing_account`; recipient/grant isolated per run+attempt+platform (minting for the same recipient revokes the previous invitation — never share across lanes).
- **Manifest fix:** `mobileScreen: WelcomeAccept → AcceptInvite`.

## 2. `care-team-invitation-access` (parent invites; member gets scoped access)

- **Entry:** `LearnerDetail` → Team tab / `ParentHome` → `/parent/learners/[learnerId]/team` → `CareTeam`.
- **Screens:** `CareTeam` roster → Invite form (email, role, scope checkboxes) → pending seat row → [member device] `AcceptInvite` → `CaregiverHome` with `ScopeGate` (granted sections render; withheld absent from nav; direct nav denied — `caregiver-restricted-section`).
- **States:** empty roster (invite CTA + what a care team does) · sending · sent (remind / resend / revoke) · delivery_failed (edit email / copy link / resend) · accepted · declined · expired · revoked · seat_limit · duplicate · send failed · cancel (nothing sent). Use `inviteStateFor` + `INVITE_RECOVERY` (shared `lib/journey/invite-states.ts`) so every failure row carries its recovery.
- **Transitions:** pending row reads "Invitation sent · waiting", never a seat; a failed send keeps the entered values and offers retry, and never reports granted; roster reloads on foreground (AppState) so the accepted seat appears with its scope list; revoked member → gone with no residual data.
- **API:** `GET /api/team/learners` · `POST /api/team/learners/[learnerId]` (family-svc invite; parent authority) · comms `team-invite` email; audit `care_team.grant.changed`. Member: `acceptInvite` as above; section reads enforce grant server-side (fail closed on grant-check failure).
- **Test IDs (proposed):** *care-team-root*, *care-team-invite-cta*, *care-team-invite-form*, *care-team-invite-email*, *care-team-invite-role-{role}*, *care-team-invite-scope-{section}*, *care-team-invite-send*, *care-team-invite-cancel*, *care-team-invite-error*, *care-team-seat* with `data-state={inviteState}`, *care-team-seat-scope*; member side *caregiver-section-{key}*, *caregiver-section-denied*.
- **Evidence:** one Maestro run: parent sends → durable pending state asserted → member accepts → granted access + withheld denial asserted. Caregiver sign-in alone is not proof; failed/cancelled invites create no phantom seat.
- **Fixture / lease:** lease the affected grant state (mutable-identity domain); teardown restores the roster.

## 3. `iep-lifecycle` (teacher authors; parent reviews; living document)

- **Entry:** teacher tab IEP → `/teacher/iep` → `TeacherIep`.
- **Screens:** `TeacherIep` list → readiness checklist → `IepCreate` (draft) → submit for review → [parent] `ParentIepReview` (`/parent/learners/[learnerId]/iep`, sign) → `IepLiving` (progress notes, amendments).
- **States:** no IEP (create gated by readiness) · readiness incomplete (what's missing) · draft saved · in review (waiting on N signatures) · signed / finalised · amendment proposed / acknowledged · transition failed (state unchanged + retry) · forbidden (relationship-scoped 403, no existence leak) · not found.
- **Transitions:** Cancel during authoring → task list with "Draft saved" confirmation (server-side draft); a failed transition keeps the prior state visible, never half-advanced; review → living carries the exact document id in the intent; parent sign shows "Signed · {date}" and the learner name from the document, not the active learner.
- **API:** `GET /api/iep/[learnerId]`, `GET /api/iep/tasks`, `POST /api/iep/create`, `POST /api/iep/tasks/[taskId]`; policy-driven approvals; audit `iep.lifecycle.transition`. Comms `iep-notify` templates unchanged.
- **Test IDs (proposed):** *iep-root*, *iep-readiness-{item}*, *iep-create*, *iep-draft-saved*, *iep-submit-review*, *iep-transition-error*, *iep-review-root* (`data-document-id`), *iep-review-sign*, *iep-review-signed*, *iep-living-root* (`data-document-id`), *iep-denied*.
- **Evidence:** Maestro with synthetic teacher + parent participants; draft persistence, exact document id, transition recovery and unauthorized denial asserted; opening `IepLiving` alone is not lifecycle proof.
- **Fixture / lease:** `teacher.primary`, `parent.primary`, `learner.alpha` (IEP domain isolated per run).

## 4. `baseline-handoff` (parent submits; learner starts and resumes the same run)

- **Entry:** `ParentHome` CTA / `CareTeam` → `/parent/learners/[learnerId]/readiness` → `BaselineReadiness`.
- **Screens:** `BaselineReadiness` (contributors, who's missing) → `Baseline` (parent canonical intake) → Ready → **Hand off to {learner}** → `Login` learner mode (`PinGate`, learner preselected) → `LearnerBaseline` (adaptive runner) → background / kill → relaunch → resume the **same** run.
- **States:** waiting (missing contributors named) · submitting · finalize failed (`baseline-finalize-retry`, `baseline-finalize-ref`) · ready · handoff · running · interrupted → resumed (same `runId`, progress kept) · outage mid-run → resume on reconnect · forbidden contributor · not found.
- **Transitions:** add the explicit handoff CTA on Ready → PinGate with the learner preselected; `LearnerBaseline` cold-open resumes via the server session ("Welcome back — picking up where you left off"), never restarts from zero; leaving mid-baseline persists.
- **API:** `GET /api/learners/[learnerId]/baseline` · `POST /api/onboarding/baseline-config` (parent canonical) · `GET /api/parent/learners/[learnerId]/baseline-contributors` · `POST /api/auth/login` (PIN, server-verified). Errors: finalize failure with reference id (existing); PIN error (no offline grant).
- **Test IDs:** `baseline-finalize-retry`, `baseline-finalize-ref`; proposed *readiness-root*, *readiness-missing-{contributor}*, *readiness-ready*, *readiness-handoff-cta*, *baseline-root*, *baseline-submit*, `auth-pin-screen` (manifest), *learner-baseline-root* (`data-run-id`), *learner-baseline-resume*, *learner-baseline-progress*.
- **Evidence:** isolated learner with genuinely incomplete baseline; `runId` asserted equal before and after kill; Math, ELA, Speech, SEL scope preserved; never resets shared `learner.alpha` or peers' lesson readiness.
- **Fixture / lease:** dedicated baseline learner alias (07 §11 notes C1 must define it); mutable lease on that learner's baseline domain.

## 5. `messages-notification-destinations` (parent)

- **Entry:** `ParentNotifications` row · OS push tap · cold start (`getLastNotificationResponseAsync`).
- **Screens:** `ParentNotifications` → resolver → `Messages` thread / `SessionReview` / `LearnerDetail` (brain subview) / `ParentIepReview` / `Billing` → Back → `ParentNotifications` (offset + filter restored).
- **States:** loading · empty · unread / read · opening (busy) · mark-read failed (retry) · stale (cached, read-only) · notice · gone · revoked · wrong role (`link-recovery`) · wrong account · held through sign-in · duplicate tap.
- **Transitions:** replace `NOTIF_SCREEN[kind]` with the resolver over `destination.path + learnerId` (01 §4); separate mark-read control; recipient check after sign-in; same resolver for in-app rows and notification-response taps; Back restores the inbox entry.
- **API:** `GET /api/comms/notifications/:userId` (+ `destination`) · `POST /api/comms/notifications/:id/read` · destination reads authorize. Push data + `notificationId`, `recipientUserId` (07 §2).
- **Test IDs (proposed):** *notif-root*, *notif-row* (`data-notification-id`, `data-destination-kind`, `data-read`), *notif-row-open*, *notif-row-mark-read*, *notif-row-unread*, *notif-row-notice*, *notif-row-retry*, *notif-stale*, *notif-context-strip*, *notif-gone*, *notif-revoked*, *notif-wrong-account*, `link-recovery` (existing screen) + *link-recovery-wrong-role*.
- **Evidence:** in-app row (Maestro) **and** OS notification tap through the real notification-response boundary via a deterministic delivery path; exact resource ids and persisted `readAt` asserted; Back restoration; held through sign-in and cold start. Direct `openLink` proves deep-link routing only.
- **Fixture / lease:** `parent.primary`; notification rows created through the real `in-app-notify` path with known destinations; read state reset per attempt.
- **Manifest fix:** backendReads/Writes (07 §3).

## 6. `session-review` (parent, P2)

- **Entry:** Sessions tab → `ParentSessions` → row · or a notification destination.
- **Screens:** `ParentSessions` → `SessionReview` (`/parent/learners/[learnerId]/sessions/[sessionId]`) → Back → list.
- **States:** loading · summary (completed / not completed pill) · not found (missing id, 404, or foreign learner — identical, no oracle) · error + retry · per-card error in the list.
- **Transitions:** list rows carry BOTH ids into the intent (`navIntent`); Back returns to the list with offset; the learner name comes from the summary payload and is checked against `learnerId`.
- **API:** `GET /api/lesson-shell/summaries/[learnerId]` (list) · `getLessonShellSummary(sessionId)` (learning-svc via BFF); authorization at read.
- **Test IDs (proposed):** *sessions-root*, *sessions-row* (`data-session-id`), *session-review-root* (`data-session-id`, `data-learner-id`), *session-review-completed*, *session-review-not-found*, *session-review-back*.
- **Evidence:** real completed synthetic session; exact summary, learner context and Back asserted; empty / unavailable / foreign cases. A list heading or completion celebration is not proof.
- **Fixture / lease:** `parent.primary`, `learner.alpha`; read-only domain.

## 7. `classroom-sync` (teacher)

- **Entry:** teacher tab Weekly · `classroom-sync` destination → `TeacherWeekly` (**`TeacherClassroomSync` no longer exists** — 07 §9).
- **Screens:** `TeacherWeekly` (context chips) → `ClassFocusCard` (provider freshness fresh / stale / never; needs-a-look count) → **new Sync section**: Sync now → running → per-item results (roster + classwork: synced · skipped · failed + reason) → rerun (idempotent) → corrections / syllabus link on web (existing working handoff with `?classId=`).
- **States:** no classes (direct mode; weekly plans still work) · provider none (connect stays a web/admin control) · fresh / stale / never · syncing · partial failure (per item, retry) · provider unavailable (honest error, never success) · rerun (no duplicate roster/classwork effects) · forbidden (integration owned by another staff account — not operable).
- **Transitions:** add teacher-scoped Sync now + results to the class card; "Open on web" handoff unchanged; screen reloads on foreground after the handoff (existing).
- **API:** `GET /api/integrations/[id]` (overview + last run items) · `POST /api/integrations/[id]/sync` (**verify teacher class-scope authorization on integration-svc `routes/classroom-sync.ts`; if admin-only, re-scope the journey by an approved decision record — do not fake a control**); audit `integration.sync.completed`. Provider consent is never automated.
- **Test IDs (proposed):** *weekly-root*, *weekly-context-{id}*, *class-sync-card*, *class-sync-freshness* (`data-freshness`), *class-sync-now*, *class-sync-running*, *class-sync-results*, *class-sync-item* (`data-item-id`, `data-result`), *class-sync-item-retry*, *class-sync-error*, *class-sync-open-web*.
- **Evidence:** Maestro against a controlled provider sandbox or supported test integration; real sync triggered; per-item results inspected; partial/transient failure recovered; idempotent rerun verified (same counts, no duplicates).
- **Fixture / lease:** `teacher.primary` + a sandbox integration alias (C1 to define); exclusive lease on the integration's mutation domain.
- **Manifest fix:** `mobileScreen: TeacherClassroomSync → TeacherWeekly`.

---

## Cross-cutting Android rules

- Hardware Back inside any journey pops the intent stack; on a cold stack it goes to `intent.parentDestination`, never a blank screen.
- Learner context is set from the intent (`learnerContext`) and verified against the roster before a word of content renders.
- Every terminal error names a recovery; `RecoveryCard` kinds (not-found, denied, offline) are reused.
- Evidence tags: `android` on the seven flows; iOS twins untouched.
