---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Super-App Sub-Apps Gap Audit

End-to-end audit of the parent, teacher, caregiver, therapist, and learner sub-apps
(web `apps/web` + backing services), run on branch `claude/aivo-subapps-e2e-fix-09ksv1`.
Method: 13 parallel domain audits over the current code (parent app, teacher app,
caregiver app, therapist app, learner app, shared infra, assessments,
assessment→brain pipeline, invitations/access, RBAC/tenant isolation, billing, i18n,
stub scan), with adversarial verification of every P0/P1 finding, followed by fixes.

Root cause of the reported production failure (`/parent/home` →
`We couldn't load Johnson's dashboard … Ref: AIVO-5XX-home`): a learner provisioned
through the web BFF can be unknown to family-svc (no learner row / guardian grant
yet). family-svc's ownership checks answer **401/403/404** for such learners, and a
configured-but-down family-svc answers **502** — `getLearnerDashboard` and
`getIEPForLearner` surfaced all of those as hard errors, so `ParentHomeView` replaced
the whole page with the generic `AIVO-5XX-home` ErrorState for perfectly valid
parents. ("Johnson" is the learner's real first name from the session — not a
hardcoded value; the only hardcoded "Johnson" is in the design-system demo page.)

Format: `Sub-app | Route/API/Component | Expected Behavior | Current Behavior (pre-fix) | Gap Type | Required Fix | Test Coverage | Status`

## Parent app

