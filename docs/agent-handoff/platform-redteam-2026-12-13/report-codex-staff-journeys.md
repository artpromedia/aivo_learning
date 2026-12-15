# D18 Phase B step 1 | Support and Care

Started on `2e485fc6b7b520fec439ee73d1a502ea417036d4`. Parent consent sample `89e510cf7164c29b93d20d4bc2db80eaf0da8a0c`. Shared case components `38eb159dfb5cd3b0f610c38cba72576e034af21b`. Queue and case record `3dbe4985f26de627955563da7f68b24123c6f3b5`. Checked proposal 2 at `b403801d6df99eed757deec95b44a57f286eb2f8` and proposal 12 at `8bbb4545d44952dee910db0d740750933dc0a4fb`. The next sections cover this step only. Earlier entries are historical.

## Requests for the lead and Devin

- The parent web and mobile consent designs for proposal 12 are available at [the width reviewer](../../../design/samples/2026-12-staff/sizes.html?surface=web). Direct entry is [consent.html](../../../design/samples/2026-12-staff/consent.html). Approval and active viewing are distinct. Antigravity owns the customer interaction. The sample makes no network call.
- Review the four proposal 2 BFF permissions after checking the service. The integration branch contains the service handlers. The BFF still refuses those routes at `b403801d`. Keep the recipient view restricted to its signed-in team. In `services/admin-svc/src/routes/support.ts` check the handoff read and update predicates. Both engineering and DevOps currently rely on `platform.read`. Finance and Security reads can also authorize updates. The list and update lack tenant filters, and a malformed case filter is ignored. Please require explicit team and write authority, check tenant scope, and reject invalid filters before enabling them.
- Devin, please preserve `caseNumber`, `requesterName`, `requesterEmail`, `sourceChannel`, and comment `kind`, `visibility` and `deliveryStatus` through the shared ticket detail adapter. It currently drops these fields and maps non-events to comments. The queue includes the intake fields. A selected row is safe for display only after the authorized detail confirms its ID and version. The proposed operator directory does not exist. We need a tenant-scoped eligible assignee read, including Support and Care.
- The reply handler queues outbound mail before its database transaction. A lost receipt may mean mail was already queued. Please provide idempotent delivery and a durable receipt before enabling retries. The screen must never infer delivery from HTTP success.
- Antigravity, the new visibility tests use `it.fails`. Switch them to ordinary assertions when the reply UI lands. Verify both service `kind: "reply"` and the visibility marker. Exercise the full summary separately from the scoped sample when a summary is available.

- The proposal 12 lookup needs a separate GET grant. Please verify the case and tenant boundary before enabling the read. The service currently uses the open case to decide whether to remove masking and the actor scope to select accounts. Care must always receive masked rows. The UI requests accounts only and never uses this as a staff directory.
- The separate proposal 12 support-view request is a step-up operation. Keep it unavailable until authorization, the customer receipt read and revocation enforcement are ready. Devin, please check that a declined or revoked decision cannot be overwritten by a later approval, that the target is bound to the case, and that loss of consent ends any active access. The customer decision handler has no current-status condition on the update.

## Route inventory

All paths below are relative to `/api/admin-svc/support`. Browser requests use `/api/bff/admin` in front of the full path. The SSR summary and fallback are authenticated server reads.

| Page or surface | Method and path | State at `3dbe4985` |
| --- | --- | --- |
| `/platform/support` | `GET /tickets/summary` | Whole queue for the current staff scope. Failed or incomplete data cannot become queue totals. |
| Queue fallback and grid | `GET /tickets` | Fallback qualifies all four counts as the newest 50. The browser grid requests pages by cursor, status and search. A denied summary does not fall back. |
| New case | `POST /tickets` | No manually entered account IDs. |
| Case and `?record=` | `GET /tickets/:id` and `PATCH /tickets/:id` | Authorized detail and existing versioned status, priority, assignment and resolution changes. |
| Private note | `POST /tickets/:id/comments` | Staff-only text. Never an email. |
| Customer reply | `POST /tickets/:id/replies` | New BFF permission requested. |
| Case handoffs | `GET /handoffs?ticketId=…` and `POST /tickets/:id/handoffs` | New BFF permissions requested. |
| Receiving team | `GET /handoffs?team=…` and `PATCH /handoffs/:handoffId` | Same new GET permission plus the new PATCH. Confirm ownership and tenant scoping first. |
| Case account search | `GET /lookup?type=account&q=…&caseId=…` | Proposal 12, review patch only. Separate GET grant requested. |
| Support-only request | `POST /cases/:caseId/support-view/request` | Service exists. No browser call or grant requested here. Care has no control. |

Customer sample only. The family service exposes `POST /api/family/support-consent/:requestId/decision` for approval, refusal or revocation. No browser calls to internal intake, invitation, sign-in recovery, MFA reset, operator directory, learner context, parent consent or support-view routes. No edits to roles, BFF policy or settings.

## Step 1 implementation and evidence · 14 December 2026

