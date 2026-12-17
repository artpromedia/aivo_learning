# D15 web handoff for #611

Started from `claude/611-switch-on` at `93ebd191d05a14d7125e4112de428ee3dac4ff19`. The last code and test commit on `codex/611-one-product` is `468a33531e5451253a421142ad9b409e62ecf7e9`. The report commit follows it. During verification the lead branch advanced to `6429ff7d`. Its changes shared no paths with this work. Results below compare against the requested branch at checkout, before the later learner commits.

The starting branch already calls **all five** readers. For example, see `(auth)/welcome/page.tsx`, `(marketing)/layout.tsx`, `parent/layout.tsx`, `teacher/layout.tsx`, `therapist/layout.tsx` and `assessment/[learnerId]/page.tsx` under `apps/web/src/app`. The zero-caller finding in `evidence/switch-blockers.md` predates this branch. I followed the area numbers in D15 and filled gaps where the new shell still led to an old screen. Area 1 shares the enclosing area's choice. It has no flag of its own.

## What changed

These slices are complete for local review. The wider D15 programme remains partial. Paths below start at `apps/web/src/` except for the ratchet ledger.

### 1 · Shared patterns · ca1612c9

- `components/adult-workspace/patterns/WorkspaceTable.tsx` gives the native table and its keyboard-scrollable region a shared name.
- `components/adult-workspace/patterns/WorkspaceTable.module.css` moves the switched teacher table styles from `components/teacher/ClassworkTable.module.css` and shares the filter, caption and focus styles.
- `components/teacher/RosterTable.tsx` uses the table for the authorized roster.
- `app/teacher/gradebook/page.tsx` uses it for grade rows under the existing educator choice.
- `app/teacher/__tests__/classwork-choice.test.tsx` checks that both paths keep their data and only the rebuilt tables gain the new captioned regions.

### 3 · Family · 3569d7ed and 468a3353

- `app/parent/layout.tsx` passes the family choice it already resolves after parent admission.
- `components/parent/FamilyChoice.tsx` carries that choice to descendants, defaulting to the existing view.
- `app/parent/learners/[learnerId]/layout.tsx` supplies the granted learner and saved placement to the header after the same access checks.
- `app/parent/learners/[learnerId]/FamilyProfileHeader.tsx` shows known status, age and grade without a streak. The switched PIN link keeps the learner ID and omits the name, so the gate uses its localized fallback greeting.
- `app/parent/learners/[learnerId]/FamilyProfileHeader.module.css` lays out the identity and profile actions at narrow widths and in RTL.
- `app/parent/learners/[learnerId]/progress/page.tsx` selects the profile progress view by the family choice and keys it to the route learner.
- `components/parent/views/FamilyProgress.tsx` reuses subject evidence and support levels, preserving the detail read, retry, grade detail and parent actions without substituting a sibling's name.
- `components/parent/views/FamilyProgress.module.css` styles the nested heading levels.
- `app/parent/learners/[learnerId]/__tests__/family-profile.test.tsx` covers the two shells, denied and missing learners, placement, profile identity and reads.

### 4 · Educator · 6b6ba372, a0031e46, 1f566c11 and cacf2667

Both choices come from the existing therapist layout. The pages keep their original reads, authorization and note handlers.

- `app/therapist/caseload/page.tsx` passes the same scoped rows and selection to the new view after loading, refusal and failure checks.
- `app/therapist/caseload/CaseloadWorkspace.tsx` searches, filters and sorts those rows locally. Only accepted rows link to the existing adaptive-care record.
- `app/therapist/caseload/caseload.module.css` adapts rows, labels and actions to the available width.
- `app/therapist/caseload/__tests__/caseload-choice.test.tsx` covers both choices, scope, missing values, retry, context, selection and locales.
- `app/therapist/sessions/page.tsx` selects the log for successful reads and reuses the note dialog with a labelled field and localized times.
- `app/therapist/sessions/SessionLog.tsx` shows the scheduled date, time and zone. A date in the past makes no claim about delivery.
- `app/therapist/sessions/SessionLog.module.css` sizes the log and keeps action words together in each locale.
- `app/therapist/sessions/__tests__/sessions-choice.test.tsx` checks both choices, scoped requests, unavailable learners, times and draft or final note actions.

### 5 · IEP and assessments · 00fb6e46

