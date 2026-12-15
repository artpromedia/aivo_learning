# Antigravity Report — D15 One Product (CX2-1, Phase 0, Phase A)

## 1. Commits and SHAs

- **Starting base SHA on `integration/platform-redteam-2026-12-13`:** `1a2342fe9d24441882e82fce9f9b9dc7597ff24b`
- **Rebased cleanly onto remote integration head:** `a04e6dbc` (includes Codex's `design/samples/2026-12-one-product/` at `5735ec27` and Devin's Phase A docs)
- **Commits delivered in this wave (all with `Lane: antigravity`):**
  1. `c4921096` — `feat(mobile): register inter fonts before first paint and align splash canvas` (CX2-1 / AU-11 / MT-11)
  2. `0c9d898e` — `fix(mobile): preserve unsaved iep entries and link legacy plans to web` (D15 Phase 0 S9 / IA-9 / IA-10)
  3. `2d8ad4ae` — `fix(mobile): apply phase 0 role handoff, ai origin and count fixes` (D15 Phase 0 S1, S3, S6 mobile counterparts)
  4. `bfd13abb` — `docs(handoff): add d15 phase a interaction spec, mobile parity map and test plan` (D15 Phase A items 1–3)
  5. *(this commit)* — `docs(handoff): add antigravity d15 report for cx2-1, phase 0 and phase a` (D15 Phase A item 4 sample review + full wave report)

> No Phase B visual restyling or product code was written. Phase B remains closed until Gate A passes.

---

## 2. Work Items

### 2.1 CX2-1 — Native Inter Fonts & Launch Splash Alignment (`AU-11`, `MT-11`)

- **Status:** **Closed** (code, vendored assets, prebuild verifier, token audit gate, and hermetic unit tests; live device/EAS prebuild verification pending CI/device lane).
- **What changed:**
  - `apps/mobile/assets/fonts/Inter_400Regular.ttf` — added Inter 4.001 Regular TTF (116,036 bytes, decompressed from repo `packages/design-tokens/src/fonts/inter.woff2`, zero new runtime dependencies).
  - `apps/mobile/assets/fonts/Inter_700Bold.ttf` — added Inter 4.001 Bold TTF (116,460 bytes, decompressed from repo `packages/design-tokens/src/fonts/inter-bold.woff2`).
  - `apps/mobile/assets/fonts/Inter-OFL.txt` — copied SIL Open Font License from `packages/design-tokens/src/fonts/Inter-OFL.txt`.
  - `apps/mobile/app.json` — added `./assets/fonts/Inter_400Regular.ttf` and `./assets/fonts/Inter_700Bold.ttf` to `expo-font.fonts`; aligned `expo-splash-screen.backgroundColor` and `androidStatusBar.backgroundColor` from `#FBFAFE` to `#F9F8FE` (`NATIVE_TOKENS.color.launchCanvas`).
  - `apps/mobile/App.tsx` — added an early `React.useEffect` inside `App()` ahead of `LaunchCoordinator.onOpened` calling `loadFonts({ Inter_400Regular, Inter_700Bold })` so Inter is registered before first paint instead of falling back to the OS default face.
  - `apps/mobile/scripts/verify-launch-prebuild.py` — added `Inter_400Regular.ttf` and `Inter_700Bold.ttf` to the required embedded font set for iOS `UIAppFonts` and Android `assets/fonts`; updated splash canvas assertions from `(251, 250, 254)` / `#FBFAFE` to `(249, 248, 254)` / `#F9F8FE`.
  - `apps/mobile/scripts/audit-design-tokens.mjs` — replaced stale Nunito/Quicksand copy with current token wording and added blocking rule `unregistered-font-family` checking that every font family named in `NATIVE_TOKENS.font` and `NATIVE_TOKENS.fontWarm` exists on disk, is listed in `app.json` `expo-font.fonts`, and is registered via `loadFonts` in `App.tsx`.
  - `apps/mobile/src/__tests__/inter-font-cx2-1.test.ts` — added 5 hermetic tests verifying TTF SFNT headers + OFL license, `app.json` font embedding and `#F9F8FE` splash/status bar, `App.tsx` pre-`onOpened` font registration, `verify-launch-prebuild.py` checks, and `audit-design-tokens.mjs` font-registration audit.
