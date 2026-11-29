# CC-1 hand-over, mobile client half: the Homework Helper fails honestly on mobile

Agent: Claude Code. Date: 2026-11-29.
Branch: `worktree-agent-a7ddeab43e0473939` (a local worktree branch; not pushed).
Base: `2afc47b2` (`feat(tutor-svc): CC-1 say why the Homework Helper cannot answer and what to do next`), which carries the server half of CC-1.
Finding: E2E-02. Decision D2, option A, and LJ-D4. No device or simulator was available: nothing here ran on one.

## Commits

| Commit | Subject |
| --- | --- |
| `42990476` | feat(mobile): offer homework photos only when tutor-svc can read them [skip ci] |
| `576cad80` | feat(mobile): say what a learner can do when homework chat cannot answer [skip ci] |
| `bf80ddb4` | feat(mobile): tell the parent what the Homework Helper cannot do for a child [skip ci] |
| `3ccdc4b6` | test(mobile): Maestro variants of homework-open-session-start for CC-1 [skip ci] |
| (this file) | docs(e2e-closure): CC-1 mobile hand-over [skip ci] |

Every subject ends with `[skip ci]` (finding N-05). Nothing under `apps/web`, `services`, `infra` or `e2e/journeys` changed.

## What changed, and where a user reaches it

### 1. API layer: `apps/mobile/src/lib/homeworkHelper.ts`

- `getHomeworkCapabilities(learnerId)`: `GET /api/bff/tutor/api/tutors/homework/capabilities?learnerId=` through the shared transport (`@/lib/api/wire/transport` `viaService`). The adapter accepts only a `homework-capabilities/1` body. `photoReading` is true only for `ocr: "available"`. `useHomeworkCapabilities` returns `loading`, `unknown` (the read failed or the body was not recognised) or `ready`.
- `homeworkChatFailure(error)`: reads the 503 `homework_chat_unavailable` body. The transport already kept the whole error body on `error.details` (`viaServiceWrite`, `apps/web/src/lib/api/wire/transport.ts`), so no transport change was needed. It returns `nextStep` and the reviewed `cue` (or `helper.cue`). Without a typed `unavailable` block it returns `try_again` and no cue.
- `getParentHomeworkHelpers(parentId)`: `GET /api/bff/tutor/api/tutors/homework/parent/:parentId`, adapted to `children[].helper`.
- Types come from tutor-svc's own contract file as a type-only import (`@aivo/tutor-svc/homework-contracts`, aliased in `apps/mobile/tsconfig.json` and `apps/mobile/babel.config.js`). Nothing from the service enters the bundle; the import is erased.

Reached from items 2, 3 and 4 below. Tested through those screens, with only `fetch` stubbed.

### 2. Intake: `apps/mobile/src/screens/Homework.tsx`

How a learner gets there: learner home, Homework (route `/learner/homework`, deep link `aivo://learner/homework`).

- Camera (`homework-opt-photo`) and gallery (`homework-opt-gallery`) are offered only when the capabilities read says `ocr: "available"`. While the read loads, and after it fails, neither is offered.
- After the read, without photo reading: one line, `homework-photo-unavailable`: "Photos can't be read right now. Type your homework, or upload a PDF that has text." The typed field moves up under it, its option card is not repeated, the file control reads "Upload a PDF" and the picker asks for `application/pdf` only. "Retake" on the review and OCR-error screens opens the PDF picker instead of the camera.
- The typed send button has `testID="homework-typed-send"`, an accessibility label and a disabled state.

### 3. Session and chat: `apps/mobile/src/screens/HomeworkSession.tsx`, `apps/mobile/src/components/homeworkJourney.tsx`

How a learner gets there: Homework, then an assignment (route `/learner/homework/[assignmentId]`, deep link `aivo://learner/homework/<id>`), then "Ask" (`homework-ask`) or "Help" (`homework-help`).

A failed helper turn shows the recovery card `homework-chat-recovery` with one of:

| Next step | testID of the line | What it says | Controls |
| --- | --- | --- | --- |
| `try_again`, or no typed block | `homework-chat-unavailable-try-again` | the existing "Help can't answer right now. Your question is back in the box, and your work on this page is still here." | Try again (`homework-chat-retry`), Keep working (`homework-chat-keep-working`) |
| `ask_grown_up` | `homework-chat-unavailable-ask-grown-up` | "Chat help needs a grown-up to say yes first. A parent or guardian can allow AI help in Privacy settings." | Keep working only |
| `keep_working` | `homework-chat-unavailable-keep-working` | "Chat help is off right now. You can keep working through the steps." | Keep working only |