- **Consent design complete.** In `design/samples/2026-12-staff`, `consent.html` holds the brand and document, `consent.css` the web and mobile treatments, `consent.js` the bilingual decision states, `sizes.html` the width index, `README.md` the contract and `verify-consent.py` the offline paths. No customer endpoint. Receipt, expiry and revocation are separate states. Web and mobile are design samples only.
- **Shared parts complete for this step.** Under `packages/admin-ui/src`, `Casework.tsx` adds the record, conversation and composition primitives, `Casework.css` provides their logical styles, `index.ts` exposes them and `__fixtures__/Casework.stories.tsx` shows both directions. Existing controls remain in use where available.
- **Queue and record partial.** In `apps/platform-admin/src/app/platform/support`, `page.tsx` checks the session, management rights and summary. `SupportClient.tsx` displays the queue, age, case, requester, notes, allowed actions, read-only, denied and unavailable states. `CaseHistory.tsx` distinguishes case events and correspondence. `Support.css` sets responsive spacing, targets and focus. In `apps/platform-admin/messages` each of `ar.json`, `de.json`, `en.json`, `es.json`, `fr.json`, `hi.json`, `ja.json`, `ko.json`, `pt.json` and `zh.json` adds the corresponding case vocabulary. `scripts/ci/design-ratchets.json` lowers only the affected admin focus count from 55 to 54. Care shares the page and has no support-view control. Assignment is limited to self and unassign. No invented roster, lookup, customer access or delivery receipt.
- **Reply, handoff and account search held.** [Source patch](staff-journeys/support-ui-proposal-2.patch) against `8bbb4545`, for review only. Applying it in a disposable copy reproduced all 17 files byte for byte. It is outside the application. `support/AccountLookup.tsx` checks the masking contract before showing account results. `support/Reply.tsx` reviews the server-selected recipient and separates queued, failed and uncertain delivery. `support/Handoffs.tsx` implements team receipt and case transfers. `platform/page.tsx` scopes received work to the team home. The two existing support components, support page and ten message files above add the access checks and display. The page reads the richer shape from the existing authorized ticket GET. No private thread in the receiving view. Recheck the route inventory, grants, scoped service checks, and adapter before integrating. Keep the two reply assertions intact when removing their expected-failure markers.

### Checks and expected results

| Local command or check | Before | Published UI | Review patch |
| --- | --- | --- | --- |
| `python3 verify-consent.py` with Chromium | Sample absent | 144 views, 896 targets, 96 paths and 64 timed expiries pass. A deadline extension fails. | Unchanged |
| TypeScript, including test config, and platform Vitest | 2 type checks pass, 1,764/1,764 tests in 201 files | 2 pass, 1,766/1,766 in 202 files including 2 expected reply failures | 2 pass, 1,763/1,766. Two expected failures now succeed, one allowlist check finds six calls across the five patterns above. |
| Gateway checks and render probes | 10/10 and 2/2 | 10/10 and 2/2 | 10/10 and 2/2 |
| Isolated case probes with fixture responses | 6/35 pass | 35/35 pass | 64/64 pass including 9 reply and 19 lookup cases. Separate handoff probes 22/22. |
| `pnpm turbo lint`, shared UI Vitest | 2/2 tasks and 101/101 tests | Same. Five extra component probes pass. | Same before lookup. Focused ESLint clean including lookup. |
| Logo, raw colours, copy, production gaps, `pnpm check:admin-e2e-wiring` | 5/5, two existing P2 gaps | Same | Same before lookup |
| `node scripts/ci/check-design-ratchets.mjs` and `node scripts/run-all-audits.mjs` | 39 ledger differences, 31/67 audit passes, 36 failures including missing inputs in the partial workspace | Same counts | Same counts before lookup |

Additional offline Chromium checks passed for 28 component layouts, 32 support layouts and 16 handoff layouts in English and Arabic. Component minimum measured contrast was 6.11 for text, 3.50 for controls and 7.15 for focus. These use rendered markup and compiled styles. No live shell, native run, email delivery, full workspace build, staging, production or hosted checks.

The next admin run should keep the queue green, show scoped totals only on a valid summary and hide the access action for Care. A raw requester ID, a total on denial, or a customer reply styled as private would invalidate this assessment. The full handoff, picker, lookup and consent flows still need service and policy coverage. No mobile runtime change is expected.

---

# D18 choice 8 | Status controls, 2026-12-14

## Revision and scope

Started on `b8cc0b0d5c8c33d9b4d42d26d86e6cf86c78aa02`. Implementation `5bcbdf0243b60ee12bd4d6e5ddbd2f998ac09e30` on `integration/platform-redteam-2026-12-13`. This report follows it. The prior requests for the five `ContentRead` entries and the strict sign-in logo registration are closed. Service-side content reads remain with Devin. SSO stays until the workforce areas have replacements.

## Changes and evidence

The control split is complete. No new grant is active. Both changes are in `apps/platform-admin/src/app/platform/status/`.