- **Test proof (failed on base → passes with commits):**
  - On untouched base `1a2342fe`, `node --experimental-strip-types --test src/__tests__/inter-font-cx2-1.test.ts` failed **5 of 5** tests (missing TTFs, missing `app.json` entries & `#FBFAFE` mismatch, missing `App.tsx` registration, stale `verify-launch-prebuild.py`, missing `unregistered-font-family` check).
  - With commit `43e6d3ae`, passes **5 of 5** and `node apps/mobile/scripts/audit-design-tokens.mjs` passes with **0 findings**.
- **What could not be verified locally:**
  - Running `expo prebuild` + `python3 scripts/verify-launch-prebuild.py` against generated `ios/` and `android/` native projects, and visually confirming Inter glyph metrics and `#F9F8FE` launch transition on physical iOS/Android devices (no macOS/Xcode/Android SDK in this Linux VM).

---

### 2.2 D15 Phase 0 — S9 (`IA-9`, `IA-10`)

- **Status:** **Closed** (hermetically verified across rendered component tests and all 10 mobile locales).
- **What changed:**
  - `apps/mobile/src/screens/IepCreate.tsx` — added `retainUnsavedDraft(draft)` preserving `learnerId`, dates, eligibility, sign languages, `services`, `signers`, modification rows (`kind === "modification"`), and goals carrying `measure` or `standard`. On partial canonical save (`canonical.kind === "saved"` with `notSavedHere.length > 0`), no longer calls `clearLocalDraft()`; persists the retained entries + `pendingWebEntry` to `IEP_CREATE_DRAFT_KEY`, guards the mirror effect so it cannot clobber `pendingWebEntry`, renders `keptOnDeviceForWeb` alongside `iep-create-not-saved-here`, and adds `testID="iep-create-open-web"` opening `apiUrl(\`/learners/\${draft.learnerId}/iep\`)` via `WebBrowser.openBrowserAsync`. When `notSavedHere.length === 0`, clears the local draft as before.
  - `apps/mobile/src/components/mobile-foundation/CanonicalIepRoute.tsx` — when `code === "IEP_CANONICAL_NOT_ENABLED"`, renders `<MobileButton testID="canonical-open-web-iep" label={t("openPlanOnWeb")} />` opening `apiUrl(\`/parent/learners/\${learnerId}/iep\`)` for `audience === "family"` and `apiUrl(\`/learners/\${learnerId}/iep\`)` for staff alongside the plain `MobileState`.
  - `apps/mobile/src/messages/{en,es,fr,de,pt,ar,hi,ja,ko,zh}.json` — replaced `mobileFoundation.canonicalNotEnabled` jargon (`"Canonical IEP records are not enabled for this organization."` and localized equivalents) with plain-language `"This learning plan opens on the web for your organization."` (localized in all 10 locales), and appended `openPlanOnWeb`, `keptOnDeviceForWeb`, `roleNotSetUpTitle`, `roleNotSetUpBody`, `contactHelp`, and `aiProposalLabel` without reordering or reformatting existing keys.
  - `apps/mobile/src/__tests__/components/iep-canonical.test.tsx` — updated the 3 legacy-tenant assertions to expect the new plain web-opening copy and additionally assert `canonical-open-web-iep` is rendered (keeping all negative assertions intact).
  - `apps/mobile/src/__tests__/components/d15-phase0-s9.test.tsx` — added 5 hermetic tests covering IA-9 partial-save retention + web link, IA-9 full-save draft clearing, IA-10 family & staff web links, and 10-locale non-jargon verification.
- **Test proof (failed on base → passes with commits):**
  - On untouched base `1a2342fe`, `d15-phase0-s9.test.tsx` failed **4 of 5** tests (only the full-save `notSavedHere: []` clearing test passed; partial save wiped `aivo.iep.createDraft`, both family and staff `CanonicalIepRoute` rendered `"Canonical IEP records are not enabled for this organization."` without `canonical-open-web-iep`, and all 10 locales contained canonical jargon).
  - With commit `df4900bb`, `d15-phase0-s9.test.tsx` passes **5 of 5**, and existing `iep-vertical.test.tsx` + `iep-canonical.test.tsx` pass **30 of 30** (35/35 combined).
