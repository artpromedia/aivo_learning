# AIVO Mobile — Backend Wiring Plan

Status: **proposal for review** (no implementation started). This is the plan to turn
the Phase-1 mobile prototype (`apps/mobile`) into a real, backend-connected app.

---

## 1. Executive summary

The mobile app is a high-fidelity **prototype**: navigation and UI work, but auth is
fake, ~31 screens render static text from the i18n catalog, and 24 of 26 interactive
"writes" are simulated (a banner or local `useState`). Today **everything runs on
bundled fixtures** because `EXPO_PUBLIC_API_URL` is unset.

The shared data layer (`apps/web/src/lib/api`) is already platform-agnostic and
"surface-flip" capable — it calls real endpoints and only falls back to fixtures when a
service is unconfigured/unreachable. So a lot of the app can light up **without
rewriting the data layer** — but two things gate everything:

1. **`EXPO_PUBLIC_API_URL` must point at the live web origin**, and the backend
   `*_SVC_URL` services must be deployed (otherwise reads silently degrade to fixtures).
2. **Mobile auth is architecturally blocked today.** Login stores the identity token in
   an **httpOnly cookie**; the BFF reads that cookie and **strips any client-supplied
   `Authorization` header when there's no cookie** (`bff/.../route.ts:49`). A mobile app
   can't use httpOnly cookies cleanly, and login never returns the token to the client.
   **Fixing this requires small backend changes** — it is not a mobile-only project.

Rough total effort: **~6–10 focused engineer-weeks**, dominated by net-new backend work
(Phase 4) and the breadth of catalog screens (Phase 2). A useful first slice (one role,
end-to-end, real login → real data) is **~1.5–2 weeks**.

---

## 2. Current state, quantified

| Metric | Count |
|---|---|
| Screen source files (`screens/` + `components/` + `invite/`) | 31 |
| Reachable views (role × screen) | ~53 |
| Screens that already call shared API paths | **5** (`Tutors`, `TutorStage`, `LearnerDetail`, `CareTeam`, `CaregiverHome`) — `invite/InviteSheet` was dead code (never mounted, hardcoded `invite-demo`) and has been deleted; the routed invite surface is `screens/AcceptInvite` |
| Adult role-screens that are **static i18n catalog** (`StandardPage`) | **31** |
| Learner screens that are **fully local** (no api, no catalog) | **8** (`LearnerHome`, `Play`, `Calm`, `Homework`, `Complete`, `Rewards`, `Badges`, `Gradebook`) |
| Interactive mutations | **26** — only **2** issue a real write (`sendInvite`, in-app `respondToInvite`), and both ignore the response / use demo ids |

**Backend reality of the data layer** (from `lib/api/index.ts`):
- **SVC** (≈57 fns) → BFF → external microservice, gated on a `*_SVC_URL` env var.
- **ROUTE** (≈55 fns) → in-process Next handler on PGlite (always live, no extra config).
- **MOCK** (residual) → fixtures only, **no backend exists yet**: `changePassword`,
  `updateProfile`, all 2FA, `requestReport`, `listInvoices`, `createCalendarEvent`,
  `listTutorsForLearner`, plus onboarding/admin stubs.

---

## 3. The auth foundation (the keystone — do this first)

### How auth works today
```
Web:  browser → POST /api/auth/login → identity-svc → token stored in httpOnly cookie
      browser → /api/bff/<svc>/... (cookie) → BFF reads cookie → forwards Bearer to svc
```
- Session = base64-JSON httpOnly cookie `aivo_session` holding `{userId, role, tenantId, accessToken}` (`lib/auth/session.ts`).
- The BFF derives/mints the service token from the **session cookie**; it never accepts a token from the client (`bff/.../route.ts:39-49`).
- `/api/auth/login` returns only `{userId, role, tenantId}` — **not** the token.