The reviewed cue, when the 503 carries one, shows under the line as "Try this next" (`homework-chat-unavailable-cue`). The question goes back into the composer in every case.

Up front: when `capabilities.helperChat` is `unavailable` with `ask_grown_up` or `keep_working`, the workspace shows `homework-helper-chat-notice` above Help and Ask, and the chat sheet shows `homework-chat-notice`, before any turn. `try_again` up front (which includes `capability_check_failed`) shows nothing until a turn fails.

For Maestro, the chat composer has `testID="homework-chat-input"`, a tutor reply bubble `homework-chat-reply` and a learner bubble `homework-chat-question`.

### 4. Parent: `apps/mobile/src/components/HomeworkHelperStatus.tsx` on `apps/mobile/src/screens/LearnerDetail.tsx`

Verified before building: no mobile parent screen read `GET /api/tutors/homework/parent/:parentId`. `ParentHome` reads only `listHomework` for an open count; `HomeworkOversightReview` reads one assignment's oversight; the Homework tab of `LearnerDetail` (`HomeworkHistory`) reads `listHomework` and `listLessonRuns`.

The smallest truthful surface is a card at the top of that Homework tab, for the parent role only. How a parent gets there: parent home, a child, the Homework tab (route `/parent/learners/[learnerId]/homework`).

| State | testID | Text |
| --- | --- | --- |
| always, unless everything is on | `learner-detail-helper-typed-on` | "{name} can always type homework." |
| photo reading off | `learner-detail-helper-photo-off` | "Photo reading is off right now. {name} can type homework or upload a PDF that has text." |
| chat needs consent | `learner-detail-helper-chat-needs-permission` and `learner-detail-helper-open-privacy` | "Chat help needs your permission. In Privacy, choose "Allow partner AI" for {name}." The button opens the Privacy screen, where `privacy-ai-allow-<learnerId>` grants it. |
| chat off for now | `learner-detail-helper-chat-off` | "Chat help is off for now. {name} can still work through the steps." |
| chat had a problem, or the block is unreadable | `learner-detail-helper-chat-try-again` | "Chat help had a problem just now. It may work if {name} tries again." |
| all on | `learner-detail-helper-all-on` | "Typed homework, photo reading and chat help are on for {name}." |
| read failed, or this child is not in the list | `learner-detail-helper-load-failed`, retry `learner-detail-helper-retry` | "We couldn't check Homework Helper for {name} right now." |

### 5. Copy

New keys live in the mobile catalog overlay, `apps/mobile/src/messages/<locale>.json`, under `homeworkHelperAvailability` (`intake.*`, `chat.*`, `parent.*`): 16 keys, in all ten locales. No key was added to `apps/web/messages`, and the mobile screens need none there. The English is mine; the other nine locales are my translations and need a translator's review. Learner copy has no reason codes or engineering terms. "Allow partner AI" in the parent line is the exact label of the Privacy control in each locale (`parent.privacy.aiProcessingAllow`).

Every new control has `accessibilityRole="button"` and visible text. The new lines have no `numberOfLines` and allow font scaling (asserted in the tests), so they wrap under large text. A visual check at large text sizes on a device was not done.

### 6. Maestro flows (written, not run)

- `apps/mobile/.maestro/flows/homework-typed-entry-guided.yaml`
- `apps/mobile/.maestro/flows/homework-photo-unavailable-typed-entry.yaml`

Both use `aivo://` links (tag `custom-scheme`), so one file serves Android and the iOS simulator; no `-scheme` twin is needed. Both sign in through `helpers/learner-sign-in.yaml` (they act as the learner, so `helpers/learner-session.yaml` does not apply) and type through `helpers/replace-multiline-text.yaml` (both fields are controlled multiline inputs). No PIN or credential is in either file.

Scheduling: both write learner alpha's homework state, so they are mapped to the `learner-work` journey group. That unit is full: with them in it, the planner refuses the nightly (`[billing+entry-check+learner-work+onboarding] main 7320 s, lease window 8590 s` against a 7800 s window, 15 tests of `e2e-plan.test.ts` failed). I added a tag, `unscheduled` (`UNSCHEDULED_TAGS` in `apps/mobile/scripts/e2e-plan.mjs`, mirrored in `maestro-fixture-manifest.mjs`), which every planned lane excludes on both platforms, and tagged both flows with it. Composed timing bounds are declared in `e2e-timing-baseline.mjs` for the day they get a lane. This is a CI planning change; please review it as such.

## Tests run here, with their real output

All from `apps/mobile` unless noted. Node 22.23.5.

Before any change: `npx tsc --noEmit` exit 0 with no output; `npm test` 1537 tests, 1537 pass; the homework, LearnerDetail and Privacy jest suites 12 suites, 116 tests, all pass.

