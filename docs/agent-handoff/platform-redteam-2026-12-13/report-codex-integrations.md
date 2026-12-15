# D20 · School integrations

## Owner decisions for D20

On 2026-12-14 (Chicago), the owner approved proposals 1–7 and migrations 0516–0520 for implementation on the integration branch. The approval question explicitly excluded production changes and the deletion schedule.

> Yes, record proposals 1–7 and the recommended choices 2–10

The owner deferred selection of the first pilot district and provider.

> Defer the pilot selection to the lead’s plan

The owner previously chose “Canvas LMS only for now” and approved the [design samples](../../../design/samples/2026-12-integrations/index.html) at `cf0841682a02f153370fd0a31ad67c1cca2e7a0f`. The design approval was recorded in `d48d4191`. The lead owns the formal entry in [DECISIONS.md](DECISIONS.md).

### Approved implementation scope

The seven service commits were already on the branch at `b77a4d43abd751839907e8cea3ff6bc5c8e82ba5`. The table maps each approved proposal to its migration and commit. Differences between the proposals and code need review below.

| Proposal | Migration | Service commit |
| --- | --- | --- |
| [1. Verified Clever sign-in and optional district-enabled Google student sign-in](integrations/proposal-1-clever-signin.md) | [0516](../../../packages/db/drizzle/0516_user_external_identities.sql) | `625decc6` |
| [2. Imported assignments in the existing D16 syllabus review](integrations/proposal-2-syllabus-review.md) | None | `048558bf` |
| [3. Student matching and school review of unresolved records](integrations/proposal-3-student-matching.md) | [0519](../../../packages/db/drizzle/0519_student_match_queue.sql) | `0c393548` |
| [4. Nightly roster updates and reversible removals](integrations/proposal-4-roster-upkeep.md) | [0517](../../../packages/db/drizzle/0517_roster_sync_upkeep.sql) | `f3cf4119` |
| [5. Clever guardian names, emails, learner links and family notices](integrations/proposal-5-guardians.md) | [0518](../../../packages/db/drizzle/0518_roster_guardian_contacts_and_family_notices.sql) | `301f48a0` |
| [6. Disconnect, token revocation, scheduled deletion and receipts](integrations/proposal-6-disconnect.md) | [0520](../../../packages/db/drizzle/0520_integration_disconnect_receipts.sql) | `80f20ddf` |
| [7. Dedicated provider-token encryption key and rotation](integrations/proposal-7-encryption-key.md) | None | `8aac1c68` |

### Decisions by choice

