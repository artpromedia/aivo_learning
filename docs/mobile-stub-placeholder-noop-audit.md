---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Mobile Stub / Placeholder / No-op Audit (§15)

**Date:** 2026-07-04 · **Branch:** `claude/aivo-mobile-parity-audit-i1qm0a`

Sweep scope: `apps/mobile/src` (excluding `__tests__`) for
`TODO FIXME stub placeholder mock fake demo sample coming-soon not-implemented noop console.log
return [] return null hardcoded`, plus a cross-reference of **every api.* function mobile
screens call (105 distinct)** against the shared layer's implementation.

Headline results:

- **Zero `console.*` calls** in production mobile code.
- **All 105 mobile-called api.* functions perform real wire calls**; fixture objects appear
  only as documented 502/503 degrade paths, never as the sole implementation. The
  "mixed fixture/real layer" risk does **not** manifest for the mobile-reachable surface.
- ~70+ grep hits are false positives (TextInput `placeholder` props, a `"todo"|"done"`
  status-dot enum, documented benign no-op comments).
- The real risk concentrates in the classified findings below. Two were **fixed in
  `9d4f978`** during this audit: the production mock scenario toggle (now `__DEV__`-only)
  and the no-op signup/forgot/reset stubs (now real identity calls; demo-login fallback
  removed). The reset-password deep link is now also routed (partially closing STB-03).

Classification vocabulary: Legitimate test/fixture/demo-only · Production risk · Dead code ·
Needs implementation · Fixed.

| Finding | Classification |
|---|---|
| STB-01 push tap-to-navigate unimplemented | Needs implementation |
| STB-02 unauthenticated Accept-invite dead end + tokenless demo login | Production risk |
| STB-03 general deep-link path routing missing | Needs implementation (reset-password link Fixed in 9d4f978) |
| STB-04 therapist Calendar tab renders permanent fixture via StandardPage | Production risk |
| STB-05 InviteSheet.tsx (hardcoded fixture token) | Dead code |
| STB-06 ~25 screens fall back to "sarah"/"liam"/"maya" ids instead of failing closed | Production risk (latent) |
| STB-07 AppContext.loginLearner tokenless session path | Dead code (remove) |
| STB-08 useData 260ms artificial delay in every build | Production risk (perf; remove or __DEV__-gate) |
| STB-09 StandardPage dead roster/settings branches | Dead code |
| STB-10 stale mobile-notifications.md / mobile-deep-linking.md claims | Needs implementation (docs) |
| Scenario toggle in prod nav (was PAR-05) | Fixed in 9d4f978 |
| Signup/forgot/reset no-op stubs (was PAR-02) | Fixed in 9d4f978 |

## Verdict

Grepping apps/mobile/src (excluding __tests__) for TODO/FIXME/stub/placeholder/mock/fake/demo/sample/coming-soon/not-implemented/noop/console.log/return []/return null/hardcoded surfaced 28 files with hits, but the overwhelming majority (~70+ occurrences) are false positives — TextInput `placeholder` props, a `"todo"|"done"|"current"` UI status-dot enum, and documented no-op comments (push.ts, speak.ts) that are genuinely benign. Zero `console.*` calls exist anywhere in production mobile code. Cross-referencing every `api.*` function mobile screens actually call (105 distinct functions after filtering false matches) against apps/web/src/lib/api/index.ts found that ALL of them perform at least one real wire call (viaService/viaServiceWrite/call/fetch); fixture objects only ever appear as a documented degrade-to-empty fallback for specific error conditions (503/502/"not yet provisioned"), never as the sole implementation — so the CRITICAL CAVEAT about a mixed fixture/real layer does not, in practice, manifest as fixture-only reads for the mobile-reachable surface. The real stub risk instead lives in a handful of concentrated, well-evidenced spots: (1) push-notification tap-to-navigate is completely unimplemented — no listener anywhere calls the parsing/navigation pipeline, contradicting both a code comment and the doc's own acceptance criterion; (2) mobile's unauthenticated "Have a care-team invite? Accept it" entry point on the Login screen is a guaranteed dead end (unlike web, which redirects to sign-in first) and, if it ever succeeded, would route through AppContext's `login(r)` demo path that creates a role session with zero real token; (3) general deep-link path routing beyond accept-invite/reset-password was never built despite being documented as already-implemented; (4) the therapist "Calendar" nav tab has no dedicated screen and permanently renders hardcoded static content through the generic `StandardPage` fallback, a gap the repo's own `check-mobile-role-audit.mjs` gate fails to catch because of a regex scoping bug (verified by running the script — it reports PASS with 0 findings); (5) `apps/mobile/src/invite/InviteSheet.tsx` is 118 lines of fully dead code calling a hardcoded fixture invite token; (6) ~25 screens hardcode a fallback learner/parent identity ("sarah"/"liam"/"maya") instead of failing closed when `currentUser` is null, a systemic pattern that is currently a dead end in practice (gated behind the mostly-unreachable demo login) but is a live landmine; (7) `useData.ts` unconditionally injects a flat 260ms delay before every real fetch, in every build, not gated by `__DEV__`; and (8) two mobile docs (mobile-notifications.md, mobile-deep-linking.md) contain claims that are stale or contradicted by the current code in both directions (overclaiming completeness of tap-routing, underclaiming that the expo-notifications dependency is actually committed).

