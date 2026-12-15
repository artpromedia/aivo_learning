# Store release: shared brief (D19)

For Codex, Devin, Antigravity and the lead. Read this, then your own prompt in this folder. `../SHARED-BRIEF.md` still applies in full. D1 (the visual system), D9 (web-only promotions), D10 and D12 (the Cloud Coach), D11 (the official logo) and D15 (one product) apply to everything here.

## 1. What the owner asked

On 2026-12-14 the owner sent a screenshot of `android-e2e (shard 5)` in the Mobile E2E exact-release run after staging (run 49390751469) and asked:

- how to fix Android shards 1 and 5;
- for prompts that make sure the run is fixed, passes, and the app can be released to the App Store and Google Play;
- for prompts that produce new store images in the one-product design.

The diagnosis is `../evidence/mobile-e2e-49390751469.md`.

## 2. What is wrong today

1. **Android shard 1:** `teacher-curriculum-web-handoff` fails. After Chrome's first-run screen, one Back press leaves the Custom Tab open. The flow then waits for the app's `source-view` while Chrome is still in front. This is a test cause. The product behaved correctly.
2. **Android shard 5, failure:** `language-family-parent` failed twice in the same way after about 3 minutes and was labelled "infrastructure". The log holds no reason, because the failure digest reads only the newest Maestro folder. The cause is in the run's artifacts, which this review could not download.
3. **Android shard 5, budget:** three first-attempt failures cost about 580 s of retries, so the last three flows did not run. The runner rightly counts them as failures.
4. **Certification:** because of those five flows, certification is incomplete (64 of 69 Android flows). iOS shards 1, 3, 4 and 5 passed. iOS shard 2 and `device-turn` were still running at 23:55 UTC.
5. **Release blocked:** with certification incomplete, `mobile-release.yml` refuses any store release for `7eaba0228`. The D9 waiver keeps web promotions possible until the first green exact-release run, and never after 2027-01-10.
6. **Stale checklist:** the store checklist marks 22 console items `PENDING-OPERATOR`, yet a production store release succeeded on 2026-10-24. The checklist has not been reconciled with what the consoles hold.
7. **The store images do not match the product:**
   - they use the pre-D1 forest and cream palette with Manrope, Fredoka and Nunito;
   - they are drawn mockups, not the app;
   - their lead caption says "14 AI tutors", which D15 answer 14 asks to reword.

## 3. The target

1. **A green run.** One exact-release Mobile E2E run on `main` passes every required flow on Android and iOS: both certification manifests complete, no flow not executed and no retry hiding a product failure.
2. **Readable failures.** When a flow fails, the job log says which step failed and shows that flow's last screen, whatever its place in the shard.
3. **A store release from that SHA.** `mobile-release.yml` with `release_sha` set to the certified SHA passes its certification gate. It goes to the internal tracks first, then production after the owner approves in the `mobile-production` environment. It writes the release evidence that `deploy-production.yml` reads.
4. **Store images in the one-product design.** Every screenshot is a real capture of that build, run against fixture data and framed in the D1 style:
   - Inter, page `#F9F8FE`, ink `#28233F` and one violet accent;
   - the official logo files and the approved Cloud Coach;
   - every caption backed by a current claims registry record.

## 4. Rules for this work

- **No weaker tests.** Do not remove, skip or loosen a test, an assertion, a gate, a lease or the run budget. Do not raise a per-flow cap or add a retry to get green. A flow that is slow is made faster or moved, not given more time.
- **Fix the test or the product, whichever is wrong, and say which.** `teacher-curriculum-web-handoff` is a test fix. `language-family-parent` is unknown until someone reads its artifacts: do not change it before then.
- **No test-only behaviour in the product.** Store captures use fixture data and the product's normal screens. Nothing in a screenshot exists only for the screenshot.
- **Captions only claim what ships.** Each caption maps to a claims registry record that is current and lists `app_store` or `play_store` as a surface. It names only features in that build (App Store guideline 2.3).
  - Focus stays out of this release: no caption, price or screenshot.
  - No medical or diagnostic claims.
  - The listing stays mixed audience, not the Kids Category, unless the owner decides otherwise.