| Sub-app | Route/API/Component | Expected Behavior | Current Behavior (pre-fix) | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Parent | `/parent/home` (`getLearnerDashboard`, `getIEPForLearner`) | Empty/setup states for not-yet-synced learners; degraded services never nuke the page | 401/403/404/502 → full-page `AIVO-5XX-home` | Broken API | Degrade setup-state codes to empty dashboard/IEP; IEP card-level fallback | `parent-home-degrade.test.ts` (13 cases) | Fixed |
| Parent | `/parent/learners/[learnerId]/*` layout | Access check + learner resolution works server-side | `parentCanAccessLearner` via HTTP client layer always failed server-side (no origin/cookie) → PermissionDenied for every parent (P0) | Broken RBAC | In-process `resolveParentLearnerAccess` (local roster or family-svc direct, fail-closed) | typecheck + manual trace | Fixed |
| Parent | `GET /api/parent/learners/[learnerId]` | Guardian-scoped local learner detail exists | No local detail route — web-provisioned learners unresolvable | Missing | New route (tenant + guardianIds scoped) + `getLearner` local fallback | covered via layout flow | Fixed |
| Parent | Learner profile tabs (overview/IEP/homework/progress) | Real learner name and real data everywhere | Hardcoded "Liam" in copy/PDFs; fabricated focus-areas / "working well" / growth claims | Mock data | Real learner record; rails derived from real goals/mastery/brain superpowers | typecheck | Fixed |
| Parent | Overview tab brain card | Missing brain profile is a setup state | Whole tab hard-errored when brain not ready | Partial implementation | Brain card degrades; `getBrainProfile` falls back to local web-BFF derive | typecheck | Fixed |
| Parent | Settings → Family panel | Real guardians | Hardcoded "Sarah/Michael Hamilton" for every family | Mock data | Signed-in user + confirmed invite results only; fabricated emergency/region rows removed | typecheck+eslint | Fixed |
| Parent | Settings → Profile | Real profile fields | Fake phone from i18n; fabricated language/timezone "saved" values | Mock data | Real fields only; real LanguageSwitcher; timezone removed (no persistence) | typecheck | Fixed |
| Parent | Settings → Export | Export requested only on real success | Fake success banner over a permanently-failing stub API | Stubbed | Rebuilt on the real FERPA `exportLearnerData` flow (same as `/parent/privacy/export`) | typecheck | Fixed |
| Parent | Settings → Delete account | Real deletion flow | Confirm dialog performed no API call at all | No-op button | CTA links to the real `/parent/privacy/delete` flow | typecheck | Fixed |
| Parent | Settings → Notifications | Preferences persist | Local-state-only matrix seeded from a hardcoded grid | No-op button | Wired to comms-svc `GET/PUT /api/comms/preferences/:userId` | typecheck | Fixed |
| Parent | Settings → Billing | Real plan/invoices | Hardcoded "AIVO Family Plan $19/mo", fabricated invoice labels/status | Mock data | Real plan catalog + subscription + invoice statuses | typecheck | Fixed |
| Parent | Settings → Security | Real 2FA/session facts | 2FA badge hardcoded "On"; fabricated device list/locations | Mock data | Badge only after confirmed enroll; neutral real session rows | typecheck | Fixed |
| Parent | Settings → Communication / Accessibility / Connected | Controls persist or don't exist | All local-only decoration; fake connected accounts (Google/Clever) | No-op button / Mock data | Panels removed (no persistence path exists) | typecheck | Fixed |
| Parent | `/parent/calendar` | Created events persist and reload | `web_calendar_events` written but never read back | Broken API | family-svc calendar read merges the table (round-trip + isolation tests) | `family-calendar-roundtrip.test.ts` | Fixed |
| Parent | Calendar filters + Month/Week/Agenda | Controls work | Decorative no-ops | No-op button | Real filters; real Month/Week/Agenda views | typecheck+eslint | Fixed |
| Parent | `/parent/reports` "plain language" | Derived from real lessons | Canned claims ("matched 9 of 10 letter sounds") using the child's real name | Mock data | Derived from real lesson runs with status/date | `ReportsView.filter.test.ts` | Fixed |
| Parent | Notifications decline reason | Reason persisted | Uncontrolled input discarded | Partial implementation | Controlled + passed to `brain_recommendations.parentNotes` | typecheck | Fixed |
| Parent | `/parent/messages` | Search works; sends never lost; no fake presence | Static search div; sends silently dropped on failure; hardcoded "Online now" | No-op / Mock data | Real filtering; draft kept + error toast; presence removed | typecheck+eslint | Fixed |
| Parent | Sidebar/topbar badges | Real unread counts | Hardcoded "2" on Messages badge and bell | Mock data | Summed thread unread; unread notifications count; hidden at zero | typecheck | Fixed |
| Parent | `/parent/sessions` (zero learners) | Empty state | Infinite spinner (never-resolving promise gate) | Partial implementation | `useActiveLearnerResult` resolves empty once learner list settles | typecheck | Fixed |
| Parent | `/parent/privacy/consent` | Consent recorded to the signed-in guardian | Learner id passed as `guardianId` (learner credited as own guardian) | Broken API | guardianId omitted → server default (session actor) | route default verified | Fixed |
| Parent | `/parent/resources` | Search works; no fabricated saved list | Static search box; fake "Saved resources" rail | No-op / Mock data | Real search; rail removed (no save feature exists) | typecheck+eslint | Fixed |
| Parent | Sign-in with MFA enabled | MFA challenge step | `mfaPending` treated as hard failure — MFA users cannot sign in | Partial implementation | Full challenge flow: structured `mfaPending` from `loginWithIdentity`, `verifyMfaAction`/`resendMfaAction` server actions (session written ONLY on verified code), `MfaChallenge` UI (email OTP/TOTP/recovery, honest lockout + attempts-left errors) on both signin forms; mobile receives the challenge via `/api/auth/token` and verifies through the same identity-svc endpoint (demo `MfaVerify` stub replaced) | 27 MFA tests (identity-login + verify-mfa-action) | Fixed |
| Parent | Team & access views | Invitations acceptable end-to-end | See Invitations section (P0) | Broken API | See Invitations section | — | Fixed (access-model work) |

## Teacher app

