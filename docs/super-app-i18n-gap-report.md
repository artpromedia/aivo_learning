---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# Super-App i18n Gap Report

Scope: parent, teacher, caregiver, therapist, and learner sub-apps in `apps/web`
(plus the shared shell surfaces they use). Locales: `en, es, fr, de, pt, hi, ar, ja, ko, zh`
(catalogs in `apps/web/messages/*.json`). Gate: `node scripts/i18n-audit.mjs` (strict
variant enforced in CI via the release gate).

## Current status

- **Missing keys: 0** in every locale (audit output: "0 missing, 0 empty" per locale).
- **English-identical backlog** (baseline-accepted cognates/brand terms — tracked,
  non-blocking; ratchet baseline updated after this pass's net reductions): es 273,
  fr 394, de 344, pt 277, zh 256, ja 265, ko 259, ar 204, hi 260 (aggregate P2s; see
  `docs/i18n/platform-i18n-matrix.json` for the machine-readable matrix). The only new
  EN-identical value is the French ICU plural for "questions" (a true cognate), paid
  for by removing the dead `emergencyValue` key, so fr held exactly at baseline.
- RTL: `ar` catalog complete; layout uses logical properties in the shared shell.
- Locale switching: `LanguageSwitcher` persists via the `aivo_locale` cookie and is now
  the REAL control on the parent settings profile panel (the previous fabricated
  language/timezone "saved values" display was removed).

## Gaps found by this audit and fixed

| Surface | Gap | Fix |
|---|---|---|
| Therapist sidebar | 3 nav items rendered raw key paths (`therapist.nav.caseload/notes/access` missing in every locale) | Keys added to all 10 catalogs |
| Teacher home / reports KPIs | Backend KPI labels interpolated into `t()` → raw key paths (`teacher.home.kpis.Students`) | Shared `kpiLabel` mapping (`src/lib/kpi-i18n.ts`) + new keys (`onIep`, `activeToday`, `reports`, `studentsCovered`, …) in 10 locales; unknown labels degrade to readable text, never key paths |
| Therapist home KPIs | Same class (`Caseload`, `Active goals`, `Sessions today`, `Sessions (30d)`) | Same mapping + keys in 10 locales |
| Therapist notes page | Entire page hardcoded English | New `therapist.notes.*` namespace (11 keys × 10 locales) |
| Caregiver views (progress/assignments/goals/sessions/reports/notifications) | Hardcoded `"Retry"`, `"Get help"`, `"…"` loading label, `"your learner"`, `"the parent"`, notification hint | Common catalog keys + `useScopeNames()` (real names); `caregiver.notifications.managedByParent`, `common.theParent` added ×10 |
| Caregiver settings | Hardcoded field labels/values (`"Email"`, `"Not configured"`, relationship/caring-for copy) | `caregiver.settings.{emailLabel,notConfigured,relationshipManaged,caringForManaged}` ×10 |
| Caregiver/therapist messages | Subtitle hardcoded the fictional learner "Liam" | Role-generic translated subtitles (`caregiver.messages.subtitle`, `therapist.messages.subtitle`) ×10 |
| Teacher invite modal | `"Parent name"` label + `"Jane Doe"` placeholder hardcoded; learner field hidden instead of explained | `teacher.invite.{parentName,parentNamePlaceholder,noStudents}` ×10 |
| Teacher attention flags | Backend English tag/note rendered raw | Stable `flag.kind` translated client-side (`teacher.home.flags.*`) ×10, English fallback for unknown kinds |
| Parent home IEP card | New degraded state needed copy | `parent.home.iepUnavailableBody` ×10 |
| Parent learner profile | Fabricated i18n VALUES presented as data (`personaBody` behavioral claims, `well.*` achievements, `growthBody` "Reading is {name}'s strongest gain") | Values replaced with truthful, parameterized copy (`{subject}/{pct}/{delta}`), fabricated keys removed ×10 |
| Learner home | `progressBody` fabricated "2 more steps…", `nextStepTitle` always "Continue Reading Quest" | Honest generic copy ×10 |
| Parent settings/security/billing | New states needed copy | `parent.settings.billing.noInvoices`, `security.sessionLabel`, `security.noSessions` ×10 |
| Parent reports plain-language | New real-data section copy | `parent.reports.plain*` (7 keys) ×10 |
| Brain profile page | `"Your learner"` fallback hardcoded; canned `personaBody` | `common.aLearner`; truthful provenance copy + `adjustPlaceholder` ×10 |
| MFA sign-in challenge (new surface) | New challenge step needed full copy incl. plural lockout/attempts errors | `auth.mfa.*` (21 keys: title, method subtitles, labels, resend states, recovery toggle, 8 error strings) ×10, real translations |
| Passkey (WebAuthn) ceremony | New passkey flow on the challenge form | 7 more `auth.mfa.*` keys (webauthn subtitle, passkey button/busy/toggle, cancelled/failed/no-credential errors) ×10, real translations (llave de acceso / clé d'accès / Passkey / chave de acesso / पासकी / مفتاح المرور / パスキー / 패스키 / 通行密钥) |
| Learner quizzes (new surface) | New kid-facing list page + home quick-link | `learner.quizzes.*` (12 keys incl. ICU plurals) ×10, real translations |
| Parent settings family panel | Fabricated PII value `emergencyValue` ("Michael Hamilton · (555) 987-6543") shipped in every catalog, unreferenced in code | Key deleted from all 10 catalogs |
| Mobile caregiver/care-team/resources | Fictional "Liam"/"Sarah" shown to real users | Real names with `common.aLearner`/`common.theParent` fallbacks via the mobile i18n shim |

## Known remaining hardcoded-English surfaces (documented, lower priority)

Fully or largely hardcoded pages (P2 — need namespaces; pre-existing, baselined by the
strict gate):

- Teacher quizzes list + builder (`teacher.quizzes.*` namespace missing) and the learner
  take-quiz surface (`/quiz/[id]`) — error/loading states now use `common.*` keys. The
  NEW learner quiz list (`/learner/quizzes`) is fully keyed (`learner.quizzes.*` ×10);
  the teacher post-publish share card and syllabus page additions follow this page
  family's existing hardcoded-English-with-pending-key-comment convention
  (`teacher.quizzes.share*`, `teacher.syllabus.*` pending keys documented in-code).
- Learner-provisioning wizard (`components/provision/ProvisionLearnerWizard.tsx`) and its
  teacher page wrapper.
- Parent `LearnerPlanManager` (upgrade-request deep-link destination) and the billing
  success/upgrade pages (server components without `getTranslations`).
- Therapist caseload page (`therapist.caseload` namespace missing); therapist access page
  headings/labels partially keyed.

Partial leftovers (P3): parent settings password/2FA modal validation strings and
security metadata labels; tutor-surface input placeholders/SR labels; teacher
assignments/calendar/messages/students stray literals; teacher/therapist settings
label fragments; upgrade landing heading.

Other notes:

- Mobile app (`apps/mobile`): intentionally English-first; strings are hardcoded per its
  design. Web-parity of the API-level fixes is inherited automatically (it re-exports
  `apps/web/src/lib/api`).
- The `global-error.tsx` boundary is intentionally static English (it renders when the
  i18n provider itself may have failed) — mirrors `common.states.errorTitle/errorBody`.
- New learner-surface strings added by this work (homework session, stage gates, rewards
  empty states) use `t.has()` fallbacks AND have catalog entries in all 10 locales.

## Verification

- `node scripts/i18n-audit.mjs` → PASS, 0 missing / 0 empty across all 10 locales.
- Release gate (`node scripts/run-all-audits.mjs`) → i18n gate PASS (11 P2 aggregate
  backlog findings only).
- Every key added by this work was added to **all ten** locale files with real
  translations (no EN-seeding).
