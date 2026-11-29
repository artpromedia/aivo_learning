# CC-1 hand-over (web): the Homework Helper says what it cannot do, on web

Agent: Claude Code. Date: 2026-11-29.
Branch: `worktree-agent-a56c3c53f1e6118e8` (local worktree branch, not pushed). Base: `2afc47b2` (the CC-1 tutor-svc commit).
Findings: E2E-02, and HW-06 (follow-up below). Owner decision D2, option A. Learner-journey decision LJ-D4.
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
| `4ca80fe8` | docs(e2e-closure): CC-1 web hand-over and screenshots |
| `db2f6be4` | feat(web): CC-1 typed homework opens a Homework Helper assignment |
| `cb46335d` | test(e2e): CC-1 typed journeys follow the real intake navigation |
| (follow-up note) | docs(e2e-closure): CC-1 web follow-up for typed homework |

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
  - `ask_grown_up`: "Chat help needs a grown-up's OK. A parent or guardian can allow AI help in Privacy & data. You can keep working on the steps." "Keep working" only. (Changed from "Privacy settings" in the follow-up, to match the parent page title.)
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

The typed journey was simplified in the follow-up (see below): it now types at the intake and follows the real navigation. Specs: `e2e/homework-helper/typed-entry-guided.spec.ts`, `e2e/homework-helper/photo-unavailable-typed-entry.spec.ts`, helpers in `e2e/homework-helper/fixtures.ts`, config `e2e/homework-helper/playwright.config.ts`. Verified locally only that they typecheck against `@playwright/test` 1.61.1 (`tsc` exit 0) and that Playwright lists them (`Total: 2 tests in 2 files`). Neither has run against any server.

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
| `intake-typed-send-failed` | Follow-up: a typed send that failed; the words stay in the box, "Try again" |
| `chat-try-again` | Chat recovery, `try_again`, cue, "Try again" and "Keep working" |
| `chat-ask-grown-up` | Chat recovery, `ask_grown_up`, cue, "Keep working" only |
| `chat-keep-working` | Chat recovery, `keep_working`, cue, "Keep working" only |
| `chat-up-front-ask-grown-up` | Chat panel before any turn, capabilities say `ask_grown_up` |
| `parent-helper-status` | Parent block: photo reading off, chat needs permission with the Privacy & data link |

How they were made: each component was rendered in jsdom under the real next-intl provider and the English catalog with a stubbed api module, its markup written to static HTML, styled with CSS compiled by the app's own Tailwind config from `@aivo/design-tokens/tokens.css`, `globals.css` and `approved-frontend.css`, and opened in the pre-installed Playwright Chromium (`/opt/pw-browsers/chromium_headless_shell-1243`, no `playwright install`). They are not screenshots of the running app: there is no app shell, no learner or parent navigation, and fonts fall back to the system serif because `next/font` is not loaded.

