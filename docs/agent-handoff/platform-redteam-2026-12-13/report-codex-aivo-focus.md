# Aivo Focus · D17

## Phase 0 · Browser, device confirmation and copy

### 1. Integration revisions

I inspected the integration tree at `9882168d`. The lead opened this work at `958d123c6ec71af8c181d992ff8621b47ffececb`. I reconciled the F13 wording with `d3eefa45`. The direct base of the change is `d40c6a0620543341869d36295240da561db3fe2f`. I pushed the six interdependent web and copy fixes together at `206a11a4d62e81a1054bce9d7214c9bce56dc967` on `integration/platform-redteam-2026-12-13` so the components, ten catalogues, tests and ratchets travel together.

### 2. Work items and evidence

| Item | Status in this lane | Evidence and limits |
| --- | --- | --- |
| F4 / FD-01 / FF-03 | Closed on web | FocusParentActions and FocusCopy cover absent, malformed and real timestamps, just now, one minute and plural forms. The request line requires a valid timestamp. No change to heartbeat interpretation. |
| F5 / FF-04 | Screen closed | FocusParentActions checks the parent choice, the last usable release route and preservation of stored roles. No change to authorization or the default contract. |
| F6 / FD-02 | Copy closed | GuardInterceptCard and FocusCopy distinguish an in-app request from a delivered alert. Only the parent copy explains the tab limit. |
| F9 / FD-09 / FF-14 | Component checks closed, whole lesson pending | FocusHelpActions, FocusStateCard and GuardInterceptCard exercise both actions, including failed reads and offline delivery. Get help now opens Calm corner. Get my adult uses the existing notification action. No lock ends as a side effect of an ask. |
| F13 / FD-04, 05, 17 | Copy closed, registry pending | FocusCopy checks all ten catalogues. The lines below are the English strings in this commit. The lead maintains the registry and withdrawn phrases. Hardware behaviour was not measured. |
| F15 / FD-14 | Web closed | FocusParentActions exercises cancel, busy, failure, retry and session changes. A request requires confirmation with learner and device, with the existing unknown-device label when the name is absent. Only a device response establishes release. Mobile is a separate work item. |

#### Exact English wording for the lead

- `marketing.focus.faq.items[5].a` Asking for help does not unlock the device. In a browser lesson, your child can tap Get my adult once to ask a trusted adult for help. Aivo shows whether the request was sent.
- `marketing.focus.features.items[4].body` In a browser lesson, your child can take a break, use read-aloud and accessibility tools, open the Calm corner or ask an adult for help.
- `marketing.focus.band.items[1].body` In a browser, Focus applies only to the Aivo lesson tab. It cannot stop a child from closing the tab.
- `marketing.focus.band.items[2].body` In a browser lesson, choose Get help now to open the Calm corner or Get my adult to ask an adult for help.
- `marketing.focus.faq.items[0].a` Focus in a browser lesson does not lock the device. Current phone and tablet apps do not include Focus. Unpinning Aivo on Android starts with the device’s unpin gesture.
- `parent.focus.privacy.neverBlocked` In a browser lesson, choose Get help now to open the Calm corner or Get my adult to ask an adult for help.
- `parent.focus.policy.releaseRolesHint` Only a signed-in parent can release a session here.
- `parent.focus.privacy.identityRelease` A signed-in parent can request a release in Focus Center. An Aivo Pad may also use a shared device passcode.
- `parent.focus.devices.android.pinnedHonest and parent.focus.policy.pinningHint` Unpinning Aivo on Android starts with the device’s unpin gesture.
- `parent.focus.session.claim.pinned` Pinned to Aivo right now. Unpinning Aivo on Android starts with the device’s unpin gesture.
- `parent.focus.policy.browserLock.strict` Strict mode requires a parent to let your child leave through the lesson. The tab can still close. Check Focus Center to see when the lesson was last active.
- `learner.focus.guard.strictBody` You can finish the lesson or ask your grown-up to help you leave.
- `learner.focus.guard.unlockRequested` Your grown-up can see your request in Aivo. You can keep going while you wait.

#### File changes