### Why mobile can't use this as-is
React Native has no shared browser cookie jar; httpOnly cookies are unreadable to JS,
unreliable across app restarts, and leak between accounts. And even with a token, the
BFF would strip it.

### Recommended design — Bearer token through the BFF
Minimal, leaves the web cookie path untouched:

1. **Shared transport (web repo):** add an injectable auth-header provider in
   `lib/api/wire/base.ts` (`setAuthHeaderProvider()` / `authHeaders()`), and spread
   `...authHeaders()` into the fetch headers in `wire/transport.ts` (`viaService`,
   `viaServiceWrite`) and the `call()` helper. Web leaves it unset (no-op → cookie
   path unchanged); mobile sets it to return `{ Authorization: 'Bearer <token>' }`.
2. **BFF (web repo):** when there's **no session cookie** but a valid
   `Authorization: Bearer <token>` is present, **verify it** (identity-svc JWT via
   `JWT_PUBLIC_KEY`, or introspect against identity-svc) and reconstruct a `SessionData`
   from its claims (`sub`, `role`, `tenantId`) instead of dropping it. Fail closed on
   invalid tokens.
3. **Login token for native (web repo):** return the `accessToken` + `tenantId` in the
   body for native clients — either a dedicated `POST /api/auth/token` (no cookie set) or
   gate the existing route on an `x-aivo-client: mobile` header. **Security-reviewed.**
4. **Mobile:** real email/password login screen → POST → store `{token, user, tenantId}`
   in **`expo-secure-store`** → `setAuthHeaderProvider(...)` → drive `authRole` from the
   returned role. Clear on logout. Handle 401 (expired) → bounce to login. Add a token
   **refresh** strategy (identity-svc token TTL must be confirmed).

> Open decisions: (a) token-refresh/expiry strategy; (b) **MFA is not wired even on web**
> (`lib/auth/identity.ts:62`) — decide whether mobile ships without it or we wire MFA;
> (c) SSO on mobile (deep-link/redirect flow) — defer unless required.

**Effort: L (~5–8 days)** incl. backend changes + security review + mobile secure-store,
login UI, 401 handling. Unblocks every subsequent phase.

---

## 4. Phases

### Phase 0 — Foundation (auth + config) ⟶ *required first*
- Auth design above.
- **Config checklist (deploy side):** set `EXPO_PUBLIC_API_URL` (repo variable, already
  plumbed for the build); set `IDENTITY_SVC_URL`, `FAMILY_SVC_URL`, `COMMS_SVC_URL`,
  `BILLING_SVC_URL`, `ADMIN_SVC_URL`, (`TUTOR_SVC_URL`, `LEARNING_SVC_URL`, etc. as
  needed) on the web server; set `JWT_PRIVATE_KEY`/`JWT_PUBLIC_KEY`. Any unset `*_SVC_URL`
  ⟶ that surface silently serves fixtures.
- Add a **current-user/learner context** on mobile (from the login response) to replace
  hard-coded ids (`"ava"`, `"liam"`, `"invite-demo"`).
- **Effort: L.** Blocks: everything.

### Phase 1 — Light up the already-wired screens (quick win)
Once Phase 0 lands, these 5 screens serve real data with minimal change (mostly removing
hard-coded ids + re-fetching after writes):

| Screen | Reads (status) | Writes |
|---|---|---|
| `LearnerDetail` | `getLearner`, `getLearnerEngagement`, `getIEPForLearner`, `getMasteryMap`, `getBrainProfile`, `listTeamMembers` (SVC family), `getLearnerProgress` (ROUTE) — all live | — |
| `CaregiverHome` | `getLearner`, `getLearnerEngagement`, `getMasteryMap` (SVC) | cheer → needs `sendMessage` (Phase 3) |
| `Tutors` | `listTutorsForLearner` (**MOCK** — needs backend, Phase 4) | — |
| `CareTeam` | `listTeamMembers` (SVC) | `sendInvite` (SVC, wired) ✓; remind/revoke need fixing (Phase 3) |
- **Effort: S (~2–3 days).** Depends: Phase 0. (Tutors stays mock until Phase 4.)