- **Real branding only.** Use the official logo files and the approved Cloud Coach artwork (D11, D10). Never type, redraw or generate the logo, the Cloud Coach or any child.
  - **Generated imagery:** none in screenshots. A generated background or illustration in a frame needs the owner's approval of that image (D19 choice 5).
- **Children in images.** Learner names and data in captures are fixture names only. The children's photos the owner owns (`apps/web/public/gate3`, D15 answer 17) do not appear in screenshots. Their use elsewhere is D19 choice 4.
- **Roles.** Agents push only to `integration/platform-redteam-2026-12-13`. Only the lead opens pull requests, starts workflows or touches staging. Only the owner merges to `main`, approves `mobile-production`, and uploads to or submits in the store consoles.
- **The checklist.** Never mark a `PENDING-OPERATOR` item done without the owner's confirmation or a console record.

## 5. Who does what

- **Lead (Claude Code):**
  - reads the run artifacts and owns the workflow changes;
  - rebalances the shards and opens the pull request into `main`;
  - with the owner's word, starts the next exact-release run, the store-capture run and the release.
- **Antigravity:**
  - fixes the two failing flows and the slow text helper, and investigates the first-attempt failures;
  - builds the store-capture flows;
  - checks contrast, legibility and right-to-left layout in the images.
- **Devin:**
  - adds the canonical-state check to the fixture lease preflight;
  - builds the deterministic store fixture data, refused in production;
  - checks each caption against the claims registry and the build.
- **Codex (design lead):**
  - designs the store frames, captions and feature graphic in the D1 style;
  - updates `apps/mobile/store/` and `export-store-assets.mjs` to frame real captures;
  - checks the stores' current required sizes.

## 6. Items

### 6.1 Make the run green (M1 to M8)