- `apps/web/messages/ar.json` Updates 22 existing Focus values and adds three. Formatting and unrelated keys are unchanged.
- `apps/web/messages/de.json` Updates 22 existing Focus values and adds three. Formatting and unrelated keys are unchanged.
- `apps/web/messages/en.json` Updates 20 existing Focus values and adds three. Formatting and unrelated keys are unchanged.
- `apps/web/messages/es.json` Updates 22 existing Focus values and adds three. Formatting and unrelated keys are unchanged.
- `apps/web/messages/fr.json` Updates 22 existing Focus values and adds three. Formatting and unrelated keys are unchanged.
- `apps/web/messages/hi.json` Updates 22 existing Focus values and adds three. Formatting and unrelated keys are unchanged.
- `apps/web/messages/ja.json` Updates 22 existing Focus values and adds three. Formatting and unrelated keys are unchanged.
- `apps/web/messages/ko.json` Updates 22 existing Focus values and adds three. Formatting and unrelated keys are unchanged.
- `apps/web/messages/pt.json` Updates 22 existing Focus values and adds three. Formatting and unrelated keys are unchanged.
- `apps/web/messages/zh.json` Updates 22 existing Focus values and adds three. Formatting and unrelated keys are unchanged.
- `apps/web/src/components/learner/focus/EmergencyAssist.tsx` Separates Calm navigation from adult contact and retains the existing delivery queue and telemetry.
- `apps/web/src/components/learner/focus/FocusHelpActions.test.tsx` Covers both guard modes, state details, unavailable reads, queueing and delivery errors.
- `apps/web/src/components/learner/focus/FocusStateCard.test.tsx` Asserts both controls inside each card and the Calm destination.
- `apps/web/src/components/learner/focus/FocusStateCard.tsx` Places one-step help inside the state card with the current learner context.
- `apps/web/src/components/learner/focus/FocusStatusChip.tsx` Carries the learner and session identity through to the details sheet, including failed reads.
- `apps/web/src/components/learner/focus/GuardInterceptCard.test.tsx` Requires an in-app ask and rejects obsolete delivery and tab-closing instructions.
- `apps/web/src/components/learner/focus/GuardInterceptCard.tsx` Provides both help actions inside strict and ordinary guards and removes the misleading alert.
- `apps/web/src/components/learner/lesson-shell/LessonHeader.tsx` Passes the current learner and session through the header.
- `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx` Passes the actual learner and lesson to both header and guard mounts.
- `apps/web/src/components/learner/lesson-shell/LessonShellFocusLifecycle.test.tsx` Asserts in-app visibility and rejects a delivery promise while preserving active-session assertions.
- `apps/web/src/components/parent/focus/FocusActiveSessionPanel.tsx` Separates the browser request from status and confirms device release and retries.
- `apps/web/src/components/parent/focus/FocusCopy.test.ts` Exercises all ten catalogues directly, including ICU plural branches and cross-surface wording.
- `apps/web/src/components/parent/focus/FocusParentActions.test.tsx` Tests request presence, confirmed release, protected parent role and replacement sessions.
- `apps/web/src/components/parent/focus/FocusPausedView.test.tsx` Checks no command before confirmation, the learner and fallback device label, and one command afterward.
- `apps/web/src/components/parent/focus/FocusPolicyCard.tsx` Offers only parent in the release picker and preserves stored roles on unrelated saves.
- `apps/web/src/components/parent/focus/FocusPrivacyCard.tsx` Corrects the code comment describing help and device release.
- `scripts/adult-surface-copy-ratchet.json` Records the parent folder decrease from 44 to 43 hard-coded strings.
- `scripts/ci/design-ratchets.json` Records the learner focus decrease from 105 to 100 and raw colours from 654 to 651.

### 3. Verification

I used a partial checkout with verified source files and isolated dependency trees. Commands below identify the executable and test selection. The isolated Vitest configs map local workspace dependencies. The product has no new dependency. A full frozen install, package build, project typecheck and complete release certification remain unverified here.

| Command or selection | Before | After |
| --- | --- | --- |
| `vitest run src/components/parent/focus` excluding the separately run copy suite | 28 passed in 6 files | 42 passed in 7 files |
| `vitest run FocusParentActions.test.tsx FocusPausedView.test.tsx` with new tests against previous components | 2 passed, 15 failed | All 17 included above passed |
| `vitest run FocusCopy.test.ts` against actual catalogues using next-intl | 100 failed on original catalogues | 100 passed, 0 failed. The earlier F13 draft failed 21 of 100 |
| `vitest run focus-i18n.test.tsx` additional isolated browser rows | No separate baseline | 10 passed, 0 failed, 70 rendered rows |
| `vitest run src/components/learner/focus` | 37 passed in 3 files. With new assertions, 33 passed and 12 failed | 45 passed in 4 files |
| `vitest run LessonHeader.test.tsx` | No separate baseline | 4 passed, 0 failed |
| `vitest run LessonShellFocusLifecycle.test.tsx` | No complete run | 0 collected, missing transitive imports including `@/components/home/contract`. TSX parse passed for all 10 touched learner files and both guard and header mounts pass prop checks |
| Local Chromium component harness with simulated transport | No separate baseline | 60 passed, 0 failed. Two guard modes and details, ten languages at 390 px, extra English and Arabic viewports. Checked offline help, Escape, wrapping, 18 px text and 64 px controls |
| Scoped TypeScript checks | No separate baseline | Parent changes and copy test passed. Full shell graph could not resolve dependencies |
| `node scripts/check-language-surface-copy.mjs --update-ratchet` | Parent 44 | Parent 43, 0 blocking. Used the repository design scanner and lowering function on 411 verified learner sources for the two other reductions |
| `node scripts/check-i18n-call-sites.mjs` | 1 dynamic-key finding in 867 files with the guard helper absent | 0 in 868 files after including the unchanged helper. That difference is checkout coverage only |
| `node scripts/check-mobile-parity-strict.mjs` | No separate D17 baseline | 147 entries, 5 roles, 0 findings |
| `node scripts/run-all-audits.mjs` | 7 passed, 60 failed | 8 passed, 59 failed. 58 failed without the expected findings output in the sparse workspace. The mutation audit also returned nonzero. This does not certify the branch |