- `StatusPageClient.tsx` accepts `canManageIncidents`. It defaults to `canManage` when omitted and respects an explicit false. The incident section uses it for declarations, lifecycle changes and public updates. Component status and maintenance scheduling still use only `canManage`.
- `page.tsx` passes both values. It shows the full management subtitle only when both are true and the page-wide read-only label only when both are false. The existing console decision supplies both values until the separate grant lands.

## Local verification

| Check | Base | Change |
| --- | --- | --- |
| Isolated Vitest client interactions, ten locales | 48/73 | 73/73 |
| Isolated page renders with the current role matrix, ten locales | 130/130 | 130/130 |
| Platform admin `vitest run --minWorkers=1 --maxWorkers=4` | 1,763/1,763 in 201 files | Same |
| `tsc --noEmit` and `tsc --noEmit -p tsconfig.tests.json` | Both pass | Both pass |
| `node --import tsx --test tests/staff-gateway.test.ts` and separate shared render suite | 10/10 and 2/2 | Same |
| `pnpm --filter @aivo/admin-ui test` and `pnpm turbo lint` | 101/101 and 2/2 tasks | Same. Both status files also pass ESLint with zero warnings. |
| Official logo check and its Node tests | Pass and 26/26 | Same |
| `pnpm prod:gaps`, `pnpm check:admin-e2e-wiring`, language copy and raw colours | Pass, two P2 gaps | Same |
| `node scripts/ci/check-design-ratchets.mjs` | 39 discrepancies | Identical output |
| `node scripts/run-all-audits.mjs` | 31/67 pass, 36 fail including 10 missing results | Identical gate outcomes, counts and reasons |

On the base the client ignored the second permission, so mixed scopes failed in all ten locales. After the split, the incident-only example could declare, transition and post without a component or maintenance write. Stale buttons detached on revocation. Unavailable feeds exposed no writes. The page tests also exercised denied sessions before any source read. In a separate isolated render, supplying opposite permissions exercised both mixed headers and passed 130/130. This was a local simulation.

## Requests for the lead and expected behavior

Replace the assignment `const canManageIncidents = canManage` in `page.tsx` with the approved incident decision, retaining full admin access. Keep `mayManage(session, "status-page")` scoped to the existing full managers. DevOps should then see the incident controls only. An affected component checkbox on an incident records its impact. A component status dropdown, maintenance form or page-wide read-only label for that operator would indicate incorrect wiring. Care should remain read-only.

## Remaining limits

The focused checks used local fixtures and API spies. Antigravity owns permanent role journeys. No service integration, real sign-in, staging, production, pull request or workflow was run. The broad checks used a partial checkout and do not establish the release result.

---

# D18 staff journeys | Follow-up after the owner's answers, 2026-12-14

## 1. Revision and scope

Started at `87132e3aa2f293b7941bbafa5dac3304914cd40f` on `integration/platform-redteam-2026-12-13`. The grant split and identity binding are present by `cbc73c64823e200394cf4396bc9d179d382cb018`. Devin's proposals at `95ef269ab05886b299f3814d8f6be2c92e159407` precede the five commits below. Last implementation commit `ac5773cc2689f8261c0bbc1d0e7bc85cc7547544`. This report follows it.

The D18 answers and one-console plan section 10 govern this pass. Sample review and Gate B remain open. The owner's follow-up specifically assigned the single sign-in and T5 tests. The T5 test request in the original report is closed. Devin reports T1 at `bfc92ef43`, so the copy fallback is unnecessary. Antigravity has wired T13. Devin added a T12 read in `c1b7db2ca`. Integrating backlog counts is outside this pass.

## 2. Work items and evidence

### One sign-in and choice 14

`ac5773cc` removes the dormant screen. `0782971e` removes the active console band. The production environment indicator, keyboard skip link, language picker, session controls and scope indicators remain. No changes to `PlaneFrame`, any flag, route, workforce screen or production setting. `AIVO_PLATFORM_CONTROL_PLANE_V2` stays unset. Paths below are relative to `apps/platform-admin/src`.

| File | Change |
| --- | --- |
| `app/login/ControlBrand.tsx` | Removed the alternate branding panel. |
| `app/login/ControlLogin.module.css` | Removed its stylesheet. |
| `app/login/page.tsx` | Uses the shared frame without consulting the rollout flag. |
| `app/login/mfa/page.tsx` | Uses the same frame and keeps the factor and redirect checks. |
| `app/login/AuthScreenFrame.tsx` | Shows the official logo, language picker and translated staff notice without a red strip. |
| `app/login/SignInForm.tsx` | Removed the variant and retained credential, configured SSO and required-SSO behavior. |
| `app/login/mfa/MfaForm.tsx` | Removed the variant and retained factor, recovery and resend states. |
| `app/login/__tests__/control-login.test.tsx` | Retired the dual-screen expectations. |
| `app/login/__tests__/staff-sign-in.test.tsx` | Checks one frame across ten locales, official image, flag independence, methods, recovery, SSO and redirects. |
| `app/login/mfa/__tests__/mfa-state.test.tsx` | Calls the single form signature, with the state assertions intact. |
| `components/shell/PlatformShell.tsx` | Removed the red internal strip and kept the sticky top bar. |
| `components/shell/PlatformSidebar.tsx` | Removed the obsolete band positioning comment. |