### Phase 2 — Repoint the 31 static-catalog adult screens to real reads
`StandardPage` currently renders `t.raw("mobile.pages.<role>.<screen>")`. Replace per
**archetype** (so work is shared across roles), each backed by an **existing** `api.*`:

| Archetype / screen | `api.*` (status) |
|---|---|
| Messages (ThreadList) | `listConversations`, `listMessages`, `sendMessage` (SVC comms) |
| Calendar (Agenda) | `listCalendarEvents` (SVC family); `createCalendarEvent` is MOCK |
| Reports (DocumentList) | `listReports` / `listTeacherReports` / `listTherapistReports` (SVC); `requestReport` is MOCK |
| Progress / IEP / Goals (ProgressList) | `getLearnerProgress` (ROUTE), `getLivingIep` (ROUTE), `listTherapyGoals` (SVC) |
| Parent home | `listLearnersForParent` (SVC family) |
| Teacher home / roster | `getTeacherKpis`, `listStudentsForTeacher`, `getTeacherReportKpis` (SVC) |
| Therapist home / caseload | `getTherapistKpis`, `listCaseload`, `listTherapySessions` (SVC) |
| Settings | mostly **MOCK** account stubs (Phase 4) |
- Keep static i18n for **labels/headings**; swap **data** to live reads. Each archetype
  needs a mapping from the real `Result<T>` shape into the existing list/grid components.
- **Effort: L (~8–12 days).** Depends: Phase 0. Highest breadth.

### Phase 3 — Wire writes that already have an `api.*` (no new backend)
| Mutation | Function (status) | Screen |
|---|---|---|
| Change / switch plan | `changePlan` (SVC billing) — **exists, never called** | `Billing` |
| Checkout / Manage | `createCheckout` (ROUTE) — **exists, never called** | `Billing` |
| Send message / cheer | `sendMessage` (SVC comms) | `StandardPage` messages, `CaregiverHome` |
| Respond to recommendation | `respondToRecommendation` (SVC) | parent surfaces |
| Remind / revoke teammate | `remindTeamMember`, `revokeTeamMember` (SVC, **signature mismatch** — fix call sites) | `CareTeam` |
| Billing reads | `getBilling`, `listPlans` (SVC); `listInvoices` MOCK | `Billing` |
- Pattern: call → await `Result` → re-fetch or optimistic-with-rollback (replace the
  current fire-and-forget banners).
- **Effort: M (~3–5 days).** Depends: Phase 0.

### Phase 4 — Net-new backend + mobile (the big one)
These have **no backend** and/or need new mobile UX. Each = backend endpoint + data-layer
function + mobile wiring:
- **Auth extras:** real change-password, password reset, sign-up, MFA verify, PIN
  set/verify. (No auth fns exist in `lib/api`.)
- **Create learner / onboarding:** the whole onboarding wizard discards its data — needs
  a `createLearner` endpoint + virtual-brain creation. Also the roster "Add learner/
  student/client" action.
- **Learner learning-loop hardening:** `TutorStage` now shares the web
  `useBeatRunner` path (`startLessonSession`, `advanceBeat`,
  `completeLessonStageSession`, `tutorTurn`). Remaining work is production
  service coverage and offline/resume behavior, not a separate mobile API path.
- **Gamification (`Play`, `Rewards`, `Badges`):** stars balance, shop purchase, quests,
  leaderboard, badges.
- **Homework (`Homework`):** camera/upload capture + ingest endpoint.
- **Sensory prefs (`Calm`):** persist workspace/sensory profile.
- **Settings:** notification toggles, profile, sessions, 2FA (all MOCK today).
- **Effort: XL (~15–25+ days),** scales with how much of the learner experience and
  account management you want real. Mostly backend.