| Sub-app | Route/API/Component | Expected Behavior | Current Behavior (pre-fix) | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Teacher | `/teacher` KPIs | Translated labels, real values, error state | Raw key paths rendered (`teacher.home.kpis.Students`); "Active today" = roster size; KPI strip vanished on error | Partial implementation | Shared `kpiLabel` map; real active-today from sessions; error strip + retry | typecheck | Fixed |
| Teacher | `/teacher` "Needs attention" | Real flags | family-svc never emitted `flag` — panel permanently empty | Partial implementation | Real `not_started` / `low_mastery` flags, translated client-side | family-svc build/tests | Fixed |
| Teacher | Roster last-active | Real activity facts | `lastActive: "Recently"` hardcoded for every student | Placeholder | Real `lastActiveAt` from lesson sessions | family-svc build/tests | Fixed |
| Teacher | `/teacher/reports` | Honest dates + translated KPIs | Fabricated list-index dates; raw KPI key paths | Mock data | Real last-activity dates; `kpiLabel` map | typecheck | Fixed |
| Teacher | Invite-parent modal | Learner selector always usable | Selector hidden when roster empty → guaranteed validation dead-end; untranslated labels | Partial implementation | Selector always rendered with honest no-roster state; translated | typecheck | Fixed |
| Teacher | `/teacher/assignments`, `/teacher/quizzes`, quiz builder | Error states on failures | Loaders rendered nothing (or bare header) on failure | Missing | ErrorState + retry (+ not-found for stale quiz ids) | typecheck | Fixed |
| Teacher | Messages (shared RoleMessages) | Sends never lost; search works; no fake presence | Same as parent messages | Partial implementation | Same fixes (shared component) | typecheck | Fixed |
| Teacher | Teacher assessments (`canAssess`) | Only assigned learners assessable | Any teacher could assess any learner in tenant | Broken RBAC | Delegates to `assertCanReadLearner` (ACCEPTED link required) | `assessment-store.test.ts` (9) | Fixed |
| Teacher | Quiz publish → learner take-quiz | Learners can reach published quizzes | `/quiz/[id]` orphaned (no inbound link anywhere) | Broken route | LEARNER-token-only `GET /api/family/learner/quizzes` (scoped to ACCEPTED teacher links ∪ active classroom enrollment; drafts never listed; own submission status only) + `/learner/quizzes` page + learner-home quick link + post-publish share card with copyable `/quiz/<id>` link | family-svc `learner-quizzes.test.ts` (scoping incl. PENDING-stranger `[]`, teacher 403, anon 401) | Fixed |
| Teacher | Syllabus upload | Uploads are used downstream | Write-only (stored, never listed/aligned) | Partial implementation | `syllabus_uploads` table (migration 0144) + deterministic keyword alignment to the canonical tutor registry (PDF text extraction dependency-free; honest `stored` status when nothing matches, confidence capped 0.95) + teacher-scoped GET list + web/mobile pages show real uploads with alignment chips; teacher home surfaces matched subjects | family-svc `teacher-syllabus.test.ts` (incl. cross-teacher scoping, audit rows) | Fixed |

## Caregiver app

| Sub-app | Route/API/Component | Expected Behavior | Current Behavior (pre-fix) | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Caregiver | Access invitations (P0) | Caregiver can accept a parent's invite | Invite token never emailed AND discarded by parent UI — acceptance impossible | Broken API | Access-model fix: email via comms-svc + session-email-verified accept | family-svc tests | Fixed (access-model work) |
| Caregiver | family-svc learner reads (P0) | ACCEPTED caregiver grant admits reads | Only parent/self/PLATFORM_ADMIN passed — caregivers 403'd everywhere | Broken RBAC | `verifyLearnerAccess` helper across learner-scoped reads | family-svc tests | Fixed (access-model work) |
| Caregiver | Scope resolution | Accepted caregivers resolve scope | `learner_caregivers` rows invisible to the policy resolver | Partial implementation | Policy resolver includes care-team tables | family-svc tests | Fixed (access-model work) |
| Caregiver | Caregiver assessment | Invited caregiver can assess | `canAssess` 403'd every caregiver | Broken RBAC | Relationship-scoped canAssess | `assessment-store.test.ts` | Fixed |
| Caregiver | `/caregiver` home | Real cheer delivery; no infinite spinner | "Send encouragement" was local-state-only fake success; no-grant case spun forever | Mock data / Partial | Cheer sends a real comms message; scope-settled empty states | typecheck | Fixed |
| Caregiver | `/caregiver/calendar` | No malformed API path | Fired `/api/family/learners//sessions` with empty id | Broken API | Scope-gated fetch with settled-empty fallback | typecheck | Fixed |
| Caregiver | Settings access panel | Real effective permissions | Hardcoded allow/deny list for every caregiver | Mock data | Wired to the caregiver's real effective grant | typecheck | Fixed |
| Caregiver | Views (progress/goals/sessions/reports) | Translated labels; subtitles use real names | Hardcoded English "Retry"/"your learner"/"the parent" | Missing i18n | `useScopeNames` + common catalog keys | i18n audit 0 missing | Fixed |
| Caregiver | Messages page | No fake learner names | Subtitle hardcoded "Liam" | Mock data | Role-generic translated subtitle | typecheck | Fixed |