**SSO held.** Devin's proposal 11 lists the start and callback routes for future removal, with a prerequisite. His report says zero workforce routes accept the password session today. The email binding alone does not migrate those routes. Keep the configured SSO control until Devin confirms the route retirement is proceeding. The sample illustrates the target experience.

**T5 closed** in `9711bbdc`. `app/platform/leads/[leadId]/deal/__tests__/DealWorkspaceAndOrdersQueue.test.tsx` was introduced with the old wording in `de6c4259c`. The issue operation records state without a delivery. The copy change in `95274cb5` is correct. The test forbids “Issue to customer”, requires exactly one “Mark as issued” action and checks “Mark revision 1 as issued”. It still clicks through verification and checks the token, expected version, receipt, replay and Finance handoff. Restoring the old copy fails the updated test.

### Role views

`ad57febb` fixes the page states. **Partial for Marketing.** The five content pages present read-only controls when reachable. The real default session currently fails the console visibility check on all five after `d816bb0cf`. See sections 4 and 6. Paths relative to `apps/platform-admin/src/app/platform`.

| File | Change |
| --- | --- |
| `content/page.tsx` | Labels read-only access and passes the scope to the guidance. |
| `content/ContentActionLoop.tsx` | Omits import and publication instructions for readers. |
| `content/ContentClient.tsx` | Prevents a previously open import dialog from surviving loss of manage access. |
| `content/LessonContentReviewClient.tsx` | Skips the reviewer directory and recording controls for readers. |
| `content/[packId]/page.tsx` | Passes the console decision into pack detail. |
| `content/[packId]/ContentWorkflowClient.tsx` | Labels read-only detail and suppresses writes even if returned workflow actions are broader. |
| `content/sufficiency/page.tsx` | Makes the scope of access explicit on the list. |
| `content/sufficiency/[scopeId]/page.tsx` | Labels read-only detail. |
| `content/sufficiency/ContentSufficiencyClient.tsx` | Disables editing and checks permissions inside the action handlers. |
| `corrections/page.tsx` | Keeps the list and removes the invitation to resolve an incident for readers. |
| `curriculum-mappings/page.tsx` | Limits authoring instructions to managers. |
| `curriculum-mappings/CurriculumMappingsClient.tsx` | Removes write guidance for readers and keeps preview. |
| `status/page.tsx` | Care sees the read-only label without management instructions. |
| `status/StatusPageClient.tsx` | Renders localized impact, affected component names and opened time. Missing names use the unavailable label. |
| `focus-ops/page.tsx` | Care can read the summary without a link to a denied audit page. |

Already correct in page tests, unchanged here. Item bank readers have no editor. Corrections detail offers no containment write to readers. Sales can start a pilot with its normal permission, and loses that control on a narrowed session. Marketing cannot open Emails, including with a broad permission list, and the denied read never calls the outbox.

### Phase A review update

`1088897f` updates the offline examples in `design/samples/2026-12-staff/`. Open `sizes.html`. The content seat is held by super until appointed. Marketing drafts and Finance issues. The second reviewer must be a different person for a 100% code, any provisioning batch, or a refund or code batch above USD 500. The reviewer reason minimum of ten characters is illustrative. The case record distinguishes what the receiving team sees from private follow-up. No backend operation is simulated as evidence of live delivery.

| File | Change |
| --- | --- |
| `staff.js` | Adds content to the review menu and removes the red-band alternative. |
| `staff.css` | Removes the alternate strip and its layout rules. |
| `views.js` | Shows one example password and MFA journey after Cloudflare. |
| `records.js` | Adds the content seat and Marketing comparison, linked handoff record, receiving view and return path. |
| `records.css` | Supports the content and case layouts in both directions. |
| `commerce.js` | Locks the submitted request, prevents self-approval and models independent review, refusal, key confirmation and receipts. |
| `commerce.css` | Lays out the approval sequence and its controls at the review widths. |
| `verify.py` | Checks the 24 views, alternative states and the single shell. |
| `verify-flows.py` | Exercises the journeys including thresholds, identity, permissions and handoff privacy. |
| `MIGRATION.md` | Updates the page inventory and denied-state mapping. |
| `README.md` | Adds the review paths, boundaries and verification commands. |

## 3. Verification

The initial admin run at `87132e3a` reproduced the one quote failure, 1,746/1,747. Repeated after the concurrent service and test changes. The comparison below uses the updated product sources at `cbc73c64` and the submitted files. The intervening `95ef269a` change is documentation. Counts overlap. The shared workspace was reconstructed from verified repository files with local dependencies. The repo-wide commands have partial coverage.

