# Learner Stage V1 — release evidence and held cutover

**Disposition: not production sign-off.** The tenant rollout is default-off. No staging cohort,
device build, physical input, or production performance certification is asserted here.
`EvidenceStatus` is exactly `passed`, `failed`, `device-proof-pending`, or `not-enabled`.
`passed (fixture)` means a bounded automated/controlled fixture passed, not a device or live-service certification.
An implementation's capability default is not physical release approval.

## Artifact and provenance record

- Runtime source revision: `7c7eb66ed140984e7fb75dbfab2423e965bb92e1` (P08 parts 1–2 accepted).
  This part changes documentation only. Final verification is attached below with its executed SHA;
  evidence-only commits do not change the tested runtime. Reuse unchanged passing checks with their
  original provenance rather than implying they were freshly executed.
- Baseline merge-base: `d4c36e9e94054ec3c614f195da79e800829a0281`.
- Local tools: Node 24.22.2; Next 15.5.28 / React 19 web; standalone Playwright 1.63.0,
  local Chromium 156.0.8078.47 executable. Native dependency pins: Expo ~54.0.37,
  RN 0.81.5, app-owned React 19.1.0. These are not installed device OS/build attestations.
- Staging web image digest/build ID: **TBD — owner [Release engineering]**.
  iOS build ID, iPad model/iPadOS/Pencil generation: **TBD — owner [iOS QA]**.
  Android build ID, tablet/Android/stylus versions: **TBD — owner [Android QA]**.
- Screenshots, videos, traces and logs must use fixture learners only. Do not export production
  profiles, raw pen/answers/transcripts/audio, auth tokens or operational identifiers.

## Gate sign-off matrix

| Gate | EvidenceStatus | Scope / evidence, not an enablement claim | Sign-off owner |
|---|---|---|---|
| Shared eligibility, telemetry and semantic parity | passed | fixture: P08 part 1 protocol 74 / runtime 157 tests; [parity traces](../../packages/stage-runtime/src/__tests__/learner-flow-parity.test.ts) | [TBD: shared runtime] |
| Design-system gate | passed | static P08 part 2, exit 0; tokens/frame remain eager | [TBD: design systems] |
| Routes, strict parity, mobile/web parity, lesson-run, learner safety | passed | static P08 part 2, all five requested root commands exit 0 | [TBD: app platform] |
| Capability and scaffold/adapt guardrails | passed | fixture/static: seven guard tests; adaptive no-bypass command exit 0 | [TBD: learning runtime] |
| Web/mobile typechecks and web build | passed | P08 part 2, exit 0; no generated preview tsconfig changes retained | [TBD: app platform] |
| New browser learning-loop lane | passed | fixture: three cases passed; strengthened flag-on case also passed. Real prepare/answer/adapt/complete; controlled identity flags and Today projection | [TBD: web QA] |
| Full combined learning-loop lane | not-enabled | Final DoD execution record below; do not substitute three new tests for the full lane | [TBD: service QA] |
| Full web and native suites | not-enabled | Final DoD execution record below; prior focused tests are not a full-suite claim | [TBD: web/native QA] |
| Automated redesign accessibility | passed | fixture: Chromium axe/interaction lane, 14 passed in P08 part 2; not screen-reader certification | [TBD: accessibility] |
| Native Maestro syntax/IDs/transport audit | passed | static only: `npm --prefix apps/mobile run audit:e2e`, exit 0 | [TBD: native QA] |
| Staging Maestro on physical iPad and Android | device-proof-pending | NOT RUN: no provisioned staging app/device/fixture credentials or build IDs in this handoff | [TBD: iOS QA + Android QA] |
| Cross-device handoff, account switch and live rollback | device-proof-pending | No production or physical proof; contract fixtures do not close this gate | [TBD: identity + QA] |
| Served tutor/domain/grade/renderer inventory | not-enabled | Matrix below is deliberately incomplete; registry membership is not served evidence | [TBD: curriculum QA] |
| Device SLOs and bounded operational telemetry | device-proof-pending | Targets below; instrumentation/measurement method and approved sink pending | [TBD: performance + privacy] |
| Named staging cohort and promotion | not-enabled | Proposed cohort only; no tenant changed or deployment performed | [TBD: release approver] |

No current failed gate is concealed by the word pending. A newly failed command must be recorded
as `failed` in the execution record and blocks promotion; historical corrected failures remain in
the fixture report descriptions below.

## Per-capability enablement / evidence

