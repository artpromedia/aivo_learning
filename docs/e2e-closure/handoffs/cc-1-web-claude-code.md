# CC-1 hand-over (web): the Homework Helper says what it cannot do, on web

Agent: Claude Code. Date: 2026-11-29.
Branch: `worktree-agent-a56c3c53f1e6118e8` (local worktree branch, not pushed). Base: `2afc47b2` (the CC-1 tutor-svc commit).
Finding: E2E-02. Owner decision D2, option A. Learner-journey decision LJ-D4.
Scope: `apps/web`, `apps/web/messages`, `e2e/homework-helper`, `e2e/journeys/journey-manifest.yaml`, this note and its screenshots. Nothing under `apps/mobile`, `services/**` or `infra/**` changed.

## Commits

| Commit | Subject |
| --- | --- |
| `ab65979e` | feat(web): CC-1 read homework capabilities and typed chat failures |
| `b109aeff` | feat(web): CC-1 homework helper availability copy in every locale |
| `d5561643` | feat(web): CC-1 lead with typed entry when photo reading is off |
| `6c330e9b` | feat(web): CC-1 homework chat says why it cannot answer and what to do |
| `c5e34cf4` | feat(web): CC-1 tell the parent what the Homework Helper cannot do |
| `d996324d` | test(e2e): CC-1 typed-entry and photo-unavailable homework journeys |
| `8884d1e7` | fix(web): CC-1 say photo reading is off right now, not "not available yet" |
| (this note) | docs(e2e-closure): CC-1 web hand-over and screenshots |

## What changed, and where it is reachable

### 1. API layer

- New `apps/web/src/lib/api/homework-help.ts`, re-exported from `apps/web/src/lib/api/index.ts`:
  - `getHomeworkCapabilities(learnerId)`: `GET /api/bff/tutor/api/tutors/homework/capabilities?learnerId=`. Returns `ocr`, `ocrReason`, `typedEntry`, `helperChat` (`state`, `reason`, `nextStep`, `servedBy`) and `pdf`. An unknown `ocr` reads as `unavailable`. A missing or unreadable `helperChat` reads as `null` (not known), never as available.
  - `listParentHomework(parentId)`: `GET /api/bff/tutor/api/tutors/homework/parent/:parentId`. Each child carries `helper` (`photoReading`, `photoReadingReason`, `helperChat`), or `null` when an older tutor-svc sends none.
  - `homeworkChatFailureOf(error)`: reads `unavailable.nextStep` and the reviewed `cue` from a `sendHomeworkMessage` error.
- No transport change was needed. Verified: `viaServiceWrite` (`apps/web/src/lib/api/wire/transport.ts`) already keeps a non-2xx service body on `error.details` (code `SVC_503`), and the BFF route `apps/web/src/app/api/bff/[svc]/[...path]/route.ts` relays the upstream body unchanged. A network failure or timeout has no typed block and reads as `try_again`.
- The types are copied from `services/tutor-svc/src/lib/homework-contracts.ts`, because `apps/web` does not depend on `@aivo/tutor-svc` and adding the dependency would change the lockfile.

### 2. Intake (`/learner/homework`, `HomeworkIntakeClient.tsx`)

- Reads `getHomeworkCapabilities(learnerId)`. Camera and gallery are offered, and their hidden file inputs rendered, only on a clear `ocr: "available"`.
- While the read loads, or when it fails or says `unavailable`: no camera or gallery option and no `input[capture]` in the page; "Type it in" (and voice, where eligible) comes first; "Upload a PDF" stays; one line (`data-testid="hw-photo-unavailable"`) says "Photo reading is off right now. Type your homework, or upload a PDF that has text." The line is not shown while the read is still loading. A profile without the typed path (non-verbal) keeps PDF and the subject chips with its own line.
- "Retake the photo" on later screens returns to the capture screen when there is no camera to open.

### 3. Chat (`/learner/homework/[assignmentId]`, `HomeworkSessionClient.tsx`, `HomeworkWorkspace.tsx`, `HomeworkChatPanel.tsx`)

- `chatError` is now `HomeworkChatFailure | null` (`nextStep`, `cue`), read from the 503 body. The panel prop also accepts `true` (an untyped failure, treated as `try_again`), which keeps `HomeworkChatPanel.fx09.test.tsx` unchanged.
- Recovery region `homework-chat-recovery` carries `data-next-step`. The reviewed cue shows as `homework-chat-cue` when the server sent one.
  - `try_again`: "Help can't answer right now ..." with "Try again" (`homework-chat-retry`) and "Keep working".
  - `ask_grown_up`: "Chat help needs a grown-up's OK. A parent or guardian can allow AI help in Privacy settings. You can keep working on the steps." "Keep working" only.
  - `keep_working`: "Chat help isn't available right now. You can keep working through the steps, and your work is still here." "Keep working" only.
