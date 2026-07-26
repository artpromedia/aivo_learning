# Mobile productionization — implementation report

| | |
| --- | --- |
| Branch | `claude/aivo-react-native-productionize-g97u3m` |
| Starting SHA | `1fe3f7bd184c45bfca24f94350919ba595cb872a` |
| Ending SHA | see `git log -1` on the branch (five commits, listed below) |
| Diff | 71 files changed, +5058 / −448 |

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

## Added

- `src/navigation/navState.ts` — pure navigation reducer (16 unit tests).
- `src/navigation/destinations.ts` — per-role navigable sets, derived from the
  nav registry and route-parity table.
- `src/navigation/navBadges.tsx` — live counts from real server reads.
- `src/components/NavChromeBits.tsx` — BackButton, NavGuardDialog,
  `useUnsavedChanges`.
- `scripts/audit-hardcoded-copy.mjs`, `scripts/audit-design-tokens.mjs` — both
  wired into `.github/workflows/mobile.yml`.
- `src/__tests__/nav-state.test.ts`, `src/__tests__/e2e-coverage.test.ts`,
  `src/__tests__/components/two-learner-isolation.test.tsx`.
- Six Maestro flows: teacher/therapist/caregiver journeys, the caregiver
  permission boundary, parent learner-switch, Android back.
- Eighteen documents under `docs/mobile-app/`.
- `badge` / `badgeInk` native tokens in `packages/design-tokens`.
- New message keys across **all ten** locale catalogs (verified: zero missing
  mobile-scope keys in any non-English catalog).

## Commands run, and their exact output

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` (root) | exit 0 |
| `npm ci` (apps/mobile) | exit 0 |
| `npm run typecheck` | **clean, no output** |
| `npm test` | **229 pass, 0 fail, 0 skipped, 0 todo** (baseline was 204) |
| `npm run test:components` | **24 pass, 6 suites** (baseline was 18 / 5) |
| `npm run audit:copy` | **✓ no hardcoded user-visible copy** |
| `npm run audit:design` | **✓ typeface clean**; 410 raw colour literals reported |
| `node scripts/build-tokens.mjs` | regenerated `tokens.css` + `tokens.ts` |
| catalog completeness check | 0 missing mobile-scope keys in all 9 non-English locales |

### Second pass — builds and E2E

An Android SDK/NDK and Postgres were installed and the build actually
attempted, which found two blockers that reading the code could not:

| Step | Result |
| --- | --- |
| `expo export --platform all` | ✅ Android 8.33 MB / iOS 8.47 MB Hermes + web |
| `expo prebuild --platform android` | ✅ — **was broken**; the `tar` override made `@expo/cli` call `.extract` on `undefined`, so `eas build` could not run either |
| Gradle `assembleDebug` | ❌ at one third-party native step; 479 tasks including all Kotlin/Java succeed |
| family-svc badge-counter tests | ✅ 2/2 against a live Postgres |
| `maestro check-syntax` (20 files) | ✅ |
| `npm run audit:e2e` | ✅ 120 asserted strings matched |

Full detail, including the exact prefab CLI command that *succeeds* where AGP
fails, is in `18-build-and-e2e-runbook.md`.

### Still not run — and why

| Step | Why not |
| --- | --- |
| Android APK | AGP's prefab glue rejects packages the prefab CLI accepts with identical arguments — a local toolchain issue, not a repo defect. Diagnosis recorded. |
| iOS build | no macOS runner |
| Maestro execution | `/dev/kvm` absent and no CPU virtualization exposed, so no emulator can start |
| `expo-doctor` | not run |
| Store submission / privacy manifest verification | requires account access; an ops task |

The Maestro flows are therefore **authored, syntax-checked and copy-verified,
but not executed**. No release-critical suite is marked skipped in code — they
have not run here, and that distinction is the point of this table.

## Residual risks

1. **410 raw colour literals across 60 files.** Reported by
   `audit:design`; `--strict` lists them. Each needs a named semantic token and
   a visual check. Until then a theme change does not fully reach mobile.
2. **Offline write coverage is two operations.** Everything else is
   online-required and says so. Extending it needs a per-operation
   server-side idempotency contract.
3. **Two badge sources are dark** — `attention.count`, `notes.due`. No server
   counter exists. Deriving them on-device would fabricate an "overdue" state.
4. **Scan order follows mount order.** Fine for today's single-column learner
   screens; needs a reading-order pass before multi-column learner layouts.
5. **No visual-regression coverage.** Needs an animation-freeze hook and a
   screenshot runner.
6. **Native external-keyboard switch input is unhandled.** RN does not deliver
   hardware key events to views without a native module. Platform Switch
   Control / Switch Access is fully supported and is the pathway those users
   actually use; this is a documented gap, not a silent one.

## Rollout

Staged, in the order the commits landed. Navigation is the highest-risk change
because it touches every screen's entry point — it preserves every existing
screen id, deep link and route-parity row precisely so it can be reverted
independently, and the 16 reducer tests plus the Android-back E2E flow are the
signal to watch.

Localization, typeface and badges are low-risk and independently revertible.

## Rollback

Each commit is self-contained and reverts cleanly:

- Navigation (`8f7ce90`) — reverting restores the single-screen router; no
  data, route or deep-link contract changes with it.
- Active learner (`d07ddbc`) — reverting reintroduces the `learners[0]` read.
- Localization (`f0b7f1c`) — catalog additions are additive; reverting the code
  restores English literals and would fail `audit:copy`, which is the intended
  signal.
- Typeface / switch access (`db67ef1`), E2E (`9d191f1`) — no runtime coupling.

For a shipped build: OTA rollback via `eas update:rollback` on the `production`
branch. A native rollback requires halting the staged rollout and promoting the
previous binary — see `17-release-and-eas.md`.
