# Invitations: verification notes (web, native, services)

Candidate: main 21dc22a5e (= f4b777749 plus one e2e spec change). Checked 2026-11-15.
While I worked, six `ci(diagnose)` commits and a docs commit were added on top of the checkout (HEAD b3d5f5d2f). `git diff --name-only 21dc22a5e HEAD` lists only `.github/workflows`, `docs/handoff`, `scripts/ci`; none of the code or tests below changed.
`git status --short` is empty at the end. Two temporary test files were copied into `apps/web/src/components/invite/`, run, and deleted; copies are in `probes/`.

All paths below are relative to `/home/user/AIVO-LEARNING-ENTERPRISE-READY` unless they start with `probes/` or `run-`/`probe-` (those are in this notes directory).

## Verdict

**works-with-defects.** Sending, accepting, declining and expiring an invitation work and are proven by tests. Removing and reminding from the parent Team page (web and native) is where it breaks: the page calls two older family-svc routes that no service test covers, and I reproduced four failures on them, plus an accept-versus-removal race and a wrong message for an unverified invitee.

## How the area is built (needed to read the table)

Three invitation systems exist side by side:

1. **Team relationships** (family-svc tables `learner_parents`, `learner_teachers`, `learner_caregivers`, `learner_therapists`). Created from the parent Team page and the onboarding contributors step. Accepted through `POST /api/family/collaboration/accept-invite`.
2. **Access invitations** (family-svc `access_invitations` to `access_grants`): caregiver and therapist permission grants. Accepted through `POST /api/access/invitations/:id/accept`.
3. **Identity invitations** (identity-svc `district_admin_invites`): school or organisation issued guardian, teacher and staff accounts. Accepted by setting a password (`POST /api/auth/accept-invite`) or through Clerk (`POST /api/auth/clerk/accept-invite`).

Web and native share one API client (`apps/web/src/lib/api/index.ts`, imported by native as `@mobile/shared`), so both send the same requests. All emails link to `/accept-invite?token=...&email=...`.

The Team page uses a mix of routes:

| Action | Request (web `team/page.tsx`, native `CareTeam.tsx`) | Route |
|---|---|---|
| Invite | `POST /api/learners/:id/team/{parents,teachers,caregivers,therapists}/invite` | `learner-team.ts:747,909-912` (current) |
| List | `GET /api/family/collaboration/:id/members` | `collaboration.ts:424` |
| Remind | `POST /api/family/collaboration/invites/:kind/:id/resend` | `collaboration.ts:2513` (older) |
| Remove | `DELETE /api/family/collaboration/:learnerId/member/:id?memberType=:kind` | `collaboration.ts:1182` (older) |

The current remove, cancel and resend routes (`learner-team.ts:916,990,1188`) are the ones the service tests and e2e suites drive. No UI calls `DELETE /api/learners/:id/team/members/:id`; the onboarding contributors step calls the current cancel and resend through `apps/web/src/server/services/assessment/baselineContributors.ts:631,709`.

## Step table

Status rule: **proven** = a test exercised the step and passed on the candidate (a hosted run that executed on f4b777749, or a run here). **reading-only** = I read the code, no test ran. **unproven** = a test exists but has not run on the candidate. **failing** = I reproduced a defect (D-number below).
"hosted" refers to `../hosted.md`. "here" refers to the runs listed under Commands.

### 1. Team relationships: co-parent, caregiver, teacher, therapist

