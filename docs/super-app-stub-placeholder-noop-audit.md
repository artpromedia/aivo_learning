# Super-App Stub / Placeholder / No-op Audit

Scope: production paths of the five persona sub-apps in `apps/web`
(`src/app/{parent,teacher,caregiver,therapist,learner,onboarding,assessment,quiz,api}/**`,
`src/components/{parent,teacher,caregiver,therapist,learner,assessment,invite,shell,auth}/**`,
`src/lib/**`, `src/server/**`) plus the backing services touched by these flows
(family-svc, assessment-svc, learning-svc, tutor-svc, homework-svc, billing-svc).

Method: term scan (`TODO`, `FIXME`, `stub`, `placeholder`, `mock`, `fake`, `demo`,
`sample`, `coming soon`, `not implemented`, `noop`, `return []`, `return null`,
`hardcoded`, `AIVO-5XX`, `Oakland Unified`, `Johnson`) + a dedicated audit agent
reading every hit in context, + behavioral audits per sub-app (no-op handlers,
console.log-only handlers, `href="#"`, canned-success promises).

Classification values: `Legitimate test/fixture/demo-only` · `Production risk` ·
`Dead code` · `Needs implementation` · `Fixed`.

## Findings that were production risks — all Fixed

| Occurrence | Was | Classification |
|---|---|---|
| `ParentHomeView` full-page `AIVO-5XX-home` for setup states | Crash for valid parents (root cause of the reported bug) | Fixed |
| Parent settings: "Sarah/Michael Hamilton" guardians, fake phone, fake 2FA "On", fake connected accounts (Google/Clever), fabricated devices/exports, "$19/mo" plan copy | Fabricated records presented as the family's data | Fixed |
| Parent settings: delete-account confirm with no API call; export fake-success over a permanently failing stub; local-only notification matrix; Communication/Accessibility decorative panels | No-op buttons / fake success | Fixed (wired to real APIs or removed) |
| Parent learner tabs: hardcoded "Liam" (copy + PDFs); fabricated "focus areas", "working well", "Reading is {name}'s strongest gain" | Hardcoded learner names + canned claims | Fixed (real learner record + data-derived) |
| Parent reports "plain language": "{learner} matched 9 of 10 letter sounds" | Canned achievement claims with the real child's name | Fixed (derived from real lesson runs) |
| Parent sidebar/topbar unread badges hardcoded `2`; fake "Online now" presence; static message/resource search boxes | Fake counters / decorative controls | Fixed (real counts, real filtering, presence removed) |
| Parent calendar filters + Month/Week/Agenda switch | Decorative no-ops | Fixed (real controls, three real views) |
| Parent team hub remind/revoke; parent messages send; caregiver "send encouragement"; therapist "Contribute to IEP" | Fire-and-forget or local-state fake success | Fixed (server-confirmed before UI claims) |
| Therapist goals page "Save" button | Pure no-op (toast only, nothing to save) | Fixed (removed) |
| Therapist notes save (`{kind,text}` vs required `insightText`) | 100%-failing write behind a working-looking form | Fixed |
| Therapist sessions frozen clock (`2026-05-18`) + demo-id color map | Placeholder clock; sessions forever "Upcoming" | Fixed (live clock) |
| family-svc therapist caseload: `"Recently"`, `"Today 9:00"`, `"9:00 AM"` for every learner; "Sessions today"=caseload size; "Reports due"="1"; fabricated report dates | Server-fabricated data | Fixed (real session facts) |
| family-svc teacher roster: `lastActive:"Recently"`; "Active today"=roster size; fabricated report dates; flag never emitted | Server-fabricated data / dead panel | Fixed (real lastActiveAt, real counts, real flags) |
| Teacher/therapist/reports KPI labels rendered as raw i18n key paths | Broken labels | Fixed (`kpiLabel` map) |
| Learner home: fake journey dots (2-of-4 for everyone), "2 more steps…" copy, CTA always → ELA stage | Fabricated progress | Fixed (decorative-neutral, honest copy, real picker) |
| Learner rewards: hardcoded badge grid ("7"), stats permanently zero | Fabricated + dead data source | Fixed (real badges/streaks/stars written on completion; honest empty state) |
| Learner homework helper: hardcoded 36 stars; OCR result discarded; upgrade-ask fake success ×2 | Fabricated / dropped work / fake success | Fixed (real stars, real guided homework session surface, result-checked asks) |
| Learner stage: completion celebrated regardless of save result; generic error for brain/quota/subscription/grade gates | Fake success / masked gates | Fixed (server-confirmed completion, distinct gate states) |
| Baseline (legacy + adaptive): "All done!" on failed persist/finalize | Fake success | Fixed (result-checked with retry) |
| AssessmentRunner footer "Autosaved just now" before anything saved | False claim | Fixed (indicator only after a real save) |
| Accept-invite demo scenario bar on real tokens; accept-all-invites on one click | Demo chrome in production; over-broad accept | Fixed (preview slugs only; token-scoped) |
| Caregiver settings hardcoded permission list; caregiver report "PDF" with only title/period | Fabricated / stub artifact | Fixed (real effective grants; mastery snapshot in PDF) |
| Web BFF fallback checkout: paid checkout activates no entitlement; `changePlan`/`updatePaymentMethod` CTAs against deliberately-rejecting routes | Fake success at the worst possible place (payments) | Fixed (billing work: webhook→entitlement persistence, honest CTAs) |
| assessment-svc `checkAccess` admitting any staff role from any tenant | Silent RBAC stub | Fixed (relationship + tenant-scoped) |
| `THERAPIST_ID = "david-reyes"` constants across therapist pages | Hardcoded demo user (param was server-ignored) | Fixed (removed) |