### Phase 5 — Deepen the learner home experience
`LearnerHome`, `Rewards`, `Badges`, `Gradebook`, `Complete` are fully local. Repoint to
`getLearner` / `getLearnerEngagement` / `getMasteryMap` (live) + gamification reads (from
Phase 4). **Effort: M (~4–6 days).** Depends: Phase 4 for gamification.

---

## 5. Backend changes required (not mobile-only)
1. BFF: accept + verify a client `Authorization: Bearer` when no cookie (Phase 0).
2. Login: return token to native clients / add `/api/auth/token` (Phase 0).
3. Shared transport: injectable auth-header provider (Phase 0).
4. New endpoints for every **MOCK** function you want real (Phase 4): auth (change-pw,
   reset, sign-up, MFA, PIN), `createLearner`, gamification, homework ingest, sensory
   prefs, notification settings, `requestReport`, `listInvoices`, `createCalendarEvent`,
   and a real `listTutorsForLearner`.
5. Deploy + configure all `*_SVC_URL` + JWT keys (Phase 0 config).

---

## 6. Risks & open decisions
- **Silent fixture fallback:** a missing `*_SVC_URL` makes a screen look "wired" while
  serving mock data. Add a visible dev indicator + a smoke test per surface.
- **Token lifecycle:** identity-svc token TTL + refresh is unconfirmed → needed for a
  good mobile session.
- **MFA** is unwired even on web — explicit go/no-go for mobile.
- **Security review** required for the BFF Bearer change and native token return.
- **SSO on mobile** (deep links) — scope separately if required.
- **OTA caveat:** all of this is JS/data wiring → ships via EAS Update (no store
  rebuild), *unless* a new native capability (camera for Homework, secure-store) is
  added — those need a native build (see `DEPLOYMENT.md`).

---

## 7. Recommended sequencing
1. **Phase 0** (foundation) — unblocks all.
2. **Proof-of-concept slice:** Phase 0 + Phase 1 + the **parent** archetypes from Phase 2
   (home, learners, messages, calendar, reports) → one role fully real, end-to-end.
   **~1.5–2 weeks**, proves the whole pipeline before committing to breadth.
3. Then Phase 2 (remaining roles) → Phase 3 (writes) → Phase 4/5 (net-new), prioritized
   by which role/experience matters most for launch.

---

## 8. Shipped since this plan: native Living-IEP vertical (Workstream 3, 2026-07)

The teacher/therapist IEP authoring + import slice is now NATIVE (screens
`IepLiving`, `IepCreate`, `IepImport`, entry via `TeacherIep`/`TherapistGoals`),
riding the existing `/api/iep/*` BFF surface through the shared `api.*` client.
Decisions of record:

- **Export / PWN viewing:** `/api/iep/[learnerId]/export` returns an auth-gated
  HTML artifact, so `Linking.openURL` (no bearer) can't open it. The shipped path
  fetches the artifact with `authHeaders()` and hands the document text to the OS
  share sheet (`Share.share`) — a real, server-rendered artifact with no new native
  deps. Upgrading to pixel-perfect in-app rendering needs `react-native-webview`
  (feed it `{ uri, headers: { Authorization } }`) or `expo-sharing` + `expo-file-system`
  for file-based hand-off; both are native-build additions (see DEPLOYMENT.md).
- **Document import:** paste-text works everywhere; photo/scan import uses the
  already-bundled `expo-image-picker` (base64 → widened `createIepIngestion`
  client → same extraction pipeline). Scanned documents need the server-side
  `OCR_SVC_URL` provider, otherwise the route's honest 422 is surfaced. PDF file
  import would additionally need `expo-document-picker` + `expo-file-system`.
- **Draft resume:** the durable draft is always `api.createIepDraft` (server);
  the in-progress wizard form is additionally mirrored to `secureKeyValueStore`
  (`aivo.iep.createDraft`) for explicit on-device resume/discard.