| # | Step | Surface | Code | Proof | Status |
|---|---|---|---|---|---|
| 1.1 | Parent sends invite from Team page | web | `apps/web/src/app/parent/learners/[learnerId]/team/page.tsx:134-172`, `apps/web/src/lib/api/index.ts:2001` | Outcome mapping `send-outcome.test.ts` 14 (hosted web shard, here). The page itself has no test. | reading-only |
| 1.2 | Parent sends invite from Care team screen | native | `apps/mobile/src/screens/CareTeam.tsx:143` | `CareTeam.test.tsx` has one case (contribution read failure), none for send. Maestro `care-team-invitation-access.yaml` not run. | unproven |
| 1.3 | Invite row created, idempotent re-invite, auto-seat of an existing verified account | service | `services/family-svc/src/routes/learner-team.ts:747-907` | hosted db-certification family-svc 840/840; golden journey G2; here `co-parent-invite-lifecycle`, `invite-eligibility-and-delivery`, `learner-team-seats` | proven |
| 1.4 | Seat limits per plan, upgrade denial, concurrent invites | service | `learner-team.ts` (`withSeatReservation`), `lib/collaboration-seats.ts` | here `learner-team-seats` 11 cases; hosted team-seats 3 | proven |
| 1.5 | Seeded parent reads own team, cannot read another learner's | e2e | `e2e/tests/team-seats.spec.ts:78,96` | hosted: 2 skipped (no family-svc e2e seed) | unproven |
| 1.6 | Invite rate limit (per user, per tenant, durable) | service | `services/family-svc/src/lib/invite-rate-limit.ts` | here `invite-rate-limit` 8, `invite-hygiene` | proven |
| 1.7 | Invite email dispatched; outcome sent / pending / failed reported to the parent | service | `learner-team.ts:299` | here `team-invite-comms-fail-loud` 5; hosted fullstack "comms outage dead-letters; resend after recovery delivers" | proven |
| 1.8 | comms-svc renders and sends the team invite email | service | `services/comms-svc/src/routes/notifications.ts:1581` | here `branded-templates`, `template-cta`, `internal-key-either-name`; hosted fullstack delivery test | proven |
| 1.9 | Reminder and expiry-warning jobs and templates | service | `services/comms-svc/src/lib/inviteReminderService.ts`, `notifications.ts:2427` | here `invite-reminder-jobs`, `invite-reminder-templates` | proven |
| 1.10 | Team list shows each seat and its state | service | `collaboration.ts:424-495` | here `co-parent-invite-lifecycle`, `learner-team-seats` "members endpoints expose per-role seat usage" | proven |
| 1.11 | Remind a teacher, caregiver or therapist: token rotated, expiry reset | service | `collaboration.ts:2513-2578` | here `invite-hygiene` "invite resend: bumps invitedAt..." | proven |
| 1.12 | Remind reports whether the email went out | web, native, service | `collaboration.ts:2571-2577`, `team/page.tsx:175-179`, `CareTeam.tsx:193-200` | probe D | **failing (D5)** |
| 1.13 | Remind an invited co-parent | web, native, service | `collaboration.ts:2530,2638-2640` | probe A | **failing (D2)** |
| 1.14 | Remove an invited co-parent | web, native, service | `collaboration.ts:1194-1214` | probe A | **failing (D2)** |
| 1.15 | Remove a teacher, caregiver or therapist from the Team page (no dependent rows) | service | `collaboration.ts:1182-1227` | No test in the repo calls this route. Probe B and G: 200, row deleted, access gone. | proven (probe only) |
| 1.16 | Remove a therapist who has recorded a session, goal or note | web, native, service | `collaboration.ts:1204-1209` | probe F | **failing (D3)** |
| 1.17 | Team page removal is mirrored to baseline readiness | service | `collaboration.ts:1194-1209` (no `mirrorRelationshipLifecycle`) | probe C | **failing (D4)** |
| 1.18 | Current remove route: soft delete, revoke event, tombstone, realtime event | service | `learner-team.ts:1188-1256` | here `learner-team-seats`, `revocation-tombstones` 6, `c01-probe-tombstone-legacy`; hosted baseline-readiness S12 | proven |
| 1.19 | Current cancel and resend (onboarding contributors step) | service, BFF | `learner-team.ts:916,990`; `baselineContributors.ts:631,709` | here `learner-team-seats` "cancel releases it", `baseline-contributors-diagnostics` 14; hosted web shards | proven |
| 1.20 | Repeat removal | service | `learner-team.ts:1188`, `collaboration.ts:1182` | probe G: 200 both times on both routes, one revoke event | proven (probe only) |
| 1.21 | Email link opens `/accept-invite`; signed-out visitor is sent to sign-in and returns | web | `apps/web/src/app/accept-invite/page.tsx:54-142` | staging spec "interrupted sign-in does not consume the invitation" last passed on 4ece0717a | unproven |
| 1.22 | Accept step waits for resolution, then accepts; shows the contributor's next task | web | `apps/web/src/components/invite/AcceptInviteClient.tsx:205-443` | `AcceptInviteClient.test.tsx` 11 (hosted, here); `guardian-acceptance-readback` 5 | proven |
| 1.23 | Accept binds the row to the caller (verified email, role match, token or scope) | service | `collaboration.ts:1543-2158` | here `collaboration`, `co-parent-invite-lifecycle`, `invite-eligibility-and-delivery`, `full-chain-invite-flows`; hosted db-certification | proven |
| 1.24 | Accept by an account of another role leaves the invite pending and says which role is needed | service, web | `collaboration.ts:1595-1605`; `AcceptInviteClient.tsx:409-416` | here `invite-eligibility-and-delivery`; hosted discovery-ui "not accepted by an account of another role" | proven |
| 1.25 | Accept by a different signed-in account (other email) | service | `collaboration.ts:1666-1675` | probe G: 200, count 0, row stays PENDING; here `teacher-parent-invite` wrong-email case | proven |
| 1.26 | Wrong-account screen on web | web | `AcceptInviteClient.tsx:381-382,505-520` | staging spec "wrong recipient cannot accept" not run on candidate | unproven |
| 1.27 | Invitee with an unverified email presses Accept | web, service | `collaboration.ts:1554-1558`; `apps/web/src/lib/invites/reason.ts:29-55` | probe web-unverified | **failing (D6)** |
| 1.28 | Reuse of an accepted link | service | `collaboration.ts:1672` | probe G: 200, count 0, row stays ACCEPTED | proven (probe only) |
| 1.29 | Expired link | service | `collaboration.ts:1678-1695` | probe G: 200, count 0, row becomes EXPIRED | proven (probe only) |
| 1.30 | "No pending invitation", "Accept your invitation", "Invitation declined" screens in the user's language | web | `AcceptInviteClient.tsx:482,490,514,591,639,716-722,736,742` | literals in source | **failing (D8)** |
| 1.31 | Decline | service | `collaboration.ts:2165-2422` | here `co-parent-invite-lifecycle`; hosted baseline-readiness S9/S10 | proven |
| 1.32 | Accept racing a removal or cancel | service | `collaboration.ts:1697-1705` (and the same unguarded update at 1639, 1755, 1852) | probes accept-vs-remove (3 variants) | **failing (D1)** |
| 1.33 | Co-parent accept grants tenant membership; suspend, downgrade, remove revoke it | service | `services/family-svc/src/lib/co-parent-membership.ts` | here `co-parent-membership` 4, `d10-co-parent-roster` 2 | proven |
| 1.34 | What the invited person can see after accepting | service | `packages/db/src/learner-policy/read-policy.ts:620-720` | probe E; here `caregiver-typed-denials`, `therapist-scope`, `learner-access`, `revocation-tombstones` | proven |
| 1.35 | Parent is notified of an accept or decline | service | `collaboration.ts:213` | no test found | reading-only |
| 1.36 | Deep link parsed on native (`aivo://accept-invite`, universal link) | native | `apps/mobile/src/linking.ts:65` | here `linking.test.ts` (node:test) | proven |
| 1.37 | Native invite gate and accept screen | native | `apps/mobile/src/screens/InviteGate.tsx:27`, `AcceptInvite.tsx:54-215` | here `invite-gate-reasons`, `inviteResolution` (node:test, logic only). Jest `InviteGate.test.tsx`, `AcceptInvite.test.tsx` passed on 91d1e9d7c (one commit before the candidate, Dockerfile-only difference); could not run here. | unproven |
| 1.38 | Device flows: care-team invite and removal, collaboration acceptance | native | `apps/mobile/.maestro/flows/care-team-invitation-access.yaml`, `collaboration-invitation-acceptance.yaml` | no device run on any recent commit; both flows are Android-only | unproven |
| 1.39 | Staging acceptance journey (6 cases) | web e2e | `e2e/tests/staging/invitation-collaboration-acceptance.spec.ts` | last passed on 4ece0717a (220 commits back); fixture lane skipped on the candidate | unproven |