- **What could not be verified locally:**
  - Live handoff from mobile `WebBrowser.openBrowserAsync` into an authenticated staging web session (no staging calls permitted).

---

### 2.3 D15 Phase 0 — S1–S8 Mobile Counterpart Audit & Fixes

Per `prompt-antigravity.md`, every Phase 0 item S1–S8 was checked against `apps/mobile/src/**`:

| Item | Mobile Counterpart? | Action Taken |
| --- | --- | --- |
| **S1** (unsupported role loop / missing not-set-up screen) | **Yes** (`App.tsx:1125` + `WorkspaceHandoff.tsx`) | **Fixed:** Removed the `accountEntryEnabled()` gate in `App.tsx:1125` so unsupported roles always route to `WorkspaceHandoff` (never falling into `AdultApp`). Updated `WorkspaceHandoff.tsx` with `testID="workspace-handoff-root"`, translated `roleNotSetUpTitle` / `roleNotSetUpBody` for non-admin unsupported roles (`counselor`, `paraprofessional`, `case_manager`, `intervener`, `school_nurse`, safe fallback if role is not in `mobile.roleName`), kept admin `/admin` web handoff and role-switch buttons, added `testID="workspace-handoff-help"` opening `/contact`, and kept Sign out. |
| **S2** (weighted mastery formula `(independent + withSupport) / assessed`) | **No mobile counterpart** | Audited `ParentHome.tsx`, `GuardianProgress.tsx`, `RoleBits.tsx`, `ParentBrainProfile.tsx`. Mobile displays server-returned values and does not compute `(independent + withSupport) / assessed`. |
| **S3** (unknown/failed counts turned into `0`) | **Yes** (`TeacherQuizzes.tsx:204`, `TeacherAssignments.tsx:400`, `CaregiverExtras.tsx:61-62`) | **Fixed:** `TeacherQuizzes.tsx` omits `questionsSubmissions` unless both `questionCount` and `submissionCount` are finite numbers; `TeacherAssignments.tsx` omits `graded` unless `a.scoredCount` is a finite number; `CaregiverExtras.tsx` returns `null` for `sessionCount` and `reportCount` unless `status === "success"` and `Array.isArray(data)` (never `?? 0`). |
| **S4** (false "Applied in lessons" / "Live" / "updates in real time" IEP claims) | **No mobile counterpart** | Grepped `apps/mobile/src/` and `apps/mobile/src/messages/en.json`: zero `"Applied in lessons"`, `"Live"`, or `"updates in real time"` claims exist on mobile IEP or educator screens. |
| **S5** (one-tap accommodation disable without confirmation/reason) | **No mobile counterpart** | Mobile canonical IEP screens (`IepLivingCanonical.tsx`, `ParentIepReviewCanonical.tsx`) are read-only for accommodations; no accommodation toggle/disable control exists on mobile. |
| **S6** (consent card truncation + AI-origin marking + equal Grant/Decline weight) | **Yes** (`ParentIepReviewCanonical.tsx:560-607`) | **Fixed:** Mobile already rendered all `boundChange.patches` (no `slice(0, 6)`) and equal-weight Grant/Decline buttons, but did not display `boundChange.origin`. Added translated `"AI proposal"` pill (`testID="consent-change-ai-origin"`, `mobileFoundation.aiProposalLabel` in all 10 locales) whenever `boundChange.origin === "iep_agent" \|\| boundChange.origin === "brain_engine"`. |
| **S7** (district sign-in error swallow + parent Security tab Clerk parity) | **No mobile counterpart / already satisfied** | Mobile has no `/signin/district` screen, and `Settings.tsx:387,395` already routes the Security tab to Clerk `AccountSecurity` when Clerk is active. |
| **S8** (public marketing demo `LessonButton.tsx` live-tutor claim) | **No mobile counterpart** | Public marketing site is web-only; no marketing demo button exists in `apps/mobile`. |