## Therapist app

| Sub-app | Route/API/Component | Expected Behavior | Current Behavior (pre-fix) | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Therapist | `/therapist/goals` | Writes report real outcomes; no decoy buttons | "Contribute to IEP" toasted success on failure (P0); "Save" was a pure no-op | No-op / fake success | Result-checked contribute; decoy Save removed | typecheck | Fixed |
| Therapist | `/therapist/notes` | Notes save | Payload `{kind,text}` vs required `insightText` — every save 400'd | Broken API | Correct payload (+ full i18n for the page) | typecheck | Fixed |
| Therapist | `/therapist/sessions` | Live upcoming/done; note-load failures surfaced | Clock frozen at 2026-05-18; silent note-load failures; demo-id color map | Placeholder | Real clock; inline load-error line; neutral colors | typecheck | Fixed |
| Therapist | family-svc caseload/KPIs/reports | Real session facts | "Today 9:00"/"Recently" for everyone; "Sessions today"=caseload size; "Reports due"=1; fabricated report dates | Placeholder | Real session times/focus domains; real today/30d counts; schema'd `/therapist/today`; session-dated reports | family-svc build + coverage gate | Fixed |
| Therapist | Access invitations | Acceptable end-to-end | Same dead-end as caregiver (P1) | Broken API | Access-model fix | family-svc tests | Fixed (access-model work) |
| Therapist | Therapist assessments (`canAssess`) | Only assigned learners | Any therapist could assess any learner in tenant | Broken RBAC | Relationship-scoped canAssess | `assessment-store.test.ts` | Fixed |
| Therapist | Hardcoded THERAPIST_ID | No demo users | `"david-reyes"` constant across 5 surfaces (param was server-ignored) | Placeholder | Constants removed; params optional; server resolves from session | typecheck | Fixed |
| Therapist | Nav keys | All sidebar items translated | 3 nav items rendered raw key paths in every locale | Missing i18n | `therapist.nav.{caseload,notes,access}` in 10 locales | i18n audit | Fixed |
| Therapist | Messages page | No fake learner names | Subtitle hardcoded "Liam" | Mock data | Role-generic translated subtitle | typecheck | Fixed |
| Therapist | Accept-invite page | Token-scoped accept; no demo chrome | Accepting one invite accepted ALL pending; demo scenario bar rendered on real tokens | Broken API / Mock data | `acceptInvite(token)`; scenario bar only on preview slugs | typecheck | Fixed |

## Learner app

