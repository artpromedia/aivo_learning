# Mobile E2E red-team review: why it has failed for 146 runs, and how to get the next run green

Scope: GitHub workflow `Mobile E2E` (`.github/workflows/mobile-e2e.yml`, id 323891131), runs #1620–#1633, repo state `origin/main@8771b9f1` and `origin/claude/busy-goldberg-upcblj` (PR #598; `dcebc06f`, now head `5e2b44de`).
Method: read-only. Job logs came from `gh api .../actions/jobs/<id>/logs`, using the per-flow journal (`"kind":"flow-final"` / `"kind":"attempt"`) and the "screen hierarchies at failure (text digest)" groups. I could not download artifacts (the blob host is blocked by the session proxy), so per-attempt `maestro.log` and logcat were not read.

## 0. Headline

* The last green full-suite runs were nightly #975 (2026-10-25) and exact-release #973 (2026-10-24). The last green run of any kind was PR lane #1485 (2026-11-29). Every one of the 100 runs after #1485 failed or was cancelled.
* No single bug causes this. The failures fall into four groups:
  1. **The lesson walk.** `learner-lesson-complete` and `-recovery` walk a live, LLM-generated lesson. It is a different lesson every run, and the Maestro helper can drive only some task kinds. This flow failed on every lane of every run that reached devices.
  2. **Flows not updated after product changes.** Canonical-first IEP save and the access-token restyle broke flows on main. The seed-preflight lesson-gate block on Dec 10–11 hid these breaks until #1627/#1628.
  3. **Staging backend faults.** The served-lesson gate refused lessons (`objective_drift`), which blocked #1620–#1626 at seed-preflight. A brain-svc resolver degradation broke `parent-curriculum-sources-plans`. A family-svc 42501 error means transient learners can no longer be reaped.
  4. **Harness capacity and concurrency.** Shard budgets were too small and timeouts are retried. Unexplained ~3-minute no-verdict attempts burn budget. PR lanes and release lanes contend for the same fixture leases.