### 4. Requests for the lead

Register the exact wording above and withdraw the previous emergency-exit and universal passcode claims under F13. Review the remaining platform, pricing and bundle statements before turning on any marketing path. Check the service default and label with Devin, and browser logic and mobile release with Antigravity. Run the full web typecheck, lifecycle suite, claims and release checks in the complete checkout. No workflow, fixture, flag, scope record, consent or backend changed here.

### 5. Predicted behaviour

F4 should omit a request line during normal sessions and render one localized line after a real ask. F5 should expose only the supported parent choice. F6 and F13 should never turn an in-app ask into proof of delivery or promise a device exit. A failure in a text assertion may indicate an older mock or caller. F9 should keep both actions reachable on failed reads, preserve the guard and report failed or queued delivery accurately. A lost session ID or duplicate help event would indicate an integration defect. F15 should send exactly one command after confirmation. A command before confirmation or an apparent success on a timeout is a regression. This commit cannot change native certification or cure staging fixture failures.

### 6. Open gaps

The chip countdown, stale heartbeat interpretation and complete visual redesign wait for Phase B. The ten languages passed structural and rendering checks. Independent language review is outstanding. The active flags keep Focus outside production and store builds. Native release, emergency exit, alert delivery, verified device lock and real account authorizations require separate evidence.

## Phase A · Interactive design review

### 1. Integration revisions

The direct base is `2da0a5a5df447a4e4fd6ff23f817cd230ec8eb19`. The design and evidence commit is `713b6eeecfd239cba7642b23ba94059184634717`. It contains 194 files under `design/samples/2026-12-focus/` and no product changes.

### 2. Work and screenshots

