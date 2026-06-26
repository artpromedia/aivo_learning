# Platform-Wide Internationalization Audit

_Source of truth for AIVO Learning's i18n state, the canonical locale contract, and the path
to zero-gap localization. Machine-readable companions live beside this file:
`platform-i18n-matrix.json` (app × locale coverage), `runtime-fallback-report.json`
(English-fallback projection), `translation-glossary.json` (terminology)._

> Regenerate the matrix and fallback report at any time with `pnpm i18n:audit`.

---

## 1. Executive summary

AIVO ships **ten** customer-facing locales — `en, es, fr, de, pt, zh, ja, ko, ar, hi` — across
web, help center, mobile, and backend-rendered channels. The web app already had a mature
pipeline (next-intl + Crowdin + a Claude machine-translation backfill, ICU- and
glossary-validated, with deep-merge English fallback). The gaps were **structural and
backend/mobile**, not "no i18n at all":

| Problem (before) | Status now |
|---|---|
| **8 duplicate locale registries** (web runtime, web build tooling, help-center, i18n-svc, stage-runtime TTS, brain language map, Python ai-svc, glossary) drifting independently | **Unified** under one canonical package `@aivo/i18n-contract`; all TS consumers re-sourced from it |
| `zh` ambiguous (Simplified vs Traditional) | **Resolved**: `zh` = **Simplified Chinese** (`zh-Hans` / `zh-CN`); `zh-TW`/`zh-Hant`/`pt-PT`/`es-MX`/… normalize explicitly, never collapse silently |
| **Mobile was English-only** — `i18n.tsx` hard-imported `en.json`, no device detection, no RTL | **Locale-aware**: loads all 10 catalogs with per-key English fallback, detects the device language, persists the choice, mirrors RTL via `I18nManager` |
| Server-side maps (`i18n-svc`) silently **seeded from English** for 8 locales | **Tracked + honestly labelled**; the audit gate counts the backlog and blocks regressions |
| `pnpm i18n:audit` referenced but **did not exist**; coverage gates inspected only a subset and ignored most apps/services | **Built**: `scripts/i18n-audit.mjs` scans every catalog + server map, emits the matrix, and is wired into the release gate with a ratchet |
| No canonical **language-context model** (UI vs instructional vs target vs notification locale) | **Defined** in the contract (`UserLanguagePreferences`, `LearnerLanguageContext`, `OrganizationLanguagePolicy`, `LANGUAGE_CONTEXTS`) |

**What remains** is the irreducibly human work this initiative cannot finish in code: completing
and **reviewing** translations for the ~35k English-fallback keys, draining the English-seeded
server maps, finishing the help-center catalogs, and psychometric/linguistic validation of
translated **assessment** items. Those are tracked, gated, and ratcheted — see §6 and the
certification report.

---

## 2. Canonical locale registry — `@aivo/i18n-contract`

The new package `packages/i18n-contract` is the single source of truth. The `index` entry is
**zero-dependency** (safe for React Native and lean Node services); `./format` adds Intl
formatting; `./schema` adds Zod; `locales.json` mirrors the registry for non-TypeScript
consumers (the Python `ai-svc`).

It owns: the `SupportedLocale` union + `LocaleDefinition` registry · locale validation · native
names · writing direction + RTL set · fallback hierarchy · BCP-47 normalization · cookie/storage
keys + the resolution-precedence helper · `Accept-Language` negotiation · the namespace
manifest · the approved non-translatable terminology (glossary) · the distinct language-context
types · and shared formatting contracts.

| id | native | English | dir | date/number | plural | status |
|----|--------|---------|-----|-------------|--------|--------|
| en | English | English | ltr | en-US | en | active |
| es | Español | Spanish | ltr | es-ES | es | active |
| fr | Français | French | ltr | fr-FR | fr | active |
| de | Deutsch | German | ltr | de-DE | de | active |
| pt | Português | Portuguese | ltr | pt-BR | pt | active |
| zh | 中文 | Chinese (Simplified) | ltr | zh-CN | zh | active |
| ja | 日本語 | Japanese | ltr | ja-JP | ja | active |
| ko | 한국어 | Korean | ltr | ko-KR | ko | active |
| ar | العربية | Arabic | **rtl** | ar | ar | active |
| hi | हिन्दी | Hindi | ltr | hi-IN | hi | active |

`defaultTimeZone` is intentionally unset on every locale: **time zone is a user/org property,
not a language property** (a Spanish speaker may be in Madrid, Mexico City, or Manila). Apps
resolve time zone from the user/org, never from the UI locale.

### Consumers re-sourced from the contract

- `apps/web/src/i18n/config.ts` — runtime locale config (next-intl)
- `apps/web/scripts/i18n/config.ts` — machine-translation tooling
- `apps/web/scripts/i18n/glossary.ts` — do-not-translate gate (now re-exports the contract)
- `apps/web/src/server/brain/language.ts` — tutor response-language names
- `apps/help-center/src/i18n/config.ts` — help center
- `apps/mobile/src/i18n.tsx` + `App.tsx` — mobile shim (via the proven alias pattern)
- `packages/stage-runtime/src/useTTS.ts` — TTS voice BCP-47 tags
- `services/i18n-svc/src/routes/translations.ts` — backend translation API
- `packages/i18n-contract/locales.json` — mirror consumed by `services/ai-svc` (Python)