- **Status:** **Closed.**
- **What changed:**
  - `apps/mobile/App.tsx` — removed `accountEntryEnabled() &&` guard on line 1125 so unsupported roles always land on `<WorkspaceHandoff />`.
  - `apps/mobile/src/screens/WorkspaceHandoff.tsx` — added `workspace-handoff-root`, translated not-set-up heading/body for non-admin unsupported roles with safe role fallback, `workspace-handoff-help` (`/contact`) button, and included `platform_admin` in administrative web handoff.
  - `apps/mobile/src/screens/ParentIepReviewCanonical.tsx` — rendered `consent-change-ai-origin` badge using `mobileFoundation.aiProposalLabel` when `boundChange.origin` is `"iep_agent"` or `"brain_engine"`, styled with existing tokens only.
  - `apps/mobile/src/screens/TeacherQuizzes.tsx` — omitted missing `questionCount`/`submissionCount` instead of `?? 0`.
  - `apps/mobile/src/screens/TeacherAssignments.tsx` — omitted missing `scoredCount` instead of `?? 0`.
  - `apps/mobile/src/screens/CaregiverExtras.tsx` — returned `null` instead of `?? 0` for non-success `sessions`/`reports` reads.
  - `apps/mobile/src/__tests__/components/d15-phase0-mobile-parity.test.tsx` — added 12 hermetic tests covering S1 (App guard, 5 unsupported roles, 10-locale keys), S6 (AI-origin pill + 8-patch non-truncation + human-origin absence), and S3 (`TeacherQuizzes`, `CaregiverExtras`, `TeacherAssignments`).
- **Test proof (failed on base → passes with commits):**
  - On untouched base `1a2342fe`, `d15-phase0-mobile-parity.test.tsx` failed **11 of 12** tests (only the negative check that human `team_member` proposals omit the AI badge passed).
  - With commit `74c2be32`, `d15-phase0-mobile-parity.test.tsx` passes **12 of 12**, and existing `d01-iep-exact-change.test.tsx`, `facilitator-home.test.ts`, `CaregiverExtras.test.tsx`, `TeacherQuizzes.test.tsx`, and `TeacherAssignments.test.tsx` all pass.
- **What could not be verified locally:** Live role-switch/sign-out flows against staging auth endpoints.

---

### 2.4 D15 Phase A — Specification, Mobile Parity Map, Test Plan, and Codex Sample Review

