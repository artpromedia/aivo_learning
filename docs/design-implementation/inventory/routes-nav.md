# Inventory: Web Route Tree + Navigation Registry + Route-Intent Contracts

Repo: `/home/user/AIVO-LEARNING-ENTERPRISE-READY` (all paths below are repo-relative unless absolute).
Date: 2026-08-25.

---

## 1. Web route tree — `apps/web/src/app`

Totals: **239 `page.tsx`**, **223 `route.ts`** (API handlers), **15 `layout.tsx`**.
Route groups used: `(auth)`, `(marketing)`, `(staff)`, and `learner/(app)` (groups are stripped from URLs).
There are two sibling Next.js apps audited alongside web: `apps/platform-admin/src/app` and `apps/help-center/src/app` (not expanded here).

### 1.1 `(auth)` route group — URL space is un-prefixed
Layout: `apps/web/src/app/(auth)/layout.tsx`
- `/context`, `/forgot-password`, `/reset-password`, `/signout`, `/signup`, `/verify-email`, `/welcome`
- `/signin` plus sub-pages: `signin/callback/[provider]`, `signin/district`, `signin/email`, `signin/email/verify`, `signin/learner`, `signin/legacy`, `signin/password`, `signin/phone`, `signin/phone/verify`, `signin/recovery`, `signin/review`, `signin/sso`, `signin/verify`

### 1.2 `(marketing)` route group — public site
Layout: `(marketing)/layout.tsx`; root page `(marketing)/page.tsx` = `/`.
- `/about`, `/accessibility`, `/aivo-pad` (+ `/aivo-pad/reserve`, `/aivo-pad/thank-you`), `/blog` (+ `/blog/[slug]`), `/careers`, `/contact`, `/cookie`, `/coppa`, `/delete-account`, `/features`, `/ferpa`, `/focus`, `/for-districts`, `/for-families`, `/for-iep-integration`, `/for-schools`, `/for-special-education`, `/functioning-levels`, `/how-it-works`, `/pricing`, `/privacy`, `/security`, `/terms`, `/trust`, `/tutors` (+ `/tutors/[slug]`), `/virtual-brain`

### 1.3 `(staff)` route group — SPED/provider staff surfaces
Layout: `(staff)/layout.tsx`, plus nested `(staff)/staff/layout.tsx`.
- `/iep/recommendations`, `/iep/tasks`
- `/learners/[learnerId]/iep` (+ `agent`, `create`, `evidence`, `goals/[goalId]`, `goals/[goalId]/plan`, `ingestion`, `meetings/[id]`, `notices/[id]`, `readiness`, `recommendations/[id]`)
- `/learners/[learnerId]/progress`
- `/providers/me/services`, `/staff/me/caseload`

### 1.4 Role shells (un-grouped, role-prefixed URL spaces)
These are the five roles covered by nav-registry + mobile parity:

**learner** (`learner/(app)/` group; layout `learner/(app)/layout.tsx`):
`/learner` (index), `/learner/baseline`, `/learner/calm`, `/learner/classwork` (+ `classwork/[itemId]`), `/learner/homework` (+ `homework/[assignmentId]`), `/learner/quizzes`, `/learner/rewards`, `/learner/settings`, `/learner/special-needs`, `/learner/stage/[tutorId]`, `/learner/stages`, `/learner/surfaces`.
Outside the group (pre-auth surfaces): `/learner/exit`, `/learner/pin`.

**parent** (layout `parent/layout.tsx`, nested `parent/learners/[learnerId]/layout.tsx`):
`/parent` (index), `/parent/home`, `/parent/billing/success`, `/parent/billing/upgrade`, `/parent/calendar`, `/parent/focus`, `/parent/learners`, `/parent/learners/[learnerId]` (+ `brain`, `brain-clone-watch`, `brain-profile`, `classwork`, `curriculum`, `edit`, `gradebook`, `homework`, `iep`, `memories`, `progress`, `readiness`, `sessions/[sessionId]`, `team`, `work`), `/parent/messages`, `/parent/notifications`, `/parent/privacy` (+ `consent`, `delete`, `export`), `/parent/progress`, `/parent/reports`, `/parent/resources` (+ `resources/[slug]`), `/parent/sessions`, `/parent/settings`, `/parent/team`

