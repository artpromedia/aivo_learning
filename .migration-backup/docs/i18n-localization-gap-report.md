# AIVO Platform — i18n / Localization Gap Report

> Sweep date: 2026-07-01 · Source of truth: `apps/web/messages/en.json` (next-intl, ICU MessageFormat) · Tooling: `node scripts/i18n-audit.mjs`, `docs/i18n/platform-i18n-matrix.json`

## Setup (as verified)

| Aspect | Finding |
|---|---|
| Framework | `next-intl` v3; ICU MessageFormat in flat-JSON values |
| Supported locales (10) | `en` (default/source), `es`, `fr`, `de`, `pt`, `zh`, `ja`, `ko`, `ar` (RTL), `hi` |
| Default / fallback | `en` is canonical (served unprefixed); other locales under `/<locale>`; `en/*` 308-redirects to unprefixed |
| Route localization | Edge middleware rewrites `/<locale>/*` → unprefixed and sets `x-aivo-locale` + `aivo_locale` cookie (`apps/web/src/middleware.ts`) |
| `lang` / `dir` | Set per locale in `apps/web/src/app/layout.tsx:51-53` (`lang={locale}`, `dir={dirForLocale(locale)}`) — **RTL handled for Arabic** |
| Translation pipeline | Crowdin (human-reviewed, authoritative) + additive Claude MT backfill (`apps/web/scripts/i18n-mt.ts`); `crowdin.yml` maps `zh-CN→zh`, `pt` etc. |
| Mobile | `apps/mobile` has its own messages; parity tracked by `mobile:parity` gate |
| Help center | `apps/help-center/messages/*` (near-complete; small EN-identical tail) |

## Headline result

`node scripts/i18n-audit.mjs` → **0 missing keys**, **9 empty**, **2,582 English-identical** values across `apps/web` locales; help-center has a small EN-identical tail. Keys are structurally complete in every locale; the gap is an **untranslated backlog** where the translated value equals English.

**Verdict (revised after deep inspection): Localization is stronger than the raw count suggests, but there are two real defects the key-based audit cannot see.**

- The **marketing/landing catalog is effectively complete in all 10 locales** (incl. `ar`/`zh`/`hi`). On close inspection, most "English-identical" marketing entries are **URLs (`/signup`), example emails (`you@email.com`), and one intentionally-empty pricing "per" field** — i.e. the `~2,582 EN-identical` backlog does **not** meaningfully degrade marketing pages. RTL (`dir` + logical CSS), per-locale fonts, the `LanguageSwitcher`, and SEO `hreflang`/`x-default` are all in place.
- **The real localization gaps are NOT keys** and so are invisible to `i18n-audit.mjs`: (a) **hardcoded English literals** in shared error/toast/learner-settings components (F-47 — ~106 `ErrorState` call sites + 8 parent toasts render English in every locale), and (b) a **locale-dependent routing bug** on the pricing page (F-46 — the CTA compares a *translated* price string to the English literal `"Custom"`, so the enterprise tier routes to `/signup` instead of `/contact` in non-English locales).

Net: **P2 overall** for the key backlog (P3 for polish locales), but **F-46/F-47 are the priority i18n items** — they ship visible English / broken links to non-English users regardless of catalog completeness.

## Per-locale untranslated backlog (`apps/web`, English-identical values)

| Locale | EN-identical | Empty | Notes |
|---|---|---|---|
| es | 278 | 1 | Spanish — largest launch locale; prioritize |
| fr | 401 | 1 | French — largest backlog |
| de | 348 | 1 | German |
| pt | 293 | 1 | Portuguese |
| ja | 267 | 1 | Japanese |
| hi | 267 | 1 | Hindi |
| ko | 262 | 1 | Korean |
| zh | 258 | 1 | Chinese |
| ar | 205 | 1 | Arabic (RTL) — verify layout mirroring too |
| **Total** | **2,582** | **9** | help-center: es 1, fr 2 (EN-identical) |

Marketing/landing namespace specifically: of ~1,965 marketing-ish keys, **~277 (es)** and **~267 (ar)** are still English-identical (~14%).

## Coverage assessment by surface