| Local check | Baseline | Submitted |
| --- | --- | --- |
| Platform admin `vitest run --minWorkers=1 --maxWorkers=4` | 1,754/1,757, 196/199 files | 1,755/1,757, 197/199 files. Remaining failures in `plane-navigation` and `capability-parity` both concern Marketing. Two upstream T14 expected failures still count as passing. |
| App `tsc --noEmit` and `tsc --noEmit -p tsconfig.tests.json` | Both pass | Both pass |
| `node --import tsx --test tests/staff-gateway.test.ts` and separate shared render suite | 10/10 and 2/2 | 10/10 and 2/2 |
| Vitest, quote file and seven related files | 3/4 and 57/58 | 4/4 and 58/58 |
| Vitest, login with the replacement tests against the original and current forms | 118/135 | 135/135 |
| Vitest, shell with ten local locale checks | 34/44 | 44/44 |
| Vitest, focused page probes before the permission split | 21/33 | 33/33, then 43/43 including incident name edge cases. Related tests 300/300 both sides. |
| Vitest, same 43 page probes after the permission split | Default Marketing blocked by the console | 28/43. The 15 failures stop at the console permission check. An isolated visibility change produces 43/43. |
| `node design/samples/2026-12-staff/verify-inventory.mjs` | Old mapping 5/6 against updated page sources | 6/6 |
| Local browser probes for approval and record interaction | 0/30 and 0/8 | 30/30 and 8/8 |
| `python3 design/samples/2026-12-staff/verify.py --all-widths --shots <output>` with local Chromium | New content view absent | 192 default views and 1,152 alternatives pass, 15,420 target measurements and 192 local captures. |
| `verify-flows.py` with offline Chromium | Updated routes and controls absent | English and Arabic at 1440 and 390, 4/4. Repeated from the extracted review archive, 4/4. |
| `pnpm --filter @aivo/admin-ui test`, `pnpm turbo lint` | 101/101 and 2/2 tasks | Same. Scoped ESLint also passes. |
| `pnpm prod:gaps`, `pnpm check:admin-e2e-wiring`, `node scripts/check-language-surface-copy.mjs`, `node packages/design-tokens/scripts/check-raw-colours.mjs` | Pass, two P2 gaps | Same, 76 colour paths |
| `node scripts/ci/check-official-logo.mjs` | Pass, also passes with updated samples through `1088897f` | Two registration errors after deleting the dormant login. The strict registration change below passes locally. Logo unit tests 26/26 before and with that change. |
| `node scripts/ci/check-design-ratchets.mjs` | 39 discrepancies | Identical output. No platform admin discrepancy. |
| `node scripts/run-all-audits.mjs` | 31/67 pass, 36 fail including 10 missing results | Identical outcomes, counts and reasons. This partial workspace cannot establish the full release result. |

**Unpublished checks for the lead.** Applying only the proposed role mapping and its two new tests to the updated packages produced 1,759/1,759 across 199 files, both typechecks, gateway 10/10 and render 2/2. The scope and shell probes together went from 38/53 to 53/53. Running that proposal with the older security package produced eight failures and both typechecks failed because that version lacked `ContentRead`. Rebuild the shared security package before testing. These UI probes use synthetic sessions and data. No staging, live auth, service integration, deployment, production settings, PRs or workflows were used.

## 4. Requests for the lead

1. In `scripts/ci/check-official-logo.mjs`, `ADULT_HEADERS`, remove the obsolete `ControlBrand.tsx` registration and only the `open` field for AU-7 on `AuthScreenFrame.tsx`. Retain the image kind, public directory and all asset pins. This makes the official image mandatory on the remaining frame. The lead owns these registrations.
2. In `apps/platform-admin/src/lib/rbac/roles.ts`, use `Permission.ContentRead` for `content`, `corrections`, `content-sufficiency`, `curriculum-mappings` and `item-bank` in `NAV_PERMISSION`. Keep `NAV_MANAGE_PERMISSION` at `ContentManage`. Test default Marketing, revoked permissions, no email access, dashboard sources and independent write checks in `permission-narrowing.test.ts` and `role-matrix.test.ts`. Coordinate the service reads and narrowed permission cases in section 6. The grants and those tests remain lead-owned.
3. Confirm the Okta route retirement with Devin after the workforce reads have a replacement. Coordinate the control and route removal. Keep the rollout flag unset and `PlaneFrame` untouched in this pass.
4. Review the samples before Phase B. Have Antigravity carry the page and shell probes into permanent role journeys and verify denial, read-only and manage states with real reads. Run the full repository checks in a complete checkout.

## 5. Expected behavior and counterevidence

The updated quote selector must reach the revision-specific step-up and the receipt. A send claim, absent verification or an incorrect revision fails the test. Password and MFA must share one official frame regardless of rollout state. Losing the language picker, accepting password in SSO-only mode or restoring a banner breaks the checks. The isolated role change should restore Marketing navigation without enabling a write. A listed page that then returns a 403 still fails the journey. Care must read incident impact without editing, Sales must retain pilot creation, and a denied email visit must issue no data read. Approval by the requester, an extra reviewer at exactly USD 500 for an ordinary batch or a private note exposed to a receiving team fails the sample checks.

## 6. Remaining gaps

Static inspection found mismatches after the permission split. These are requests for Devin to reconcile with the lead. Keep writes restricted and test real read and write responses separately.