Source of truth: [capability matrix and eligibility](../../packages/stage-runtime/src/learner/capability-matrix.ts).
Renderer version is **1**; unknown `registered-studio` key/version fails closed through the
[registry contract](../../packages/tutor-surface-protocol/src/index.ts). The stage Studio allowlist
is initially empty; legacy teaching Studio support is not permission to enable a stage renderer.

| Capability | next-web contract | ios-tablet contract | android-tablet contract | Physical / release evidence and permitted posture |
|---|---|---|---|---|
| core / choice | passed (fixture) | passed (fixture) | passed (fixture) | device-proof-pending; core rollout still requires approved tenant/cohort and exact scope/content/version |
| numeric / ink-ref | passed (fixture) | passed (fixture) | passed (fixture) | device-proof-pending; ink remains excluded by default, no stylus certification |
| spatial / manipulation | passed (fixture) | passed (fixture) | passed (fixture) | device-proof-pending; capability-gated, native finger-only; an authored scene is required, not just fraction-bar metadata |
| read-aloud playback | passed (fixture) | passed (fixture) | passed (fixture) | not-enabled by default; exception only for explicit `readAloudPlaybackServed === true`, approved construct/locale and existing audio owner; OS voices pending |
| read-aloud capture | not-enabled | not-enabled | not-enabled | not-enabled; `READ_ALOUD_CAPTURE_STATUS`, no recording permission change |
| speech-eval | passed (fixture unavailable/fallback) | passed (fixture unavailable/fallback) | passed (fixture unavailable/fallback) | device-proof-pending; assessed speech step is **not yet served**, no enabled recording/assessment claim |
| scaffold | passed (fixture) | passed (fixture) | passed (fixture) | device-proof-pending; browser proves real revision-bound patch with selected draft and mount retained; native traces/component proof only |
| recognition | passed (fixture) | passed (fixture) | passed (fixture) | device-proof-pending; server completion receipt/projection verified, not a new browser ceremony/device certification; scoped completion remains disabled |

The code's release defaults are `passed` for core/scaffold/recognition, `device-proof-pending`
for ink/spatial/speech-eval, and `not-enabled` for read-aloud. Those defaults cannot substitute for
the release evidence column above. No flag is added to bypass capability evidence.

## Destinations and served coverage (fixture labels are mandatory)

| Entry / normal destination | EvidenceStatus | Bound proof / open work |
|---|---|---|
| Today → exact resume `/learner/stage/nova?resume=<session>` | passed | fixture: returned session and prepare request both match selected run; wrong → patch → correct recheck. Remaining lesson and receipt use authenticated HTTP, not a claim of full UI ceremony |
| Flag off / kill → installed legacy stage | passed | fixture: actual authored legacy prompt visible and new runtime absent |
| Plain K / facilitator / Discovery routes | device-proof-pending | preserved contracts/route checks; no new physical or per-enabled-tutor journey proof |
| Targeted curriculum, homework intake, assignment + version, holiday | device-proof-pending | typed bindings retained; full served web/native session pairs and receipt checks not certified by Today fixture |
| Review / receipt / recognition | passed | fixture contracts and authoritative receipt; device UI and no-cross-account receipt lookup still pending |

| Grade band | Math (Nova) | Requested domain slots D1–D5 | Other enabled tutor domains / renderer modes |
|---|---|---|---|
| Pre-K–2 | device-proof-pending | device-proof-pending | device-proof-pending: K/facilitator, AAC/tap and approved fallback |
| 3–5 | passed (grade-5 fixture only) | device-proof-pending | device-proof-pending: every other tutor and renderer; baseline lane is not stage enablement evidence |
| 6–8 | device-proof-pending | device-proof-pending | device-proof-pending |
| 9–12 | device-proof-pending | device-proof-pending | device-proof-pending |

**Owner [TBD: curriculum/product]** must bind D1–D5 to the acceptance domain names and add every
actually enabled tutor domain before promotion. This intentionally does not invent a five-domain
coverage claim from sample templates. For each cell record served lesson/template ID/version,
tutor/domain, actual grade and delivery band, renderer kind/version, negotiated capabilities,
entry scope/assignment version, server verdict/support/mastery-vs-effort receipt, both players'
semantic evidence and fallback. At least one real journey per enabled tutor is required.

## Manual / physical cases still to execute

All rows are `device-proof-pending`, except assessed capture serving which is `not-enabled`.
Attach fixture recording IDs, exact build/device/OS/browser/locale, expected vs actual and owner
sign-off; a static pass does not close these rows.