### 2. Access invitations (caregiver and therapist permission grants)

| # | Step | Surface | Code | Proof | Status |
|---|---|---|---|---|---|
| 2.1 | Parent issues invitation; seats reserved; plan limits | service | `services/family-svc/src/routes/access-grants.ts:484,599` | here `access-invitation-verification-and-seats` RT-05, RT-06 | proven |
| 2.2 | Recipient lists and resolves the exact invitation, before and after consumption | service | `access-grants.ts:765,825` | here `access-invitation-accept-atomicity` 9, 10, 12 | proven |
| 2.3 | Accept: one winner under concurrency, replay 409, expired 410, wrong recipient 403, rollback on failure | service | `access-grants.ts:361,877` | here `access-invitation-accept-atomicity` 1-8 | proven |
| 2.4 | Cancel wins against a racing accept | service | `access-grants.ts:1165` | here atomicity 3, 3b | proven |
| 2.5 | Unverified or changed-email account cannot accept without the token | service | `access-grants.ts:877` | here RT-04 (3 cases) | proven |
| 2.6 | Decline, resend | service | `access-grants.ts:1049,1109` | no dedicated case found in the suites I ran | reading-only |
| 2.7 | Web accept of a resolved access invitation; lost response recovers to accepted | web | `AcceptInviteClient.tsx:237-269,388-403` | `AcceptInviteClient.test.tsx` (hosted, here) | proven |
| 2.8 | Native resolution and failure mapping | native | `apps/mobile/src/inviteResolution.ts:21` | here `inviteResolution.test.ts` | proven |