- Up front: `HomeworkSessionClient` reads capabilities and passes `helperChat` to the workspace. When it is `unavailable` with `ask_grown_up` or `keep_working`, the open panel shows the same line in `homework-chat-availability` (with `data-next-step`) before the learner types. The composer stays enabled, so a stale capability read cannot block a turn that would now succeed. A `try_again` or unknown state adds nothing up front.

### 4. Parent (`/parent/learners/[learnerId]/homework`)

- Verified: no web or mobile code read `GET /api/tutors/homework/parent/:parentId` before this change.
- Smallest truthful surface: the existing parent homework tab now renders `ParentHomeworkHelperStatus` (`apps/web/src/components/parent/ParentHomeworkHelperStatus.tsx`) under its intro note. It calls `listParentHomework(parentId)` and, for this child, lists only what is off:
  - photo reading off: "Photo reading is off for now. {name} can type homework or upload a PDF that has text."
  - `ask_grown_up`: "Homework chat needs your permission. Turn on partner AI for {name} in Privacy & data." with a link "Open Privacy & data" to `/parent/privacy/consent?learnerId=<id>`, the page that renders `AiProcessingConsentControl` (the `third_party_ai` permission, labelled "Allow partner AI").
  - `keep_working`: "Homework chat isn't available right now. {name} can still work through the steps."
  - `try_again` (for example `capability_check_failed`): "We couldn't check homework chat just now. Try again later."
  - The read failed: "We couldn't check what the Homework Helper can do right now." Nothing is shown when everything works or the service sends no helper block.
- `ParentLearnerProvider` now exposes the `parentId` it already receives from `ParentShell` (`user.id`), through a non-throwing `useParentId()`.

### 5. Copy

- Eleven keys in every web catalog under `apps/web/messages` (ten files: ar, de, en, es, fr, hi, ja, ko, pt, zh): `learner.lesson.homework.photoUnavailableLine`, `photoUnavailableLineNoTyping`; `homeworkHelper.session.helpAskGrownUp`, `helpKeepWorking`; `parent.learnerProfile.homework.helperTitle`, `helperPhotoOff`, `helperChatNeedsPermission`, `helperChatPrivacyLink`, `helperChatOff`, `helperChatUnchecked`, `helperStatusUnavailable`.
- Keys were added only; no existing key was reordered or rewritten. Each file was checked to round-trip byte for byte through `JSON.stringify(..., 2)` before writing.
- The brief counted 11 locale files. `apps/web/messages` holds 10 locale catalogs plus a `messages/access/` directory (sign-in copy); none of these keys belong there.
- All nine translations are mine, written to match each catalog's existing terms ("Privacy & data", "Allow partner AI", each locale's name for the Homework Helper, learner tone versus parent tone). They are machine-authored and not reviewed by a native speaker; they pass the repo's ICU and glossary gate. No locale fell back to English.
- The first wording, "Photo reading isn't available yet", is refused by `scripts/check-no-coming-soon.mjs` as a promise of future function. It now says "Photo reading is off right now" (commit `8884d1e7`).

## Tests and checks run locally (real output)

All from `apps/web` unless stated. Node 22, vitest 2.1.9.