**teacher** (layout `teacher/layout.tsx`):
`/teacher` (index), `/teacher/assignments`, `/teacher/calendar`, `/teacher/classroom-sync`, `/teacher/gradebook`, `/teacher/iep`, `/teacher/learners/provision`, `/teacher/messages`, `/teacher/quizzes` (+ `quizzes/[id]`), `/teacher/reports`, `/teacher/settings`, `/teacher/students` (+ `students/[learnerId]/adaptive`, `students/[learnerId]/work`), `/teacher/syllabus`

**therapist** (layout `therapist/layout.tsx`):
`/therapist` (index), `/therapist/access`, `/therapist/caseload`, `/therapist/clients` (+ `clients/[learnerId]/adaptive`), `/therapist/goals`, `/therapist/messages`, `/therapist/notes`, `/therapist/reports`, `/therapist/sessions`, `/therapist/settings`.
Note: `/therapist/clients` is a live **alias/redirect** to `/therapist/caseload` (see ROUTE_ALIASES, §2).

**caregiver** (layout `caregiver/layout.tsx`):
`/caregiver` (index), `/caregiver/access`, `/caregiver/assignments`, `/caregiver/brain`, `/caregiver/calendar`, `/caregiver/goals`, `/caregiver/learners`, `/caregiver/messages`, `/caregiver/notifications`, `/caregiver/progress`, `/caregiver/reports`, `/caregiver/resources` (+ `resources/[slug]`), `/caregiver/sessions`, `/caregiver/settings`

### 1.5 Admin surfaces (web-only; excluded from mobile parity)
Layouts: `admin/layout.tsx`, `admin/district/layout.tsx`, `admin/school/layout.tsx`.
- `/admin` (index), `/admin/safety`, `/admin/settings`
- `/admin/compliance/residency`, `/admin/compliance/transition`
- `/admin/district/*`: `activity`, `adaptive`, `admins`, `analytics`, `baseline-policies` (+ `[templateId]`), `classrooms`, `compliance-packs`, `curriculum`, `devices`, `exports`, `families`, `iep`, `integrations`, `interventions`, `invitations`, `learners` (+ `[id]`, `provision`), `migration`, `overview`, `provisioning` (+ `batches/[id]`), `schools` (+ `[id]`, `import`), `scim`, `settings`, `sped`, `sso`, `staff` (+ `[id]`), `teachers/import`, `usage`
- `/admin/school/*`: `[schoolId]/sped`, `classes` (+ `[id]`), `import`, `integrations`, `learners/provision`, `notifications`, `reports`, `sped` (+ `caseload`, `interventions`, `reviews`), `staff`

### 1.6 Global / shared pages (no role prefix)
- `/accept-invite`, `/invite/[token]` — invite acceptance (Clerk-era `/invite/:token` carries token in path)
- `/assessment/[learnerId]` — care-team assessment invitation
- `/profile-review/[learnerId]` — brain profile review
- `/quiz/[id]` — quiz take/workspace (role-differentiated on mobile)
- `/account/security`, `/design-system`, `/platform-handoff`
- `/family/[learnerId]/iep`, `/family/[learnerId]/transition`
- `/legal/coppa`, `/legal/ferpa`, `/legal/privacy`, `/legal/terms`
- `/onboarding/*`: `assessment`, `baseline`, `baseline-adaptive`, `brain-build`, `brain-review`, `contributors`, `create-pin`, `learner/new`, `learner/school`, `pin-gate`, `plan` (layout `onboarding/layout.tsx`)
- Root layout: `apps/web/src/app/layout.tsx`