The [interactive review](../../../design/samples/2026-12-focus/index.html) and [bilingual screen directory](../../../design/samples/2026-12-focus/README.md#screen-directory) cover all 166 examples. The directory is the file-by-file screenshot manifest. Each row gives the English and Arabic routes, one WebP of both languages at 390, 834, 1112 and 1440 px, the finding, brief section and applicable owner decisions. These are initial viewports. Open the live example to scroll, change grade or test controls.

| Work | Status | Review evidence |
| --- | --- | --- |
| Learner, 40 states | Phase A complete | [Strict leave](../../../design/samples/2026-12-focus/shots/learner-strict.webp), [waiting for an answer](../../../design/samples/2026-12-focus/shots/learner-waiting.webp), [send failure](../../../design/samples/2026-12-focus/shots/learner-send-failed.webp), [Pad fallback](../../../design/samples/2026-12-focus/shots/learner-pad-failed.webp) and [iOS shield](../../../design/samples/2026-12-focus/shots/learner-shield.webp). Four registers and standard, low stimulation, AAC, pre-symbolic and switch presentations. The shield only offers a return action. |
| Parent, 78 states | Phase A complete | [Home](../../../design/samples/2026-12-focus/shots/family-home.webp), [requests](../../../design/samples/2026-12-focus/shots/family-requests.webp), [stale](../../../design/samples/2026-12-focus/shots/family-stale.webp), [release](../../../design/samples/2026-12-focus/shots/family-release.webp), [delivery failure](../../../design/samples/2026-12-focus/shots/family-undelivered.webp). Device setup, recovery, account, policy, history and alerts use fictional data. |
| School, caregiver, commerce, admin and public, 48 states | Phase A complete | [Class](../../../design/samples/2026-12-focus/shots/more-class.webp), [caregiver](../../../design/samples/2026-12-focus/shots/more-caregiver.webp), [billing](../../../design/samples/2026-12-focus/shots/more-billing.webp), [fleet](../../../design/samples/2026-12-focus/shots/more-fleet.webp), [browser operations](../../../design/samples/2026-12-focus/shots/more-browsers.webp), [unavailable](../../../design/samples/2026-12-focus/shots/more-unavailable.webp). Proposals confer no new role and perform no transaction. |

| File | Purpose |
| --- | --- |
| `README.md` | Route and image directory, owner questions, state comparisons, provenance and reproduction. |
| `index.html` | Review entry with the embedded official logo. |
| `screen.html` | Standalone frame with the same official bytes. |
| `common.js` | Route registry, validated display options, language and platform transitions. |
| `core.js` | Local scenario navigation and interactions. |
| `review.js` | Search, display options, paired scenarios and preservation of in-frame decisions. |
| `review.css` | Review layout, tablet and phone frames and right-to-left scaling. |
| `base.css` | D1 tokens, type and focus cues. |
| `icons.js` | Locally bundled line icons. |
| `learner.js` | Lesson, help, communication, outcomes, setup and device states with the existing Cloud Coach poses. |
| `learner.css` | Learner controls, reading size and alternative presentations. |
| `family.js` | Parent navigation, requests, pairing, configuration, history and error handling. |
| `family.css` | Family navigation, responsive forms and dialogs. |
| `more.js` | School, caregiver, commerce, email, admin, help and public examples. |
| `more.css` | Adult layouts and phone adaptations. |
| `assets/inter.woff2` | Inter regular. |
| `assets/inter-bold.woff2` | Inter bold. |
| `assets/arabic.woff2` | Arabic regular. |
| `assets/arabic-bold.woff2` | Arabic bold. |
| `assets/Inter-OFL.txt` | Inter license. |
| `assets/Noto-LICENSE.txt` | Arabic type license. |
| `assets/Lucide-license.txt` | Icon license. |
| `assets/lesson.webp` | English tablet preview. |
| `assets/lesson-ar.webp` | Arabic tablet preview. |
| `assets/request.webp` | English phone preview. |
| `assets/request-ar.webp` | Arabic phone preview. |
| `verify.cjs` | Validate all default layouts and optionally regenerate all screenshots. |
| `verify-journeys.cjs` | Exercise scenarios in the frame and optional offline HTML export. |

### 3. Commands and results

There was no D17 sample directory or runnable baseline before this work. The release checks for product changes are in Phase 0. All following checks used local files.

| Check | Result |
| --- | --- |
| `CHROMIUM_PATH=/tmp/chromium node verify.cjs --capture` and repeat without capture | Each run measured all 1,328 layouts with 0 errors. 166 paired sheets saved. |
| `CHROMIUM_PATH=/tmp/chromium node verify-journeys.cjs <standalone-html>` | 8 folder and 8 standalone combinations passed. Tested Calm and return to strict mode, request comparison, iOS continuity, confirmation, saved policy, language, width and search. No external HTTP requests. |
| Additional local Playwright and axe-core learner checks | 2,000 layouts including 320 px, 46 interactions and 200 mobile accessibility cases passed. No automated violations in those cases. |
| Additional local Playwright and axe-core family checks | 624 layouts, 88 interaction visits and 156 mobile accessibility checks passed. |
| Additional adult Playwright checks | 384 layouts, 1,896 route occurrences and 80 actions checked without errors. These layout checks overlap the primary matrix. |
| `node scripts/ci/check-official-logo.mjs` | 72 one-product pages pass, 8 existing exceptions. The script on this base does not yet enumerate the D17 folder. Direct invocation of its `checkBrandSample` on both new HTML entries returned 0 defects. Moving the initial logo out of a template resolved the two earlier errors. |

### 4. Requests for the lead

Include the [15 open questions](../../../design/samples/2026-12-focus/README.md#owner-choices) with these samples at the owner gate. Extend automatic logo enumeration to this folder. Confirm alert truth and the stale-session threshold with service owners. Route device safety and emergency-exit claims to clinical or safety review before enabling or advertising them. The previous D15 invitation approval is separate.

### 5. Predicted behaviour

A layout check should reject missing assets, broken destinations, blank frames, incorrect direction, overflow or external traffic. The journey test should reject a lost return context or policy edit. No build, staging, native or release result should change solely because of these samples.

### 6. Remaining gaps

Device pairing, delivery, lock scope, recovery, purchases, staff access and emergency exit are simulated. A browser frame cannot prove OS enforcement, network delivery or assistive technology behaviour. Hardware, screen reader, independent Arabic review and full application integration remain open. Phase B awaits the owner gate and applicable contract and safety decisions. No PR, workflow or deployment was initiated.