```text
$ pnpm --filter @aivo/web typecheck
> tsc --noEmit
typecheck exit=0

$ npx vitest run src/lib/api/homework-help.test.ts src/lib/api/homework-reply.test.ts \
    src/components/learner/homework/HomeworkChatPanel.fx09.test.tsx \
    src/components/learner/homework/HomeworkWorkspace.test.tsx \
    src/components/learner/homework-capture/HomeworkCapture.test.tsx \
    "src/app/parent/learners/[learnerId]/__tests__/homework-helper-status.test.tsx" \
    src/lib/api/api-path-hygiene.test.ts
 Test Files  7 passed (7)
      Tests  131 passed (131)

$ npx vitest run src/components/learner/homework-capture/HomeworkCapture.test.tsx   (after the copy fix)
 Test Files  1 passed (1)
      Tests  37 passed (37)

$ npx vitest run <the 30 test files that import ParentLearnerContext or ParentLearnerProvider>
 Test Files  30 passed (30)
      Tests  306 passed (306)

$ pnpm --filter @aivo/web i18n:check -- --strict
✓ i18n check: 0 issue(s) across 9 locale(s).

$ node scripts/i18n-audit.mjs --quiet          (repo root)
[PASS] i18n audit: 0 findings (P0=0 P1=0 P2=0 P3=0) · backlog: 0 missing, 0 empty, 0 EN-identical, 0 EN-seeded server maps

$ node scripts/i18n/ui-term-consistency.mjs    (repo root)
ui term consistency: 2 finding(s), 2 accepted, 0 unexpected, 0 stale baseline entries

$ node scripts/check-i18n-call-sites.mjs       (repo root)
i18n call sites: scanned 1328 file(s); 0 defect(s)

$ node scripts/check-language-surface-copy.mjs (repo root)
language-surface copy: 0 finding(s), 0 blocking, 0 baselined.

$ node scripts/check-no-coming-soon.mjs        (repo root, after 8884d1e7)
PASS: total=0 P0=0 P1=0 P2=0 P3=0

$ node scripts/check-package-copy-keys.mjs; node scripts/check-public-claims.mjs; node scripts/check-ux-parity.mjs; node scripts/check-learner-safety.mjs
package copy keys: scanned 24 file(s); 0 finding(s)
PASS — 0 findings (P0:0 P1:0 P2:0 P3:0)
PASS: ux-parity (no P0/P1 findings)
PASS: total=0 P0=0 P1=0 P2=0 P3=0

$ node scripts/ci/check-design-system.mjs      (repo root)
✓ design-system checks passed (...)

$ npm run -s lint:api-no-fabricated-success
✓ check-api-no-fabricated-success: PASS — 164 write call sites, 0 new fabricated-success fallbacks (0 ratcheted legacy entries)

$ npx eslint <the ten touched web source and test files>
✖ 10 problems (0 errors, 10 warnings)
```

The ten eslint warnings are `react-hooks/exhaustive-deps` on effects and callbacks in `HomeworkIntakeClient.tsx` and `HomeworkWorkspace.tsx` that this change did not edit (inferred from their line positions; not compared against the base commit).

`i18n-audit.mjs` rewrites `docs/i18n/platform-i18n-matrix.json` when it runs. The file was already stale at the base commit (it counted 28365 keys; the catalogs held 28586 before this change), so I restored it and did not commit it.

### Journey manifest

```text
$ node scripts/ci/check-journey-manifest.mjs   (repo root)
::error::journey homework-typed-entry-guided: evidence.androidMaestroFlow path does not exist on disk: apps/mobile/.maestro/flows/homework-typed-entry-guided.yaml
::error::journey homework-typed-entry-guided: evidence.iosMaestroFlow path does not exist on disk: apps/mobile/.maestro/flows/homework-typed-entry-guided.yaml
::error::journey homework-photo-unavailable-typed-entry: evidence.androidMaestroFlow path does not exist on disk: apps/mobile/.maestro/flows/homework-photo-unavailable-typed-entry.yaml
::error::journey homework-photo-unavailable-typed-entry: evidence.iosMaestroFlow path does not exist on disk: apps/mobile/.maestro/flows/homework-photo-unavailable-typed-entry.yaml
FAIL: 4 journey-contract violation(s) in e2e/journeys/journey-manifest.yaml.
```

It fails only because those two Maestro flows do not exist in this worktree; another agent is writing them in a different worktree, and I did not create them. To show nothing else is wrong, I ran the validator's own `validateManifest` with only those four paths swapped for an existing flow: `swapped 4 Maestro paths; journeys 42; errors 0`. `node --test scripts/__tests__/check-journey-manifest.test.mjs`: 13 pass, 1 fail, the failure being "the real e2e/journeys/journey-manifest.yaml passes against the real repo", for the same four paths. Both pass once the two flows land.

Both journeys are P0 on web, Android and iOS. If the mobile flows carry a `deeplink` tag, the iOS simulator lane excludes them (manifest header); the iOS entries would then need `device-lab:` debt, as other deeplink journeys record.

## Written, not run (for the lead, on the staging candidate)

Specs: `e2e/homework-helper/typed-entry-guided.spec.ts`, `e2e/homework-helper/photo-unavailable-typed-entry.spec.ts`, helpers in `e2e/homework-helper/fixtures.ts`, config `e2e/homework-helper/playwright.config.ts`. Verified locally only that they typecheck against `@playwright/test` 1.61.1 (`tsc` exit 0) and that Playwright lists them (`Total: 2 tests in 2 files`). Neither has run against any server.

