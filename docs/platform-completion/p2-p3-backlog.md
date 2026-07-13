# P2 / P3 Backlog — Implementation-Ready Tickets

_Regenerated from the live release-gate output (`.sweep/findings-*.json`).
Machine-readable list: [`p2-p3-backlog.json`](./p2-p3-backlog.json)._

**Current totals: 11 P2 · 0 P3** (down from 292 P2 / 6 P3 at sweep start).
Regenerate with `pnpm release:gate`.

| Theme (gate) | Count | Sev | Status |
|---|---|---|---|
| Mobile↔web read parity (`mobile:parity:strict`) | 0 | P2 | ✅ **0 open** — every finding individually triaged (2026-07-13): 2 real gaps implemented, 55 IA-equivalences + 4 intentional divergences moved to the reviewed ratcheted baseline with evidence, 1 real gap backlogged — see B2 |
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

## B2 — Web↔mobile read divergence (`mobile:parity:strict`) — ✅ 0 OPEN (per-finding triage, 2026-07-13)

**Count reconciliation (this ticket previously said 95 open — that was stale
twice over):** after the 95 was written, ~58 per-component entries were added to
the script's inline `ALLOW_API_DIVERGENCE_BY_COMPONENT` allowlist, so the gate
silently reported **PASS 0** while this doc still claimed 95. Measured truth at
triage start (all ~70 inline allowlist entries disabled): **102 findings**. The
gate's web-read discovery also under-counted: it followed only the FIRST
`*View/*Client/*Page`-named import from each page, missing reads performed by
components like `RoleMessages`, the web `CaregiverHome`, `LearnerPlanManager`.

**Done this triage (real, not gate-gaming):**
- **Discovery fixed** — the gate now follows ALL first-hop imports under
  `apps/web/src` (excluding `lib/`, which defines every api method). 17
  false-positive "mobile-only" findings dissolved because the web page really
  performs the read; **9 previously hidden web-only reads surfaced** (reads the
  web renders that mobile had never been checked against). A garbage-guard in
  the `<h1>` extractor removed 1 false title-drift (therapist/goals — an i18n
  ternary the extractor reduced to code fragments). Post-fix truth: **93
  findings**.
- **2 real gaps implemented in apps/mobile** (both were checker-invisible before
  the discovery fix):
  - `SpecialNeeds.tsx` — the Speech card now performs the web SlpPanel's
    `api.getSlpDetail` read and renders the ASHA articulation detail (placement
    cue + inventory progress), best-effort exactly like the web, using the SAME
    catalog keys (`learner.specialNeeds.slp.*`).
  - `TherapistHome.tsx` — the home dashboard now performs the web dashboard's
    `api.listTodaySessions` read and renders the today's-sessions card (linking
    to Sessions), using the SAME catalog keys (`therapist.home.*`).
  - Locked in by `apps/mobile/src/__tests__/read-parity.test.ts`
    (REQUIRED_READS + rendered-UI assertions); full mobile suite green (158).
- **Inline allowlists deleted** (`ALLOW_API_DIVERGENCE_BY_COMPONENT` ~58,
  `ALLOW_API_DIVERGENCE` 4, `ALLOW_TITLE_DRIFT` 8). Obsolete entries were
  dropped outright: `api.listAssignments` (no web caller exists anymore),
  `TherapistGoals:api.listCaseload` (both platforms read it — no divergence),
  and 6 home-screen title-drift entries that no longer matched any finding.
- **Reviewed, ratcheted baseline** — the remaining **91 findings (60 distinct
  divergences)** were individually classified into
  `scripts/mobile-parity-baseline.json`, each entry carrying the finding id,
  classification, **evidence (file:line on the platform that provides the
  equivalent capability)** and review date:
  - `ia-equivalent` × 55 — capability exists on a differently-structured screen
    (multi-role shared screens like Settings/RoleReports; picker-vs-router;
    in-screen take/stage flows; caregiver-surface fan-in).
  - `intentional-divergence` × 4 — reviewed product decisions (mobile-only
    gamification engagement read; mobile-first observations timeline;
    district-admin-only school picker; Stripe success-landing → Billing title).
  - `backlogged-gap` × 1 — see **B2a** below.
  The gate consumes the baseline INSTEAD of allowlists and is **ratcheted**
  (mirrors `scripts/i18n-audit-baseline.json`): it FAILS on any unbaselined
  finding, on a baseline entry whose evidence file no longer exists, on an
  api-drift entry whose evidence no longer mentions the method, and on an entry
  that matches no live finding (the baseline may only shrink or carry updated
  evidence).

**B2a — OPEN: mobile Pro subject picker (the one real remaining gap)**
- Screen: `apps/mobile/src/screens/Billing.tsx` (parent role).
- Missing capability: view/change the learner's included Pro subjects —
  `api.getLearnerSubjects` read (selectedSubjects / eligibleSubjects /
  remainingSelections) + the server-authoritative two-subject selection write.
- Web reference: `apps/web/src/components/parent/LearnerPlanManager.tsx:33` and
  the subject-picker UI below it (reachable at `/parent/billing/upgrade`).
- Suggested approach: once a checkout learner is selected on Billing, render
  selected/eligible subject chips with `remainingSelections` enforcement,
  mirroring the web picker; needs new `mobile.pages.billing` catalog keys in all
  10 locales (i18n change — out of scope for the parity triage).
- Tracked as baseline entry `api_drift:web-only:Billing:api.getLearnerSubjects`
  (classification `backlogged-gap`); delete it when this ships.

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
