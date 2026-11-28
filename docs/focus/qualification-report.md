---
status: archived
owner: release-engineering
last_verified: 2026-11-27
---

> **Archived on 2026-11-27.** Historical record, kept for reference. It is not current guidance and may contradict the code. Current documentation is indexed in `docs/README.md`.

# AIVO Focus — qualification & candidate report

Audit F01 (initial-release exclusion is intentional) and F12 (browser +
hardware release proof incomplete; static PR jobs cannot establish hardware
or distribution readiness). This report states, per surface, exactly how
far the candidate has come and what external input each remaining step
needs. It approves nothing and signs nothing on an operator's behalf.

## Readiness ladder (four independent rungs)

A surface is only as ready as its **lowest** unmet rung. Green static PR CI
establishes the first rung and never the others.

| Rung | Means | Established by |
|---|---|---|
| **code-ready** | The logic is implemented and honest under test (typecheck, unit/contract, truth-lint). | This repo's CI on the candidate SHA. |
| **build-ready** | A real signed binary/image containing the native additions can be produced. Native code needs a NEW build — never OTA JS alone. | An EAS build / AOSP image job, not a PR. |
| **externally-approved** | The platform owner granted what only they can grant (Apple Family Controls distribution entitlement; App Store / Play review; store product approval). | Apple/Google, recorded in the fail-closed ledgers. |
| **physically-qualified** | The behaviour was proven on real hardware/browsers at the candidate SHA, evidence fresh and candidate-bound. | Recorded runs in `focus-certification-evidence.json` / `focus-browser-matrix.json` / `os/aivoos/release-evidence.json`. |

Nothing in this report or in any script flips a rung. The ledgers are
fail-closed: absent evidence renders as PENDING/BLOCKED, never as a pass.

## Candidate

