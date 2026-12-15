# Antigravity Report — D20 District Integrations (Phase 0 & Phase A)

## 1. Branch & Commit SHAs

- **Branch:** `integration/platform-redteam-2026-12-13`
- **Starting SHA:** `b89bfa7c`
- **Commits added:**
  - `11c2aa5a` — `feat(web): add clever connect, reconnect, and sync controls across all 7 states (D20 N7)`
  - `72447a36` — `fix(web): align district sso checklist copy and remove unused clever strings (D20 N9)`
  - `3ffa389e` — `docs(integrations): add d20 phase a interaction spec and test plan`
  - *(This report commit is the final commit on the branch.)*
- **Note on lead branch:** `docs/agent-handoff/platform-redteam-2026-12-13/integrations/*` was not yet merged onto `integration/platform-redteam-2026-12-13`; read via `git fetch origin claude/laughing-ritchie-8qm4se` and `git show FETCH_HEAD:<path>` without merging that branch.

## 2. Per Work Item

### N1 — Review of learner instant-SSO refusal tests (`40b6dbaa3` on `claude/laughing-ritchie-8qm4se`)

- **Status:** Reviewed (not rewritten, per instructions).
- **What was reviewed:**
  - `services/identity-svc/src/routes/learner-sso.ts`
  - `services/identity-svc/src/routes/__tests__/learner-instant-sso-closed.test.ts`
  - `apps/web/src/server/bff/bff-allowlist.ts`
  - `apps/web/src/server/bff/__tests__/bff-allowlist.test.ts`
  - `e2e/tests/district-learner-adoption.spec.ts`
- **Coverage confirmed:**
  - Direct route `POST /api/sso/instant/:provider/login` returns `403 provider_assertion_required` with `Cache-Control: no-store` before reading body or querying DB; tested across providers (`clever`, `classlink`, `google`) and body shapes (`email`, `externalId`, both, empty) with zero token/cookie/DB calls, plus a live-Postgres check that a rostered learner gets no session row and no `lastLoginAt`.
  - Web BFF removes the allowlist entry and hard-denies `/api/sso/instant/*` for all HTTP methods with and without a session, plus encoded provider variants; the existing anti-shadowing test guards against re-allowlisting.
  - `e2e/tests/district-learner-adoption.spec.ts` asserts refusal on Step 1, marks Step 2 `test.fail(true, ...)` pointing to D20 proposal 1, and carries the badge-login token from Step 3 to Step 4.
- **Gaps reported to the lead (not rewritten here):**
  1. **Postgres test DB cleanup leak (`learner-instant-sso-closed.test.ts:127-132`):** the `finally` block deletes `sessions` and `learners` rows but leaves `learnerUser`, `parentUser`, and `tenant` rows behind in Postgres.
  2. **Direct-route casing, trailing slash, and forged-header variants (`learner-instant-sso-closed.test.ts`):** only lowercase `POST /api/sso/instant/<provider>/login` is tested; does not assert mixed-case (`Clever`), trailing slash (`/login/`), or forged `Authorization`/`x-tenant-id` headers are also refused with `403`.
  3. **Encoded/uppercase `instant` segment in BFF test (`bff-allowlist.test.ts`):** tests `%63lever` for the provider segment, but not `%69nstant` or `INSTANT` on the `instant` path segment itself.
  4. **Staging spec Step 1 & Step 3→4 subtlety (`district-learner-adoption.spec.ts`):** Step 1 tests rostered `email` (not `externalId`-only), and Step 3 mints `learnerToken` via badge login and immediately revokes the badge before Step 4 uses `learnerToken` (assumes badge revocation does not invalidate the already-minted learner JWT — worth confirming on staging).
  5. **Stale OpenAPI schema and unused export:** `packages/api-client/openapi/identity-svc.json:10496` and `packages/api-client/src/identity-svc.ts:10238` still document `/api/sso/instant/{provider}/login`, and `services/identity-svc/src/services/learner-sso.ts:22` still exports `INSTANT_LEARNER_SSO_PROVIDERS`.

### N7 — Clever controls in the district console (IN-2)