### 1.7 Deep-link infrastructure routes (`.well-known`)
- `apps/web/src/app/.well-known/apple-app-site-association/route.ts` — iOS Universal Links (AASA). Serves per-request JSON; path allowlist from `src/app/.well-known/app-links.ts` (`APP_LINK_PATH_PREFIXES`, `APP_LINK_EXCLUDED_PATTERNS`, no catch-all). Env `NEXT_PUBLIC_APPLE_TEAM_ID`; placeholder `APPLETEAMID` served if unset (fails Apple verification by design). Doc: `docs/mobile-app/19-app-links-and-aasa.md`.
- `apps/web/src/app/.well-known/assetlinks.json/route.ts` — Android App Links. `ANDROID_SIGNING_FINGERPRINTS` env; empty list served (fail-closed) if unset. Intent filters live in `apps/mobile/app.json`.

### 1.8 API route families (223 `route.ts` under `/api`, plus the two `.well-known` handlers)
Top-level families under `apps/web/src/app/api/`:
`account/`, `admin/` (baseline-policies CRUD + brain-status), `assessments/[learnerId]`, `audit`, `auth/` (clerk exchange/session/review/accept-invite, login, register, forgot/reset-password, impersonate, learner-profiles, switch-workspace, token, verify-email, session/status, metrics), `bff/[svc]/[...path]` (catch-all BFF proxy), `billing/` (checkout, portal, per-learner plan/subjects/usage, subscription cancel/resume, `webhook/[gateway]`), `brain/` (per-learner approve/build/changes/clone/profile/readiness/regenerate/turn, fleet, health, improvements, master, personalization + lora), `client-errors`, `compliance/consent`, `content/` (lesson generate/publish/review), `devices/` (enroll, enrollments, focus pair/recovery/release/sessions/sync, lock-sessions, ota, policies, sync), `e2e-fixtures/`, `family/language`, `goal-bank`, `health`, `iep/[learnerId]/*` (~30 handlers: access-plan, accommodation, activate, amend, artifact, comments, decision, export, generation, goal + progress/timeline, meeting, plaafp, promote, proposal agree, pwn, readiness (+waive), review, signature, team, timeline, versions), `iep/` (admin/analytics, authorable-learners, create, district, ingestion finalize, notifications, people, recommendations, tasks), `iep-canonical/[...path]`, `integrations/` (connect/sync, analytics emit, export, lti, oauth), `learn/` (focus session, scratch-pad sessions lifecycle, slp, special-needs, surfaces), `learners/[learnerId]/` (baseline, data-rights), `lesson-shell/[sessionId]/*` (abandon/answer/complete/event/explainer/pause/summary + homework intake, ledger, prepare, summaries, tutors), `marketing/` (contact, newsletter), `metrics/auth`, `onboarding/baseline-config`, `parent/` (learners + baseline-contributors, focus devices/pairing/policy/sessions/entitlement, pin, resources, tasks), `progress/[learnerId]` (+ bkt, probe, trace flag/override/export), `ready`, `residency/` (+ evaluate), `team/learners/[learnerId]/brain-summary`, `therapist/session-notes`, `transition/[learnerId]` (+ activity, exit-outcome, compliance), `trust/` (audit export/verify, guardrail/[key], moderation + appeal/decide, review resolve, vpat), `waitlist/` (deposit + webhook/[gateway], reservations + refund).

---

## 2. `packages/nav-registry` — the canonical navigation registry

Package: `@aivo/nav-registry` v1.0.0, private, `"main"/"types"/"exports"` all point to `./src/index.ts` (consumed as TS source, no build step). Scripts: `typecheck` (tsc), `test` (vitest).

Files:
- `packages/nav-registry/src/types.ts` — types
- `packages/nav-registry/src/registry.ts` — THE data (`NAV_REGISTRY`, `ROUTE_ALIASES`)
- `packages/nav-registry/src/index.ts` — re-exports + selector functions
- `packages/nav-registry/src/registry.test.ts` — vitest invariants

