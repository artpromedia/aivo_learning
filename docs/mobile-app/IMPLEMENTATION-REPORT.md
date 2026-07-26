# Mobile productionization — implementation report

| | |
| --- | --- |
| Branch | `claude/aivo-react-native-productionize-g97u3m` |
| Starting SHA | `1fe3f7bd184c45bfca24f94350919ba595cb872a` |
| Ending SHA | `b180bd9` (12 commits) |
| Diff | 142 files changed, +8189 / −813 |
| Touched | 96 files in `apps/mobile`, 20 docs, 11 services, 11 `apps/web`, 3 packages, 1 workflow |

## What this pass actually was

The brief assumed a shallow app to be built out. The app on this branch was
already substantial: 60 screens, 133 source files, ~24.5k lines, a shared
typed API layer, a canonical nav registry, a real offline outbox, secure token
storage, and a green baseline (typecheck clean, 204 unit + 18 component tests
passing).

So the work was **verification first, then fixes**. Every "known issue" in the
brief was checked against source. Six were confirmed and fixed; nine were not
confirmed and are documented as such with the evidence, rather than
"remediated" for the sake of a tick. One was partially confirmed and is carried
as residual work. The full table is in
`docs/mobile-app/00-current-state-inventory.md`.

## Commits

| SHA | Change |
| --- | --- |
| `8f7ce90` | Real navigation stack, Android hardware back, live nav badges |
| `d07ddbc` | Guardian surfaces follow the active learner, not `learners[0]` |
| `f0b7f1c` | Localize remaining English copy; blocking CI gate |
| `db67ef1` | Adult typeface on adult surfaces; native switch-access pathway |
| `9d191f1` | E2E journeys past login for teacher, therapist, caregiver |
| `3883196` | Current-state inventory and the 18-document set |
| `a8ccbca` | Migrate all 410 colour literals to design tokens |
| `7bfa586` | Real server counters for the two previously-dark nav badges |
| `9a84bfa` | Unbreak `expo prebuild` / `eas build`; add the E2E copy-drift gate |
| `ab840f7` | Satisfy four main-branch CI gates the mobile work would have tripped |
| `56998c0` | Make `db: null` expressible; give the baseline E2E its own feature flag |
| `b180bd9` | Wait for the notify dispatch instead of sleeping 100ms |

## Defects fixed

1. **No navigation history, no Android back.** The shell held one
   `screen: string`; `BackHandler` appeared nowhere. Back closed the app from
   any depth including mid-form, iOS had no back affordance, and a single
   global `detail` let a pop render one learner's screen with another
   learner's id in scope.
2. **Parent home read `learners[0]`** while five other guardian surfaces
   honoured the selection — a parent of two saw the first child's numbers under
   the second child's name.
3. **Two learner-scoped destinations were dead from the nav.** `CareTeam` and
   `ParentIepReview` resolved only from a drill-in `detail`, so the parent's
   IEP **tab** and the Care team menu entry always landed on a picker, even for
   a parent with one child.
4. **Declared nav badges never rendered.** The registry has always carried
   `badgeSource`; the native shells ignored it.
5. **83 hardcoded English strings** across surfaces that all imported
   `useTranslations`.