| Sub-app | Route/API/Component | Expected Behavior | Current Behavior (pre-fix) | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Learner | Lesson completion → dashboards (P1) | Completion updates mastery/engagement stores dashboards read | Only beat counts sent — parent/teacher dashboards never reflected learner work | Partial implementation | Completion persists lesson/mastery/engagement (progress-pipeline work) | pipeline agent tests | Fixed (pipeline work) |
| Learner | `/learner/rewards` | Real badges/streaks/stars | Hardcoded badge grid ("7 badges"); real stats permanently zero | Mock data | Real reads over `learner_badges`/`learner_streaks` + honest empty state | pipeline agent tests | Fixed (pipeline work) |
| Learner | Baseline (adaptive + legacy) | Failures are honest | Finalize/save failures swallowed → "All done!" advanced anyway | Partial implementation | Result-checked with retryable error | typecheck | Fixed (agent work) |
| Learner | Homework helper | OCR'd assignment gets tutored | Adapted assignment discarded after upload; hardcoded star count 36 | Partial / Mock data | Assignment routed into the real working surface; real/removed stars | typecheck | Fixed (agent work) |
| Learner | Tutor stage gates | Distinct guided states | Brain-pending/quota/grade gates rendered one generic error | Partial implementation | Distinct kid-appropriate gate states | typecheck | Fixed (agent work) |
| Learner | Upgrade requests ("ask my grown-up") | Real outcomes | Fake success regardless of Result (2 surfaces) | Fake success | Result-checked with kid-friendly error | typecheck | Fixed (agent work) |
| Learner | `/learner` home | Honest journey/next-step | Fake journey dots (2-of-4 done for everyone); "next step" always the ELA stage; "2 more steps…" copy | Mock data | Decorative-neutral rail; CTA → real tutor picker; honest copy in 10 locales | typecheck | Fixed |
| Learner | PIN chooser "Add profile" | No dead ends | Linked to a parent-session route → silent bounce | Broken route | Honest explanation/redirect | typecheck | Fixed (agent work) |
| Learner | Geometry work surface | Real interaction | Static SVG with no-op toolbar; Done submits canned result | Stubbed | Real interactive canvas: draggable/addable/removable vertices (pointer + keyboard, ≥24px touch targets), Draw/Angle/Snap modes, true interior-angle arcs, live shoelace area/perimeter readout; Done submits the learner's actual points/area/perimeter/angles (capture schema extended additively) | `geometry.test.ts` (11) + surfaces round-trip | Fixed |

## Billing / subscription (parent pay)

| Sub-app | Route/API/Component | Expected Behavior | Current Behavior (pre-fix) | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Parent | BFF-fallback Stripe checkout (P0) | A paid checkout activates a real entitlement | `BILLING_PLAN_ACTIVATED` published with NO consumer — parent pays, gets nothing | Missing | New durable `learner-plan-provisioner` consumer + `learner_plan_assignments` table (idempotent, dead-letter on missing learner, tenant plan raised, audited) | `billing-plan-activation.test.ts` (6) | Fixed |
| Parent | Checkout session metadata | billing-svc webhook can attribute the payment | Wrong metadata keys; learnerId in `client_reference_id` | Broken API | Canonical `aivo_*` keys + tenant as `client_reference_id`; attribution from webhook metadata (audit-row fallback matched by session id) | `checkout-session-route.test.ts` | Fixed |
| Parent | Trial period | Catalog advertises a 30-day card-required trial | Fallback checkout charged immediately | Partial implementation | `trial_period_days=30` + pause-on-missing-payment-method; trial-start activates | tests extended | Fixed |
| Parent | `/parent/billing` plan page (self-contained topology) | Renders real local plan state | Whole page hard-errored without billing-svc | Partial implementation | Local plan/subjects routes over the new entitlement table + client fallback; honest inline notice for usage (needs billing-svc) | server tests | Fixed |
| Parent | "Manage plan" / "Update payment method" CTAs | CTAs do what they claim | Both called deliberately-rejecting demo routes | No-op button | Payment method → real Stripe Billing Portal (svc or BFF fallback); plan changes → the working upgrade/cancel flows; `changePlan` demoted to documented demo-only | server tests | Fixed |
| Parent | Plan id catalog | Client plan ids match billing-svc | Stale `starter/family/premium/district` | Partial implementation | `free/pro/premium/enterprise` + normalization | `billing-wire.test.ts` | Fixed |
| Parent | Pro subject picker; learner-limit rejection | Server-confirmed saves; clear plan-limit message | Save ignored Result; 409 showed generic error | Fake success / Partial | Result-checked save with alert; LEARNER_LIMIT branch with upgrade CTA | server tests | Fixed |

## Assessment → learning brain → tutor pipeline