```bash
cd e2e
E2E_BASE_URL=https://staging.aivolearning.com \
E2E_HOMEWORK_LEARNER_ID=<synthetic learner, hosted window open, guardian third_party_ai consent> \
E2E_HOMEWORK_LEARNER_STORAGE_STATE=<that learner's storage state> \
E2E_HOMEWORK_PARENT_STORAGE_STATE=<that learner's parent's storage state> \
E2E_HOMEWORK_NO_PHOTO_LEARNER_STORAGE_STATE=<storage state of a synthetic learner whose tenant has no photo reading> \
npx playwright test --config homework-helper/playwright.config.ts
```

Optional: `E2E_HOMEWORK_TYPED_PROBLEM` and `E2E_HOMEWORK_TYPED_ANSWER` (defaults: a fractions word problem and `5/8`). Both specs refuse any host other than `staging.aivolearning.com` or loopback. The typed journey cancels the assignment it created.

## UI evidence

Screenshots at 375 px and 1280 px in `docs/e2e-closure/handoffs/cc-1-screens/web/`:

| File stem | State |
| --- | --- |
| `intake-photo-unavailable` | Intake with `ocr: "unavailable"`: typed first, PDF kept, no camera or gallery, one line |
| `chat-try-again` | Chat recovery, `try_again`, cue, "Try again" and "Keep working" |
| `chat-ask-grown-up` | Chat recovery, `ask_grown_up`, cue, "Keep working" only |
| `chat-keep-working` | Chat recovery, `keep_working`, cue, "Keep working" only |
| `chat-up-front-ask-grown-up` | Chat panel before any turn, capabilities say `ask_grown_up` |
| `parent-helper-status` | Parent block: photo reading off, chat needs permission with the Privacy & data link |

How they were made: each component was rendered in jsdom under the real next-intl provider and the English catalog with a stubbed api module, its markup written to static HTML, styled with CSS compiled by the app's own Tailwind config from `@aivo/design-tokens/tokens.css`, `globals.css` and `approved-frontend.css`, and opened in the pre-installed Playwright Chromium (`/opt/pw-browsers/chromium_headless_shell-1243`, no `playwright install`). They are not screenshots of the running app: there is no app shell, no learner or parent navigation, and fonts fall back to the system serif because `next/font` is not loaded.

Accessibility: `@axe-core/playwright` 4.12.1 with tags wcag2a, wcag2aa, wcag21a, wcag21aa (colour contrast included) on every file at both widths: 0 violations in all 12 runs, and no horizontal scroll at 375 px. The parent page test also runs `axe-core` over the rendered status block in jsdom (colour contrast off, as the repo's jsdom axe tests do): 0 violations.

## Open questions

1. Web typed homework does not reach the Homework Helper chat. Verified: the intake's typed box (`HomeworkIntakeClient` `detect()`) calls `lessonShellHomeworkIntake` and opens `/learner/stage/<tutor>?mode=homework&intakeId=...`, whose chat is the agentic tutor turn (`api.tutorTurn`, `ChatDrawer`), not tutor-svc `/homework/session/:id/message`. On web the Helper chat, and so the E2E-02 states above, are reached only from uploaded assignments (PDF, or photo where reading works). The contract says typed homework "goes through the same tutor (upload with `textInput`)"; mobile and the unmounted `HomeworkHelperClient.tsx` do that, the mounted web intake does not. The typed journey therefore creates its Helper assignment with `upload` + `textInput` from the learner's page. Decide whether web typed entry should create a Helper assignment, and whether `/api/brain/{learnerId}/turn` needs the same D2 availability states.
2. The up-front chat note leaves the composer enabled. If the owner prefers to disable sending while capabilities say `ask_grown_up` or `keep_working`, that is a one-line change in `HomeworkChatPanel.tsx`; the cost is that a stale read could block a turn that would succeed.
3. The recovery line for `ask_grown_up` says "Privacy settings"; the parent page is titled "Privacy & data". The parent block uses the page's exact name.
4. On the photo-unavailable intake the typed box sits below the subject chips; "Type it in" focuses and scrolls to it. Moving the box above the chips when photos are off would be a layout change I did not make.
5. The nine translations need native review when the TMS pass runs.
6. A learner who reaches the review screen after a PDF upload still sees "Retake the photo"; it now returns to the capture screen. Its label was not changed.