| Case | Method / required observation | Dependency owner |
|---|---|---|
| Pressure / coalescing | Apple Pencil + supported Android active stylus: sample/event counts, low/high pressure and visible stroke; browser without pen APIs must retain tap/type fallback | [TBD: ink + device QA] |
| Palm / rapid touch / multi-touch cancel | Pen plus palm, competing fingers, pointer cancel, OS gesture interruption, rotate/resize and keyboard; retain draft, no duplicate command or benefit | [TBD: input platform] |
| Capture cancel / limit truth | Explicit Record only on a served approved fixture: cancel during permission/record/processing, OS interruption, max-duration boundary, expiry/revocation; no stale evidence or false recording status. Do not enable an unserved speech step to manufacture proof | [TBD: speech + privacy] |
| Permission transitions | Allow → deny → revoke in OS settings → foreground/retry; one honest unavailable/fallback announcement for each supported input, no repeated prompts | [TBD: native permissions + web QA] |
| OS voices / audio owner | Real supported local and online voices per served locale, missing voice, route change/headphones, silent/quiet mode, replay/coach narration overlap and cancel; no accumulating audio/TTS subscribers | [TBD: audio/localization] |
| VoiceOver / TalkBack / keyboard / switch | Independently and combined with read-aloud: focus order, stable anchor after patch, single announcement, checking/error/retry/receipt names, no focus trap | [TBD: accessibility] |
| RTL / long text / scale | Arabic plus long translations; 200% text/native dynamic type and 400% browser reflow; real OS font scaling, correct direction and no clipped actions | [TBD: accessibility + localization] |
| Layout / themes / motion | Chromium, Firefox, WebKit versions recorded; physical iPad/Pencil, Android tablet/stylus, compact web/mobile; dark/high contrast/reduced motion; viewport geometry and focus | [TBD: cross-platform QA] |
| Handoff / offline / account switch | Pause on A, resume exact confirmed step on B, stale A acknowledgement, suspend/relaunch, warm permitted offline package vs cold unavailable cache; then switch learner/adult relationship and verify journal/cache/audio/receipt isolation | [TBD: identity + offline + engagement] |
| Live rollback under pending work | Kill during answer/support/completion, dropped ack, 150 ms RTT, offline/online and OS suspend. Last confirmed run/step and honest pending status must survive; no duplicate grants or silent new run | [TBD: release + learning services] |

Geometry checklist: 56×56 targets, early primary ≥64 high; gap 12; insets 24/16;
header/actions 56/72; 56/44 split at 960×600; early type 30/36 and 20/30, older 24/32
and 18/27. Check all specified viewports and focus, not screenshots alone. Press 90 ms,
panel 180 ms with `cubic-bezier(.2,.8,.2,1)`, 220 ms cap, spring only docking;
reduced motion ≤80 ms fade without transform. Preference-disabled haptics/sound and rapid-tap
haptic scheduling require real-device observation. Check 500 ms status and 5 s hold where applicable.

## Performance targets — method and results PENDING

These are acceptance targets, **not measured results**. SLO method approval/implementation:
**[TBD: performance engineering + device QA]**. No p50/p95, sample count or latency sign-off exists.

| Path | Target p95 | Measurement boundary to validate (pending) |
|---|---|---|
| Local acknowledgement | ≤100 ms | physical/input event → visible acknowledgement |
| First visible ink | ≤50 ms | first pen event → first painted ink |
| Backend-confirmed verdict | ≤1.5 s | explicit submit → displayed authoritative verdict, not optimistic UI |
| First valid scaffold | ≤2 s | support request → rendered, revision-validated scaffold |
| Narration start | ≤500 ms local / ≤1.5 s online | explicit authorized play → audible onset |
| First-ready / exact resume | no invented numeric threshold | record route entry/resume → usable bound workspace; baseline pending |

Proposed protocol (not executed): each pilot device at controlled 150 ms RTT and recorded practical
bandwidth, ≥100 deterministic actions per path over ≥3 sessions, cold/warm separate. Calibrate
monotonic event/paint/audio boundaries against device recordings; report sample count, p50/p95,
jitter, misses, unavailable/retry/error rates, shaping, device thermals and method. Keep local SLO
harness independent of consent/sampling. Aggregate [telemetry schema](../../packages/stage-runtime/src/learner/telemetry.ts)
rounds to 10 ms, clamps at 60 s, samples and deduplicates; it cannot itself certify first-ink p95.
Approved production timing instrumentation/sink and consent review are **[TBD: privacy + observability]**.
No learner/tenant IDs, IP addresses or raw input/profile/media enter `PerfEvent`.

