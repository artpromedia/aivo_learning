# Devin Store-Release Report (D19)

Branch: `integration/platform-redteam-2026-12-13`
As-of date for claims check: `2026-12-14`

## 1. Items Completed and Held

| Item | Status | Commit | Tests |
|---|---|---|---|
| **M2 — Canonical-state check & exclusive restore** | Done | `dac8dd89f` | `staging-fixture-controller.test.mjs` **308/308 PASS**; `d19-m2-shared-canonical-and-restore.test.mjs` **1/1 PASS** (failure + real timeout) |
| **R4 — Claims check for listing & captions** | Done | *(this commit)* | `scripts/ci/__tests__/verify-store-claims.test.mjs` **3/3 PASS**; `node scripts/ci/verify-store-claims.mjs --as-of 2026-12-14` flags 15 pre-upload review/surface blockers and 0 Focus claims |
| **I3 — Store fixture data** | Held (waiting on Gate S1) | — | Not started per instruction ("the store fixture data after Gate S1") |

### M2 Notes
- Shared reader preflights in `scripts/ops/staging-fixture-controller-core.mts` now refuse a non-canonical shared domain (`parent.language-preferences`) by name (`domain=parent.language-preferences field=uiLocale expected=en found=<value>`), do not mutate the domain under a reader lease, and immediately release the shared lease so a writer can restore it.
- `apps/mobile/scripts/run-maestro-flows.mjs` wraps the flow loop in `try/finally` so `gateCmd release` (which restores the domain canonical before releasing the exclusive lease) always executes on flow failure, timeout, budget exhaustion, or unexpected error.

---

## 2. R4 Store Claims Map (`apps/mobile/store/store-claims-map.json`)

Checked against `packages/public-claims-registry/src/records.json` as of `2026-12-14`.
*Note:* Codex's `design/samples/2026-12-store/` captions are not yet on the branch; existing store captions from `apps/mobile/store/appstore/AppStore-Phone.html` are mapped below and should be replaced/updated in `apps/mobile/store/store-claims-map.json` when Codex's Gate S1 samples land.

| Entry ID | Surface | Source | Claim ID | Status | Has Store Surface? | `nextReviewAt` | Upload Verdict (`2026-12-14`) |
|---|---|---|---|---|---|---|---|
| `appstore-listing-tutors` | `app_store` | `appstore/LISTING.md` | `tutor-count` | `verified` | Yes | `2027-02-15` | **PASS** (pending D15 #14 rewording approval) |
| `playstore-listing-tutors` | `play_store` | `playstore/LISTING.md` | `tutor-count` | `verified` | Yes | `2027-02-15` | **PASS** (pending D15 #14 rewording approval) |
| `caption-01-hero-tutors` | `app_store` | `AppStore-Phone.html` | `tutor-count` | `verified` | Yes | `2027-02-15` | **REWORD** ("14 AI tutors" -> D15 #14 draft below) |
| `appstore-listing-pricing-trial` | `app_store` | `appstore/LISTING.md` | `pricing-trial` | `verified` | Yes | `2027-02-22` | **PASS** |
| `appstore-listing-privacy-no-emotion` | `app_store` | `appstore/LISTING.md` | `no-emotion-inference` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `playstore-listing-privacy-no-emotion` | `play_store` | `playstore/LISTING.md` | `no-emotion-inference` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `appstore-listing-privacy-no-training` | `app_store` | `appstore/LISTING.md` | `no-third-party-model-training` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `playstore-listing-privacy-no-training` | `play_store` | `playstore/LISTING.md` | `no-third-party-model-training` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `appstore-listing-coppa-family-controls` | `app_store` | `appstore/LISTING.md` | `coppa-practices` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `playstore-listing-coppa-family-controls` | `play_store` | `playstore/LISTING.md` | `coppa-practices` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review)** |
| `caption-03-virtual-brain` | `app_store` | `AppStore-Phone.html` | `virtual-brain-governance` | `verified` | Yes | `2026-11-15` | **BLOCKED (past review — DROP caption unless reviewed first)** |
| `appstore-listing-accessibility` | `app_store` | `appstore/LISTING.md` | `wcag-target` | `verified` | **No** | `2026-11-15` | **BLOCKED (missing store surface + past review)** |
| `caption-04-accessibility` | `app_store` | `AppStore-Phone.html` | `wcag-target` | `verified` | **No** | `2026-11-15` | **BLOCKED (missing store surface + past review)** |
| `appstore-listing-care-team` | `app_store` | `appstore/LISTING.md` | `rbac` | `verified` | **No** | `2026-11-15` | **BLOCKED (missing store surface + past review)** |
| `caption-07-care-team` | `app_store` | `AppStore-Phone.html` | `rbac` | `verified` | **No** | `2026-11-15` | **BLOCKED (missing store surface + past review)** |

### Focus Claim Check (D17)
- **0 Focus claims** found in customer-facing sections of `apps/mobile/store/appstore/LISTING.md` and `apps/mobile/store/playstore/LISTING.md` (only internal compliance comments above `## App Information` note that Focus is excluded).
- `scripts/ci/verify-store-claims.mjs` fails immediately on any `Aivo Focus` / `Focus add-on` / `Focus subscription` / `Aivo Focus mode` phrase in customer listing copy or captions.

### `virtual-brain-governance` Check (R4 Item 3)
- `virtual-brain-governance` has `nextReviewAt: "2026-11-15"` — **past review** as of `2026-12-14`.
- Per R4, the Virtual Brain screenshot caption (`caption-03-virtual-brain`) **must be dropped unless `virtual-brain-governance` is reviewed and renewed first**.
- The other three store-surface privacy records (`coppa-practices`, `no-third-party-model-training`, `no-emotion-inference`) also have `nextReviewAt: "2026-11-15"` and need trust-and-compliance review before upload.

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

- **Proposed Hero screenshot caption (replacing `"14 AI tutors · adapts to every ability"`):**
  > **Headline:** A Cloud Coach that learns how your child learns
  > **Subcaption:** 14 subject tutors behind one calm coach · adapts to every learner

---

## 4. Not Proven / Open Blockers for Upload

1. **Five registry records are past `nextReviewAt: 2026-11-15`:** `virtual-brain-governance`, `coppa-practices`, `no-third-party-model-training`, `no-emotion-inference`, plus `wcag-target` and `rbac` (which also lack `app_store` / `play_store` in `surfaces`).
2. **Product approval required** on the drafted `tutor-count` wording above before updating `records.json` and `LISTING.md`.
3. **Codex Gate S1 captions** (`design/samples/2026-12-store/`) are not yet on the branch; once approved, add them to `apps/mobile/store/store-claims-map.json` and re-run `node scripts/ci/verify-store-claims.mjs`.
4. **I3 store fixture data** is intentionally held until Gate S1 passes.
