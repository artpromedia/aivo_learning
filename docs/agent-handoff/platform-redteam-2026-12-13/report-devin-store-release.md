# Devin Store-Release Report (D19)

Branch: `integration/platform-redteam-2026-12-13`
As-of date for claims check: `2026-12-14`

## 1. Items Completed

| Item | Status | Commit | Tests |
|---|---|---|---|
| **M2 — Canonical-state check & exclusive restore** | Done | `dac8dd89f` | `staging-fixture-controller.test.mjs` **308/308 PASS**; `d19-m2-shared-canonical-and-restore.test.mjs` **1/1 PASS** (exit-1 failure + real timeout) |
| **R4 — Claims check for listing & Gate S1 captions** | Done | `d09657046` + *(this commit)* | `scripts/ci/__tests__/verify-store-claims.test.mjs` **3/3 PASS**; `node scripts/ci/verify-store-claims.mjs --as-of 2026-12-14` checks all 26 entries (11 listing lines + 15 Gate S1 captions across `app_store` & `play_store` + Play feature graphic), flags 24 owner/product claims blockers and **0 Focus claims** |
| **I3 — Deterministic store fixture data** | Done (after Gate S1) | `b89bfa7c3` | `scripts/__tests__/d19-i3-store-capture-fixtures.test.mjs` **3/3 PASS** against real Postgres (`aivo_devin_test`), including production-refusal tests and double-run idempotency snapshot equality |

### M2 Notes
- Shared reader preflights in `scripts/ops/staging-fixture-controller-core.mts` refuse non-canonical `parent.language-preferences` by name (`domain=parent.language-preferences field=uiLocale expected=en found=<value>`), make zero writes, and immediately release the shared lease so a writer can restore it.
- `apps/mobile/scripts/run-maestro-flows.mjs` wraps the flow loop in `try/finally` so exclusive gate `release` (restore-on-release) always runs on flow failure, timeout, budget exhaustion, or unexpected error.