- **Status:** **Closed.**
- **Deliverables created:**
  1. `docs/agent-handoff/platform-redteam-2026-12-13/one-product/interaction-spec.md` — full interaction specification covering global keyboard/focus/touch/RTL invariants, `ParentShell` & `RoleAppShell`, the shared Sign-in & Access frame (passwordless/email-code/SSO/district/invite/role-handoff/pending-approval), long forms (IEP authoring, assessment runner, consent & settings), record & workspace parts (Learner Record, tables at 390 px, consent & accommodation confirmations, AI proposals, print/PDF, empty/error/unavailable states), shared parts, and the **Phase A Test Plan** (§6) covering web `adult-input-*.ui.spec.ts`, mobile Jest/node tests, Maestro flow updates, and device-matrix coverage.
  2. `docs/agent-handoff/platform-redteam-2026-12-13/one-product/mobile-parity.md` — screen-by-screen parity map across every sign-in, family, educator, IEP, and assessment screen in `apps/mobile` (keep vs retire vs web handoff), target phone tab bars per role matching BRIEF §§3.4–3.5, and the **server-driven mobile rollout flags proposal** (`lead-status.md:752`, fail-closed pre-auth + authenticated tenant flags, zero build-time flags).
  3. **Review of Codex's Phase A samples (`design/samples/2026-12-one-product/` at `5735ec27`):**
     - **Confirmed strong alignment with `interaction-spec.md` and `mobile-parity.md`:**
       - All 64 one-product sample pages pass `node scripts/ci/check-official-logo.mjs`.
       - Bilingual Arabic RTL (`*-ar.html`) sets `dir="rtl"`, uses logical CSS properties (`margin-inline`, `padding-inline`, `inset-inline`, `border-inline-start`), and sets Arabic typography (`Arabic, Inter, sans-serif`, `line-height: 1.75`, `letter-spacing: normal`).
       - Neutral focus ring (`--focus: #1649ad`, 3 px solid, 3 px offset), `prefers-reduced-motion: reduce`, `forced-colors: active` with hatched/dotted level encodings, `--target: 44px` (`64px` on `.learner`), skip links on every page, `aria-current` on active primary nav/tabs/steps, and `aria-label`/`aria-labelledby` on all 27 `<dialog>` elements.
       - Equal-weight consent decisions (`Agree` / `Ask a question` / `Decline`, `I consent` / `I do not consent`) with zero primary-fill bias and explicit `.ai` dashed-border callout.
       - Per-role primary nav counts and labels match `mobile-parity.md` §3 (`Home / Progress / Plan / Messages` for Family; `Home / Messages` for Caregiver; `Today / My class / Classwork / Review / Messages` for Teacher; `Today / Caseload / Sessions / Goals & data / Messages` for Therapist; `Case / Evidence / Drafts / Review` for IEP Workspace).
     - **Interaction items to carry into Phase B implementation (no visual redesign requested):**
       1. **Modal focus restore on cancel (`shared.js:24-31`):** `modal.addEventListener('close', ...)` moves focus to the status announcement when `modal.returnValue === 'confirm'`, but clears `trigger = null` without calling `trigger.focus()` when cancelled via Escape or Cancel. Phase B React dialogs must always restore focus to the opener on cancel/Escape.
       2. **SSR responsive tables + VoiceOver table semantics (`shared.js:36-44`, `system.css:71`):** In the samples, `shared.js` injects `.responsive` and `data-column` client-side. In Phase B React components, emit `className="responsive"` and `data-column` during SSR (zero hydration shift) and add explicit `role="table" / "row" / "rowheader" / "cell"` when `display: block` applies at `<= 740px` so Safari/VoiceOver preserves table semantics.
       3. **Header account/tools disclosure (`system.css:27`, `shared.js:32-35`):** Samples use `<details>` with click-outside and Escape close; in Phase B React shells, expose explicit `aria-expanded` / `aria-controls` on the trigger button and restore focus on Escape.
       4. **Fixed bottom tab bar scroll clearance (`system.css:18,70`):** `scroll-padding-block: 12px 104px` and `.has-tabs { padding-block-end: 100px }` are good; in Phase B product code, include `env(safe-area-inset-bottom)` in `scroll-padding-bottom` so focused inputs at the end of long forms (`iep-authoring`, `data-entry`, `family-account`) never sit behind the fixed tab bar on iOS Safari.

---

## 3. Verification Commands and Exact Counts

> Environment note: `apps/mobile` `tsc --noEmit` requires `NODE_OPTIONS="--max-old-space-size=4096"` on this VM (default 2 GB V8 heap OOMs). `apps/mobile/src/__tests__/lesson-walk-sim.test.ts` requires Python `pyyaml` (`pyyaml-6.0.4` was installed for `/opt/pyenv/shims/python3` after recording the base run). `pnpm turbo build --filter="./packages/*"` hits `Exec format error (os error 8)` in this container; `pnpm install --frozen-lockfile` built all workspace package `dist/` outputs via `prepare`.