### 3. Identity invitations (school or organisation issued guardian, teacher, staff)

| # | Step | Surface | Code | Proof | Status |
|---|---|---|---|---|---|
| 3.1 | Issue parent invite, resend, list | service | `services/identity-svc/src/routes/parents.ts:364-517` | here `parent-invite` 4 | proven |
| 3.2 | Issue teacher and staff invites | service | `school.ts`, `district.ts:1341`, `district-invitations.ts:197` | here `teacher-invite-lifecycle` 3, `district-staff-invite` 8, `school-teachers`, `district-invite-rate-limit` 6 | proven |
| 3.3 | Invite emails carry the internal key; unconfigured production sends nothing | service | `district-invitations.ts:135-139` | here `comms-internal-key-senders` | proven |
| 3.4 | Public preview by token: valid, revoked 403, expired, consumed, throttled | service | `services/identity-svc/src/routes/auth.ts:2967` | here `accept-invite` 21, `invite-preview-consumed-collaboration-token` 1 | proven |
| 3.5 | Accept with password: account created once, reuse refused, concurrent accept has one winner | service | `auth.ts:3027` | here `accept-invite` | proven |
| 3.6 | Request a new invitation from an expired link | service | `auth.ts:3594`; comms `notifications.ts:2496` | here comms `invite-request-new` | proven |
| 3.7 | Revoke: repeat is a no-op, concurrent revokes write once (b93baedf9, 32938196f) | service | `services/identity-svc/src/lib/invite-revoke.ts:39-52`; `parents.ts:415`, `district-admins.ts:473`, `district-invitations.ts:472`, `district.ts:1486`, `school.ts:798`, `admin.ts:1262` | here `invite-revoke-idempotent` 12 pass; same test against the code with both fixes reversed: 9 fail, 3 pass | proven |
| 3.8 | Clerk accept: verified email match, mismatch 403, expired 410, suspended workspace, double accept | service | `services/identity-svc/src/routes/clerk-exchange.ts:460` | here `clerk-exchange` (cases 4, 5, 19-22); hosted staging clerk lane on f4b777749: J7/J8/J9 passed | proven |
| 3.9 | Web password form and unavailable states | web | `apps/web/src/components/invite/WelcomeAcceptForm.tsx`, `InviteUnavailable.tsx`, `accept-invite/page.tsx:63-110` | here `invite-client-ip.test.tsx` 10, `reason-contract-codes` 4 (hosted web shard too) | proven |
| 3.10 | Staging identity acceptance journey (5 cases) | web e2e | `e2e/tests/staging/invitation-identity-acceptance.spec.ts` | last passed on 4ece0717a; not run on candidate | unproven |

### 4. Teacher invites a parent; older guardian invite; legacy page; fixtures

| # | Step | Surface | Code | Proof | Status |
|---|---|---|---|---|---|
| 4.1 | Teacher invites a learner's parent; resend; revoke; cross-tenant refused | service | `collaboration.ts:2729,2938,3019` | here `teacher-parent-invite` 4, `full-chain-invite-flows` | proven |
| 4.2 | Parent accepts teacher's invite; only the learner's own parent can | service | `collaboration.ts:1913-2055` | here `teacher-parent-invite` | proven |
| 4.3 | Older `invite-guardian` route reserves the same seat | service | `services/family-svc/src/routes/guardian-and-pin-help.ts:202` | here `guardian-and-pin-help` 4, `co-parent-invite-lifecycle` | proven |
| 4.4 | Legacy page `/invite/[token]` for a signed-in non-Clerk session | web, service | `apps/web/src/components/invite/AcceptInviteView.tsx:128-178`; `services/family-svc/src/routes/reports-recs.ts:654-670` | probes legacy-invite-page, web-legacy-invite-view | **failing (D7)** |
| 4.5 | Web invitation lease holds `invite.collaboration` (e7a22e63a) | test fixtures | `e2e/utils/invitation-lease.ts`, `scripts/ops/staging-fixture-controller-core.mts` | here `invitation-lease.test.ts` 14, `staging-fixture-controller.test.mjs` and two neighbours 298 | proven |

