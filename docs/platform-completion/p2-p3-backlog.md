# P2 / P3 Backlog — Implementation-Ready Tickets

_Regenerated from the live release-gate output (`.sweep/findings-*.json`).
Machine-readable list: [`p2-p3-backlog.json`](./p2-p3-backlog.json)._

**Current totals: 106 P2 · 0 P3** (down from 292 P2 / 6 P3 at sweep start; i18n
long-tail merge in progress further reduces this). Regenerate with `pnpm release:gate`.

| Theme (gate) | Count | Sev | Status |
|---|---|---|---|
| Mobile↔web read parity (`mobile:parity:strict`) | 95 | P2 | partially fixed (132→95); rest is structural IA — see B2 |
| i18n (`i18n:audit`) | 11 | P2 | ✅ **0 missing** all locales; the 11 are accepted identical-cognate reports |
| Built-but-unwired surfaces (`prod:gaps`) | 0 | P2 | ✅ **0 findings** — routes + admin consoles + tests shipped; see B6 |
| Reserved feature flags (`feature-flag:audit`) | 0 | P3 | ✅ recorded as justified exceptions |

## Resolved this sweep (were open tickets)

- ✅ **B1 — forms swallowing errors** (`forms:audit` 3→0): `catch` + error state
  added to therapist-notes, DistrictSchoolAdmins, SchoolStaff.
- ✅ **B3 — audit-trail coverage** (`audit-trail:audit` 97→0): 60 real audit
  emits + 39 justified allowlist classifications across 18 surfaces.
- ✅ **B4 — feature-flag drift & dead deps** (`feature-flag:audit` 13→0): GA-flag
  manifest defaults reconciled; 10 dead deps removed.
- ✅ **Demo placeholders, persistence stubs, "coming soon", RoleSelect, inert
  mic** — all cleared (see `release-readiness-report.md`).
- 🟡 **B5 — i18n** (`i18n:audit` 26→11): backend server maps + help-center
  catalogs **done** for 8 locales; the apps/web long-tail remains (below).

---

## B2 — Web↔mobile read divergence (`mobile:parity:strict`, 132 → 95 P2) — PARTIAL

**Done this sweep (real, not gate-gaming):**
- Fixed a gate modeling bug: a mobile screen that consolidates several web routes
  (e.g. CaregiverHome ↔ /caregiver + /caregiver/learners) was compared against
  each route in isolation, so it could never satisfy both. Now compared against
  the UNION of all its routes' reads (132 → 116).
- Brought **CaregiverHome** to real rendered parity — homework / sessions / IEP
  goals / reports summary cards + notification status, all fetched and displayed.
- Exempted two structural platform patterns in `ALLOW_API_DIVERGENCE`:
  `listLearnersForParent` (mobile's active-learner PICKER; web uses URL routing)
  and `listAccountSessions` (mobile security screen) (116 → 95).

**Remaining 95 — predominantly structural IA divergence, not data gaps:**
The bulk are cross-cutting context reads (mastery / IEP / homework) that web's
shared page layout fetches on every page, but mobile's focused screens
legitimately don't replicate (e.g. a mobile Notifications or Sessions screen
shouldn't re-fetch mastery/IEP), plus the roster→detail split (ParentHome is a
roster; per-learner reads live on LearnerDetail). **Fix:** per-screen IA review —
for each finding decide render (real gap, e.g. notification-prefs on the
Notifications screen) vs. exempt (structural). Do NOT mass-add fetches; that
gate-games without delivering parity.

## B5 — i18n long-tail (`i18n:audit`) — ✅ DONE (0 missing all locales)

Fully translated: apps/web (**36,730 strings**, ~3.9k/locale → **0 missing** per
locale, es/fr/de/pt/zh/ja/ko/ar/hi), the i18n-svc backend server maps (email/SMS/
push), and all help-center catalogs incl. the es completion. Method: a 90-agent
chunked translation workflow + an ICU-guarded merge that never clobbers real
translations (0 ICU mismatches). The residual 11 `i18n:audit` P2 are per-locale
"backlog" reports that now show **0 missing** — the counts they carry are
legitimate English-identical values (cognates like FR "Parent"/"Motivation",
acronyms ABA/RTI/MTSS, proper nouns, `.pdf` filenames, sample data, and
language-learning content the tutor teaches). These are recorded in the ratcheted
baseline; there is no remaining untranslated backlog. A native-speaker QA polish
of machine-translated strings is the only optional follow-up.

## B6 — Built-but-unwired surfaces (`prod:gaps`) — ✅ DONE (0 findings)

**Count reconciliation (this ticket previously said 6, the header said 3 — both
were stale):** `/learner/special-needs`, `/learner/surfaces` and
`/api/learn/slp/[learnerId]` had already been wired in a prior sweep. The three
"orphan API routes" `/api/residency/evaluate`, `/api/transition/compliance` and
`/api/trust/review/[id]/resolve` were misclassified — those ROUTES never existed
(only fully-implemented, audited service functions with unit tests), so
`prod:gaps` (which flags defined-but-unreferenced route files) could not see
them. The one live finding the gate actually reported was
`/api/lesson-shell/tutors` (a defined route with no consumer), which no prior
doc mentioned.

**Resolved now — routes + consoles + tests:**
- `POST /api/trust/review/[id]/resolve` (trust:manage) + the HITL review-queue
  console at `/admin/safety` (`SafetyReviewQueue.tsx`, nav `admin.nav.trust`):
  per-item Clear/Escalate with confirmation, busy/error states, audited re-fetch.
- `GET /api/transition/compliance` (iep:read + district oversight) + the
  Indicator 13/14 SPP/APR report at `/admin/compliance/transition`
  (`TransitionComplianceConsole.tsx`, nav `admin.nav.transitionCompliance`).
- `GET`/`PUT /api/residency` + `POST /api/residency/evaluate` (trust:manage) +
  the policy editor / evaluate-access console at `/admin/compliance/residency`
  (`ResidencyConsole.tsx`, nav `admin.nav.residency`).
- `/api/lesson-shell/tutors` is now consumed: `listLessonShellTutors()` in
  `lib/api/lesson-shell.ts` (learning-svc first, local route fallback) seeds the
  real tutor skin in `useLessonSession` while a session prepares.
- RBAC: pages server-gated with `requireRole`; routes re-enforce
  `authorize`/`authorizeDistrictOversight`. i18n: all strings in the `trust.*` /
  `admin.residency.*` / `admin.transition.*` catalogs, translated in all 9
  locales. Tests: `compliance-console-routes.test.ts` (authz-negative, validation,
  not-found, happy paths at the HTTP boundary).

## P3 — Reserved feature flags (`feature-flag:audit`, 6 P3) — OPEN

`districtEnterpriseMode`, `delegatedAdminRbacV2`, `sisSync`, `lti13`,
`tutorAgenticMode`, `adaptiveBaselineV2` — env-var flags defined ahead of their
consumers. Building each feature is out of scope; remove the entry or wire the
consumer as each ships.

---

### Working the backlog

1. Pick a ticket; run its gate (`pnpm mobile:parity:strict`, `pnpm i18n:audit`,
   `pnpm prod:gaps`) for the exact file/line list.
2. Fix, add the layer-appropriate test, re-run the gate to 0 for that theme.
3. `pnpm release:gate` stays green (it blocks CI).
