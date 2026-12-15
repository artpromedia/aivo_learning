# Wave 2 pushes: the lead's integration checks (2026-12-13)

What the lead ran on the 17 agent commits pushed after `dd1e7172`, what passed, and the five findings that block a pull request to `main`. The order of work that follows from it is in `lead-status.md`.

- **Commits checked:** Codex `5c66ba18`, `cff19e0a`, `fd46e215`, `863b91da`, `a558007d`, `2675f0b7`, `5cee3ffb`, `a837af82`; Antigravity `2a545e35`, `a4cb8ce7`, `f8561ec9`, `a8899501`, `a0485205`, `285b9997`, `7cff6911`; Devin `15e8841e`, `b8bff496`.
- **Tree checked:** the integration branch at `ac94ee19` with the lead's render matrix (L2-6) on top.
- **Where:** the lead's container. Node 22, pnpm 10.26.1, Chromium 1243. No Docker daemon, helm, kustomize, actionlint or gitleaks, and no database.

## Result in one table

| Check | Command | Result |
| --- | --- | --- |
| Install | `pnpm install --frozen-lockfile` | Pass. No lockfile, `package.json`, migration or workflow file changed in the 17 commits |
| Package builds | `pnpm turbo build --filter="./packages/*"` | 62 of 62 |
| Static gates of `verify-static` | the 43 gates, one by one | 41 pass. 2 cannot run here (Docker build context, helm-rendered guardrail flags). The large-file gate passes again (D11-R12 closed) |
| Script self-tests | `node --test` on all 236 files under `scripts/**/__tests__` | 3,808 tests: 3,798 pass, 5 skipped, **5 fail** (finding 1) |
| Release-gate audits | `node scripts/run-all-audits.mjs` | 67 gates: 61 pass, **6 fail**. Two need helm or kustomize and cannot run here. Four are real (findings 1 and 3) |
| Web typecheck | `pnpm --filter @aivo/web exec tsc --noEmit` | Clean |
| Platform admin typecheck | `pnpm --filter @aivo/platform-admin exec tsc --noEmit` | Clean |
| Workspace lint | `pnpm turbo lint` | **Fails:** 9 errors in one web file (finding 2). The other three lint tasks pass |
| Web unit tests, every file | `pnpm --filter @aivo/web exec vitest run` (in two parts) | 1,322 files, 13,867 tests: 13,713 pass, 48 skipped, **106 fail in 6 files** (finding 2) |
| Platform admin unit tests | `pnpm --filter @aivo/platform-admin test` | 190 files, 1,710 of 1,710 |
| Design tokens | `pnpm --filter @aivo/design-tokens test`; `node scripts/build-tokens.mjs --check` | 76 of 76; generated files match `tokens.json` |
| Lesson media (the explainer fix) | `pnpm --filter @aivo/lesson-media test`; `tsc --noEmit` | 79 of 79; clean. The 220 and 400 character caps are unchanged |
| Mobile install | `cd apps/mobile && npm ci` | Pass |
| Mobile node tests | `npm test` | 1,606 of 1,606 |
| Mobile typecheck, lint | `npm run typecheck`; `npm run lint` | 0 errors; 0 errors and 31 warnings |
| Mobile flow and copy audits | `npm run audit:e2e`; `npm run audit:copy` | Both pass |
| Mobile design audit | `npm run audit:design` | **Fails:** 340 raw colours in one file (finding 5) |
| Mobile component tests | `npm run test:components` | 410 suites, 4,515 tests: 4,514 pass, **1 fails** (finding 4) |
| Official logo gate | `node scripts/ci/check-official-logo.mjs` | 6 files and the mobile copy match; 6 samples; 4 of 4 learner headers, none open |
| Raw colours (new, Codex) | `node packages/design-tokens/scripts/check-raw-colours.mjs` and its test | 27 paths clean; 2 of 2 tests. Now a `verify-static` step |
| Mobile Cloud Coach file | `node packages/brand/scripts/cloud-coach-native.mjs \| cmp - apps/mobile/src/components/CloudCoachArt.tsx` | Identical |
| D12 samples | `python d12/verify.py --export <dir>` | 12 of 12 surface and width pairs, 110 layouts, 8 printouts, 0 errors, as Codex reported |
| Activity sheets | `python check-overlap.py`; `python check-mapping.py` | 107 visual overlaps and 3,477 other keys; 33 layouts and draft isolation, as reported |
| Adaptive review PDF | file size | 4,709,087 bytes, under the 5 MiB limit |
| Render matrix (L2-6) | `npx playwright test tests/ui/render-matrix.ui.spec.ts --project=ui-chromium` | 3 of 3. 1,472 cells: 84 pass, 1,388 fail target size, 88 fail the eye-gaze dwell area, none outside the ledger |