| Sub-app | Route/API/Component | Expected Behavior | Current Behavior (pre-fix) | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Learner | learning-svc session start (P0) | Tutor sessions startable in the microservices topology | Required an approved shared-DB `brain_states` row that no production path ever created → sessions could never start | Missing | Web brain approval now syncs to shared DB via new family-svc `POST /learners/:id/brain-approval` (parent-ownership re-verified; teach gate preserved) | `brain-approval-sync` tests (web + family-svc, DB-gated) | Fixed |
| Learner | Baseline → brain build | Every consented learner with a completed baseline gets a brain built | COPPA-consent gate ran at baseline time (consent comes later) → build was a permanent no-op | Partial implementation | Consent grant re-runs the build gate (`buildCloneForConsentedLearner`); idempotent both orderings; clone born `pending_parent_review` | `consent-brain-build.test.ts` (5) | Fixed |
| All | family-svc mastery reads | Dashboards show correct percentages | 0–1 floats (canonical writers) read as 0–100 → 0.72 rendered "1%" | Broken API | `normalizeMasteryPct` applied in engagement/teacher/therapist readers + learning-svc fold priors | `mastery-normalization.test.ts` + rollup tests | Fixed |
| Learner | Brain provenance | Brain records source assessment/baseline ids + confidence | No provenance fields | Missing | Additive nullable columns + migration 0034, populated at clone build | consent-brain-build tests | Fixed |
| Parent | Onboarding baseline (self-contained topology) | Flow never dead-ends | Always routed to the adaptive baseline which hard-requires assessment-svc | Partial implementation | Server-truth probe → legacy local baseline fallback; adaptive stays default; also fixed the migration drift that broke every legacy-baseline INSERT | typecheck + suites | Fixed |
| Learner | Homework mastery write-back | Homework affects mastery/XP | Claimed-unconsumed event | — | Verified tutor-svc homework completion writes mastery for the surfaces the web uses; false comment corrected; brain-svc/engagement-svc consumers remain absent for the legacy homework-svc event (documented) | tutor-svc read-verified | Partially refuted / documented |
| Learner | Tutor-turn mastery (web orchestrator) | Live progress visible on dashboards | Turns write web-local only | — | Verified topology-(b) coverage comes from the completion rollup; per-turn write-through would double-count — documented at the write site | — | Partially refuted / documented |

## Shared infrastructure

| Sub-app | Route/API/Component | Expected Behavior | Current Behavior (pre-fix) | Gap Type | Required Fix | Test Coverage | Status |
|---|---|---|---|---|---|---|---|
| Shared | Error boundaries | Styled retryable boundary | No `error.tsx`/`global-error.tsx` anywhere | Missing | Both added (digest as safe ref) | typecheck | Fixed |
| Shared | Setup-state degrade consistency | All learner-scoped family reads degrade uniformly | `listSessions/listCalendarEvents/listReports/listRecommendations` hard-errored | Partial implementation | Wrapped in `degradeSetupToEmpty` | `parent-home-degrade.test.ts` pattern | Fixed |
| Shared | `viaService` fixture fallbacks | Mock data never served in production | Verified: fallbacks gated behind `NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK` | — | None (healthy) | transport tests | Complete |
| Shared | BFF proxy | Identity injection + service tokens verified | Healthy (session-verified minting; expired-token refresh) | — | None | existing tests | Complete |

## Remaining / deferred (true limitations)

All four previously-deferred limitations (web MFA challenge, learner take-quiz
reachability, teacher syllabus alignment, geometry surface) are now FIXED — see their
rows above. Additional parity work landed in the same pass:

| Item | What landed |
|---|---|
| Teacher IEP surface had no production writer for its scoping tables | Web-local teacher scope guards (`assertCanReadLearner`/`readableLearnerIds`/`teacherCanAccessLearner`) now lazily mirror the canonical family-svc `GET /api/teacher/roster` into `learners`/`learner_teachers` (TTL-limited, fail-closed, no-op self-contained; revocations propagate) |
| Mobile fictional fallbacks | "Liam"/"Sarah" display fallbacks removed (CareTeam, CaregiverHome, Resources) — real names with translated `common.aLearner`/`common.theParent` fallbacks |
| Mobile↔web read divergences | Rewards converged on canonical `getLearnerRewards`; Homework mirrors the real star-balance read; TeacherSyllabus lists real uploads + alignment chips; strict read-parity audit now reports ZERO findings and is locked by `read-parity.test.ts` |

Second pass — all five of those items are now closed too:

| Item | What landed |
|---|---|
| Native mobile quiz screen | Real `Quizzes` screen (list via `listQuizzesForLearner`, in-screen take via the answer-key-stripped `getQuizForTaking`, server-graded score + per-question verdicts); registered in App router/nav/learner home; `routeParity` maps `quizzes` to the real screen and the strict-audit debt allowlist entry is removed |
| WebAuthn passkey ceremony (web) | Full browser ceremony on `MfaChallenge`: dependency-free base64url/assertion codecs (`webauthn-browser.ts`), server actions calling identity-svc `login/options` + `login/verify` with browser-origin header forwarding (RP-ID correct in every topology), session written only on a verified assertion, calm cancelled/failed/no-credential errors, recovery-code fallback intact (29 new tests) |
| Mobile recovery-code entry | `XXXX-XXXX-XXXX` recovery input (case/dash-insensitive, mirrors `packages/security` canonicalization), toggle from the 6-digit view; webauthn accounts start in recovery mode with honest copy — the false "6-digit backup code" line is gone |
| Syllabus text extraction | DOCX text layer extracted dependency-free (ZIP walk + inflate + `w:t` runs); images and scanned PDFs OCR'd via feature-detected `tesseract`/`pdftoppm` CLIs (20s timeouts, page/output caps, `SYLLABUS_DISABLE_OCR` hatch); hosts without the tools keep the documented filename-only fallback |
| `help_*` schema drift | Journaled `packages/db` migration 0145 mirrors the help-center image's self-contained migration; `check:schema-drift` reports all 409 tables covered |

What genuinely remains (documented, honest):

| Item | Why | Recommendation |
|---|---|---|
| Stripe live keys | Secrets are external account configuration and cannot live in the repo. The operational half IS shipped: `scripts/check-billing-env.mjs` preflight (secret-safe; P0 on prod-without-key / prod-with-test-key / mode mismatch) + `docs/deploy/stripe-live-mode.md` runbook; webhook verification was audited and already fail-closes in production | Configure live keys per the runbook, run the preflight before cutover |
| OCR requires host CLIs | `tesseract` (+`poppler-utils` for scanned PDFs) must be present on the family-svc host; absent tools degrade honestly to filename-only matching (feature-detected, documented in `syllabus-alignment.ts`) | Install both packages in the family-svc image |
| Passkey ceremony on mobile | React Native needs the platform passkey APIs (no `navigator.credentials`); webauthn accounts sign in on mobile via recovery codes, with honest copy saying so | Adopt a native passkey module when mobile auth is next touched |

## Verification summary

- Release-gate suite (`node scripts/run-all-audits.mjs`): 23/23 PASS
  (i18n gate: 0 missing / 0 empty ×10 locales; strict mobile parity: 0 findings;
  ux-parity: 0 findings after the native quiz screen landed).
- apps/web: typecheck PASS; lint PASS; full vitest suite 128 files / 939 tests PASS
  (incl. 29 WebAuthn ceremony tests).
- apps/mobile: 42/42 tests PASS (strict read-parity lock, quiz reads, MFA
  recovery-entry contract).
- services/family-svc: build PASS; 115/115 tests against real Postgres (incl. a
  real tesseract round-trip on a pdftoppm-rendered page); OpenAPI coverage
  ratchet improved 67 → 66 uncovered (all new routes ship response schemas).
- packages/db: `syllabus_uploads` (0144) + `help_center` (0145) migrations
  journaled + applied cleanly; `check:schema-drift` 409/409 covered.
- services/assessment-svc, learning-svc, homework-svc: builds + test suites PASS
  (unchanged this pass).
- Regression suites added for the reported failure class: `parent-home-degrade.test.ts`
  (13 cases), `api-path-hygiene.test.ts` (malformed-path guards), assessment-store
  RBAC (9), billing activation (6), consent-ordered brain build (5), access-model
  invite→accept→read chain (family-svc, DB-gated), mastery normalization, completion
  rollup (14+), teacher-scope-sync (6), MFA challenge (27), learner quiz scoping,
  teacher syllabus pipeline, geometry math (11).