| Item | Owner | What | Done when |
|---|---|---|---|
| M1 | Antigravity | `teacher-curriculum-web-handoff`: leave the Custom Tab with its "Close tab" control (shown in the run's digest), not `pressKey: Back`, then wait for `source-view`. Keep every assertion. If the control is not found, fall back to a bounded loop of Back presses that stops when `source-view` is visible. | Passes 5 local runs in a row on an API 36 emulator, with Chrome's first-run screen both fresh and already dismissed. |
| M2 | Lead reads, then Antigravity or Devin | `language-family-parent` on Android. The lead downloads `maestro-android-shard5-1` and `maestro-android-debug-shard5-7eaba0228…` from run 49390751469 and writes the failing step, the screen and the logcat into the evidence file. If the screen is a layout or scroll fault: Antigravity. If the screen shows the family language domain in a non-canonical state: Devin. | The cause is written down with its evidence, and the fix passes 5 local runs plus the next exact-release run. |
| M3 | Lead | The failure digest and command trail (`mobile-e2e.yml:2562`, `:4480`) cover every failed flow, not only the newest Maestro folder. The runner's `[Failed]` line prints the JUnit failure text. | A failed flow that is not the shard's last shows its failing step and last screen in the job log (tested with a fixture run). |
| M4 | Lead | `classifyAttempt` logs why it chose `infrastructure` (no JUnit, or which signature matched). Two attempts that fail at the same step with the same message are reported as a repeated failure, not as infrastructure. | Unit tests in `run-maestro-flows` cover both cases. |
| M5 | Lead | Rebalance the Android shards from measured times: this run and the last three exact-release runs into `e2e-timing-baseline.json`, then let the planner place flows. Each shard must keep room for one retry of its longest flow. If no balance gives that, propose a sixth Android shard to the owner, with its runner cost. | The plan shows every shard's estimate plus one retry under its budget. |
| M6 | Antigravity | First-attempt failures of `login-teacher` (201 s) and `clerk-email-wrong-code` (172 s) in shard 5, from the same artifact. | The cause is written down. A fix lands, or the reason it is infrastructure is shown from the evidence. |
| M7 | Antigravity | `helpers/replace-multiline-text.yaml`: on this emulator each `eraseText: 128` took 34 to 38 s and Android runs three before typing. Find a faster way to empty the field that keeps the typed-value check and retype, so `teacher-curriculum-dirty-publish-blocked` finishes well inside its 600 s cap. | Measured before and after on API 36. The three shard 1 flows each run under 450 s. |
| M8 | Lead | One narrow pull request into `main` with M1 to M7 (and M2's fix). After the owner merges, and with the owner's word, start one exact-release run. Record every job's result, including iOS shard 2 and `device-turn` from run 49390751469. If iOS `learner-lesson-complete` fails, the staging-1298 Antigravity item applies. | An exact-release run with both certification manifests complete. |

### 6.2 Release to the stores (R1 to R6)

| Item | Owner | What |
|---|---|---|
| R1 | Lead | Confirm the green run's certification with `node scripts/ci/verify-e2e-certification.mjs --require-platforms android,ios --require-suite release-critical` against its artifacts. Record the SHA. |
| R2 | Lead | Record in `lead-status.md` that the D9 waiver ended with that run. From then on, production promotion needs mobile evidence again. |
| R3 | Lead with the owner | Walk the 22 `PENDING-OPERATOR` items in `docs/release/store-submission-checklist.md` with the owner. For each item, record whether it is done in the console (with the date the owner gives), still open, or no longer needed. The October release suggests many are done. Items that need counsel (the data processing agreements, the Kids Category decision, the AI content disclosure) stay open until counsel answers. |
| R4 | Devin, then the owner | The listing text (`apps/mobile/store/*/LISTING.md`) and every caption mapped to registry records. The `tutor-count` record lists `app_store` and `play_store` and says "14 specialized tutors". Its text changes as D15 answer 14 directs: the subject tutors are described as help behind the Cloud Coach. The new wording needs product approval in the registry. Records past their review date are reviewed or the caption is dropped. |
| R5 | Lead, with the owner's word | Start `mobile-release.yml` with `track=internal`, `platform=all`, `release_sha` set to the certified SHA and `store_build=auto`. After the owner checks the internal builds, start it with `track=production`. The owner approves the `mobile-production` environment. |
| R6 | Owner | Uploads the approved images and listing text in App Store Connect and Play Console, and submits for review. The lead prepares the files and the reviewer notes (review accounts from `scripts/ops/provision-review-accounts.mts`). |

### 6.3 New store images (I1 to I6)

| Item | Owner | What |
|---|---|---|
| I1 | Codex | Store frame samples in `design/samples/2026-12-store/`:<br>• **The panels:** 8 phone panels, 6 tablet panels and the Play feature graphic, in the D1 style, with the approved Cloud Coach and the official logo.<br>• **The order:** a lesson with the Cloud Coach; family progress; accessibility and calm; IEP goals and the care team; homework help; then the rest (D19 choice 3).<br>• **Captions:** short, in plain language, each mapped to a registry record.<br>• **Arabic:** one mirrored panel to prove the layout.<br>• **Format:** a page the owner can review, plus a note of every colour and type size used. |
| I2 | Antigravity | A store-capture Maestro suite in `apps/mobile/.maestro/store-capture/`, outside every required lane:<br>• **Screens:** signs in with the store fixture accounts and opens each screen in I1's order, then takes a screenshot.<br>• **Devices:** profiles at the store sizes Codex confirms.<br>• **Status bar:** clean, with `xcrun simctl status_bar … override` on iOS and system UI demo mode on Android.<br>• **Motion:** off. **Theme:** the D1 default.<br>• **Runs:** the lead adds a manual workflow that runs it on the certified SHA and uploads the captures as an artifact. |
| I3 | Devin | Deterministic store fixture data:<br>• **People:** a family with one or two learners (fixture names only), a teacher and a therapist.<br>• **Data:** progress, goals, a lesson in progress and a homework question, seeded by a script that refuses to run against production.<br>• **Caption check:** each caption's record checked against the registry and against the screen it sits on. |
| I4 | Codex | Update `apps/mobile/store/` and `scripts/export-store-assets.mjs` so the panels frame the captures from I2 in place of drawn mockups. Check the sizes App Store Connect and Play Console require today and record the source. Keep the export's size and alpha checks, and add a check that fails on a wrong size or an alpha channel where a store refuses one. |
| I5 | Antigravity | Check every panel: caption contrast at least 4.5:1, caption text legible at the smallest store thumbnail, and the Arabic panel mirrored. Report each panel's result. |
| I6 | Lead, then the owner | The owner approves the final images and captions. The lead commits the export output's checksums and the source captures' run id. The owner uploads them (R6). |

## 7. Order and gates

1. **Now (no gate):** M2's artifact read, M1, M3, M4, M6 and M7 in parallel. I1 and I3 start at the same time; they touch no flow.
2. **First pull request (owner merges):** M1 to M7 with M5's rebalance. The exact-release run is then M8.
3. **Gate S1 (owner):** approve I1's samples and answer D19 choices 1 to 6. I2 and I4 build after it.
4. **Store-capture run:** on the certified SHA, after M8 is green. Then I4's export and I5's checks.
5. **Gate S2 (owner):** approve the final images, captions and listing text (I6, R4), and confirm the R3 checklist.
6. **Release:** R5 internal, then production, then R6.

## 8. Done means

- An exact-release Mobile E2E run on `main` with both certification manifests complete: 69 of 69 Android flows and every required iOS flow passed, none not executed.
- `teacher-curriculum-web-handoff` and `language-family-parent` each have a written cause and a fix that passed 5 local runs and that run.
- A failed flow anywhere in a shard shows its failing step and last screen in the job log.
- The D9 waiver is recorded as ended.
- A Mobile Release run for the certified SHA, internal then production, with release evidence written.
- Store images that are real captures of that build in the D1 style, with every caption mapped to a current registry record, approved by the owner.

## 9. Open choices for the owner

1. **Captures or mockups.** Real captures of the app in D1 frames (recommended: they show what ships), or drawn mockups in the new style.
2. **Locales.** English (US) first (recommended). Then the other app locales (es, fr, de, pt, zh, ja, ko, ar, hi), but only those the i18n contract marks as available to customers, in a later update.
3. **Screen order and claims.** The order in I1, the "14 AI tutors" caption reworded per D15 answer 14, and "Virtual Brain" kept only if `virtual-brain-governance` is current at upload.
4. **Children's photos.** None in screenshots (recommended). Optional on the Play feature graphic, which is not a screenshot.
5. **Generated imagery.** None (recommended). Frames use flat D1 colour and the approved Cloud Coach.
6. **When the images ship.** With the next store release (recommended). App Store screenshots change with a new version. The Play listing can change sooner, but the two stores should match.
7. **A sixth Android shard,** if M5 cannot give every shard room for one retry. It adds one emulator runner per run.
8. **Internal track first.** Release to TestFlight and the Play internal track before production (recommended). This is the R5 order.

## 10. Relation to other work

- **staging-1298:** its Antigravity item on iOS `learner-lesson-complete` still applies if iOS shard 2 fails.
- **D17 (Focus):** stays out of this release; Focus flows keep their own lane.
- **D15:** the store frames follow the same visual system as every other screen.
- **D18:** unaffected.
- **Order:** D0 release items keep their place. The owner opened D18 Phase B on 2026-12-14, so the order between these items and Phase B is the owner's call. The recommendation is M1 to M8 first: they are small and they unblock every mobile release.