- **Status:** Closed (`11c2aa5a`).
- **What changed:**
  - `apps/web/src/lib/contracts/types.ts` — added optional `configured`, `remoteStatus`, `lastSyncError`, and `needsReauth` fields to `RosterConnection`.
  - `apps/web/src/components/classroom-sync/CleverRosterRow.tsx` — added `resolveCleverState`, `classifyCleverError`, and `<CleverRosterRow />` supporting all 7 states (`not_configured`, `not_connected`, `connecting`, `connected`, `sync_running`, `sync_failed`, `needs_reauth`) with distinct Connect, Reconnect, and Sync controls, `aria-live="polite"` status region, and `role="alert"` failure/reauth reasons.
  - `apps/web/src/app/admin/district/integrations/page.tsx` — wired the Clever row in `rosterRows` to `<CleverRosterRow />` using existing `api.connectIntegration(row.id)` (`POST /api/integrations/:id/connect`) and `api.runRosterSync(row.id)` (`POST /api/integrations/:id/sync`).
  - `apps/web/messages/{en,ar,de,es,fr,hi,ja,ko,pt,zh}.json` — added 21 translated keys under `admin.integrations.classroomSync.clever` across all 10 locales without reformatting.
  - `apps/web/src/components/classroom-sync/__tests__/clever-roster-row.test.tsx` — unit tests for `resolveCleverState`, `classifyCleverError`, and all 7 UI states + error transitions.
  - `e2e/tests/ui/admin-journeys.ui.spec.ts` — added `D20 N7: Clever controls in the district console` Playwright suite covering all 7 states with a faked provider (placed inside the existing lane-registered spec to keep `.github/workflows/e2e.yml` untouched).
- **Proof:**
  - On base, `/admin/district/integrations` rendered Clever as a static display card with no `clever-roster-row`, no Connect/Reconnect/Sync buttons, and no state or reason handling; both the Vitest suite and all 7 Playwright tests fail on base.
  - Final: `3/3` Vitest pass; `7/7` Playwright Chromium pass (`--retries=0`).
- **Not verified:** Live Clever OAuth redirect and real `integration-svc` worker execution (deferred to N4/N6/Phase C).

### N9 (Antigravity part) — Correct product copy

- **Status:** Closed (`72447a36`).
- **What changed:**
  - `apps/web/src/components/admin/DistrictFirstRunChecklist.tsx` — updated line 36 from `"Single Sign-On (SAML / OIDC / Clever / ClassLink)"` to `"Single Sign-On (SAML / OIDC)"`, matching `/admin/district/sso`.
  - `apps/web/src/components/admin/DistrictFirstRunChecklist.test.tsx` — tightened assertions to require exact `"Single Sign-On (SAML / OIDC)"` text and assert `/Clever|ClassLink/i` is absent (fails on base copy).
  - `apps/web/messages/{en,ar,de,es,fr,hi,ja,ko,pt,zh}.json` — deleted the two unused Clever strings (`admin.modals.onboardNote` and `admin.district.activity[0]`) across all 10 catalogues (`-6` lines per file, `-60` total).
- **Proof:** `1/1` Vitest pass; `check-language-surface-copy.mjs`, `check-i18n-call-sites.mjs`, and `i18n-audit.mjs` all pass with 0 findings.

### Phase A — Interaction Spec & Test Plan (no product code)

- **Status:** Closed (`3ffa389e`).
- **What changed:**
  - `docs/agent-handoff/platform-redteam-2026-12-13/integrations/interaction-spec.md` — full interaction specification for district Connect (Clever, Google Classroom, Canvas — step order, in-flight window state, denied consent / not-configured / wrong Canvas Developer Key redirect URI errors showing exact URI, test connection, sync, disconnect confirmation), Teacher syllabus review (source chip, match/correct/ignore/confirm, unmatched items, keyboard/SR order), Learner cues across all D13 functioning levels (no artificial pressure/deadlines), Clever sign-in on web & mobile (including youngest/non-readers and teachers), and Family notice.
  - `docs/agent-handoff/platform-redteam-2026-12-13/integrations/test-plan.md` — 6-step chained CI journey test plan (provider pull → real Redis/BullMQ queue & worker → ingest & student match → teacher review → teacher confirmation → lesson planner objective selection) with cross-tenant, school-admin, and other-class-teacher refusals at every step, plus the Phase C live sandbox test plan and owner account setup table for Clever, Google Workspace for Education, and Canvas.

## 3. Commands Run & Exact Results