| Marketing surface | Read boundary found |
| --- | --- |
| Content | `services/admin-svc/src/routes/content-cms.ts` pack list and detail and `content-workflow.ts` recheck `content.manage` after the policy allows reads. `services/learning-svc/src/routes/content-reviews.ts` also restricts the review queue. |
| Corrections | `services/learning-svc/src/routes/corrections.ts` requires a platform admin for platform incident reads. |
| Sufficiency | `services/admin-svc/src/routes/content-sufficiency.ts` accepts Marketing's default `curriculum.read`. A narrowed `content:read` alone lacks it. |
| Curriculum mappings | `services/admin-svc/src/routes/curriculum-mappings.ts` and `src/lib/owner-route-policy.ts` require management for list and preview. |
| Item bank | `services/admin-svc/src/routes/domain-items.ts` and the same policy require management for summary, list and stats. |

A token narrowed to `content:manage` alone lacks `content:read`. Decide whether managers need an explicit read grant before adopting the mapping. Across 405 modeled combinations of roles, claims and pages, the proposed frontend permitted 21 views that the inspected service conditions would deny and hid 12 the service conditions would permit. No non-admin management action appeared. This is a comparison of conditions, not live endpoint evidence.

---

## Original handoff, retained for history

The dated follow-up above supersedes the open T5 test request, the conditional T1 and pending T13 notes, the earlier sample counts, the dual sign-in example and the band alternatives.


### 1. Revision and scope

Work started on `0b10c81cee6acc342eaabe02329af918e56ea327` on `integration/platform-redteam-2026-12-13`. The last implementation commit is `de2e2a401a4be9501760097040c41ae83e74071c`. This report follows it. The owner authorized these phases while the D14 Step 6 dependencies are outstanding. Step 6 remains in its original lane. Phase B awaits the owner.

### 2. Work items and evidence

**Phase 0.** Status here concerns the assigned work. Release verification and the permanent application tests remain open. Paths below are relative to `apps/platform-admin/src` unless stated otherwise. Review the focused evidence in section 3.

| Item | Status | File and result | Proof or limit |
| --- | --- | --- | --- |
| T1 | Conditional, unchanged | `apps/web/src/lib/api/index.ts` still omitted `couponCode` from the learner checkout request on the inspected base. | No release miss has been confirmed. The fallback in `apps/web/messages` applies only if the checkout fix cannot land in time. The sample is no evidence of a real discount. |
| T15 · `1af283a6` | Closed for copy | `apps/help-center/src/app/(site)/contact/success/page.tsx` localizes the metadata and preserves the confirmation checks. | Signed confirmation, unavailable and unconfirmed examples. No email delivery or production settings checked. |
| T5 · `95274cb5` | Copy complete, test pending | `app/platform/provision/ProvisionWizard.tsx` directs staff to check for an existing pilot after an uncertain result. | Failed response and lost connection are distinct from an invitation problem. |
| T5 | Same | `app/platform/pilots/PilotsClient.tsx` gives the same guidance in the dialog. | The quote action now reads “Mark as issued”. The committed test still looks for the old label. |
| T6 · `465caa9f` | Closed for copy | Both compliance catalogue entries describe the page’s omissions after the lead’s allowlist change `a4f5d7b7`. | No claim about missing APIs. Security and super access alone is unproven. See section 6. |
| T7 · `cb580cf9` and `3cfc1926` | Closed for UI | `app/platform/audit/page.tsx` identifies one source and five exclusions. Only two figures remain, scoped to the first unfiltered page. | No inferred success or failure totals. An unavailable read produces no fabricated counts. |
| T7 | Same | `app/platform/audit/AuditClient.tsx` shows the actor’s localized role and local event and refresh times with a zone. | Filters use `resourceId`, `tenantId`, `result`, `from` and `to`. Tested inclusive dates across a 23-hour day, malformed reads, role fallback, missing outcomes and a cursor change. |
| T7 | Same | `components/ui/AdminDataGrid.tsx` accepts a filter form, date formatter and an option to hide previous results while a request is pending or failed. | Audit opts in. Checked retry, stale totals, pagination, URL state and dashboard return context. |
| T7 | Same | `components/ui/StatStrip.tsx` localizes the audit summary and stale snapshot times after hydration. | Server markup and other consumers keep UTC. Tests cover both sides of the daylight-saving change. |
| T12 · `7668af44` | Closed for interim UI | `app/platform/system-health/page.tsx` omits the strip on an unavailable read. | Both unavailable and measured cases tested. The current adapter represents missing data as an empty array. |
| T12 | Same | `app/platform/support/page.tsx` labels all four counts “in the newest 50 cases”. | A full backlog count requires Devin’s read. |
| T13 · `dd7bd78c` | Copy complete, behavior pending | Two catalogue entries identify the denied page and the role that can grant access. | Tested interpolation in all locales. Antigravity owns the route and response. |

**Catalogue files.** The two columns describe every changed message file. Platform admin has 36 changed keys per locale across T5, T6, T7, T12 and T13. Help center has nine per locale for T15 covering the form, receipt, uncertain states and follow-up. The page promises no confirmation message, delivery channel or response time.