- `app/family/[learnerId]/iep/page.tsx` reads the IEP choice after the existing guardian check and canonical cutover.
- `app/parent/learners/[learnerId]/iep/page.tsx` reads the same choice after sign-in and the reverse cutover redirect.
- `components/family-iep/home/PlanSections.tsx` links to existing sections within the selected plan without remounting a pending decision.
- `components/family-iep/home/PlanReading.module.css` styles the reader, focus targets and narrow signature rows.
- `components/iep-canonical/FamilyIepWorkspace.tsx` supplies the reader locale and main landmark while retaining private family tools.
- `components/iep-canonical/FamilyIepCanonical.tsx` uses catalogue headings, dates, navigation and reading columns with the same family projection and decision binding.
- `components/iep/parent/ParentIepReview.tsx` gives the legacy plan its own section links and keeps text sizing and guardian-only signing.
- `app/family/__tests__/plan-reading.test.tsx` exercises both data sources, both presentations, admission, redirects, refused reads, consent, signatures and links in all ten catalogues.
- `scripts/adult-surface-copy-ratchet.json` records the tool-measured reduction in hard-coded strings for iep-canonical from 320 to 313. No limit went up.

## Local verification

Off means the normal environment. For on, I sourced `set -a; . scripts/ci/switch-on/switches-on.env; set +a` in a test subshell at the repo root. I did not change any flag default. The new tests also exercise both choices explicitly, independent of the surrounding environment.

### Full web suite

From `apps/web`, `pnpm exec vitest run --minWorkers=1 --maxWorkers=2`, except for the first base run at three workers. All runs used the repository config and timeouts. The reported skips come from the existing suite. This branch adds 51 tests across five files.

| Tree | Switches | Files passed / failed / skipped | Tests passed | Failed | Skipped |
| --- | --- | --- | ---: | ---: | ---: |
| 93ebd191 | off | 1,394 / 1 / 13 | 15,449 | 1 | 48 |
| 93ebd191 | on | 1,395 / 0 / 13 | 15,450 | 0 | 48 |
| Branch | off | 1,399 / 0 / 13 | 15,501 | 0 | 48 |
| Branch | on | 1,399 / 0 / 13 | 15,501 | 0 | 48 |

On the untouched base, the off run failed the code-grid assertion in `src/components/learner/lesson-shell/d01-learning-probe-verify4-pending-alert.test.tsx:272`. Running that file in isolation on the same base with one worker passed 5/5. It also passed in both full branch runs. I made no change to that flow or its timing.

### Focused web runs, in order within each area

From `apps/web`, `pnpm exec vitest run <files> --minWorkers=1 --maxWorkers=1`. Selectors below omit the common `.test.tsx` suffix. Counts are individual tests. The first failing checks ran against the original presentation before each change.

| Area and selection | Environment | Passed | Failed | Observation |
| --- | --- | ---: | ---: | --- |
| 1 classwork-choice | off | 6 | 0 | Original tests |
| 1 classwork-choice | off | 7 | 1 | New caption check failed |
| 1 classwork-choice | off | 8 | 0 | With shared table |
| 1 classwork-choice, WorkspaceParts | off | 14 | 0 | After CSS move |
| 3 family-profile | off | 2 | 6 | Original header and progress |
| 3 family-profile | off | 2 | 7 | Added sibling case |
| 3 family-profile, family-progress, layout-placement, layout-canonical-placement | off | 60 | 1 | First implementation added an identity read and failed O30 |
| 3 family-profile | off | 4 | 6 | Restored original sources and exercised the parent layout |
| 3 previous four suites plus family-workspace | off | 104 | 0 | Reused the layout choice, no extra profile header read |
| 3 same five | on | 104 | 0 | Includes O30 |
| 4 caseload-choice | off | 6 | 14 | Original list |
| 4 caseload-choice | off | 20 | 0 | With scoped table |
| 4 caseload-choice, s3-read-states, educator-shell | off | 69 | 0 | Shell and read states |
| 4 caseload-choice | on | 20 | 0 | Scoped table |
| 4 sessions-choice | off | 3 | 2 | Original session list |
| 4 sessions-choice, session-note-request-id | off | 0 | 0 | Wrong working directory, exited before discovery |
| 4 same two | off | 8 | 0 | Log, saves and request IDs |
| 5 plan-reading | off | 0 | 14 | Included unsupported mock matcher |
| 5 plan-reading | off | 0 | 14 | Corrected matcher to check exact calls and arguments before product edits |
| 5 plan-reading | off | 14 | 0 | Both pages |
| 5 plan-reading, ParentIepReview, family-gaps, family-iep-canonical-binding, family-consent-binding, workspace-cutover | on | 60 | 0 | Both data sources |

The final combined selection was `classwork-choice.test.tsx family-profile.test.tsx caseload-choice.test.tsx sessions-choice.test.tsx plan-reading.test.tsx`. After switching the session test to the shipped catalogue loader, off passed 57 and failed 0. On passed 56 and failed 1. The old progress screen mounts the stamp before the grade strip starts its read. The test now waits for the rendered math grade row and still checks the stamp and exact read count and ID. On then passed 57/57 and off passed 57/57. No timeout or retry budget changed.

### Build and checks