| Command | Baseline (`1a2342fe`, untouched) | Final (rebased on `5735ec27`) |
| --- | --- | --- |
| `apps/mobile`: `node --experimental-strip-types --test src/__tests__/inter-font-cx2-1.test.ts` | **0 pass, 5 fail** (expected base failure) | **5 pass, 0 fail** |
| `apps/mobile`: `npx jest --config jest.config.cjs src/__tests__/components/d15-phase0-s9.test.tsx src/__tests__/components/d15-phase0-mobile-parity.test.tsx` | **2 pass, 15 fail** (expected base failures; 4/5 S9, 11/12 parity) | **17 pass, 0 fail** (2/2 suites) |
| `apps/mobile`: `npx jest --config jest.config.cjs` (10 suites: `d15-phase0-s9`, `d15-phase0-mobile-parity`, `iep-vertical`, `iep-canonical`, `d01-iep-exact-change`, `dyslexia-font-ag2`, `staff-action-confirmations`, `CaregiverExtras`, `TeacherQuizzes`, `TeacherAssignments`) | Baseline subset (4 suites): **56 pass, 0 fail** | **10 suites, 84 pass, 0 fail** |
| `apps/mobile`: `npm test` (full Node test runner) | 1,588 pass, 6 fail (5 new `inter-font-cx2-1` + 1 `lesson-walk-sim` missing `pyyaml`) | **1,611 pass, 0 fail, 0 skipped** |
| `apps/mobile`: `npm run lint` | **PASS** (0 errors, 31 warnings) | **PASS** (0 errors, 31 warnings) |
| `apps/mobile`: `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck` | **PASS** (0 errors) | **PASS** (0 errors) |
| `apps/mobile`: `npm run audit:design` | **PASS** (0 findings, 3 rules) | **PASS** (0 findings, 4 rules incl. `unregistered-font-family`) |
| `apps/mobile`: `npm run audit:copy` | **PASS** (0 new findings, 64 baselined) | **PASS** (0 new findings, 64 baselined) |
| `apps/mobile`: `npm run audit:e2e` | **PASS** (322 matched, tags OK) | **PASS** (322 matched, tags OK) |
| `node apps/mobile/scripts/e2e-plan.mjs` | **PASS** (`plan_digest=7d857906…`) | **PASS** (`plan_digest=7d857906…`) |
| `node scripts/ci/check-official-logo.mjs` | **PASS** (0 one-product samples, 8 open entries) | **PASS** (64 one-product samples checked, 8 open entries) |
| `node scripts/ci/check-design-ratchets.mjs` | **PASS** (`focus 1056`, `raw colours 4469`) | Re-checked post-rebase (see below; untouched by Antigravity) |
| `node scripts/check-language-surface-copy.mjs` | **PASS** (`1085` in 33 folders, 0 failures) | Re-checked post-rebase (untouched by Antigravity) |
| `node scripts/check-mobile-i18n-consumption.mjs` | — | **PASS** (`119/119` screens localized, 0 regressions) |
| `node scripts/i18n-audit.mjs` | — | **PASS** (`0 findings`, P0–P3 = 0; reverted generated `docs/i18n/platform-i18n-matrix.json` to stay in lane) |
| `pnpm --filter @aivo/learner-ui test` | **22 files, 1,840 pass, 0 fail** | **22 files, 1,840 pass, 0 fail** |
| `pnpm --filter @aivo/stage-engine test` | **6 files, 47 pass, 0 fail** | **6 files, 47 pass, 0 fail** |
| `pnpm --filter @aivo/scratch-pad test` | **6 files, 94 pass, 0 fail** | **6 files, 94 pass, 0 fail** |
| `python3 -m py_compile apps/mobile/scripts/verify-launch-prebuild.py` | — | **PASS** (exit 0) |

---

## 4. Requests for the Lead

1. **Mobile server-driven rollout flags decision (Gate B / Phase B prereq, `mobile-parity.md` §4):** Confirm whether Devin should add the optional fail-closed `oneProduct: { access, family, educator, iep }` flags to existing bootstrap endpoints (`GET /api/auth/capabilities` for pre-auth `access` + `GET /api/users/me` for tenant-scoped `family`/`educator`/`iep`) or expose a dedicated `GET /api/mobile/surface-flags` endpoint before Phase B mobile work starts.
2. **Sample interaction notes to fold into Phase B (`design/samples/2026-12-one-product/` at `5735ec27`):** The four concrete notes in §2.4 (modal focus return on cancel, SSR `.responsive` + ARIA table roles at `<= 740px`, `aria-expanded` on header tools disclosure, and `env(safe-area-inset-bottom)` in `scroll-padding-bottom`) require no sample redesign and should be implemented when Antigravity/Codex build the Phase B web shells and components.
3. **Expo prebuild & device verification for CX2-1:** Run `expo prebuild` + `python3 apps/mobile/scripts/verify-launch-prebuild.py` and confirm Inter typography + `#F9F8FE` launch canvas on an iOS and Android build in the next CI/device pass.
4. **Open logo-gate marker (`apps/mobile/src/preparation/Respondent.tsx:241`, MT-12):** Intentionally untouched in this wave because visual branding replacement belongs to Phase B after Gate A passes.
5. **Pre-existing non-Antigravity head status on `5735ec27`:** Not touched (per rule 8 / "never fix up another lane's commits"). Specifically, `lead-status.md` already tracks findings 14–19 on web files outside Antigravity's lane.