| `apps/platform-admin/messages/` | `apps/help-center/messages/` |
| --- | --- |
| `ar.json` | `ar.json` |
| `de.json` | `de.json` |
| `en.json` | `en.json` |
| `es.json` | `es.json` |
| `fr.json` | `fr.json` |
| `hi.json` | `hi.json` |
| `ja.json` | `ja.json` |
| `ko.json` | `ko.json` |
| `pt.json` | `pt.json` |
| `zh.json` | `zh.json` |

**Phase A.** Complete for design review. All files are in [the staff sample folder](../../../design/samples/2026-12-staff/). Open the [width viewer](../../../design/samples/2026-12-staff/sizes.html) from a checkout. Only fictional records and local actions appear. No application file is part of this sample commit.

| File | Review coverage |
| --- | --- |
| `README.md` | Entry points for all 23 views, proposed decisions and local verification instructions. |
| `index.html` | Offline review with the embedded official logo. |
| `sizes.html` | 1440, 1024, 768 and 390 px frames with one branded page inside. |
| `staff.js` | English and Arabic navigation, six alternate states and the two options for choice 14. |
| `staff.css` | D14 shell adjustments, reading order, responsive controls and field spacing. |
| `views.js` | Password and Okta sign-in with verification, Security registers, public incident update, team-filtered log, Care and Engineering. |
| `records.js` | Lead, organization and case records, logged outreach and follow-up, public and internal entries, hand-off and pipeline. |
| `records.css` | Record layout, timeline, private note treatment and responsive board. |
| `commerce.js` | Price campaign, code request and funnel, second approval with reason and receipt, pilot, deployment, provisioning and export. |
| `commerce.css` | Editor fields, stages, verification and receipts. |
| `customer.js` | Contact and case status, decline, consent, viewing banner, revocation, expiry, plan code and quote email. |
| `customer.css` | Public forms, status, consent and price layouts. |
| `GLOSSARY.md` | Record distinctions and plain-language handling of services, reason codes, unknown values and enums. |
| `glossary.json` | Proposed catalogue of 20 labels in ten locales for adoption after the gate. |
| `MIGRATION.md` | Ordered mapping of 80 platform pages plus two login pages. The render-error fixture is explicitly excluded. Includes 21 original field styles plus T7’s field class, 22 dialog declarations in 15 files and two ReadFailure components. |
| `verify-inventory.mjs` | Checks the route list, parts, field styles, dialogs, failures and glossary against source. |
| `verify.py` | Offline layout, navigation, direction, logo pin, restricted state, overflow and target checks. |
| `verify-flows.py` | Offline interaction checks including both sign-ins, local receipts, consent and keyboard navigation. |

### 3. Verification

The checkout was sparse. GitHub blob IDs were checked for the changed source and catalogues. The browser ran against the design files on disk with networking disabled. The application checks used isolated local dependencies, simulated reads and fictional fixtures. No production test file changed. The local harness paths in this section describe the evidence run and are outside the repository.

| Command or suite | Baseline passed / failed | Candidate passed / failed |
| --- | ---: | ---: |
| `node copy/verify.cjs T15` | 0 / 20 | 20 / 0 |
| `node copy/verify.cjs T5` | 4 / 15 | 19 / 0 |
| `node copy/verify.cjs T6` | 1 / 11 | 12 / 0 |
| T7 new cases from `t7/run.sh` | 2 / 22 | 24 / 0 |
| `node --test states/check.cjs` for T12 | 30 / 20 | 50 / 0 |
| Same command for T13 | 0 / 10 | 10 / 0 |
| **Distinct focused cases** | **37 / 98** | **135 / 0** |
| Unmodified admin Vitest selection, seven files | 58 / 0 | 57 / 1 |
| Unmodified help center Vitest selection, two files | 15 / 0 | 15 / 0 |
| Four existing audit and grid suites, `t7/harness/existing.sh` | 36 / 0 | 36 / 0 |
| Section state and provenance units on T7 before and after the follow-up | 22 / 0 | 22 / 0 |
| `pnpm --filter @aivo/admin-ui test` | 101 / 0 | 101 / 0 |

The copy command took `base` or the candidate checkout as its last argument. The states command used the matching `REPO`. For T7, `./run.sh base` and `./run.sh final` gave 13/35 and 35/35 including 11 existing tests already counted in the four suites. The intermediate T7 revision passed 31/35. Four new failures covered local summary times, hydration and stale metadata during pending and failed requests. Scoped `tsc --noEmit` and ESLint passed. The BFF check covered 237 sites and 272 requests on both versions.

The seven platform files cover catalogue parity, deal and order actions, provisioning, pilot actions and layout, compliance evidence and rendering. The help center files cover catalogue parity and request confirmation. The one failing assertion in the candidate is reproducible with the unchanged selector. In a separate scratch copy, requiring “Mark as issued” and rejecting “Issue to customer” while retaining the click and step-up assertions gave 57/58 on base and 58/58 on the candidate. Additional proposed cases in that isolated copy gave 57/61 to 61/61 for platform and 15/20 to 20/20 for help. The latter required a local UI module substitute in the sparse harness. These exploratory counts overlap and do not replace the unchanged test results.