Accessibility: `@axe-core/playwright` 4.12.1 with tags wcag2a, wcag2aa, wcag21a, wcag21aa (colour contrast included) on every file at both widths: 0 violations in all 12 runs (14 runs after the follow-up, again 0), and no horizontal scroll at 375 px. The parent page test also runs `axe-core` over the rendered status block in jsdom (colour contrast off, as the repo's jsdom axe tests do): 0 violations.

## Open questions and UI notes

Status after the coordinator's answers (2026-11-29):

1. Web typed homework and the Homework Helper: decided (HW-06, WS5 hand-over Codex item 2) and done in the follow-up below.
2. The composer stays enabled under the up-front chat note (coordinator's answer).
3. The learner `ask_grown_up` line now says "Privacy & data", the parent page title, in every catalog (done in `db2f6be4`).
4. Open UI note, left as is by decision: on the photo-unavailable intake the typed box sits below the subject chips; "Type it in" focuses and scrolls to it.
5. Open UI note, left as is by decision: after a PDF upload the review screen still says "Retake the photo"; it returns to the capture screen when there is no camera.
6. The translations need native review when the TMS pass runs.

## Follow-up: typed homework goes to the Homework Helper (HW-06)

### What changed

- `HomeworkIntakeClient.tsx` (`/learner/homework`): the typed box, and voice (which fills the same box), call `api.uploadHomework(learnerId, { textInput, confirmationContract: "homework-confirmation/1" }, { idempotencyKey })`, which is `POST /api/bff/tutor/api/tutors/homework/upload`. This reuses what the unmounted `HomeworkHelperClient.tsx` did (`uploadHomework` with `textInput`, then `router.push` to the assignment); no second intake is mounted.
- On success it opens `/learner/homework/[assignmentId]`, the place an uploaded page opens, carrying the typed questions' identities in `confirmedItems` as the photo path does after its review. tutor-svc confirms a typed source by authorship (`services/tutor-svc/src/lib/homework-work.ts`, basis `typed_source`), so no review step is needed. If the server ever reports an unconfirmed item, the learner gets the existing review screen. An `adaptation.state: "unadapted"` assignment opens like any other.
- Honest states. A failed send (any error, including a network failure or timeout) shows `hw-typed-error` (`data-reason="send"`): "That didn't send. Your words are still here, so you can try again." with "Try again", which resends the same body with the same Idempotency-Key. Words with no question in them (`status: "FAILED"` or zero problems) show `data-reason="no_question"`: "I couldn't find a question in that. Check the words, then send it again." with no blind retry. The words stay in the box in both cases. A subscription lock still opens the existing lock card, and a discovery hold the existing hold screen.
- Subject chips still start the tutor's homework shell through the lesson-shell intake, from the subject alone. They no longer send typed words. The lesson-shell homework mode stays reachable from the chips and from the subject-corrected upload review; typed intake no longer goes there. The "Fix my question" echo card is now reachable only if the lesson-shell intake returns task text, which chips do not send.
- Five keys in all ten catalogs (`learner.lesson.homework.typedSend`, `typedSending`, `typedSendError`, `typedNoQuestion`, `typedRetry`; `typedRetry` reuses each catalog's existing "Try again"), and the `ask_grown_up` line change above.
- Journeys: `typed-entry-guided.spec.ts` now types at the intake and follows the real navigation (upload with `textInput`, then session start) instead of creating the assignment through the API. `photo-unavailable-typed-entry.spec.ts` ends by opening the typed assignment and cancels it. Manifest `backendWrites` follow. Both are still written, not run.

### Verified while doing this

- Mobile's typed entry also goes through the lesson-shell intake today (`apps/mobile/src/screens/Homework.tsx`, `lessonShellHomeworkIntake`, around line 442); its `uploadHomework` call is the photo path only. The brief said web should do "as mobile does"; mobile does not yet. Not changed here (no `apps/mobile` changes).
- Brain chat in the lesson shell (`ChatDrawer.tsx`, `api.tutorTurn`, `/api/brain/{learnerId}/turn`): it shows no typed unavailable state from `homework-help-availability/1`. A failed turn is classified only as `plan_updated`, `curated_mode` or `temporary_outage`; every other failure reads as `temporary_outage`, with "Try asking again". That is a retry even where retrying cannot help, and those three lines are hard-coded English. Left as is, as asked.

### Local output (2026-11-29)

```text
$ pnpm --filter @aivo/web typecheck
> tsc --noEmit
web typecheck exit=0

$ npx vitest run src/components/learner/homework-capture/HomeworkTypedEntry.test.tsx \
    src/components/learner/homework-capture/HomeworkCapture.test.tsx \
    src/lib/api/homework-help.test.ts src/lib/api/homework-reply.test.ts \
    src/components/learner/homework/HomeworkChatPanel.fx09.test.tsx \
    src/components/learner/homework/HomeworkWorkspace.test.tsx \
    "src/app/parent/learners/[learnerId]/__tests__/homework-helper-status.test.tsx" \
    src/lib/api/api-path-hygiene.test.ts
 ✓ src/components/learner/homework-capture/HomeworkTypedEntry.test.tsx (7 tests)
 ✓ src/app/parent/learners/[learnerId]/__tests__/homework-helper-status.test.tsx (5 tests)
 ✓ src/components/learner/homework/HomeworkWorkspace.test.tsx (60 tests)
 ✓ src/components/learner/homework/HomeworkChatPanel.fx09.test.tsx (10 tests)
 ✓ src/components/learner/homework-capture/HomeworkCapture.test.tsx (39 tests)
 ✓ src/lib/api/homework-reply.test.ts (9 tests)
 ✓ src/lib/api/homework-help.test.ts (6 tests)
 ✓ src/lib/api/api-path-hygiene.test.ts (4 tests)
 Test Files  8 passed (8)
      Tests  140 passed (140)

$ pnpm --filter @aivo/web i18n:check -- --strict
✓ i18n check: 0 issue(s) across 9 locale(s).

$ node scripts/i18n-audit.mjs --quiet
[PASS] i18n audit: 0 findings (P0=0 P1=0 P2=0 P3=0) · backlog: 0 missing, 0 empty, 0 EN-identical, 0 EN-seeded server maps
$ node scripts/i18n/ui-term-consistency.mjs
ui term consistency: 2 finding(s), 2 accepted, 0 unexpected, 0 stale baseline entries
$ node scripts/check-i18n-call-sites.mjs
i18n call sites: scanned 1329 file(s); 0 defect(s)
$ node scripts/check-language-surface-copy.mjs
language-surface copy: 0 finding(s), 0 blocking, 0 baselined.
$ node scripts/check-no-coming-soon.mjs
PASS: total=0 P0=0 P1=0 P2=0 P3=0
$ node scripts/check-package-copy-keys.mjs
package copy keys: scanned 24 file(s); 0 finding(s)
$ node scripts/check-public-claims.mjs
PASS — 0 findings (P0:0 P1:0 P2:0 P3:0)
$ node scripts/check-ux-parity.mjs
PASS: ux-parity (no P0/P1 findings)
$ node scripts/check-learner-safety.mjs
PASS: total=0 P0=0 P1=0 P2=0 P3=0
$ node scripts/ci/check-design-system.mjs
✓ design-system checks passed (tokens single-sourced, identity authenticated, type/radius scales enforced, no tutor emoji avatars, no role-home emoji icons)
$ npm run -s lint:api-no-fabricated-success
✓ check-api-no-fabricated-success: PASS — 164 write call sites, 0 new fabricated-success fallbacks (0 ratcheted legacy entries)
$ npx eslint HomeworkIntakeClient.tsx HomeworkTypedEntry.test.tsx HomeworkCapture.test.tsx
✖ 8 problems (0 errors, 8 warnings)

$ node scripts/ci/check-journey-manifest.mjs
FAIL: 4 journey-contract violation(s) in e2e/journeys/journey-manifest.yaml.
  (the same four missing Maestro paths as above, and nothing else;
   with only those paths swapped: "swapped 4 Maestro paths; journeys 42; errors 0")

e2e specs: tsc exit 0; playwright --list: Total: 2 tests in 2 files (not run)
```

The eight eslint warnings are `react-hooks/exhaustive-deps` on effects in `HomeworkIntakeClient.tsx` that the follow-up did not edit (inferred from their positions).

`HomeworkTypedEntry.test.tsx` renders the real intake under the real next-intl provider with the real api transport against a stubbed `fetch`. It checks:
- typed words post to the upload route with `textInput`, the confirmation contract and an `hw-typed-` Idempotency-Key, never call the lesson-shell intake, and navigate to `/learner/homework/hw-typed-1` with the confirmed item;
- an unadapted assignment opens;
- a 503 keeps the words and the retry resends the same body and key, then navigates;
- a network failure gives the same retryable message;
- words with no question keep the words and offer no retry;
- a chip sends `{ learnerId, subject }` only;
- camera and gallery are unchanged.

In `HomeworkCapture.test.tsx` the two lesson-shell typed echo tests became typed-upload tests (HW-06 navigation; a 732-character question is sent whole), two failure tests were added, and HWI-02 now drives its confirmation-failure case from a chip.
