# i18n Release Certification — Status Report

_This is an honest interim certification: it states what this engineering initiative completed,
what is gated/ratcheted, and what is genuinely outstanding (the human-review and content-volume
work no code change can finish). It is **not** a "zero-gap" sign-off — see the annotated
Definition of Done below._

Generated alongside `pnpm i18n:audit`. Re-run that command to refresh the matrix/fallback data
this report references.

## Verification performed (green)

| Check | Result |
|---|---|
| `@aivo/i18n-contract` unit tests (registry, validation, BCP-47 normalization, negotiation, precedence, glossary, formatting, `locales.json` parity) | ✅ 54 passing |
| `apps/web` `scripts/i18n` tests (config parity, glossary, validate, catalog, ICU) | ✅ 40 passing |
| `apps/web` typecheck | ✅ clean |
| `apps/help-center` typecheck | ✅ clean |
| `services/i18n-svc` build (tsc) | ✅ clean |
| `packages/stage-runtime` build (tsc, via install `prepare`) | ✅ clean |
| `apps/mobile` typecheck — **i18n files** (`i18n.tsx`, `App.tsx`) | ✅ no new errors (5 pre-existing `theme.ts`/`AccessHub.tsx` errors exist on the base branch, unrelated to i18n) |
| `pnpm i18n:audit` (default) | ✅ PASS — backlog reported as P2, gate green |
| `pnpm i18n:untranslated:strict` | 🔴 FAIL by design — 44 P1 findings = the path to zero |

## Definition of Done — annotated

| DoD item | State |
|---|---|
| Every production app uses the canonical locale registry | ✅ all TS consumers re-sourced; Python ai-svc consumes `locales.json` (mirror, parity-tested) |
| All ten locales available on every applicable app | ⚠️ web ✅ (10) · mobile ✅ (capability) · **help-center 2/10** (migration); i18n-svc 10 maps but 8 en-seeded |
| Every visible production string uses the translation system | ⚠️ web/mobile keyed; platform-wide AST hardcoded-**copy** sweep still owed (roadmap Phase 2) |
| Every supported locale has a reviewed translation for every key | ❌ ~35k English-fallback keys + 1,360 English-identical remain; **human review** outstanding |
| Missing keys = 0 / Orphan = 0 / Unapproved English-identical = 0 / Hardcoded = 0 | ❌ tracked + ratcheted to zero; `i18n:untranslated:strict` enforces |
| Runtime English fallback = 0 on certified journeys | ❌ measured (`runtime-fallback-report.json`); ratchet prevents regression |
| Admin (platform/district/school/SPED) fully translated | ⚠️ keyed in the web catalog; translation/review owed |
| Learner/parent/caregiver/teacher/therapist web **and mobile** translated | ⚠️ web keyed; mobile now locale-aware; translation/review owed |
| Marketing & Help Center fully translated | ⚠️ marketing keyed; **help-center 8 catalogs owed** |
| Emails/push/SMS/PDF/reports/receipts/support fully translated | ❌ `i18n-svc` 8 maps English-seeded; locale-snapshotted outbound pipeline owed (Phase 4) |
| All 14 tutors localized in the correct **language context** | ⚠️ contract models it (`LearnerLanguageContext`, `LanguageProvenance`); enforcement + content review owed |
| Parent and learner language preferences can differ safely | ✅ modeled and documented (`language-contexts.md`); never overwrite original free text |
| Assessment translations preserve the construct | ❌ requires linguistic validation + re-calibration (Phase 6) — **must not** auto-translate calibrated items |
| Arabic fully RTL on web and mobile | ⚠️ direction wired from the contract; logical-CSS sweep + mobile device QA owed (`rtl-audit.md`) |
| Dates/numbers/prices/currencies/durations/lists/time zones locale-aware | ✅ contract `./format` (Intl) is the approved path; migrating remaining manual formatting is tracked |
| Locale persists across devices/sessions/role switches/invitations | ✅ web cookie + precedence; mobile SecureStore + device detect; canonical keys in the contract |
| No mixed-language screens | ❌ a consequence of the fallback backlog; converges to zero with translation completion |
| Sensitive legal/billing/privacy/assessment/disability translations human-reviewed | ❌ review queue defined (`translation-glossary.json` flags `humanReviewRequired`); not yet executed |
| Strict gates pass with zero unresolved P0/P1/completeness defects | ❌ `i18n:untranslated:strict` is the gate; currently red by design |

## Honest bottom line

The **structural foundation is done and verified**: one canonical contract, eight registries
unified, `zh` disambiguated, mobile made locale-aware + RTL-capable, a real platform-wide audit
with a regression-blocking ratchet, and the full deliverable doc set. The **content and review**
work — completing/reviewing ~35k translations, draining the English-seeded server maps, finishing
help-center, and psychometrically validating translated assessments — is scoped, gated, and
ratcheted, but is human work that remains. This certifies the platform is **ready to drive to
zero**, not that it is at zero.