| Repository command | Before and after |
| --- | --- |
| `node scripts/run-all-audits.mjs` | Failed both times. 32/67 passed and 35 failed, including ten missing findings files. Per-gate results, counts and failure reasons matched. |
| `node scripts/ci/check-design-ratchets.mjs` | Failed both times. The same 42 discrepancies were reported in the partial source tree. No ledger edits. |
| `pnpm turbo lint` | One available web task passed. The sparse checkout lacks the workspace lockfile. This does not establish full workspace lint. |
| `node scripts/ci/check-official-logo.mjs` | Passed with the existing open entries. The local sample verifier separately pins the staff image because the repository gate does not enumerate this folder. |
| `node packages/design-tokens/scripts/check-raw-colours.mjs` | Passed, 76 paths. |
| `pnpm prod:gaps` | Exit 0 with the same two P2 findings. The aggregate audit still treats them as blocking. |
| `pnpm check:admin-e2e-wiring` | Passed. |
| `node scripts/check-language-surface-copy.mjs` | Passed with zero blocking findings. |

Sample checks run under `design/samples/2026-12-staff` against the final files.

- `node verify-inventory.mjs` passed 6/6. The verifier alone without the maps passed 0/6. The maps against the pre-T7 source passed 5/6. The inventory check also rejected eight deliberate discrepancies in scratch.
- `python3 verify.py --chromium /tmp/chromium --shots <temporary-directory>` passed 460/460 with 184 screenshots and 4,286 control measurements. The first pass caught the read-only Finance renderer, Arabic field heights and open disclosure icons. A later pass caught an overlong English follow-up. Each was fixed in the draft. The expanded `--all-widths` run passed 1,288/1,288 checks, covering 184 default layouts, 1,104 state selections and 14,360 target measurements. The two runs overlap.
- `python3 verify-flows.py --chromium /tmp/chromium` passed 4/4 combinations of English and Arabic at 1440 and 390 px, including all four width presets.

### 4. Requests for the lead

1. Route the T5 test update to Antigravity per owner direction. In `apps/platform-admin/src/app/platform/leads/[leadId]/deal/__tests__/DealWorkspaceAndOrdersQueue.test.tsx`, replace the old lookup near line 215 with the exact new label, reject the old one and retain the click, version, step-up and Finance checks. Have Antigravity land the permanent Phase 0 regressions.
2. For T13, have Antigravity resolve `shell.nav.items.<navKey>` on the server and pass that translated page into `errors.consoleDeniedTitle` as `page`. Use `errors.consoleDeniedBody` for the grant role. The scoped client messages omit most nav labels. Keep login denials separate and verify no redirect or protected content.
3. Confirm the T1 release timetable with Devin and finance. If it will miss, change both the promo intro and discount note in all ten web catalogues before release. The interim wording should tell the parent to check the final total before paying. Have Devin confirm when support totals can replace the newest-50 disclosure.
4. Recheck the full workspace and signed-in journeys independently. Present both internal band options, the glossary and migration map with the other D18 decisions. Keep production settings, grants and flags with the lead.

### 5. Expected behavior and counterevidence

| Item | What the next checks should show | What would disprove it |
| --- | --- | --- |
| T1 | A reserved code reaches the checkout request and affects the final price once Devin’s fix lands. | A code appears on the card but is absent from the session request or price. |
| T5 | Marking a quote issued starts verification. An uncertain pilot prompts a list check. | The old selector still fails until updated. A second pilot, an automatic send claim or a blind retry would indicate a product problem. |
| T6 | The compliance notice describes what the page displays. | A localized notice still denies the existence of the register sources. |
| T7 | Local dates reach the API with inclusive bounds, actor role and zone appear, and old counts disappear during unsuccessful filters. | Shifted bounds, missing roles, stale totals or a failed request shown as empty. |
| T12 | Unavailable health has no numeric strip. Every support tile states its scope. | Zeroes on failure or a first page presented as a backlog. |
| T13 | Once wired, denied staff stay on the requested path and learn who grants access. | Redirect, a raw route key or protected data reaching a denied view. |
| T15 | Only a verified saved request gets a receipt. No version promises a reply or delivery time. | A false success or an email promise on any locale or error path. |
| Phase A | The 23 local examples remain reviewable in both directions. No application path or mobile behavior changes from the sample commit. | Any real request, broken narrow layout, missing official mark or app import from the samples. |

### 6. Remaining gaps

The service currently authorizes the register reads through a permission also held by DevOps and Engineering, as the lead recorded. Copy cannot enforce the proposed role boundary. No grants, services, routes, application test files, workflow files, flags or production settings were changed in this lane. Full installation, complete builds and suites, authenticated browser and assistive technology checks, mobile E2E, staging and production verification were not performed. The samples do not certify data persistence, real MFA, access control, discount application, email delivery or auditing across stores.