- Node 22.22.1, pnpm 10.26.1. `pnpm install --frozen-lockfile` and `pnpm turbo build --filter="./packages/*" --concurrency=4` succeeded, 62 of 62 build tasks. The clean base worktree used the offline frozen install and the same built workspace packages.
- `pnpm exec eslint` under `apps/web` on caseload (3 files), family (7) and all changed TSX (24) returned no diagnostics.
- `node scripts/ci/check-design-ratchets.mjs` passed (1,045 focus utilities across 57 folders and 4,421 raw colours across 70). `node scripts/check-language-surface-copy.mjs` initially flagged one stale count. `--update-ratchet` and the read-only check both passed with zero failures.
- `NODE_OPTIONS=--max-old-space-size=9216 pnpm --filter ./apps/web run typecheck` initially returned one error in the session test. Raw JSON includes non-message metadata. Using the app's `loadCatalog` resolved it. The next run passed with zero errors. The final typecheck after the grade-row assertion also passed with zero errors.
- ESLint on the two revised test files separately passed with no diagnostics. `git diff --check` passed.
- `node scripts/run-all-audits.mjs` initially passed 66/67 gates. Kustomize was missing, so two comparisons lacked a rendered deployment. After adding checksum-verified Kustomize 5.6.0 beside Helm 3.16.2 in scratch, `node scripts/ci/check-network-policy-render.mjs` passed with zero findings. The full repeat passed all 67 gates with zero failures.

### Local layout checks

These were detached fixtures with synthetic data, mocked session and reads, real CSS modules, tokens and fonts. Chromium ran offline. They cover profile progress, caseload, sessions and the two IEP views. They do not exercise a signed-in browser or full application shell.

- Scratch `vitest run --config vitest.config.mts --maxWorkers=1 --minWorkers=1 --no-cache` rendered fixtures. Profile and caseload passed 4/4, plans 2/2. Base launcher collected 0 with a wrong path, then passed 6/6. Refresh passed 4 and failed 2 with a shared fixture mock. Isolating the fixtures passed 2/2 for profile. Sessions passed 2/2 each on base, branch and after CSS. The final plan render passed 2/2.
- `node check.cjs` measured 390, 834, 1112 and 1440 px in English and Arabic. Initial batches covered 32 profile/caseload and 32 plan captures, 32 base captures, 8 base session captures, 16 branch session captures and 64 refreshed captures. One preview and 16 session recaptures checked the Arabic label fix. `node wrapping.cjs` initially found 2/8 cramped plan layouts. After fixing the signature and report rows, 8/8 passed and 32 plan captures were refreshed.
- `python3 check.py` compared 40/40 off-state PNGs byte for byte with base on both comparisons. All 40 enabled layouts fit the viewport with controls at least 44 by 44 px. Off retained small controls in 32/40 and one narrow Arabic caseload clipping issue.
- The remaining eight catalogues (de, es, fr, hi, ja, ko, pt, zh) passed 32/32 scratch render tests. `node locales/check.cjs` found no page overflow or clipping in 160/160 enabled layouts and all 1,824 controls met the target. Text ranges found 5 broken preparation labels in de, es, fr and pt at 390 px and pt at 834 px. I let the session action column size to whole words. The refreshed session fixtures passed 8/8 and 2/2. `node locales/recheck.cjs sessions after` then passed all 40 session layouts and 80 control measurements. The word test excludes normal character wrapping in ja, ko and zh. A final 16 session captures and a third comparison confirmed 40/40 off-state matches.

## Remaining gaps and requests for the lead

- Review these commits independently of B6.7 and D7. If they miss the integration window, the learner release can proceed separately. Please update the old zero-caller finding when reconciling the switch evidence.
- Existing assessment entry points and staff IEP pages already use the IEP reader. I left their flows, access and public pages, branding, documents, mobile, learner switches and all deployment settings alone. No new permissions, service contracts, routes, migrations or runtime dependencies.
- I did not create a six-tab cross-role record or infer a shared grant. The current roster has no snapshot time and supplies the next appointment as display text. I did not infer its zone, prescribed minutes, delivery or make-ups. The session log uses the existing scheduling and note records.
- Choices 18–27 keep today's decisions, legal text, signatures, notices and support vocabulary. Existing English-only status and private-tool copy remains in places. Translation completeness still needs review.
- No live sign-in, end-to-end service requests, mobile or deployment verification. No PR, Actions, staging or production activity. The lead owns integration and live checks.

## Expected integration behaviour

With switches off, the existing pages and permissions should remain unchanged. With switches on, expect named teacher tables, a streak-free family profile showing the selected learner's subject evidence, a scoped caseload with record links for accepted learners, a dated session log, and section links on the plan selected by tenant cutover. A sibling's data, another context's learner, a second identity read for the header, a changed signature or consent target, or the wrong IEP source would indicate a regression.