Counts: 62 steps (section 1: 39, section 2: 8, section 3: 10, section 4: 5).
- proven 42 (four of them by my probes only, because no repository test covers them: 1.15, 1.20, 1.28, 1.29)
- reading-only 3: 1.1, 1.35, 2.6
- unproven 8: 1.2, 1.5, 1.21, 1.26, 1.37, 1.38, 1.39, 3.10
- failing 9: 1.12, 1.13, 1.14, 1.16, 1.17, 1.27, 1.30, 1.32, 4.4 (eight defects; 1.13 and 1.14 share D2)

## Changes since the audit pin

`git log --oneline dda9a65be..21dc22a5e` over the invitation files (all tracked files with "invit" in the name, plus `collaboration.ts`, `learner-team.ts`) lists 8 commits:

| Commit | Behaviour change in this area | Test | Result |
|---|---|---|---|
| b93baedf9 | Five identity-svc revokes: repeat is a no-op, concurrent revokes write once | `invite-revoke-idempotent.test.ts` | 12/12 pass here. With this fix and 32938196f both reversed, 9 of 12 fail: the 8 cases the commit message names plus the admin.ts case. I did not reverse this commit alone. |
| 32938196f | Platform district-invite revoke guarded against a concurrent repeat | same file, admin.ts case | passes here; fails in the reversed run above |
| e7a22e63a | Fixture controller only (re-arm cleanup, lease) | `invitation-lease.test.ts`, `staging-fixture-controller.test.mjs` | 14 and 298 pass here. Not run against the pre-fix code (the suite takes 9.5 minutes); by reading, the "round four" cases pass `--lease-resources invite.collaboration` to renew, which the earlier code ignored. |
| 30168f802 | Log lines moved to the service logger | none needed | reading-only |
| c338cd0c4 | Recipient addresses hashed in logs | CI log-hygiene gate | not run here |
| 9b3f073af, fbdcef9e7, 830647419 | Dev secret refusal, BFF header allowlist, holiday-progress token | not invitation behaviour | not checked |

Reversal check method: `git archive HEAD services/identity-svc` into `mutation/`, `patch -R` with `git show 32938196f -- services/identity-svc/src` then `git show b93baedf9 -- services/identity-svc/src` (both applied cleanly), dependencies linked from the checkout, then the current test file run there. Log: `mutation-revoke-prefix.log` (12 tests, 3 pass, 9 fail). The fixes cover identity-svc invites only. The family-svc removal and accept paths have no such guard (D1).

## Defects reproduced

Every probe is a node:test or vitest file under `probes/`. Service probes run with
`cd services/family-svc && COMMS_SVC_URL=http://127.0.0.1:9 DATABASE_URL=postgres://invcheck:invcheck@127.0.0.1:5432/invcheck_fam pnpm exec tsx --test <file>`.
They build a Fastify app with the real route modules and call them with `app.inject`.