## Remaining occurrences — verified NOT production risks

| Occurrence | Classification | Evidence |
|---|---|---|
| `src/lib/api/index.ts` fixture/`resolve()`/`SCENARIO` mock layer | Legitimate fixture, dev-gated | Fallbacks only run under `NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK` / `NEXT_PUBLIC_MOCK_SCENARIO` (see `wire/transport.ts`); regression-tested |
| `server/db/seed.ts` "Oakland Unified" | Legitimate dev seed | Seed path only; admin menu leak was fixed previously (comment documents it) |
| `design-system/page.tsx` "Johnson", "Ms. Johnson", `AIVO-5XX` sample | Legitimate demo-only | Design-system showcase page, not a persona surface |
| `server/brain/contentQuality.ts` TODO/PLACEHOLDER regex | Legitimate | It's the DETECTOR that rejects scaffold markers in AI output |
| `placeholder=` attribute hits (59 files) | Legitimate | HTML input placeholders |
| `provisionLearner` `"dev-stub"` fallback id | Legitimate, dev-gated | Inside the fixture fallback (`fixtureFallbackEnabled()` only) |
| `AIVO-5XX-*` refs in `lib/api` error envelopes | Legitimate | Diagnostic refs on genuine unexpected failures (required by the states contract); the *expected-empty* paths no longer produce them |
| mobile `useData` scenario switch | Legitimate | In-app dev scenario toggle, defaults to real fetches |

## Deferred (documented in the gap audit as true limitations)

- Learner geometry work surface (static SVG + canned Done) — feature build required; currently reachable; recommend hiding until implemented.
- Teacher syllabus "align to tutors" promise — upload/storage real, alignment consumer doesn't exist.
- `/quiz/[id]` learner take-quiz surface — real but unreachable (no inbound link); needs a product decision on placement.
- MFA challenge step on web sign-in.

Gate: `pnpm prod:no-demo`, `prod:gaps`, `persistence:stubs`, `check:no-coming-soon`,
`clicks:audit`, `forms:audit` — all PASS (release-gate suite 23/23).