* busy-goldberg (`dcebc06f`) fixes most of group 2 and part of groups 1, 3 and 4. It does **not** fix:
  * `parent-curriculum-sources-plans`
  * the undrivable sketch, compose, observe and free-board studio tasks (#1627 died on a sketch task)
  * the device-lane `lesson-root-welcome` failures and the small-iPhone support-sheet failure
  * cross-run lease contention
  * the ~3-minute infrastructure attempts
  * shard-4 and shard-2 budget erosion from retries
* **New, blocking for the next full run:** 6 transient learners are now resident against a bound of 6 (end of #1629). The next full run's android shard 2 will create 2 more (8 > 6). With 42501 still refusing removal, `roster.transient-bounded` becomes `false`, which fails the cleanup and **every later lane's preflight**. The family-svc fix in `dcebc06f` is correct, but it has to be **deployed to staging** before the next exact-release run. The PR lane cannot prove it, because the PR lane runs against current staging.

## 1. Run-by-run table, #1620–#1633 (final outcomes only; infra first attempts that passed on retry are excluded)

| Run | Event / SHA | Where it stopped | Final failing flow(s), lane, reason | Class |
|---|---|---|---|---|
| 1620, 1621, 1622, 1624 | PR #573 | seed-preflight | No flows ran. `learner.alpha + nova: HTTP 503 lesson_gate_failed; failedGates: objective_drift` (scripts/e2e/staging-fixture-health.mjs 7d-4) | staging-backend (lesson pipeline) |
| 1623 | PR #573 | cancelled | superseded push | n/a |
| 1625 | schedule, main 89efd6fb | seed-preflight | `failedGates: redteam-review, objective_drift; unkeyed_subject_accuracy` | staging-backend |
| 1626 | PR #592 f7a5a741 | seed-preflight | `objective_drift` (verdict not_invoked) | staging-backend |
| 1627 | PR #592 7cb1f5dc | android shard 1 | learner-lesson-complete. Attempt 1 timed out at 1200 s, stuck on a generated **sketch** task ("Draw a square with 100 small boxes", `#ink-pad`, 0 ink marks). Attempt 2 ended in 3 m 6 s with no verdict. Classified "infrastructure". | test-harness gap + content non-determinism |
| 1628 | exact-release 8771b9f1 | all lanes | **android s5:** clerk-start-methods (`auth-learner-mode` below the fold) and parent-curriculum-sources-plans (math card "Source not recognised" under a partial-degraded banner). **android s2:** learner-lesson-complete and -recovery (order task sent as the untouched seed, so a clarification hold with no `lesson-next`). **android s4:** iep-lifecycle (wizard stays on the canonical saved card); baseline-handoff not-executed (budget 3120 used up by 3 infra retries of about 200 s each). **android s1:** teacher-curriculum-web-handoff not-executed (budget 1500). **iOS s4:** iep-lifecycle. **iOS s2:** learner-lesson-complete (lesson-next) and language-settings-restart-later (tap landed on the IEP tab). **tablet-api36:** login-learner, parent-learner-switch and android-back-navigation (two ~3 m 15 s no-verdict attempts each) plus lesson-complete (lesson-next). **small-phone-api30:** lesson-complete (attempt 1 lost adb at 11 m; attempt 2 `lesson-root-welcome` not visible). **ipad, small-iphone:** lesson-complete (`lesson-root-welcome` not visible within 120 s). Certification jobs failed only because shards failed. | mixed, see section 2 |
| 1629 | schedule 8771b9f1 (queued 4 h behind #1628) | all lanes | **android s4 + iOS s4:** iep-lifecycle. **android s5:** clerk-start-methods (parent-curriculum-sources-plans **passed**). **android s2:** learner-lesson-complete and -recovery (both attempts timed out at 1200/1270 s on a **grouped board** task). Then onboarding-school-district-control, onboarding-school-external-only and entry-check-rhythm were not executed (main budget 6480 s, the lease-window cap, used up). **android s1:** teacher-curriculum-web-handoff not-executed (budget 1500, used up after 1023 s). **iOS s2:** lesson-complete, 2 timeouts. **iOS s3:** caregiver-restricted-section ("Checking access…" never resolved), deeplink-wrong-role-recovery-scheme and teacher-journey (sign-in "Network error", 10:51–11:10 UTC, this simulator only). **ipad, tablet:** lesson-complete, 2 timeouts. **small-phone:** lesson-complete, adb lost at 10.5 and 11.8 min. **small-iphone:** lesson-complete (`lesson-support-sheet is not visible`). | mixed |
| 1630 | PR #597 b4d31af4 | android s1 preflight | No flows ran. `lease "learner.alpha.focus" is held by .../48925160766/1#ios-shard2` (exact-release #1628). The 900 s bounded wait expired. | cross-run fixture contention |
| 1631 | PR #598 939205f4 | **cancelled** at 03:29 | Superseded by the push of 5e2b44de (per-ref cancel-in-progress). Before the cancel: **clerk-start-methods PASSED on Android** (scroll fix verified) and login-parent passed. learner-lesson-complete was mid-walk with no verdict. Leases were released correctly on cancel. | n/a |
| 1632 / 1633 | PR #598 and PR #599, **same SHA 5e2b44de** | pending / in seed-preflight | Two PR lanes in different per-ref concurrency groups will lease the same `learner.alpha.*` domains. Expect one of them to fail at preflight the way #1630 did. | cross-run fixture contention (predicted) |

### Per-flow persistence (runs #1627–#1629 that reached devices)

| Flow | Fails in | Class | busy-goldberg |
|---|---|---|---|
| learner-lesson-complete | every lane, every run (failing step differs every run) | persistent harness defect amplified by generated-content non-determinism; device-lane variants listed below | partial |
| learner-lesson-complete-recovery | android s2 in 1628 and 1629 | same as above | partial |
| iep-lifecycle | android s4 + iOS s4 in 1628 and 1629 | persistent test defect after a product change (canonical-first save) | fixed, correct |
| clerk-start-methods | android s5 in 1628 and 1629 | persistent layout/test defect (access-token restyle 0673d08e) | fixed, verified in #1631 |
| parent-curriculum-sources-plans | android s5 in 1628 (passed in 1629) | staging-backend flake (brain-svc resolver) | **not addressed** |
| language-settings-restart-later | iOS s2 in 1628 (passed in 1629) | flaky harness (tab-bar occlusion) | fixed |
| teacher-curriculum-web-handoff | not-executed in 1628 and 1629 | budget | fixed (1500 → 2160 s, 600 s caps) |
| baseline-handoff | not-executed in 1628 | budget eroded by infra retries | **not addressed** |
| onboarding-school-*, entry-check-rhythm | not-executed in 1629 | budget (consequence of lesson-walk timeouts being retried) | indirect only |
| tablet login-learner / parent-learner-switch / android-back-navigation | 1628 only | infra (~3 m no-verdict attempts) | **not addressed** |
| iOS s3 caregiver/teacher/deeplink trio | 1629 only | genuinely flaky (runner network) | **not addressed** |

## 2. Root causes, with evidence

### 2.1 learner-lesson-complete: a generated lesson walked by a partial driver

* **What the flow walks.** It walks learner.alpha's (g35, objective around 4.NF) Nova lesson, served by learning-svc in generated-only mode. The served lesson is a reserve or fresh generation (services/learning-svc/src/services/lesson-reserve.ts), so the studio task kinds change from run to run.
* **Observed blockers, one per run:**
  * #1627: **sketch** task (`#ink-pad`). The helper has no driver for it.
  * #1628: **order** task. Tiles were added in served order, which equals the seed. `studioResponseFacts.unchangedSeed` (packages/lesson-shell/src/studio-response.ts:412–416) holds that as the clarification "This is still the starting version" with no Next.
  * #1629: **grouped board** (`generated-grouped-board-native`). Send stays disabled until every piece is placed.
  * #1629 small-iphone: the walk ended with **`lesson-support-sheet`** open (a tap hit the docked Support FAB).
* **What dcebc06f fixes:**
  * order tiles are added in reverse; this is correct for 2 or more distinct tiles
  * grouped boards are driven, using positional `grouped-board-*-group:0/1`
  * `lesson-next` is revealed only inside `lesson-root-feedback`
* **What is still undriven (the helper says so itself):** "compose, sketch, free boards and observe tasks carry no positional ids yet and are not driven here". packages/studio-slices/src/native/StudioWorkSurface.tsx exposes only `ink-pad`, `cell-*`, `studio-option-N` and `studio-tile-N`. The sketch description TextInput, compose fields and observe controls have no testID. The next run can fail exactly as #1627 did.
* **Device lanes and `lesson-root-welcome` (1628 ipad, small-iphone, small-phone attempt 2).** The welcome root never appeared within the 120 s prepare budget. The device lanes run last, serially, on the same learner.alpha as every shard. Each lesson start claims a reserve lesson: target 5; the floor of 2 is sized for the Focus lane, not for about 8–10 mobile starts per run. I could not read the device hierarchy (iOS device lanes print none), so "reserve drained, so prepare refused or slow" is the leading hypothesis, not proven.
* **Probe hygiene defect.** Every seed-preflight logs `probe session NOT abandoned`. scripts/e2e/lesson-servability.mjs:339 POSTs `/api/bff/learning/.../lesson-shell/:id/abandon`, but apps/web/src/lib/services/bff-allowlist.ts (lines 850–895) has no `abandon` entry. Each run therefore starts with an in-flight probe session bound to a claimed reserve lesson.
* **small-phone-api30 adb loss.** In both 1628 and 1629, `Command failed (host:transport:emulator-5554): device 'emulator-5554' not found` appears in Maestro session close after 10–12 min of walking. The flow ends with no verdict.
* **Retry policy doubles the cost of a stuck walk.** A walk that hits its 1200 s cap is classified "infrastructure" (run-maestro-flows.mjs:150–155: no JUnit means infra) and retried, which spends another 1200 s. That is why android s2 lost 3 flows in 1629.

### 2.2 iep-lifecycle (persistent, both platforms)

* The 1628 hierarchy shows `#iep-create-canonical-saved` with "Not saved from this screen — enter these in the IEP workspace: eligibility" and an "Open the IEP" button. There is no `iep-living-root`, because canonical-first save keeps the wizard open.
* dcebc06f adds `testID="iep-create-canonical-continue"` (apps/mobile/src/screens/IepCreate.tsx). The flow asserts `iep-create-canonical-saved`, taps continue, then waits for `iep-living-root`. Correct, and no assertion is removed.
* The fix needs a binary built from the PR or merge SHA. The exact-release lane builds from the release SHA, so it is fine after merge plus deploy.

### 2.3 clerk-start-methods (persistent, Android only)

* The 1628 hierarchy ends at `auth-clerk-intent-toggle`. `auth-learner-mode` is the last button of the card (ClerkAuth.tsx:941) and sits below the Pixel-7 viewport since restyle 0673d08e.
* The fix is a scroll and then the same hard assert, matching clerk-learner-toggle.yaml. Verified passing in #1631.
* Product note: if the requirement is "the learner door is visible without scrolling" (young learners), this is a product layout regression to fix in ClerkAuth.tsx, not in the flow. Owners should confirm.

### 2.4 parent-curriculum-sources-plans (NOT in dcebc06f)

* **Flow:** apps/mobile/.maestro/flows/parent-curriculum-sources-plans.yaml asserts `"(Class plan.*|Your weekly plan|No plan this week)"` after revealing `effective-badge-.*`.
* **Screen:** apps/mobile/src/components/CurriculumEffectiveSources.tsx. `badgeFor()` renders `badge.unknown`, "Source not recognised", for any `kind` other than class_source, parent_weekly_plan or none.
* **Wire:** apps/web/src/lib/api/curriculum-effective-sources.ts calls family-svc `GET /api/family/learners/:id/curriculum/effective-sources?weekOf=`.
* **Route:** services/family-svc/src/routes/curriculum-effective-sources.ts. A subject whose brain-svc resolver did not answer becomes `kind:"unknown"`, `reason:"resolver_unavailable"`, `degraded:true`.
* **Resolver call:** services/family-svc/src/lib/curriculum-context-client.ts calls `GET {BRAIN_SVC_URL}/api/brain/:id/curriculum-context?subject=` with `AbortSignal.timeout(4000)`. Any non-2xx, timeout, `resolutionState:"unavailable"` or `degradationReason: resolver_error|resolver_unavailable` gives "unknown". The four subjects are resolved in parallel.
* **Evidence (1628 hierarchy):**
  * the banner reads "We can't check this week's sources right now. Some subjects couldn't be checked…"
  * `#effective-source-math` shows "Source not recognised"
  * #1629 passed on the same staging SHA
* **Root cause:** the brain-svc curriculum resolver (services/brain-svc/src/brain_svc/routes/curriculum_context.py → services/curriculum_resolver.py `_unavailable_context`) intermittently fails or exceeds 4 s for learner.alpha/math on staging. The UI is honest and the assertion is right. The backend must answer.
* **Fix direction:**
  * find the cause in staging logs (`curriculum_context_resolved` with degradationReason, `brain_curriculum_degradations_total`)
  * make family-svc retry once on timeout, or give brain-svc a realistic budget
  * add a seed-preflight health probe so a degraded read is named before devices run
* Optional product improvement: the partial-degraded banner has no "Check again" (only the fully degraded state has `effective-sources-retry`).

### 2.5 language-settings-restart-later (iOS, flaky)

The 1628 hierarchy shows `#iep-review-root` after tapping `restart-reoffer`: the tap fell through to the IEP tab under the absolute tab bar. dcebc06f centres the button, then recovers from above. Reasonable, and nothing is loosened.

### 2.6 Budgets

* **android s1 (3 teacher-curriculum flows, about 400–480 s each).** Main budget was 1500 s with 480 s caps. dirty-publish-blocked attempt 1 timed out at 483 s in 1628 and failed at 233 s in 1629, so web-handoff never fit. With busy-goldberg the plan gives 2160 s and 600 s caps (I ran e2e-plan.mjs from both trees). That fits one retry with about 95 s to spare: tight but valid.
* **android s2 (20 flows).** `mainBudgetSeconds: 6480` (lease-window cap). It fits when the lesson walks finish (1628 executed all 20). It fails when a walk times out and is retried (1629: 4 × ~1250 s).
* **android s4.** Budget 3120 s; the 1628 attempts were 354+203+151+144+222+158+194+238+155+200+236+202+190 s. Three ~200 s infra retries pushed out baseline-handoff. busy-goldberg does not change this.

### 2.7 The "~3-minute infrastructure" attempts

* **Signature:** `[Failed] <flow> (3m 3s–3m 20s)` with no message, `no test verdict was produced (exit 1)`, no failure-step hierarchy, and usually a pass on retry.
* **Seen on:** cross-tenant-denial, iep-lifecycle, therapist-journey, deeplink-wrong-role-recovery, android-back-navigation, parent-pro-subject-selection, teacher-curriculum-dirty-publish-blocked. tablet-api36 in 1628 had **7 of these in 10 attempts**; in 1629 the tablet was clean.
* **What they are not:**
  * not emulator boot: the same emulator runs neighbouring flows fine
  * not a sign-in assertion: that would leave assertion text and a hierarchy
  * not the per-flow cap: 480 s or more
* **Most likely:** a Maestro driver or gRPC hang (view-hierarchy dumps under `-gpu swiftshader_indirect`) or an app ANR, reported with a null message. The small-phone variant is an adb transport loss.
* **Evidence gap:** the evidence exists in the uploaded per-attempt `~/.maestro/tests/<ts>/maestro.log` and logcat artifacts. The job log prints only the **last** test dir's maestro.log (mobile-e2e.yml:2562/4468), so the failing attempt is never shown.

### 2.8 Transient learners (blocking for the next full run)

* Reaping fails with `42501 permission denied for table learner_intervener_assignments`. Migration 0499 grants the runtime role SELECT, INSERT and a column UPDATE only, and Postgres checks DELETE privilege even when no row matches.
* Residents went 2 → 4 → 6 (bound 6, `canonical.transientLearners.maxResident`).
* scripts/ops/staging-fixture-controller-core.mts:3746–3756:
  * the roster holder passes with "warn" only while every survivor was refused **and** the count is within the bound
  * any other lane passes only if the count is within the bound
* The next android s2 onboarding pair adds 2 learners (8 > 6), so its cleanup and every later lane's preflight fail.
* dcebc06f's probe-before-delete is correct: no service writes `learner_intervener_assignments`, so transient learners have no rows there. It only takes effect once deployed.

### 2.9 Seed-preflight lesson gate (#1620–#1626)

* learning-svc refused the generated lesson (`objective_drift`, once `redteam-review`). The health check correctly stopped all devices.
* Fixed on main by 661f6d19 ("judge 4.NF.C.5 lessons by the skill's own texts") and the responsible-ai-svc fixes (ffe20beb, 9807be7d). Seed-preflight has passed since #1627.
* This is the same non-determinism as 2.1, caught at the gate instead of on the device.

## 3. Structural causes

### (a) PR lane = PR binary vs current staging

* Merged PRs that changed both `apps/mobile/{src,.maestro}` and `services/**`:
  * #556: 219 mobile files, 348 service files, 20 services
  * #571: 71 / 141
  * #550: 8 / 148
  * #542, #538, #533
* Each was proved against a staging that did not contain its backend.
* PR #598 itself changes family-svc (the 42501 fix) and identity-svc. Its PR lane cannot prove the family-svc fix.
* The Devin IEP handoff (docs/agent-handoff/mobile-e2e-shard-fixes/handoff-devin-r2.md) states the dependency outright: "PR 1 must be merged and live on staging before this branch's Mobile E2E run".
* **Staging drift.** Of the last 25 Deploy — Staging runs (#1271–#1295), only 2 succeeded (#1272, #1295); 15 failed, 7 were skipped and 1 was cancelled. In the failures checked (e.g. #1294), `deploy-backend` and `smoke-backend` succeeded and only `journey-evidence` failed. So the backend rolled out, but the exact-release lane (dispatched only on success) never ran. #1291 deployed the **branch** claude/busy-goldberg (7cb1f5dc) to staging, so other PRs' lanes then ran against a branch backend.

### (b) Generated-lesson non-determinism

* The owner direction (2026-12-03) requires `contentSource: "generated"` (lesson-servability.mjs), so an authored or golden template is not allowed.
* A deterministic generated path already exists: **certified (promoted) generated scripts**. `loadCertifiedScript` / `resolveCertifiedTemplate` (services/learning-svc/src/services/lesson-script-generator.ts:1693–1800) serve a `status:'certified'` script for the cell **before** fresh generation or the reserve, and the provenance stays `generated`. Certified rows bind to `LESSON_IMAGE_DIGEST`, so they need re-promotion per deploy.
* **Proposal:** a fixture alias `lesson.pinned_alpha` that, after every Deploy — Staging, promotes one gate-passed, reviewed generated script for learner.alpha's cell (nova, g35, 4.NF objective) on the current image, plus a per-lane re-arm of learner.alpha's objective and progress (the `learner.alpha.progress` lease already exists). Every lesson walk would then see the same step mix.
* **In parallel, product work:** add testIDs for the sketch description, compose fields, observe controls and free-board cells in StudioWorkSurface.tsx, and teach drive-generated-studio.yaml every studio action kind. Make apps/mobile/src/__tests__/lesson-walk-sim.test.ts fail when a studio action kind has no driver.

### (c) Shared fixture identities and concurrency

* **Within a run:** leases plus turn gates serialize android → iOS → device lanes on one family. This is correct but slow (#1628 took 4 h 24 m, and #1629 queued 4 h behind it). Leases serialize writers but do not reset state: lesson progress and mastery, reserve depth, in-flight sessions and transient learners all carry over from lane to lane.
* **Across runs:** PR lanes use the per-ref group `mobile-e2e-<ref>`; release and nightly use `staging-fixtures-mutation`. So:
  * any number of PR lanes can run beside a release lane and beside each other (#1632/#1633 now, on the same SHA)
  * the only arbiter is the controller lease with a 900 s wait against lease windows of 30–130 min
  * #1630 died this way
* `fixture_families=split` already exists, with separate tenants and family-keyed leases (`seed-fixture-families.mjs`, `fixture-lease.mts`), but defaults to `shared`.

### (d) Per-shard budgets

* Budgets are planned from measured maxima with one recovery reserve (`shardBudget`, e2e-plan.mjs:497–526).
* Two policies break that model:
  * a timed-out walk is retried as "infrastructure"
  * unexplained ~3 m no-verdict attempts consume the one reserve several times per shard
* android s2 sits at the lease-window cap (6480 s), so it has no headroom left.

### (e) ~3-minute infra failures

See 2.7. They are not boot and not sign-in. They are harness or driver hangs with no verdict, plus adb loss on API-30 during long walks. Retries usually pass, but they cost budget.

## 4. Minimal ordered plan to make the next exact-release green (no assertion weakened)

1. **Deploy the family-svc 42501 fix first.** Cherry-pick `services/family-svc/src/routes/test-helpers.ts` (+ test) from dcebc06f to main, and run Deploy — Staging. On the next converge, confirm `roster.transient-bounded … reaped N; none remain`, which clears the 6 residents. Without this, the next full run fails at preflight after android s2.
2. **Merge the mobile half of PR #598.** That covers:
   * iep-lifecycle plus the IepCreate testID
   * clerk-start-methods scroll
   * language-settings-restart-later
   * lesson walk (order reversal, grouped board, feedback-root guard)
   * e2e-timing-baseline.json/.mjs (android s1 budget 2160 s)

   If the platform-admin and SSO parts must wait, split them out. Deploy so the exact-release binary contains the testID.
3. **Fix the parent-curriculum-sources-plans backend.**
   * In family-svc `curriculum-context-client.ts`, retry once on timeout or abort; also find the brain-svc resolver failure for learner.alpha/math (staging logs).
   * Add a seed-preflight probe to `scripts/e2e/staging-fixture-health.mjs`: `effective-sources` for learner.alpha must return `degraded:false`.
   * Keep the flow's assertion unchanged.
4. **Make the lesson walk unable to meet an undrivable task.** Preferred: pin a certified generated lesson for learner.alpha (3b) through a new learning-svc fixture route and controller alias, re-armed per lane. Minimum: add testIDs (`studio-sketch-description`-style) to StudioWorkSurface's sketch, compose and observe inputs and drive them in `drive-generated-studio.yaml` by typing the learner's own text (not the seed); extend `lesson-walk-sim`. Also:
   * keep the walk's taps clear of `lesson-support-fab-slot` (centre, then tap), which removes the small-iphone sheet failure
   * add the `abandon` route to the BFF allowlist (or make the probe start fresh), so seed-preflight stops leaving a live session and burning a reserve lesson
   * have device-lane gates select `lesson.servable` with a floor sized for the remaining lesson starts
5. **Runner policy (stricter, not looser)** in `apps/mobile/scripts/run-maestro-flows.mjs`:
   * do not retry a timed-out attempt that produced step hierarchies (the app was reached and the walk was stuck): record it final as `product-failure: stuck at <root>`
   * print the failing attempt's own `maestro.log` tail and `adb logcat -b crash`, so the ~3 m class gets a name

   This keeps android s2 inside 6480 s.
6. **Quiesce PR lanes for the certification run.** Dispatch the exact-release when no PR lane holds `learner.alpha.*`. Better: give PR lanes their own fixture family (see section 5). Today #1632 and #1633 will contend with each other.

## 5. Stay-green plan

* **Quarantine without losing coverage.** A "known-failure ledger" (flow, platform, exact failure signature, owner, issue, expiry ≤ 7 days):
  * a ledgered flow still runs and still uploads evidence
  * it still fails the run if it fails with any **other** signature
  * it is never removed from the plan or the certification manifest
  * the certificate lists it as an explicit, owner-signed exception and never counts it as a pass
  * entries expire automatically

  Quarantine makes the signal readable. It does not make a certificate green; only a fix does.
* **Deterministic fixtures:**
  * a pinned certified generated lesson per image (3b)
  * learner.alpha objective and progress re-armed per lane
  * `fixture_families=split` as the default (repository variable `MOBILE_E2E_FIXTURE_FAMILIES=split`)
  * a fourth `pr` family so PR lanes never touch release fixtures
  * transient reaping that fails loudly when refused
* **Version pinning:**
  * the PR lane records the staging release it ran against (the served-release artifact exists)
  * when a PR changes `services/**` that mobile reads, label the lane "skewed": the binding device evidence becomes a branch deploy plus a post-deploy lane, or a two-phase merge (backend first, deployed, then the app)
  * fix Deploy — Staging's journey-evidence so exact-release lanes are actually dispatched
* **Concurrency:** one fixture-mutating run per family. Either add every PR lane to a family-scoped group, or use the PR family above. The lease wait then becomes an exception path, not the scheduler.
* **Pre-merge dry run.** For any PR that touches a screen whose testIDs a flow uses (e2e-impacted-flows.mjs), or any flow or helper, run the impacted flows locally on an emulator against staging, plus `lesson-walk-sim`. Gate merges on the impacted PR-lane flows passing, not on "the PR lane ran".
* **Ownership.** Add CODEOWNERS for `apps/mobile/.maestro/flows/**` by journey group (from e2e-journey-groups.mjs), and require product PRs that change a flow-referenced screen to update the flow in the same PR (#1627/#1628 regressions came from product commits on Dec 7–9).

## 6. Key file references

* Workflow: `.github/workflows/mobile-e2e.yml` (concurrency 187–197; fixture families 429–470; last-dir maestro.log 2562/4468)
* Runner: `apps/mobile/scripts/run-maestro-flows.mjs` (classifyAttempt 132–156)
* Plan and budgets: `apps/mobile/scripts/e2e-plan.mjs` (425–526); `apps/mobile/scripts/e2e-timing-baseline.json`
* Lesson walk: `apps/mobile/.maestro/flows/learner-lesson-complete*.yaml`, `apps/mobile/.maestro/helpers/drive-generated-studio.yaml`, `packages/studio-slices/src/native/StudioWorkSurface.tsx`, `packages/lesson-shell/src/studio-response.ts`
* Deterministic lesson hook: `services/learning-svc/src/services/lesson-script-generator.ts` (certified scripts), `services/learning-svc/src/services/lesson-reserve.ts`, `services/learning-svc/src/routes/test-helpers.ts`
* Curriculum sources: `apps/mobile/.maestro/flows/parent-curriculum-sources-plans.yaml`, `apps/mobile/src/components/CurriculumEffectiveSources.tsx`, `apps/web/src/lib/api/curriculum-effective-sources.ts`, `services/family-svc/src/routes/curriculum-effective-sources.ts`, `services/family-svc/src/lib/curriculum-context-client.ts`, `services/brain-svc/src/brain_svc/routes/curriculum_context.py`
* Fixtures: `scripts/ops/staging-fixture-controller-core.mts` (transient bound 3730–3790; lesson.servable 5050–5140), `scripts/e2e/staging-fixture-health.mjs` (7d-4), `scripts/e2e/lesson-servability.mjs` (abandon 339), `apps/web/src/lib/services/bff-allowlist.ts` (no abandon), `services/family-svc/src/routes/test-helpers.ts` (42501 fix)

## Addendum (lead, 2026-12-13 04:20 UTC): runs 1632 and 1634

Both runs failed in `seed-preflight`; no device job ran. Read from the job logs of jobs 150923263841 (run 1632, PR #598 at `5e2b44de`) and 150923684142 (run 1634, scheduled `main` at `8771b9f1`).

- **Blocking check:** `[VERIFIED] generated lesson the mobile stage prepares clears the served-lesson gate` for `learner.alpha` with Nova. Run 1632: HTTP 503 `lesson_generation_unavailable`, reason `ai_unreachable`, request `lsp-03d2545861c2`. Run 1634: HTTP 503, reason `schema_invalid`, failed at `step:s5.activity.content`, request `lsp-2676ce4568f3`. In both, the gate reports a stocked reserve whose lessons "were made for another key", so the reserve could not stand in.
- **Transient learners:** `roster.transient-bounded` reports 6 transient learners that survived reaping because removal is refused (`42501 permission denied for table learner_intervener_assignments`), "inside the bound 6; needs a one-time authorized cleanup". It did not block these runs, but one more refused reap exceeds the bound.
- **Consequence for the plan:** the first blocker for the next run is the served-lesson gate, not the device flows. Devin's DV1-6 (pinned certified lesson keyed to the gate's request) and the lead's L0-2 (staging logs for both request ids, family-svc fix on staging, authorized cleanup) come before any device-side fix can be observed.