---

## 3. Surface inventory & coverage matrix

The complete app × locale matrix is generated to **`platform-i18n-matrix.json`**. Headline
figures (from the latest `pnpm i18n:audit`):

| Surface | Source keys | Locales shipped | State |
|---|---|---|---|
| `apps/web` (learner, parent, teacher, therapist, caregiver, admin, marketing, billing, auth, IEP, brain, …) | 5,607 leaf keys | 10 (all) | **partially localized** — every locale present, partial translation, English deep-merge fallback for the rest |
| `apps/help-center` | 170 leaf keys | **2** (en, es) | **partially localized** — 8 catalogs not yet authored; English fallback during migration |
| `services/i18n-svc` (shared/backend-rendered strings) | — | 10 maps; **2 real** (en, es) | **8 English-seeded** (`fr de pt zh ja ko ar hi` = `{...en}`) |
| `apps/mobile` | reuses web catalogs | 10 (capability) | **newly locale-aware** — device-detected + RTL; pending device QA |

Classification per app × locale is recorded in the matrix as one of: _fully localized ·
partially localized · keyed but untranslated · missing locale handling · english_seeded ·
invalid json_.

---

## 4. Hardcoded-string & duplicate-registry report

The headline structural defect — **eight duplicate locale registries** — is resolved (§2). The
exhaustive list of the literals that were unified (file + line) is preserved in the audit
working notes; each now derives from `@aivo/i18n-contract`. No new locale array may be
introduced: reviewers should reject any new `["en","es",…]` literal in favour of importing the
contract.

A full AST-aware hardcoded-**copy** sweep (JSX/TSX/RN text nodes, `aria-label`, server
exceptions, email/push templates, Python API strings) across every app/service is the remaining
extraction work catalogued in the roadmap (§7, Phase 2). The web app's existing extractor is
the seed; broadening it platform-wide is tracked.

---

## 5. Runtime English-fallback report

`runtime-fallback-report.json` projects, per app × locale, how many keys render in English today
(`fallbackKeys = missing + empty + English-identical`). Current totals across all surfaces:

- **35,052** keys fall back to English (missing in the target catalog → deep-merge to source)
- **1,360** values are copied verbatim from English ("keyed but untranslated")
- **9** empty values
- **8** English-seeded server maps

These are **defects to drive to zero** on certified journeys — not an accepted steady state. The
audit's ratchet (`scripts/i18n-audit-baseline.json`) prevents the number from rising; `pnpm
i18n:untranslated:strict` enforces zero for certification.

> Note: "missing" counts every leaf, including TMS-owned JSON **array** values (resource lists,
> weekday names) that Crowdin replaces wholesale and that the machine pass deliberately skips —
> so the raw number overstates the UI-string gap. The matrix separates the counts per surface.

---

## 6. CI gates & the ratchet

`scripts/i18n-audit.mjs` (root `pnpm i18n:audit`, wired into `pnpm release:gate`) classifies:

- **P0** — invalid JSON in a catalog (build-breaking).
- **P1** — ICU placeholder mismatch · any **regression** beyond the committed baseline · (under
  `--strict`) the entire remaining backlog.
- **P2** — the absolute untranslated/English-seeded/missing-catalog backlog (tracked,
  non-blocking by default so the gate can ship today without turning CI red).

This is the brief's sanctioned **ratchet**: the backlog may only shrink. After any legitimate
reduction, run `pnpm i18n:audit:update-baseline`. The final certification target is
`pnpm i18n:untranslated:strict` passing (zero P1).

Command surface: `i18n:audit · i18n:inventory · i18n:keys:check · i18n:untranslated:strict ·
i18n:audit:strict · i18n:audit:update-baseline · i18n:contract:test · i18n:all`.

---

## 7. Roadmap (remaining, by phase)

- **Phase 2 — extraction:** broaden the AST hardcoded-copy sweep to every app/service/template
  (emails, push, PDF, Python APIs); replace concatenation with ICU.
- **Phase 3 — translation + review:** drain the 35k fallback backlog and the 8 English-seeded
  server maps; finish the 8 help-center catalogs; **human review** of the sensitive classes
  (privacy, consent, billing, legal, safety, assessment, disability/SPED/IEP, security).
- **Phase 4 — dynamic content:** locale-snapshotted outbound email/SMS/push/PDF; AI/tutor
  language provenance enforcement (`LanguageProvenance` in the contract).
- **Phase 5 — RTL & formatting:** complete Arabic mobile QA; replace physical CSS with logical
  properties in audited components; add pseudo-locales (`en-XA`, `ar-XB`) as QA-only.
- **Phase 6 — assessment validity:** translated scored items reviewed and, where needed,
  re-calibrated — never auto-translate a calibrated item and assume equivalence.
- **Phase 7 — certification:** `pnpm i18n:untranslated:strict` green; visual/a11y/notification/
  AI-language tests across all ten locales; remove temporary ratchets.

See `i18n-release-certification.md` for the annotated Definition-of-Done checklist.