## Detail rows

| Feature Area | Persona | Web Route/Flow | Mobile Screen/Flow | API/BFF Used | Current Mobile Status | Gap | Severity | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|---|---|---|
| Stubs / placeholders / no-ops (§15) | therapist (only live consumer) | none — web has no /therapist/calendar route either | apps/mobile/src/screens/StandardPage.tsx rendered as App.tsx's default branch (App.tsx:235) | none — pure i18n static content (mobile.pages.therapist.calendar in apps/web/messages/en.json) | Partial | Every other role/screen combo that used to fall here is now intercepted by a dedicated component; the one surviving consumer (therapist Calendar tab) shows permanently hardcoded schedule text that never reflects a real therapist's sessions, and StandardPage still carries dead rosterDetail/settings branches (see STB-09) plus ~32 orphaned i18n catalog keys for roles/screens that are always intercepted before reaching it | P2 | Build a dedicated TherapistCalendar screen wired to real therapy-session data (mirroring TeacherCalendar/ParentCalendar) and add it to routeParity.ts + App.tsx; prune dead StandardPage branches and orphaned catalog keys | No mobile test exercises the therapist-calendar StandardPage path; scripts/check-mobile-role-audit.mjs (the release gate meant to catch exactly this) reports PASS with 0 findings due to a regex bug (STB not fixed) | Partial |
| Stubs / placeholders / no-ops (§15) | caregiver / teacher / therapist (invited role) | apps/web/src/app/accept-invite/page.tsx:59-65 — redirects an unauthenticated visitor to /signin?returnTo=... before ever reaching the collaboration-accept case | apps/mobile/src/screens/Login.tsx:224-228 ("Have a care-team invite? Accept it") → view="invite" → AcceptInvite → onAccept calls AppContext.login(r) (AppContext.tsx:22-23,89) | api.listPendingInvites / api.acceptInvite — both real viaService calls, but require an authenticated bearer token this unauthenticated flow never has | Broken | Reachable production control on the signed-out Login screen dead-ends with "We couldn't load your invitation" for every real user (no token to identify the invitee); the demo login(r) callback it would otherwise invoke sets authRole with currentUser left null — no real session/token — unlike web which gates this behind sign-in first | P1 | Require sign-in before entering this flow (mirror web's redirect-to-signin), and remove or __DEV__-gate the tokenless login(r) demo path | No mobile test covers Login.tsx's "invite" view or AppContext.login() | Broken |
| Stubs / placeholders / no-ops (§15) | all (subscription/PIN-ready/invite/learner-assigned/curriculum-changed/payment-failure events per docs/mobile-notifications.md) | n/a — mobile-only capability | apps/mobile/src/push.ts (registerForPush only); no Notifications.addNotificationResponseReceivedListener or getLastNotificationResponseAsync anywhere in apps/mobile/src | comms-svc push fan-out is real server-side; client-side registration (POST /api/bff/comms/api/comms/devices) is real | Missing | push.ts's own comment ("Notification taps deep-link through the same handler as email links ... so no separate tap-routing lives here") and docs/mobile-notifications.md's acceptance criterion ("Tapping a push opens the correct screen via deep linking") are both contradicted by the code — there is no listener anywhere that reads a tapped notification's payload and calls parseDeepLink/setScreen | P1 | Add a notification-response listener (foreground tap + cold-start getLastNotificationResponseAsync) that extracts a deep link from the payload and routes it through parseDeepLink/routeParity → setScreen | None | Missing |
| Stubs / placeholders / no-ops (§15) | all | standard Next.js routing — every URL resolves | apps/mobile/src/linking.ts parseDeepLink (fully parses {kind:"path", segments, query}) + App.tsx Shell effect (App.tsx:281-292) which only acts on kind==="accept-invite" or segments[0]==="reset-password" | n/a | Partial | docs/mobile-deep-linking.md's own "Target design" section (routing /parent/learners/[id]/..., /learner/... via routeParity.ts) was never implemented; any other deep link (e.g. a link to a specific learner) parses successfully then is silently discarded | P2 | Wire routeParity.ts into the path-kind branch of the Shell's deep-link handler | apps/mobile/src/__tests__/linking.test.ts only unit-tests the parser (confirms a non-invite path returns a {kind:"path"} result) — no test asserts the app actually navigates anywhere for it | Partial |
| Stubs / placeholders / no-ops (§15) | caregiver / teacher / therapist (invitee) | n/a | apps/mobile/src/invite/InviteSheet.tsx — exported but zero imports anywhere in the app (verified via repo-wide grep) | api.getInvite("invite-demo") — hardcoded literal token; api.acceptInvite() real | Missing | 118 lines of fully dead code; if ever wired up it would always preview the SAME fixture invite ("invite-demo") instead of the real per-invitation token | P2 | Delete the file, or wire it into App.tsx/Login.tsx with a real token parameter | None | Missing |
| Stubs / placeholders / no-ops (§15) | parent / caregiver / learner screens | n/a — web always derives ids from the verified session, never a literal fallback | 25 occurrences: ParentHome.tsx:19, ParentCalendar.tsx:24, LearnerHome.tsx:30, CaregiverHome.tsx:32,39, ParentReports.tsx:22, ParentSessions.tsx:14, Calm.tsx:31, SpecialNeeds.tsx:23, LearnerSurfaces.tsx:21, ParentNotifications.tsx:24, Tutors.tsx:36, Complete.tsx:48, Badges.tsx:23, TutorStage.tsx:18, Privacy.tsx:26, Homework.tsx:48, Gradebook.tsx:34, GuardianProgress.tsx:14, Resources.tsx:44, CareTeam.tsx:26, Play.tsx:40, Rewards.tsx:23, LearnerDetail.tsx:29, Login.tsx:68 | various real api.* reads/writes, called with the hardcoded id instead of blocking | Partial | Fail-open-to-fixture-id instead of fail-closed when identity is missing; currently only reachable via the (broken) demo login path in the row above, but the convention is baked into ~25 non-dev-gated files | P2 | Render a re-authentication prompt / redirect to Login when currentUser is null instead of substituting a literal id; remove the fallback constants | None | Partial |
| Stubs / placeholders / no-ops (§15) | learner | n/a | apps/mobile/src/AppContext.tsx:25,90-94 — defined and exposed on the context value, never called by any screen or test | none (sets currentUser directly with no token) | Missing | Dead code that would create a fully-authenticated-looking learner session with zero token/PIN verification if any future code path invoked it — directly contradicts the adjacent signInLearner comment about removing exactly this kind of fail-open fallback | P2 | Delete loginLearner, or if retained for a future path, gate it like ScenarioToggle (__DEV__ only) | grep across apps/mobile/src and __tests__ shows zero call sites | Missing |
| Stubs / placeholders / no-ops (§15) | all | NEXT_PUBLIC_MOCK_SCENARIO (web's analogous mechanism, presumably also dev-scoped) | apps/mobile/src/useData.ts:18-33 | n/a — wraps every api.* read | Partial | The real fetcher() call is only invoked inside a setTimeout(...,260), unconditionally, in every build (not gated by __DEV__ or scenario) — every data-bound screen in the app waits a minimum 260ms longer than necessary before its real network call even starts | P3 | Only apply the artificial delay for the empty/error demo scenarios (already __DEV__-gated via ScenarioToggle); call fetcher() immediately for the default "populated" path | None measure or assert on this latency | Partial |
| Stubs / placeholders / no-ops (§15) | parent / teacher (would-be) | n/a | apps/mobile/src/screens/StandardPage.tsx:52-64 | none | Not applicable with reason | App.tsx intercepts screen==="settings" and role-specific (home\|learners)/(home\|students) before StandardPage is ever rendered for parent/teacher, so these branches are unreachable dead code; they also contain a latent bug (`/maya/i.test(item.title) ? "maya" : "liam"`) that would misroute any tapped roster item not literally titled "Maya" to a hardcoded "liam" id if the branch were ever resurrected | P3 | Delete the dead branches, or fix the id-matching heuristic to use the roster item's real id before re-enabling any path to them | None | Not applicable with reason |
| Stubs / placeholders / no-ops (§15) | all | n/a | docs only | n/a | Partial | mobile-notifications.md claims the expo-notifications dependency/plugin were "intentionally not committed" (false — apps/mobile/package.json:28 and app.json:72 have it, and apps/mobile/node_modules/expo-notifications is installed) and that "Caregiver/teacher/therapist notification tabs map to StandardPage placeholders" (false for caregiver, which App.tsx wires to the real ParentNotifications component; teacher/therapist have no notifications nav item or route at all, reachable or not); mobile-deep-linking.md's top-line "Status: implemented" overstates a scope limited to accept-invite/welcome/reset-password only | P3 | Refresh both docs to match current code | n/a | Partial |

## Findings

| ID | Found | Verified | State | Title |
|---|---|---|---|---|
| STB-01 | P1 | P1 | Open (confirmed) | Push notification tap-to-navigate is entirely unimplemented despite code/doc claims of completeness |
| STB-02 | P1 | P1 | Open (confirmed) | Unauthenticated "Accept invite" entry on Login screen is a guaranteed dead end and routes through a tokenless demo login() |
| STB-03 | P2 | P2 | Open | General deep-link path routing (beyond accept-invite/reset-password) was never implemented despite being documented as done |
| STB-04 | P2 | P2 | Open | Therapist "Calendar" nav tab has no dedicated screen; permanently shows hardcoded content via StandardPage, and the release gate fails to catch it due to a regex bug |
| STB-05 | P2 | P2 | Open | apps/mobile/src/invite/InviteSheet.tsx is fully dead code containing a hardcoded fixture invite token |
| STB-06 | P2 | P2 | Open | ~25 mobile screens hardcode a fallback identity ("sarah"/"liam"/"maya") instead of failing closed when currentUser is null |
| STB-07 | P2 | P2 | Open | AppContext.loginLearner is dead code that would create a tokenless learner session if ever invoked |
| STB-08 | P3 | P3 | Open | useData.ts unconditionally delays every real data fetch by 260ms, not gated by __DEV__ or scenario |
| STB-09 | P3 | P3 | Open | StandardPage.tsx contains dead roster-detail/settings branches with a latent hardcoded-id matching bug |
| STB-10 | P3 | P3 | Open | docs/mobile-notifications.md and docs/mobile-deep-linking.md contain claims contradicted by the current code in both directions |

### Evidence & repro (P0/P1)

**STB-01 — Push notification tap-to-navigate is entirely unimplemented despite code/doc claims of completeness**

- Evidence: apps/mobile/src/push.ts:14-15 comment: "Notification taps deep-link through the same handler as email links (App.tsx → parseDeepLink), so no separate tap-routing lives here." grep -rn "addNotificationResponseReceivedListener\|NotificationResponse" apps/mobile/src returns zero hits outside that comment. docs/mobile-notifications.md Acceptance criteria: "Tapping a push opens the correct screen via deep linking."
- Repro: Trigger any comms-svc push event (e.g. PIN-ready, invitation, payment failure), background the app, tap the delivered system notification. The app foregrounds to whatever screen it was last on (or home) with zero awareness of the notification's payload; nothing navigates to the relevant screen.
- Recommended fix: Add Notifications.addNotificationResponseReceivedListener (foreground/background) and Notifications.getLastNotificationResponseAsync (cold start) in push.ts, extract a target screen/deep-link from the payload's data field, and route it through the same parseDeepLink/setScreen pipeline used for email links.

**STB-02 — Unauthenticated "Accept invite" entry on Login screen is a guaranteed dead end and routes through a tokenless demo login()**

- Evidence: apps/mobile/src/screens/Login.tsx:128 renders <AcceptInvite onAccept={(r, learner) => { login(r); ... }}> from view==="invite", reachable via the "Have a care-team invite? Accept it" link at Login.tsx:224-228 while authRole is null (Login only renders when signed out, App.tsx:309-317). AcceptInvite.tsx:23-30's own docstring: "no token argument is required because the bearer token already identifies the invitee" — i.e. requires an authenticated caller. AppContext.tsx:22-23,89: login(r) is documented as "Demo/dev role entry ... no real session or token" and is not __DEV__-gated. Contrast apps/web/src/app/accept-invite/page.tsx:59-65, which redirects an unauthenticated visitor to /signin first.
- Repro: On the sign-in screen (signed out), tap "Have a care-team invite? Accept it." AcceptInvite calls api.listPendingInvites()/api.acceptInvite() with no bearer token (none exists pre-sign-in); the BFF strips the absent Authorization header and forwards anonymously; the real backend predictably 401s, so the screen always shows "We couldn't load your invitation" — this control can never succeed as built for a real user.
- Recommended fix: Require sign-in before entering this flow (mirror web's redirect-to-signin behavior), and remove or __DEV__-gate the tokenless login(r) callback so it can never fire in a release build.

