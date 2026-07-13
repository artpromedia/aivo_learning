# AIVO Platform — E2E QA Inventory

> Production-readiness sweep · generated 2026-07-01 · branch `claude/aivo-production-readiness-qa-dpvzkm`
>
> Companion documents:
> - `docs/e2e-platform-production-readiness-gap-report.md` — every finding, severity-ranked
> - `docs/e2e-smoke-test-matrix.md` — persona × flow smoke matrix
> - `docs/i18n-localization-gap-report.md` — localization coverage
> - `docs/production-failure-risk-checklist.md` — production risk checklist
> - `docs/stub-placeholder-noop-audit.md` — stub / no-op / fake-success audit

## Platform at a glance

| Dimension | Finding |
|---|---|
| Monorepo | pnpm 10 + turbo, Node ≥22. `apps/*`, `packages/*` (34), `services/*` (32) |
| Web app | `apps/web` — Next.js 15 App Router, React 19, next-intl, Tailwind, Drizzle ORM |
| Web BFF/data | Self-contained BFF in `apps/web/src/server`; own Drizzle schema (23 schema modules) + journaled migrations (0000–0009+). Driver: PGlite in-process by default, managed Postgres via `DATABASE_URL` |
| Auth | `jose` JWT session cookie; `api/auth/login` proxies to `identity-svc` (env-gated on `IDENTITY_SVC_URL`); learner PIN via scrypt (local) + argon2 (identity-svc) with per-account lockout |
| Org/admin data | Generic BFF proxy `api/bff/[svc]/[...path]` → `services/*` (admin-svc, tenant-svc, curriculum-svc, billing-svc, comms-svc, …) |
| Payments | `api/billing/checkout` + `api/billing/webhook/[gateway]`; Stripe/Razorpay/Flutterwave (CSP + env) |
| i18n | next-intl, 10 locales: en (default), es, fr, de, pt, zh, ja, ko, ar (RTL), hi |
| Platform admin | `apps/platform-admin` — separate Next.js app, 27 `/platform/*` pages, `/login` + `/login/mfa` |
| Mobile "super app" | `apps/mobile` — Expo/React Native, ~50 screens across all personas |
| Help center | `apps/help-center` — separate Next.js app, public site + admin console |
| Tests found | web 100, packages 92, services 344 (py+ts), platform-admin 8, help-center 7, mobile 4, `e2e/` 9 Playwright specs |
| Built-in audit harness | `scripts/check-*.mjs` + `scripts/run-all-audits.mjs` (release gate: 23 gates). Currently reports all-green except P2 backlog |

**Independent release-gate result (re-run 2026-07-01):** 23/23 gates PASS; P2-only backlog — i18n (2582 EN-identical + 9 empty strings), mobile parity (95 P2 read-divergences), prod:gaps (was reported as "3 orphan API routes" — stale: those routes never existed; the residency / transition-compliance / trust-review services have since gained routes + admin consoles + tests, the one real orphan `/api/lesson-shell/tutors` is now consumed, and `prod:gaps` reports **0 findings**). The gate is evidence but **not** proof of production readiness — see the gap report for blind spots the gate does not cover (notably the DB seed and IEP write-persistence).

## Inventory

Legend — **Risk**: 🔴 High (P0/P1 open) · 🟠 Medium (P2) · 🟢 Low/Polish (P3/P4) · ⚪ Not yet independently confirmed.