```text
$ npx tsc --noEmit
(no output, exit 0)

$ npx jest --config jest.config.cjs -w 2 --silent src/__tests__/components/homework \
    src/__tests__/screens/mobile-learner-auth-a/Homework src/__tests__/screens/mobile-parent/LearnerDetail \
    src/__tests__/screens/mobile-parent/Privacy src/__tests__/screens/mobile-parent/HomeworkHelperStatus
Test Suites: 15 passed, 15 total
Tests:       134 passed, 134 total

$ npx jest --config jest.config.cjs -w 2 --silent src/__tests__/components/lessonShellHostWiring \
    src/__tests__/components/adaptive-approvals-entry src/__tests__/components/signed-in-adult-invitation \
    src/__tests__/components/learning-experience src/__tests__/screens/tutor-stage-resize src/__tests__/App-shell
Test Suites: 6 passed, 6 total
Tests:       75 passed, 75 total

$ npm test
# tests 1538
# pass 1538
# fail 0

$ node --experimental-strip-types --test src/__tests__/e2e-plan.test.ts
# tests 61
# pass 61
# fail 0

$ node --experimental-strip-types --test src/__tests__/e2e-plan.test.ts src/__tests__/e2e-coverage.test.ts \
    src/__tests__/e2e-journey-groups.test.ts src/__tests__/e2e-timing-baseline.test.ts \
    src/__tests__/e2e-flow-contracts.test.ts src/__tests__/e2e-exclusive-gate.test.ts \
    src/__tests__/learner-session-reuse.test.ts
# tests 138
# pass 138
# fail 0

$ node scripts/e2e-journey-coverage.mjs
journey coverage OK: 17 journeys flow-mapped, 9 documented exceptions

$ npm run audit:e2e
✓ Maestro flows consistent with the app: 244 asserted string(s) matched the English catalog, 102 pattern assertion(s) not machine-checkable, no hardcoded credentials, app ids aligned, auth-door policy holds.
Maestro transport tags OK.

$ npm run audit:copy
✓ no hardcoded user-visible copy in apps/mobile

$ npm run audit:design
✓ every adult surface uses the adult typeface
✓ no raw colour literals

$ npm run lint:store-copy
lint:store-copy PASS (84 checks)

$ npx eslint <the touched source and test files>
✖ 4 problems (0 errors, 4 warnings)   # all four are react-hooks/exhaustive-deps warnings on lines this work did not change

(repository root)
$ node scripts/check-i18n-call-sites.mjs --quiet
i18n call sites: scanned 1329 file(s); 0 defect(s)
$ node scripts/check-no-coming-soon.mjs
PASS: total=0 P0=0 P1=0 P2=0 P3=0
$ node scripts/check-public-claims.mjs
PASS — 0 findings (P0:0 P1:0 P2:0 P3:0)
$ node scripts/ci/check-journey-manifest.mjs
OK: 40 journeys validated (revision r2026-11-01.1, fixtureRevision r2026-11-14.2).
```

Both Maestro files parse as two YAML documents (`python3 yaml.safe_load_all`). The Maestro binary is not installed here, so no Maestro syntax check ran.

New tests, and what each proves through the screen:

- `src/__tests__/components/homework-photo-unavailable.test.tsx` (5 tests): the real `Homework` screen, real hook, real transport, `fetch` stubbed with tutor-svc's capabilities body. `ocr: "unavailable"` hides camera and gallery, shows the line, keeps typed entry working through the intake and restricts the picker to PDF; while loading nothing is offered or claimed; a 404 (a BFF that does not forward the route) and an unrecognised body both hide photo capture; `ocr: "available"` shows both controls.
- `src/__tests__/components/homework-chat-unavailable.test.tsx` (6 tests): the real `HomeworkSession` and the real `api.sendHomeworkMessage`, `fetch` stubbed with the 503 bodies from `services/tutor-svc/tests/cc1-homework-help-unavailable.test.ts`. ask_grown_up and keep_working show their line and the cue with no retry; try_again's retry resends the same question and shows the reply; a 500 without the block behaves as try_again with no cue; `helperChat` up front shows the notice for ask_grown_up and keep_working, and nothing for try_again. A mutation check (forcing every failure to try_again) failed 2 of the 6; it was reverted.
- `src/__tests__/screens/mobile-parent/HomeworkHelperStatus.test.tsx` (5 tests): the real component, hook and transport with the parent list body: each state, the Privacy button, the failed read and its retry.
- `src/__tests__/screens/mobile-parent/LearnerDetail.test.tsx` (2 new tests): the parent's Homework tab renders the card and its Privacy button navigates to `privacy`; the teacher's tab does not render it.
- `src/__tests__/e2e-plan.test.ts` (1 new test): `unscheduled` flows drop from every suite on both platforms.
- `src/__tests__/components/homework-upload-correction-flow.test.tsx`: its flows start from a photo, so it now mocks the capabilities hook as photo-reading-available.