Bundle cost, both builds exit 0: merge-base stage route **187 kB / 1.85 MB First Load JS**;
P08 part 2 **138 kB / 1.79 MB**; shared First Load JS 102 → 103 kB. Next rounded gzip
figures, not device-memory, latency or wire-byte measurements. Native inline require defers
evaluation, not native binary size.

## Named staging rollout — procedure only, NOT EXECUTED

Control owners: **[TBD: release approver]**, **[TBD: identity operator]**, **[TBD: client QA]**.
Proposed cohort name: **`learner-stage-v1-staging-fixture-01`**. Tenant UUID, fixture accounts,
approved relationships, build digests and device enrollment are **TBD**; this is not an existing rollout claim.

1. Keep production and non-cohort tenants off. Record prior override/default/kill settings and
   audit IDs; build an immutable artifact from the approved SHA and provision staging only via
   the existing deployment process. Do not use a global default-on to approximate cohort targeting.
2. Real storage is `districtSettings.featureOverrides.learnerStageV1`
   (`district_settings.feature_overrides` JSONB). Default env is **`AIVO_FEATURE_LEARNER_STAGE_V1=false`**.
   Emergency server kill is **`AIVO_KILL_LEARNER_STAGE_V1=true`**: it wins over an enabled tenant.
   See [env mapping/kill derivation](../../packages/feature-flags/src/enterprise-flags.ts),
   [tenant precedence/cache](../../packages/feature-flags/src/tenant-flags.ts),
   [identity flag routes](../../services/identity-svc/src/routes/feature-flags.ts) and
   [web resolver](../../apps/web/src/server/services/learner-stage-config.ts).
3. With the kill initially on, verify installed fallback using the named cohort's fixture learner.
   An authorized operator holding `flags.manage` uses
   `PATCH /api/admin/tenants/<cohort-tenant-uuid>/flags/learnerStageV1` with `{"enabled":true}`.
   This merges only that key, writes the audit and invalidates identity's tenant resolver cache.
   Do not direct-SQL overwrite other tenant flags; do not place operator tokens in evidence.
4. After all required gates for the proposed capability/surface are signed, set
   `AIVO_KILL_LEARNER_STAGE_V1=false` on identity-svc and every web/server resolver deployment,
   rolling/restarting all replicas so their environment and caches agree. Global feature default
   stays false. Read back `GET /api/users/me/flags` with the actual fixture learner, then web
   `GET /api/learner/stage-config`; verify effective true, tenant identity, eligible renderer v1,
   approved scope/content, and advanced capabilities still excluded. Native reads identity flags.
5. Run the actual staging Maestro flow on both devices with the provisioned server session at
   its final choice and `MAESTRO_STAGE_TASK_ID`, `MAESTRO_STAGE_WRONG_OPTION`,
   `MAESTRO_STAGE_CORRECT_OPTION`, approved auth fixture inputs. For fallback repeat against the
   corresponding server configuration with `STAGE_EXPECT_ENABLED=false`; an env value alone does
   not change server flags. Record app build IDs, exact session/version and scoped server receipts.
6. Run every enabled tutor/entry/renderer coverage cell, performance/manual and live rollback
   checks above. Compare web/native semantic commands and evidence, not pictures alone. Hold
   cohort expansion on any failure, missing device proof, wrong-scope receipt or unexplained retry.
   Promotion needs named owner signatures; this document authorizes no production rollout.

## Rollback / cold and active runs

1. Incident owner sets **`AIVO_KILL_LEARNER_STAGE_V1=true`** on identity-svc and all web/server
   resolver deployments; roll/restart replicas and verify new requests observe false. For a
   cohort-only rollback, authorized PATCH `{"enabled":false}` also pins that tenant off.
   `{"enabled":null}` only removes its override and reverts to the env default; it is not a
   reliable emergency-off if an operator changed the global default.
2. Tenant resolver cache TTL is 30 s; web/native lesson clients poll every 30 s. The identity
   PATCH invalidates that resolver immediately, not every active client. Do not promise an
   instantaneous kill or fixed convergence deadline: account for cache, polling, fetch timeout,
   disconnected/suspended apps and foreground refresh. Read back identity and web stage-config;
   verify every targeted replica/client, not just a successful PATCH response.
3. Confirm flag-off/kill fallback on cold entry and foreground active runs. Resume the **same**
   server-confirmed session/assignment/version; preserve durable pending commands and draft
   scoping. Reconcile pending answer/support/completion receipts through installed authority;
   never clear journals, rewrite offline formats, synthesize success or create a replacement run
   to hide a failure. If safe resume is impossible, show honest unavailable/recovery and stop.