**Not run here:** the learning-svc suites (they need a database; Devin's commit changes `packages/lesson-media` only), the Docker and helm gates, actionlint, gitleaks, Maestro, and anything on staging or a device. CI runs the first four on the pull request.

## Review of each commit

Every commit carries its `Lane:` trailer and a Conventional Commit header. None adds a dependency, a migration, a skipped test, a retry, a suppression comment or a model name. One file was deleted (`AuthBrandPanel.tsx`, unused, with a test that it stays gone).

| Commit | Lane | Paths | Lead's reading |
| --- | --- | --- | --- |
| `5c66ba18` | Codex | design samples | In lane. D11-R12 closed: 6,140,027 to 4,709,087 bytes, same 24 pages |
| `cff19e0a` | Codex | design samples | In lane. CX1-4 follow-ups; both checks reproduced |
| `fd46e215` | Codex | `packages/design-tokens`, `apps/web/src/app/globals.css`, platform admin CSS and layout, `apps/mobile/src/theme.ts` and its test | In lane: CX2-1 names the mobile theme. Old and new colour values are in the commit body. Four font files added with their licences (40 to 81 KB each). **Left one pinned colour behind (finding 4)** |
| `863b91da` | Codex | `apps/web/src/components/primitives`, the lesson header, the logo gate | In lane. The logo gate change deletes the D11-R2 `open` marker, as the gate asks. **Breaks 106 tests in callers and the lint job (finding 2)** |
| `a558007d` | Codex | web and mobile message catalogues, admin navigation, `seo.ts`, the unused panel | In lane; catalogue edits are allowed for an item's own keys (rule 7). **The navigation change fails two release gates (finding 3)** |
| `2675f0b7` | Codex | tokens, `globals.css` | In lane |
| `5cee3ffb` | Codex | design samples (D12 items 13, 15 and 16) | In lane. Samples only; the owner reviews them before any product work |
| `a837af82` | Codex | report | In lane |
| `2a545e35` | Antigravity | mobile lesson shell, `packages/studio-slices/src/native` | In lane (the handoff lists the native Studio files). D11-R11 G1 |
| `a4cb8ce7` | Antigravity | mobile headers, the logo gate | In lane. The gate change deletes the D11-R3 `open` marker and registers the mobile lesson header as a second native header, which makes the gate stricter |
| `f8561ec9` | Antigravity | `StageScene.tsx` and two tests | In lane (D11-R4 was given to Antigravity). The changed assertion moves from the old PNG to the new SVG and checks more, not less |
| `a8899501` | Antigravity | nine mobile files | In lane. The file matches its generator byte for byte. **Fails the mobile design audit (finding 5)** |
| `a0485205` | Antigravity | mobile lesson shell, one test | In lane. D11-R5 evidence is from the component tree, not from a device |
| `285b9997` | Antigravity | six mobile files | In lane. See "AG2-8 and the mobile tier" below |
| `7cff6911` | Antigravity | report | In lane |
| `15e8841e` | Devin | `packages/lesson-media` | In lane. The fix splits narration at sentence ends; no cap is raised |
| `b8bff496` | Devin | report | In lane. The DV2-9 proposal is answered in `lead-status.md` |

## Findings that block a pull request to `main`

### 1. A long dash in one learner message (Antigravity)

Already recorded in `lead-status.md`; still present at `ac94ee19`. `apps/web/messages/en.json:7788`, key `learner.lesson.stage.inkBox`, from `fb56bd69`. It fails `learner:safety` and `audit:mutation` in the release gate and five tests in `scripts/__tests__/auditor-mutation.test.mjs`. Reword the message without the dash in all ten locale files. Do not change the gate.

### 2. The rebuilt core controls break 106 tests in six caller files, and the lint job (Codex, `863b91da`)

The new `Button` and `Badge` take their size, tone and state from a CSS module and `data-` attributes. Tests of the screens that use them still look for the old utility classes.

| File | Failing | What each one checks |
| --- | --- | --- |
| `src/components/learner/lesson-shell/LearnerOutcomeSurfaces.test.tsx` | 96 of 110 | Each learner action button has a visible focus style and a reduced-motion rule (`focus-visible:`, `motion-reduce:` at lines 41 and 42), for four registers and 24 cases |
| `src/components/admin/SafetyReviewQueue.test.tsx` | 3 | Escalate, Clear and the confirm controls are 44 px and do not wrap (`min-h-[44px]`, `whitespace-nowrap`; lines 1190, 1215) |
| `src/components/admin/d01-safety-probe-queue-v4.test.tsx` | 1 | The same two controls at phone width (line 209) |
| `src/components/learner/lesson-shell/LessonStateScreen.test.tsx` | 1 | Each gate card has exactly one primary action (line 136 counts by class) |
| `src/components/teacher/curriculum/__tests__/SourceReview.test.tsx` | 4 | A status badge's tone: success, warning, neutral (lines 105, 116, 171, 190 read the colour class) |
| `src/components/teacher/TeacherHomeV2.partial-failure.test.tsx` | 1 | "Try again" is an outlined button (line 144) |

How the lead knows it is this commit: with `apps/web/src/components/primitives` put back to `dd1e7172` and everything else at the merged head, the first four files pass 219 of 219. The last two show the same new class names in their failure output.

What to do. CX2-2 says to keep the public props or migrate every caller in the same commit; the callers' tests are part of that. Move each assertion to what now carries the guarantee, and keep the guarantee:

- Tone, variant and size: assert the `data-tone`, `data-variant` and `data-size` attributes.
- 44 px and 64 px minimums, the focus style and reduced motion: these now live in `Primitives.module.css`. An assertion on a class name cannot see them, so each replaced check needs something that can: a test that reads the module's rules, or a browser check. A replaced assertion must still fail when the minimum, the focus style or the motion rule is taken away. The lead will try that on each one.
- **One real change to settle, not only a test:** the old button did not wrap its label and the new module sets `white-space: normal`. The two safety queue tests exist because that header once broke at phone width. Either keep those two controls from wrapping, or show the header at 390 px with the longest locale.

Do not delete an assertion, loosen it to "is a button", or skip a test.

The same commit fails `pnpm turbo lint`: nine `react/jsx-key` errors in `src/components/primitives/Primitives.test.tsx`, lines 33 to 49.

### 3. Taking the evidence page out of the admin menu fails two release gates (Codex, `a558007d`)

F05 asked for the internal evidence page to leave the customer navigation. `a558007d` removed its two entries (`nav-config.tsx`, `admin/v2/sections.ts`) and left the page at `/admin/evidence`.

- `prod:gaps`: "persona page /admin/evidence is not referenced by any nav, link, push, or redirect" (P2).
- `check:admin-e2e-wiring`: "Top-level admin route /admin/evidence is not in admin navigation" (P1).

Both passed before this commit. The release gate allows no finding at any severity.

The handoff item asked for something the gates do not allow, and that is the lead's error, not Codex's. A page under `/admin` has to be in the admin navigation. Hiding the link also does not make the page internal: a district administrator can still open it by its address.

What to do. Put the two entries back, with the test that now asserts they are absent (`admin-rail-nav.test.tsx`) returned to what it checked before. F05 stays open and changes shape: the page leaves the customer console when it moves to the platform console, which is where the comment Codex removed said it was going. That move belongs with the D14 rebuild. Nothing else in `a558007d` changes.

### 4. One mobile test still pins the old action colour (Codex, `fd46e215`)

`apps/mobile/src/__tests__/screens/mobile-parent/components.test.tsx:99` expects `C.actionBg` to be `#6836AA`. The approved value is `#6331C8` (the commit body lists the change). CX2-1 says to update the tests that pin colour values in the same commit; this one was outside the checkout Codex ran. Change the expected value to `#6331C8`. Nothing else in that test fails.

### 5. The mobile Cloud Coach file fails the mobile design audit (Antigravity `a8899501`; the generator is Codex's)

`npm run audit:design` in `apps/mobile` reports 340 raw colour literals, all in `src/components/CloudCoachArt.tsx`. `mobile.yml` runs that audit as a blocking step. The file is generated by `packages/brand/scripts/cloud-coach-native.mjs`, which writes each drawing's SVG text, colours included, into a TypeScript string.

The audit says what it wants: a colour that is the artwork goes under `native.illustration` in `packages/design-tokens/tokens.json` and is used as `ART.<token>`.

What to do, in this order:

1. **Codex:** add the Cloud Coach palette to `native.illustration`, and change the generator so the native file takes its colours from `ART`. The web SVG files do not change.
2. **Antigravity:** regenerate `CloudCoachArt.tsx`, confirm it with `cmp`, and run `npm run audit:design` and `CloudCoachArt.test.tsx`.

Do not add the file to `HEX_EXEMPT_FILES` in the audit. That list holds the two theme files that define the colours; a file of artwork is the case `native.illustration` was made for.

## Findings that do not block

### AG2-8 and the mobile tier of the render matrix

AG2-8's walk test (`lesson-walk-sim.test.ts`, `285b9997`) loops over seven presentations, four registers and three devices and passes. The register and the presentation are labels in that loop: `walk()` takes neither, each presentation is a hand-written list of three or four steps, the lessons are not the contract fixture's, and no target is measured. It shows that those step lists can be completed; it does not measure a cell of the matrix.

The mobile tier therefore stays open in `scripts/ci/render-matrix/open-cells.json`, now as item **D13-R3** (Antigravity): a mobile runner that takes its lessons from `packages/lesson-shell/fixtures/generated-activity-contract.json`, applies the presentation and the register as inputs, and writes one result for each cell in the format `scripts/ci/render-matrix.mjs judge` reads. The component tests added with AG2-8 (`GeneratedScannedEquivalentsNative.test.tsx`) already read rendered sizes, which is the part the walk lacks.

The presentation adapter (`learnerPresentationAdapter.ts`) is not read by a screen yet; it waits for DV2-9. One thing to fix when it is wired: with no server value it turns `reducedChoices` into a choice load of 2. On the server an adult's "reduced choices" setting means 3 (`REDUCED_CHOICES_LOAD`), and a learner's own load can be 3 or 4, so the fallback would show fewer choices than the profile asks for.

### The choice height moved, and the matrix saw it

Between the lead's runs before and after the merge, a Studio choice went from 46.8 px to 49.8 px tall and its checkbox from 18.4 px to 20.7 px. Codex's token and stylesheet changes are between the two runs; the lead did not isolate which commit moved them. No cell changed state: both are still under the 64 px floor. The ledger's cause texts were updated to the new sizes.

### What the agents could not check, and the lead did

Codex's checkout held selected sources only, so the full typechecks and suites were not run there. They are in the table above: both typechecks are clean, and the suites and the release-gate audits found findings 2, 3 and 4. Antigravity's verification list did not include `audit:design`; it found finding 5.

## Later heads: what the second session ran after this file was written

The findings above are from the tree at `ac94ee19`. The third lead session checked the commits that came next and recorded findings 6 and 7 in `wave2-followup-2026-12-13.md`. This section holds only the runs that file does not have, so that the two read as one record. One new finding came from them: number 8, below, in Codex's newest samples.

### On `f7a2c682` (15 commits after `ac94ee19`)

| Check | Command | Result |
| --- | --- | --- |
| Release-gate audits | `node scripts/run-all-audits.mjs` | 67 gates, 61 pass. The same six fail as at `ac94ee19`: `learner:safety` and `audit:mutation` (finding 1), `prod:gaps` and `check:admin-e2e-wiring` (finding 3), and two that need helm or kustomize |
| The 43 static gates | each gate's own script | 41 pass; two cannot run here (Docker, helm) |
| Script self-tests | `node --test` over every file under `scripts/**/__tests__` | 3,808 tests. 6 fail before the policy pin, 5 after: the five are finding 1 |
| Lesson shell (D11-R6, and the part of D11-R7 that needs no database) | `pnpm --filter @aivo/lesson-shell test`; `tsc --noEmit` | 283 files, 21,961 pass; typecheck clean |
| Billing, the two files `81052482` touches | the service's runner on `j1-enterprise-sponsor-entitlements` and `sponsor-privacy-suppression` | 8 of 8; typecheck clean. The whole suite on a real database is in the other file |
| Web typecheck | `pnpm --filter @aivo/web exec tsc --noEmit` | Clean |
| Web admin suites | vitest on the admin folders, 37 files | 329 pass; 4 fail in the two safety-queue files of finding 2 |
| Codex's D14 samples | `contrast.py`, `check.py`, `interactions.py` in `design/samples/2026-12-admin/`; syntax of its 7 scripts | 41 colour pairs, 8 first-use states and 101 layouts, 24 interactions: all pass, and they are Codex's figures. The review of the samples is the third session's |

### On `d72935ec` (three Codex commits: `7f69dd57`, `fa633eb8`, `d72935ec`)

Samples and Codex's report only; no product code.

| Check | Command | Result |
| --- | --- | --- |
| D12 samples | `python d12/verify.py --export <dir>` | 12 of 12 combinations, 116 layouts, 1,861 controls, 8 printouts, 0 errors |
| Adaptive sample | `check.py`, `check-tutors.py`, `check-policy.py`, `contrast.py`, `check-contracts.mjs`, `check-repository.mjs` | All six exit 0 and leave the committed result files unchanged: 16 subject labels, 64 practice activities, 175 clips; 1,380 structured, 40 independent and 284 held cases; 2,556 views for contrast; 0 page errors and 0 requests off the page. `review.py` rebuilds the PDF and was not run |
| The 43 static gates | as above | 41 pass; two cannot run here. The rebuilt PDF is 4,658,902 bytes and passes the large-file gate; the logo gate passes |
| Rule 4 on the two changed check scripts | read the diffs | `d12/verify.py` only adds (rendered fills, gradients, shadows, destinations, focus order). `check-tutors.py` adds a subject-label check and an audit for a tutor's name in learner text, and changes one assertion: the Cloud Coach heading must be the subject, where it was the tutor's name and the subject. The owner's answer on subject names requires that change |

### On `7ee901be` (two more Codex commits: `f234be1d`, `7ee901be`), and finding 8

`f234be1d` adds the D12 samples for CX1-2 items 1, 2 and 10: `d12/index.html` (Today), `d12/home-ar.html`, `d12/lesson.html`, the check `d12/check-guide.py` and `d12/Aivo-One-Guide.pdf`, and links the three earlier D12 pages to them. `7ee901be` is the report. No product code.

| Check | Command | Result |
| --- | --- | --- |
| The new sample check | `python d12/check-guide.py` | 110 layouts at 320, 390, 834, 1112 and 1440 px; 0 page errors, 0 requests off the page |
| D12 samples | `python d12/verify.py --export <dir>` | 12 of 12 combinations, 116 layouts, 1,869 controls, 8 printouts, 0 errors |
| Large-file gate | `node scripts/ci/check-no-large-weights.mjs` | Pass. The two review PDFs are 3,098,632 and 1,391,894 bytes |
| **Official logo gate** | `node scripts/ci/check-official-logo.mjs` | **Fails, exit 1** |
| The 43 static gates | each gate's own script | 40 pass, 1 fails (the logo gate), two cannot run here |

### 8. Three new sample pages fail the official logo gate (Codex, `f234be1d`)

```
FAIL: official Aivo Learning logo (D11)
  - design/samples/2026-12-clean/d12/home-ar.html: the learner header holds text; the brand is the official image, never typed
  - design/samples/2026-12-clean/d12/index.html: the learner header holds text; the brand is the official image, never typed
  - design/samples/2026-12-clean/d12/lesson.html: the learner header holds text; the brand is the official image, never typed
```

The gate reads every sample under `design/samples` that has `<header id="learner-header">` and allows one thing inside that element: the official image (`scripts/ci/check-official-logo.mjs`, `checkEvidence`). Each of the three pages has exactly one image there, and it is the official one. What fails is the rest of the element: in `index.html` and `home-ar.html` it also wraps the navigation (Today, Subjects, Homework help, My work, Display), and in `lesson.html` the link back to Today and the Talk board and Calm corner buttons. No brand name is typed in any of them.

It is a step of `verify-static` (`.github/workflows/ci.yml`, "Official logo gate (D11)"), so the pull request cannot pass with it.

**Fix the lead will accept.** Build the three pages as `d12/subjects.html`, `d12/homework.html` and `d12/handwriting.html` are built: `<header id="learner-header">` holds the logo image and nothing else, and the navigation and buttons sit beside it inside the shell bar. Keep the focus order and the four destinations `check-guide.py` asserts, and re-run it and `verify.py`. The gate and its list of samples do not change. Add `node scripts/ci/check-official-logo.mjs` to the checks run before a sample with a learner header is pushed; Codex's list for this commit had the large-file gate and not this one.

### Codex's two claims about the learner Home, checked

Codex asked for three files outside its lane so it could correct colours on the learner Home (`report-codex-wave2.md`, "Learner colour review"). The lead's answer is in `lead-status.md`, "Notes for Wave 2 items". The claims hold:

- A gradient stripe at `apps/web/src/components/learner/home/MissionCard.tsx:205` and a gradient Play action at `apps/web/src/components/learner/LearnerHomeV2.tsx:797`.
- The classic shell class at `apps/web/src/lib/theme/learner-shell-theme.ts:6` is `bg-[radial-gradient(...),#F8F7FD]`. Compiled with the app's Tailwind (3.4.19) it becomes `background-color: radial-gradient(ellipse 90% 50% at 80% -5%,#EEE9FB 0%,transparent 55%),#F8F7FD`. A gradient is not a colour, so a browser drops the declaration. The same file is on `main`. The warm class compiles to `background-color: var(--canvas)`, which is valid. Not checked: what a learner on the classic preference sees behind the shell; that needs the page in a browser with a signed-in learner.
- The theme test asserts that the class string contains `#EEE9FB`, so it passes while the rule does nothing.

### Stored screenshots

Ten specs under `e2e/tests/ui/` compare 92 stored screenshots and run only with `E2E_VISUAL=1`. No workflow sets it. They were captured before the token values changed and have not been run since. They are not a gate and do not block the pull request.

## The fixes, checked (2026-12-14)

Codex's `d83a9549`, `0f3dd405`, `58c923c0`, `e76efe24`, `ee3fcd39`, `d9dc2e3f`, `808b294f`, `5d67e084` and `a36f44f5`, and Antigravity's `bdbd0cdf`. Run on `8a727c70` unless a row says otherwise. Docker, helm 3.16.4, kustomize 5.6.0 and kubeconform 0.6.7 run in the lead's container from this point, so no gate below was skipped.

| Finding or item | Fix | Check | Result |
| --- | --- | --- | --- |
| 1, the long dash | `bdbd0cdf` (Antigravity) | `pnpm learner:safety`; `pnpm audit:mutation`; the key in all ten locales; `StageScene.inkHonesty.test.tsx` | Pass; 16 of 16; no dash in any locale; 2 of 2. **Closed** |
| 2, callers of the rebuilt controls | `ee3fcd39` (Codex) | The six files, with the primitives, menu and Home tests: `vitest run` on 13 files; `pnpm turbo lint` | 234 of 234; lint 4 of 4 tasks, no `react/jsx-key` error. **Closed** |
| 2, rule 4 | the same | Read every changed assertion | Class-name checks became checks of the rendered attribute (`data-variant`, `data-tone`, `data-size`) or of the CSS rule that matches the mounted control, resolved to the token floor. None was deleted. The two safety queue controls may now move to a new row; each label stays on one line and each control keeps 44 px on both axes. A contrast check of the eight delivery states was added |
| 3, the evidence page | `0f3dd405` (Codex) | `pnpm prod:gaps`; `pnpm check:admin-e2e-wiring`; `admin-rail-nav.test.tsx` | Pass, 0 findings; pass; pass. **Closed.** F05 stays open until the page moves to the platform console (D14) |
| 4, the pinned mobile colour | `58c923c0` (Codex) | `npx jest src/__tests__/screens/mobile-parent/components.test.tsx` | 9 of 9. **Closed** |
| 5, the mobile Cloud Coach | `e76efe24` (Codex's half) | `@aivo/brand` and `@aivo/design-tokens` suites; the generator's output | 87 of 87 and 78 of 78; the output holds no hex literal and reads `ART` from the theme. **Still open:** the committed mobile file is the old one, so `npm run audit:design` still exits 1 |
| 5, what is left | Antigravity | On a scratch copy, the generator's output written over `apps/mobile/src/components/CloudCoachArt.tsx`, then `npm run audit:design`, `npx tsc --noEmit`, `CloudCoachArt.test.tsx`; the file restored afterwards | Audit passes, typecheck clean, 6 of 6. Regenerating and committing the file closes the finding |
| 8, the logo gate | `d83a9549` (Codex) | `node scripts/ci/check-official-logo.mjs` and its test | Pass: 9 samples embed the official file; 14 of 14. **Closed** |
| Learner Home colours | `d9dc2e3f` (Codex) | The five conditions in `lead-status.md`; the three test files; every colour variable the Home now uses is defined | All five met: colour only, no hex left in the three files, the theme test compiles both classes with the app's Tailwind and asserts `background-color: var(--canvas)`, both theme classes kept, one commit that names the six screenshots and regenerates none |
| D13-R1, control sizes | `808b294f` (Codex) | The render matrix in a browser, 1,472 cells (12.1 minutes); `GeneratedActions.access.test.tsx` | 0 target-size failures (1,388 before). Smallest control in a cell: 72 px in pre-K to grade 2 and 64 px elsewhere, on both renderers (44 px before). 21 of 21. The three D13-R1 ledger entries are removed; the judge reports 0 new, 88 open (dwell area, D13-R2), none stale |
| Font loaders, F22 | `5d67e084` (Codex) | `@aivo/design-tokens` suite; web typecheck | 78 of 78; clean |
| Raw colours | several | `check-raw-colours.mjs` and its test | 48 paths, clean; 2 of 2. Paths were only added |

| Whole-tree check | Result |
| --- | --- |
| `pnpm install --frozen-lockfile`; `pnpm turbo build --filter="./packages/*"` | Pass; 62 of 62 |
| The 43 static gates | 43 pass. The Docker build-context probe and the guardrail flag render ran for the first time here |
| Release-gate audits, `node scripts/run-all-audits.mjs` | 67 of 67 |
| `pnpm ci:k8s-validate` | Every deploy target renders and passes kubeconform |
| NetworkPolicy render, admin-svc chart render, rendered web environment, learner-surface flag flows | Pass, each |
| Web and platform admin typechecks; `pnpm turbo lint` | Clean; clean; 4 of 4 |
| `@aivo/admin-contracts` (Devin's `ac14fcca`) | 216 of 216. The review of the types is the third session's |
| The whole web suite, `pnpm --filter @aivo/web test` (20 minutes) | 1,309 files and 13,826 tests pass, none fail. 13 files and 48 tests did not run: 47 tests in the 13 database files (no database here; they run in the database certification job) and 1 that needs a live broker (`NATS_URL`). None of those files is changed on this branch, and no web test on this branch gains a skip |
| Mobile, on `4c4d2dc3`: `npm run test:components`; `npm test` | 410 of 410 suites, 4,516 tests (jest warns that one worker was slow to exit; no test fails); 1,606 of 1,606 |
| Platform admin suite, on `4c4d2dc3`: `pnpm --filter @aivo/platform-admin test` | 191 of 191 files, 1,723 tests |

The last three rows were run after the rest, once the earlier runs had finished. `4c4d2dc3` differs from the head above only in Antigravity's mobile fix and in documents. Not run by this session: the database suites (the third session's, for finding 6), anything in Actions, on staging or on a device.

**Finding 5, closed after the table above (`22fb0f2f`, Antigravity, on `473a95ab`).** `node packages/brand/scripts/cloud-coach-native.mjs | cmp - apps/mobile/src/components/CloudCoachArt.tsx`: identical. No hex literal in the file. `npm run audit:design`: exit 0. `npx tsc --noEmit` in `apps/mobile`: clean. `CloudCoachArt.test.tsx`: 7 of 7, with a new test that fails on a hex literal in the committed file. The whole mobile component suite was run afterwards and passes (the table above).

## On `f77e2874` (2026-12-14): D13-R2, the whole-tree gates, and finding 9

The head adds Antigravity's eye-gaze fix (`18679869`), Codex's shared dashboard parts with a gallery page (`ae58d7e1`, `8ba0c5b9`), and Devin's built sponsor rule (`b2d9a2a0`, `aba839d6`) and Option 1 routes (`5eb5c014` to `f89555c2`). This section is the second session's: D13-R2 and the gates that run on the whole tree. The reviews of Codex's and Devin's commits are the third session's and are not here.

| Check | Result |
| --- | --- |
| Render matrix in a browser, 1,472 cells (13.3 minutes), after `18679869` | 3 of 3 specs pass. 0 cells with a failure (88 before). In the 88 cells D13-R2 named, the smallest side of the area that starts a dwell is 72 px in pre-K to grade 2 and 64 px elsewhere (20.7 px before). The smallest control in a cell is unchanged: 72 px and 64 px |
| `node scripts/ci/render-matrix.mjs judge` | 0 new, 0 open, and the D13-R2 entry reported as matching nothing. Entry removed (`bfec5ee4`): judge exit 0, `validate` reports 1,472 web cells and 1 open entry, the matrix tests pass 37 of 37 |
| `GeneratedStudioChoiceDwell.test.tsx` (new) with `GeneratedActions.access`, `GeneratedWorkspace`, `ag5-assistive-input`, `CommunicationBoard.aac`, `StepActivity.studioOwner` and the gallery's own test | 7 files, 86 of 86 |
| Read of `18679869` | No existing test is changed. The choice control now owns its label; `GeneratedAccessControls` is the only place that supplies one, and the default keeps the old markup. Switch focus stays on the checkbox and the pointer area is the label |
| `pnpm install --frozen-lockfile`; `pnpm turbo build --filter="./packages/*"` | Pass; 62 of 62 |
| The 43 static gates | 43 pass |
| Web and platform admin typechecks; `pnpm turbo lint` | Clean; clean; 4 of 4 |
| `@aivo/admin-ui`; `@aivo/admin-contracts`; platform admin suite | 74 of 74 and a clean typecheck; 216 of 216; 191 of 191 files, 1,723 tests |
| Release-gate audits, `node scripts/run-all-audits.mjs` | 65 of 67 as pushed: `journeys:inventory` (3 P1) and `i18n:single-registry` (1 P1). 66 of 67 after the lead regenerated the inventory (`3c1517c3`) |

The whole web suite was run afterwards on `6749aab7`, the same code with the ledger and inventory changes (21 minutes): 1,311 files and 13,855 tests pass, none fail. 13 files and 48 tests did not run, the same as before: 47 tests in the 13 database files and 1 that needs a live broker. Not run by this session: the admin-svc and billing-svc suites, any database suite, the mobile suites (no mobile file changed), anything in Actions, on staging or on a device.

**The route inventory.** `ae58d7e1` adds the page `apps/web/src/app/design-system/admin-dashboards/page.tsx` and did not regenerate `docs/journey-inventory.json` and the two files under `docs/completion/`. The gate says what to do, and the lead did it: `pnpm journeys:inventory:write`, committed unedited. It adds one internal route and changes no control (407 to 408 web routes). From now on a commit that adds or removes a route carries that command's output.

### 9. A hand-written list of language names fails the locale registry gate (Codex, `ae58d7e1`)

```
locale single-registry: 1 finding(s), 1 blocking.
P1 apps/web/src/app/design-system/admin-dashboards/DashboardGallery.tsx — hand-rolled native-name map (Español, Français, Deutsch, Português…) — use LOCALE_NATIVE_NAMES from @aivo/i18n-contract
```

Lines 28 to 39 of the gallery page declare `names`, a map from ten locale codes to the language's own name. The platform keeps those names in one place, `LOCALE_NATIVE_NAMES` in `@aivo/i18n-contract`, and `scripts/check-locale-single-registry.mjs` fails on a second copy. It is one of the release-gate audits, which `ci.yml` runs as `pnpm release:gate`, so the pull request cannot pass with it.

**Fix the lead will accept.** Delete the map and read the names from `LOCALE_NATIVE_NAMES` (`@aivo/i18n-contract` is already a dependency of the web app). The check and its lists do not change. Before the push:

```bash
node scripts/check-locale-single-registry.mjs
```

and the gallery's own test, `src/app/design-system/admin-dashboards/__tests__/DashboardGallery.test.tsx`. `node scripts/run-all-audits.mjs` runs all 67 in about two minutes and is worth running before any push that adds a page.

**Finding 9 closed (2026-12-14, `ff22b44f`, checked on `cc6d649d`).** The map is deleted. The page reads each name from `LOCALE_NATIVE_NAMES` and takes the order from `SUPPORTED_LOCALES`, both from `@aivo/i18n-contract`. `node scripts/check-locale-single-registry.mjs` reports 0 findings, and the `i18n:single-registry` gate passes in `node scripts/run-all-audits.mjs`. The gallery test passes 16 of 16: one test is added, which pins the options to the registry's order and names, and no assertion is changed or removed.

On that head the 67 release-gate audits pass 66. The one that fails is not this finding: `i18n:call-sites` reports `apps/web/src/components/iep-canonical/LearnerOverviewCanonical.tsx:321`, which asks for the catalogue key `staffIep.author.edit.accommodations.appliedBadge`. Codex's `9d83d6bd` (D15 Phase 0) renamed that key to `confirmedBadge` in the ten catalogues and changed the caller in `StaffIepDraftSections.tsx`, not this one. It is passed to the lead session that reviews D15 Phase 0.
