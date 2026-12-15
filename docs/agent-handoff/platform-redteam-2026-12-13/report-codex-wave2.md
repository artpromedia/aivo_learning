# Wave 2 · Design foundation and learner experience

## Integration fixes and learner access · 13 December 2026

I started at `0cb05502e3bb262a9898a17faf10c0fdc626dd1f` and finished the implementation at `5d67e084263f82cb38d502f552feecb107f52188`. The report commit follows. All updates went to `integration/platform-redteam-2026-12-13` by fast-forward against the expected tip. I retained the intervening lead update `1feb89f8` and verified all 37 resulting paths against the remote blob hashes. No shared workflow, staging, release, feature switch or visual baseline changed.

| Item | Status | Result |
| --- | --- | --- |
| Finding 8 · D12 | Fixed in `d83a9549` | The official image has its own header. Navigation, settings and help remain beside it. All 30 captures match the originals byte for byte. |
| Finding 3 · F05 | Menu regression fixed in `0f3dd405`. F05 remains open | The district role can find Evidence again. The earlier closure of F05 is superseded. The platform move still needs its authorized read. |
| Finding 4 · CX2-1 | Fixed in `58c923c0` | The mobile parent suite pins the approved action colour. |
| Finding 5 · CX2-4 | Generator complete in `e76efe24`. Mobile regeneration pending | All 12 drawings resolve exactly to the approved masters with either theme. The committed mobile adapter still contains the old literals. |
| Finding 2 · CX2-2 | Fixed in `ee3fcd39`, awaiting lead verification | All 106 caller failures and nine JSX key errors cleared. Long action labels stay intact at phone width. |
| Home colours | Implemented in `d9dc2e3f` | The card stripe and Play gradient are gone. Both saved themes work. The existing Home still shows named tutors and a 56 px mission action. D12 replacement and sizing are separate work. |
| CX2-5 · D14 | Waiting for step 1 | I checked the shared types again after the lead update. The per-value states, comparison reasons, direction, series and panels are absent from `packages/admin-contracts/src/dashboard.ts` (blob `3881daca`). No dashboard product work or flag edits. |
| D13-R1 · CX2-2 | Web implementation complete in `808b294f`. Ledger pending | Both generated workspaces use the largest applicable minimum. Pre-K to grade 2 and unknown age use 72 px. Other grades have a 64 px floor. A larger provided or inherited minimum wins. |
| F22 · CX2-3 | Web root complete in `5d67e084` | Seven local font loaders reduced to four. Existing styles still resolve the older heading and body variables. Native registration stays with the mobile lane. |

### Files changed

| Repository path | Change |
| --- | --- |
| `design/samples/2026-12-clean/d12/check-guide.py` | Requires one image, no text and the expected digest. Checks navigation, help and home links in their new positions. |
| `design/samples/2026-12-clean/d12/index.html` | Separates Today navigation from the official learner mark. |
| `design/samples/2026-12-clean/d12/lesson.html` | Separates lesson actions and preserves the return link with display preferences. |
| `design/samples/2026-12-clean/d12/home-ar.html` | Preserves the mirrored Today layout with the same logo boundary. |
| `apps/web/src/components/shell/nav-config.tsx` | Restores the Evidence link for district administrators. |
| `apps/web/src/components/admin/v2/sections.ts` | Restores the district safety destination. |
| `apps/web/src/components/admin/shell/__tests__/admin-rail-nav.test.tsx` | Checks the district rail, sections, groups and phone destinations and excludes other roles. |
| `apps/mobile/src/__tests__/screens/mobile-parent/components.test.tsx` | Pins the change from `#6836AA` to `#6331C8` while retaining the focus assertion. |
| `packages/brand/scripts/cloud-coach-native.mjs` | Generates ART references and rejects theme drift or a colour missing from the Cloud Coach palette. |
| `packages/brand/src/cloud-coach-native.test.ts` | Checks deterministic generation, no raw colour values and exact drawing equality for both themes. |
| `packages/design-tokens/tokens.json` | Adds ten Cloud Coach colours to native illustration, including three access references. |
| `packages/design-tokens/src/generated/tokens.ts` | Regenerates both illustration palettes. Generated CSS stays identical. |
| `apps/web/src/components/admin/SafetyReviewQueue.test.tsx` | Checks actual button floors, one-line labels and the eight rendered delivery states. |
| `apps/web/src/components/admin/SafetyReviewQueue.tsx` | Wraps between actions and uses approved status colours without changing the decision logic. |
| `apps/web/src/components/admin/d01-safety-probe-queue-v4.test.tsx` | Checks both phone controls for minimum size and intact labels. |
| `apps/web/src/components/learner/lesson-shell/LearnerOutcomeSurfaces.test.tsx` | Verifies focus, forced colours, reduced motion and both size axes for every fixture. |
| `apps/web/src/components/learner/lesson-shell/LessonStateScreen.test.tsx` | Checks the sole primary destination, secondary variants and token-backed identity fixture. |
| `apps/web/src/components/primitives/Primitives.test.tsx` | Keys each JSX example and reuses the stylesheet checks. |
| `apps/web/src/components/primitives/primitiveStyles.test-utils.ts` | Matches CSS module rules against mounted controls and resolves the shared floor tokens. |
| `apps/web/src/components/teacher/TeacherHomeV2.partial-failure.test.tsx` | Checks the outline variant on retry. |
| `apps/web/src/components/teacher/curriculum/__tests__/SourceReview.test.tsx` | Checks the tone on the rendered status badge. |
| `packages/design-tokens/scripts/check-raw-colours.mjs` | Extends F06 and F07 coverage from 27 to 48 paths. No entries removed. |
| `apps/web/src/components/learner/home/MissionCard.tsx` | Removes the gradient stripe, applies the neutral card treatment and a solid violet action. |
| `apps/web/src/components/learner/home/MissionCard.test.tsx` | Checks the card, action and absence of gradients. |
| `apps/web/src/components/learner/LearnerHomeV2.tsx` | Applies the solid action and token colours to Play, support and status elements. |
| `apps/web/src/components/learner/LearnerHomeV2.test.tsx` | Checks the destination, action paint, minimum and absence of gradients. |
| `apps/web/src/components/learner/LearnerAppShell.theme.test.ts` | Compiles both saved preferences with the app Tailwind config and asserts their actual background declarations. |
| `apps/web/src/lib/theme/learner-shell-theme.ts` | Gives classic a valid canvas while preserving both theme hooks. |
| `apps/web/src/components/learner/lesson-shell/GeneratedAccessControls.css` | Scopes size, wrapping, fieldsets, text areas and communication grids to generated work. |
| `apps/web/src/components/learner/lesson-shell/GeneratedAccessControls.tsx` | Combines the register, learner floor and supplied minimum at the workspace boundary. |
| `apps/web/src/components/learner/lesson-shell/GeneratedActions.access.test.tsx` | Adds twelve tests covering both paths, all four registers, larger targets and unknown age. |
| `apps/web/src/components/learner/lesson-shell/GeneratedActivityWorkspace.tsx` | Applies the size settings to the activity root. |
| `apps/web/src/components/learner/lesson-shell/GeneratedStudioWorkspace.tsx` | Applies the same rules to the Studio root and its recovery states. |
| `apps/web/src/components/learner/lesson-shell/StepActivity.tsx` | Passes age and an optional minimum to each generated path without using content difficulty. |
| `apps/web/src/app/layout.tsx` | Removes the Manrope, DM Sans and Quicksand loaders and associated document classes. |
| `apps/web/src/app/globals.css` | Maps legacy variables to the active heading and body stacks for four remaining stylesheet consumers. |
| `packages/design-tokens/src/clients.test.ts` | Checks remaining loader files and aliases under rounded and reading preferences. |

### Local verification

I used source files pinned to the integration revision, with disposable package installs and offline fixtures. Counts below are scoped to these checks. No full monorepo run took place here.

| Command or check | Before | After |
| --- | --- | --- |
| `node scripts/ci/check-official-logo.mjs` and `node --test scripts/ci/__tests__/check-official-logo.test.mjs` | Three D12 header findings. 13 tests passed, one failed | All 44 HTML files present. Nine learner samples, four headers, six official images and the bundled copy pass. 14 tests passed. |
| `python check-guide.py` in D12 with offline Chromium | Original 110 passed. New logo-only assertion fails against the old Today page | 110 passed. Zero page errors or external requests. Compared 30 PNGs at 320, 390, 834, 1112 and 1440 px. |
| `python verify.py` in D12 with the catalogue root supplied | 116 layouts, 1,869 targets, eight prints, zero errors | Same counts and zero errors |
| `node scripts/check-admin-e2e-wiring.mjs` | One P1 for Evidence, exit 1 | Zero findings, exit 0 |
| `node scripts/check-prod-gaps.mjs` | One P2 for Evidence, exit 0 but the JSON still listed it | Zero findings, exit 0 |
| Web `vitest run` on admin-rail-nav, admin-nav-coverage and nav-config.non-admin | 23 passed. Updated expectations alone gave 21 passes and two failures | 23 passed |
| Mobile `npm run test:components -- --runInBand --runTestsByPath src/__tests__/screens/mobile-parent/components.test.tsx` | Eight passed, one failed | Nine passed |
| Brand and design tokens, `vitest run` in each package | 86 and 76 passed. New tests alone failed once in brand and twice in tokens | 87 and 78 passed, including Node 22.22.1 and Vitest 4.1.9 |
| `node packages/design-tokens/scripts/build-tokens.mjs --check` and `tsc --noEmit` in brand and tokens | Generated outputs current. Token typecheck clean | Generated outputs current, both typechecks clean. Generated CSS unchanged. |
| Mobile `npm run audit:design -- --json` and Jest `CloudCoachArt.test.tsx` in isolated copies | 340 findings. Six component tests passed | Generated sample had zero findings and six passes. 424 references include the 84 previously exempt white fills. |
| Web `vitest run` on the six finding 2 callers and Primitives | 179 passed, 106 failed | 285 passed |
| Web `vitest run` on MissionCard, LearnerHomeV2 and LearnerAppShell.theme | 42 passed. New assertions against old product gave 41 passes and three failures | 44 passed. Both shell declarations compiled in Tailwind 3.4.19. |
| Web `vitest run` on GeneratedActions.access and GeneratedWorkspace | 27 passed. Updated tests alone gave 27 passes and 12 failures | 39 passed. Removing minimum block size in a disposable copy failed all 12 new cases again. |
| ESLint 8.57.1 with the web Next configuration | Nine JSX key errors and three hook warnings in 23 existing TS/TSX paths | Zero errors and the same three warnings in 24 paths |
| `node packages/design-tokens/scripts/check-raw-colours.mjs` and its two node tests | 27 paths clean, two passed. New paths exposed 19 literals in caller files and 30 in the Home set before migration | 48 paths clean, two passed |
| `node scripts/ci/check-design-system.mjs` and `node scripts/ci/check-no-large-weights.mjs` | No pre-change combined run here | Both passed on the available files. The size check covered a 56-file tracked subset including this report. No exemption added. The largest changed file is 566,222 bytes. |

The navigation run used all 113 distinct destinations behind 114 links, including 47 admin pages. It covered 63 of 249 admin TypeScript files. It cannot certify unrelated pages or API handlers. I checked the result files as well as the exit codes. The earlier menu change left endpoint authorization unchanged.

The final combined web run passed 352 of 352 tests across 13 suites with Node 22.22.1, Vitest 2.1.9, jsdom 29.1.1 and Tailwind 3.4.19. That total includes the 285 callers and primitives, 23 navigation and 44 Home tests above. The two generated workspace suites ran separately with the real generated paths and access providers. The local resolver excludes unrelated, unavailable lesson types and throws if they are used.

**Caller regression checks.** The original failures were 96 learner outcome cases, three safety queue cases, one phone queue case, one gate screen case, four source review cases and one teacher retry case. Separate negative runs removed keyboard focus, reduced-motion transition and the 64 px floor. Each caused 96 failures. Removing minimum block size caused 100. Reducing the adult target to 43 px caused four. Removing the label rule caused two. Making suppressed text the same colour as its background broke both state checks. In Chromium the eight delivery states measured 4.70:1 to 6.16:1. Both actions stayed on one line each at 390 px with labels from all ten locales, including Arabic.

**Home and fonts.** I measured the rendered React content with the shell classes and local stylesheets in import order. The invalid classic gradient left the shell transparent over a body pixel of `#F9F8FE`. Both preferences now paint `#F9F8FE` directly. Classic sensory focus now uses the intended `#F3F2EF`. The mission stripe and Play gradient used `#7C3AED` to `#6D28D9`. Both primary actions now show white on solid `#6331C8` at 7.49:1. The 64 offline cases covered eight viewports, two compositions, both themes and both revisions. All 160 control comparisons preserved position, size, text and links. Separately, 560 of 560 computed font families matched across seven consumers, ten locales, two themes and four preference combinations. The font checks covered computed families. I did not measure downloaded bytes or verify individual glyphs. The six stored Home screenshot names are in the Home commit. The settled fixture uses TodayPlanCard. No stored images changed.

### D13-R1 measurements

I used the generated contract fixtures, projection, learner-work and Studio renderers, the lead's unchanged React harness and its control measurement function. The local build used `node realization.cjs`, `node build.cjs` and `python probe.py all` as disposable wrappers. There were 27 projected activities from 11 templates, all four registers and the applicable access presentations. The official suite in a full checkout is still required.

| Viewport | Cells below floor before | Cells below floor after | Enabled controls after | Horizontal overflow after |
| --- | ---: | ---: | ---: | ---: |
| 390 × 844 | 694 of 736 | 0 of 736 | 6,588 | 0 |
| 834 × 1112 | Unmeasured | 0 of 736 | 6,588 | 0 |
| 1112 × 834 | Unmeasured | 0 of 736 | 6,588 | 0 |
| 1280 × 800 | 694 of 736 | 0 of 736 | 6,588 | 0 |

The 1,472 phone and desktop cases improved from 84 passing size checks to 1,472. All 368 early-register cells measured at least 72 px. The rest measured at least 64 px. I repeated those views with English fixture text in RTL and an inherited 96 px floor. All 13,176 controls cleared it without horizontal scrolling. A local axe scan on 524 distinct rendered signatures at each of the two standard widths found zero serious or critical violations. These checks do not measure the eye-gaze activation area or replace device checks.

### Requests for the lead, expected results and gaps

1. Recheck the changed paths on the full installation, including lint, web typecheck, release audits, platform admin, mobile typecheck and mobile suites. Expect zero finding 2 to 4 or 8 regressions. A recurring missing Evidence link, typed-header warning or old utility-class failure identifies the affected change above. In this sparse checkout the caller typecheck had 147 diagnostics on each revision, the generated paths had 125 on each and the Home theme scope had zero. Normalized comparisons found no new diagnostics. Missing imports and dependent types prevent a clean full web result. The existing hook warnings are in the two generated workspaces and StepActivity. No staging, signed-in browser session, hardware or production check was run.
2. Antigravity can regenerate `apps/mobile/src/components/CloudCoachArt.tsx` with `node packages/brand/scripts/cloud-coach-native.mjs`, compare stdout using `cmp`, then run the full mobile design audit and component tests. Sample SHA-256 `8348b87b42dd637b74435f8de08cb46a092aa03bba768846a3ecf057c221fe1f`. Expect the 340 findings to persist on the committed adapter until regeneration. If they persist afterward, check parity and the ART import. No change to fixtures or Mobile E2E counts is expected.
3. Run `npx playwright test tests/ui/render-matrix.ui.spec.ts --project=ui-chromium` from `e2e` locally. If reproduced, remove exactly the three `D13-R1` entries from `scripts/ci/render-matrix/open-cells.json` as part of integration. This file is reserved to the lead. Leave D13-R2 dwell and D13-R3 mobile alone. A 44 px button or 49.8 px Studio choice would indicate a missing workspace root or stylesheet. The lesson host and harness can supply `minTargetPx` when DV2-9 provides the validated field. The current server response does not carry it.
4. Confirm step 1 in the D14 work order when the shared dashboard types land. The four dashboards and plan review queue still depend on the documented order. No sponsor access, privacy or query changes were made. The current named Home remains until the subject-led Today sample is reviewed and the applicable learner gates open. The 56 px action on existing Home is outside the generated-workspace measurements. The design-system preparation follows acceptance of CX2-1 and CX2-2. Handwriting stays on its separate branch and gates.