### 2.1 Types (`types.ts`)
- `NavRole = "learner" | "parent" | "teacher" | "therapist" | "caregiver"` (5 roles; admin is NOT in the registry)
- `NavPriority = 0 | 1 | 2` (0 = phone tab, 1 = More top group, 2 = More utility group)
- `PhoneTab = 1 | 2 | 3 | 4 | null`
- `BadgeSource = "messages.unread" | "notifications.unread" | "iep.tasks" | "attention.count" | "notes.due"` (real server counters only)
- `NAV_SECTIONS = ["workspace", "family", "practice", "utility"]` → `NavSection`
- `interface NavDestination` fields: `role`, `id` (stable destination id = analytics name + mobile screen key), `route` (web route; `""` = role root or no web route), `mobileScreen` (routeParity key), `labelKey` (`{role}.nav.*`), `nativeLabelKey` (`mobile.nav.*`), `icon` (lucide-react name), `nativeIcon` (ICON_PATHS key in `apps/mobile/src/icons.tsx`), `capability?`, `learnerScoped`, `priority`, `desktopSection`, `tablet: "rail" | "drawer"`, `phoneTab`, `contextualOnly?`, `deepLink` (canonical web-shaped pattern with `[param]`), `badgeSource?`, `platform?: "both" | "webOnly" | "mobileOnly"`, `exception?` (required documentation when platform ≠ both).

### 2.2 Registry data (`registry.ts`)
`NAV_REGISTRY: readonly NavDestination[]` — every destination per role. Rule enforced by tests: for each role, every non-contextual destination appears in the desktop sidebar, tablet (rail or drawer) AND phone (tab or More). "Nothing authorized is deep-link-only." Phone layout = exactly 4 tabs + More.