| Surface | Status | Notes |
|---|---|---|
| Landing / marketing | 🟠 ~86% | ~14% English-identical in es/ar; complete the tail before international launch |
| Auth pages | 🟠 | Uses `getTranslations`; verify EN-identical tail |
| Learner flow | 🟠 | Uses `useTranslations`; **any English-identical string here is ≥P1** |
| Parent / caregiver | 🟠 | Translated via `t()`; verify tail |
| Teacher / therapist | 🟠 | Translated via `t()`; verify tail |
| District / school / platform admin | 🟠 | Translated via `t()`; admin-flow English strings ≥P1 for non-English orgs |
| IEP wizard / LivingIEP | 🟠 | Strings via `useTranslations("iep")`; note IEP functionality itself is blocked (see gap report F-03/F-04) |
| Emails | ⚪ | Delivery delegated to comms-svc; verify templates are localized to the recipient's locale |
| Validation / toast / modal | ⚪ | Verify error/validation messages are localized, not hardcoded English |
| Charts / legends / aria-labels | ⚪ | Verify chart labels + aria-labels are translated |
| Dates / numbers / currency | 🟢 | `Intl`/`toLocaleDateString` used; verify currency per market |
| RTL (Arabic) | 🟢/⚪ | `dir=rtl` set from locale; verify component-level layout mirroring |

## Findings

- **I18N-1 (P2):** 2,582 English-identical values across `apps/web` locales — untranslated backlog. Prioritize learner/admin/IEP namespaces, then marketing. *Fix:* run the Crowdin/MT backfill to zero out EN-identical in core flows first.
- **I18N-2 (P3):** 9 empty translation values (one per locale) — will render blank rather than fall back to English in some paths. *Fix:* backfill or delete so the fallback resolves.
- **I18N-3 (P2, marketing):** ~14% of marketing strings English in es/ar → international marketing pages show mixed-language content. *Fix:* complete marketing namespace for launch locales.
- **I18N-4 (verify):** Email templates localization to recipient locale — confirm comms-svc renders per-locale templates.
- **I18N-5 (verify):** Validation/toast/error strings — confirm none are hardcoded English (grep components for literal English in `throw`/`toast`/`setError`).
- **I18N-6 (verify, Arabic RTL):** `dir=rtl` is set globally; confirm per-component mirroring (icon direction, chart axes, sidebars).
- **I18N-7 (P2 → gap report F-47):** Hardcoded English literals in shared components — `components/states/ErrorState.tsx:21-22` defaults (~106 call sites), 8 `toast("Something went wrong")` in parent `SettingsView`/`CalendarView`, and `LearnerSettingsClient` — render English in all locales. *Fix:* route through `useTranslations`; add an ESLint no-literal-JSX rule.
- **I18N-8 (P1 → gap report F-46):** Pricing CTA (`(marketing)/pricing/page.tsx:82`) branches on the translated price string vs the English literal `"Custom"`, so the enterprise tier links to `/signup` instead of `/contact` in non-English locales. *Fix:* branch on a stable tier key.
- **I18N-9 (P3):** Hardcoded English a11y labels (`LanguageSwitcher` `aria-label="Change language"`, `ContactForm` honeypot, `TutorSurfaceRenderer`).

## Acceptance criteria (per supported language) — status

| # | Criterion | Status |
|---|---|---|
| 1 | User can switch language | ✅ locale switcher + middleware |
| 2 | Landing page translated | 🟠 ~86% (es/ar tail) |
| 3 | Auth flow translated | 🟠 verify tail |
| 4 | Learner flow translated | 🟠 verify tail (≥P1 if any EN) |
| 5 | Parent/caregiver translated | 🟠 |
| 6 | Teacher/therapist translated | 🟠 |
| 7 | District/school/admin translated | 🟠 |
| 8 | IEP wizard translated | 🟠 (and functionally blocked) |
| 9 | Emails translated to known locale | ⚪ verify |
| 10 | No visible hardcoded English (except brand/approved terms) | 🟠 2,582 EN-identical remain |

## Recommendation

Localization does **not** block a single-locale (English) launch. For any non-English market, complete the EN-identical backlog for that locale's **core learner + admin + IEP** namespaces first (≥P1), then marketing (≥P2), and verify email/validation/chart/RTL specifics. Add a CI gate step `i18n:untranslated:strict` for launch locales so new EN-identical strings can't regress core flows.