## Written, not run: for the lead

Maestro, on the candidate build, Android emulator and iOS simulator, with the staging secrets:

```bash
MAESTRO_LEARNER_PIN=… node scripts/ci/run-maestro-with-secure-pin.mjs --require-pin -- \
  maestro test apps/mobile/.maestro/flows/homework-typed-entry-guided.yaml \
  -e MAESTRO_PARENT_EMAIL=… -e MAESTRO_PARENT_PASSWORD=… \
  -e MAESTRO_LEARNER_NAME=… -e MAESTRO_ASSIGNMENT_ID=…

MAESTRO_LEARNER_PIN=… node scripts/ci/run-maestro-with-secure-pin.mjs --require-pin -- \
  maestro test apps/mobile/.maestro/flows/homework-photo-unavailable-typed-entry.yaml \
  -e MAESTRO_PARENT_EMAIL=… -e MAESTRO_PARENT_PASSWORD=… -e MAESTRO_LEARNER_NAME=…
```

Preconditions: `homework.ready` converged with its default problems (the typed flow checks that no reply states 19, the result of "12 + 7 = ?"); typed homework chat servable for learner alpha's tenant (for the typed flow); photo reading unavailable (for the photo flow; inferred to be true on staging, where `values-staging-math-recognizer-svc.yaml` sets `AIVO_HANDWRITING_PROVIDER: "none"` and `aivo-vision` OCR is disabled); learner alpha on a profile with a typed path.

Screenshots at 375 px and desktop width, and a screen-reader pass, were not taken: there is no device here.

## Open questions and things not done

1. **The BFF does not forward the two new reads.** `apps/web/src/lib/services/bff-allowlist.ts` has no `GET /api/tutors/homework/capabilities` and no `GET /api/tutors/homework/parent/:param` in the `tutor` list. The mobile app reaches tutor-svc only through that proxy, so today both reads get 404. The intake then hides photo capture (fail closed, as LJ-D4 asks), the session shows no up-front notice, and the parent card shows "We couldn't check". The 503 chat path is not affected (`POST .../session/:param/message` is allowlisted). I may not edit `apps/web`; the web lane should add, in the `tutor` block:
   `{ method: "GET", pattern: "/api/tutors/homework/capabilities" }` and `{ method: "GET", pattern: "/api/tutors/homework/parent/:param" }`. Until then the photo flow passes for the wrong reason (a failed read, not `ocr: "unavailable"`), and the parent card cannot show its states on staging.
2. **Mobile typed intake does not reach the tutor-svc session.** The intake's typed field posts to the lesson-shell intake and opens the tutor stage in homework mode, not `POST /api/tutors/homework/upload` with `textInput` (WS5 Codex item 2, not done). The typed Maestro variant therefore opens the `homework.ready` assignment, which is itself typed homework (`originalFileType text/plain`), and the photo variant covers typing on the intake. Moving typed intake onto the tutor-svc upload is a product change for the web and mobile lane.
3. **The mobile session does not render `homework-step-plan/1`.** It shows its own three studio phases (`homework-studio-phase-model|guided|attempt`), which the typed flow treats as the step plan. Rendering `stepPlan` from the server, with "Why?" and "Another way" (WS5 Codex item 3), is not done.
4. **Answer withholding is checked by content.** The withheld-answer card appears only when tutor-svc reports `answerWithholding` `rewrite` or `block`, which depends on the model's reply. The flow therefore asserts that no reply states 19 and that no solution reveal shows. If the fixture's problems change, update that assertion.
5. **Scheduling the flows.** Removing `unscheduled` needs the learner-work unit split or another shard; that is a lead decision. The flows are not tagged `deeplink` or `release-critical` for the same reason.
6. **Non-verbal learners.** That presentation profile has no typed path. With photo reading off they get the PDF control and the subject chips, but the photo line still says "Type your homework". A profile-specific line needs one more key in ten locales.
7. **Translations.** The nine non-English strings are mine and unreviewed.
8. **Pre-existing, seen in passing:** rendering the intake with the real catalogs in jest throws on `learner.lesson.homework.domain.writing` (its chip label probes a missing key), so the intake tests mock the translator. Not changed here.
9. **Counting.** tutor-svc counts every unanswered turn (`homework_chat_unavailable_total`). The mobile client does not count a failed capabilities read; it is visible (photo capture hidden, the parent card says it could not check) but not counted client-side.