Destinations by role (id → route, tab#, platform notes):
- **learner** (11): `home`→`/learner` tab1; `tutors`→`/learner/stages` tab2; `homework`→`/learner/homework` tab3; `calm`→`/learner/calm` tab4; `classwork`→`/learner/classwork` p1; `quizzes` p1; `rewards` p1; `play`→`route:""` **mobileOnly** (exception: native reward sub-surface, deepLink `/learner/rewards`); `surfaces` p2; `special-needs` p1 (labelKey `learner.nav.supports`); `settings` p2.
- **parent** (16): `home`→`/parent/home` tab1; `progress`→`/parent/progress` tab2 (learnerScoped); `iep`→`/parent/learners/[learnerId]/iep` tab3, badge `iep.tasks`; `messages` tab4, badge `messages.unread`; `learners`, `sessions`, `calendar`, `reports`, `notifications` (badge `notifications.unread`), `team`→mobileScreen `care-team`, `focus`→`/parent/focus` (added for App Review Guideline 2.3.6 — parental controls must be findable), `privacy`, `resources` (nativeLabelKey `mobile.nav.tips`), `settings` (exception: billing lives inside web Settings; native Billing screen split out for store-IAP rules).
- **teacher** (13): `home`→`/teacher` tab1 badge `attention.count`; `students` tab2 (nativeLabelKey `mobile.nav.myClass`); `iep` tab3 badge `iep.tasks`; `messages` tab4; `classroom-sync`, `assignments`, `gradebook`, `quizzes`, `syllabus`, `calendar`, `reports`, `settings`.
- **therapist** (10): `home` tab1; `caseload`→`/therapist/caseload` tab2 (mobileScreen `clients`; canonical id — `/therapist/clients` kept as redirect); `sessions` tab3; `messages` tab4; `goals`, `notes` (badge `notes.due`), `reports`, `calendar`→`route:""` **mobileOnly** (exception: no web `/therapist/calendar`; web schedule is Sessions; deepLink `/therapist/sessions`), `access`, `settings`.
- **caregiver** (15): `home`→`/caregiver` tab1; `progress` tab2; `assignments` tab3; `messages` tab4; `learners` **webOnly** (exception: phone uses header chip switch); `goals`, `brain`→`/caregiver/brain` (Main Brain caregiver view MB-05/MB-11), `sessions`, `calendar`, `reports`, `notifications`, `access`, `resources`, `settings`. No billing/privacy destinations by design.

`ROUTE_ALIASES: Record<string,string>` = `{ "/therapist/clients": "/therapist/caseload" }` — web routes kept alive purely as redirects (never delete a shared link).

### 2.3 Exports & selectors (`index.ts`)
Value exports: `NAV_REGISTRY`, `ROUTE_ALIASES`, `NAV_SECTIONS`, and functions:
- `destinationsFor(role)` — all rows for role, registry order
- `webDestinations(role)` — filters out `mobileOnly` + `contextualOnly`
- `nativeDestinations(role)` — filters out `webOnly` + `contextualOnly`
- `phoneTabs(role, platform="web")` — the 4 tabs sorted by slot
- `moreMenu(role, platform)` → `{ top (priority<=1), utility (priority===2) }`
- `desktopSections(role)` → `{ section, items }[]` in NAV_SECTIONS order, empty omitted
- `railDestinations(role)` / `drawerDestinations(role)` — tablet split
- `destinationByScreen(role, mobileScreen)`
- `destinationForPath(role, pathname)` — most-specific `[param]`-aware match (for `aria-current` and topbar label); internal `matchScore()`
Type exports: `NavDestination`, `NavRole`, `NavPriority`, `NavSection`, `PhoneTab`, `BadgeSource`.

### 2.4 Consumers
- **Web**: `apps/web/src/components/shell/nav-config.tsx` — thin adapter mapping registry rows to `NavItem { key, href, icon }` using `desktopSections`, `moreMenu`, `phoneTabs`, `railDestinations`, `webDestinations`; icons resolved from lucide-react by name. Shell components in same dir: `AppShell.tsx`, `RoleAppShell.tsx`, `DesktopSidebar.tsx`, `TabletRail.tsx`, `MobileBottomNav.tsx`, `MoreMenu.tsx`, `Topbar.tsx`, `useNavBadges.ts` (badgeSource), plus `admin-nav-coverage.test.ts`.
- **Mobile**: `apps/mobile/src/nav.ts` — `NAV: Partial<Record<Role, NavItem[]>>` generated from `nativeDestinations(role)`; `NavItem { id: destination.mobileScreen, labelKey: nativeLabelKey, icon: nativeIcon, badgeSource }`; `navFor(role)`, `tabsFor(role)` (4 bottom tabs), `moreFor(role)`; re-exports `NAV_REGISTRY`.
- **Audits**: `scripts/check-route-audit.mjs` treats `packages/nav-registry/src` as an extra reference dir (registry routes count as real entry points for orphan detection); `scripts/check-route-intent-contract.mjs` reads `registry.ts` for `ROUTE_ALIASES` and `exception:` platform exemptions.

### 2.5 Registry tests (`registry.test.ts`, vitest)
Enforce: unique id per role; exactly four phone tabs in slots 1–4 per role; every phone tab at priority 0; every platform exception documented; complete discoverability (every webDestination in sidebar+tablet+phone chrome; every nativeDestination in tab or More); named drift-regression cases (parent notifications/team/privacy/focus on mobile; therapist reports; caregiver notifications; therapist calendar demoted mobileOnly p2; caseload canonical + `/therapist/clients` alias; parent top-level progress; no caregiver billing/privacy); `destinationForPath` specificity.

---

## 3. Route-intent contract for mobile (ADR 0015 / ADR 0021 / ADR 0022)

Key docs: `docs/adr/0015-cross-platform-route-intent-and-semantic-parity.md`, `docs/mobile-parity-design/01-route-intent-model.md`, `docs/product/web-mobile-semantic-parity-design.md`, `docs/mobile-parity-design/05-dynamic-link-journey.md`.

### 3.1 `apps/mobile/src/routeParity.ts` (668 lines) — the contract source of truth
- `interface MobileRouteParity { mobileScreen, component, subview?, mode?, queryKeys?, fragments? }`
- `WEB_TO_MOBILE_ROUTE_PARITY: Record<AppRole, Record<string, MobileRouteParity>>` — per-role table keyed by web route pattern **relative to the role prefix** (`""` = role index; dynamic segments as literal `"[param]"`). Examples:
  - learner: `"" → LearnerHome`, `"homework/[assignmentId]" → HomeworkSession`, `"stage/[tutorId]" → TutorStage queryKeys:["mode"]`, `"pin" → login/PinGate`, `"exit" → login/Login`
  - parent: `"billing/upgrade" → Billing queryKeys:["learnerId","plan"]`, `"focus" → ParentFocus queryKeys:["learner"]`, `"learners/[learnerId]" → LearnerDetail fragments:[recommendations, overview, goals, progress, curriculum, brain, team, homework, gradebook]`, `"learners/[learnerId]/curriculum" → LearnerDetail subview:"curriculum"`, `"learners/[learnerId]/edit" → EditLearner mode:"edit"`, `"learners/[learnerId]/homework" → subview:"homework" queryKeys:["run"]`, `"learners/[learnerId]/brain-profile" → ParentBrainProfile queryKeys:["change"]`, `"learners/[learnerId]/sessions/[sessionId]" → SessionReview`, `"learners/[learnerId]/memories" → LearnerDetail // parity-collapse-ok: …`, `"settings" → Settings queryKeys:["tab"]`
  - teacher: `"quizzes/[id]" → TeacherQuizzes`, `"students/[learnerId]/adaptive" → BrainInsights`, `"learners/provision" → ProvisionLearner`
  - therapist: `caseload` and `clients` both → `clients`/TherapistHome; `"clients/[learnerId]/adaptive" → BrainInsights`
  - caregiver: mirrors parent-family surfaces (`brain → ParentBrain`, `notifications → ParentNotifications`, …)
- `MOBILE_PARITY_ROLE_ORDER = ["learner","parent","caregiver","teacher","therapist"]`
- `GLOBAL_ROUTE_PARITY: Record<string, Partial<Record<AppRole, MobileRouteParity>>>` — un-prefixed routes, per-role destinations: `"quiz/[id]"` (learner → Quizzes, teacher → TeacherQuizzes), `"accept-invite"` (parent/caregiver/teacher/therapist → AcceptInvite queryKeys:["token"]), `"welcome/[token]"`, `"invite/[token]"`, `"reset-password"` (all 5 roles → ResetPassword queryKeys:["token"]), `"assessment/[learnerId]"` (4 adult roles → Assessment), `"profile-review/[learnerId]"` (parent → BrainCloneWatch). Roles absent from a global map get wrong-role recovery (fail-closed).
- `interface RouteIntent` (v: 1): `canonicalPath` (web-shaped), `role | null`, `screen`, `params` (ALL `[param]` captures, generic — never one-off fields), `query`, `fragment`, `subview`, `mode`, `learnerContext` (context-safety anchor), `parentDestination` (cold-stack Back target), `source: RouteIntentSource`, `receivedAt`.
- `RouteIntentSource = "nav" | "internal_link" | "email" | "push" | "universal_link" | "custom_scheme"` (`ROUTE_INTENT_SOURCES` array).
- `DeepRouteResolution = { status: "match", intent } | { status: "wrong_role", intent, reason } | { status: "unsupported", intent, reason }`; `RouteRecoveryReason = "wrong_role" | "unsupported"`.
- `resolveDeepRoute(role, rawSegments, input)` — resolves web-shaped paths against the tables: normalizes legacy dialects (`/dashboard/...` prefix strip; adult-role `/learner/<id>/` → `learners/<id>`), longest-literal-first matching via `matchPattern` (generic `params[name]` capture), fail-closed wrong-role recovery, unsupported → web-handoff recovery. Never silently drops.
- `buildIntent` — hoists `?mode=` to `intent.mode`, `learnerId` param/query to `learnerContext`; fragment aliases → subview (`#recommendations` → `brain` tab).
- `isValidRouteIntent(v)` — strict structural validation for persisted intents (fail → collapse to role home).
- `navIntent(args)` — in-app CTA intents on the same pipeline as deep links (source `"nav"`).
- `routeIntentKey(intent)` — identity key (canonicalPath|params|query|fragment|subview|mode) for dedupe/history.

### 3.2 `apps/mobile/src/navigation/destinationContracts.ts` (253 lines)
`interface DestinationContract { component, consumes, optionalQuery, fragments, subviews, evidence }`; `DESTINATION_CONTRACTS: readonly DestinationContract[]` (25 entries) + `destinationContract(component)`. Each contract declares which route context a component actually consumes, with `evidence` = literal source substrings the audits grep for (e.g. `LearnerDetail` consumes `learnerId`, optionalQuery `["change","run"]`, 9 fragments, 8 subviews, evidence `["useRouteIntent(", "intent?.subview", "detail?.id"]`; `SessionReview` consumes `["learnerId","sessionId"]` with evidence including `"summary.learnerId !== learnerId"`). Components covered: LearnerDetail, EditLearner, ResourceDetail, HomeworkSession, ClassworkItem, ParentClasswork, TutorStage, Quizzes, TeacherQuizzes, Billing, ParentFocus, Settings, ParentBrain, ParentBrainProfile, BrainCloneWatch, BaselineReadiness, CareTeam, LearnerWork, SessionReview, GuardianProgress, ParentIepReview, BrainInsights, Assessment, AcceptInvite, ResetPassword.

### 3.3 Supporting lifecycle modules
- `apps/mobile/src/routeCommand.ts` — consumed-once route-COMMAND ledger (rules R1/R2): splits intent into ADDRESS (re-readable via `useRouteIntent`) vs COMMAND (one-shot via `useRouteCommand`); `routeCommandKey(screenId, intent) = screenId|routeIntentKey|receivedAt`; `CommandLedger` (isFresh/consume/reset), singleton `commandLedger`.
- `apps/mobile/src/pendingLinkContract.ts` — persisted pre-auth link hold (rule R6): `HOLD_TTL_MS = 15min`, `PendingDeepLink { segments, query, fragment, source, receivedAt, heldWhileRole? }`, `isValidPendingLink`, `withinHoldTtl`. Impl half with expo-secure-store: `apps/mobile/src/pendingLink.ts`.
- `apps/mobile/src/navigation/navState.ts` — NavEntry must carry `intent:` and `serializeNav` must write `v: 2` (audited).
- `apps/mobile/src/linking.ts` + `apps/mobile/App.tsx` — pre-auth interception layer for `accept-invite`, `welcome/[token]`, `reset-password`, `invite/[token]` (tokens consumed ahead of the router).
- Tests: `apps/mobile/src/__tests__/route-intent-lifecycle.test.ts`, `route-command.test.ts`, `route-parity-runtime.test.ts` (runtime half), Maestro flows `apps/mobile/.maestro/flows/deeplink-*.yaml`.
- Web deep-link plumbing: `.well-known` AASA/assetlinks handlers (§1.7) + `apps/web/src/app/.well-known/app-links.ts` allowlist.

---

## 4. Enforcement scripts

Both write `.sweep/findings-<script>.json`, support `--json`/`--quiet`, exit 1 on any P0/P1. Wired in root `package.json`: `"check:mobile-web-parity"`, `"route:audit"`, `"route-intent:contract"`, and aggregated by `scripts/run-all-audits.mjs`.

### 4.1 `scripts/check-route-audit.mjs` — dead-click / missing-destination / orphan audit
Scope: three Next apps (`web`, `platform-admin`, `help-center`), each audited against ITS OWN route inventory, plus `apps/mobile`.
Web checks:
- Builds page set from `page.tsx` and API set from `route.ts` (strips `(group)`, keeps `[param]`, regexes `[...catchall]`).
- Scans `<Link href>`, `<a href>`, `router.push/replace` literals. Flags **P1**: href `#`/empty/`undefined`/`null` (dead click); hardcoded internal href with no `page.tsx` at target (missing destination); non-existent `/api/` target; self-links (page linking to its own route, except searchParams reset pattern); empty arrow event handlers (`onClick={() => {}}` etc., large `on*` name list). Flags **P2**: cross-role links (file under one role's `ROLE_FILE_PREFIXES` → target under another's `ROLE_PREFIXES`; roles incl. admin).
- **Orphan-route detection** (P2): every page must be reachable via some in-app string/template reference, nav/palette registry entry (`packages/nav-registry/src` is an `extraRefDirs` for the web app), or (dynamic routes) a referenced static prefix; exempt: `/`, `/login`, `/signin*`, `/signup*`, `/denied`, `/api/*`, and bare-`redirect()` alias pages.
Mobile checks: screen set = `case "<name>":` branches in `App.tsx` + `src/screens/*` filenames (Pascal/lower/kebab forms). Flags **P1**: empty `onPress`; `setScreen`/`navigation.navigate|push|replace` to undeclared screen; empty `Linking.openURL`. **P2**: `Linking.openURL("/path")` with no web `page.tsx`.
Output: `.sweep/findings-check-route-audit.json`; report includes per-app page/api counts + mobile screen count.

### 4.2 `scripts/check-mobile-web-parity.mjs` — bidirectional route↔parity completeness
For each of the 5 roles: walks `apps/web/src/app/<role>` for `page.tsx`, computes route keys (route groups stripped), and text-parses `apps/mobile/src/routeParity.ts` role blocks. Fails (**P1**) when: (a) a web role route is missing from `WEB_TO_MOBILE_ROUTE_PARITY[role]`; (b) a parity row is declared with no web route behind it. Also: every `component: "X"` named in routeParity must be rendered/imported in `apps/mobile/App.tsx` (or `apps/mobile/src/screens/Login.tsx` for pre-auth surfaces). So **adding any web page under a role prefix breaks CI until a parity row exists, and vice-versa.**

### 4.3 `scripts/check-route-intent-contract.mjs` (bonus; the deep contract gate)
Static release-gate twin of the runtime test. 11 checks: (1) RouteIntent/DeepRouteResolution must stay generic — no one-off `*Id/*Slug/*Token` fields (P-01 failure mode); `matchPattern`/`resolveDeepRoute`/`buildIntent` wiring intact; (2) every parity row with context ([params]/queryKeys/subview/mode/fragments) must have a covering `DESTINATION_CONTRACTS` entry whose `evidence` substrings exist in the component source; (3) query keys declared ⇄ consumed (both directions); (4) `GLOBAL_ROUTE_PARITY` must carry at least `quiz/[id]`, `accept-invite`, `welcome/[token]`, `reset-password`, all components exported; (5) every nav-registry `ROUTE_ALIASES` target must match a parity pattern; (6) duplicate generic mappings (two dynamic patterns → same screen/component, indistinguishable) unless `// parity-collapse-ok: <reason>`; (7) `navIntent(` `canonicalPath` templates in screens/components must target declared patterns; (8) `CAPABILITY_EQUIVALENCE` table (24 entries: quiz-*, grade-*, curriculum-*, learner-quiz-submit, homework-session-*, learner-update) — web and mobile write-capability evidence substrings must both exist; nav-registry `exception:` rows and `docs/product/admin-platform-scope.json` grant exemptions (P3 info); (9) mobile files hosting mutating writes must guard `status === "success"` or `res.ok`; (10) `navState.ts` NavEntry carries `intent:` and `serializeNav` writes `v: 2`; (11) role web pages with unfinished-work markers (PHASE-n / TODO parity) flagged P2. Mutation-tested by `scripts/__tests__/route-intent-contract-audit.test.mjs` (`--repo` flag audits planted copies).