## One Cloud Coach across subjects · 13 December 2026

[Review Today, the lesson and Homework help](../../../design/samples/2026-12-clean/d12/Aivo-One-Guide.pdf) · [Open the linked preview](../../../design/samples/2026-12-clean/d12/index.html) · [Review all 16 subject areas](../../../design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Design.pdf).

The owner clarified that separate tutors no longer lead the learner experience. I applied D12 items 1, 2 and 8. The subject and topic identify the work. Cloud Coach is the only learner-facing guide. The subject identities remain internal for existing routes, entitlements and service contracts. Homework help is the only conversational example. This supersedes the hold on tutor labels in my earlier reports and the visual examples from the colour-only Home patch. Do not integrate that patch as a complete Home design. It still shows legacy personas.

Started at `fa633eb845d6c8c2818a435fef8d7565bae7165c`. I checked the lead's intervening update at `511bbbf2314cae52d3434241cb15db7bbc94c42a` before publishing. The design commits are `d72935ecb51a46dfabf403c0e538cb161c3914ee` and `f234be1d76949c7b06ec27fdd7dd00ef5b957061`. A report-only commit follows.

### Changed design files

Paths below are relative to `design/samples/2026-12-clean/`. The changes are review samples. They do not change product code.

| File | Result |
| --- | --- |
| adaptive-explore/Aivo-Adaptive-Explore.html | Subject labels replace named personas in headings, board and selector names, the title and six presets. Internal routing and access policies are unchanged. |
| adaptive-explore/check-tutors.py | Retains all roster and routing checks. Asserts subject names, assistive labels, visible text and presets across the access matrix. |
| adaptive-explore/review.py | Removes persona names from review titles, captions and explanations. |
| adaptive-explore/Aivo-Adaptive-Design.pdf | Regenerated 24 pages with 84 captures and 24 official header marks, 4,658,902 bytes. |
| adaptive-explore/README.md | Lists subjects, routes and activities. |
| adaptive-explore/CHECKLIST.md | Records the negative control and reviewed HTML digest. |
| adaptive-explore/tutors.json | Includes the 16 subject-label checks. |
| adaptive-explore/results.json | Updated verification digest after the geometry and interaction run. |
| adaptive-explore/policy.json | Updated digest after structured practice and independent checks. |
| adaptive-explore/contrast.json | Updated digest after text and icon checks. |
| d12/index.html | CX1-2 item 1. Today has the official logo, four destinations, one Start, an original vector fraction diagram, three supports and Display. No character on Home. |
| d12/home-ar.html | Mirrored Arabic Home with a fixed mathematical direction. Linked activity pages are in English. |
| d12/lesson.html | CX1-2 item 2. A reversible number-line example, visible on phones, a collapsible path, an embedded audio prompt and five fixed Cloud Coach actions. No chat or grading. |
| d12/subjects.html | Links Today and Math → Fractions and decimals → Explore the number line. |
| d12/homework.html | Links Today and visually removes the repeated first speaker label while keeping its accessible text. |
| d12/handwriting.html | Links Today and updates the scope notice. |
| d12/check-guide.py | Tests the paired Home directions, fixed help, local choice review, display variants, branding, focus order and links. |
| d12/Aivo-One-Guide.pdf | Eight pages with 16 captures across the two tablet orientations, phone and desktop. |
| d12/Aivo-D12-Review.pdf | Refreshed 32 captures for the linked samples across 16 pages. |
| ART.md | CX1-2 item 10. Removes the planned set of 70 tutor portraits, keeps six pilot assets and the estimate for the remaining 474 scene and kit treatments. |
| CHECKLIST.md | Points reviewers to the new examples, measurements, keyboard order, commands and limits. |

### Local checks

- The old subject gallery passed its original check. The revised `python check-tutors.py` failed on the old persona-prefixed selectors. It passed the final 16 subject labels, 5,376 grade and access combinations, 64 interactions, 64 switch paths, 64 older-learner hints and 175 decoded clips. A separate print check passed 46 views.
- In adaptive-explore, `python check.py` passed 8,520 layouts, 3,136 interaction states and 16 brand checks. `python check-policy.py` passed 1,380 structured, 40 independent and 284 held cases. `python contrast.py` passed 2,556 views. `node check-contracts.mjs` matched seven fixtures with 299 expected rejections and 280 generated checks. `node check-repository.mjs` passed 672 planner cases using the local package build. The JSON results retain their prior counts. `python review.py` passed the same 24-page and 84-capture assertions and the file-size check.
- In d12, `python check-guide.py` failed on the older Home logo and on a separate copy with the former persona label restored. The final run passed 110 layouts at 320, 390, 834, 1112 and 1440 px. `python verify.py --export <output>` passed 116 layouts, 1,869 controls and eight printouts, up from 1,861 controls on the previous version. Zero external requests or page errors in both runs. The local sparse `node scripts/ci/check-no-large-weights.mjs` run passed with zero violations.

### Requests for the lead and limits

Please close the outstanding learner tutor-name question in lead-status under D12 and point reviewers to the linked samples above. The earlier root Home and lesson files remain historical sources. The separate activity gallery tests its own activity controls. The five-action shell is in d12/lesson.html. Future learner integration should use the single guide with subject expertise behind it, including the accessible names. Preserve the internal registry and IDs. Review the new samples before assigning any product changes that depend on them.

No change to service contracts, scoring, the Virtual Brain, mobile, live sessions or CI is expected. No new product lane is assumed. Physical assistive technology, native devices, Arabic language review and live services remain unverified. Existing integration findings stay separate.

## Learner colour review · 13 December 2026

Starting SHA `10554190ed4b0087bd7f29c7589a278406d07279`. Design evidence commit `7f69dd57939abf49390a36b7ec1bc3daad4c11e9`. A report-only commit follows. [Updated review, 16 pages](../../../design/samples/2026-12-clean/d12/Aivo-D12-Review.pdf).

The approved Home sample renders a solid `#6331C8` Start action in both tablet orientations. The visible depth comes from a soft shadow. I compared the rendered original CSS with the learner samples. The three D12 samples already had solid fills. The differences were the tint of secondary controls, selected tabs, shadows and the portrait header.

| File in design/samples/2026-12-clean | Change |
| --- | --- |
| d12/subjects.html | Neutral icon tiles and selected tab. All four destinations fit at 834 px. |
| d12/homework.html | Neutral source controls and prompt backgrounds. The primary action uses the Home shadow. |
| d12/handwriting.html | Neutral tools and choice labels. The header, panels and primary action match the same reference. |
| d12/verify.py | Check rendered fills, gradients, shadows, visible destinations and keyboard focus order. |
| d12/Aivo-D12-Review.pdf | Refreshed 32 browser captures and retained all 16 official page marks. Same page text, 3,067,783 bytes. |
| CHECKLIST.md | Recorded measurements, contrast ratios and the reference treatment. |

### Local verification

- `python d12/verify.py --export <output>` passed all 12 combinations before the change, with 110 layouts, 1,660 controls and eight printouts. The new check failed on the original Subjects icon colours. With the changes, all 12 combinations passed with 116 layouts, 1,861 controls, eight printouts and zero page errors or external requests. Tested offline in Chromium at 390, 834, 1112 and 1440 px. Quiet mode removes decorative shadows.
- The token package baseline passed 76 tests in nine files. No tokens changed. `node scripts/ci/check-no-large-weights.mjs` passed its self-test and found zero violations in the local sparse checkout. No allowlist change.

### Requests for the lead

The existing web Home has a gradient stripe in `apps/web/src/components/learner/home/MissionCard.tsx` and a gradient Play action in `apps/web/src/components/learner/LearnerHomeV2.tsx`. In the classic preference, the compiled background-colour rule from `apps/web/src/lib/theme/learner-shell-theme.ts` is invalid and Chromium leaves the shell transparent. Please assign those paths and their adjacent MissionCard, LearnerHomeV2 and LearnerAppShell theme tests for a colour-only correction. Remove the stripe, use the card shadow, use the solid learner accent for primary actions and apply the canvas token under both saved preferences.

The owner has a separate local patch for review. Three focused web suites passed 42 tests on the base. Running the updated tests on the base gave 41 passes and three expected failures. The patch passed 44 tests and 16 offline browser combinations using the rendered components and compiled styles. The existing mission action in this fixture is 56 px tall. The patch leaves that sizing issue for the target-size pass. No signed-in, native or staging verification took place.

This commit changes static evidence only. No change is expected in deployed screens, mobile journeys or the outstanding integration findings. Items 1, 2 and 10 remain on hold. A return of the previous tints or gradient backgrounds in the three samples should fail the local check.

## Delivery on 13 December 2026

**Review the [32 screen captures](../../../design/samples/2026-12-clean/d12/Aivo-D12-Review.pdf)** or open [Subjects](../../../design/samples/2026-12-clean/d12/subjects.html), [Homework help](../../../design/samples/2026-12-clean/d12/homework.html) and [Handwriting practice](../../../design/samples/2026-12-clean/d12/handwriting.html) locally in the same folder. The [letters](../../../design/samples/2026-12-clean/d12/letters.pdf) and [counting](../../../design/samples/2026-12-clean/d12/numbers.pdf) sheets print separately. [D11 review](../../../design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Design.pdf) retains 24 pages and 84 captures.

Starting SHA `dd1e7172314c65103a559dcad1969f95d4a9e5c0`. Last implementation and evidence SHA before this report `5cee3ffb51b972e13f30abf63f9cba907826e36f`. The report-only commit follows it. All changes went to `integration/platform-redteam-2026-12-13` through expected-head fast forwards. The following entries supersede the older status below for these items. The lead's render matrix, workflows and CODEOWNERS were left alone.

| Item | Status and commit | Evidence and limitations |
| --- | --- | --- |
| D11-R12 | Closed · `5c66ba18` | JPEG quality 89 to 77 in the original browser capture pipeline. 6,140,027 to 4,709,087 bytes, leaving 533,793 bytes under 5 MiB. Same extracted text, dimensions, 84 screenshots and 24 page marks. No allowlist edit. |
| CX1-4 follow-ups | Closed · `cff19e0a` | 107 visual overlaps, 3,477 other keys, dependency filters covering every row, alternate rules and all 16 sample relationships. All eight activity copy maps live only in reviewer details. No learner or planner change. |
| CX2-1 | Foundation implemented · `fd46e215` and `2675f0b7` | Shared source, generated CSS and native objects, Inter, local Noto Sans Arabic, script fallbacks, reading and rounded options, contrast, learner and operator tokens. Both saved themes retain their keys. A second browser pass caught an inherited adult action on the warm learner shell. The follow-up restores violet Start while keeping adult primary actions ink. Native font registration remains open. |
| CX2-2 and D11-R2 | Closed in scope · `863b91da` | Nine primitives preserve public props and add an optional register. The real translated brand component appears in embedded and standalone headers. Removed only the D11-R2 open marker as required by the lead. Antigravity separately registered the native lesson and labelled the mobile identity. All four registered headers pass. |
| CX2-3 | F03, F04 cleanup and F05 closed · `a558007d` | Exact casing changes in 20 web access values and 60 mobile values. Customer navigation no longer advertises the evidence route. Authorization is unchanged. The unused panel is gone. F06 and F07 cover the 27 adopted source paths. The broader backlog, enforcement in CI and F22 font bootstrap cleanup remain open. |
| CX1-2 items 13, 15, 16 | Samples complete · `5cee3ffb` | English, offline, with responsive captures and original local examples. Ten default subjects and six adult options. The catalogue filter excludes drafts, review flags and unsuitable wording. Math has 17 eligible topic areas, with calculus and AP statistics omitted. No tutor-name decision assumed. Items 1, 2 and 10 remain on hold. |

### Verification and baseline

The workspace contained selected sources. I read the remote integration head and checked original blobs by Git object ID. I used local package dependencies with verified additional source files. Results below apply to the files available in that checkout. No remote tests, credentials, native hardware, private preview publication or rollout were used.