### D1. An accept overwrites a removal or cancel that committed first (wrong-result)
- Trigger: the parent cancels or removes a pending invitation while the invitee's accept request is in flight.
- Actual, cancel variant: `POST /api/learners/:id/team/invitations/:inviteId/cancel` answers 200 `{"status":"cancelled"}` and the row is CANCELLED. The accept then answers 200 with `count: 1`, the row ends ACCEPTED bound to the caregiver, and `GET /api/family/collaboration/connected-learners` for the caregiver lists the learner.
- Actual, current remove variant (`DELETE /api/learners/:id/team/members/:id`): row ends ACCEPTED with `revoked_at` still set.
- Actual, Team page remove variant: the row is deleted, the accept still answers `count: 1` and enqueues `relationship.accepted` for a relationship that no longer exists.
- Expected: the accept changes nothing and reports no acceptance.
- Cause: the accept reads PENDING rows, then updates by id only: `services/family-svc/src/routes/collaboration.ts:1639-1647` (teacher), `1697-1705` (caregiver), `1755-1763` (therapist), `1852-1860` (co-parent). The access-invitation accept re-checks under a row lock (`access-grants.ts:361`); this path does not.
- Reproduction: `probes/probe-accept-vs-remove.test.ts` (the earlier verifier's probe, unchanged: fails as it predicted) and `probes/probe-accept-vs-remove-ui-routes.test.ts` (my two variants). Logs `probe-accept-vs-remove.log`, `probe-accept-vs-remove-ui-routes.log`.
- Timing: the probe forces the window by holding a row lock on another expired invitation for the same address from a second connection. Without that the window is the time between the accept's SELECT and its UPDATE, which grows with the number of pending rows for the address. I did not measure how often it occurs unforced.

### D2. Remind and Remove always fail on a co-parent row (blocks-journey for that row)
- Trigger: on the Team page (web or native) the parent invites "Other parent or guardian", then presses Remind or Remove on that row. The buttons render for every role (`team/page.tsx:425-447`, `CareTeam.tsx:416-431`). The same applies to Remove on the parent's own row, which is also listed.
- Actual: `POST /api/family/collaboration/invites/parent/<id>/resend` answers 400 `{"error":"kind must be teacher | caregiver | therapist | teacher_parent"}`. `DELETE /api/family/collaboration/<learnerId>/member/<id>?memberType=parent` answers 400 `{"error":"memberType query param required (teacher|caregiver|therapist)"}`. The row stays PENDING. The web page then shows its email-delivery warning text (`team/page.tsx:178,189`), the native screen "remindFailed" / "removeFailed".
- Expected: the reminder is sent; the seat is removed.
- Code: `collaboration.ts:1194-1214`, `2530-2640`; client `apps/web/src/lib/api/index.ts:2015-2020`.
- Reproduction: `probes/probe-team-page-routes.test.ts` test A. The UI half (buttons shown for the parent role, `teamRole` passed as the kind) is by reading.

### D3. Removing a therapist who has recorded a session returns 500 and the therapist keeps access (blocks-journey)
- Trigger, all through real routes: parent invites a therapist on the Team page; therapist accepts; parent grants "Clinical (full)" (`POST /api/access/learner/:id/invite/therapist` with `preset: "therapist.clinical_full"`, therapist accepts); therapist records a session (`POST /api/family/therapy-sessions`, 201, `therapy_sessions.therapist_id` = the team row id, set at `family-goals.ts:269`); parent presses Remove.
- Actual: `DELETE /api/family/collaboration/<learnerId>/member/<id>?memberType=therapist` answers 500 ("Failed query: delete from learner_therapists ..."). The row stays ACCEPTED. The current route on the same row answers 200 and sets REVOKED.
- Expected: 200 and the therapist loses access.
- Cause: the route hard-deletes (`collaboration.ts:1204-1209`); `therapy_sessions`, `therapy_goals` and `therapy_session_note_entries` reference `learner_therapists.id` with no ON DELETE action.
- Reproduction: `probes/probe-team-page-routes.test.ts` test F. In the probe the 500 body carries the SQL text; that comes from Fastify's default error handler in my bare app, so I do not claim the deployed service leaks it.

### D4. Team page removal sends no revoke event to baseline readiness (wrong-result)
- Trigger: parent removes a teacher (or caregiver, therapist) on the Team page.
- Actual: the row is deleted and `adaptive_event_outbox` has no row for that relationship. The current route enqueues `relationship.revoked`.
- Expected: the same event, so assessment-svc invalidates that member's evidence links and re-derives readiness (`services/assessment-svc/src/routes/baseline-requirements.ts:597`; hosted S12 proves this for the current route only).
- Code: `collaboration.ts:1194-1225` has no `mirrorRelationshipLifecycle` call; compare `learner-team.ts:1209-1217`.
- Reproduction: `probes/probe-team-page-routes.test.ts` test C. The effect inside assessment-svc was not executed; it is inferred from the consumer code.

### D5. Remind says "sent" when the email was not sent (degraded)
- Trigger: parent presses Remind while comms-svc is unreachable or rejects.
- Actual: `POST /api/family/collaboration/invites/caregiver/<id>/resend` answers 200 `{"success":true}`; the web button turns to "Reminded", native shows "remindSent". The current resend route on the same row answers `emailDelivery.status: "failed"`.
- Expected: the delivery outcome, as the invite and the current resend report it.
- Code: `collaboration.ts:2571-2577` (`void sendTeamInviteEmail`), `137-161` (errors swallowed).
- Reproduction: `probes/probe-team-page-routes.test.ts` test D.

### D6. Unverified invitee is told the invitation is no longer available (wrong-result)
- Trigger: an invitee whose account email is not verified opens a Team-page invitation link on the web and presses Accept.
- Actual: family-svc answers 403 `{"error":"Verify your email address before accepting invitations."}` with no `code`. The page shows "This invitation isn't available" / "This invitation is no longer available for your account." (`data-testid="invite-unavailable-revoked"`).
- Expected: the existing "Verify your email first" state (`invite-unavailable-verification_required`).
- Code: `collaboration.ts:1554-1558` (no code on the 403; the access route sends `policy.denied_email_unverified`); `apps/web/src/lib/invites/reason.ts:29-55` maps a bare 403 to "revoked"; `AcceptInviteClient.tsx:739-742` drops the server message once a reason is set.
- Reproduction: `probes/probe-web-unverified-accept.test.tsx` (real web transport and component, fetch stubbed with the service's answers; the service answer itself is confirmed by probe G). Log `probe-web-unverified-accept.log`.
- Reach: accounts whose `users.email_verified` is false. Clerk sign-ups arrive verified, so this is the password sign-up path. Native shows a generic "acceptFailed" in the same case (by reading, `AcceptInvite.tsx:165-176`).

### D7. Legacy page `/invite/[token]` shows a revoked invitation as open and reports a false acceptance (wrong-result, narrow reach)
- Trigger: a signed-in non-Clerk session opens `/invite/<learner_caregivers row id>`.
- Actual: `GET /api/family/collaboration/invite/<id>` returns `status: "pending"` for a REVOKED row and for an expired row, with `expiresAt` set to 14 days from now regardless of the stored value. Accept posts `{ token: <row id> }`; the service answers 200 `count: 0` and changes nothing; the page shows "You're on the team!".
- Expected: revoked and expired states; no accepted screen when nothing was bound.
- Code: `services/family-svc/src/routes/reports-recs.ts:662,668`; `apps/web/src/components/invite/AcceptInviteView.tsx:171-177`.
- Reproduction: `probes/probe-legacy-invite-page.test.ts` (the earlier verifier's probe: fails as it predicted) and `probes/probe-web-legacy-invite-view.test.tsx`.
- Reach: no email links to this page; emails link to `/accept-invite`. It is reached by a typed or old URL. With Clerk on, Clerk sessions get a different component.

### D8. Accept page has English-only text (cosmetic)
- `apps/web/src/components/invite/AcceptInviteClient.tsx` lines 482, 490, 514, 591, 639, 716-722, 736, 742 are string literals ("Accept your invitation", "No pending invitation", "Invitation declined", "Go to dashboard", ...). The app ships 10 locales (`apps/web/messages/`). Every key the invite components request does exist in all 10 locales (script check); these lines do not use keys.
- Reproduction: `grep -n "Accept your invitation\|No pending invitation\|Invitation declined" apps/web/src/components/invite/AcceptInviteClient.tsx`.

## The two earlier probes: outcome

- `probe-accept-vs-remove.test.ts`: hypothesis confirmed (D1). Fails with `final.status` ACCEPTED instead of REVOKED.
- `probe-legacy-invite-page.test.ts`: both hypotheses confirmed (D7). Revoked and expired rows preview as pending; accept by row id is a silent no-op.

## Observations that are not defects

- A parent-invited therapist who accepts can see the learner in `connected-learners` but gets 403 `policy.denied_no_grant` on the therapist brain view and on session and goal writes until the parent grants the clinical preset. The policy comment states this is intended (`packages/db/src/learner-policy/read-policy.ts:421-432`). Teacher and caregiver read their views at once; a stranger gets 403. Probe E.
- Wrong account, reused link and expired link all end on the same "No pending invitation" screen on the web. Correct, but it does not say which case applies and offers no "request a new invitation".

## Not verified (suspicions, not defects)

- An accepted co-parent gets 403 `parent_owner_required` on `GET /api/family/collaboration/:id/members` (probe E), so the Team page would not load for them. I did not establish whether co-parents are meant to manage the team.
- `GET /api/family/collaboration/invite/:id` has no recipient check (`reports-recs.ts:654-669`): any signed-in account that knows a caregiver row id reads the learner's name and the invitee's email. Not run as a stranger.
- The team list spreads whole teacher, caregiver and therapist rows (`collaboration.ts:483-485`), which include `tokenHash`; only the parent row is projected. Not checked whether the response schema strips it.
- Effect of D4 inside assessment-svc (stale evidence links, readiness not re-derived).
- Whether the deployed family-svc error handler hides the SQL text of the D3 500.
- Native role-mismatch shows a generic failure where the web names the needed role (`AcceptInvite.tsx:169-176` versus `AcceptInviteClient.tsx:409-416`).
- iOS: both invitation Maestro flows are tagged Android only.

## Could not run

- Mobile jest suites (`InviteGate`, `AcceptInvite`, `CareTeam`): `apps/mobile` is outside the pnpm workspace and has no `node_modules`; installing it needs the npm registry. `run-mobile-jest.log` records "jest not found". The node:test suites in the same app ran.
- Staging Playwright specs and Maestro flows: need the staging environment or a device.

## Commands run (all passed unless stated)

Databases: role `invcheck`, template `invcheck_tpl` migrated with `packages/db` `tsx src/migrate.ts`, clones `invcheck_fam`, `invcheck_ident`, `invcheck_comms`. The first migration attempt failed with "out of shared memory" while another agent was migrating on the same cluster; the retry succeeded. To remove: `drop database` each, then `drop role invcheck`.

| Run | Command (cwd) | Tests | Pass | Fail | Skip | Log |
|---|---|---|---|---|---|---|
| identity 1 | `services/identity-svc`: `tsx --test --test-concurrency=2 tests/{accept-invite,invite-revoke-idempotent,invite-preview-consumed-collaboration-token,parent-invite,teacher-invite-lifecycle,district-staff-invite,district-invite-rate-limit}.test.ts` | 55 | 55 | 0 | 0 | `run-identity-1.log` |
| identity 2 | same dir: `tests/{clerk-exchange,school-teachers,platform-district-onboarding,comms-internal-key-senders}.test.ts` | 48 | 48 | 0 | 0 | `run-identity-2.log` |
| identity, fixes reversed | `mutation/services/identity-svc`: `tsx --test tests/invite-revoke-idempotent.test.ts` | 12 | 3 | 9 | 0 | `mutation-revoke-prefix.log` (failures expected) |
| family | `services/family-svc`: `tsx --test --test-concurrency=2` on 21 files (access-invitation-accept-atomicity, access-invitation-verification-and-seats, c01-probe-tombstone-legacy, caregiver-invite-idor, caregiver-typed-denials, co-parent-invite-lifecycle, co-parent-membership, collaboration, full-chain-invite-flows, guardian-and-pin-help, invite-eligibility-and-delivery, invite-hygiene, invite-rate-limit, learner-team-seats, revocation-tombstones, seed-team-fixture, teacher-parent-invite, team-invite-comms-fail-loud, d10-co-parent-roster, learner-access, therapist-scope) | 118 | 118 | 0 | 0 | `run-family-1.log` |
| comms | `services/comms-svc`: `node --test --import tsx --test-concurrency=2` on 11 files (invite-reminder-jobs, invite-reminder-templates, invite-request-new, c02-probe-verify2-creation-race-invites, branded-templates, template-cta, internal-key-either-name, ws5-idempotent-send, outbox-sensitive, tracking-policy, baseline-readiness-notifications) | 57 | 57 | 0 | 0 | `run-comms-1.log` |
| web | `apps/web`: `vitest run --maxWorkers=2` on 12 files (AcceptInviteClient, reason-contract-codes, send-outcome, invite-client-ip, guardian-acceptance-readback, guardian-scope-sync-single-flight, caregiver-scope-sync, d10-co-parent-mirror, baseline-contributors-diagnostics, TeamView, honest-write-fallbacks, ContributionMeta) | 164 | 164 | 0 | 0 | `run-web-vitest.log` |
| mobile node:test | `apps/mobile`: `node --experimental-strip-types --test` on invite-gate-reasons, inviteResolution, linking, e2e-journey-groups | 56 | 56 | 0 | 0 | `run-mobile-node.log` |
| mobile jest | `apps/mobile`: `jest --config jest.config.cjs ...` | not run | | | | `run-mobile-jest.log` (jest not installed) |
| lease | `e2e`: `node --test utils/invitation-lease.test.ts` | 14 | 14 | 0 | 0 | `run-invitation-lease.log` |
| fixture controller | repo root: `node --test scripts/__tests__/{staging-fixture-controller,fixture-lease,mobile-collab-fixture-path}.test.mjs` (573 s) | 298 | 298 | 0 | 0 | `run-fixture-controller.log` |

Total executed here, excluding probes and the reversal run: 810 tests, 810 passed, 0 failed, 0 skipped. No timeouts or flaky results.

Probes (failures are the defects above):

| Probe | Result | Log |
|---|---|---|
| `probes/probe-accept-vs-remove.test.ts` | 1 test, fails (D1) | `probe-accept-vs-remove.log` |
| `probes/probe-accept-vs-remove-ui-routes.test.ts` | 2 tests, both fail (D1) | `probe-accept-vs-remove-ui-routes.log` |
| `probes/probe-legacy-invite-page.test.ts` | 1 test, fails (D7) | `probe-legacy-invite-page.log` |
| `probes/probe-team-page-routes.test.ts` | 7 tests, 3 pass, 4 fail. A fails (D2). B fails on its own precondition (the therapist's session write is 403 without the clinical grant, see Observations; the removal itself answers 200). C fails (D4). D passes and prints the result (D5). E and G pass and print observations. F fails (D3). | `probe-team-page-routes.log` |
| `probes/probe-web-unverified-accept.test.tsx` | 1 test, fails (D6) | `probe-web-unverified-accept.log` |
| `probes/probe-web-legacy-invite-view.test.tsx` | 1 test, fails (D7) | `probe-web-legacy-invite-view.log` |