| Command | Result |
| --- | --- |
| `pnpm --filter @aivo/web exec vitest run src/components/classroom-sync/__tests__/clever-roster-row.test.tsx` | **3 passed, 0 failed** (1 file) |
| `E2E_CHROMIUM_PATH=/opt/ms-playwright/chromium-1255/chrome-linux64/chrome npx playwright test tests/ui/admin-journeys.ui.spec.ts --project=ui-chromium -g "D20 N7" --retries=0` | **7 passed, 0 failed** (`7.4s–9.7s` per test after `beforeAll` warm-up) |
| `pnpm --filter @aivo/web exec vitest run src/components/admin/DistrictFirstRunChecklist.test.tsx` | **1 passed, 0 failed** (1 file) |
| `node --test scripts/ci/__tests__/e2e-heavy-isolation.test.mjs` | **2 passed, 0 failed** |
| `node scripts/check-language-surface-copy.mjs` | **0 findings, 0 blocking, 0 failures** |
| `node scripts/check-i18n-call-sites.mjs` | **0 defects** across 1,384 scanned files |
| `node scripts/i18n-audit.mjs` | **PASS** — 0 findings (`P0=0 P1=0 P2=0 P3=0`), 0 missing, 0 empty, 0 EN-identical |

## 4. Requests for the Lead

1. **Merge `claude/laughing-ritchie-8qm4se` onto `integration/platform-redteam-2026-12-13`** so `integrations/BRIEF.md`, `evidence/integrations.md`, and the N1 commit `40b6dbaa3` live alongside our Phase 0 (N7, N9) and Phase A commits.
2. **N1 follow-up (gaps 1–5 above):** decide whether to tighten Postgres test cleanup, mixed-case/encoded segment tests, and stale OpenAPI/export cleanup in a follow-up to `40b6dbaa3`, and confirm on staging whether badge revocation invalidates the minted JWT in `district-learner-adoption.spec.ts` Step 3→4.
3. **N7 backend contract alignment (with Devin):** confirm that `GET /api/integrations` populates `configured`, `remoteStatus`, `lastSyncError`, and `needsReauth` on the Clever `RosterConnection` row once Devin's posture/status fields land so all 7 UI states reflect live server state without relying solely on action error classification.
4. **N4 CI lane & Phase C sandbox accounts:** provision the CI lane running `integration-svc` API + `ROLE=worker` + Redis for the chained journey test in `integrations/test-plan.md`, and coordinate with the owner on the Clever sandbox district, Google Workspace for Education test domain, and Canvas test instance accounts listed in Section 4 of `integrations/test-plan.md`.

## 5. Predicted Behaviour

- **CI `ui-journeys` (`admin-journeys.ui.spec.ts`):** the 7 new `D20 N7` tests run inside the existing `admin-journeys` lane with zero workflow changes and pass with `--retries=0`. If `GET /api/integrations` or `/api/bff/integrations/api/lti/posture` changes response shape on the page, the test will fail visibly on `clever-roster-row` visibility or state attribute rather than silently passing.
- **CI i18n & copy gates:** `check-language-surface-copy.mjs`, `check-i18n-call-sites.mjs`, and `i18n-audit.mjs` remain green with 0 findings across all 10 locales.
- **District console (`/admin/district/integrations`):** a district admin now sees Connect, Reconnect, and Sync buttons on the Clever row with clear badges and reasons across all 7 states instead of a read-only badge. If `CLEVER_CLIENT_ID`/`CLEVER_CLIENT_SECRET` are unset in Vault and `POST /api/integrations/clever/connect` returns a not-configured error, the row transitions cleanly to `not_configured` with the reason shown and Connect disabled.

## 6. New Gaps Found (Not Fixed)

- All 5 gaps identified during the N1 review of `40b6dbaa3` (listed in Section 2 under N1) were intentionally left untouched because N1 belongs to the lead's commit on `claude/laughing-ritchie-8qm4se` and we were instructed not to rewrite those tests.
- `apps/web/src/app/admin/district/integrations/LtiSetupSection.tsx:209-227` accesses `postureData?.deployments.registered`, `postureData?.launches.contexts`, and `postureData?.gradePassback.posted` without optional chaining on the nested objects; if an upstream 200 payload ever omits one of those sub-objects, `LtiSetupSection` throws into `global-error.tsx`. Left untouched because LTI is outside D20 Phase 0 scope.