| Command or test group | Starting or negative control | Final result |
| --- | --- | --- |
| `python review.py`, PDF inspection and `node scripts/ci/check-no-large-weights.mjs` | 1 failure on the 6,140,027-byte PDF | Self-test passed and 0 failures. The CLI used a local Git index with the six real pinned files and candidate binaries. I also ran the unchanged evaluator against the sizes and extensions of all 24,423 starting paths and 24,456 paths at the evidence commit, checking the six pins from the actual bytes. No other oversized or prohibited files emerged. |
| `python check-overlap.py`, `python check-mapping.py` | Changed key detected. Old HTML failed on the missing choose map. | 107 exact matches, 33 layouts plus draft isolation, no external requests or browser errors. |
| `python verify.py`, `python matrix.py`, `node verify-contract.mjs`, `node verify-passage.mjs` in activity-sheets | Prior evidence accepted by the lead | All four passed from an isolated copy with its sibling art. 6,375 layouts and 48,640 targets across five widths. 3,584 links, 168 plans, 42 six-to-four results, 244 passage segments. |
| `pnpm --filter @aivo/design-tokens test`, package typecheck and generator `--check` | 67 passed. Three new palette checks and four client checks failed against the old source. The later Start regression failed against the first warm treatment. | 76 passed, 0 failed in nine suites. TypeScript and generation were clean. Forty browser style checks covered two stored modes, ten locales and two web clients. Thirty more covered Start, adult context and contrast. |
| `pnpm --filter @aivo/web test` with the affected test paths | 66 passed across seven existing files. The old components failed 39 new primitive cases and four header cases. The audit regression run had 13 web failures. | 123 passed, 0 failed across ten files after restoring the original product images. The existing jsdom navigation warning also occurs on the base. |
| `pnpm --filter @aivo/platform-admin test` | 77 passed in six available files. The removal check failed with the old panel present. | 78 passed, 0 failed in seven available files after restoring the original login dependencies. |
| `npm test` in mobile and the workspace-theme React Native Jest suite | 7 Node passes. Three existing theme checks passed. All four updated cases failed against old code. | 7 Node passes, 0 failures in available files. Four Jest passes per platform preset, 0 failures. No device claims. |
| `pnpm --filter @aivo/web typecheck` and mobile `npm run typecheck` | 69 web diagnostics and 2 native diagnostics | 68 web diagnostics, each reproduced on base, including missing application modules and workspace declarations. Two native diagnostics about missing Expo configuration and bundler mode persisted. A separate strict no-emit check using actual package sources passed for the primitives, header, navigation, brand and SEO tests and dependency graph. Full application typechecks remain unverified. |
| `node scripts/ci/check-official-logo.mjs`, its Node tests and `node scripts/ci/check-design-system.mjs` | One of three headers complete on the starting SHA. Design system passed over available files. | Six original assets, one mobile copy, six learner samples and four of four registered headers passed. 14 logo self-tests passed. Design system passed over available files without adding waivers. |
| `node packages/design-tokens/scripts/check-raw-colours.mjs` and adjacent `node --test` | Six raw values found in the original native theme test. The planted-colour test also rejects short and alpha forms. | 27 adopted files clean. Two self-tests passed. This is a local check awaiting lead wiring. |
| Local Chromium probes | Missing lesson logo on the base | 48 header layouts at 390, 834, 1112 and 1440 px in English and Arabic, embedded and standalone, with three target settings. Four primitive layouts at 48, 64, 72 and 90 px included RTL, keyboard focus, modal portals, forced colours and reduced motion. |
| `python d12/verify.py --export /tmp/aivo-d12` from the sample root | Missing sample on the original tree | 12 of 12 surface and width pairs, 110 rendered layouts, 1,660 controls, eight single-page print renders, 0 errors and 0 external requests. The [checklist](../../../design/samples/2026-12-clean/CHECKLIST.md#d12-review--13-december-2026) records contrast, states, keyboard order and exact coverage. |

The initial pnpm invocations attempted automatic installation and stopped at an absent workspace dependency. The measured runs used pnpm with `--config.verify-deps-before-run=false` to reuse installed dependencies. All selected test commands and assertions ran. No full monorepo build was available.

### Requests for the lead and expected results

1. Run full install, typechecks and suites in the complete checkout. The changed surface tests should pass. A fresh error on a changed component with all package declarations present requires investigation in this lane. The large-file and official-logo gates should be green. A different capture engine can change the PDF size, and the generator now asserts the limit.
2. Add `node packages/design-tokens/scripts/check-raw-colours.mjs` and `node --test packages/design-tokens/scripts/check-raw-colours.test.mjs` to the lead's static checks. Extend the adopted list as more files move to tokens. Existing literals elsewhere remain outside the list.
3. Have Antigravity register bundled Inter regular and bold as `Inter_400Regular` and `Inter_700Bold` before first paint in the native bootstrap. Verify the actual font on a phone and tablet. Until then a system fallback can appear. Align the native splash and prebuild checks with the new canvas together. Review existing age-tier art separately. The shared web layout still declares older faces. Remove unused Manrope, DM Sans and Quicksand loaders after checking remaining consumers. Preserve rounded and reading options.
4. Antigravity added a mobile presentation adapter and declared `generated_actions` at `285b9997`, after the evidence checks here. The activity crosswalk assigns this path to AG2-8. Its rollout still depends on the actual projected fields, plan and renderer. No native equivalent or input trial is certified here.
5. Owner review is needed on items 13, 15 and 16 before their product work. The homework conversation is scripted. The pressure message is an example, the H checks use local stroke geometry and the grip observation is manual. Nothing from these samples reaches a service or the Virtual Brain. D3, D7, Gate B and the separate handwritten-math workstream are unchanged. Physical switch, gaze, AAC, partner, screen-reader and native evidence remain with their assigned owners. No CI, staging or mobile journey totals are predicted from static samples.

<details><summary>Changed files and checks for this delivery</summary>

| File | Change |
| --- | --- |
| `design/samples/2026-12-clean/adaptive-explore/review.py` | Encodes the same set of captures and asserts page, capture and byte limits. |
| `design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Design.pdf` | Rebuilt the 24-page review. |
| `design/samples/2026-12-clean/activity-sheets/README.md` | Records the D11 crosswalk, projection dependencies, alternates and matrix exclusions. |
| `design/samples/2026-12-clean/activity-sheets/Aivo-Activity-Sheets.html` | Shows source labels inside the reviewer mapping only. |
| `design/samples/2026-12-clean/activity-sheets/check-overlap.py` | Compares observed actions against exact matrix keys. |
| `design/samples/2026-12-clean/activity-sheets/check-mapping.py` | Exercises projected fields, holds and draft isolation. |
| `design/samples/2026-12-clean/CHECKLIST.md` | Adds the D12 checks and observations. |
| `design/samples/2026-12-clean/d12/subjects.html` | Browse the selected catalogue and change optional subjects locally. |
| `design/samples/2026-12-clean/d12/homework.html` | Review and correct the subject before trying guided help. |
| `design/samples/2026-12-clean/d12/handwriting.html` | Trace or rehearse H, mirror the grip, preview print and record local observations. |
| `design/samples/2026-12-clean/d12/subjects_check.py` | Traverse subject, topic, skill and adult affordances. |
| `design/samples/2026-12-clean/d12/homework_check.py` | Exercise each intake path, correction, hints and answer withholding. |
| `design/samples/2026-12-clean/d12/verify.py` | Measure viewports, contrast and controls, compare catalogue rows and verify print output. |
| `design/samples/2026-12-clean/d12/Aivo-D12-Review.pdf` | Compare eight views across the four widths. |
| `design/samples/2026-12-clean/d12/letters.pdf` | Print model and trace lines. |
| `design/samples/2026-12-clean/d12/numbers.pdf` | Print counting and number practice. |
| `apps/web/src/app/globals.css` | Applies adult and learner aliases, access preferences and the inherited Start fix. |
| `apps/platform-admin/src/app/control-plane.css` | Uses operator focus and typography aliases. |
| `apps/platform-admin/src/app/globals.css` | Uses operator tokens in both saved modes. |
| `apps/platform-admin/src/app/layout.tsx` | Loads shared local type and drops redundant operator font registrations. |
| `apps/mobile/src/theme.ts` | Exports approved aliases and an access-aware target function. |
| `apps/mobile/src/__tests__/components/workspace-theme.test.tsx` | Checks the saved themes, exact colours, shape and access floors. |
| `packages/design-tokens/scripts/check-raw-colours.mjs` | Scans adopted files and extra paths for raw hex. |
| `packages/design-tokens/scripts/check-raw-colours.test.mjs` | Checks adopted coverage and rejection of four formats. |
| `packages/design-tokens/scripts/build-tokens.mjs` | Resolves stage references before emitting native data. |
| `packages/design-tokens/tokens.json` | Defines the shared access and register aliases. |
| `packages/design-tokens/src/approved-frontend.css` | Imports the local faces and respects the selected target. |
| `packages/design-tokens/src/generated/tokens.css` | Regenerated web variables and selectors. |
| `packages/design-tokens/src/generated/tokens.ts` | Regenerated mobile, stage and operator objects. |
| `packages/design-tokens/src/admin-tokens.test.ts` | Pins the operator values. |
| `packages/design-tokens/src/learner-experience-tokens.test.ts` | Checks the learner experience aliases. |
| `packages/design-tokens/src/learner-stage-tokens.test.ts` | Checks stage targets and palette. |
| `packages/design-tokens/src/register-tokens.test.ts` | Checks register values and parity. |
| `packages/design-tokens/src/rgb-colors.test.ts` | Checks generated colour channels. |
| `packages/design-tokens/src/session-tokens.test.ts` | Checks status and text contrast. |
| `packages/design-tokens/src/tokens.test.ts` | Pins approved colours, theme compatibility and alias resolution. |
| `packages/design-tokens/src/clients.test.ts` | Checks both websites, native exports and the Start override. |
| `packages/design-tokens/src/fonts/faces.css` | Declares local Inter and Arabic faces. |
| `packages/design-tokens/src/fonts/inter.woff2` | Supplies Inter regular. |
| `packages/design-tokens/src/fonts/inter-bold.woff2` | Supplies Inter bold. |
| `packages/design-tokens/src/fonts/arabic.woff2` | Supplies Arabic regular. |
| `packages/design-tokens/src/fonts/arabic-bold.woff2` | Supplies Arabic bold. |
| `packages/design-tokens/src/fonts/Noto-LICENSE.txt` | Includes Noto terms. |
| `packages/design-tokens/src/fonts/Inter-OFL.txt` | Includes Inter terms. |
| `apps/web/src/components/primitives/Button.tsx` | Applies register-aware button treatments and preserves link props. |
| `apps/web/src/components/primitives/Card.tsx` | Applies shared surfaces and elevation. |
| `apps/web/src/components/primitives/Badge.tsx` | Uses legible semantic tones. |
| `apps/web/src/components/primitives/Input.tsx` | Connects field and focus states. |
| `apps/web/src/components/primitives/Tabs.tsx` | Applies directional and selected states. |
| `apps/web/src/components/primitives/Modal.tsx` | Carries direction and target context into the portal. |
| `apps/web/src/components/primitives/Popover.tsx` | Adds labelled trigger state and focus return. |
| `apps/web/src/components/primitives/Toast.tsx` | Applies the shared status treatment. |
| `apps/web/src/components/primitives/Eyebrow.tsx` | Follows the active register and script. |
| `apps/web/src/components/primitives/Primitives.test.tsx` | Checks all nine controls and interactions. |
| `apps/web/src/components/primitives/sizeRegister.ts` | Defines the optional size register. |
| `apps/web/src/components/primitives/Primitives.module.css` | Shares sizing, contrast, focus and motion rules. |
| `apps/web/src/components/learner/lesson-shell/LessonHeader.tsx` | Adds the official asset, wrapping and learner target minimum. |
| `apps/web/src/components/learner/lesson-shell/LessonHeader.test.tsx` | Checks both layouts and languages, image digest and actions. |
| `scripts/ci/check-official-logo.mjs` | Closes only the D11-R2 open marker. |
| `apps/web/messages/access/ar.json` | Corrects brand spelling in sign-in and privacy. |
| `apps/web/messages/access/de.json` | Corrects brand spelling in sign-in and privacy. |
| `apps/web/messages/access/en.json` | Corrects brand spelling in sign-in and privacy. |
| `apps/web/messages/access/es.json` | Corrects brand spelling in sign-in and privacy. |
| `apps/web/messages/access/fr.json` | Corrects brand spelling in sign-in and privacy. |
| `apps/web/messages/access/hi.json` | Corrects brand spelling in sign-in and privacy. |
| `apps/web/messages/access/ja.json` | Corrects brand spelling in sign-in and privacy. |
| `apps/web/messages/access/ko.json` | Corrects brand spelling in sign-in and privacy. |
| `apps/web/messages/access/pt.json` | Corrects brand spelling in sign-in and privacy. |
| `apps/web/messages/access/zh.json` | Corrects brand spelling in sign-in and privacy. |
| `apps/mobile/src/messages/ar.json` | Corrects the consent text. |
| `apps/mobile/src/messages/de.json` | Corrects the consent text. |
| `apps/mobile/src/messages/en.json` | Corrects the consent text. |
| `apps/mobile/src/messages/es.json` | Corrects the consent text. |
| `apps/mobile/src/messages/fr.json` | Corrects the consent text. |
| `apps/mobile/src/messages/hi.json` | Corrects the consent text. |
| `apps/mobile/src/messages/ja.json` | Corrects the consent text. |
| `apps/mobile/src/messages/ko.json` | Corrects the consent text. |
| `apps/mobile/src/messages/pt.json` | Corrects the consent text. |
| `apps/mobile/src/messages/zh.json` | Corrects the consent text. |
| `apps/mobile/src/messages/account-entry/catalog.json` | Corrects five values in each of ten locales. |
| `apps/web/src/lib/seo.ts` | Updates brand spelling in structured data. |
| `apps/web/src/components/shell/nav-config.tsx` | Removes the internal rail entry. |
| `apps/web/src/components/admin/v2/sections.ts` | Removes the internal workspace entry. |
| `apps/web/src/components/brand/access-brand.test.ts` | Checks cross-client brand strings. |
| `apps/platform-admin/src/app/login/__tests__/brand-panel.test.ts` | Checks removal of the obsolete panel. |
| `apps/web/src/components/admin/shell/__tests__/admin-rail-nav.test.tsx` | Asserts exclusion across roles, groups and phone navigation. |
| `apps/web/src/lib/__tests__/seo-structured-data.test.ts` | Pins the published spelling. |
| `apps/platform-admin/src/app/login/AuthBrandPanel.tsx` | Removes the unused panel. |

</details>

---

## Earlier evidence

13 December 2026 | Design lane | D11-R1 complete in the design evidence | CX2-4 partial across platforms

## CX1-4 · D11 activity design addendum, 13 December 2026

**Owner addendum covered in design evidence.** [Start with the interactive sheets](../../../design/samples/2026-12-clean/activity-sheets/Aivo-Activity-Sheets.html) or [review 61 captures across 16 pages](../../../design/samples/2026-12-clean/activity-sheets/Aivo-Activity-Review.pdf). The [matrix](../../../design/samples/2026-12-clean/activity-sheets/activity-matrix.csv) covers 3,584 unique activity, register, load, reading and input combinations with zero blank cells. All eight activities have a design for all four registers. The [character sheet](../../../design/samples/2026-12-clean/cloud-coach/character-sheet.html#cvi) includes the one-object CVI exercise.

Started at `2623bffb11451e24d61ec6bf92041b974125c7c4`. The design commit `2296a195d846bf933add8643d8b0d0b35fcc55fd` builds on `f66e685e93d63b43a3bf219270922ee5e865cbd7`, preserving the lead’s intervening changes. The report follows in its own commit. Resolve its SHA with the integration log command below. I read DECISIONS D11, the shared rules, the lead status, the available handoff and d11-coverage. The named `evidence/d11-alignment.md` and a CX1-4 section in `handoff-codex.md` were absent on the integration branch at the reviewed revisions. I used the owner’s written addendum for CX1-4. Any additional acceptance criteria in the missing materials remain unverified.

### What changed

All paths below are under `design/samples/2026-12-clean/`. No product, workflow, catalogue, dependency, service, scoring or data changes.

| File | Evidence |
| --- | --- |
| activity-sheets/Aivo-Activity-Sheets.html | Offline, responsive sheets for choose, guided, check-in, reflect, order, manipulate, draw and speak. The register follows age or enrolled grade. Placement and access remain separately configurable. |
| activity-sheets/activity-matrix.csv | 3,584 links, including 2,688 interactive variants and 896 gated symbol variants. All 128 nonreading keyboard combinations have spoken number keys. |
| activity-sheets/README.md | Per-activity mapping, access behavior, assessment boundaries, controls and instructions to reproduce the results. |
| activity-sheets/Aivo-Activity-Review.pdf | One page per activity with all four registers, tablet overview, phone stress cases, ten locales and four CVI states. |
| activity-sheets/review.py | Rebuilds the PDF from the local samples and checks the logo source. |
| activity-sheets/matrix.py | Generates and checks the CSV and exercises each variant and its modifiers. |
| activity-sheets/matrix-results.json | Link, register, control and rendering counts. |
| activity-sheets/verify.py | Checks layout, contrast, sizes, interactions, local audio, withholding, RTL, forced colours and network isolation. |
| activity-sheets/results.json | Browser counts and measured text contrast pairs. |
| activity-sheets/verify-contract.mjs | Checks presentation fields, carriers, floors and actual planner limits against built packages. |
| activity-sheets/contract-results.json | Grade, content and plan results. |
| activity-sheets/PASSAGE.md | Source selection, coverage and limits for the longest generated high-school passage. |
| activity-sheets/passage.json | Public stimulus only, six fictional sentences and title. |
| activity-sheets/verify-passage.mjs | Enumerates the responsive reading source pool without exposing an answer. |
| activity-sheets/passage-counts.json | Counts for 61 topics and 244 generated segments. |
| cloud-coach/cvi.svg | A 903-byte still figure with one high-contrast silhouette, written as SVG geometry. |
| cloud-coach/character-sheet.html | Plain dark, white and canvas options. Help replaces the circle. The choice remains on return. |
| cloud-coach/verify.py | Checks official brand bytes, contrast, keyboard use, forced colours, stepping aside and restoration at five sizes. |
| cloud-coach/README.md | Rights, construction, background contrast and review guidance. |

### Checks and baseline

I used a partial checkout, the locally built source subset and offline Chromium 138.0.7204.0. The existing 14-tutor HTML matched base blob `c7906e56240ef65900b29274833210072e71d50d`. The new sample folder did not exist. Testing the new checks against that earlier HTML under the expected filename produced three failures before the new presentation contract was present. The original character sheet passed its original 128 checks. The extended check failed at the absent CVI file. The new lead logo check initially found that the CVI preview used a generic banner. It now has a dedicated learner header.

| Command or check | Baseline | Final |
| --- | --- | --- |
| `python matrix.py` | Missing contract, 1 failed | 3,584 row links, 12,544 grade mappings, 161,280 modifier cases and 7,168 DOM renders passed, 0 failed |
| `python verify.py` | Missing contract, 1 failed | 6,375 layouts, 48,640 target measurements, 76,590 text measurements, 800 counted assertions and 140 decoded English clips passed. Zero page errors, external requests or failures. |
| `node verify-contract.mjs` | Missing contract, 1 failed | 8 carriers, 14 grades, 42 register and content pairs, 98 target calculations and 168 plans passed, 0 failed |
| `node verify-passage.mjs` | No previous fixture | 244 generated segments, 28 distinct bodies. Exact maximum matched, 0 failures. |
| `python review.py` | No previous sheets | 16 pages, 61 captures, 0 failures. Inspected the rendered output. |
| `python ../cloud-coach/verify.py` | Extended verifier, 13 passed and 1 failed before stopping | 208 passed, 0 failed |
| Lead’s `checkEvidence` export from `scripts/ci/check-official-logo.mjs` | New gate arrived during review | Adaptive, activity and character sheets passed, 3 passed and 0 failed. The product-wide job was outside this partial checkout. |

The 390 × 844 phone supports six options, or two at 72 px. The 834 × 1112 and 1112 × 834 tablets, 1440 × 900 desktop and extra 320 × 686 phone all passed after increasing Arabic line spacing. The lowest measured learner text contrast was 6.73:1. Minimum rendered controls measured 64 px and text 18 px. The register formula remains the larger of the learner minimum and the register floor, with extra space to meet the D11 control threshold. The longest measured Sage body was 468 characters, 77 words. A separate synthetic 5,619-character case also passed. The sample uses the official 640 × 258 purple logo file unchanged on the sheets and as the PDF source. All 16 rendered pages contain the full logo.

### Requests for the lead and remaining gaps

1. Reconcile the owner’s addendum with the missing alignment file and handoff section when available. Reproduce the [commands and controls](../../../design/samples/2026-12-clean/activity-sheets/README.md) before accepting the design evidence. Keep production decisions separate.
2. The contract supports six choices, but all 42 requests for six in the current planner resolved to four. Keep six as a layout stress case pending any approved planner decision. Missing required resources pause the response. D3 stays open. Symbol rows show reserved layout space to the reviewer and a waiting state to the learner.
3. Request native parity and physical switch, gaze, screen reader, AAC and partner trials. Validate individual CVI preferences and the ten locales with learners and language reviewers. The offline samples use English audio, simulated switch and gaze, text AAC, and speech rehearsal without recording. The English reading stimulus keeps its language inside translated controls.
4. Check full production equivalents, response permissions, item freshness, evidence classification and Virtual Brain integration separately. No real submission, mastery inference, device capture, grading, learner service or automatic accommodation change was attempted.

**Predicted impact.** No change to product CI behavior, staging or Mobile E2E. The new logo checker should discover the two new learner headers and accept the official embedded image. A failure naming either header would contradict the local evidence. Existing open product header items are untouched. Of 88 workflow files, 87 still matched the audited snapshot and the changed CI file retained the same main-only push trigger. No pull request, workflow run or deployment was initiated.

## Integration record

- Started from `4e0f3c24f3b52e8e3179b0c1b4720dda9d996295` on `integration/platform-redteam-2026-12-13`.
- Product commit `2ef63b0686923c5ce5f01d990eabdce1542d66b5`, based on `4acc7f9d73cdc6ecf0d59075b93977dec077dd95`. The intervening change concerned the lead's reserve-fill diagnosis. The reporting commit follows the product commit. Resolve the report's own revision with `git log -1 --format=%H -- docs/agent-handoff/platform-redteam-2026-12-13/report-codex-wave2.md`.
- The lead opened Gate A for D1, D6 and D10. Gate B remains closed. All mobile wiring and the web input host belong to Antigravity. The original product work covers Cloud Coach. The adaptive practice follow-up below is design evidence only. CX2-1 through CX2-3 and handwritten work are separate items.
- The GitHub connector supplied pinned source files and performed an expected-head fast-forward. The workspace had a partial source tree. The 88 workflow definitions matched the reviewed blob hashes. The 21 push triggers were limited to main, release branches or version tags. No PR, workflow dispatch, staging or production action.

## What changed

**Web artwork is in the integration branch.** Twelve static, byte-identical masters now serve 39 direct placements in 26 web files. The shared guidance strip is available for the lesson host. The stage still uses the fallback path. Its CSS selects the approved SVG in supporting browsers. The old overlay and additional tutor badge remain until the host owner changes that surface.

**Mobile handoff is ready.** A deterministic generator provides the approved offline drawings to the mobile lane. No files under `apps/mobile` changed. Device captures and screen wiring are pending.

**The owner prefers exploration for practice, with structured plans honored and independent checks separate.** This clarification was received on 13 December 2026. The earlier statement applied the preference too broadly. The lead recorded D11 on 13 December 2026. Keep the problem visible and give the learner room to manipulate objects, compare alternatives and return to a previous idea. Use one short question with read-aloud, a large subject-specific workspace, a compact response or observation area and one Cloud Coach below the activity. Start with the smallest useful set of controls. A learner can work before asking for help. Avoid a persistent step counter, mandatory tour, extra confirmation for a reversible edit or a wall of locked help buttons. Retain the required submit, break, adult help, alternate input and accessibility paths. Only verified evidence can establish completion.

The [interactive review](../../../design/samples/2026-12-clean/adaptive-explore/README.md) lets a reviewer choose one skill independently for each subject. It uses fictional, local activities. Automatic placement, scoring and Virtual Brain writes remain outside that preview. Use an approved per-concept learning assignment for the challenge and the learner's presentation preferences for language, sensory load and input. An older learner working on a foundational concept should keep age-respectful presentation. Never display a placement reason, grade, diagnosis, score or answer key. Trying several possibilities, requesting a hint or moving slowly is insufficient evidence of a misconception. Keep exploration separate from an intentional answer.

## D11-R1 and all-tutor exploration, 13 December 2026

**D11-R1 complete for this prototype. SEL and Speech are P0.** The design update started at `0aff23d32ae90b14b4e583543655f73960ee4603`. The lead recorded D11 during the work. The design commit `8b6baa645cd0350b75693b37999662b60ee8ed6a` builds on `3e98f97b0896b83ca55adf072c437a7eaaf53ba5` and preserves intervening changes. The report commit follows. Use the integration log command above for its own SHA.

- [Standalone HTML](../../../design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Explore.html) opens on Harmony. Echo is the next subject. The sample includes the original `apps/web/public/assets/aivo-logo-purple-sm.png` bytes and English alt text in a learner header separate from the reviewer controls. It shows the six product stages, including Reflect, as orientation. Practice is open unless structured practice is selected. The two independent check examples remain protected.
- [24-page PDF](../../../design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Design.pdf) includes 84 browser captures and the official logo on every page. Pages 1–4 cover the priority subjects. Pages 3–18 show all 64 activities on phones. Pages 19–20 show tablet comparisons. Pages 21–24 show practice, assessment, access, the expanded phone path, landscape tablet and desktop.
- Harmony offers a voluntary check-in, a reading corner, invitations and boundaries. A learner can clear or skip a choice. Switching away clears the check-in. Echo offers word contrasts, syllables, requests and questions by pointing or listening. No recording, diagnosis or assessment of speech occurs. The 15 audio examples are synthetic and have not received specialist pronunciation review.
- Four visual presentations cover 14 grades. Each subject has four independently selectable practice activities. The learner can use five access modes plus an unknown-profile fallback. One cause-and-effect illustration per route holds the objective without grading. All data is fictional. There is no automatic assignment, mastery inference or live Virtual Brain update.

| PDF | Tutor | Subject route | Four practice choices |
| --- | --- | --- | --- |
| 3 | Harmony | SEL · `sel` | Weather check-in, Sensory choices, Joining a group, Sharing boundaries |
| 4 | Echo | Speech · `speech_language` | Sound contrasts, Syllable beats, Making a request, Clarifying a plan |
| 5 | Nova | Math · `math` | Counting, Equal groups, Ratios, Linear models |
| 6 | Sage | Reading · `reading` | Rhyming, Compound words, Inference, Compare sources |
| 7 | Sage | Writing · `writing` | Sentence parts, Vivid verbs, Tone, Write for an audience |
| 8 | Spark | Science · `science` | Light direction, Angles, Proportions, Shadow scale |
| 9 | Chrono | History · `social_studies` | Everyday objects, Change over time, Layers of evidence, Source reliability |
| 10 | Atlas | Geography · `geography` | Land and water, Compass directions, Elevation, Route trade-offs |
| 11 | Pixel | Coding · `coding` | Movement sequences, Repeat loops, Conditional rules, Route optimization |
| 12 | Forge | STEM · `stem_engineering` | Direction of rotation, Gear ratios, Idler gears, Compound gear trains |
| 13 | Cadence | Music · `music` | Steady beat, Repeating motifs, Offbeats, Chord inversions |
| 14 | Muse | Creative arts · `creative_arts` | Shape and color, Repeating patterns, Mirror composition, Rotational symmetry |
| 15 | Vigor | PE · `pe_health` | Aim a pass, Ball travel, Pass patterns, Open space |
| 16 | Lingua | Languages · `world_languages` | Market words, Quantities, Polite requests, Changing plans |
| 17 | Compass | Life skills · `life_skills` | Packing for the weather, Planning time, Picnic budget, Saving for later |
| 18 | Compass | Executive function · `executive_function` | Focus space, Memory tools, Task order, Flexible planning |

### Verification and reruns

- [README](../../../design/samples/2026-12-clean/adaptive-explore/README.md) gives the phase, access and evidence rules and identifies the illustration and voice sources. [FORMATS](../../../design/samples/2026-12-clean/adaptive-explore/FORMATS.md) maps each of the seven files under [examples](../../../design/samples/2026-12-clean/adaptive-explore/examples) to its format and version. There are three scenes, two Studio tasks and two practice projections from fictional eight-step drafts. No live generator or full server projection was exercised.
- [CHECKLIST](../../../design/samples/2026-12-clean/adaptive-explore/CHECKLIST.md) records exact rerun commands, contrast pairs, keyboard and switch order, browser coverage and known limitations. Run the following commands inside the sample directory with the prerequisites listed there.

| Command | Evidence file | Final local result |
| --- | --- | --- |
| `python check.py` | [results.json](../../../design/samples/2026-12-clean/adaptive-explore/results.json) | 16 logo views checked against the original file and hash, 8,520 layouts, 3,136 post-interaction states, 18 path cases, 84 grade and mode mappings, 184 phone control measurements. Zero failures, page errors or external requests. |
| `python check-tutors.py` | [tutors.json](../../../design/samples/2026-12-clean/adaptive-explore/tutors.json) | 5,376 grade, skill and mode renders, 64 interactions, 64 switch paths, 64 teen hints, 16 unique cause tiles, 24 visible P0 phone support targets and 175 decoded clips. Zero failures. |
| `python check-policy.py` | [policy.json](../../../design/samples/2026-12-clean/adaptive-explore/policy.json) | 1,380 structured cases, 40 independent checks and 284 held cases. All nine footer targets visible in the three reference phone views. Zero failures. |
| `python contrast.py` | [contrast.json](../../../design/samples/2026-12-clean/adaptive-explore/contrast.json) | 2,556 configurations, 56 pairs, minimum 6.39:1, text at least 18 px. Zero failures. |
| `node check-contracts.mjs` | [contracts.json](../../../design/samples/2026-12-clean/adaptive-explore/contracts.json) | Seven projections matched the HTML, 299 invalid cases rejected, 280 generated checks passed, one novel scene and 14 additional rejection checks passed. Zero failures. |
| `node check-repository.mjs` | [repository.json](../../../design/samples/2026-12-clean/adaptive-explore/repository.json) | 14 tutors across 16 verified routes, six mode mappings, 672 planner configurations, seven fixtures, 24 scene configurations, two activity plans and 16 step schemas passed with local package builds. Zero failures. |
| `python review.py` | [PDF](../../../design/samples/2026-12-clean/adaptive-explore/Aivo-Adaptive-Design.pdf) | 24 pages rendered and visually inspected, 84 browser captures, 24 official header images. Zero failures. |

**Baseline for this update.** The prior design commit `8b0b2156` and report `0aff23d3` contained five subject views. The lead reproduced the original six passing checks. On that unchanged HTML the new header test failed for lack of the official learner logo, and the tutor test failed for lack of the 14-tutor roster. Separate negative checks rejected a text substitute and changed image bytes. The 834 px pointing layout initially obscured larger controls. Letting the new scenes grow with their content resolved it. All seven commands above passed in the final run.

**Original baseline.** All six commands failed against the absent sample on the untouched base. The earlier HTML passed the two original matrices. Against that same HTML the expanded test suite rejected the missing phone toggle and missing structured practice control. The original 34 px help target was a separate product-host finding. The reviewed sample measures at least 64 × 64 CSS px. The host still needs its own implementation and device checks.

**Requests for the lead.** Reproduce the seven commands and review [D11-R1](lead-status.md). The [coverage matrix](d11-coverage.md) still applies. The 672 planner checks verify slot shape in local packages. They provide no mobile or staging journey evidence. The 64 authored activities do not expand the seven projected examples into full renderer coverage. Keep D11-R2 through R11 in their assigned lanes. The English interface, with Spanish words for practice, needs localization and RTL review. Device testing, physical switches, native AAC, eye gaze, voice, partner input and real learner usability remain open. Adults confirm access and communication needs with the learner and their plan. Any proposed changes need human review. The Virtual Brain does not assign accommodations here. D3 stays open for licensed AAC symbols. D7 and Gate B remain prerequisites for new automatic assignment and eligibility. Keep the application work in CX3-1 after its foundations. Coordinate the product phone host with the input owner. Check that teaching help or prior exposure never becomes independent evidence. These static files should have no effect on CI triggers, staging, Mobile E2E, the reserve gate or production. No workflow, service, product, mobile or decision file changed in this follow-up.

## Web evidence

Local Chromium captures of the stage region using synthetic data. The first column of images exercises the unchanged input host with the committed CSS and assets. The second uses an isolated example of the proposed mount with the actual shared component and original help handlers. Neither is a deployed route. Only the guidance strip in the example has the measured 64 px controls and 18 px copy. The old scaled activity still makes the prompt and controls too small on phones.

| Viewport | Existing stage with updated artwork | Proposed mount below the stage |
| --- | --- | --- |
| 390 × 844 | [Current](cloud-coach-wave2/current-390.png) | [Proposed](cloud-coach-wave2/390.png) |
| 834 × 1112 | [Current](cloud-coach-wave2/current-834.png) | [Proposed](cloud-coach-wave2/834.png) |
| 1440 × 1080 | [Current](cloud-coach-wave2/current-1440.png) | [Proposed](cloud-coach-wave2/1440.png) |

The master outline `#736689` measures 4.98:1 on the cool page, 5.26:1 on white and 3.54:1 on dark. On white, violet measures 7.49:1, ink 14.97:1 and blue focus 8.11:1. These numbers describe the specified solid colors. They do not certify text over a changing scene.

The owner confirmed rights under D10. The [master construction notes](../../../design/samples/2026-12-clean/cloud-coach/README.md) document the machine-assisted manual path construction from Aivo's own earlier art. This pass reused the shapes without redrawing them. Sharp rasterized the presenting master to a 640 px transparent fallback. It decreased from 472,015 to 50,526 bytes. The twelve SVGs total 44,631 bytes. The separate protection review remains with counsel.

## Verification

Counts distinguish the focused local tests from full workspace checks. No test was weakened. The new web suite on the untouched sources failed collection because the component was missing. The generator test failed on the base because the generator did not exist.

| Local command or check | Base | Product |
| --- | --- | --- |
| Vitest in an isolated web workspace, nine existing suites | 113 passed, 0 failed | 113 passed, 0 failed |
| `vitest run src/components/primitives/CloudCoachStrip.test.tsx` | 1 collection failure, 0 executed | 18 passed, 0 failed |
| `vitest run src/cloud-coach-native.test.ts` in brand | 0 passed, 1 failed | 1 passed, 0 failed |
| Strict `tsc --noEmit` scoped to the new strip and test, brand test, native adapter | New files absent | Three focused checks passed |
| `node apps/web/scripts/choice-shell-overflow.mjs` on the original CSS fixtures | 3 fixtures × 6 widths passed | 3 fixtures × 6 widths passed, no overlap or overflow in the checked layout |
| Browser harness with unchanged stage and updated assets | New artwork absent | 30 passed, 0 failed |
| Browser harness with proposed strip mount | Component absent | 30 passed, 0 failed. All retained help focus. All 15 applicable reading poses passed |
| Generated component rendered by Jest with `PLAT=ios` and `PLAT=android` | Generator absent | 31 passed on each simulated platform, 0 failed |
| `pnpm --filter @aivo/brand test`, `pnpm --filter @aivo/design-tokens test`, scoped `pnpm --filter @aivo/web test`, `pnpm --filter @aivo/web typecheck`, `pnpm --filter @aivo/platform-admin test` | Five exits 1 before collection | Same five exits 1 before collection |
| From mobile, `npm run typecheck` and `npm test` | Missing tsc, exit 127. Test command found 0 tests | Same. No mobile suite pass claimed |

The partial workspace lacks `@aivo/admin-contracts` and the mobile install. These are limitations of this environment. The focused checks used isolated dependencies with the relevant source files. jsdom logged the same canvas context and React act warnings on both runs. Browser checks exercised the actual canvas. The web scope for the package command included StageScene.choice, LessonStateScreen, DomainSurfaceSlot and CloudCoachStrip. Additional focused suites covered ScaffoldCoach, TodayTasks, LearnerStageFrame, StageAudioControls, MissionCard and LearnerStageHost. The native adapter output compared byte for byte with the tested TSX. Native rendering used React Native 0.81.5 and react-native-svg 15.12.1.

Browser checks combined 320, 390, 834, 1112 and 1440 px widths with standard, teen, quiet, RTL, combined quiet/teen/RTL and forced colors. The last five used reduced motion. RTL used English copy. The current stage also requests the old subject badge. The first local run lacked that asset. Supplying its verified original bytes cleared all 30 missing-file findings. No live learner records or network services were used.

## Requests for the lead and the web input owner

1. Have Antigravity mount `CloudCoachStrip` below the scaled artwork in `apps/web/src/components/learner/stage/StageScene.tsx` and remove the duplicate floating guide and subject face. Use `subject={tutor.subject || tutor.shellName || tutor.shell}`, `message={state.coach}`, `size={REGISTER_PROFILES[reg.register].coachPx}`, the current quiet preference and the secondary register. Use the reading pose during playback, pointing while scaffolding, hint when help is active and listening during ordinary work. Only use well-done after a verified correct verdict. Keep one live message.
2. The strip takes optional `help={{ label: t("a11yHelp"), controls }}`. Keep the host's working-phase guard, translated labels, disabled conditions and original `help(rung)` calls. Surface a single initial hint with the other supported actions on demand. Preserve switch and keyboard paths. When migrating the PNG-specific assertion in `StageScene.choice.test.tsx`, verify the exact teen path, reserved 58 px width, absence of motion and unchanged content band. Preserve every existing behavioral assertion.
3. Reflow the phone prompt and response outside the scaled scene and recheck all action sizes at 390 × 844. Keep the learner's draft when changing orientation or opening help. The prior scaled surface and its 34 px help controls do not meet the learner target. No stage input file changed in this commit.
4. Run the full packages and capture native phone and tablet evidence in the assigned lanes. Check that packaging includes the master files used by the new comparison tests. The approved native renderer needs no new dependency. No workflow or backend change is requested.

## Prediction and remaining gaps

Existing lesson submission, answer withholding and stage input behavior should be unchanged. A missing asset, broken image, animated guide, wrong quiet or teen variant, duplicate help announcement or focus loss would contradict the expected result. A raw PNG URL in the existing stage is expected until the host migration. No change to device journeys is expected before the mobile edits. No product claim about adaptive placement, handwriting recognition or the Virtual Brain follows from this change.

## Antigravity handoff · CX2-4

The web lane supplies the 12 approved drawings and a native adapter generator. Antigravity owns all changes under `apps/mobile/`, including the component, screen imports, mobile tests and device evidence. The generator checks each web SVG against the master and prints a single offline React Native component. It uses the app’s existing `react-native-svg` and requires no Metro changes.

Once the mobile lane is ready, run the following at the repository root. The first command refuses to replace an existing file. Use the second to check parity on later runs.

```sh
(set -C && node packages/brand/scripts/cloud-coach-native.mjs > apps/mobile/src/components/CloudCoachArt.tsx)
node packages/brand/scripts/cloud-coach-native.mjs | cmp - apps/mobile/src/components/CloudCoachArt.tsx
```

Import `CloudCoachArt` from `@mobile/components/CloudCoachArt`. Preserve margins and alignment on the outer view, existing labels, test IDs, focus order and handlers. The illustration is decorative and ignores touches. Pass `quiet` from the current low-stimulation or calm setting and `teen` for the secondary register when available. Quiet takes precedence, and both use 80% of the reserved side. At 48 dp or smaller the icon wins. RTL mirrors the artwork once. Keep the old PNGs while other callers depend on them.

Seven screen files contain eight placements. The following source lines are relative to `apps/mobile/src/` at `4e0f3c24`.

| File and render line | Screen state | Pose | Size in dp |
| --- | --- | --- | ---: |
| `screens/Login.tsx:443` | Choose profile | wave | 110 |
| `screens/Onboarding.tsx:586` | Review | presenting | 110 |
| `screens/Onboarding.tsx:700` | Set PIN | adult | 86 |
| `screens/Homework.tsx:1074` | Retry page capture | listening | 70 |
| `screens/Tutors.tsx:282` | Registry unavailable | presenting | 76 |
| `features/activation-v2/screens/WelcomeScreen.tsx:96` | Adult setup | adult | 96 |
| `features/activation-v2/screens/PreviewScreen.tsx:78` | Preparing preview | presenting | 110 |
| `features/activation-v2/screens/HandoffScreens.tsx:78` | Learner greeting | wave | 120 |

The first four files also have PNG imports at lines 54, 60, 42 and 32 respectively. Remove those imports after replacing both onboarding renders and the three other placements. In the lesson host, use one guide. Show `reading` on playback, `listening` during recording, `pointing` for a walkthrough, `hint` for active support, `break` for pause and `adult` for adult help. Reserve `well-done` for a confirmed correct outcome. A pose must never start a capture, send an answer or imply that ungraded work was correct.

Run the mobile typecheck and test suite. Check the 24, 32 and 48 dp icons, quiet and teen settings, large text, RTL, offline rendering and reduced motion. Confirm that VoiceOver, TalkBack and switch scanning skip decorative artwork, existing controls retain their labels, and changing pose preserves focus and the learner’s draft. Include phone and tablet screenshots with fictional data, both tablet orientations, and the list of files changed in the mobile report. Return the evidence links to the lead for the shared report.

## Product file inventory

| Path | Change |
| --- | --- |
| `apps/web/src/app/(marketing)/aivo-pad/page.tsx` | Use pointing. |
| `apps/web/src/app/(marketing)/tutors/page.tsx` | Use wave. |
| `apps/web/src/app/onboarding/baseline-adaptive/AdaptiveBaselineRunner.tsx` | Use icon, quiet, wave, adult, listening, icon, quiet, break. |
| `apps/web/src/app/onboarding/baseline/LegacyBaselineClient.tsx` | Use quiet, quiet, well-done, presenting. |
| `apps/web/src/app/onboarding/brain-review/page.tsx` | Use icon. |
| `apps/web/src/app/onboarding/create-pin/page.tsx` | Use adult. |
| `apps/web/src/app/onboarding/learner/new/page.tsx` | Use wave. |
| `apps/web/src/app/onboarding/pin-gate/PinGate.tsx` | Use adult. |
| `apps/web/src/app/parent/learners/[learnerId]/team/page.tsx` | Use adult. |
| `apps/web/src/components/assessment/choice-shell/ChoiceShell.tsx` | Use icon. |
| `apps/web/src/components/auth/AuthShell.tsx` | Use wave. |
| `apps/web/src/components/learner/HomeworkHelperClient.tsx` | Use wave. |
| `apps/web/src/components/learner/LearnerNav.tsx` | Use icon. |
| `apps/web/src/components/learner/QuizzesClient.tsx` | Use icon. |
| `apps/web/src/components/learner/StagesClient.tsx` | Use presenting with the teen variant. |
| `apps/web/src/components/learner/TutorStageClient.tsx` | Use icon, icon, icon, icon. |
| `apps/web/src/components/learner/homework-capture/screens.tsx` | Use listening. |
| `apps/web/src/components/learner/lesson-shell/BreakOverlay.tsx` | Use break. |
| `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx` | Use presenting with quiet and teen variants while loading. |
| `apps/web/src/components/learner/regulation/RegulationHub.tsx` | Use icon. |
| `apps/web/src/components/marketing/SolutionLayout.tsx` | Use presenting. |
| `apps/web/src/components/marketing/primitives/Editorial.tsx` | Use the square wave master, stop floating and keep the optional legacy prop. |
| `apps/web/src/components/parent/ParentEncouragement.tsx` | Use well-done. |
| `apps/web/src/components/parent/views/LearnersView.tsx` | Use icon. |
| `apps/web/src/components/parent/views/SettingsView.tsx` | Use icon. |
| `apps/web/src/components/states/EmptyState.tsx` | Use presenting. |
| `apps/web/public/assets/cloud-coach/adult.svg` | Approved master, 4468 bytes |
| `apps/web/public/assets/cloud-coach/break.svg` | Approved master, 3548 bytes |
| `apps/web/public/assets/cloud-coach/hint.svg` | Approved master, 4137 bytes |
| `apps/web/public/assets/cloud-coach/icon.svg` | Approved master, 1149 bytes |
| `apps/web/public/assets/cloud-coach/listening.svg` | Approved master, 4149 bytes |
| `apps/web/public/assets/cloud-coach/pointing.svg` | Approved master, 4151 bytes |
| `apps/web/public/assets/cloud-coach/presenting.svg` | Approved master, 4025 bytes |
| `apps/web/public/assets/cloud-coach/quiet.svg` | Approved master, 3177 bytes |
| `apps/web/public/assets/cloud-coach/reading.svg` | Approved master, 5007 bytes |
| `apps/web/public/assets/cloud-coach/teen.svg` | Approved master, 2965 bytes |
| `apps/web/public/assets/cloud-coach/wave.svg` | Approved master, 4001 bytes |
| `apps/web/public/assets/cloud-coach/well-done.svg` | Approved master, 3854 bytes |
| `apps/web/public/assets/cloud-coach.png` | Transparent compatibility fallback. |
| `apps/web/src/app/globals.css` | Static treatment, RTL, teen, quiet and stage fallback. |
| `apps/web/src/components/primitives/CloudCoachStrip.tsx` | Optional help group, labeled guidance and one live message. |
| `apps/web/src/components/primitives/CloudCoachStrip.module.css` | Flexible layout, target sizes, focus and forced colors. |
| `apps/web/src/components/primitives/CloudCoachStrip.test.tsx` | Master integrity, size limits, variants, focus and guidance tests. |
| `packages/brand/scripts/cloud-coach-native.mjs` | Emit an offline native adapter to standard output. |
| `packages/brand/src/cloud-coach-native.test.ts` | Verify reproducibility and equality with approved artwork. |

## CX2-6 · Staff IEP lesson skills · 14 December 2026

### 1. Integration record

Started at `b9768803086fbab9d7cce23b8c0cdc05bedfec43` after the lead's check. Verified the intervening changes through `7cd959665ee61b73f2b92041b805df7f5aeb19c7`. The implementation is `ffda3ca1fd115b4cb37cc063833759628234ea6e` on `integration/platform-redteam-2026-12-13`. This report follows it. All 14 implementation file hashes matched the published commit.

### 2. Work item and files

**CX2-6 is implemented. Verification is partial.** The shared AG8 test still uses the deleted text box. The exact test update in section 4 passes locally and needs the lead's integration. No service, client declaration, measurement rule, route, package, flag or workflow changed.

| File | Change |
| --- | --- |
| `apps/web/src/components/staff-iep/author/StaffIepAuthoring.tsx` | Use the plan ID in new and saved goals and new objectives. Preserve stored pairs exactly. Associate a refusal with the submitting draft and its affected pairs. |
| `apps/web/src/components/staff-iep/author/LessonSkillPicker.tsx` | Search by subject, grade band, title and standard code, ten rows per page. Resolve saved pairs separately. Announce counts, return focus after selection, guard against stale searches and allow explicit replacement or removal. |
| `apps/web/src/components/staff-iep/author/LessonSkillPicker.test.tsx` | Eight component tests cover lazy loading, empty results, retry, paging, filters, stale responses, keyboard interaction, duplicates, cancellation, lookup failures and read-only access. |
| `apps/web/src/components/staff-iep/author/StaffIepSkills.test.tsx` | Seven authoring tests cover exact saves, old links, a failed list, goal and objective refusals and correction. The objective refusal test exercises the actual HTTP client against a simulated 400 response. |
| `apps/web/messages/ar.json` | Added 28 Arabic messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/de.json` | Added 28 German messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/en.json` | Added 28 English messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/es.json` | Added 28 Spanish messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/fr.json` | Added 28 French messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/hi.json` | Added 28 Hindi messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/ja.json` | Added 28 Japanese messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/ko.json` | Added 28 Korean messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/pt.json` | Added 28 Portuguese messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/zh.json` | Added 28 Chinese messages under `staffIep.author.edit.goals.picker`. |

### 3. Checks and counts

I ran the focused tests in an isolated web workspace with the real authoring dependencies. The original five files passed 38/38. I also ran the final seven authoring cases against the original screen with the new messages available. All seven failed on the missing behaviour. They passed on the implementation.

| Command or check | Before | With the picker |
| --- | --- | --- |
| Web Vitest on `src/components/staff-iep/author` and `src/lib/api/iepCanonical.test.ts` | 24 passed, 0 failed | 39 passed, 0 failed |
| Vitest on `src/components/iep-canonical/__tests__/ag8-iep-screens.test.tsx` | 14 passed, 0 failed | 13 passed, 1 failed. With the section 4 patch, 14 passed, 0 failed. |
| Combined Vitest | 38 passed, 0 failed | 52 passed, 1 failed on the branch. 53 passed, 0 failed with the isolated test update. |
| Scoped `tsc --noEmit` over authoring, the edit route and callers | 0 errors | 0 errors both with and without the AG8 patch |
| `pnpm --filter @aivo/web typecheck` | 3,861 diagnostics | 3,861 diagnostics at the same file, line, column and error codes. Zero under authoring. Both runs include 1,466 missing-module diagnostics. |
| `node scripts/run-all-audits.mjs` | 32 passed, 35 failed, 10 missing findings files | Same 32 passed and 35 failed, same ten missing files and no change to gate counts or failure reasons |
| `node scripts/ci/check-official-logo.mjs` and `node packages/design-tokens/scripts/check-raw-colours.mjs` | Both passed, 76 colour paths | Both passed, 76 colour paths |
| Additional raw-colour scan of the author folder | 4 existing literals | Same 4, two in the original authoring screen and two in the chooser tests. Zero additions. |
| `node scripts/ci/check-design-ratchets.mjs` | 40 failures across the partial tree | Same 40. Staff IEP stays at 23 focus utilities and 31 colour literals. |
| `pnpm prod:gaps` and `pnpm check:admin-e2e-wiring` | Both exit 0 | Both exit 0. Same two P2 orphan route reports for OAuth completion and the waitlist gateway webhook fail the stricter release runner. |
| `pnpm turbo lint` and separate author folder ESLint | 1 web task passed, 0 author errors, 1 existing hook warning | Same. Only the web lint task is present in the three-package mirror. |
| `pnpm --filter @aivo/admin-ui test` | 101 passed, 0 failed | 101 passed, 0 failed |
| Catalogue, copy and call-site checks | 0 defects across 1,259 call-site files | 0 defects across 1,260 files, 41 existing staff IEP copy entries. All 280 new translations formatted successfully. |

The full audit and typecheck commands ran in a partial source mirror. Their totals measure the local before/after difference only. Both `mobile:parity:strict` and `journeys:inventory` passed before and after. I did not run repository-wide unit suites, live service tests, staging, device journeys or Actions.

### 4. Requests for the lead

Please apply the patch below to the shared AG8 caller outside `staff-iep/author/**`. It replaces the obsolete Skill ID input interaction with selection of the grade 3 writing skill from the serving graph. It keeps the exact create payload assertion, including the standard. The source blob is `84dc8e2b0408d6421add62fcdee67d446770f777`. I verified `git apply --check` and ran the patched test in an isolated copy. Please rerun the combined tests, web typecheck and all 67 audits in the complete checkout before closing this blocker.

```diff
--- a/apps/web/src/components/iep-canonical/__tests__/ag8-iep-screens.test.tsx
+++ b/apps/web/src/components/iep-canonical/__tests__/ag8-iep-screens.test.tsx
@@ -64,4 +64,6 @@
 const listGoalObjectives = vi.fn();
 const createGoalObjective = vi.fn();
+const listPlanServingSkills = vi.fn();
+const resolvePlanServingSkillRefs = vi.fn();
 const listMeasurementPlans = vi.fn();
 const createMeasurementPlan = vi.fn();
@@ -78,4 +80,6 @@
   return {
     ...actual,
+    listPlanServingSkills: (...a: unknown[]) => listPlanServingSkills(...a),
+    resolvePlanServingSkillRefs: (...a: unknown[]) => resolvePlanServingSkillRefs(...a),
     getGoal: (...a: unknown[]) => getGoal(...a),
     getVersion: (...a: unknown[]) => getVersion(...a),
@@ -343,4 +347,14 @@
 describe("AG8 — StaffIepAuthoring links skills/standards, creates objectives, edits accommodations/services/placement/transition", () => {
   it("creates a goal with linked standardRefs and skillRefs", async () => {
+    const ref = { skillGraphId: "ccss-writing-k-8", skillId: "ccss-writing.3.W.4" };
+    const skill = {
+      ...ref, title: "Produce coherent writing for a task and audience",
+      subject: "writing", gradeBand: "3", standardCodes: ["CCSS-ELA:3.W.4"],
+    };
+    listPlanServingSkills.mockResolvedValue({
+      status: "success",
+      data: { skills: [skill], total: 1, limit: 10, offset: 0, subjects: ["writing"], gradeBands: ["3"] },
+    });
+    resolvePlanServingSkillRefs.mockResolvedValue({ status: "success", data: { resolved: [{ ...skill, valid: true }] } });
     createVersionGoal.mockResolvedValue({
       status: "success",
@@ -356,5 +370,5 @@
         objectivesRequired: true,
         standardRefs: [{ framework: "CCSS", code: "W.3.1" }],
-        skillRefs: [{ skillGraphId: "aivo-core", skillId: "writing.paragraph" }],
+        skillRefs: [ref],
       },
     });
@@ -368,5 +382,5 @@
     const linkStdBtn = [...container!.querySelectorAll("button")].find((b) => b.textContent === en.staffIep.author.edit.goals.addStandard)!;
     const linkSkillBtn = [...container!.querySelectorAll("button")].find((b) => b.textContent === en.staffIep.author.edit.goals.addSkill)!;
-    act(() => {
+    await act(async () => {
       linkStdBtn.click();
       linkSkillBtn.click();
@@ -382,5 +396,8 @@
       setInput(inputs[2]!, "3 sentences");
       setInput(main.querySelector<HTMLInputElement>('input[aria-label="Standard code"]')!, "W.3.1");
-      setInput(main.querySelector<HTMLInputElement>('input[aria-label="Skill ID"]')!, "writing.paragraph");
+    });
+    const addSkill = `${en.staffIep.author.edit.goals.picker.add} ${skill.title}`;
+    act(() => {
+      main.querySelector<HTMLButtonElement>(`button[aria-label="${addSkill}"]`)!.click();
     });

@@ -396,5 +413,5 @@
       targetStatement: "3 sentences",
       standardRefs: [{ framework: "CCSS", code: "W.3.1" }],
-      skillRefs: [{ skillGraphId: "aivo-core", skillId: "writing.paragraph" }],
+      skillRefs: [ref],
       objectivesRequired: false,
     });
```

### 5. Predicted behaviour

A chosen result displays its title, grade band and codes. Only the two identifiers reach the write. A failed list read allows a save without adding a reference. A failed resolution offers retry and cannot establish that a reference is old. Only an explicit invalid resolution shows the earlier reference notice. A rejected pair stays beside its own draft until corrected. A different goal containing that same pair remains unmarked.

The unmodified shared test fails at the removed input. With the patch, a missing Add action, a missing objective pair, an altered legacy pair or the wrong goal payload would fail the focused tests. A new release finding or type error in authoring in the full checkout needs investigation.

### 6. Remaining gaps

The shared caller patch above remains pending. The existing objective client passes the POST body through unchanged, but its declared input lacks the optional skill list. This screen uses a typed local extension for that body. The client owner can add the optional field in a later contract update. The percentage measurement decision remains with the owner and service lane. This change makes no claim that linking a skill changes progress.

## Finding 54 · Lesson skill names · 14 December 2026

### 1. Integration record

I started at `73597cdf999fe6e95157775de192f23c79dcd69f`, one lead-status update beyond `4d4354c0`. I incorporated the shared objective input from `737d0a41` and verified the changes through `a00a9a0033eaf290de802425371efc12a52a5f3a`. The implementation is `fcd0e90d777cd05fb65faa11c55e90b190fd8d03` on `integration/platform-redteam-2026-12-13`. This report follows it.

### 2. Work item and files

**Finding 54 fixed, awaiting lead verification.** The picker presents the sixteen subject names and the grades in school order. The service receives its original codes. A complete message names each action, including the selected state. Titles still come from the service. The shared AG8 update `78716310` is in the baseline and remains unchanged.

| File | Change |
| --- | --- |
| `apps/web/src/components/staff-iep/author/LessonSkillPicker.tsx` | Translate subjects and named grades. Order a copy of the returned bands from Pre-K through adult, share grade formatting with selected and result rows, and translate each accessible action with its title. Keep long native selects inside the narrow layout. |
| `apps/web/src/components/staff-iep/author/StaffIepAuthoring.tsx` | Use the shared `CreateGoalObjectiveInput` without the former local extension. |
| `apps/web/src/components/staff-iep/author/LessonSkillPicker.test.tsx` | Check school order, visible names, service values, the original list and Japanese title-first action names. |
| `apps/web/src/components/staff-iep/author/LessonSkillCatalogue.test.ts` | Derive subjects and grade bands from the real serving graphs in a test only. Format their labels and all four action messages in all ten languages. |
| `apps/web/messages/ar.json` | Added 23 Arabic messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/de.json` | Added 23 German messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/en.json` | Added 23 English messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/es.json` | Added 23 Spanish messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/fr.json` | Added 23 French messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/hi.json` | Added 23 Hindi messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/ja.json` | Added 23 Japanese messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/ko.json` | Added 23 Korean messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/pt.json` | Added 23 Portuguese messages under `staffIep.author.edit.goals.picker`. |
| `apps/web/messages/zh.json` | Added 23 Chinese messages under `staffIep.author.edit.goals.picker`. |

### 3. Checks and counts

The new tests failed on the starting picker and catalogues. The two component tests caught the raw names and the wrong Japanese word order. Each locale failed the graph coverage test. In a second, disposable check I deleted only Japanese creative arts and German adult. Exactly those two cases failed. Restoring both returned the run to 10/10.

| Command or check | Before | After |
| --- | --- | --- |
| Web Vitest on `src/components/staff-iep/author`, `src/components/iep-canonical/__tests__/ag8-iep-screens.test.tsx` and `src/lib/api/iepCanonical.test.ts` | 53 passed, 0 failed in 7 files | 65 passed, 0 failed in 8 files, including 14/14 AG8 |
| Picker and catalogue Vitest with the 12 new cases | 8 passed, 12 failed | 20 passed, 0 failed |
| Scoped strict `tsc --noEmit` over authoring, edit route, callers and API tests | 0 diagnostics | 0 diagnostics including the shared objective type |
| `pnpm --filter @aivo/web typecheck` in the partial checkout | 3,862 diagnostics including 1,467 missing modules | Same counts and locations. Zero in authoring. |
| `node scripts/run-all-audits.mjs` in the partial checkout | 32 passed, 35 failed, including ten missing findings files | Same 32 passed and 35 failed. Mobile parity, inventory and i18n passed. |
| `node scripts/ci/check-official-logo.mjs` and `node packages/design-tokens/scripts/check-raw-colours.mjs` | Both passed, 76 colour paths | Both passed, 76 colour paths |
| Extra author raw-colour scan and global design ratchets | 4 existing literals in author, 40 global failures | Same counts. Staff IEP holds at 23 focus utilities and 31 raw colours. |
| `pnpm prod:gaps` and `pnpm check:admin-e2e-wiring` | Both exit 0, 2 P2 gap reports | Same results. The two P2 reports still fail the stricter aggregate check in this mirror. |
| `pnpm turbo lint` and author folder ESLint | 1 web task passed, 0 author errors, 1 existing hook warning | Same results. Only the web task runs in the partial workspace. |
| `pnpm --filter @aivo/admin-ui test` | 101 passed, 0 failed | 101 passed, 0 failed |
| Catalogue, call-site and surface-copy checks | 0 defects across 1,260 call-site files | 0 defects, 1,260 files and 41 unchanged staff IEP copy entries |

The graph test uses the same subject and grade sources as the service, covering 113 serving graphs and 4,691 skills. The local browser bundle contained zero graph package inputs. In isolated Chromium I rendered the product picker with the real web client, Tailwind configuration, tokens and simulated plan responses. All ten locales passed filter name, order, query value, keyboard focus and action name checks. The page had no horizontal overflow at 390, 834 or 1112 px in any locale.

The D15 Phase A samples already include the picker in [English](../../../design/samples/2026-12-one-product/iep-authoring.html#lesson-skills) and [Arabic](../../../design/samples/2026-12-one-product/iep-authoring-ar.html#lesson-skills). Both goal and objective interactions passed at 390, 834 and 1280 px, six runs with no page errors or overflow. They use a small example list. No sample edit was required.

### 4. Requests for the lead

Please rerun the full web typecheck and release gates in the complete checkout. The partial checkout results measure changes locally and cannot certify a release. The earlier shared AG8 request is closed. The web test reads the actual graph sources and needs no extra list from the service owner.

### 5. Predicted behaviour

A staff member sees Pre-K, kindergarten, grades 1 through 12 and adult in that order for the bands returned. Selecting a translated name sends the unchanged subject or band. A missing name for any serving subject or named band fails the corresponding locale test. The Japanese test fails if the action is forced before the title again.

### 6. Remaining gaps

I did not run a live service, staging, native journeys, the full monorepo unit suites or Actions. At the checked base, the DV2-12 read and web client are still absent. CX2-7 waits for both under the handoff.

## CX2-7 · Lesson practice below measured goal charts · 14 December 2026

### 1. Integration record

I started from `73f1f554044a2564c3bed80c28023fcdbe0d6bee`. The lead added a handoff note during the work. I verified all target files against `8017e81c7e042cd1e29032b6ef43b3529b6c72bf` and based `107f0c281c8896b11be07c0d5c41048a67d88a60` on that tip. The direct child of the implementation is the report-only commit for this section. Both go to `integration/platform-redteam-2026-12-13` in one fast-forward.

### 2. Work item and files

**CX2-7 implemented, awaiting the lead's full-checkout verification.** The card uses Devin's `getGoalLessonContext(goalId)` from DV2-12. It has no write path. The service decides eligibility. The view never prints the service reason. The chart, its input observations, progress decision, report generator and report views are unchanged.

| File | Change |
| --- | --- |
| `apps/web/src/components/iep-canonical/LessonPracticeCard.tsx` | Reads lesson context independently. Shows each skill title, model probability formatted as a percentage, 30-day independent completion count and last practice date. Uses existing tokens and the secondary button. Hidden in print. |
| `apps/web/src/components/iep-canonical/LessonPracticeCard.test.tsx` | Covers all four statuses, retry, failed reads, missing values versus zero, late responses, formatting and ten catalogues. |
| `apps/web/src/components/iep-canonical/GoalProgressDetail.tsx` | On the shared staff and parent route `/learners/[learnerId]/iep/goals/[goalId]`, mounts after the measured figure on the Chart tab for a linked goal. No read on the table or in place of an unavailable chart. |
| `apps/web/src/components/iep-canonical/GoalProgressDetail.test.tsx` | Holds the lesson response open, checks the visible figure and progress summary, then verifies that their HTML is identical when the estimate arrives. |
| `apps/web/src/components/iep-canonical/RecommendationReview.tsx` | On `/learners/[learnerId]/iep/recommendations/[id]`, mounts after Supporting trend when a linked goal has a non-excluded observation. |
| `apps/web/src/components/iep-canonical/__tests__/recommendation-trend.test.tsx` | Checks sibling placement after the measured bars and the independent count. |
| `design/samples/2026-12-one-product/iep-goal.html` | [English D15 sample](../../../design/samples/2026-12-one-product/iep-goal.html#lesson-practice) below the existing observation evidence. |
| `design/samples/2026-12-one-product/iep-goal-ar.html` | [Arabic D15 sample](../../../design/samples/2026-12-one-product/iep-goal-ar.html#lesson-practice) with right-to-left layout. |
| `apps/web/messages/ar.json` | Added ten Arabic messages under `goalLessonPractice`. |
| `apps/web/messages/de.json` | Added ten German messages under `goalLessonPractice`. |
| `apps/web/messages/en.json` | Added ten English messages under `goalLessonPractice`. |
| `apps/web/messages/es.json` | Added ten Spanish messages under `goalLessonPractice`. |
| `apps/web/messages/fr.json` | Added ten French messages under `goalLessonPractice`. |
| `apps/web/messages/hi.json` | Added ten Hindi messages under `goalLessonPractice`. |
| `apps/web/messages/ja.json` | Added ten Japanese messages under `goalLessonPractice`. |
| `apps/web/messages/ko.json` | Added ten Korean messages under `goalLessonPractice`. |
| `apps/web/messages/pt.json` | Added ten Portuguese messages under `goalLessonPractice`. |
| `apps/web/messages/zh.json` | Added ten Chinese messages under `goalLessonPractice`. |

I also checked the family goal and progress explanations, staff case progress tab and goal overview. They show explanations, summaries or links. None draws the goal's measured series. No lesson data was added there. The static D15 goal sample has an observation table for evidence. The product chart placement is covered by the two mount tests.

### 3. Checks and counts

I ran the new placement tests with the new catalogue keys and the original screens. The goal page never requested context and the section after the recommendation trend was still Sufficiency. Both tests then passed with the mounts. The scoped harness used the existing web Vitest configuration, local workspace sources and the homework journey export for the lesson-shell client dependency. The audit mirror is partial. I compared the same set of files before and after, plus the new card and its test.

| Check | Before | After |
| --- | --- | --- |
| Web Vitest on `src/components/iep-canonical`, `src/components/staff-iep/author` and `src/lib/api/iepCanonical.test.ts` | 302 passed, 0 failed in 39 files | 321 passed, 0 failed in 40 files |
| Two screen suites including new regression tests | 9 passed, 2 failed | 11 passed, 0 failed |
| New card suite | No card | 17 passed, 0 failed |
| Scoped strict `tsc --noEmit` including both mounts, tests, authoring and API | 0 diagnostics | 0 diagnostics |
| `pnpm --filter @aivo/web typecheck` in partial checkout | Exit 2, 3,862 diagnostics, including 1,467 missing modules | Exit 2, same totals by file and error code, none in the new files |
| `node scripts/run-all-audits.mjs` in partial checkout | 32 passed, 35 failed, 10 missing findings files | 32 passed, 35 failed, 10 missing findings files. Same gate results and counts. Mobile parity, journey inventory and i18n passed. |
| `node scripts/ci/check-official-logo.mjs` and `node packages/design-tokens/scripts/check-raw-colours.mjs` | Both passed, 76 colour paths | Both passed, 76 colour paths |
| Additional IEP folder raw-colour scan and global design ratchets | 348 existing literals, 37 in the two mount files combined. 40 global ratchet failures | Same counts. No raw colours in the new files. |
| `pnpm prod:gaps` and `pnpm check:admin-e2e-wiring` | Both passed with 2 P2 gaps | Both passed with the same 2 P2 gaps |
| `pnpm turbo lint` and IEP folder ESLint | 1 web task passed, 0 folder errors | 1 web task passed, 0 folder errors |
| `pnpm --filter @aivo/admin-ui test` | 101 passed, 0 failed | 101 passed, 0 failed |
| Catalogue, call-site and surface-copy checks | 0 defects, 1,260 call-site files | 0 defects, 1,261 call-site files |

I rendered the actual card, client and token styles in isolated Chromium with intercepted responses. All ten locales passed keyboard retry from unavailable to ready, date rendering, absence of the private reason and print hiding. All 30 locale and width combinations fit at 390, 834 and 1280 pixels. Both static samples passed all six width and language checks. These checks did not use live learner data.

### 4. Requests for the lead

Please rerun the full web typecheck, the IEP and authoring tests and all 67 audits in the complete checkout. The partial mirror cannot certify the release. No other lane needs a code change for the card.

### 5. Predicted behaviour

A slow read leaves the measured chart and status visible. A ready response adds estimates below that chart. No lesson data gives one empty-state line. An unavailable response gives a generic message and one retry. Inapplicable results leave no card. An estimate inside the measured figure, a changed status, a service reason on screen or any lesson estimate in a printed report would signal a regression. No mobile or CI behaviour change is expected.

### 6. Remaining gaps

No new product gap found. I did not run a signed-in journey against a live service, generate a report PDF, run the full monorepo test suite or perform staging, deployment or workflow operations. The sample and browser data were synthetic. The lead still needs to verify the full checkout.

## CX2-7 · Typed lesson context reasons · 14 December 2026

### 1. Integration record

I checked `9ca1f19948f19ebfac23a69b55bca33a8952f41c`. It already includes the card (`107f0c28`) and its handoff (`6e8a3e99`). Devin narrowed the reason type in `9ca1f199`. I updated the test in `beaa49734080d9c03f8d10ff1fc93ba269c31cbe`. Its direct child adds this note.

### 2. Work item and files

CX2-7 compatibility fix complete. In `apps/web/src/components/iep-canonical/LessonPracticeCard.test.tsx`, two fixtures still used a value outside the new union. The test now checks that all three inapplicable responses, including consent withdrawal or a hold, leave the container empty. It checks that the service outage reason stays hidden and that a successful retry with probability 1 displays 100%. Existing coverage includes 0% and a rounded 68%. No runtime code changed.

### 3. Checks and counts

| Check | Before | After |
| --- | --- | --- |
| Scoped strict TypeScript, including the typed client, both mounts and tests | 2 TS2322 errors at lines 84 and 92 | 0 diagnostics |
| Web Vitest on IEP, staff authoring and the canonical API test | 321 passed, 0 failed in 40 files | 323 passed, 0 failed in 40 files |
| Lesson practice suite, included above | 17 passed | 19 passed |
| `pnpm --filter @aivo/web typecheck` in the partial checkout | 3,864 diagnostics | 3,862 diagnostics. Only the two fixture errors cleared. Both runs had 1,467 missing-module diagnostics. |
| `node scripts/run-all-audits.mjs` in the partial checkout | 32 passed, 35 failed including 10 missing findings files | Same outcomes and finding counts across all 67 checks |
| `pnpm --filter @aivo/admin-ui test` | 101 passed, 0 failed | 101 passed, 0 failed |
| Official logo and standard raw-colour checks | Both passed, 76 colour paths | Both passed, 76 colour paths |
| Additional IEP folder raw-colour scan and design ratchets | 348 existing literals, 40 ratchet failures | Same counts |
| `pnpm prod:gaps` and `pnpm check:admin-e2e-wiring` | Both passed, 2 P2 gaps | Same results |
| `pnpm turbo lint`, IEP folder ESLint and the catalogue, call-site and surface-copy checks | One web task passed, 0 lint errors, 0 message defects | Same results |

The concurrent full web typecheck exhausted the JavaScript heap (exit 134). I reran it separately in the baseline checkout with only the test change. The table uses that completed rerun (exit 2). I compared diagnostics by file and error code.

### 4. Requests for the lead

Please verify the full web typecheck and release gates on a complete checkout including the new client type and this test correction.

### 5. Predicted behaviour

The two fixture errors should clear in CI. Consent withdrawal and holds should leave the chart visible with no lesson card. An outage should show a generic retry without a reason code. A visible reason or a card for an inapplicable result would indicate a regression.

### 6. Remaining gaps

The partial checkout cannot certify the release. I did not run live-service, signed-in, native or report PDF checks. No changes to the protected release paths, services, flags or workflows.

## Findings 61 and 59(a), CX2-7-1 · 14 December 2026

### 1. Integration record

I started from `b46501221df2886387662ad1f17ffe2dc63dddc7`. I checked the intervening changes through `e146132281edd586f2ef1d4472c11d2f707ed273` before replaying the series on that tip. No target file changed in between. The last implementation is `9d57e33c2e916b3a6a7a8056bc210d12e85366b0`.

### 2. Work items and files

- **Finding 61 implemented, `8c8588b6a9c648718609e3ea3f5327bdc9e7f7b8`.** The card starts below the initial viewport at all four widths in both languages. Under `design/samples/2026-12-one-product/` I added `verify-iep-goal.cjs`. Run it without arguments to check the stored pixels or with `--write` to capture both pages in Chromium. It checks the evidence table precedes the lesson card, the width fits and the saved image includes the heading, explanation and values. On phones the full-page viewport places the fixed navigation below the content.
- `design/samples/2026-12-one-product/shots/iep-goal-1112-ar.webp` includes the full Arabic goal screen.
- `design/samples/2026-12-one-product/shots/iep-goal-1112.webp` includes the full English goal screen.
- `design/samples/2026-12-one-product/shots/iep-goal-1440-ar.webp` includes the full Arabic goal screen.
- `design/samples/2026-12-one-product/shots/iep-goal-1440.webp` includes the full English goal screen.
- `design/samples/2026-12-one-product/shots/iep-goal-390-ar.webp` includes the full Arabic goal screen.
- `design/samples/2026-12-one-product/shots/iep-goal-390.webp` includes the full English goal screen.
- `design/samples/2026-12-one-product/shots/iep-goal-834-ar.webp` includes the full Arabic goal screen.
- `design/samples/2026-12-one-product/shots/iep-goal-834.webp` includes the full English goal screen.
- **Finding 59(a) implemented, `c79107c62c4a1bd7ee364446a8d7fbe702db4753`.** I changed only `parent.focus.release.recoveryCta`, `recoveryTitle` and `recoveryBody` for Focus. The learner device needs an internet connection to verify the code. The one-use and expiry details remain. The regression in `apps/web/src/components/parent/focus/FocusCopy.test.ts` checks all three messages and both expiry substitutions.
- `apps/web/messages/ar.json` updates the three recovery messages.
- `apps/web/messages/de.json` updates the three recovery messages.
- `apps/web/messages/en.json` updates the three recovery messages. CX2-7-1 also updates the lesson heading and disclaimer.
- `apps/web/messages/es.json` updates the three recovery messages.
- `apps/web/messages/fr.json` updates the three recovery messages.
- `apps/web/messages/hi.json` updates the three recovery messages.
- `apps/web/messages/ja.json` updates the three recovery messages.
- `apps/web/messages/ko.json` updates the three recovery messages.
- `apps/web/messages/pt.json` updates the three recovery messages.
- `apps/web/messages/zh.json` updates the three recovery messages.
- **CX2-7-1 implemented, `9d57e33c2e916b3a6a7a8056bc210d12e85366b0`.** The English heading is “Lesson practice context (estimate)”. The disclaimer uses two sentences. The other nine titles already follow local conventions, including German noun capitalization. The English goal sample and its four captures now match. `apps/web/src/components/iep-canonical/LessonPracticeCard.test.tsx` checks the rendered heading and exclusion from progress and reports.

### 3. Checks and counts

| Check | Base | Final |
| --- | --- | --- |
| Goal capture verifier | 0 passed, 8 cut off the card | 8 passed, 0 failed |
| D15 `node verify.cjs` with Chromium | The existing check does not inspect screenshot content | 336 passed, 0 failed, including a clean rerun after a concurrent browser crash |
| Focus copy test with regression | 100 passed, 10 failed | 110 passed, 0 failed |
| Lesson card suite with heading regression | 19 passed, 1 failed | 20 passed, 0 failed |
| Web Vitest on IEP components, staff authoring, canonical API and Focus copy | 423 passed in 41 files | 434 passed in 41 files, 0 failed |
| Scoped strict TypeScript for the card, IEP and authoring | 0 diagnostics | 0 diagnostics |
| `pnpm --filter @aivo/web typecheck`, partial checkout | 3,856 diagnostics after isolated retry | 3,856 diagnostics with the same counts by file and code, including 1,446 missing modules |
| `node scripts/run-all-audits.mjs`, partial checkout | 32 passed, 35 failed including 10 missing findings files | Same results and counts for all gates |
| Official logo and standard raw-colour checks | Both passed, 76 colour paths | Both passed, 76 paths |
| Global design ratchets | 40 failures | Same 40 failures in the partial checkout |
| `pnpm prod:gaps` and admin E2E wiring | Both passed, 2 P2 gaps | Both passed, same 2 gaps |
| Turbo lint and focused ESLint | 1 web task, 0 focused errors, 1 existing hook warning | Same results |
| Admin UI Vitest | 101 passed, 0 failed | 101 passed, 0 failed |
| Catalogue, call-site and surface-copy checks | 0 defects | 0 defects, 1,261 call-site files |

The first two base typecheck attempts ran out of memory or were killed. The comparison uses the completed isolated run. The audit mirror is incomplete. These numbers do not certify a release.

### 4. Requests for the lead

Please refresh the D15 gate page from the eight captures and register the revised recovery phrases. Please rerun the full web typecheck and 67 gates in a complete checkout. Finding 59(b), the separate learner pinning sentence, is outside the three recovery keys in this request.

### 5. Predicted behaviour

The stored images should show lesson practice below the observations. If the gate still ends at the initial viewport, check its image source and cropping. The Focus release dialog should describe the connection requirement and show a one-use expiry in every language. The chart, progress and report paths are unchanged.

### 6. Remaining gaps

No live device recovery, service-backed journey, native suite, full monorepo suite or staging run. No workflow, flag, service or deployment change.

## CX2-3 and CX3-1 preparation · 14 December 2026

### 1. Integration record

I started from `4dffcf68da44bce894ae0b76b9e98b7132f50c94` on `integration/platform-redteam-2026-12-13`. The console prerequisite is in `8aea38a2a22de2a4660bc2964233af427cc8878b`, covered in `report-codex-admin-dashboards.md`. The last implementation commit here is `faec878dfa6bae5b5fd73d8b1c0e4b3aaa06697c`.

### 2. Work items and files

**CX2-3, F06 and F07 · `cfd8f2eaa98c79aec74126cf63818cc626efc9de`.** I replaced 41 colour literals with existing tokens and extended the whole-file check. I kept all existing paths.

- `apps/web/src/components/iep-canonical/GoalProgressDetail.tsx` uses semantic colours for the measured goal chart, its labels and supporting text. Data and chart geometry stay the same.
- `apps/web/src/components/iep-canonical/RecommendationReview.tsx` uses tokens for the review indicators and controls.
- `apps/web/src/components/staff-iep/author/StaffIepAuthoring.tsx` and `StaffIepChooser.test.tsx` use the theme utilities for the authoring control and its assertions.
- `packages/design-tokens/scripts/check-raw-colours.mjs` and `check-raw-colours.test.mjs` cover 14 more paths across the goal chart, practice card, picker, authoring, coach and console. The gallery commit adds five more.
- `scripts/ci/design-ratchets.json` lowers only the two measured counts. I verified 124 files across the two folders against the branch. The IEP count fell from 349 to 312 and staff authoring from 31 to 29. The two changed literals in test code do not count. No check logic or workflow changed under CI.

**CX3-1 preparation, D11 K5 · `faec878dfa6bae5b5fd73d8b1c0e4b3aaa06697c`.** The local sample uses the existing gallery at `/design-system/learning-patterns?practice=order`. Add `&locale=ar&register=g912&ls=1` for a quiet Arabic example for an older learner.

- `apps/web/src/components/primitives/OrderPractice.tsx` uses Sequencer. The learner can undo, confirm and revise. The response retains the original item indexes. Checks, specialized activities and unsupported steps use the caller's fallback.
- `apps/web/src/components/primitives/OrderPractice.module.css` sets logical spacing, target and text sizes and the compact stage list.
- `apps/web/src/app/design-system/learning-patterns/page.tsx` selects the example on request after the existing server visibility check.
- `OrderPracticeGallery.tsx` in that folder uses the six lesson stages and existing catalogue entries, with a local plant sequence. `OrderPracticeGallery.test.tsx` checks routing, fallback, access, ordering, review and revision.

### 3. Checks and counts

| Check | Before | After |
| --- | --- | --- |
| Web Vitest for IEP, staff authoring, canonical API and Focus copy | 434 passed, 0 failed | 434 passed, 0 failed in 41 files |
| Console hydration and role suite, extended | 24 passed, 1 failed | 25 passed, 0 failed |
| Gallery tests with candidate modules and the original route | 8 passed, 3 failed | 11 passed, 0 failed |
| Whole-file colour coverage regression | 3 passed, 1 failed | 4 passed, 0 failed |
| Further gallery coverage regression | 4 passed, 1 failed | 5 passed, 0 failed |
| Standard raw-colour scan | 76 paths, 0 failures | 90 then 95 paths, 0 failures |
| Design tokens and admin UI Vitest | 78 and 101 passed, 0 failed | 78 and 101 passed, 0 failed |
| Logo, production gaps, admin E2E wiring | All passed, 2 P2 gaps | All passed, same 2 P2 gaps |
| Turbo lint and focused ESLint | 1 web task, 0 focused errors, 1 hook warning | 1 web task, 0 focused errors, same warning |
| Catalogue, call sites and surface copy | 0 defects, 1,261 call-site files | 0 defects, 1,263 call-site files |
| Global design ratchets in the partial checkout | 40 failures | Same 40 failures |
| Web typecheck in the partial checkout | 3,856 diagnostics, 1,446 missing modules | 3,863 diagnostics, 1,450 missing modules |
| `node scripts/run-all-audits.mjs` before each push | 32 passed, 35 failed | 32 passed, 35 failed, same counts by gate including 10 missing findings files |

The partial web typecheck adds four unresolved imports from `@aivo/lesson-shell/client` and `@aivo/learner-ui/presentation` and three callback parameters whose types come from those modules. A scoped strict check using the actual lesson types, stages, reducer, Sequencer and age band gave 0 diagnostics across 18 sources. All 14 type probes passed. The harness used source exports and stand-ins for the other two galleries. Expanding beyond that scope still gave 304 diagnostics in dependencies. The separate scoped IEP and authoring check passed. The strict mobile parity and journey inventory gates passed.

In Chromium the practice gallery passed 40 of 40 layouts across ten locales, with keyboard input, confirmation, controls at least 64 px high and body text at least 18 px. The token exercise compiled 16 utilities and measured three status contrasts of 5.21 to 1, 4.84 to 1 and 7.24 to 1. In the eight D15 goal layouts, 112 of 112 visible targets tested reached 44 px in both dimensions. Minimum measured card text contrast was 14.97 to 1.

### 4. Requests for the lead

Please rerun the web typecheck, design ratchets and 67 audits in a complete checkout with the packages built. The console report lists the missing step 3 builders, queue read and equality test. Please review the ordering example in the gallery before any product integration.

### 5. Predicted behaviour

The goal chart should keep its observations and geometry as the theme changes. The order example should open only on the requested gallery view. Moving an item leaves the answer editable until confirmation. Returning to edit keeps the chosen sequence. A scored check should stay with its original renderer.

### 6. Remaining gaps

The homes and queue still wait on Devin. CX2-3 covers the files listed above. CX3-1 is preparation only. No learner Home, generated workspace, eligibility, scoring, persistence, flag or service changed. I did not run the complete web or platform-admin suite, mobile or native suites, a signed-in service journey, a screen reader, the full render matrix, a complete application build or staging.

## Pull request 604

I started at `f57d95d5b` on `integration/platform-redteam-2026-12-13`. The D23 prompt was already merged. I refreshed through `e72e80e4f` before delivery. The last evidence commit before this report is `d9833887f`. The owner allowed one integration push and its automatic checks while #607 was open. No manual workflow, PR, staging operation, flag, permission, schema or service change.

### Decisions and changes

| Item | Commit | Result |
| --- | --- | --- |
| 1. Mobile top bar | 86fd404e6 | At 320 px keep the single-membership area label truncated with its full title. With a workspace switcher, hide the chip through 375 px. `AdminConsoleTopbar.tsx` selects the compact treatment only for the legacy header. `AdminScopeSwitcher.tsx` gives the workspace icon 48 px below md and anchors the list to the header. The default switcher is unchanged. |
| 2. Coupon approval | eb2204b40 | `coupons/page.tsx` passes the signed operator and audit visibility. `CouponsClient.tsx` reviews the actual single or bulk request and keeps one request key. `CouponApproval.tsx` requests billing verification for config:update, sends both headers through the existing BFF client, validates the returned codes and distinguishes written, missing, unknown and replayed audit outcomes. The reference is the request key and the time is local receipt time. No server receipt ID is implied. An uncertain response needs an explicit retry with fresh proof and the same key. Added copy under paA.coupons in all ten platform catalogues. |
| 3. Lead changes | Reviewed at f57d95d5b | Confirmed the OrderPractice move, Sequencer, namespaces, gallery, tests and colour lists. Audit selects auditedTenant and sends tenantId. Checked the seven terminology edits and eleven IEP strings for meaning, with no obvious loss of the history or estimate qualifications. This is not native-language sign-off. StatStrip and the four support tiles expose stable identifiers. The StepActivity digest matches the generated manifest. No pinned renderer changed. |
| D22 | 71dcb0fed | `ai-governance/page.tsx` uses the same @aivo/security/platform content.manage decision as the moderation route, with the verified wire role and effective grants. The server skips the source and omits its summary and mixed subtitle when denied. `AiGovernanceClient.tsx` receives only a boolean, defaults to denied, and creates neither the moderation fetcher nor its grid when denied. Costs remain. `fallback-localization.test.tsx` opts into the permitted case. No policy edits. |
| Held support proposal | 1f339c45e | Replaced `staff-journeys/support-ui-proposal-2.patch`, 22 files, outside live code. Keep drawers and drafts mounted on reread, clear lookup on closure, refresh uncertain sends without resending, handle nested Escape only in the newest trap, drop Engineering as a destination and restore review focus. Preserve reasons on failure, refresh the timeline with team and reason, fix heading levels, tolerate isolated invalid lookup rows, remove unused copy and cover all home variants. The inbox summary does not expose free-text reasons. |
| D20 | f7c6601df | [Held queue](integrations/student-match-queue.patch) and [provider entry and return design](integrations/sign-in-states.md). The patch uses the canonical school context and the existing classroomSync reader. No live caller or forwarding entry. No provider starts, callback changes or instant login. |
| Co-learning race | 3c58b3c75 | [Test-only proposal](cutover/parent-colearning-resume.patch) for the owning lane. The ended heading can paint before the passive effect requests the debrief. Complete the session read in act and check both matching and mismatched summaries without a longer wait. |

### Verification

I used a sparse checkout via the connected GitHub account because direct Git transport requested credentials. I verified the base commit, file hashes and trees, then checked each proposed commit tree against the locally staged tree. I used local dependencies outside the project and isolated fixtures. No dependencies or build settings changed.

| Check | Base | Revised |
| --- | --- | --- |
| Web Vitest, AdminConsoleTopbar.test.tsx | 2 failed, 1 passed | 3 passed on the web config. Chromium found 8 overflows in 40 cases before, 0 in 40 after. At 320 px both directions fit the account control and the open workspace list. |
| CouponApproval.test.tsx and mounted checks | Mounted flow 3 failed, 1 passed. The approval module did not exist. Testing a first pass against the reduced browser catalogue caught 13 failures in 17 tests. | 17 tests passed with clientMessages, 4 mounted cases passed separately. An early focus assertion in the temporary harness failed once under concurrent compilation. The 8 Chromium runs all reached and focused the receipt. |
| incident-access.test.tsx | 2 failed, 1 passed | 3 passed. Marketing and a narrowed administrator skip moderation. A permitted operator retains both reads. |
| Platform Vitest, dashboard, chart, role parity, switches, incident access, moderation fallback and coupon suites | 95 passed in the six original dashboard, role, switch and fallback files | 126 passed in 11 files, including the two existing expected failures on legacy wrappers. Separate BFF client and step-up marker tests 9 passed. |
| Held support tests, isolated Vitest | Original proposal run with unchanged reply assertions as ordinary tests, 40 passed and 13 new failures | 53 passed. With the seven platform selection cases, 60 passed. Six additional inbox checks passed. Focused typecheck and 8 browser checks passed. |
| Held matching tests | Page regression failed | 22 passed. Extractor reports the two intended missing entries and 41 unrelated stale manual entries in the subset. The held patch passed the term and strict glossary checks. |
| Co-learning test with delayed setImmediate | 2 of 2 passed normally, 1 of 2 with 30 ms simulated dispatch delay | 3 of 3 passed normally and delayed. Removing the session match in scratch fails the negative case. |
| All three held diffs | | git apply --check --whitespace=error-all passed against the applicable files. |

The web term checker found 2 accepted, 0 unexpected and 0 stale findings. The pnpm i18n:check wrapper hit an IPC permission error. Running the same validator with `node --import tsx scripts/i18n-mt.ts --check -- --strict` passed all nine translated catalogues. I did not change active web copy.

## D23

### Platform home

`b66157d29` adds the page choice in `apps/platform-admin/src/app/platform/page.tsx`, the composition in `components/dashboard/PlatformHome.tsx`, its scoped `PlatformHome.module.css`, and `app/platform/__tests__/home-v3.test.tsx`. The workforce exit and console admission still run first. The current authorized, localized dashboard builder supplies all values. The top four cards use the shared row and card styling. The remaining figures, queues, exact chart tables, audit activity and secondary signals stay available when supplied. The projection has formatted values without verified comparison windows. I display the period and source, without parsing formatted text into historical numbers. Free-text support subjects and incident titles stay off the new home.

| AIVO_PLATFORM_HOME_V3 | AIVO_PLATFORM_CONTROL_PLANE_V2 | Result |
| --- | --- | --- |
| Off | Off | Existing overview in the current shell |
| Off | On | Existing CommandHome in the control-plane shell |
| On | Off | Rebuilt home in the current shell |
| On | On | Rebuilt home in the control-plane shell, pending confirmation of precedence |

Neither switch enables the other. These are render choices only. The home tests failed 3 of 7 on the base and passed all 7 after the change. The suite exercises all four combinations, the workforce exit, an unavailable read, invalid period handling and a private case subject.

### D14 and D15

Step 6 for customer homes still waits for the new step 3 models. The existing district builder predates the required comparison and series contract. School and special education still embed learner names in row text and action labels. There is no separate sponsor builder or verified queue read with tile-to-row equality tests. The school entry is `/admin`. Rebuild the existing `/admin/school/[schoolId]/sped?tab=deadlines` on the queue pattern in the same series as name-free home rows. Keep one list. Admission, the sponsor guard and both old home routes are unchanged. The lead's D23 entry opens no D15 area. No D15 page or reader was changed.

### Evidence and limitations

[Capture manifest](evidence/d23-codex/captures.sha256) records SHA-256 of the original PNGs. Each image alongside it uses the same relative name with a lossless WebP extension. These are local fixtures with fictional data, mocked service boundaries and no signed-in deployment. The platform captures render the actual page content and component styles with space reserved for shell navigation. The top-bar harness substitutes a logo-sized box at larger widths. The governance captures are server renders before the client grid completes its read.

- [Platform](evidence/d23-codex/platform) covers 390, 834, 1112 and 1440 px in English and Arabic. All 16 before/after pairs were byte-identical for home off, both with and without the control plane. In all 16 V3 views, no horizontal overflow or visible control below 44 px high. At 1440 the first plotted chart ended at 895 px in English and 845 px in Arabic in the content fixture.
- [Top bar](evidence/d23-codex/topbar) records the 320 px regression and menu. [Coupons](evidence/d23-codex/coupons) covers review, verification and receipt. [Governance](evidence/d23-codex/governance) covers Marketing and an authorized operator. These are PR 604 corrections without a new flag.
- [Held support](evidence/d23-codex/support) covers review, failed delivery and hand-off. [Held matching](evidence/d23-codex/matching) covers five widths in both directions. Ten before/after pairs matched with the switch off.

The focused platform `tsc --noEmit` found 0 diagnostics with a direct source alias for the operator provisioning types. Shared admin UI Vitest passed 101 of 101. The paired sparse checks passed admin E2E wiring and the no-fixtures guard. The i18n call-site scan found 0 defects in 70 base and 72 final files. The design checker reported the same 119 ledger failures in both subsets. The surface-copy check reported 0 blocking strings and the same 24 incomplete folder counts on both. I did not lower a ledger against absent files. `node scripts/run-all-audits.mjs` reported 0 passed and 67 failed on both attempts in this partial workspace. The complete workspace build, full app suites, authenticated browser journeys, native devices, assistive technology, live payment and mail delivery, provider callbacks, staging and production remain unverified.

### Requests for the lead

1. Add `/platform` to the switch-on job for all four combinations, including a restricted operator, workforce exit, Arabic and a failed source. Confirm precedence with the owner. Repeat the full checks in a complete checkout. If precedence is reversed, the both-on test should fail. A moderation request as Marketing or a missing costs grid would disprove the D22 fix.
2. Ask Devin to complete the two coupon convenience wrappers and convert the two pinned contract cases to ordinary passing tests with all assertions intact. The live screen uses the shared transport directly. Confirm the existing content.manage contract with Devin. No new grants are needed.
3. Keep support held for service review, especially the update precondition and 409 handling, uncertain sends and team enforcement. Confirm the visible requester address rule with Devin. Review the overlay-kit change with the input lane. Add the five previously listed admin forwarding patterns only with the approved patch.
4. For D20, ask Devin to reconcile the route guard and actor source. The guard currently admits platform and district roles and populates req.user while the matching handlers expect school access and read req.auth. Verify school, learner, tenant, connection and pending status on the server, plus email verification. In the same commit as the first approved screen add integrations GET `/api/integrations/connectors/:id/student-match-queue` and POST `/api/integrations/connectors/:id/student-match-queue/:itemId/resolve`. Run `node apps/web/scripts/extract-bff-calls.mjs --check`. Keep provider routes closed pending confirmation of the same-browser return.
5. Route the co-learning test proposal to the owning lane and notify design when each D14 builder lands. A home row or accessible name containing a learner's name blocks that home and the coupled queue.
