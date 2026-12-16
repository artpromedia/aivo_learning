**C0. The D23 checkout was incomplete.** I verified the full platform-admin package and a subset of the web repository. See [D23 close-out](#close-out) for checked revisions, remaining failures and the full-checkout request.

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

The initial review below records the first nine commits. [Close-out](#close-out) supersedes the status, requests and verification limits in that review.

### Platform home

`b66157d29` adds the page choice in `apps/platform-admin/src/app/platform/page.tsx`, the composition in `components/dashboard/PlatformHome.tsx`, its scoped `PlatformHome.module.css`, and `app/platform/__tests__/home-v3.test.tsx`. The workforce exit and console admission still run first. The current authorized, localized dashboard builder supplies all values. The top four cards use the shared row and card styling. The remaining figures, queues, exact chart tables, audit activity and secondary signals stay available when supplied. The projection has formatted values without verified comparison windows. I display the period and source, without parsing formatted text into historical numbers. Free-text support subjects and incident titles stay off the new home.

| AIVO_PLATFORM_HOME_V3 | AIVO_PLATFORM_CONTROL_PLANE_V2 | Result |
| --- | --- | --- |
| Off | Off | Existing overview in the current shell |
| Off | On | Existing CommandHome in the control-plane shell |
| On | Off | Rebuilt home in the current shell |
| On | On | Rebuilt home in the control-plane shell, confirmed by the lead under D14 choice 4 |

Neither switch enables the other. These are render choices only. The home tests failed 3 of 7 on the base and passed all 7 after the change. The suite exercises all four combinations, the workforce exit, an unavailable read, invalid period handling and a private case subject.

### D14 and D15

Step 6 for customer homes still waits for the new step 3 models. The existing district builder predates the required comparison and series contract. School and special education still embed learner names in row text and action labels. There is no separate sponsor builder or verified queue read with tile-to-row equality tests. The school entry is `/admin`. Rebuild the existing `/admin/school/[schoolId]/sped?tab=deadlines` on the queue pattern in the same series as name-free home rows. Keep one list. Admission, the sponsor guard and both old home routes are unchanged. The lead's D23 entry opens no D15 area. No D15 page or reader was changed.

### Evidence and limitations

[Capture manifest](evidence/d23-codex/captures.sha256) records SHA-256 of the original PNGs. Each image alongside it uses the same relative name with a lossless WebP extension. These are local fixtures with fictional data, mocked service boundaries and no signed-in deployment. The platform captures render the actual page content and component styles with space reserved for shell navigation. The top-bar harness substitutes a logo-sized box at larger widths. The governance captures are server renders before the client grid completes its read.

- [Platform](evidence/d23-codex/platform) covers 390, 834, 1112 and 1440 px in English and Arabic. All 16 before/after pairs were byte-identical for home off, both with and without the control plane. In all 16 V3 views, no horizontal overflow or visible control below 44 px high. At 1440 the first plotted chart ended at 895 px in English and 845 px in Arabic in the content fixture.
- [Top bar](evidence/d23-codex/topbar) records the 320 px regression and menu. [Coupons](evidence/d23-codex/coupons) covers review, verification and receipt. [Governance](evidence/d23-codex/governance) covers Marketing and an authorized operator. These are PR 604 corrections without a new flag.
- [Held support](evidence/d23-codex/support) covers review, failed delivery and hand-off. [Held matching](evidence/d23-codex/matching) covers five widths in both directions. Ten before/after pairs matched with the switch off.

The original platform `tsc --noEmit` used a partial checkout and a source alias for operator provisioning types. It missed two missing-operator errors. See E1–E5 below for the corrections and complete platform rerun. Shared admin UI Vitest passed 101 of 101. The paired sparse checks passed admin E2E wiring and the no-fixtures guard. The i18n call-site scan found 0 defects in 70 base and 72 final files. The design checker reported the same 119 ledger failures in both subsets. The surface-copy check reported 0 blocking strings and the same 24 incomplete folder counts on both. I did not lower a ledger against absent files. `node scripts/run-all-audits.mjs` reported 0 passed and 67 failed on both attempts in this partial workspace. The complete workspace build, full app suites, authenticated browser journeys, native devices, assistive technology, live payment and mail delivery, provider callbacks, staging and production remain unverified.

### Initial requests for the lead (superseded)

1. Add `/platform` to the switch-on job for all four combinations, including a restricted operator, workforce exit, Arabic and a failed source. Confirm precedence with the owner. Repeat the full checks in a complete checkout. If precedence is reversed, the both-on test should fail. A moderation request as Marketing or a missing costs grid would disprove the D22 fix.
2. Ask Devin to complete the two coupon convenience wrappers and convert the two pinned contract cases to ordinary passing tests with all assertions intact. The live screen uses the shared transport directly. Confirm the existing content.manage contract with Devin. No new grants are needed.
3. Keep support held for service review, especially the update precondition and 409 handling, uncertain sends and team enforcement. Confirm the visible requester address rule with Devin. Review the overlay-kit change with the input lane. Add the five previously listed admin forwarding patterns only with the approved patch.
4. For D20, ask Devin to reconcile the route guard and actor source. The guard currently admits platform and district roles and populates req.user while the matching handlers expect school access and read req.auth. Verify school, learner, tenant, connection and pending status on the server, plus email verification. In the same commit as the first approved screen add integrations GET `/api/integrations/connectors/:id/student-match-queue` and POST `/api/integrations/connectors/:id/student-match-queue/:itemId/resolve`. Run `node apps/web/scripts/extract-bff-calls.mjs --check`. Keep provider routes closed pending confirmation of the same-browser return.
5. Route the co-learning test proposal to the owning lane and notify design when each D14 builder lands. A home row or accessible name containing a learner's name blocks that home and the coupled queue.

### Close-out

#### Family verification and Area 2 on the complete checkout

**C0.** The initial sparse checkout lacked workspace modules and test files, so my earlier focused runs could not establish whole-web coverage. I reconstructed the complete file tree from the archive cache and Git objects fetched from GitHub. Before running package commands, `git status` reported a clean working tree on `integration/platform-redteam-2026-12-13`. `git rev-parse HEAD` returned `cfd95af122c6facf1b0649c3116c6cb9ae6f292a`. The root tree matched `e86d8b196e1e5a21e8d8a4758a50c1aca4a54a7b`, with 25,992 tracked files and no sparse paths. `pnpm install --frozen-lockfile` and `pnpm turbo build --filter="./packages/*"` passed, with all 62 tasks built. Git transport required credentials, so I fetched through the GitHub connector, verified object IDs locally and used Git merge.

| Check | Family changes on `cfd95af1` | Integrated through `6e51091d` with Area 2 |
| --- | --- | --- |
| `cd apps/web && npx vitest run` | 14,893 passed, 3 failed, 48 skipped in 1,379 files | 15,422 passed, 0 failed, 48 skipped in 1,405 files |
| `pnpm --filter ./apps/web run typecheck` | Exit 0 | Exit 2, one `TS2322` in the learner keyboard test |
| `pnpm --filter ./apps/platform-admin run test --maxWorkers=2 --minWorkers=1` | 1,820 passed in 208 files | 1,822 passed in 208 files |
| `pnpm --filter ./apps/platform-admin run typecheck` | Exit 0 for application and tests | Exit 0 for application and tests |
| `node scripts/run-all-audits.mjs` | 64 of 67 passed | 66 of 67 passed |
| `node scripts/ci/check-design-ratchets.mjs`, `node scripts/ci/check-official-logo.mjs` and `node apps/web/scripts/extract-bff-calls.mjs --check` | All three exited 0 | Design failed in `comms-svc`. Logo and BFF passed |

The unpartitioned `npx vitest run` and retries with four and three workers exited 137 under memory pressure. I completed the same suite with `npx vitest run --shard=i/n`, using a disk-backed temporary directory. I discarded interrupted runs and counted only finished groups. I compared their paths with all seven patterns in `apps/web/vitest.config.ts` and checked that each file appeared exactly once. The web typecheck ran separately. I added no skips or navigation exceptions.

**Web coverage.** On the family tree the only failures were the three cases in `TeacherReads.test.tsx`. Shards 2 and 4 of 4 finished. I covered the two interrupted quarters with shards 1–3 and 7–9 of 12. The 48 skipped cases are included in the collected counts. On the merged tree, all 13 teacher-read and 31 educator-shell cases passed, including the lead’s `bd61a017` role correction.

The first integrated pass across 12 shards reported 15,415 passed, 7 failed and 48 skipped. Four failures came from my new account-security fixtures, based on the earlier read. I aligned those fixtures with the lead’s recorded 7.1 decision. The page still uses the same role helper. The other three came from the learner rhythm-pad reconnect and restored-verdict probes. I rechecked the complete groups for the new fixtures and the tests changed by `6e51091d`, plus the learner group. The final tally includes the second runs of shards 1, 2, 4 and 5 and the eight other completed shards. The only file differences in those eight runs were test files belonging to other shards. All 33 account-security cases passed. The seven tests in `d01-learning-probe-scene-owned-reconnect.test.tsx` and `d01-learning-probe-verify7-restored-verdict.test.tsx` passed in shard 5 with two workers after three failures with three workers. I did not change either file. For a full rerun from `apps/web`, run `npx vitest run --shard=i/12` for each integer `i` from 1 to 12. I used `VITEST_MIN_FORKS=1` with `VITEST_MAX_FORKS=2` for the reruns.

**Typecheck.** The web compiler exceeded the available memory in a single pass. I used the installed TypeScript incremental builder with the original web configuration, saving its diagnostics in batches. It processed all 7,280 files. I then ran the workspace typecheck again. The single remaining diagnostic is `src/components/learner/stage/StageScene.cloudCoachPhone.test.tsx:442`. The `onSubmit` mock introduced in the keyboard follow-up returns `{ ok: true }`. The component requires `Promise<SceneSubmitResult>`. Its ten Vitest cases pass. I flagged it for Antigravity. A mock typed `async (): Promise<SceneSubmitResult> => null` preserves the expectation that pressing Enter on the focused control never submits.

**Audit findings.** The untouched base and family edit initially had the same five failures. Installing Helm and Kustomize locally cleared both render checks. Three generated journey files were stale, mobile parity reported a missing direct roster read on the teacher page, and nine non-English catalogues lacked `team.accept.blurb.sponsor_admin`. Area 2 completes the sponsor invitation message in all ten languages. The earlier inventory commit `dc1e78cd` cleared `journeys:inventory`. The onboarding update removed one hard-coded string. I ran `node scripts/check-language-surface-copy.mjs --update-ratchet` to lower its count from nine to eight. The final audit run still reports `mobile:parity:strict` because mobile `TeacherHome` calls `listTeacherRoster` and the web `/teacher` page has no direct call. The separate design check reports 180 raw colour literals in `services/comms-svc` against the recorded 171, the nine identified by the lead in Devin’s follow-up 7.6. The ledger is unchanged. The BFF check covers 891 web and 237 platform-admin call sites.

##### Sections 1 and 1b. Family workspace and read states

The integration branch received `1f5b159e` and `5f05fefd` during the full family run. All three files match the tested changes byte for byte. I retained the incoming commits by fast-forward merge and added the missing image pairs. `1f5b159e` uses the literal destinations `/parent/messages` and `/parent/notifications`. In `5f05fefd`, the layout test supplies a parent session and tenant flag, then passes its actual rollout context through the selected shell. The progress tests await the server page and exercise the existing roster reader. They check the sign-in link after an expired session, a retry that restores the correct learner after a temporary failure, and the onboarding link only after a successful empty read. Neither admission nor production switch values changed.

Run this from `apps/web` on the original tree and again with the family changes. The navigation case failed once, Focus failed twice and progress failed three times before the fix. The post-change files pass 1, 6 and 31 cases respectively. The five additional cases cover the other family setting.

```sh
npx vitest run scripts/internal-navigation.test.ts src/app/parent/focus/__tests__/focus-page-rollout.test.tsx src/components/parent/ParentReadStates.test.tsx src/components/teacher/TeacherReads.test.tsx
```

All four routes below use `AIVO_FEATURE_ONE_PRODUCT_FAMILY`. [Family image index](closeout/evidence-codex/family-read-states/family-read-states.json) lists the paths and hashes for 96 pairs. All 96 original and off renders matched across English and Arabic at 320, 390, 768, 834, 1112 and 1440 px. The 24 earlier switched inbox renders also matched after making the links literal.

| Route | Regression test | [320 px screenshot pairs](closeout/evidence-codex/family-read-states/family-read-states-320.zip) |
| --- | --- | --- |
| `/parent/messages` | `internal-navigation.test.ts` | `messages-inbox` |
| `/parent/notifications` | `internal-navigation.test.ts` | `notifications-inbox` |
| `/parent/focus` | `focus-page-rollout.test.tsx` | `focus-center`, `focus-paused` |
| `/parent/progress` | `ParentReadStates.test.tsx` | `progress-expired`, `progress-retry`, `progress-recovered`, `progress-empty` |

##### C10. Area 2 access

`a299bd22` uses Devin’s `f7a19878` reads. Every web route in this table uses `AIVO_FEATURE_ONE_PRODUCT_ACCESS` through `oneProductAccessEnabled()`. The reader also requires the existing V2 entry path. The merge retains `2be1e55d`. A fresh refusal takes precedence over an older session. With the notice absent, a parent reaches `/parent/home`, a paraprofessional reaches `/teacher/students`, a therapist reaches `/therapist`, a counselor or case manager reaches `/staff/me/caseload` and a learner reaches `/learner` in both modes. `access-status.test.tsx` passed all 44 cases after the merge, including a refusal in a browser with a teacher session. The selected view retains the existing provider, tenant, session and role checks, invitation and MFA decisions, credential-specific password recovery, and the signed return destination. The two parent confirmations keep their original wording and submit the same document versions. The product name in the changed prose is Aivo Learning.

The [Area 2 evidence directory](closeout/evidence-codex/area2/) contains 486 pairs. Each pair uses an offline Chromium render with synthetic sessions and service responses. All original and off comparisons matched. After `2be1e55d`, I repeated the 160 status captures with a fresh refusal and an earlier parent session in the setup fixture. Both modes showed the refusal before reading the parent session, and all 160 images still matched. In the tables, a state such as `signin` identifies `off-signin-en-320.webp` and `on-signin-en-320.webp` in the linked archive. Onboarding puts the mode last, as in `setup-en-320-off.webp` and `setup-en-320-on.webp`. The corresponding JSON indexes give all sizes, English and Arabic filenames, test states and checksums.

| Route or state | Test that failed on the earlier presentation | Off and on screenshots at 320 px |
| --- | --- | --- |
| `/signin, /signin?reason=expired, /signin?recovery=1` | `access.test.tsx` | [signin, expired, reset](closeout/evidence-codex/area2/access-en-320.zip) |
| `/signup → /signin?intent=signup` | `access.test.tsx` | [signup](closeout/evidence-codex/area2/access-en-320.zip) |
| `/signin/learner` | `learner-access.test.tsx` | [picker, pin](closeout/evidence-codex/area2/access-en-320.zip) |
| `/welcome` | `WelcomeScreen.access.test.tsx` | [welcome](closeout/evidence-codex/area2/access-en-320.zip) |
| `/context` | `access-steps.test.tsx` | [context](closeout/evidence-codex/area2/access-en-320.zip) |
| `/signin/verify` | `access-steps.test.tsx` | [verify](closeout/evidence-codex/area2/access-en-320.zip) |
| `/signin/review` | `access-steps.test.tsx` | [review](closeout/evidence-codex/area2/access-en-320.zip) |
| `/signin/recovery` | `access-steps.test.tsx` | [recovery](closeout/evidence-codex/area2/access-en-320.zip) |
| `/signin/district` | `identity-access.test.tsx` | [district](closeout/evidence-codex/area2/identity-en-320.zip) |
| `/signin/legacy` | `identity-access.test.tsx` | [legacy, notice](closeout/evidence-codex/area2/identity-en-320.zip) |
| `/forgot-password?credential=identity` | `identity-access.test.tsx` | [forgot](closeout/evidence-codex/area2/identity-en-320.zip) |
| `/reset-password with a synthetic nonempty token` | `identity-access.test.tsx` | [resetlink](closeout/evidence-codex/area2/identity-en-320.zip) |
| `/verify-email` | `access-return.test.tsx` | [confirm](closeout/evidence-codex/area2/access-status-en.zip) |
| `/signin/callback/oauth` | `access-return.test.tsx` | [callback](closeout/evidence-codex/area2/access-status-en.zip) |
| `/signin/email/verify` | `access-return.test.tsx` | [code](closeout/evidence-codex/area2/access-status-en.zip) |
| `/signout` | `access-return.test.tsx` | [signout](closeout/evidence-codex/area2/access-status-en.zip) |
| `/signin/callback/complete` | `ExchangeRunner.state-matrix.test.tsx` | [deactivated, suspended, staff](closeout/evidence-codex/area2/access-exchange-en.zip) |
| `/invite/[token]` | `access-invitation.test.tsx` | [inviteFamily, inviteStaff, inviteDistrict, inviteMismatch, inviteExpired](closeout/evidence-codex/area2/invitations-security-en-320.zip) |
| `/accept-invite` | `recipient-routing.test.tsx`, `AcceptInviteClient.test.tsx` | [invitePrivate](closeout/evidence-codex/area2/invitations-security-en-320.zip) |
| `/account/security` | `account/security/__tests__/page.test.tsx` | [password, security](closeout/evidence-codex/area2/invitations-security-en-320.zip) |
| `/district-access` | `district-access/__tests__/invitation.test.tsx` | [guest, create, matched, mismatch, expired](closeout/evidence-codex/area2/district-invitations-en-320.zip) |
| `/platform-handoff` | `access-status.test.tsx` | [handoff](closeout/evidence-codex/area2/status-en-320.zip) |
| `/signin/workspace-not-set-up` | `access-status.test.tsx` | [setup](closeout/evidence-codex/area2/status-en-320.zip) |
| `Root 404` | `access-status.test.tsx` | [missing](closeout/evidence-codex/area2/status-en-320.zip) |
| `/lti/launch` | `access-status.test.tsx` | [launch, signedOut, blocked](closeout/evidence-codex/area2/status-en-320.zip) |
| `/lti/deep-link` | `access-status.test.tsx` | [deepLink](closeout/evidence-codex/area2/status-en-320.zip) |
| `/lti/activities/[assignmentId]` | `access-status.test.tsx` | [activity](closeout/evidence-codex/area2/status-en-320.zip) |
| `/onboarding/setup` | `setup-frame.test.tsx` | [setup](closeout/evidence-codex/area2/onboarding-en-320.zip) |
| `/onboarding/learner/new` | `setup-frame.test.tsx` | [learner-new](closeout/evidence-codex/area2/onboarding-en-320.zip) |
| `/onboarding/learner/school` | `setup-frame.test.tsx` | [learner-school](closeout/evidence-codex/area2/onboarding-en-320.zip) |
| `/onboarding/plan` | `setup-frame.test.tsx` | [plan](closeout/evidence-codex/area2/onboarding-en-320.zip) |
| `/onboarding/assessment` | `setup-frame.test.tsx` | [assessment](closeout/evidence-codex/area2/onboarding-en-320.zip) |
| `/onboarding/contributors` | `setup-frame.test.tsx` | [contributors](closeout/evidence-codex/area2/onboarding-en-320.zip) |
| `/onboarding/official-record` | `setup-frame.test.tsx` | [official-record](closeout/evidence-codex/area2/onboarding-en-320.zip) |
| `/onboarding/brain-review` | `setup-frame.test.tsx` | [brain-review](closeout/evidence-codex/area2/onboarding-en-320.zip) |
| `/onboarding/brain-build` | `setup-frame.test.tsx` | [brain-build](closeout/evidence-codex/area2/onboarding-en-320.zip) |
| `/onboarding/create-pin` | `setup-frame.test.tsx` | [create-pin](closeout/evidence-codex/area2/onboarding-en-320.zip) |
| `/onboarding/pin-gate` | `setup-frame.test.tsx` | [pin-gate](closeout/evidence-codex/area2/onboarding-en-320.zip) |

From `apps/web`, use the same test files first against the earlier screens at `f7a19878` with the new tests and shared frame available, then against the updated pages. The expiry and identity-routing assertions in Devin’s tests already passed before the presentation work. Returning the sign-in page to `f7a19878` produced 13 failures and 15 passes across `access.test.tsx` and `signup-clerk-redirect.test.tsx`. With the new page, all 28 passed. Both modes submit the signup and password recovery forms to their respective email code strategies. The five original signup redirect cases pass in both runs.

```sh
npx vitest run 'src/app/(auth)/signin/__tests__' 'src/app/(auth)/signup/__tests__/signup-clerk-redirect.test.tsx' src/components/auth/__tests__/learner-access.test.tsx src/components/auth/clerk/WelcomeScreen.access.test.tsx src/components/auth/clerk/ExchangeRunner.state-matrix.test.tsx src/lib/auth/__tests__/d15-area2-access-recovery-session.test.ts
npx vitest run src/app/accept-invite/__tests__ src/app/account/security/__tests__ src/app/district-access/__tests__ src/components/invite/AcceptInviteClient.test.tsx src/components/invite/sponsor-invitation.test.ts
npx vitest run src/app/platform-handoff/__tests__/access-status.test.tsx src/app/onboarding/__tests__/setup-frame.test.tsx
```

**Screens and limits.** The district preview returns an expiry timestamp for the new invitation card. The public family and staff context returns an expired response without a display date or a decline action. I left those controls out. Private recipient review keeps its decline option. The LTI deep-link picker compares uppercase roles with lowercase roles written by the session handler. A teacher arriving from launch can be refused with either switch setting. I reported this to the lead and left admission unchanged. The district screen can still display an unstructured English error returned by the service. The new setup frame fixes the 331 px overflow in the former 320 px English build and review views. The two old English consent links remain short with the switch off. The switched view separates them from the checkboxes and increases their targets.

**For the lead.** Add the converted auth, invitation, district access, security, onboarding, status and LTI folders to the design and logo checks and the routes above to L6, including sign-in after expiry, both recovery paths, refusal, keyboard access and Arabic. The existing staff platform sign-in frame remains under D18. No platform login flag was added. C9’s `home-v3-states.test.tsx` passed all 12 cases, including Arabic at 320 px. Keep the `/platform` browser job with L6. The earlier delivery already contains the special-education home and plan review queue at `5ece3909`, the public site at `9b2d9c1a` and document checks at `c49f8fbc`. I did not apply any part of the held home patch. Devin’s school-scoped matching guard landed in `d3d9fe87`, followed by the connection and audit check in `c9c5b9a6`. C4 through C6, Areas 6 and 7 and counsel text are unchanged here. I did not run live providers, live LMS, deployments, staging, production, Actions or a pull request.

The results above supersede the earlier web and typecheck limits. The sections below preserve the previous delivery records.

#### 16 December follow-up, sections 1, 1b and 7

**Complete checkout.** I started this follow-up at `ae997ed9` and merged integration through `63fa014c` before preparing the commits. The application checks include `74ec7ec8`. The next change was the lead's overnight note. I used the complete tracked tree, workspace packages and local builds of brand and lesson-shell. The earlier partial-checkout note below describes the previous delivery. The full web suite and web typecheck hit a memory limit. See C0 below.

| Order | Commit | Result |
| --- | --- | --- |
| 1 | `1f5b159e` | FamilyWorkspace uses literal links to `/parent/messages` and `/parent/notifications`. The repository navigation check has no new exception. |
| 1b | `5f05fefd` | The Focus layout receives a parent session and tenant flags. The progress tests await the server page and exercise both branches with the real roster provider. They check sign-in on expiry, retry into the correct learner and onboarding after a successful empty read. |
| 7 / C8 | `5ece3909` | Only the special-education home and its review queue are mounted. The approved decision is one list on the existing deadlines tab. No second page. The district, school, sponsor and platform builder changes stay held, including after Devin's 7.4 update. |
| C10, area 6 | `9b2d9c1a` | The public site uses the existing public switch and reads. The main pages, subject list, subject detail, trust, family experiences and lesson preview have switched bodies. Secondary pages use the public frame with their existing bodies. The campaign keeps a compact frame. |
| C10, area 7 | `c49f8fbc` | [Document handoff and renderer checks](one-product/document-design-handoff.md). The web switch list has no document switch. Code in the mail and report services is Devin's. No delivery or export changed here. |
| C2 inventory | `dc1e78cd` | Regenerated the three journey files. The only differences are the two already wired coupon controls (`createCoupon` and `bulkGenerateCoupons`) and their totals. |

No new route, permission, contract, allowlist entry or flag value. Today's session and tenant assignment checks run before the new home reads. The deadlines tab keeps the legacy and canonical IEP paths separate. A canonical session gets no named preview in the server payload. Current staff admission, the platform console, the operator shell and the other four held homes are unchanged. The public `/platform` below is on the marketing host.

**C8 checks.** The original ten-file selection included the unapplied sponsor-home spec. I left it with the held patch and included the existing special-education redirect test in its place. With the accepted `d2f50f82` builder, the same ten files went from **111 passed and 49 failed to 160 passed and none failed**. The overview went from 10/33 to 33/33 and the queue from 17/43 to 43/43. At `f16a4f6b`, Devin's acceptance file added five passing cases. Two further failing cases caught service diagnostics in client props, stale snapshot dates and the intervention drill-down. The final selection passed **167/167 across 11 files**. Another 27 IEP workspace and admission tests passed.

The anonymous overview uses the full service windows, never the five preview rows for totals. For one overdue and cumulative 1/3/5 the segments are 1/1/2/2. Inconsistent windows suppress the chart and its review alerts. A missing or unconfigured source reads “Not read” and a failed read stays distinct. The overdue count and segment say 365 days. A date one minute before the read instant is late even when rounded days are zero. Each stale figure uses its own snapshot. The interventions count has no new link because canonical IEP ignores the legacy section. The other review links include the selected school and filter. The home contains neither learner names nor learner IDs, including accessible labels. The existing queue is where authorized staff see names.

##### Screen evidence

The family changes correct literal links and test coverage only. The rendered targets have the same href values. The family tests exercise `AIVO_FEATURE_ONE_PRODUCT_FAMILY` off and on at `/parent/focus` and `/parent/progress`. No new family screen or screenshot was produced for these test fixes.

The two admin routes below use `AIVO_FEATURE_ADMIN_DASHBOARDS_V3`. All marketing rows use `AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE`. Each ZIP pairs the unchanged before/off image with the on image. The [admin manifest](closeout/evidence-codex/special-education/comparison.json) and [public manifest](closeout/evidence-codex/public-site/comparison.json) retain all three independent SHA-256 values. Counts below give failing cases on the old page and passing cases on the new one. Shared files are counted once in suite totals.

| Route | Test and result | Captures |
| --- | --- | --- |
| `/admin`, assigned sped_lead | Overview, 23 failures initially, 35 passing finally | [Home](closeout/evidence-codex/special-education/sped-home.zip) |
| `/admin/school/[schoolId]/sped?tab=deadlines` | plan-review-queue, 26 failures, 43 passing | [Reviews](closeout/evidence-codex/special-education/sped-reviews.zip) |
| `/` and `/start` | PublicSite, 11 failures initially, 14 passing finally. The campaign's existing 10 tests also passed. | [Home](closeout/evidence-codex/public-site/home.zip), [campaign](closeout/evidence-codex/public-site/start.zip) |
| `/tutors` and `/tutors/[slug]` | Subjects, 11 failures and 16 passing before the platform cases were added | [Subjects](closeout/evidence-codex/public-site/subjects.zip), [math detail](closeout/evidence-codex/public-site/math.zip) |
| `/platform` | 10 failures, 11 passing, 27/27 with Subjects | [Overview](closeout/evidence-codex/public-site/platform.zip) |
| `/platform/tour#preview` | Preview, 13 failures initially, 16 passing finally | [Lesson](closeout/evidence-codex/public-site/preview.zip) |
| `/families` and `/families/pricing` | Families, 11 failures initially, 15 passing finally | [Families](closeout/evidence-codex/public-site/families.zip), [pricing](closeout/evidence-codex/public-site/pricing.zip) |
| `/institutions/schools-districts` and `/institutions/special-education` | Schools, 5 failures, 9 passing. Two old preview destinations also failed before the new anchor. | [Schools](closeout/evidence-codex/public-site/schools.zip), [special education](closeout/evidence-codex/public-site/special.zip) |
| `/trust` | Trust, 11 failures, 13 passing | [Trust](closeout/evidence-codex/public-site/trust.zip) |
| `/family-experiences` | Experiences, 19 failures, 20 passing | [Pilot and accounts](closeout/evidence-codex/public-site/experiences.zip) |

Local Chromium rendered the actual page components and CSS with fictional school and pricing data, stubbed service and framework dependencies and the legacy IEP read. The public baseline was `ae997ed9`. The admin comparison used the original routes at `74ec7ec8`. English and Arabic at 320, 390, 834, 1112 and 1440 px gave **20/20 admin and 120/120 public off pairs identical**. All 140 on views fit their widths, with one main and one h1. The existing English queue had 43 px of horizontal overflow at 320 px before and off. These are static render checks. They do not establish live service behavior, consent flow, hydration on every route, device performance or a screen-reader pass.

**Public boundaries.** The original subject URLs stay in use. The lesson preview keeps the existing tour-open event and does not emit seven fictitious walkthrough steps, collect answers or award credit. It preserves the old practice and report anchors. A device without a local speech voice shows the text. Campaign signup, the consent controls and the legal publication check remain. The new pricing view uses served prices, trial conditions and signup links. It leaves out the English-only competitor comparison and old tutor-count promotion. Focus signup explains that the add-on comes later. Pilot source and disclosure text stay in approved English inside localized layouts. Registry changes and translation approvals belong with the lead. The Gate 3 hard-coded copy count fell from 185 to 183.

##### C0 verification and reproduction

Run the following from `apps/web`. For the red cases, use the new test files against the pre-change pages with the corresponding fixtures and component modules present. Repeat the same selection on the implementation. The initial family run at `ae997ed9` had **27 passed and 6 failed** (one navigation, two Focus, three progress). The expanded suite finished **38/38**. The combined early selection passed 611/611 in 43 files. After review the final three selections below passed **38/38, 167/167 and 124/124** respectively. Counts overlap with the earlier selection.

```bash
V=node_modules/.bin/vitest
$V run scripts/internal-navigation.test.ts src/app/parent/focus/__tests__/focus-page-rollout.test.tsx src/components/parent/ParentReadStates.test.tsx --maxWorkers=1 --minWorkers=1
$V run src/lib/auth/__tests__/b2-sponsor-admission.test.ts src/lib/admin/__tests__/sped-redirect.test.ts src/components/admin/SponsorDashboard.test.tsx src/lib/admin/admin-dashboards-v3.test.ts src/lib/admin-dashboard/rebuilt-homes/__tests__/ src/app/admin/__tests__/{dashboard-shell,plan-review-queue}.test.tsx src/components/admin/v3/home/ --maxWorkers=1 --minWorkers=1
$V run src/components/public-site/ 'src/app/(campaign)/__tests__/start-page.test.tsx' --maxWorkers=1 --minWorkers=1
$V run src/lib/iep/__tests__/workspace-cutover.test.tsx src/server/__tests__/{sped-workspace-seam,sped-lead-seam}.test.ts
```

The complete-checkout commands cover the combined delivery. I did not run a separate full suite after each individual commit.

| Command from the repository root | Result |
| --- | --- |
| `(cd apps/web && node_modules/.bin/vitest run --maxWorkers=2 --minWorkers=1)` | **Incomplete, exit 137.** The full command and smaller sharded attempts were killed under memory pressure. No full pass count claimed. The navigation test passed separately. |
| `pnpm --filter ./apps/web run typecheck` | **Incomplete, exit 137**, including a retry with the incremental cache. I also ran TypeScript syntactic and semantic diagnostics for every changed TS/TSX source using the project config. The first pass found five errors in the review fixture and optional timestamp. After fixing both, all 51 changed TS/TSX files were clean. |
| `pnpm --filter ./apps/platform-admin run typecheck` | Both TypeScript projects passed. |
| `pnpm --filter ./apps/platform-admin run test --maxWorkers=2 --minWorkers=1` | 1,821/1,821 in 208 files. |
| `node scripts/run-all-audits.mjs` | 65/67 after the inventory and copy updates and Devin's B4 fixes. The two open findings are below. |
| `node scripts/ci/check-design-ratchets.mjs` | Fails only on comms-svc, 180 raw colors against 171 recorded. I left the ledger intact. |
| `node scripts/ci/check-official-logo.mjs`, `node scripts/check-language-surface-copy.mjs`, `node apps/web/scripts/extract-bff-calls.mjs --check` | Pass. The allowlists cover 891 web and 237 platform call sites. |

<details><summary>Application paths under <code>apps/web/src</code></summary>

| File | Change |
| --- | --- |
| `app/(approved-marketing)/family-experiences/page.tsx` | Choose the switched page and retain the original branch. |
| `app/(approved-marketing)/page.tsx` | Choose the switched page and retain the original branch. |
| `app/(campaign)/layout.tsx` | Choose the switched frame and retain the original branch. |
| `app/(marketing)/families/page.tsx` | Choose the switched page and retain the original branch. |
| `app/(marketing)/families/pricing/page.tsx` | Choose the switched page and retain the original branch. |
| `app/(marketing)/institutions/schools-districts/page.tsx` | Choose the switched page and retain the original branch. |
| `app/(marketing)/institutions/special-education/page.tsx` | Choose the switched page and retain the original branch. |
| `app/(marketing)/layout.tsx` | Choose the switched frame and retain the original branch. |
| `app/(marketing)/platform/page.tsx` | Choose the switched page and retain the original branch. |
| `app/(marketing)/platform/tour/page.tsx` | Choose the switched page and retain the original branch. |
| `app/(marketing)/trust/page.tsx` | Choose the switched page and retain the original branch. |
| `app/(marketing)/tutors/[slug]/page.tsx` | Choose the switched page and retain the original branch. |
| `app/(marketing)/tutors/page.tsx` | Choose the switched page and retain the original branch. |
| `app/admin/__tests__/plan-review-queue.test.tsx` | Check plan-review-queue behavior and regressions. |
| `app/admin/page.tsx` | Select the assigned special-education home after admission. |
| `app/admin/school/[schoolId]/sped/page.tsx` | Select the queue only for deadlines and keep the IEP cutover check. |
| `app/admin/school/[schoolId]/sped/readLegacyPlanReviews.ts` | Validate the legacy server read before projecting the queue. |
| `app/parent/focus/__tests__/focus-page-rollout.test.tsx` | Check focus-page-rollout behavior and regressions. |
| `components/admin/v3/PlanReviewQueue.module.css` | Apply responsive PlanReviewQueue styles. |
| `components/admin/v3/PlanReviewQueue.tsx` | Render the authorized list, date windows, filters and read states. |
| `components/admin/v3/home/Overview.module.css` | Apply responsive Overview styles. |
| `components/admin/v3/home/Overview.test.tsx` | Check Overview behavior and regressions. |
| `components/admin/v3/home/Overview.tsx` | Render anonymous KPIs, disjoint deadlines, notices and preview. |
| `components/admin/v3/home/copy.json` | Supply copy wording in ten locales. |
| `components/admin/v3/home/copy.ts` | Choose the locale and fallback. |
| `components/admin/v3/home/labels.test.ts` | Check labels behavior and regressions. |
| `components/admin/v3/home/labels.ts` | Localize data states, comparisons and admin UI labels. |
| `components/admin/v3/home/readHome.ts` | Keep campus validation, dates and service diagnostics on the server. |
| `components/admin/v3/home/renderHome.tsx` | Compose refresh controls, data status and the overview. |
| `components/admin/v3/planReviewPreview.ts` | Validate rows against service windows and keep totals separate. |
| `components/family/FamilyWorkspace.tsx` | Make both inbox destinations statically discoverable. |
| `components/gate3/ParentAccounts.tsx` | Use the published accounts and withdrawal policy in the switched presentation. |
| `components/marketing/pricing/FamilyPlanCards.tsx` | Retain plan actions in the compact view. |
| `components/marketing/pricing/FamilyPricingExperience.tsx` | Compose billing periods, trial, Focus and estimator controls. |
| `components/parent/ParentReadStates.test.tsx` | Check ParentReadStates behavior and regressions. |
| `components/public-site/Experiences.messages.json` | Supply Experiences wording in ten locales. |
| `components/public-site/Experiences.module.css` | Apply responsive Experiences styles. |
| `components/public-site/Experiences.test.tsx` | Check Experiences behavior and regressions. |
| `components/public-site/Experiences.tsx` | Separate registry figures, modeled examples and approved accounts. |
| `components/public-site/Families.messages.json` | Supply Families wording in ten locales. |
| `components/public-site/Families.module.css` | Apply responsive Families styles. |
| `components/public-site/Families.test.tsx` | Check Families behavior and regressions. |
| `components/public-site/Families.tsx` | Compose the observation sample, family supports and pricing. |
| `components/public-site/Home.messages.json` | Supply Home wording in ten locales. |
| `components/public-site/Platform.messages.json` | Supply Platform wording in ten locales. |
| `components/public-site/Platform.module.css` | Apply responsive Platform styles. |
| `components/public-site/Platform.tsx` | Keep the five public product anchors and sample links. |
| `components/public-site/Preview.messages.json` | Supply Preview wording in ten locales. |
| `components/public-site/Preview.module.css` | Apply responsive Preview styles. |
| `components/public-site/Preview.test.tsx` | Check Preview behavior and regressions. |
| `components/public-site/Preview.tsx` | Run the local choice grid, supports, dialog and device speech. |
| `components/public-site/PreviewPage.tsx` | Resolve lesson strings, metadata and Free plan availability. |
| `components/public-site/PublicHome.tsx` | Offer a real lesson preview and paths for families and schools. |
| `components/public-site/PublicNavigation.tsx` | Handle the compact public navigation. |
| `components/public-site/PublicSite.module.css` | Apply responsive PublicSite styles. |
| `components/public-site/PublicSite.test.tsx` | Check PublicSite behavior and regressions. |
| `components/public-site/PublicSite.tsx` | Compose accessible landmarks, consent links, store links and compact campaign controls. |
| `components/public-site/Schools.messages.json` | Supply Schools wording in ten locales. |
| `components/public-site/Schools.module.css` | Apply responsive Schools styles. |
| `components/public-site/Schools.test.tsx` | Check Schools behavior and regressions. |
| `components/public-site/Schools.tsx` | Compose school and special-education pages using approved records. |
| `components/public-site/SchoolsQuestions.tsx` | Expose school questions and answers. |
| `components/public-site/Subjects.messages.json` | Supply Subjects wording in ten locales. |
| `components/public-site/Subjects.module.css` | Apply responsive Subjects styles. |
| `components/public-site/Subjects.test.tsx` | Check Subjects behavior and regressions. |
| `components/public-site/Subjects.tsx` | Render readable subject names on the existing tutor paths. |
| `components/public-site/Trust.messages.json` | Supply Trust wording in ten locales. |
| `components/public-site/Trust.module.css` | Apply responsive Trust styles. |
| `components/public-site/Trust.test.tsx` | Check Trust behavior and regressions. |
| `components/public-site/Trust.tsx` | Retain disclosure sources, trust anchors and the legal publication hold. |

</details>

##### Requests for the lead

- Repeat the full web run on a host with memory available for the suite. This workspace has about 9.7 GiB shared RAM and no swap. Exit 137 coincided with increments in the kernel OOM kill counter. Missing source files and unresolved packages did not cause these stops.
- For L6, add the routes in the table. Include an unassigned school, canonical and legacy queues, names absent on the home, review filters, localized aliases, campaign CTA and trust disclosure, legal hold and degraded prices. The approved public header uses Sign in. Check the existing browser test that expects a primary signup CTA. Include the new public and admin component directories in the lead's design coverage.
- For `mobile:parity:strict`, review mobile TeacherHome's `listTeacherRoster` against the web teacher read with the two owners. For `i18n:audit`, check `team.accept.blurb.sponsor_admin` in nine non-English catalogues with the separate area 2 delivery. The access screen work is not included in these commits. Ask Devin to resolve the mail-service color count, the seven English-fallback email languages and the report's HTML fallback with a PDF suffix.
- Keep C4–C6, the other homes, D20 publication and the operator-shell switch held under the existing decisions. F05 follows the accepted homes and queue when its platform destination, read and permission are approved. This delivery did not change staging, production, values, workflows or pull requests. I did not exercise live payments, send mail or run native or signed-in end-to-end tests.

#### Previous close-out through da91c96c

**C0. I could not obtain a complete checkout.** Git transport required credentials unavailable here. I reconstructed the integration tree at `2ff256ca` using GitHub objects, verified the root tree `516f64d2` and checked the files I used against their Git blob IDs. I used the same branch for delivery. I merged concurrent work without rebasing. The latest implementation and evidence commits are listed below. The final checks below include the integration updates through `fcd24301`.

I assembled all 734 tracked platform-admin files and built the eight workspace dependencies with the frozen lockfile. The web tree remains partial. The lead's [complete-checkout evidence](evidence/closeout-checks-2026-12-16.md) at `d218d501` and selected rows at `023b0418` includes 67 passing release audits and the E1 and E2 failures. Those audit results predate this series. The current platform recheck is below.

The local exercises used fictional accounts and service fixtures. Web runners resolved workspace packages to their sources or local builds. There was no staging, production, native or signed-in end-to-end run. This lane made no role, allowlist, deployment, switch or workflow changes. No pull request, live payment or mail delivery was involved. The submitted tree includes the gated family, educator and IEP changes. It excludes the held admin homes and queue, support, student matching and access drafts.

The starting revision was `2ff256ca0bfbdc2251ec75ba3d89755c4b88645d`. The last integration commit before this report is `7860720e8393ac8f8d0f291ddb091048ee951c41`. The [file index](#application-file-index) describes the 125 application paths changed against `fcd24301`. The archive manifest lists the evidence files separately.

| Item | Status | Expected result at the next complete run |
| --- | --- | --- |
| C0, E5 | Partial checkout, report corrected | Full platform checks should stay green. The lead must establish the full web and release results. |
| E1–E4, C1–C2 | Closed in the application | No missing operator errors or unauthorized moderation reads. An uncertain batch cannot post twice. A duplicate on single retry goes to the list. |
| C3 | Closed in the application | One checkout request per attempt. A declined discount precedes any full-price redirect. A second POST or silent redirect is a failure. |
| C4–C6 | Held | No new support write, matching action or public sign-in forwarding should be reachable. Verify permissions and service contracts first. |
| C7 | Closed in tests | Repeated co-learning runs must wait for the chosen session. A premature assertion is a regression. |
| C8 | Blocked on acceptance and compatibility | Existing homes remain. Do not enable the review patch. Its latest isolated results are red. |
| C9 | Component evidence complete, L6 pending | The home switch chooses the content. A private case subject in the rebuilt home or an operator home on a workforce-only session is a failure. |
| C10 | Partial | Family, educator and IEP changes follow their existing switches. Changing a flag must never grant access or show another learner's evidence. Access, public and document work is review only. |
| C11 | English draft complete, screens pending | No public wording, provider disconnect or new deletion date appears until review and route verification. |
| C12 | Requests recorded | No change to mobile code, release flags or workflow coverage. No Mobile E2E result is inferred. |

#### E1 to E5. Corrections after the lead's review

- **E1** `d21ccd95` supplies the required operator in both `batch-three.test.tsx` cases. The client prop remains required.
- **E2** `df15ba2e` gives the authorized `batch-two.test.tsx` fixture incident access. A second case proves the cost request runs and neither the moderation request nor the incidents heading appears without that access.
- **E3 and E4** `5c06e449` handles `409 duplicate_code` after a retry of an uncertain single write. The dialog sends the operator to the list because billing inserts the named code before the replay record (`coupons.ts:448–478`). An ordinary duplicate stays distinct. The component tests cover the uncertain state, the 24-hour boundary, cancellation before a late challenge answer and the duplicate. The list-only outcome is translated in ten catalogues.
- **E5** corrects the earlier D23 typecheck claim in this report. The old source-alias check missed the two missing-operator errors. Only the rerun below covers the complete platform package.

On the pre-fix files, `tsc --noEmit -p tsconfig.batches.json` reproduced TS2741 at lines 217 and 235. The same command passed after E1. From `apps/platform-admin`, `vitest run --config ../../batch.config.ts --minWorkers=1 --maxWorkers=2 src/components/platform-admin-a/__tests__/batch-two.test.tsx src/components/platform-admin-a/__tests__/batch-three.test.tsx` went from one failure and 36 passes to 38/38. `vitest run src/app/platform/coupons --maxWorkers=1 --minWorkers=1` went from 13 failures and 20 passes to 33/33 with E3 and E4.

**Whole platform package.** I compared the 734 file hashes at `741f4da1` and `5c06e449`. I ran both commands below against both versions with pnpm 10.26.1. An initial setup omitted the external web extractor. I restored its tracked source and repeated the run. The baseline reproduced two type errors and one unit failure (1,813 passed). Both TypeScript projects then passed and **1,820/1,820 tests passed across 208 files**. The two additional render tests passed with an additive test configuration. The ten staff gateway cases passed with `pnpm --filter ./apps/platform-admin exec node --import tsx --test tests/staff-gateway.test.ts`. The full platform BFF check passed 237 call sites covering 272 requests on both versions.

```sh
pnpm --filter ./apps/platform-admin run typecheck
pnpm --filter ./apps/platform-admin run test
node apps/web/scripts/extract-bff-calls.mjs --check --target platform-admin
```

#### C1 and C2. Coupon confirmation

| Item | Commit | Change and result |
| --- | --- | --- |
| C1 | `b9db1ffe` | `CouponApproval.tsx` removes the retry and edit controls after an uncertain bulk result. `CouponsClient.tsx` returns to the list, clears the attempt and refreshes the results. The ten platform catalogues explain that codes may already exist. The dialog and locale tests cover the message and the only available action. |
| C2 | `99eb8416` | `submitCoupon` now calls `createCoupon` or `bulkGenerateCoupons` with the current proof and key. `CouponApproval.test.tsx` verifies the wrapper calls, alongside the existing transport assertions. |

At the base, `services/billing-svc/src/routes/coupons.ts:556–605` inserted generated codes before recording the replay key. I confirmed the risk. The single handler at lines 344–366, 405–408 and 430–458 checks a fixed code and uses `ON CONFLICT (code) DO NOTHING` with a duplicate response. A repeat cannot insert a second code. The single-code retry keeps its original key and time limit. Devin subsequently added the transactional bulk write in `54baa7cb`. An uncertain bulk result still requires checking the list.

From `apps/platform-admin` I ran `vitest run src/app/platform/coupons/__tests__ --maxWorkers=1 --minWorkers=1` before and after each change. C1 went from 11 passed and 15 failed to 26/26. Five of the failures were the uncertain bulk dialog. C2 went from 24 passed and two failed to 26/26. The broader `vitest run src/app/platform/coupons --maxWorkers=1 --minWorkers=1` passed 28/28. The isolated `tsc -p tsconfig.coupons.json --noEmit` and `tsc --noEmit -p tsconfig.tests.json --incremental false` passed on the retrieved dependencies.

`node evidence/capture.cjs` exercised both outcomes after a simulated 503 in Chromium. The initial 20 layouts passed. After E3 and E4 I repeated the exercise across five states, including duplicate, expiry and a cancelled late response. All 50 layouts passed. Checking the bulk list issued one refresh and no second POST. These controls have no design switch. The existing billing paths are `POST /api/billing/admin/coupons` and `POST /api/billing/admin/coupons/bulk`.

#### C3. Family checkout

`750b3c59` adds the warning projection in `lib/api/wire/plan-checkout.ts` to the existing learner and signup readers in `lib/api/index.ts` and `lib/api/signupPlan.ts`. `PlanStep.tsx` and `LearnerPlanManager.tsx` both use `useCheckoutRedirect.tsx`. If `POST /api/billing/checkout/session` succeeds without the reserved discount, the family may return or continue at full price using the same session. `6da2bace` restores focus after Escape and limits the dialog width. After Devin closed A5 in `acbff3f8`, `ca991454` added all nine explanations and a general fallback in all ten web catalogues. `unapplied-discount.test.tsx` covers the two pages and the response mapping. The owner approved B6.12 in the D23 decision dated 16 December.

From `apps/web` I ran the same five files with Vitest and the temporary source-resolution config. The four pre-existing files passed 22/22. The initial new file had one pass and 24 failures, then the combined set passed 47/47. The new A5 matrix then failed all 80 added cases against the previous fallback. The final set passed 127/127.

```sh
vitest run --config ../../test.config.ts --maxWorkers=2 --minWorkers=1 src/components/parent/__tests__/t1-discount-checkout.test.tsx src/components/parent/LearnerPlanManager.test.tsx src/components/onboarding/PlanStep.test.tsx src/lib/api/signup-checkout.test.ts src/components/parent/__tests__/unapplied-discount.test.tsx
```

The isolated `tsc --noEmit -p tsconfig.checkout.json` passed. `bash build.sh && TMPDIR=$PWD/.tmp XDG_CACHE_HOME=$PWD/.tmp node check-a5.cjs` passed 24 browser checks. The first browser run exposed a wide modal and lost focus after dismissing it. The final run verified 48 px controls, Escape focus return and exactly one POST before the choice. Some existing upgrade text remains English in Arabic. No payment provider or design switch was involved.

#### C4. Held support proposal (efe747e2)

I refreshed only `staff-journeys/support-ui-proposal-2.patch` against `2ff256ca`. I applied it in an isolated test tree. A clean `git apply --check`, a second application with byte comparison of all 22 files, `git apply --reverse --check` and `git diff --cached --check` passed. No support route, proxy permission, role or shared overlay change is live.

The following lines refer to the applied patch. Paths are relative to `apps/platform-admin/src/app/platform/support` unless stated. The test references are to `__tests__/support-interactions.test.tsx`.

| Review point | Evidence |
| --- | --- |
| 1 | `SupportClient.tsx:458,475–478,499` keeps the detail mounted through a refresh. Lines 542,596,745 reset lookup on closure or access restriction. `Reply.tsx:73–75` clears only queued drafts. Tests 132,190,206. |
| 2 | `packages/overlay-kit/src/index.ts:145,224,250,258–260,276` assigns Escape, Tab and focus restoration to the newest active trap. `Reply.tsx:92` uses the shared trap. Test 121. |
| 3 | `Reply.tsx:35–40` requests a new read on an unknown result and locks until that read succeeds. `SupportClient.tsx:477,597–599,629` advances the read counter and permits a read retry. Test 151. |
| 4 | `Handoffs.tsx:17,134` excludes Engineering from both the picker and submission. Existing records remain readable. Test 220. |
| 5 | `Handoffs.tsx:98–120,131,151–155,198–204,223–224` reloads only the signed-in team after PATCH 409. Success is announced after a valid response. An unavailable or out-of-scope read leaves edits locked and permits GET only. A refusal hides the details. The two messages are in all ten platform catalogues. Tests 285,304,326. No invented precondition field. |
| 6 | `Handoffs.tsx:70–73,96,211` uses h2/h3 for the inbox and h3/h4 inside a case. Test 268. |
| 7 | `Handoffs.tsx:169,198–204,259–270` keeps the review and draft mounted on failure and restores focus on step changes. Tests 220,255,268. |
| 8 | `Handoffs.tsx:174` calls `SupportClient.tsx:676–677,597–599` after creation. `CaseHistory.tsx:47–49` renders the translated team and reason from the service line at `support.ts:1453`. Test 235. |
| 9 | `SupportClient.tsx:593–595,666–667` requires the address shown on this case. `Reply.tsx:51` sends only the body. Tests 132,246. See the service difference below. |
| 10 | Tests 69–72,121–337 exercise direct case reads with access, replies, handoffs, masked Care lookup, closed-case reset, self-assignment and receiving-team controls. `__tests__/proposal2-reply-visibility.test.tsx:154,192` are ordinary tests. The earlier diff's expected failures are deletion lines. Both original assertion sets remain. |

**Requester address.** I followed Devin's proposal 2, `staff-journeys/proposal-d18-support-reply-handoff.md:24`, listed in `report-devin-staff-journeys.md:30` and approved in `DECISIONS.md:483`. The approved rule requires HTTP 422 for a case without its own requester email. The operator cannot send to an unseen linked account. The service at `services/admin-svc/src/routes/support.ts:1107–1120` still falls back to the linked user's email. I have no new confirmation from Devin and did not edit their report.

**Overlay scope.** In the drawer flows inspected, the shared traps can overlap for support case → reply review, tenant → edit organisation or confirm impersonation/suspension (`TenantDrawer.tsx:65,81,90`, `TenantsClient.tsx:232–242`), and learner profile → approve/reject revision (`LearnerProfileRevisions.tsx:102–108`, `LearnersClient.tsx:101`). Coupon detail and corrections suspend the outer trap while confirming (`CouponsClient.tsx:432`, `CorrectionsClient.tsx:192`). The pilot reason precedes the drawer. Intel source and sync-run detail, team handoffs, methodology, goal bank, navigation and subject evidence drawers had no second active kit dialog in the inspected paths. Platform's separate auth step-up dialog does not use this kit.

The same stack covers the following consumers when overlays overlap.

- Platform admin uses Drawer, ConfirmDialog, IntelConfirmDialog, ExportWizard, TutorControlConfirm, CommandPalette, PlatformNavDrawer, PlaneFrame, operator reason, invite and lifecycle forms, pack import, curriculum mapping, coupon create, approval and results, pilot creation, seat cap, new security incident, API key, subscription provisioning, new case and tutor incident.
- Web uses Modal, AdminConfirmDialog, StepUpDialog, admin jump and More menus, district policy creation and editing, export, SCIM token, adaptive baseline connection and break prompts, cancellation impact, interest controls, focus details, guard intercept, break offer and overlay, completion, early exit, idle check-in, response method, scratchpad and support tray.

I used GitHub code search to discover consumers and verified source at the pinned integration revision, including named drawer/dialog files there. The search index covers the default branch. I cannot rule out additional integration-only indirect consumers. I did not run browser journeys for these surfaces.

**Red and green.** I ran Vitest 2.1.9 with jsdom and mocked HTTP using the branch source and the retrieved package dependencies. Commands below use the local Vitest binary at `../../../node_modules/.bin/vitest` from each package.

- In `apps/platform-admin`, `vitest run src/app/platform/support/__tests__/support-interactions.test.tsx` on the previous proposal with the new tests produced 4 conflict failures and 12 passes. `vitest run src/app/platform/support/__tests__/proposal2-reply-visibility.test.tsx` with the ordinary tests against the pre-patch case UI failed both cases. On the revised patch `vitest run src/app/platform/support/__tests__/support-interactions.test.tsx src/app/platform/support/__tests__/proposal2-reply-visibility.test.tsx` passed 18/18. The broader `vitest run src/app/platform/support/__tests__` passed 51/51 in six files, including those 18.
- In `packages/overlay-kit`, `vitest run src/index.test.tsx` failed both stacked-dialog tests on the original engine, with 12 other passes. The same command on the patch passed 14/14. Lines 199 and 217 exercise sibling traps and a nested alert dialog using both APIs, including focus return and scroll lock. I repeated the same red and green results with the package’s own dependencies in isolation, using `npm test` with Vitest 4.1.12. Its `npm run typecheck` also passed.
- A Node check parsed ten catalogues and verified both distinct conflict messages in each. I did not test a live service, real mail, the server precondition, end-to-end permissions or rendered translations. This is a held proposal with no switch or deployed UI change.

**Requests for the lead.** Keep integration held for Devin's support findings 2–6, including the server-side transition check, and the owner's B6.13 team rule. Ask Devin to confirm the case-only recipient rule in their wave 2 report and reconcile the fallback. The lead owns the five permissions under `admin/api/admin-svc/support` at integration. The case page needs GET `lookup`, POST `tickets/:id/replies`, POST `tickets/:id/handoffs` and GET `handoffs?ticketId=…`. The platform inbox shares GET `handoffs?team=…` and needs PATCH `handoffs/:id`.

#### C5 and C6. Student matching and school sign-in

- **C5 held.** In the clean isolated tree `git apply --check --index --whitespace=error-all docs/agent-handoff/platform-redteam-2026-12-13/integrations/student-match-queue.patch` passed twice against the same 15 files, 629 additions and seven deletions. The patch is unchanged. B4.2 still needs the school guard, actor source and server-side school, tenant, learner and connection checks. The present guard populates `req.user` while the handler reads `req.auth`. The lead adds the two integration permissions only when applying the patch.
- **C6 design only.** Devin answered A8.3 in `cd0b5ff4`. The public Clever and Google student start routes lack rate limits and expired transaction cleanup. Environment-specific callback configuration is outstanding. Keep forwarding closed. The reviewed browser binding alone does not clear those gaps.

#### C7. Co-learning

`07b9931c` applies `cutover/parent-colearning-resume.patch` to `ParentCoLearning.resume.test.tsx`. The test now releases the selected session read within `act` before inspecting its summary. A matching session is the positive control. No production component changed.

In `apps/web`, `vitest run src/components/learning-experience/ParentCoLearning.resume.test.tsx` passed 2/2 on the original schedule. Running that command with `NODE_OPTIONS="--require=$PWD/../../logs/dispatch-delay.cjs"` delayed immediate dispatch by 30 ms in the isolated runner. The old test inspected the spy before the read and failed one of two. The same delayed run passed 3/3 with the change. I then ran the normal command in 20 separate consecutive processes. All 20 passed, 60/60 assertions at test-case level. No phone or live session was involved.

#### C8. Held customer homes and plan reviews queue

**Held at `c252331d`.** The lead now requires explicit acceptance of each corrected builder. No home has that acceptance. The running application retains the current pages. The work below is in [d14-homes-and-reviews.patch](closeout/d14-homes-and-reviews.patch), including the pages, switch tests and catalogues. The separate assertion about the role labels stays in the frame tests. The earlier implementation commits describe the review version only. I verified the patch from the repository root with `git apply --check --index --whitespace=error-all docs/agent-handoff/platform-redteam-2026-12-13/closeout/d14-homes-and-reviews.patch`. Recheck against each accepted builder before applying.

Devin E4 covers incorrect district trends, counts and links, school sessions and comparison periods, overlapping or unavailable special education totals, and sponsor response units, fields and suppression reasons. The platform health builder contract is separate from the existing platform home. See section 2.2 of the [lead's review](evidence/closeout-checks-2026-12-16.md). The home captures reflect the pre-E4 design and contracts.

**Do not apply the C8 patch at `fcd24301`.** The patch still applies mechanically. After Devin's E4 change I repeated the ten-file command below in a separate copy with the revised builders and source. **156 passed and 22 failed**. Twenty sponsor tests now fail because the draft adapter omits `dashboard.economics`, which the new consumer dereferences. Two overview tests reject an 8–30 day bucket. The revised builder converts the valid cumulative 1/3/5 fixture to non-overlapping 1/2/2 buckets. Once the builders are accepted, test that distribution and retain the rejection check with a genuinely inconsistent window. Keep unavailable active counts distinct from sessions. I made no change to either failing test or to Devin's builders. No home from the patch is mounted in this revision.

**For the lead and Devin before acceptance.** At `fcd24301`, `services/admin-svc/src/routes/platform.ts:687–694` already includes nonprofit and foundation in the sponsor count. `apps/platform-admin/src/lib/dashboard/rebuilt-home.ts:275` adds both again. The fixture counts 10 districts, 12 schools, 15 families, three nonprofits and two foundations. The service total is 42. The builder test expects 47. The existing `app/platform/page.tsx` consumes `buildDashboard`, so that test does not describe the running home. Also check `sped-home.ts:57` for the active-goal fallback to an IEP count, `school-home.ts:260–262` for the upcoming list fallback to total obligations and `sources/district.ts:163` for the missing activity opt-in. The sponsor admission changes in `dfe9f147` and legacy token change in `7d951afd` are preserved. A district link must follow the admission decision. No production tenant query was run.

`df63e28e` builds the district home at `/admin/district/overview` and the role-selected district, school and special education homes at `/admin`. I rebuilt the existing `/admin/school/[schoolId]/sped?tab=deadlines` tab as the single plan review queue. The old reviews URL remains a redirect. The same tenant decision selects both the unnamed home rows and the named queue. Only the selected, assigned campus reaches a school reader. The pages keep the admission checks and call `adminDashboardsV3Enabled()`. No child reads a flag.

| File or component | Responsibility |
| --- | --- |
| `app/admin/page.tsx` and `app/admin/district/overview/page.tsx` | Choose the existing or rebuilt home after the session checks. Preserve the district-only certification card. |
| `components/admin/v3/home/readHome.ts` | Select the existing role-specific sources, resolve identity and call the three builders. Keep source bags and the older named model on the server. |
| `renderHome.tsx` | Keep session expiry, incident status, refresh, verified campus and period controls, first run, launch and the methodology drawer. |
| `Overview.tsx` and `Overview.module.css` | A client wrapper takes values and locale and constructs `@aivo/admin-contracts` metric formatters locally for the shared KPI, trend, ranked bar, ring and deadline parts. No function crosses the server boundary. Review links contain only the verified campus and filter. |
| `copy.json`, `copy.ts` and `labels.ts` | Supply ten sets of home, state, privacy, comparison and chart labels. |
| `Overview.test.tsx`, `labels.test.ts` and `dashboard-shell.test.tsx` | Verify the two page paths, denial without a campus read, anonymous text and links, localized states, Arabic server/client text and both visible and spoken role words. |
| `school/[schoolId]/sped/page.tsx`, `PlanReviewQueue.tsx`, `PlanReviewQueue.module.css` and `plan-review-queue.test.tsx` | Reuse the deadlines destination with the current tenant cutover, search, time windows and partial-list disclosure. Local search never places a learner name in browser history. Five queue strings were added per web catalogue. |

In the proposed presentation I accounted for three data issues. The current school reader supplies sessions when distinct active learners are missing, so the card says learning sessions. The district builder attaches a mastery series to a learner count, so the home omits that sparkline. The special education builder includes the first seven days in its 30-day segment. When the segments overlap, the distribution is unavailable. The verified counts remain separate. The home does not link to the absent district billing or school consent destinations.

`8bef70fc` adds the sponsor home alongside `SponsorDashboard.tsx`. `app/admin/sponsor/page.tsx` preserves the admission decision. `sponsor-read.ts` checks that the sealed session's token subject and tenant match, then uses the sponsor role only to select the presentation. Billing authorizes each read. Other admitted sessions retain today's content. `SponsorHome.tsx` and its CSS present aggregate figures, privacy states and the latest voucher rows. The `sponsor-words` module and JSON supply ten locales. The sponsor page tests cover the selection, withheld figures and actions. After `47e8ddbd`, the integration merge `741f4da1` preserves Devin's `sponsor_admin` admission and direct platform denial. The later E6 navigation and session changes remain in place on the branch. The patch does not grant any role.

`5f7c021c` follows Devin's B1.5 read at `023b0418`. The legacy view uses `readLegacyPlanReviews.ts` and `planReviewPreview.ts` to keep validation and the source's time windows. The convenience reader loses the partial and stale indicators and uses different date boundaries. There is one capped preview of ten records, never a total inferred from rows. A complete queue requires a paginated, authorized read. The existing canonical path remains available.

**C8 verification**

| Local command, with the same file selection before and after | Before | After |
| --- | --- | --- |
| `vitest run src/components/admin/v3/home/Overview.test.tsx` | The first 16 tests had 10 failures. The expanded suite against the base page had 23 failures and six passes. | 29/29 including client hydration at 320 px |
| `vitest run src/components/admin/v3/home/labels.test.ts` | No module to load | 11/11 |
| `vitest run src/app/admin/__tests__/dashboard-shell.test.tsx` | 25/25, but a wrong accessible role passed. With stronger tests a swapped role failed two cases and a neutral visible or spoken word failed four. | 27/27 with the original assertion retained and original frame restored |
| `vitest run src/app/admin/__tests__/plan-review-queue.test.tsx --maxWorkers=1 --minWorkers=1` | Seven passed, 27 failed against the old page | 34/34 at `df63e28e` |
| `vitest run src/app/admin/sponsor/__tests__/sponsor-home.test.tsx src/components/admin/SponsorDashboard.test.tsx src/lib/admin/admin-dashboards-v3.test.ts src/lib/admin-dashboard/rebuilt-homes/__tests__/rebuilt-homes.test.ts --maxWorkers=1 --minWorkers=1` | 36 passed, 19 failed | 55/55 |

The combined run of those eight files passed 156/156 before the B1.5 merge. The nine new queue cases failed first, then passed with the original 34 (43/43). The B2 role change initially failed two sponsor cases, then all 29 passed. The combined review version passed 176/176 across ten files before the E4 contract revision. I repeated this after E6 and before `fcd24301`. See the 22 later failures above. I repeated the queue and sponsor captures with these revisions.

```sh
vitest run --config ../../../all.config.mts src/lib/auth/__tests__/b2-sponsor-admission.test.ts src/app/admin/sponsor/__tests__/sponsor-home.test.tsx src/components/admin/SponsorDashboard.test.tsx src/lib/admin/admin-dashboards-v3.test.ts src/lib/admin-dashboard/rebuilt-homes/__tests__/ src/app/admin/__tests__/{dashboard-shell,plan-review-queue}.test.tsx src/components/admin/v3/home/
```

The E4 repeat used the same selection and the isolated `rehearsal.config.mts` resolver. The role and queue fixture typechecks reported unchanged transitive errors in the partial tree. Sponsor pages had missing imports elsewhere as well. No full typecheck result is claimed.


#### C9. Platform home

`798a6948` adds `apps/platform-admin/src/app/platform/__tests__/home-v3-states.test.tsx`. Six of the 12 new checks failed on the pre-rebuild page from `71dcb0fe` with base dependencies. All 12 now pass. From `apps/platform-admin`, `vitest run src/app/platform/__tests__/home-v3{,-states}.test.tsx src/components/__tests__/dashboard-render.test.tsx` passed 41/41. The existing dashboard render suite logs a time zone warning. The test typecheck across this separate partial fixture lacked transitive modules.

The approved precedence in `b66157d2` stands. The control plane supplies the shell. The home flag selects the content. Neither enables the other. No additional both-on path was built. In the isolated workforce case the page exits to its parent, so a blank capture is expected. The fictional private subject was visible on the classic home, including accessible names, and absent on the rebuilt home. This is a residual issue on the original path, which the switch-off requirement preserves.

#### C10. D15 shared patterns

`0b717a14` adds the shared parts under `components/adult-workspace/patterns`. `WorkspaceParts.tsx` contains the identity, record, queue, status, notice, provenance, stepper and form sections. `Proposal.tsx` contains the decision group, proposal and AI marker. `SupportEvidence.tsx` supplies support-level entry, undo, chart and table. `patterns.module.css` uses the existing tokens. The existing private `DesignSystemView.tsx` mounts `adult-patterns/AdultPatternsGallery.tsx` with the ten-language `catalog.ts`. The gallery makes no production reads. No customer area changed admission or visibility.

In `apps/web`, `vitest run src/app/design-system/__tests__/AdultPatternsGallery.test.tsx` failed 0/1 on the base gallery. `vitest run AdultPatternsGallery WorkspaceParts.test` passed 21/21 in three files, including `AdultPatternsGallery.render.test.tsx`. The scoped `tsc -p tsconfig.check.json` passed. Chromium verified chart, table and confirmation dialog states at six widths in English and Arabic, 36/36. All ten locales hydrated and activated the second tab at 320 px.

Devin's `99bcdd99` landed the B3 picture key, conditional writes and role changes for the initial areas. The lead confirmed the stable picture and section version check. E7 is covered under area 4. The owner chose **Aivo Learning** under B1.13. The last instructions in `closeout/prompt-codex.md` and `closeout/prompt-devin.md` open access, public site and documents after the corresponding B3 data. I found no such delivery for these three areas through `fcd24301`. The materials for them below are for review.

##### Area 2. Access review only

`721a1ba7` contains [the access review patch](closeout/d15-access-review.patch) and comparisons. The patch combines the email-first page, learner picker and PIN, welcome and registration handoff, shared frame and language changes. It keeps the existing guard, device session, guardian recovery, enrollment and consent handlers. It uses Aivo Learning where it names the product. The sign-in provider, discovery, profiles and preferences were fixtures. No real verification or sign-in took place. The branch application has no new access caller.

`git apply --check --whitespace=error-all docs/agent-handoff/platform-redteam-2026-12-13/closeout/d15-access-review.patch` passed for 27 paths. I ran the following commands in isolated review workspaces. Ten sign-in cases failed first, then 17/17 passed. Ten learner cases failed first, then 16/16 passed. Eleven welcome cases failed first, then the four files passed 36/36. Running the three new suites together initially stopped at imports missing from the partial checkout. After restoring the tracked files, the combined result was 46/46. The learner and welcome checks had no changed-file type errors. The entry check was incomplete due to missing dependencies.

```sh
vitest run 'src/app/(auth)/signin/__tests__/access.test.tsx' --maxWorkers=1 --minWorkers=1
vitest run --config picker.config.mts --dir apps/web/src/components/auth learner-access.test.tsx
vitest run --config ../../test.config.ts --maxWorkers=2 --minWorkers=1 src/components/auth/clerk/WelcomeScreen{.consent,.access,}.test.tsx 'src/app/(auth)/signup/__tests__/signup-clerk-redirect.test.tsx'
vitest run --config vitest.focus.config.mts --maxWorkers=2 --minWorkers=1 'src/app/(auth)/signin/__tests__/access.test.tsx' src/components/auth/__tests__/learner-access.test.tsx src/components/auth/clerk/WelcomeScreen.access.test.tsx
```

##### Area 3. Family

| Commit | Pages and data | Checks before and after |
| --- | --- | --- |
| `2a4387d0`, `e43cf843` | The parent, caregiver and `family/[learnerId]` layouts use `oneProductFamilyEnabled()`. `FamilyWorkspace` keeps the parent PIN, focus and consent paths. The family plan and actions stay in the shell. Messages and Notifications link to each other. The caregiver sees only applicable links for the active relationship. The plan link goes to advisory goals. | The new layout suite first failed 26 of 32, then two inbox checks and two resource and schedule cases failed before their respective fixes. Final 42/42 across ten locales. |
| `0acb66f2` | `/parent/home` passes the choice to `ParentHomeV2` and `FamilyHome`. The page uses the existing dashboard, sessions, tasks, IEP and subject evidence. It scopes the inbox to `GET /api/comms/threads?learnerId=…`. The evidence time belongs to the subject, not to the displayed week. | Five failures first. One additional test caught an unscoped conversation read. Final 20/20 including the existing mastery tests. |
| `306202b0` | `/parent/progress` chooses the original panel or `FamilyProgress`. It uses `GET /api/family/learners/:id/mastery` and `GET /api/learning/learners/:id/progress-to-grade-level`. Independent and supported skill counts are separate. Failed, empty and refused reads remain distinct. | Nine failed, five passed on the original page. Final 14/14. |

The current sources do not give weekly support-level counts, a four-way support split or a classroom observer. The family home marks the weekly breakdown unavailable. The existing family consent, legal copy, caregiver rules and signature flow remain in place.

##### Area 4. Educators and the learner record

| Commit | Pages and data | Checks before and after |
| --- | --- | --- |
| `d92a1a2b` | Teacher and therapist layouts evaluate `oneProductEducatorEnabled()` after admission for the primary role only. `EducatorShell` presents current destinations and classwork tabs. The learner tabs open the same learner's existing adaptive and work or adaptive-care views. | 23 failures and seven passes on the base. Enabling the layout choice for the therapist's child views failed 11 more checks before wiring. Final 30/30. |
| `9e557a4d` | `/teacher/students` filters the existing roster and opens its detail. `/teacher/gradebook` keeps subject, learner and average headers and distinguishes a measured zero from no observations. `/teacher/review-queue` groups by learner ID even with duplicate names. The shared decision dialog confirms the response before the existing write. Kindergarten retains its rubric. | Five failed and one passed on the original. All six passed after the change. The existing review queue suite also passed. |
| `8259f371` | `/facilitator` selects the facilitator view after the role check. District users keep today's view. The roster and check-ins use the existing family facilitator workspace GET and check-ins POST. The summary supplies no aggregate timestamp or messages destination. | Existing baseline 1/1. Expanded suite had 12 failures, then passed 16/16. |
| `f71ad5c8` | `/therapist/goals` uses the therapist layout choice, existing caseload and `GET /api/family/therapist/goals/:learnerId`. No new write. | Four failed and four passed on the old view. Final 19/19 including refusal, retry and locale parity. |

**Role follow-up.** Devin's `39b8a286` split the read-only roster from the teacher's client. In `3fefb8b5` I kept `getCurrentUser`, the server dispatch and `TeacherRoleGate` and moved the switched table to `TeacherStudentsClient.tsx`. The first combined pass produced 13 failures and 53 passes. All 66 passed after wiring, including 33 shell and six classwork cases. The wider typecheck found ten errors in the new roster and navigation. In `6245b7c4` I used `destination.route`, removed the teacher badge read from the paraprofessional path, added real loading, failure, retry and empty states and removed the unprovided grade and fixed Grade 2 description. The tests distinguish missing mastery and a measured zero. Five of six new cases failed first. The repeat with three E7 cases passed 9/9.

The read-only roster correction is independent of the educator switch and affects both states. Its previous empty state crashed. Its working state contained missing translations, an inaccurate grade and a table wider than its container on narrow screens. The corrected version deliberately differs on this path. I left the authorization logic intact. **Devin and the lead should check nested routes before closing E7.** `TeacherRoleGate` checks the first segment, `students`. That alone does not distinguish the roster from `students/[learnerId]/work`, `adaptive` or `corrections/[incidentId]`. I did not verify admission on those nested routes with an issued session.

```sh
vitest run --config vitest.focus.config.mts --maxWorkers=3 --minWorkers=1 src/app/teacher/__tests__/{classwork-choice,educator-shell}.test.tsx src/lib/auth/__tests__/{e7-paraprofessional-readonly-list,b3-d15-picture-and-roles,s1-provisionable-roles}.test.ts
vitest run --config vitest.focus.config.mts src/components/teacher/__tests__/paraprofessional-list.test.tsx src/lib/auth/__tests__/e7-paraprofessional-readonly-list.test.ts --maxWorkers=2 --minWorkers=1
```

**Missing data for the lead and Devin.** A six-tab shared record still needs an authorized projection of the available tabs. The new destinations use only the scoped URLs that exist. Case managers and counselors still need scoped case destinations. Their existing screens are unchanged. The therapist client sends an empty contribution but `services/family-svc/src/routes/therapist.ts:1285–1330` requires content and declines the legacy route after canonical cutover. The switched screen exposes the unavailable state. Please supply the active-plane proposal adapter, observation history and authorized entry and undo operations. No support observations are inferred from session counts.

##### Area 5. IEP and assessments

| Commit | Pages and data | Checks before and after |
| --- | --- | --- |
| `38f612eb` | The staff overview and goal detail choose the IEP presentation at the page. `CaseFrame` exposes seven URL sections, tasks and proposals. The existing canonical reads supply plan state and evidence. The existing learner-name read follows a successful response. Evidence identifies the observer role available on the record. | 16 failures and two passes before. An Arabic version and status regression was reproduced and fixed. All 19 passed, then 25/25 with the shared pattern suite. |
| `c9346867` | `/assessment/[learnerId]` and `/assessment-request/[token]` use `AssessmentFrame` for admitted adults with a tenant. The instrument, save path, legal content and private link controller remain. Anonymous, learner and tenantless recovery cases keep today's frame. | Five original tests passed. The new cases failed 13 of 16 initially. Final 24/24. Scoped TypeScript passed with declarations for the unavailable server dependency graph. |
| `3e9c7843` | `/learners/[learnerId]/iep/recommendations/[id]` shows origin, proposed and current values, rationale and approval steps. Each of the four existing decisions keeps its reason, editor and confirmation. Reads and writes stay on the existing recommendation and decision paths. | 14 failures and 42 passes before. Final 56/56. |
| `245e7425` | `/staff/iep/[learnerId]/edit` passes the choice into the draft editor. Present levels, goals, accommodations and transition plans send the row's quoted `updatedAt` as `If-Match` through the existing canonical proxy. Missing tokens block the edit. A stale response preserves draft text across section changes. Only an explicit discard and a fresh read of that row can replace it. | Six failed initially. One additional case failed when changing sections. Final 23/23 and scoped TypeScript passed. |

**Service follow-up.** The version comparison occurs before the transaction in the inspected handlers. Devin should make the comparison and update atomic and exercise concurrent writers. Placement, DELETE and create operations have no new version protection. Existing rules for amendments and frozen plans are unchanged. The original legal wording, some service terms, validation text and deeper evidence or questionnaire content remain in their current language. The new labels cover all ten locales.

##### Areas 6 and 7. Public home and document review

`721a1ba7` includes the [public home review](closeout/C10-public-review.md) and [document design handoff](one-product/document-design-handoff.md). These describe the approved samples only. No new public reader, public subject URL, service renderer, email delivery or PDF export was introduced.

- `node sample-review.cjs` checked the public sample at five widths in all ten locales. The 50 layouts fit and 30/30 compact menus restored focus on Escape. At 320 px the French and Spanish selectors measured 30 × 44 px. Only 48/50 views met the control-size check. The body has complete English and Arabic text only. The lead should confirm the claims register, pilot translations, subject destination and preview data before wiring the site.
- `node verify-document-handoff.cjs`, `node preview.cjs` and `python check-prints.py` covered five English and Arabic email and print samples. All 50 layouts and 20 local A4/Letter previews passed, with ten sample links, 12 logo matches and four fonts checked. Production still needs a Unicode-capable renderer and a permitted evidence read. Choice 20 leaves the family's existing copy unchanged.

##### Reproduction and review requests

The same focused selections were run on the original page and the revised page. The paths below are relative to `apps/web` with the local workspace resolver. The supplemental configuration files and capture commands refer to the verification workspaces, not application dependencies.

```sh
vitest run src/app/parent/__tests__/family-workspace.test.tsx
vitest run src/components/parent/ParentHomeV2.mastery.test.tsx src/app/parent/home/__tests__/family-home.test.tsx --maxWorkers=1 --minWorkers=1
vitest run src/app/parent/progress/__tests__/family-progress.test.tsx
vitest run src/app/teacher/__tests__/educator-shell.test.tsx
vitest run src/app/teacher/__tests__/classwork-choice.test.tsx
vitest run src/app/teacher/review-queue/__tests__/page.test.tsx
vitest run src/components/facilitator/__tests__
vitest run src/app/therapist/goals/__tests__/goals.test.tsx --maxWorkers=1 --minWorkers=1
vitest run --config ../../iep.config.mts staff-presentation.test.tsx WorkspaceParts.test.tsx
vitest run --config ../../test.config.ts --maxWorkers=2 --minWorkers=1 'src/app/assessment/[learnerId]/__tests__/role-guard.test.tsx' src/components/assessment/__tests__/RoleAssessmentRunner.test.tsx src/components/prelearner/__tests__/RequestAccess.test.tsx src/app/assessment/__tests__/adult-flow.test.tsx
vitest run --config ../../proposal.config.mts --dir src/components/iep-canonical RecommendationReview.test.tsx recommendation-trend.test.tsx proposal-review.test.tsx patch-editors.test.ts
vitest run --config ../../test.config.ts --maxWorkers=2 --minWorkers=1 src/components/staff-iep/author/{StaffIepAuthoring,StaffIepReadiness,StaffIepSkills,StaffIepVersion}.test.tsx
```

Please include the listed family, educator, therapist, facilitator, case, goal, recommendation, staff-edit and assessment routes in the switch-on job and add their converted folders to the design and logo checks. Test existing support-role sessions separately. Include declined caregiver access, disabled tenants, private request links and both IEP planes. No switch value has been changed.

#### C11. Counsel text

`c48176dd` updates the English privacy passage, district systems list and family source lines in `integrations/counsel-draft-privacy-and-subprocessors.md`. The five providers are contracted by the district. The draft covers immediate revocation, deletion within 30 days and earlier deletion on district request. No wording has been published or translated. The sibling regression file failed all seven cases on the old draft and passed 7/7 after revision with `node --test docs/agent-handoff/platform-redteam-2026-12-13/integrations/counsel-draft-privacy-and-subprocessors.test.mjs`.

The disconnect action, receipt, verified deletion date and family notice screens await B4.3. Counsel must review the English before translation. Check the school retention and backup wording, guardian purge and both export/erasure handlers before setting a purge schedule. No provider action ran.

#### C12. Requests for the lead

- **D15.** Add the routes in areas 3–5 to the switch-on job, including both staff IEP presentations, scoped learner work, the gradebook, assessment request links and a refused session. Include ten-language labels, RTL, preserved access and the private-link fallback. Verify the remaining B3 reads for areas 2, 6 and 7 before activating those drafts.

- **Switch-on coverage.** After acceptance of the held patch, add `/admin` for district, school and special education, `/admin/district/overview`, `/admin/school/[schoolId]/sped?tab=deadlines` with both current IEP paths, and `/admin/sponsor`. Include an unassigned school and a privacy-suppressed sponsor. Check `/platform` with the home flag under L6 with the operator plane spec. No promotion or switch line is requested here.
- **Existing reads.** District uses identity `GET /api/auth/memberships`, admin `GET /admin/districts/:tenantId/overview?period=…` and the current IEP source, including `GET /api/iep/district/:tenantId/summary` where selected. School and special education use membership and the role-scoped `GET /admin/schools/:schoolId/overview`. The canonical queue retains `GET /api/iep/schools/:schoolId/sped/queues` and `GET /api/iep/schools/:schoolId/sped/caseload` before its school read. The existing escalation action remains on the original workspace path.
- **Sponsor.** The read uses billing `GET /api/billing/sponsors/:tenantId/{dashboard,impact-report,vouchers}`. Existing proxy calls issue vouchers, submit a renewal request and export the impact report as CSV. No new proxy permission is needed. Ask Devin about the shortened window after a membership change. This source supplies the current 30-day report.
- **F05.** Move evidence immediately after the homes and reviews queue, in the first platform page-pattern change once the lead has approved the destination, read and permissions. Move both entry links and update the wiring checks in the same series. Keep the current route reachable until then.
- **C4 through C6.** Hold the support and matching patches for the service and team decisions above. Keep provider forwarding closed. Ask Devin to confirm the requester rule in their own report and the exact incident-screen permission. Their moderation confirmation does not independently settle the incident question. The native-language review of the eleven IEP strings stays with the owner.
- **L3.** The complete-checkout report does not close the generated-ID question. Please repeat that comparison. Run both application typechecks and unit suites, design ratchets, BFF checks and `node scripts/run-all-audits.mjs` in the full checkout for these changes. The earlier complete-checkout run covers the original nine. Do not treat these focused results as release certification.


#### Captures and limits

The [review evidence](closeout/evidence-codex/) is in `ec0f303c`, `1c0454e7`, `3fefb8b5` and `721a1ba7`. Each archive includes English and Arabic. Download and extract the individual ZIPs to inspect the original widths. Run `sha256sum -c SHA256SUMS` inside that directory to verify all 67 archives. All passed the checksum, archive path and CRC checks. They contain 1,646 images of review fixtures. No release baselines changed.

| Directory | Widths in px | Evidence |
| --- | --- | --- |
| [coupons](closeout/evidence-codex/coupons/) | 320, 390, 834, 1112, 1440 | 50 dialog captures covering bulk and single, duplicate, expiry and cancellation. |
| [checkout](closeout/evidence-codex/checkout/) | 320, 390, 768, 834, 1112, 1440 | 24 plan captures, both entry points. The log records the reason, button sizes and POST count. |
| [admin-off](closeout/evidence-codex/admin-off/) | 320, 390, 834, 1112, 1440 | 40/40 before and after pairs identical on the two district routes, school and special education. The current roster legend still exceeds its card at 320 px and launch links still include English in Arabic. |
| [admin-on](closeout/evidence-codex/admin-on/) | Same five widths | 140 captures. Healthy, stale, empty and unavailable for three homes, plus two independent district failures. All 280 checks with and without console spacing fit. The separate server pass covered ten locales, 140/140. |
| [queue](closeout/evidence-codex/queue/) | All six | Both current IEP paths. 24/24 original and revised off pairs matched, 24 on views passed with no overflow or sub-44 px controls. |
| [sponsor](closeout/evidence-codex/sponsor/) | Same five as admin | 10/10 off pairs identical. 70/70 on layouts fit across ready, withheld, empty, partial, loading, failed and limited states. Some original off controls remain short. |
| [platform](closeout/evidence-codex/platform/) | All six | Pre-V3, off and on across the five C9 states. 180 images with 60/60 off pairs identical and no horizontal overflow. |
| [patterns](closeout/evidence-codex/patterns/) | All six | 12 gallery images with chart, table, dialog and hydration logs. The gallery is private and has no area switch. |
| [family](closeout/evidence-codex/family/) | 320, 390, 834, 1112, 1440 | 150 layout captures across parent, caregiver, family plan and two inbox views, including 50 matched off pairs. The layout used a fixed loading slot. The home adds 40 captures with ten matched pairs and 20 ready or unavailable views. |
| [family progress](closeout/evidence-codex/family-progress/) | Same five | 180 captures, 60 matched pairs and 60 switched states including empty and errors. |
| [educator](closeout/evidence-codex/educator/) | Same five | 68 shell captures including 20 matched pairs after E7, 20 switched and eight additional views. The roster, gradebook and decisions add 90 captures with 30 matched pairs. Facilitator and therapist goals each add 40 captures with ten matched pairs and 20 switched views. |
| [read-only roster](closeout/evidence-codex/educator/e7-roster.zip) | Same five | 40 earlier and 50 corrected renders. The original empty list crashed on all ten locale/width pairs. The archive records the omissions. All 50 corrected views fit. This component has no separate switch. |
| [IEP](closeout/evidence-codex/iep/) | Same five | 60 case and goal captures and 60 assessment captures, each set with 20 matched off pairs and 20 switched views. Recommendation and draft conflict sets each have ten matched pairs and ten switched views. The old recommendation reaches 343 px in English and 342 px in Arabic at 320 px. |
| [access review](closeout/evidence-codex/access-review/) | Same five | Sign-in 50, learner picker and PIN 60, welcome 30. All 40 before/off pairs matched. The 60 enabled fixtures cover email, failed password, code entry, both learner views and welcome. |
| [public review](closeout/evidence-codex/public-review/) | Same five | Ten English and Arabic sample captures. No production switch comparison. |

The switched family, educator and IEP views above account for **250 matching before/off pairs**. That excludes the independent E7 correction, the private gallery and all held work. The comparisons used fixed service responses. The teacher tables were rendered in jsdom and inspected in Chromium with synthetic rows and mocked auxiliary slots. The read-only roster and learner picker captures isolate their components from the full shell.

My scratch harnesses used Chromium, actual components and fixture session, router and service boundaries. I ran `bash refresh.sh` for the original role homes, `bash run.sh` for the rebuilt home matrix, `node scratch/evidence.cjs` for the queue, `bash scratch/render.sh && node scratch/hydrate.cjs && node scratch/capture.cjs` for sponsor and `bash scratch/fixtures.sh && node scratch/c9.cjs && python scratch/pack.py` for platform. These commands describe isolated runners, not scripts installed in the project. The original home comparison used server rendering. The captures do not establish whole-shell hydration, live billing, live IEP reads or launch and methodology journeys. C4–C7 and C11 have no newly shipped screen to capture.

For family layouts I used `node scratch/proof.cjs` and `node scratch/renew.cjs`. For family home, goals and email entry I ran `bash scratch/render.sh` and `node scratch/capture.cjs`. Progress used `bash scratch/fixtures.sh` and the capture script. The table checks used `bash render.sh` and `node caps.cjs`. Shell, facilitator, assessment, author and welcome used their respective `node check.cjs` harnesses. Case, recommendation and PIN checks used `node browser.cjs`. For the read-only roster I used `bash renders.sh`, `node scratch/capture.cjs` and `python scratch/pack.py`.

#### Release checks and next run

**Branch at `7860720e`, including Devin's `fcd24301`.** I repeated both platform commands from E1–E5 after checking all 734 files against this revision. Both TypeScript projects and **1,820/1,820 tests in 208 files** passed. The separate C8 compatibility failures above concern a patch stored under documentation. It is excluded from the running application.

The first limited web run passed 94 tests but could not collect two suites because it lacked `ClassOversightExceptions` and Drizzle dependencies. I restored the matching source and installed the pinned workspace dependencies. The 20-file run at `c5b0eb4b` passed 393/393. The 25-file run at `6245b7c4` passed 532/532. At `7860720e` the same 25 files passed **534/534** with the two additional builder cases. No case was skipped. The smaller test selections above overlap these totals.

The final source check matched 2,362 tracked files with zero differences. The focused TypeScript 5.9.3 run checked the 99 changed TS and TSX roots selected through `6245b7c4` plus the area flag tests. All 100 were clean. Three indirect imports from `content-pack/src/index.ts` were missing in this checkout (`seeds/prek-shared`, `seeds/index`, `seeds/superseded/index`). A broader attempt reached the memory limit. The focused run does not establish a full web typecheck. My isolated runner used pnpm 10.26.1, source aliases for workspace packages and these commands.

```sh
pnpm --filter '@aivo/web...' install --frozen-lockfile --ignore-scripts
node --max-old-space-size=4608 diagnostic.cjs
cd apps/web
mapfile -t targets < <(node -p 'require("./tsconfig.scoped.json").include.filter(f=>f.includes(".test.")).join("\n")')
node_modules/.bin/vitest run --config vitest.focus.config.mts --maxWorkers=4 --minWorkers=1 "${targets[@]}"
```

- `node apps/web/scripts/extract-bff-calls.mjs --check` passed in both matched source subsets. Web covered 671 call sites and 693 requests on both sides. Platform went from 127 sites and 152 requests to 125 sites and 150 requests as the wrappers replaced the duplicate calls. The complete platform package was checked separately above.
- `node scripts/check-locale-single-registry.mjs` and `node scripts/check-language-surface-copy.mjs` returned zero blocking results on both sides. The latter counted 1,003 hard-coded strings before and 983 after across 33 folders. `c9346867` lowered the prelearner limit from 117 to 112 and `053c7bd2` lowered the canonical IEP limit from 335 to 320.
- `node scripts/ci/check-design-ratchets.mjs` exited 1 on both sides. The same 69 findings appeared line for line because the partial folders yielded counts below the recorded totals. I left that ledger unchanged. `git diff --check` passed. The support, matching, home and access patches passed `git apply --check --whitespace=error-all` independently. Mechanical application does not establish compatibility.
- **L3 remains open.** A full web suite and typecheck, design counts on the complete repository, current `node scripts/run-all-audits.mjs` totals, generated IDs and authenticated switch-on journeys still need the lead's complete checkout. I ran no native, staging, production, mail, payment, provider, promotion or workflow operation. No flag was turned on in a deployment.

#### Application file index

| Path | Change |
| --- | --- |
| `apps/platform-admin/messages/ar.json` | Localize bulk uncertainty and single-code reconciliation |
| `apps/platform-admin/messages/de.json` | Localize bulk uncertainty and single-code reconciliation |
| `apps/platform-admin/messages/en.json` | Localize bulk uncertainty and single-code reconciliation |
| `apps/platform-admin/messages/es.json` | Localize bulk uncertainty and single-code reconciliation |
| `apps/platform-admin/messages/fr.json` | Localize bulk uncertainty and single-code reconciliation |
| `apps/platform-admin/messages/hi.json` | Localize bulk uncertainty and single-code reconciliation |
| `apps/platform-admin/messages/ja.json` | Localize bulk uncertainty and single-code reconciliation |
| `apps/platform-admin/messages/ko.json` | Localize bulk uncertainty and single-code reconciliation |
| `apps/platform-admin/messages/pt.json` | Localize bulk uncertainty and single-code reconciliation |
| `apps/platform-admin/messages/zh.json` | Localize bulk uncertainty and single-code reconciliation |
| `apps/platform-admin/src/app/platform/__tests__/home-v3-states.test.tsx` | Test the five narrow operator home states in both directions |
| `apps/platform-admin/src/app/platform/coupons/CouponApproval.tsx` | Keep coupon retries on the single-code path and reconcile uncertain writes through the list |
| `apps/platform-admin/src/app/platform/coupons/CouponsClient.tsx` | Clear the uncertain attempt and reload coupons |
| `apps/platform-admin/src/app/platform/coupons/__tests__/CouponApproval.dialog.test.tsx` | Test uncertain writes, cancellation, expiry and conflicts |
| `apps/platform-admin/src/app/platform/coupons/__tests__/CouponApproval.test.tsx` | Verify both step-up wrappers and their arguments |
| `apps/platform-admin/src/components/platform-admin-a/__tests__/batch-three.test.tsx` | Supply the required operator fixture |
| `apps/platform-admin/src/components/platform-admin-a/__tests__/batch-two.test.tsx` | Test moderation reads with and without incident permission |
| `apps/web/messages/ar.json` | Explain the unapplied discount and full-price choice |
| `apps/web/messages/de.json` | Explain the unapplied discount and full-price choice |
| `apps/web/messages/en.json` | Explain the unapplied discount and full-price choice |
| `apps/web/messages/es.json` | Explain the unapplied discount and full-price choice |
| `apps/web/messages/fr.json` | Explain the unapplied discount and full-price choice |
| `apps/web/messages/hi.json` | Explain the unapplied discount and full-price choice |
| `apps/web/messages/ja.json` | Explain the unapplied discount and full-price choice |
| `apps/web/messages/ko.json` | Explain the unapplied discount and full-price choice |
| `apps/web/messages/pt.json` | Explain the unapplied discount and full-price choice |
| `apps/web/messages/zh.json` | Explain the unapplied discount and full-price choice |
| `apps/web/src/app/(iep-workspace)/CaseFrame.tsx` | Render the IEP workspace frame and section navigation |
| `apps/web/src/app/(iep-workspace)/__tests__/staff-presentation.test.tsx` | Test both case and goal presentations |
| `apps/web/src/app/(iep-workspace)/case-copy.json` | Localize case headings, version and evidence labels |
| `apps/web/src/app/(iep-workspace)/case.module.css` | Style case sections and adapt the layout to narrow screens |
| `apps/web/src/app/(iep-workspace)/learners/[learnerId]/iep/goals/[goalId]/page.tsx` | Choose the goal detail presentation |
| `apps/web/src/app/(iep-workspace)/learners/[learnerId]/iep/page.tsx` | Choose the learner IEP overview presentation |
| `apps/web/src/app/(iep-workspace)/learners/[learnerId]/iep/recommendations/[id]/page.tsx` | Choose the recommendation presentation |
| `apps/web/src/app/(iep-workspace)/presentation.ts` | Share the IEP presentation decision |
| `apps/web/src/app/(staff)/staff/iep/[learnerId]/edit/page.tsx` | Pass the IEP choice to the staff draft editor |
| `apps/web/src/app/admin/__tests__/dashboard-shell.test.tsx` | Check the role name in visible and accessible text |
| `apps/web/src/app/assessment-request/[token]/page.tsx` | Preserve the private request controller when choosing the adult frame |
| `apps/web/src/app/assessment/[learnerId]/AssessmentInvitee.tsx` | Carry the assessment presentation to the invitee |
| `apps/web/src/app/assessment/[learnerId]/page.tsx` | Choose the admitted adult assessment experience |
| `apps/web/src/app/assessment/__tests__/adult-flow.test.tsx` | Test admission and unchanged recovery and learner views |
| `apps/web/src/app/caregiver/layout.tsx` | Keep provider and grant scope around the caregiver workspace |
| `apps/web/src/app/design-system/DesignSystemView.tsx` | Mount the shared patterns in the private gallery |
| `apps/web/src/app/design-system/__tests__/AdultPatternsGallery.render.test.tsx` | Test rendered patterns and controls |
| `apps/web/src/app/design-system/__tests__/AdultPatternsGallery.test.tsx` | Test gallery registration |
| `apps/web/src/app/design-system/adult-patterns/AdultPatternsGallery.tsx` | Demonstrate adult workspace parts without production reads |
| `apps/web/src/app/design-system/adult-patterns/catalog.ts` | Translate the private gallery examples |
| `apps/web/src/app/facilitator/page.tsx` | Choose the facilitator workspace after admission |
| `apps/web/src/app/family/[learnerId]/layout.tsx` | Frame the existing learner-specific family routes |
| `apps/web/src/app/parent/__tests__/family-workspace.test.tsx` | Verify family layouts, grants and inbox navigation |
| `apps/web/src/app/parent/home/__tests__/family-home.test.tsx` | Check scoped conversations and evidence on the family home |
| `apps/web/src/app/parent/home/page.tsx` | Choose the parent home presentation |
| `apps/web/src/app/parent/layout.tsx` | Keep existing parent gates when selecting the family workspace |
| `apps/web/src/app/parent/progress/ProgressRoute.tsx` | Delegate progress to the selected panel |
| `apps/web/src/app/parent/progress/__tests__/family-progress.test.tsx` | Test progress sources, empty results and refusal |
| `apps/web/src/app/parent/progress/page.tsx` | Read the family choice at the progress route |
| `apps/web/src/app/teacher/__tests__/classwork-choice.test.tsx` | Check the roster, gradebook and review queue |
| `apps/web/src/app/teacher/__tests__/educator-shell.test.tsx` | Verify the educator shell, tabs and authorized roles |
| `apps/web/src/app/teacher/gradebook/page.tsx` | Render gradebook tables and distinguish missing measurements |
| `apps/web/src/app/teacher/layout.tsx` | Keep the teacher role gate and choose the shell |
| `apps/web/src/app/teacher/review-queue/page.tsx` | Group work by learner and confirm decisions |
| `apps/web/src/app/therapist/goals/GoalsWorkspace.tsx` | Present the active caseload and goal evidence |
| `apps/web/src/app/therapist/goals/__tests__/goals.test.tsx` | Exercise loading, refusal, retry, scope and translated labels |
| `apps/web/src/app/therapist/goals/goals.json` | Translate goals and missing-data states |
| `apps/web/src/app/therapist/goals/goals.module.css` | Fit therapist goals to the available width |
| `apps/web/src/app/therapist/goals/page.tsx` | Use the educator choice in the therapist goal view |
| `apps/web/src/app/therapist/layout.tsx` | Choose the therapist shell after admission |
| `apps/web/src/components/adult-workspace/patterns/Proposal.tsx` | Render proposals, AI indicators and actions |
| `apps/web/src/components/adult-workspace/patterns/SupportEvidence.tsx` | Provide support-level, evidence, table and undo patterns |
| `apps/web/src/components/adult-workspace/patterns/WorkspaceParts.test.tsx` | Verify the shared controls |
| `apps/web/src/components/adult-workspace/patterns/WorkspaceParts.tsx` | Share records, statuses, notices, queues and forms |
| `apps/web/src/components/adult-workspace/patterns/patterns.module.css` | Apply existing tokens to the adult patterns |
| `apps/web/src/components/assessment/AssessmentFrame.module.css` | Style the adult assessment frame |
| `apps/web/src/components/assessment/AssessmentFrame.tsx` | Provide structure for the existing assessment runner |
| `apps/web/src/components/assessment/RoleAssessmentRunner.tsx` | Preserve the instrument inside the selected frame |
| `apps/web/src/components/facilitator/FacilitatorShell.module.css` | Style the facilitator roster and check-in panel |
| `apps/web/src/components/facilitator/FacilitatorShell.tsx` | Render the facilitator view |
| `apps/web/src/components/facilitator/FacilitatorWorkspace.tsx` | Share workspace reads and actions across both presentations |
| `apps/web/src/components/facilitator/__tests__/FacilitatorShell.test.tsx` | Test facilitator and district behavior |
| `apps/web/src/components/facilitator/facilitator-labels.json` | Translate roster and check-in headings |
| `apps/web/src/components/family/FamilyWorkspace.module.css` | Size the family header, menus and narrow navigation |
| `apps/web/src/components/family/FamilyWorkspace.tsx` | Expose family links scoped to the active relationship |
| `apps/web/src/components/iep-canonical/GoalProgress.tsx` | Present goal evidence using the case design |
| `apps/web/src/components/iep-canonical/GoalProgressDetail.tsx` | Show goal detail within the case layout |
| `apps/web/src/components/iep-canonical/LearnerOverviewCanonical.tsx` | Organize the canonical overview by section |
| `apps/web/src/components/iep-canonical/ProposalReview.module.css` | Style recommendation review and confirmation |
| `apps/web/src/components/iep-canonical/RecommendationReview.tsx` | Present evidence and the existing four decisions |
| `apps/web/src/components/iep-canonical/VersionBanner.tsx` | Retain version information within the case design |
| `apps/web/src/components/iep-canonical/__tests__/proposal-review.test.tsx` | Verify the new recommendation view and decisions |
| `apps/web/src/components/iep-canonical/proposal-copy.json` | Translate proposal details and actions |
| `apps/web/src/components/learning-experience/ParentCoLearning.resume.test.tsx` | Synchronize the test with the selected-session response |
| `apps/web/src/components/onboarding/PlanStep.tsx` | Check for an unapplied discount during signup |
| `apps/web/src/components/parent/FamilyHome.module.css` | Style the parent dashboard and decisions |
| `apps/web/src/components/parent/FamilyHome.tsx` | Present learner-scoped decisions and subject evidence |
| `apps/web/src/components/parent/LearnerPlanManager.tsx` | Check for an unapplied discount in learner management |
| `apps/web/src/components/parent/LevelVsGradeStrip.tsx` | Support the family progress presentation |
| `apps/web/src/components/parent/ParentHomeV2.tsx` | Supply the selected learner and evidence to the new view |
| `apps/web/src/components/parent/ParentShell.tsx` | Reuse the existing handoff and revoked-access controls |
| `apps/web/src/components/parent/__tests__/unapplied-discount.test.tsx` | Test both checkout entry points and reason catalogues |
| `apps/web/src/components/parent/billing/useCheckoutRedirect.tsx` | Explain full-price checkout and reuse the original session |
| `apps/web/src/components/parent/family-home.json` | Translate family evidence and missing-data states |
| `apps/web/src/components/parent/views/FamilyProgress.module.css` | Style subject progress and evidence |
| `apps/web/src/components/parent/views/FamilyProgress.tsx` | Separate independent and supported progress |
| `apps/web/src/components/prelearner/AccessAndLearner.tsx` | Preserve prelearner access in the new assessment layout |
| `apps/web/src/components/prelearner/PreparationWorkspace.tsx` | Carry the frame choice through assessment preparation |
| `apps/web/src/components/prelearner/UI.tsx` | Reuse the presentation in shared assessment controls |
| `apps/web/src/components/shell/ResponsiveNavigation.tsx` | Use the destination route and suppress teacher badge reads for the read-only list |
| `apps/web/src/components/staff-iep/author/DraftVersion.tsx` | Track stale rows and the discard decision |
| `apps/web/src/components/staff-iep/author/StaffIepAuthoring.tsx` | Keep the draft and row version across section changes |
| `apps/web/src/components/staff-iep/author/StaffIepDraftSections.tsx` | Pass the section version when editing existing rows |
| `apps/web/src/components/staff-iep/author/StaffIepVersion.test.tsx` | Exercise stale writes, draft retention and explicit discard |
| `apps/web/src/components/staff-iep/decide/canonicalWire.ts` | Send a quoted If-Match header on applicable PATCH requests |
| `apps/web/src/components/teacher/ClassworkTable.module.css` | Style roster and gradebook tables |
| `apps/web/src/components/teacher/EducatorChoice.tsx` | Provide the selected educator presentation to child components |
| `apps/web/src/components/teacher/EducatorShell.module.css` | Style educator navigation and tabs |
| `apps/web/src/components/teacher/EducatorShell.tsx` | Present existing destinations and scoped learner tabs |
| `apps/web/src/components/teacher/ParaprofessionalStudentsList.tsx` | Handle loading, retry, refusal, empty and measured mastery correctly |
| `apps/web/src/components/teacher/RosterTable.tsx` | Render the searchable teacher roster |
| `apps/web/src/components/teacher/TeacherStudentsClient.tsx` | Select the table inside the teacher client |
| `apps/web/src/components/teacher/__tests__/paraprofessional-list.test.tsx` | Test the read-only roster and navigation states |
| `apps/web/src/components/teacher/educator-labels.json` | Translate the educator navigation and labels |
| `apps/web/src/components/therapist/TherapistContextSwitcher.tsx` | Keep the learner context in the therapist shell |
| `apps/web/src/lib/api/index.ts` | Read the learner checkout warning |
| `apps/web/src/lib/api/signupPlan.ts` | Read the signup checkout warning |
| `apps/web/src/lib/api/wire/plan-checkout.ts` | Project the unapplied discount code and reason |
| `scripts/adult-surface-copy-ratchet.json` | Lower the two copy counts after translation |