4. Check no duplicate grade/mastery/effort/grant, correct adult relationship, no cross-account
   cached receipt/draft/audio, and published deep links/Discovery remain valid. Live active-run
   rollback is still unverified; failure blocks re-enablement. Preserve fixture-only diagnostics.
5. Re-enable only by repeating cohort sign-off and readback, never by disabling guards or deleting
   legacy adapters. Roll back deployment image only through normal release controls with schema
   compatibility review; do not reverse/drop migration 0415 or erase earned receipts incidentally.

## Deferred removals and open dependencies

| Item | EvidenceStatus / disposition | Required owner and unblock |
|---|---|---|
| Legacy call sites / fallback entry adapters | not-enabled (removal) | [TBD: web + native leads]: enabled inventory and cold/active rollback proof; retain LessonShellClient, TutorStage, LearnerAppLayout and published links/offline formats |
| `lastLessonRewards.ts` | not-enabled (removal) | [TBD: engagement + identity]: migrate all references to scoped receipt lookup and pass no-cross-account fixture first |
| `scopedCompletionReceipts: false` | not-enabled | [TBD: runtime + learning service]: journal-owned completion reconciliation; ceremony receipt reuse is not that capability |
| `SessionMachine.ts` / `useSessionFlow.ts` | not-enabled (removal) | [TBD: shared runtime]: account for and replace all web/native imports before deletion |
| Tailwind v4 | not-enabled | [TBD: design systems]: stay on **v3.4.17**, per P01 audit/accepted decision; no v4 candidate build claimed, migration deferred |
| Served assessed speech step | not-enabled | [TBD: speech/content + privacy]: authored served construct, consent/locale/provider/permission policy and physical proof before enabling |
| Native ink/spatial and authored fraction scene | device-proof-pending | [TBD: iOS + Android input owners]: physical pen/palm/cancel proof; native spatial stays finger-only meanwhile |
| Aggregate perf sink / SLO harness | device-proof-pending | [TBD: observability + privacy + perf]: approved instrumentation, sink and independent measurement method |
| Staging cohort / build / credentials / device pool | not-enabled | [TBD: release engineering + QA]: provision exact artifacts and fixture-only devices via approved operators |
| All tutor/domain serving and entry coverage | device-proof-pending | [TBD: curriculum QA + product]: complete served inventory, five-domain mapping and exact receipt proofs |

## Fixture visual/report evidence descriptions

These are **artifact descriptions, not links to machine-local files or claimed repository assets**.
All navigable links in this document are repo-relative source links or section anchors. The operator
must attach the retained fixture artifact bundle to a release record; images are not committed here.

- [Frame evidence description](#manual--physical-cases-still-to-execute): P01 report and Tailwind
  audit artifacts (`p01-report.md`, `p01-tailwind-audit.md`); frame fixture screenshots at
  1366×768, 1024×768, 768×1024, 390×844 and 320×568, collection `shots/p01`.
- [Today evidence description](#destinations-and-served-coverage-fixture-labels-are-mandatory):
  P02 report, Today visual and Today fit reports (`p02-report.md`, `today-visual-report.md`,
  `today-fit-report.md`); four viewport fixture screenshots in collection `shots/p02`.
  `native-web-*` captures are Expo Web, **not physical native**.
- [Draft preservation description](#per-capability-enablement--evidence): P03 report
  (`p03-report.md`), fixture screenshots at 1366×768 / 768×1024 and
  `draft-preserved-after-agent-surface.png`, collection `shots/p03`; isolated actual PreservedActivity,
  not live agent certification.
- [Integration evidence description](#gate-sign-off-matrix): P04/P05/P06/P07 merge reports
  (`p04-merge-report.md`, `p05-merge-report.md`, `p06-merge-report.md`, `p07-merge-report.md`),
  P08 contract and test-lane reports (`p08-contracts-report.md`, `p08-test-lanes-report.md`).
  Reports describe fixture/service tests, not production/device approval. No screenshot establishes
  screen-reader, physical pressure, microphone, latency or every-tutor served coverage.

## Final DoD execution record

Pending closure: record actual command, exit, source SHA and result here after execution.
Carry forward unchanged P08 part 2 checks explicitly rather than relabeling old passes as new runs.
Staging device command remains **NOT RUN**:
`maestro test apps/mobile/.maestro/flows/learner-stage-v1.yaml` — actual staging app, device,
cohort, credentials and build IDs are not provisioned; owner [TBD: release engineering + device QA].