| Area | Routes / Modules | Owner Persona | Test Coverage Found | Risk | Notes |
|---|---|---|---|---|---|
| **Landing / marketing** | `/(marketing)/*` (home, features, pricing, how-it-works, for-districts, for-families, for-schools, for-special-education, for-iep-integration, virtual-brain, about, contact, careers, blog, tutors, trust, security) | Visitor | i18n snapshot tests; no marketing E2E | 🟠 | CTAs + `api/marketing/{contact,newsletter}` (rate-limited) wired; localization backlog on marketing namespace — see i18n report |
| **Legal** | `/(marketing)/{privacy,terms,coppa,ferpa,cookie}`, `/legal/*` | Visitor | — | 🟢 | Markdown-rendered legal pages present |
| **Auth** | `/(auth)/{signin,signup,forgot-password,reset-password,verify-email}`, `/signin/{learner,district}`, `api/auth/*` | All | `e2e/auth-rbac.spec.ts`, `lib/auth/*.test.ts` | 🔴 | Real login proxies to identity-svc; **mock role-picker fallback** when `IDENTITY_SVC_URL` unset — must be provably unreachable in prod (see gap report) |
| **Onboarding / provisioning (learner)** | `/onboarding/{learner/new,assessment,baseline,baseline-adaptive,brain-review,create-pin,pin-gate}` | Parent / Learner | onboarding audit gate | ⚪ | Learner lifecycle chain — see learner-e2e findings |
| **Baseline assessment** | `/assessment/[learnerId]`, `api/assessments/[learnerId]`, `api/learners/[learnerId]/baseline` | Learner | `e2e/tests/realinfra/event-chain.spec.ts`, assessment chain tests | ⚪ | Baseline finalize publishes `assessment.baseline.completed` (idempotent) — real event chain |
| **Learning brain** | `/parent/learners/[id]/brain-*`, `api/brain/[learnerId]/*`, `api/brain/{fleet,master,improvements}` | Learner / Parent / Admin | `e2e/brain.spec.ts`, brain chain tests | ⚪ | Per-learner brain routes real; verify create/update on baseline completion |
| **Learner app** | `/learner/{page,stages,stage/[tutorId],surfaces,homework,rewards,calm,special-needs,settings}`, `api/learn/*` | Learner | `e2e/learner-surfaces.spec.ts` | ⚪ | Surface config + submission capture wired |
| **Learner PIN login** | `/signin/learner`, `lib/auth/actions.ts`, `learner-pin*`, `api/parent/learners/[id]/pin` | Learner / Parent | `sign-in-learner*.test.ts`, `learner-pin.test.ts`, `ratelimit.test.ts` | 🟢 | Defense-in-depth lockout (BFF + identity-svc argon2); confirmed robust |
| **Parent app** | `/parent/*` (home, learners, learners/[id]/{progress,gradebook,homework,iep,team,brain-*,edit}, messages, notifications, reports, sessions, calendar, resources, team, privacy/{consent,delete,export}, settings, billing/upgrade) | Parent | component tests | ⚪ | See persona-apps findings for write-persistence coverage |
| **Caregiver app** | `/caregiver/*` (learners, assignments, goals, progress, sessions, calendar, messages, notifications, reports, resources, access, settings) | Caregiver | — | ⚪ | Scoped access + parity vs web — see persona-apps / mobile findings |
| **Teacher app** | `/teacher/*` (students, learners/provision, assignments, gradebook, quizzes, quizzes/[id], syllabus, iep, reports, messages, calendar, settings) | Teacher | admin-rbac spec | ⚪ | See persona-apps findings |
| **Therapist app** | `/therapist/*` (clients, caseload, goals, notes, sessions, reports, messages, access, settings) | Therapist | — | ⚪ | Scoped caseload — see persona-apps findings |
| **IEP / support plan** | `/(staff)/learners/[id]/iep(/ingestion)`, `/admin/district/iep`, `/parent/learners/[id]/iep`, `/teacher/iep`, `components/iep/{IepIngestionFlow,LivingIEP}.tsx`, `api/iep/*`, `schema/iep.ts` | Teacher / Therapist / Admin / Parent | `e2e/iep-ingestion.spec.ts` | 🔴 | **IEP ingestion** flow is real & persists a draft; **LivingIEP editor mutations (add goal, add from bank, log progress, add/toggle accommodation, amend, edit PLAAFP, schedule) are local-only fake-success — no persistence.** No from-scratch creation wizard. See gap report (P0/P1) |
| **District admin** | `/admin/district/*` (overview, schools, learners, staff, admins, activity, analytics, iep, interventions, classrooms, families, usage, settings, curriculum, invitations, provisioning) | District admin | `e2e/admin-rbac.spec.ts` | ⚪ | Data via `api/bff/[svc]` proxy to services — see org-admin findings + service-availability risk |
| **School admin** | `/admin/school/*` (classes, import, learners/provision, notifications, reports, sped, staff) | School admin | admin gates | ⚪ | Route set diverges from spec's `/school/*` — see org-admin findings |
| **NGO / nonprofit / foundation** | (no dedicated routes found) | Program admin | — | ⚪ | Org-type coverage in question — see org-types findings |
| **Provisioning / bulk import** | `/admin/district/{provisioning,schools/import,teachers/import}`, `/admin/school/import`, `packages/learner-import` | Admins | `learner-import` package tests, rostering gate | ⚪ | Durable-record + seat-enforcement verification — see provisioning findings |
| **Curriculum by location** | `services/curriculum-svc`, `/admin/district/curriculum`, `platform-admin/curriculum-mappings` | Admin / Learner | curriculum-svc tests | ⚪ | Backend-authoritative resolver — see curriculum findings |
| **Billing / license / seats** | `packages/billing-entitlements`, `services/billing-svc`, `schema/billing.ts`, `api/billing/*`, `/parent/billing/upgrade`, `/admin/district/usage` | Parent / Admin | `e2e/team-seats.spec.ts`, billing gate | ⚪ | Entitlement/seat enforcement — see billing findings |
| **Invitations / email / notifications** | `/invite/[token]`, `/accept-invite`, `services/comms-svc`, notification centers | All | comms gate | ⚪ | Provider integration + persistence — see email findings |
| **Platform admin** | `apps/platform-admin` `/platform/*` (27 pages), `/login`, `/login/mfa` | Platform admin | 8 tests | ⚪ | MFA + impersonation audit + mock-vs-real data — see platform-admin findings |
| **Mobile super app** | `apps/mobile` (~50 screens) | All | 4 tests | 🟠 | 95 P2 web/mobile read-divergences; token/PIN storage + parity — see mobile findings |
| **Help center** | `apps/help-center` (public `(site)/*` + `/admin/*`) | Visitor / Support | 7 tests | 🟢 | Separate app; i18n near-complete |
| **RBAC / tenant isolation** | `middleware.ts`, `server/core/rbac.ts`, `lib/auth/*`, all `api/*` | All | `auth-rbac`, `admin-rbac`, `team-seats` specs | ⚪ | Middleware does not gate auth (per-route responsibility); `tenant-demo` fallback — see RBAC findings |
| **Production config / deploy** | `.env*.example`, `scripts/env/*`, `infra/*`, `docker/*` | Ops | env-check, CI validators | 🟠 | 69 required prod env vars validated by `env:check:production`; **DB seed ungated by NODE_ENV** — see risk checklist |
| **Accessibility** | `packages/accessibility-contract`, `lib/sensory.ts`, `/learner/calm` | Learner (child) | accessibility-contract tests | ⚪ | Child-facing + IEP wizard a11y — see a11y findings |

## How to run (local)

```bash
pnpm install                 # Node >=22, pnpm 10 (fresh clone has no node_modules)
pnpm --filter @aivo/web dev  # web app (PGlite in-process DB, auto-migrate + seed)
pnpm --filter @aivo/web test # vitest
pnpm test                    # turbo test (all workspaces)
pnpm build                   # turbo build
node scripts/run-all-audits.mjs   # release gate (pure-node, runs without install)
node scripts/i18n-audit.mjs       # i18n coverage
pnpm env:check:production          # required production env inventory
```

Playwright E2E lives in `e2e/` with its own workspace (`e2e/playwright.config.ts`, `docker-compose.e2e.yml`) and requires the identity-svc/NATS real-infra stack for the `realinfra` specs.