### I3 Notes (Tenant Choice & Determinism)
- **Script:** `scripts/ops/seed-store-capture-fixtures.mts` (tests: `scripts/__tests__/d19-i3-store-capture-fixtures.test.mjs`).
- **Tenant choice:** Dedicated non-production family tenant (`settings.seedKey = "store-capture-fixtures"`, separate from `app-store-review`), reusing the exact argon2id credential, Premium entitlement, and parent-invited care-team grant model from `scripts/ops/provision-review-accounts.mts`. Keeping store-capture fixtures separate from Apple/Google reviewer accounts guarantees capture seeding never touches production review accounts and reviewer sessions never drift screenshot state.
- **Production guard:** `assertNotProduction` hard-refuses by name (`REFUSING_PRODUCTION_SEED`) on `NODE_ENV`/`APP_ENV`/`AIVO_ENV`/`ENVIRONMENT`/`VERCEL_ENV` = `prod`/`production` or production `DATABASE_URL` host/db before opening any transaction.
- **Deterministic data (relative to `CAPTURE_DATE`, default `2026-12-14`):**
  - **People (fixture-only names, no real child's name or photo):** parent `Samira Rivera`, teacher `Elena Brooks`, therapist `Omar Farooq` (`therapist.clinical_full` grant), caregiver `Jordan Rivera`, and two learners: `Maya Rivera` (`en`) and `نادية حداد` (`ar`).
  - **Learning:** 2 completed recent-win lessons (`90%`, `85%`), 1 in-progress Cloud Coach lesson in English, 1 in-progress Cloud Coach lesson in Arabic (`تعلّم الكسور مع المدرّب السحابي`), active IEP with 3 goals (`mathematics`, `reading_comprehension`, `executive_function`) and 3 work-sample observations, 1 Homework Help problem (`SUPPORTED` mode with step-by-step hints), 2 badges, and a 5-day streak.
  - **Accessibility:** `readAloud: true`, `reducedMotion: true`, `lowStimulation: true` (`baseline_read_aloud = 'always'`).

---

## 2. R4 Store Claims Map (`apps/mobile/store/store-claims-map.json`, schemaVersion 2)

Every Gate S1 US English caption (`AppStore-Phone.html` / `AppStore-Tablet.html`, `PlayStore-Phone.html`, and Play 1024×500 feature graphic) and every `LISTING.md` claim line is mapped below as of `2026-12-14`. Slot 08 (`virtual-brain-governance`, `nextReviewAt: 2026-11-15`) is held off the upload set until reviewed. Arabic proof (`ar/iphone/`) stays outside the US upload set.

| Entry ID | Surface | Source | Claim ID | Status | Has Store Surface? | `nextReviewAt` | Upload Verdict (`2026-12-14`) |
|---|---|---|---|---|---|---|---|
| `appstore-listing-tutors` | `app_store` | `appstore/LISTING.md` | `tutor-count` | `verified` | Yes | `2027-02-15` | **PASS** (pending D15 #14 rewording) |
| `playstore-listing-tutors` | `play_store` | `playstore/LISTING.md` | `tutor-count` | `verified` | Yes | `2027-02-15` | **PASS** (pending D15 #14 rewording) |
| `appstore-listing-pricing-trial` | `app_store` | `appstore/LISTING.md` | `pricing-trial` | `verified` | Yes | `2027-02-22` | **PASS** |
| `appstore-caption-01-lesson` | `app_store` | `AppStore-Phone.html` | `tutor-count` | `verified` | Yes | `2027-02-15` | **PASS** |
| `playstore-caption-01-lesson` | `play_store` | `PlayStore-Phone.html` | `tutor-count` | `verified` | Yes | `2027-02-15` | **PASS** |
| `appstore-caption-06-homework` | `app_store` | `AppStore-Phone.html` | `tutor-count` | `verified` | Yes | `2027-02-15` | **PASS** |
| `playstore-caption-06-homework` | `play_store` | `PlayStore-Phone.html` | `tutor-count` | `verified` | Yes | `2027-02-15` | **PASS** |
| `playstore-feature-graphic` | `play_store` | `PlayStore-Phone.html` | `tutor-count` | `verified` | Yes | `2027-02-15` | **PASS** |
| `appstore-listing-privacy-no-emotion` | `app_store` | `appstore/LISTING.md` | `no-emotion-inference` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `playstore-listing-privacy-no-emotion` | `play_store` | `playstore/LISTING.md` | `no-emotion-inference` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `appstore-listing-privacy-no-training` | `app_store` | `appstore/LISTING.md` | `no-third-party-model-training` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `playstore-listing-privacy-no-training` | `play_store` | `playstore/LISTING.md` | `no-third-party-model-training` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `appstore-listing-coppa-family-controls` | `app_store` | `appstore/LISTING.md` | `coppa-practices` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `playstore-listing-coppa-family-controls` | `play_store` | `playstore/LISTING.md` | `coppa-practices` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `appstore-listing-accessibility` | `app_store` | `appstore/LISTING.md` | `wcag-target` | `verified` | **No** | `2026-11-15` | **BLOCKED (surface + past review)** |
| `appstore-caption-03-accessibility` | `app_store` | `AppStore-Phone.html` | `wcag-target` | `verified` | **No** | `2026-11-15` | **BLOCKED (surface + past review)** |
| `playstore-caption-03-accessibility` | `play_store` | `PlayStore-Phone.html` | `wcag-target` | `verified` | **No** | `2026-11-15` | **BLOCKED (surface + past review)** |
| `appstore-listing-care-team` | `app_store` | `appstore/LISTING.md` | `rbac` | `verified` | **No** | `2026-11-15` | **BLOCKED (surface + past review)** |
| `appstore-caption-05-care-team` | `app_store` | `AppStore-Phone.html` | `rbac` | `verified` | **No** | `2026-11-15` | **BLOCKED (surface + past review)** |
| `playstore-caption-05-care-team` | `play_store` | `PlayStore-Phone.html` | `rbac` | `verified` | **No** | `2026-11-15` | **BLOCKED (surface + past review)** |
| `appstore-caption-02-progress` | `app_store` | `AppStore-Phone.html` | *unmapped* | — | — | — | **BLOCKED (needs registry record)** |
| `playstore-caption-02-progress` | `play_store` | `PlayStore-Phone.html` | *unmapped* | — | — | — | **BLOCKED (needs registry record)** |
| `appstore-caption-04-iep-goals` | `app_store` | `AppStore-Phone.html` | *unmapped* | — | — | — | **BLOCKED (needs registry record)** |
| `playstore-caption-04-iep-goals` | `play_store` | `PlayStore-Phone.html` | *unmapped* | — | — | — | **BLOCKED (needs registry record)** |
| `appstore-caption-07-motivation` | `app_store` | `AppStore-Phone.html` | *unmapped* | — | — | — | **BLOCKED (needs registry record)** |
| `playstore-caption-07-motivation` | `play_store` | `PlayStore-Phone.html` | *unmapped* | — | — | — | **BLOCKED (needs registry record)** |

---

## 3. Drafted `tutor-count` Wording for Product Approval (D15 Answer 14)

> **Not marked verified.** Do not apply to `packages/public-claims-registry/src/records.json` until product/owner signs off.

- **Proposed `publicText`:**
  > One Aivo Cloud Coach guides every lesson, backed by 14 subject tutors covering 16 subjects (including math, reading, writing, science, coding, executive function, and life skills).
- **Proposed `localizedText.en`:**
  - `"One Aivo Cloud Coach backed by 14 subject tutors across 16 subjects"`
  - `"14 subject tutors working behind the Aivo Cloud Coach"`
  - `"Subject help across 16 subjects behind one Aivo Cloud Coach"`
- **Proposed App Store / Play Store listing bullet:**
  > - Learn with the Aivo Cloud Coach, backed by 14 subject tutors covering math, reading, writing, science, coding, life skills, and more.
- **Proposed Play Store short description (78 chars, <=80 max):**
  > One Aivo Cloud Coach backed by 14 subject tutors and calm, adaptive lessons.

---

## 4. Owner / Product Sign-Offs Required Before Final Export & Upload

Per `prompt-devin.md` ("The owner: claim approvals"), Devin did not self-verify any record. To make `node scripts/ci/verify-store-claims.mjs` and `npm run export:store` exit 0:
1. **Renew overdue `nextReviewAt` (`2026-11-15`)** on `coppa-practices`, `no-third-party-model-training`, `no-emotion-inference`, `wcag-target`, and `rbac` (and `virtual-brain-governance` only if slot 08 is ever restored).
2. **Add `app_store` and `play_store` to `surfaces`** on `wcag-target` and `rbac`.
3. **Approve 3 new verified store-surface records** (or map to existing approved records) for Gate S1 captions 02 (`family-progress`), 04 (`iep-goal-evidence`), and 07 (`learner-motivation`).
4. **Approve drafted `tutor-count` wording** (section 3 above) for D15 answer 14.