6. **Nine adult surfaces used the learner typeface** (native token names invert
   the web's).
7. **Native switch access had no pathway.** `ScanTarget` rendered a bare
   `View`, invisible to iOS Switch Control and Android Switch Access; the only
   keyboard listener was web-only.
8. **Three release-critical roles had login-only E2E.**
9. **410 raw colour literals across 60 files** meant a theme change did not
   reach mobile. All migrated to named semantic tokens.
10. **`expo prebuild` and `eas build` were both broken** by a `tar: ^7.5.19`
    override: tar 7 sets `__esModule: true` with no `default`, so `@expo/cli`'s
    `_interopRequireDefault(require("tar")).default` was `undefined` and the
    CLI called `.extract` on it.
11. **No `minSdkVersion` was declared**, so prefab rejected libraries built for
    API 24 against a default of 21.

## Added

- `src/navigation/navState.ts` — pure navigation reducer (16 unit tests).
- `src/navigation/destinations.ts` — per-role navigable sets, derived from the
  nav registry and route-parity table.
- `src/navigation/navBadges.tsx` — live counts from real server reads.
- `src/components/NavChromeBits.tsx` — BackButton, NavGuardDialog,
  `useUnsavedChanges`.
- `scripts/audit-hardcoded-copy.mjs`, `scripts/audit-design-tokens.mjs`,
  `scripts/audit-maestro-flows.mjs` — all three blocking in
  `.github/workflows/mobile.yml`.
- `src/__tests__/nav-state.test.ts`, `src/__tests__/e2e-coverage.test.ts`,
  `src/__tests__/components/two-learner-isolation.test.tsx`.
- Six Maestro flows: teacher/therapist/caregiver journeys, the caregiver
  permission boundary, parent learner-switch, Android back.
- Eighteen documents under `docs/mobile-app/`.
- `badge` / `badgeInk` native tokens, 114 semantic colour tokens and a
  10-token `native.illustration` group in `packages/design-tokens`.
- Two new family-svc endpoints — `GET /api/family/teacher/attention-count`
  and `GET /api/family/therapist/notes-due-count` — with typed response
  schemas, so the last two nav badges read a server count instead of being
  derived on-device.
- New message keys across **all ten** locale catalogs (verified: zero missing
  mobile-scope keys in any non-English catalog).

## Judgement calls, and how they were resolved

Two items were initially deferred as "residual risk" and then implemented,
because leaving them would have made the design-system and badge claims
untrue in practice:

**The 410 colour literals** were migrated mechanically, but a codemod that
changes rendered colour is not safe without a device to look at. So the
migration carries a **value-preservation proof**: every replacement was
checked to resolve to the identical hex it replaced — 410 verified, 0
mismatches. No pixel can have moved. (The codemod's first pass emitted
`stroke=C.strokeSoft` inside JSX; 22 attributes needed brace-wrapping and
several files needed the `@mobile/theme` import. Caught by typecheck.)

**The two dark badges** (`attention.count`, `notes.due`) were made real by
adding *server* endpoints that encode rules family-svc already owns — a
flagged student, a past session with an empty note — rather than deriving
"overdue" on the device. The client helpers return `unavailable(...)`, not
`0`, when the read fails, so a network error cannot render as "nothing needs
attention". `UNSOURCED_BADGES` is now `[]`.

## Commands run, and their exact output

### Mobile

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` (root) | exit 0 |
| `npm ci` (apps/mobile) | exit 0 |
| `npm run typecheck` | clean, no output |
| `npm test` | **234 pass, 0 fail, 0 skipped, 0 todo** (baseline was 204) |
| `npm run test:components` | **24 pass, 6 suites** (baseline was 18 / 5) |
| `npm run audit:copy` | ✅ `no hardcoded user-visible copy in apps/mobile` |
| `npm run audit:design` | ✅ `every adult surface uses the adult typeface` / `no raw colour literals` |
| `npm run audit:e2e` | ✅ 120 asserted strings matched the English catalog, 27 pattern assertions not machine-checkable, no hardcoded credentials, app ids aligned |
| `node scripts/build-tokens.mjs` | regenerated `tokens.css` + `tokens.ts` |
| catalog completeness check | 0 missing mobile-scope keys in all 9 non-English locales |

### Builds

| Step | Result |
| --- | --- |
| `expo export --platform all` | ✅ Android 8.33 MB / iOS 8.47 MB Hermes + web |
| `expo prebuild --platform android` | ✅ — **was broken**, see defect 10 |
| `env -u JAVA_TOOL_OPTIONS ./gradlew assembleDebug` | ✅ **APK built** — 125 MB, 4 ABIs, 738 tasks, `com.aivo.mobile`, compileSdk 35 / targetSdk 34 |
| `maestro check-syntax` (20 files) | ✅ |

The APK needed a third fix beyond the two above, and the error message points
nowhere near the cause: `[CXX1210] No compatible library found` is AGP parsing
prefab's **stderr**, which this environment pollutes with a
`Picked up JAVA_TOOL_OPTIONS:` line. Prefab itself exits 0. The four isolation
steps are recorded in `18-build-and-e2e-runbook.md`; it will bite any proxied
CI image.

## Pre-existing failures found and fixed

Running the full monorepo suite against a real Postgres — which CI's `verify`
job does not do — surfaced three failures that predate this branch. All three
were tests that only passed by accident of the environment they ran in.

1. **`db: null` was not expressible.** Four services resolved their database
   client with `options.db ?? (DATABASE_URL ? createDb(...) : null)`. `??`
   only falls through on null/undefined, so an explicit `db: null` was
   indistinguishable from "key absent" and an ambient `DATABASE_URL` won
   anyway. `data-governance-svc`, `homework-svc`, `responsible-ai-svc` and
   `status-page-svc` all carried the shape; the check is now `"db" in options`.
   (`problem-session-svc` has the same `??` but never consults `DATABASE_URL`,
   so it has no ambiguity and was left alone.)
2. **`baseline-finalize-e2e.test.ts` never enabled the feature it tests.**
   Every route it drives sits behind the `adaptiveBaselineV2` kill-switch,
   which defaults OFF, so the file answered 503 `feature_disabled` unless
   something ambient had exported the flag — which CI does not. It now sets
   the flag in `before` and restores the prior value in `after`.
3. **`iep-evaluation-notify.test.ts` slept 100ms and hoped.** The dispatch it
   asserts on is I/O — two comms-svc round-trips, a SELECT for the tenant's
   district admins, one round-trip per admin, then the latch UPDATE. Under
   `turbo test` (~100 tasks on one Postgres) the admin SELECT alone exceeded
   the budget and the test asserted mid-flight. Confirmed as a test race, not
   a service defect, by shrinking the sleep to 5ms on an idle machine — it
   then fails one step earlier in the same chain. `settle()` now polls for
   the expected calls with a 15s ceiling, then holds a 250ms quiet period so
   a *late* duplicate still fails the idempotency assertions. Mutation-verified
   both ways: dispatching to one admin instead of two fails `1 !== 2`, and a
   duplicate parent email 150ms late fails `2 !== 1`.
4. **family-svc's invite rate-limit tests wiped each other's state.**
   `resetInviteRateLimitsForTest(db)` deleted every `family_invite%` row, and
   `node --test` runs test files in parallel processes against one database —
   so one file's ten global wipes could land mid-way through another file's
   "11th create is 429" counting loop, which then saw 400 (the caregiver cap)
   instead of 429. The helper now requires the subject ids the test owns and
   throws on a subject-less call, making the global-wipe bug class
   unexpressible. family-svc: 126/126 (+2 intentionally skipped) three runs
   in a row.
5. **The i18n registry's generated mirror had silently drifted.**
   "Touchscreen" and `"{learner} · {status}"` existed only in the generated
   `locales.json`, not in the TypeScript source that generates it — the next
   `gen:json` run would have dropped them and re-opened resolved audit
   findings. Both are now in the source array and the JSON is regenerated
   output again. (Found while resolving the release gate's i18n findings
   against four values from this branch's own localization pass: three were
   verified-correct identicals moved to `IDENTICAL_ALLOWED`, and one was a
   real gap — de now renders "Stufe {level}", matching its own catalog's
   convention, instead of untranslated "Level {level}".)

One finding from these runs is a harness rule, not a defect: the web BFF
keeps its own schema and migration journal, so `apps/web` must get its **own**
database when `DATABASE_URL` is set — pointing the whole monorepo suite at the
single services database makes web's text-id demo seed collide with
packages/db's uuid columns (`invalid input syntax for type uuid:
"tenant-demo"`), landing as an unhandled rejection on whichever suites are
collecting. `apps/web/src/server/db/client.ts` documents exactly this. CI is
unaffected (its `verify` job sets no `DATABASE_URL`); the DB-backed
verification here runs web against a separate `aivo_web_test` database.

## Still not run — and why

| Step | Why not |
| --- | --- |
| iOS build | no macOS runner |
| Maestro execution | `/dev/kvm` absent and no CPU virtualization exposed, so no emulator can start |
| `expo-doctor` | not run |
| Store submission / privacy manifest verification | requires account access; an ops task |

The Maestro flows are therefore **authored, syntax-checked and copy-verified,
but not executed**. No release-critical suite is marked skipped in code — they
have not run here, and that distinction is the point of this table.

The copy verification is not decorative: `audit:e2e` caught a real drift where
`teacher-journey.yaml` waited for `"Your class's graded assignments, by
category."` while the app renders `"Graded assignments for your class, by
category."` — a flow that would have hung on a device until it timed out.

## Residual risks

1. **Offline write coverage is two operations.** Everything else is
   online-required and says so. Extending it needs a per-operation
   server-side idempotency contract.
2. **Scan order follows mount order.** Fine for today's single-column learner
   screens; needs a reading-order pass before multi-column learner layouts.
3. **No visual-regression coverage.** Needs an animation-freeze hook and a
   screenshot runner.
4. **Native external-keyboard switch input is unhandled.** RN does not deliver
   hardware key events to views without a native module. Platform Switch
   Control / Switch Access is fully supported and is the pathway those users
   actually use; this is a documented gap, not a silent one.
5. **The `tar` pin is a build fix, not a security fix.** The advisory that
   motivated the `^7.5.19` override (GHSA-r292-9mhp-454m) lists `<=7.5.20` as
   vulnerable, so pinning to `^6.2.1` buys no security either way — it buys a
   working `expo prebuild`. Revisit when a fixed tar 7 ships.

## Rollout

Staged, in the order the commits landed. Navigation is the highest-risk change
because it touches every screen's entry point — it preserves every existing
screen id, deep link and route-parity row precisely so it can be reverted
independently, and the 16 reducer tests plus the Android-back E2E flow are the
signal to watch.

Localization, typeface, badges and the colour-token migration are low-risk and
independently revertible; the token migration is provably colour-preserving.

## Rollback

Each commit is self-contained and reverts cleanly:

- Navigation (`8f7ce90`) — reverting restores the single-screen router; no
  data, route or deep-link contract changes with it.
- Active learner (`d07ddbc`) — reverting reintroduces the `learners[0]` read.
- Localization (`f0b7f1c`) — catalog additions are additive; reverting the code
  restores English literals and would fail `audit:copy`, which is the intended
  signal.
- Colour tokens (`a8ccbca`) — pure substitution, value-preserving both ways.
- Badge counters (`7bfa586`) — the endpoints are additive; reverting the
  client restores `UNSOURCED_BADGES` and the badges go dark again.
- Typeface / switch access (`db67ef1`), E2E (`9d191f1`) — no runtime coupling.

For a shipped build: OTA rollback via `eas update:rollback` on the `production`
branch. A native rollback requires halting the staged rollout and promoting the
previous binary — see `17-release-and-eas.md`.