- **Base**: `dd2fa5de` (the audit's pinned commit).
- **Focus repair set** (this program, in execution order): pairing trust
  boundary (F02/F07) · lifecycle unification (F05/F06/F08/F13) · web truth +
  browser sessions (F10/F11) · AivoOS qualification hardening (F12) · native
  session/duration/evidence (F08/F09) · iOS shield lifecycle + truthful help
  (F04/F13) · learner-device setup journey (F02/F03/F09).
- **Release scope preserved (F01)**: the first store release still EXCLUDES
  Focus. `MOBILE_RELEASE_PROFILES = ["initial", "focus-future"]`;
  `FIRST_RELEASE_EXCLUDED_ADDON_IDS = [focus]`; `EXPO_PUBLIC_FOCUS_ENABLED`
  is `false` in `production` and `true` only in `production-focus-future`;
  every web `AIVO_FEATURE_FOCUS_*` default is off and fail-closed behind the
  tenant resolver (kill > tenant override > env default). This report does
  NOT enable anything; production enabling/submission is a separate reviewed
  release operation after the prerequisites below are actually satisfied.

## Per-surface status

### Web browser Focus (F10/F11)
- **code-ready: YES.** Browser-owned session (table, service, routes, hook),
  guard bound to the browser session only, scope always `tab`, absolute
  server deadline, `BroadcastChannel` single-owner, `pageshow`/`visibility`/
  `freeze`/`online` handling, pre-symbolic guard reachability, focus trap,
  parent loading/error/stale-deadline states. Web focus battery green;
  `audit:focus-truth` binds every claim to the capability enum.
- **build-ready: N/A** (ships with the web app).
- **externally-approved: N/A.**
- **physically-qualified: NO — the honest gap.** The three-engine automated
  journeys and the named physical browser matrix are recorded fail-closed in
  `docs/release/focus-browser-matrix.json` (all lanes `pending`). Viewport
  emulation is explicitly not accepted as a pass. Base-fallback lanes (no
  Fullscreen API / no Wake Lock) must still complete the journey. Published
  limits (iOS browsers are all WebKit; tab-scope only) live in that ledger.

### Android — standard pinning & managed lock task (F05/F06/F08/F09)
- **code-ready: YES.** One admission/ownership/delivery lifecycle; typed
  denials settle engaged protection; one native lock owner; the release
  command rail completes with durable retries and terminal convergence;
  native session policy restore (no `if_whitelisted` re-lock into an unowned
  session); native duration safety (persisted operation/deadline, non-JS
  watchdog + inexact while-idle alarm, reboot/clock handling); durable
  capability snapshot + focus-test evidence keyed to build/patch/owner
  (`lastFocusTestPassed` is never hardcoded). Mobile suite green; tsc clean.
- **build-ready: PENDING (blocked locally, not in CI).** The Kotlin changes
  (`modules/lesson-lock`) need an EAS Android build; no Android SDK in the
  authoring environment, so they are source-reviewed here and compile-
  verified by the next native build. The OTA gate already classifies
  `modules/**` as native-affecting, so this cannot ship as JS alone.
- **externally-approved: PENDING** — Play product approval for the Focus
  add-on (`aivo.focus.monthly`); no live Play record exists in the initial
  release by design.
- **physically-qualified: NO.** Targets `managedAndroidDeviceOwner` and
  `standardAndroidPinning` in `focus-certification-evidence.json` are
  `pending`; runbooks (with the F08/F09 orphan-lock and non-JS-deadline
  fault cases) in `docs/focus/certification.md`. Requires a physical Device
  Owner tablet and an unmanaged phone/tablet.

### iOS — Family Controls shielding (F03/F04/F13)
- **code-ready: YES.** Durable operation model (generation-suffixed
  activities, absolute deadlines) shared by sessions and self-tests;
  extension callbacks act only for the owning generation and never past the
  deadline; test intervals get durable cleanup (force-quit-after-test no
  longer strands shields); honest self-test verdict (read-back + schedule +
  extension + verified clear); evidence invalidated on selection/auth change;
  16-minute unattended floor exposed to the UI; truthful shield help
  ("Ask an adult nearby", localized en/ja/fr/pt/de) recording a durable App
  Group marker rather than claiming a sent request. Surface suite green.
- **build-ready: PENDING (blocked locally).** Swift compiles only under
  Xcode (EAS/CI); source-reviewed here. Native additions require a new
  signed binary.
- **externally-approved: BLOCKED on Apple.** The Family Controls
  DISTRIBUTION entitlement (`com.apple.developer.family-controls`) must be
  granted for the app AND all three extensions. Recorded fail-closed as
  `appleFamilyControlsDistributionEntitlement` in
  `docs/release/focus-external-requirements.json`; until granted, TestFlight
  signing fails and `AIVO_FEATURE_FOCUS_IOS_SHIELDS` stays false. Development
  builds work without it — that is the dev certification target.
- **physically-qualified: NO.** `iosFamilyControlsDev` (dev entitlement) is
  runnable now on a dev-signed device; `iosTestFlightDistribution` is
  correctly not runnable until Apple grants the entitlement — do not
  substitute a development build. Runbooks carry the F04 force-quit,
  stale-callback, and short-deadline fault cases.

### AivoOS / AIVO Pad (F12)
- **code-ready: YES.** Smoke ship tier is unreachable without `INSTRUMENTED=1`
  and both lock-task probes (engage → LOCKED, force-stop → NONE); structured
  JSON report with a per-step ledger and identity bindings; CI forces the
  suite and validates the report instead of trusting exit 0; tiering
  self-test (fake-adb) runs on every PR; the certification validator binds to
  the candidate SHA and enforces a freshness policy.
- **build-ready: PENDING (external).** A real AOSP image needs the ODM BSP,
  and the Cuttlefish/hardware jobs need a self-hosted runner with `/dev/kvm`
  — neither exists on GitHub-hosted runners (documented in `aivoos-ci.yml`).
- **externally-approved: BLOCKED (external deliverables).** ODM BSP, AVB
  keys, HSM signing — the milestone items in
  `docs/devices/aivoos-release-readiness.md`, fail-closed.
- **physically-qualified: NO.** `aivoPadUserBuild` and the AivoOS evidence
  ledger are pending; `pnpm aivoos:evidence` fail-closes (exit 3) until real
  runs land.

### Billing & entitlement (F01, unchanged by this program)
- **code-ready: YES.** Store rails (Apple/Play), Stripe-origin manage
  routing, Pad-included (no checkout) and enterprise inclusion, purchase/
  restore/pending/refund/grace states, cross-store duplicate prevention,
  learner switch — all re-read the SERVER entitlement before claiming
  activation. Provenance-gated Pad inclusion (F07) means capability telemetry
  can no longer manufacture a bundled-hardware entitlement. Focus does not
  alter base Pro/Premium subscriptions.
- **externally-approved: PENDING** — store product records for
  `aivo.focus.monthly` do not exist in the initial release by design; IDs in
  source are not live credentials or product approval.

## Concrete external inputs still required

1. **Apple Family Controls distribution entitlement** (app + 3 extensions) —
   Apple Developer portal. Blocks iOS TestFlight/production shielding.
2. **App Store & Play review** of the `focus-future` binary, and store
   product approval for `aivo.focus.monthly` on each store separately.
3. **AivoOS externals** — ODM BSP acceptance, AVB key ceremony, HSM signing
   config; then a self-hosted AOSP/Cuttlefish runner for image + smoke.
4. **Physical devices/browsers** for the certification runbooks and the
   browser matrix — none can be satisfied by emulation.

## Operator action items surfaced by this pass

- **EAS profile store selection (F12 "shared profile must not select the
  wrong store").** `production` and `production-focus-future` both set
  `EXPO_PUBLIC_DISTRIBUTION: "play"`. For the iOS build of a shared profile
  that is the wrong store; verify Android and iOS submit configs resolve
  their own store before any `focus-future` submission. Flagged, not changed
  — distribution wiring is a reviewed release operation, never a side effect
  of a code fix.

## Staged flags (what a future GA flips, and in what order)

Per `docs/focus/rollout.md`. NEW-start gates only; replay/terminal are
exempt, so no flip ever strands an active session:
`AIVO_FEATURE_FOCUS_SESSIONS` → `AIVO_FEATURE_FOCUS_SESSION_V2_PROTOCOL` →
per-tier (`FOCUS_ANDROID_PINNING`, `FOCUS_MANAGED_ANDROID`,
`FOCUS_IOS_SHIELDS`), each gated on its surface reaching
physically-qualified. Mobile: build and submit the `focus-future` profile
(`EXPO_PUBLIC_FOCUS_ENABLED=true`, `AIVO_FOCUS_IOS=1`) — a native binary,
not an OTA push.

## Rollback & active-session recovery

- **Kill switches**: `AIVO_KILL_FOCUS` (family-wide) and per-flag
  `AIVO_KILL_FOCUS_<SUFFIX>` — precedence kill > tenant override > env
  default. A kill blocks NEW starts and never strands a running session.
- **Active sessions always settle** through completion, verified adult
  release (request → delivered → device-acknowledged → native-verified), or
  the lazy max-duration/offline expiry that is the final guarantee on every
  platform — including the new native watchdog/alarm (Android) and
  DeviceActivity interval cleanup (iOS) that run without the JS thread.
- **Emergency exit, breaks, read-aloud, AAC, switch-scanning** are never
  flag-gated.

## How to read this report against the ledgers

Run `pnpm readiness:ops-report` (Focus section), `pnpm aivoos:evidence`, and
`pnpm focus:certification --sha <candidate> --max-age-days 30`. Any surface
whose ledger lane is not a fresh, candidate-bound `passed` is, by this
report's ladder, NOT physically-qualified — regardless of green PR CI.