The numbers follow [section 8 of the brief](integrations/BRIEF.md#8-open-choices-for-the-owner). Choices 2–10 adopt the recommendations.

| Choice | Direction |
| --- | --- |
| 1 | Include Canvas LMS alongside Clever and Google Classroom. Exclude Canva and proposal 9 for now. |
| 2 | District administrators connect providers. School administrators see status. Teachers see whether their class is connected and whom to ask. |
| 3 | Imported work can guide a lesson only after the teacher confirms the objective in D16. |
| 4 | Match within the district by SIS ID, then verified email. Proposal 3 also permits an existing link in the same tenant when both are absent. Send unresolved or ambiguous records to a school administrator. |
| 5 | Read assignment titles and descriptions only. Defer attachment contents and proposal 8 until a separate Google Drive scope review. |
| 6 | Verify Clever sign-in on the server for rostered students and teachers. Keep instant login closed. Proposal 1 excludes new badge or QR sign-in. |
| 7 | Record the district’s authorization basis before connecting. Give families a notice identifying the source and how to contact the school. Existing consent requirements stay in force. |
| 8 | Keep grade return off for teacher-authored work. Disclose grade return for Aivo-created assignments wherever enabled. |
| 9 | Use one administrator’s Google grant for the pilot and document which courses it covers. Domain-wide access is deferred. |
| 10 | Limit public claims to what works in production until Phase C passes. |
| 11 | Defer the first district and provider to the lead’s pilot plan. No pilot was selected or authorized to start. |
| 12 | Counsel decides how to describe the providers in the subprocessor disclosures. |

Counsel still needs to set the deletion schedule. The 30 days in the sample are illustrative. Keep `INTEGRATION_DISCONNECT_PURGE_ENABLED` unset. The owner must separately approve each production deployment, migration run, credential, secret, flag or tenant override.

## Requests for the lead

- Record the responses above in D20 with the date and the owner’s words, as [step 4 of the lead brief](integrations/prompt-claude-code.md) specifies. Include the sample approval, the five migrations and the pilot deferral. Leave the deletion schedule and choice 12 with counsel.
- **Guardian data.** Migration 0518 includes a nullable phone column. [The import service](../../../services/integration-svc/src/services/guardian-notices.ts) reads phone numbers and writes them on insert and update. [The test](../../../services/integration-svc/src/__tests__/d20-proposal5-guardians-and-family-notice.test.ts) expects phone extraction. Neither the proposal’s field list nor the approval question included phone collection. Ask Devin to omit phone values and test that they stay absent unless the owner explicitly extends the scope.
- **Student matching.** Ask Devin to show where email verification is enforced. [The matcher](../../../services/integration-svc/src/instructional/student-matching.ts) compares normalized email addresses without a visible verification check. Confirm that the existing-link fallback follows proposal 3 and that school administrators see only their school’s queue.
- **Web access.** Reconcile the [interaction spec](integrations/interaction-spec.md) with [the sign-in routes](../../../services/identity-svc/src/routes/verified-provider-sso.ts). The service implements `GET` start and callback routes under `/api/auth/sso/clever` and `/api/auth/sso/google/student`. The [web forwarding list](../../../apps/web/src/lib/services/bff-allowlist.ts) lacks those paths, `GET /api/integrations/connectors/:id/student-match-queue` and `POST /api/integrations/connectors/:id/student-match-queue/:itemId/resolve` from [connectors.ts](../../../services/integration-svc/src/routes/connectors.ts). Confirm the public callback registrations separately. Keep instant login closed.
- **Disconnect.** The existing `DELETE /api/integrations/disconnect/:connectionId` returns status and connection ID. It does not call [the receipt service](../../../services/integration-svc/src/services/disconnect-service.ts). Confirm the supported route and date source with Devin before wiring the button. Show the district, provider, records affected, preserved mastery history and actual deletion date. Require typed confirmation and block it when the date is unavailable. Report failed revocation or required provider action separately. Never display scheduled deletion as completed.

## Design status

The samples are approved. Phase B screen work follows the lead’s entry, the corresponding routes and Antigravity’s interactions. The [interaction report](report-antigravity-integrations.md) covers Phase 0 Clever controls and the Phase A specification. The design samples remain offline. No production behavior or consent change follows from this report.

## Verification of the decision record

I compared the handoff and sample README with the unedited files at `b77a4d43`. The previous design report was `d48d4191`. Only those two documents changed.

| Local check | Unedited | Updated |
| --- | --- | --- |
| Decision text, proposal and migration links, choices, exclusions and sample guidance | 1 of 15 passed. The links worked but the new answers were missing. | 15 of 15 passed |
| `python3 design/samples/2026-12-integrations/verify.py` with Chromium offline | 45 of 45 passed | 45 of 45 passed |
| `node --check` on the sample scripts | 5 of 5 passed | 5 of 5 passed |
| `node scripts/check-doc-hygiene.mjs` | 21 documents, 0 findings | 21 documents, 0 findings |
| `node scripts/run-all-audits.mjs` in the sparse checkout | 31 of 67 passed | 31 of 67 passed |

The sparse checkout contained 1,835 of 25,619 tracked paths. The same 36 audits failed on both runs. Public claims, document hygiene and store identity passed. Only a full checkout can establish release readiness. The tests used no live provider, district, native device or staging service.

I exercised the guardian extraction function with fictional values. It retained a phone number from either the contact record or the user record. With both fields absent it returned null. I inspected the two database assignments without writing to the database.

## Phase A history

I started from `b89bfa7c3b2d3ffff71a096579304c79bdde6499` on `integration/platform-redteam-2026-12-13`. I read the lead’s instructions at `b24d1aa1150a16bc4239f3492e0cfa31f3c7cebd` through `git show FETCH_HEAD`, without merging that branch.

## Deliverables

All paths below are relative to [the review folder](../../../design/samples/2026-12-integrations/).

| File | What to check |
| --- | --- |
| `README.md` | Walkthrough and limits of the proposed behavior. |
| `index.html` | Local entry with the complete approved Aivo logo. |
| `app.js` | Six views, a compact screen menu, a language switch, and a fresh scene on navigation. |
| `style.css` | D1 palette, type, focus indicators, responsive cards and dialogs. |
| `district.js` | District and read-only school views in English and Arabic. Provider availability, directions of sharing, authorization, error recovery, class links, sync results, disconnect and deletion. |
| `teacher.js` | D16 review and class links in English and Arabic. Teacher decisions include correction, confirmation, extra practice, and ignoring a suggestion. Unmatched work cannot be confirmed until the teacher selects an objective. |
| `teacher.css` | Review queue, compact assignment selection, confirmations and mirrored layout. |
| `learner.js` | Class, preparation and ordinary practice cues at four reading support levels. The class explanation names the teacher and objective. |
| `learner.css` | Four grade bands, low stimulation, CVI and 64 or 72 pixel learner targets. |
| `access.js` | Family notice, opt-out request text and adult, learner and youngest sign-in previews. The school receives nothing from the preview. |
| `access.css` | School sign-in sizes, badge guidance and the family notice at narrow widths. |
| `assets/clever.svg` | Original white Clever button. |
| `assets/google.png` | Original Google web and Android button. |
| `assets/google-ios.png` | Original Google iOS button. |
| `verify.py` | Offline Chromium checks, including provider hashes, teacher decisions, access boundaries and failure paths. |

## Brand sources

Checked December 14, 2026. The [Clever SSO assets](https://dev.clever.com/docs/clever-sso-assets) supply the [whole white button](https://files.readme.io/0f8d2318152e1f8b2c685bb3657628ba3a22cc0261ab36b065dc211f7bf7b85e-Clever-LIWC-InverseColors-Button-LogIn-WhiteBG-BlueText.svg). Its original label, icon and chevron remain inside the graphic. The sample ends before the [Clever sign-in exchange](https://dev.clever.com/docs/oauth-implementation). The youngest view follows [Clever’s student instructions](https://support.clever.com/hc/s/articles/360020354392?language=en_US). A child chooses Badge on Clever’s screen. The preview never opens a camera or draws a badge.

The [Google Identity guidelines](https://developers.google.com/identity/branding-guidelines) link to the [approved button archive](https://developers.google.com/static/identity/images/signin-assets.zip). The sample uses the full light, square, labeled PNGs at 4× from the Android + Web and iOS directories. Both scale proportionally and keep the supplied lettering, mark and spacing. Google receives the same button width as Clever. The accessible names match the labels. Signing in does not authorize Classroom data access.

## Phase A verification

| Check | Baseline | Review result |
| --- | --- | --- |
| `python3 verify.py` against the local page | Fails on the pre-sample tree because the entry page is absent | 45 of 45 screen and width combinations passed. The standalone offline copy also passed 45 of 45. Each run includes interactions. |
| `node --check` on the five sample scripts | No sample scripts | 5 passed, 0 failed |
| `node scripts/ci/check-official-logo.mjs` | Passed | Passed. A separate direct `checkBrandSample` call on the new page found 0 problems. |
| `node scripts/run-all-audits.mjs` on the available local snapshot | 46 of 67 before the store fix, 47 of 67 after it | 47 of 67 with the samples. The same 20 gates failed. No finding named a sample file. |

The widths were 1440, 1024, 768, 390 and 320 pixels. Nine screens include Arabic district, school and teacher variants. The checks run with the network offline and fail on an external request. Chromium exposed no local English speech voice. The caption fallback was verified. No native device, live account, provider sandbox or staging service was exercised.

The release runner used a partial local repository. Shell fetch could not authenticate, so I retrieved integration files and verified their Git object IDs through GitHub. The paired store snapshots each indexed 5,439 files. Only the App Store listing and the store README differed. Public claims was the only gate whose outcome changed. The 412-file scan went from three P1 findings to zero, with the same eight pre-existing holds. The store correction is `376a7a50708c1a4ca66f5e23553edca32f608801`. The two listings and both specifications were checked for damaged section signs. All 84 store copy checks and all six listing tests passed. No allowlist was changed. These results do not establish the full repository release count.

The failed checks in the sample run were `prod:gaps`, `prod:surface-contract`, `journeys:inventory`, `route:audit`, `rbac:audit`, `audit-trail:audit`, `backend:parity`, `billing:audit`, `rostering:audit`, `feature-flag:audit`, `i18n:call-sites`, `education-context:non-duplication`, `ports:contract`, `audit:model-program-truth`, `audit:model-serving-manifests`, `audit:network-policy-render`, `audit:no-large-weights`, `audit:release-scope`, `audit:support-profile-invariants`, `audit:guardrail-flags-render`. Both render checks lacked findings files. The snapshot omits service trees, infrastructure and other inputs. It cannot reproduce the lead’s full baseline.

## Expected results and remaining gaps

The [lead’s check](lead-status.md) confirmed zero public-claims findings and all three restored section marks in the store correction. The sample adds no runtime route, credentials, dependency or flag. No change to staging or native journeys is expected. Any provider request during offline review, district action on the school page, or confirmation of an unmatched objective would be a defect.

The grade examples assume the district has enabled grade return for Aivo-created assignments. The [Canvas guide](../../integrations/classroom-sync-canvas-setup.md) separates grade return through LTI from the read-only import. The [Google guide](../../integrations/classroom-sync-google-setup.md) describes read-only access by default. In Phase B the card must describe the active capabilities for that district.