---

## 5. Predicted Behaviour

- **Mobile CI / lint / typecheck / unit / design-token audit:** All mobile checks stay green, and `audit:design` now additionally enforces that every font family named in `NATIVE_TOKENS.font` and `NATIVE_TOKENS.fontWarm` is bundled on disk, listed in `app.json` `expo-font.fonts`, and registered via `loadFonts` in `App.tsx`. If a future token regeneration introduces a new native font family without bundling/registering it, `audit:design` will fail with rule `unregistered-font-family` instead of silently falling back to the OS font.
- **Expo prebuild (`verify-launch-prebuild.py`) & physical iOS/Android launch:** Generated iOS `Info.plist` (`UIAppFonts`) and Android `assets/fonts/` will contain both `Inter_400Regular.ttf` and `Inter_700Bold.ttf`, and the native splash screen + Android status bar will paint `#F9F8FE` (`(249, 248, 254)`), matching `NATIVE_TOKENS.color.launchCanvas` with zero colour flash on launch. *If our diagnosis were wrong:* iOS/Android would either fail `verify-launch-prebuild.py` on splash RGB/hex or font list, or show a `#FBFAFE` → `#F9F8FE` tint step on cold start, or render system San Francisco / Roboto glyphs on first screen paint.
- **Mobile E2E (`iep-lifecycle.yaml` and legacy-tenant IEP flows):** `IepCreate` preserves `testID="iep-create-not-saved-here"` and `testID="iep-create-canonical-continue"` (`"Open the IEP"`) so existing Maestro steps stay green, while partial canonical saves now retain unsaved fields in `aivo.iep.createDraft` and display `iep-create-open-web`. Legacy-tenant IEP screens show `"This learning plan opens on the web for your organization."` plus `canonical-open-web-iep`. *If our diagnosis were wrong:* `iep-lifecycle.yaml` would fail on a missing continue button, or re-opening `IepCreate` after a partial save would not offer to resume the unsaved `services`/`eligibility` entries, or legacy tenants would still display `"Canonical IEP records are not enabled..."`.
- **Unsupported mobile roles (S1), AI proposals (S6), and unknown counts (S3):** Any account whose active role is outside `learner | parent | caregiver | teacher | therapist | community_facilitator` lands on `WorkspaceHandoff` with translated copy, Help contact (`/contact`), and Sign out regardless of `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2`. Pending AI-originated amendment consents display the `"AI proposal"` badge alongside all patches; missing quiz/assignment/caregiver counts are omitted instead of rendered as `0`.

---

## 6. New Gaps Found and Not Fixed

1. **`apps/mobile/src/screens/CaregiverExtras.tsx:69-74` hard-coded English context strip:** Still builds `"${ctx.masteryPct}% mastery"`, `"session(s)"`, `"report(s)"`, and `"email digest on"` inline (baselined in `audit:copy`). Left for Phase B when Caregiver screens move into the shared Family shell and localize those labels.
2. **Missing localized role names for `counselor`, `paraprofessional`, `case_manager`, `intervener`, `school_nurse` in `mobile.roleName`:** `apps/mobile/src/messages/*.json` currently defines `mobile.roleName` only for the 10 active roles. Phase 0 `WorkspaceHandoff` safely falls back to humanizing the slug (`role.replace(/_/g, " ")`) so it never crashes or renders a raw translation key; full localized role names should be added across all 10 locales in Phase B once owner choice 7 finalizes the supported role set.
3. **`apps/mobile/src/__tests__/lesson-walk-sim.test.ts` implicit `pyyaml` dependency:** The Node test shells out to `python3 -c "... import yaml ..."`. Any CI or local developer container whose active `python3` lacks `pyyaml` fails this test at import time. Worth documenting in `docs/ci/run-ci-locally.md` or adding a preflight check (outside Antigravity's lane).
4. **`scripts/i18n-audit.mjs` mutates `docs/i18n/platform-i18n-matrix.json` on read-only runs:** Running the audit rewrites the matrix file in-tree; in this wave we reverted that file to stay strictly inside Antigravity's file lane. A `--check` flag that avoids writing during verification would prevent cross-lane dirty diffs.
