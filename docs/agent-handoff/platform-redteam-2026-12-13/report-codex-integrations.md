# D20 · School integrations · Phase A

## Revision and scope

The owner approved the [D20 design samples](../../../design/samples/2026-12-integrations/index.html) at `cf0841682a02f153370fd0a31ad67c1cca2e7a0f` on December 14, 2026. The owner chose Canvas LMS and excluded Canva for this phase.

Phase B remains gated on approval of the applicable proposals and answers to the remaining [D20 choices](integrations/BRIEF.md#8-open-choices-for-the-owner). Product work follows the routes and interaction behavior for each screen. The 30 days shown in the disconnect preview are an example. The deletion schedule still needs counsel’s decision.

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

## Local evidence

| Check | Baseline | Review result |
| --- | --- | --- |
| `python3 verify.py` against the local page | Fails on the pre-sample tree because the entry page is absent | 45 of 45 screen and width combinations passed. The standalone offline copy also passed 45 of 45. Each run includes interactions. |
| `node --check` on the five sample scripts | No sample scripts | 5 passed, 0 failed |
| `node scripts/ci/check-official-logo.mjs` | Passed | Passed. A separate direct `checkBrandSample` call on the new page found 0 problems. |
| `node scripts/run-all-audits.mjs` on the available local snapshot | 46 of 67 before the store fix, 47 of 67 after it | 47 of 67 with the samples. The same 20 gates failed. No finding named a sample file. |

The widths were 1440, 1024, 768, 390 and 320 pixels. Nine screens include Arabic district, school and teacher variants. The checks run with the network offline and fail on an external request. Chromium exposed no local English speech voice. The caption fallback was verified. No native device, live account, provider sandbox or staging service was exercised.

The release runner used a partial local repository. Shell fetch could not authenticate, so I retrieved integration files and verified their Git object IDs through GitHub. The paired store snapshots each indexed 5,439 files. Only the App Store listing and the store README differed. Public claims was the only gate whose outcome changed. The 412-file scan went from three P1 findings to zero, with the same eight pre-existing holds. The store correction is `376a7a50708c1a4ca66f5e23553edca32f608801`. The two listings and both specifications were checked for damaged section signs. All 84 store copy checks and all six listing tests passed. No allowlist was changed. These results do not establish the full repository release count.

The failed checks in the sample run were `prod:gaps`, `prod:surface-contract`, `journeys:inventory`, `route:audit`, `rbac:audit`, `audit-trail:audit`, `backend:parity`, `billing:audit`, `rostering:audit`, `feature-flag:audit`, `i18n:call-sites`, `education-context:non-duplication`, `ports:contract`, `audit:model-program-truth`, `audit:model-serving-manifests`, `audit:network-policy-render`, `audit:no-large-weights`, `audit:release-scope`, `audit:support-profile-invariants`, `audit:guardrail-flags-render`. Both render checks lacked findings files. The snapshot omits service trees, infrastructure and other inputs. It cannot reproduce the lead’s full baseline.

## Requests for the lead

- Record the sample approval and Canvas LMS choice in D20. Confirm the remaining decisions, including district authorization and grade return, before opening Phase B.
- Reconcile the approved disconnect layout with the [interaction spec](integrations/interaction-spec.md) and [proposal 6](integrations/proposal-6-disconnect.md). The implementation needs the district and provider names, typed confirmation, a statement that mastery history is preserved, and the actual deletion date. Block confirmation if the date is unavailable. Show any provider action or failed revocation separately from deletion. A scheduled job is distinct from a completed deletion receipt.
- Confirm the public callback and provider registrations against `infra/helm/aivo-service/values-production.yaml` lines 224–226. The sample copies `https://api.aivolearning.com/api/integrations/oauth/callback` exactly.
- Recheck the release count in the complete checkout. The local command exited 1 on both store snapshots. The matching public claims and store identity gates now pass.

## Expected results and remaining gaps

The [lead’s check](lead-status.md) confirmed zero public-claims findings and all three restored section marks in the store correction. The sample adds no runtime route, credentials, dependency or flag. No change to staging or native journeys is expected. Any provider request during offline review, district action on the school page, or confirmation of an unmatched objective would be a defect.

The preview assumes one district Google account, teacher confirmation, assignment titles and descriptions only, and grades sent back only for Aivo-created work. The grade examples assume the district has enabled that feature. The [Canvas guide](../../integrations/classroom-sync-canvas-setup.md) separates grade return through LTI from the read-only import. The [Google guide](../../integrations/classroom-sync-google-setup.md) describes read-only access by default. In Phase B the card must describe the active capabilities for that district. Routing, scope, matching, revocation, deletion and pilot decisions remain with their owners. Phase B has not started.
