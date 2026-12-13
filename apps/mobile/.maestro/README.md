# Maestro E2E flows — AIVO super-app

End-to-end UI flows for the Expo/React Native super-app (`appId: com.aivo.mobile`),
written for [Maestro](https://maestro.mobile.dev). They drive the REAL app against a
real backend (`EXPO_PUBLIC_API_URL`): logins hit identity-svc, the Pro subject save
asserts the server's success envelope, and the negative flows assert that RBAC and
tenant scoping actually hold.

## Prerequisites

1. **A built app binary + a device/emulator.** Maestro drives an installed app; it does
   not build one. CI builds come from `.github/workflows/mobile-build.yml`:
   - the `validate` job uploads the Metro bundle export as the
     `mobile-build-export-<sha>` artifact (config/bundle proof — NOT installable);
   - the `native-build-validation` job submits the installable binaries through
     **EAS build** (profiles `preview` / `internal`, internal distribution). Download
     the `.apk` / `.app` from the EAS dashboard for the commit under test, install it
     on the emulator/simulator (`adb install …` / `xcrun simctl install …`).
   Locally, `eas build --profile preview` or `npx expo run:android|ios` produce the
   same thing.
2. **Maestro CLI** — `curl -Ls https://get.maestro.mobile.dev | bash`.
3. **Seeded accounts** in the environment the binary points at (see env vars below).
   The `preview` profile points at `https://staging.aivolearning.com` (see `eas.json`).

## Running

```bash
# Run the standard flows locally.
maestro test apps/mobile/.maestro --exclude-tags persona-acceptance \
  -e MAESTRO_PARENT_EMAIL=… -e MAESTRO_PARENT_PASSWORD=… \
  -e MAESTRO_LEARNER_NAME=… -e MAESTRO_LEARNER_PIN_D1=1 … 

# a single flow
maestro test apps/mobile/.maestro/flows/parent-pro-subject-selection.yaml -e …

# on iOS simulators, skip the airplane-mode flow (setAirplaneMode is Android-only)
maestro test apps/mobile/.maestro --exclude-tags android-only,persona-acceptance -e …
```

`helpers/` holds sign-in subflows used via `runFlow`; they are excluded from the
top-level run by `config.yaml` and are not meant to run standalone.

Use the Mobile E2E workflow’s `persona-acceptance` suite against a staged release
with the seeded Studio tasks. Android runs S8 and S13. iOS runs S13. The selected
learner needs three reserve lessons with the prompts configured as
`MAESTRO_S8_PROMPT_1` through `MAESTRO_S8_PROMPT_3`, and the single-switch task
configured as `MAESTRO_S13_TASK_ID`.

## S14 sponsor voucher and caregiver seat

Run `pending-fixture/persona-s14-sponsor-voucher.yaml` against the staged
candidate. Give each device its own synthetic single-learner household, unused
Pro voucher that requires eligibility attestation, and unused invite address.
Load `MAESTRO_S14_PARENT_EMAIL`, `MAESTRO_S14_PARENT_PASSWORD`,
`MAESTRO_S14_LEARNER_ID`, `MAESTRO_S14_LEARNER_NAME`, `MAESTRO_S14_VOUCHER`,
and `MAESTRO_S14_CAREGIVER_EMAIL` into the session through the fixture store.
The flow is outside the scheduled suites while they lack these fixtures.

```bash
node scripts/ci/run-maestro-with-secure-pin.mjs -- maestro test apps/mobile/.maestro/pending-fixture/persona-s14-sponsor-voucher.yaml
```

For an iOS build with a different bundle ID, use a temporary copy of the
Maestro directory and substitute that ID on the `appId` line in the flow and
its helpers, as the existing device workflow does. The sponsor’s view is on
web. Run the S14 Playwright test against a separate synthetic voucher fixture.

## FD-2 discovery journeys (pending staging fixtures)

The `pending-fixture/` directory is intentionally outside the active lane:
`config.yaml`, the Mobile E2E workflow flow selector, and the Maestro flow and
testID audits select `flows/` and `helpers/`, not `pending-fixture/`. The FD-2
flows therefore cannot run until BD-1 is on staging and the fixtures below are
provisioned. They are not substitutes for a passing staging run.

Required fixtures and variables:

| Flow | Required staging fixture | Variables |
| --- | --- | --- |
| `fd2-assessment-discovery.yaml` | A synthetic learner with guardian consent and no submitted parent assessment; parent has access to the learner. | `MAESTRO_FD2_PARENT_EMAIL`, `MAESTRO_FD2_PARENT_PASSWORD`, `MAESTRO_FD2_READY_LEARNER_ID` |
| `fd2-consent-to-discovery.yaml` | A synthetic learner with a completed parent assessment but no guardian consent; same parent can grant consent in the UI. | `MAESTRO_FD2_PARENT_EMAIL`, `MAESTRO_FD2_PARENT_PASSWORD`, `MAESTRO_FD2_NO_CONSENT_LEARNER_ID` |
| `fd2-teacher-parent-readiness.yaml` | A synthetic learner with an accepted required-teacher relationship, no teacher submission, and no parent submission; teacher and parent are separate accounts. | `MAESTRO_FD2_REQUIRED_TEACHER_EMAIL`, `MAESTRO_FD2_REQUIRED_TEACHER_PASSWORD`, `MAESTRO_FD2_REQUIRED_TEACHER_LEARNER_ID`, `MAESTRO_FD2_PARENT_EMAIL`, `MAESTRO_FD2_PARENT_PASSWORD` |

Use a build with Activation V2 enabled for the assessment checklist entry.
The app binary must target the same staging environment as these fixtures.
Never put credentials in this repository; supply the variables through the
staging E2E secret store. There is no mobile FD-2 functioning-level flow: the
inspected parent-facing mobile learner/profile screens do not expose the raw
functioning level.

After PR #397 is deployed to staging and all three fixture contracts above
exist, move these YAML files from `pending-fixture/` into `flows/` (their
`../helpers/` references remain valid), then run the mobile lane and its normal
flow/testID audits. Do not promote them earlier.

## E2E-10: P4's first lesson after discovery (pending staging fixture)

`pending-fixture/e2e10-p4-first-lesson-after-discovery.yaml` is the mobile twin
of the last step of the web journey "E2E-10 P4 discovery, brain finalization
and first lesson" (`e2e/tests/adaptive-persona.spec.ts`). It is written and has
not been run. The web journey takes the `p4Discovery` learner through discovery
and the guardian's brain approval. This flow then signs that learner in on a
phone, opens the first Today task and checks that the lesson is NON_VERBAL,
shows the AAC symbol board and is completed with single-switch scanning. It
reuses the steps of `acceptance/persona-s13-high-support.yaml`.

It does not drive discovery on the phone. The mobile discovery screen has no
per-choice test ids and no switch scanning yet.

| Flow | Required staging fixture | Variables |
| --- | --- | --- |
| `e2e10-p4-first-lesson-after-discovery.yaml` | The `p4Discovery` learner of `e2e/persona/README.md` after the web journey has run: discovery finished, brain approved, one published one-step compose task that accepts "I want". | `MAESTRO_PARENT_EMAIL`, `MAESTRO_PARENT_PASSWORD`, `MAESTRO_P4D_LEARNER_NAME`, `MAESTRO_P4D_PIN_D1` to `MAESTRO_P4D_PIN_D4`, `MAESTRO_P4D_TASK_ID` |

Run it on a simulator against the candidate build:

```bash
maestro test apps/mobile/.maestro/pending-fixture/e2e10-p4-first-lesson-after-discovery.yaml \
  -e MAESTRO_PARENT_EMAIL=… -e MAESTRO_PARENT_PASSWORD=… \
  -e MAESTRO_P4D_LEARNER_NAME=… -e MAESTRO_P4D_PIN_D1=… -e MAESTRO_P4D_PIN_D2=… \
  -e MAESTRO_P4D_PIN_D3=… -e MAESTRO_P4D_PIN_D4=… -e MAESTRO_P4D_TASK_ID=…
```

Move it into `acceptance/` once the fixture exists and the run passes.

## Homework Helper variants (CC-1, tag: `unscheduled`)

Two variants of journey `homework-open-session-start` (finding E2E-02) are
written and have not run on a device:

| Flow | Covers | Needs |
| --- | --- | --- |
| `homework-typed-entry-guided.yaml` | The typed `homework.ready` assignment opens with its three studio phases; the helper answers a hint request with a coaching reply; a request for the answer gets a reply that does not state the result of 12 + 7. | `MAESTRO_ASSIGNMENT_ID` with the fixture's default problems, and a tenant whose typed homework chat can be served (an owned model, or the hosted backup inside the window with guardian `third_party_ai` consent). |
| `homework-photo-unavailable-typed-entry.yaml` | With photo reading unavailable, the intake shows `homework-photo-unavailable`, no camera or gallery control, and a typed problem is detected with no error state; the flow then rejects the intake. | An environment where `GET /api/tutors/homework/capabilities` answers `ocr: "unavailable"`, and a learner profile with a typed path. |

Both are tagged `unscheduled` (`UNSCHEDULED_TAGS` in `scripts/e2e-plan.mjs`):
every planned lane excludes them on both platforms. They write learner
alpha's homework state, so they belong to the `learner-work` group, and that
unit has no room left in its lease window. Run them by file, through the
secure PIN wrapper:

```bash
MAESTRO_LEARNER_PIN=… node scripts/ci/run-maestro-with-secure-pin.mjs --require-pin -- \
  maestro test apps/mobile/.maestro/flows/homework-typed-entry-guided.yaml \
  -e MAESTRO_PARENT_EMAIL=… -e MAESTRO_PARENT_PASSWORD=… \
  -e MAESTRO_LEARNER_NAME=… -e MAESTRO_ASSIGNMENT_ID=…
```

Remove the tag once each flow has a lane and a measured timing baseline.

## Learner quiz submit and Supports check-in (RT-13, RT-04, tag: `unscheduled`)

Two learner flows from the 2026-12-05 launch red team are written and have
not run on a device:

| Flow | Covers | Needs |
| --- | --- | --- |
| `learner-quiz-take-submit.yaml` | An answered quiz asks before the learner leaves; the answer survives an app kill and relaunch; submitting with a question unanswered reviews first, and "Submit anyway" grades it. | `MAESTRO_QUIZ_ID` as the unsubmitted `quiz.assigned_unsubmitted` fixture. The flow submits it, so run it after the `deeplink-learner-quiz-*` flows or before a fixture reset. |
| `learner-special-needs-feelings.yaml` | Supports opens from the learner menu with the reading word; a "Worried" check-in offers a calm break and "Tell a grown-up", which only tells the learner to find an adult. | The fixture learner. The flow adds one append-only check-in that nothing resets. |

Both are mapped to the `learner-work` group with composed timing bounds
(`COMPOSED_FLOW_BOUNDS` in `scripts/e2e-timing-baseline.mjs`) and tagged
`unscheduled`. Run them by file through the secure PIN wrapper, as above,
with `MAESTRO_QUIZ_ID` for the quiz flow. Remove the tag once each has a lane
and a measured timing baseline.

## Reliable typed text entry

Fields typed through `helpers/type-verified.yaml` must be uncontrolled with a stable `defaultValue`: use a string literal or an `initial*` value captured once. RN re-sends a state-bound default on every render, making it behave as controlled and allowing iOS to reorder typed text; the contract test enforces this.

Conditionally mounted fields must restore the current form state when they remount. The school search `Field` captures its `initialValue` once per mount and uses that snapshot as the native input's `defaultValue`, preserving location and district-name searches across schooling-mode changes without re-sending each edit.

Use `helpers/reveal-learner-chip.yaml` before selecting a learner chip; its
scroll passes search both directions within `learner-switcher`. The final slow
drag and assertion compare the chip's top with the `shell-body-<role>` viewport
top, catching iOS chips clipped beneath the fixed header. Maestro resolves
relative filters inside a `childOf` parent's subtree, so never combine `childOf`
with `below`, `above`, `leftOf`, or `rightOf`. Keep the subsequent selected-state
and learner-scoped content assertions; finding a chip alone does not prove a switch.

## Lesson walks

The completion, recovery and Lesson Lock walks handle both `lesson-*` controls
and native `band-check` activities. They use `helpers/submit-lesson-band.yaml`
for initial and retry attempts. It arms a disabled Check the way a learner
would (steps an adjuster, types an area into the coordinate plane, picks the
first evidence sentence or the first word of a print reader), reveals a Check
below the fold with drags in the column's right gutter (a drag that starts on
a text field does not scroll on Android), and submits through the normal
server-scored Check action. The header of the helper lists every band kind
and how it is armed. Never read an answer key or bypass the server verdict.

`helpers/reveal-lesson-start.yaml` declines a resume offer and reveals the
welcome card's Start on every form factor; the caller taps it and asserts the
step root. The recovery walk still stops
at `lesson-finish-armed` before taking the device offline.

A step can mount a teaching studio in place of the shell's controls. Each walk
calls `helpers/drive-teaching-studio.yaml` at the top of every iteration: it
steps through the model beats, answers the guided task with the visible
controls (no key is on the wire; a wrong pick only raises a hint) and hands the
step back with `teaching-done`. It covers the two studios Nova's lessons mount.
A walk pointed at another tutor's domain studio needs that studio's controls
added to the helper first.

Do not centre tutor-card reveals: iOS can overscroll a card beneath the fixed
header while still reporting it visible. `helpers/assert-lesson-tutor-unlocked.yaml`
uses the same bounded viewport guard as the learner-chip helper before checking
entitlement; keep it immediately before the card tap.

Phones dock Support below the lesson column (`lesson-support-fab-slot`), and iOS
reports column rows clipped behind it as visible, so a bare tap lands on the bar.
Every `lesson-advance` tap, and the band helper's `band-check` branch, first runs
`helpers/settle-docked-lesson-control.yaml`. It drags the column's right gutter
until the control's top clears the slot, then once more. That is safe only
because `lesson-next`, `lesson-advance`, `band-check` and a teaching studio's
button row end their content. The
helper runs on iOS only, and only when the slot is visible.

## Auth doors

iPadOS can show "Save Password?" long after a password submit, as a remote alert
that hides the app's whole accessibility tree. `helpers/legacy-door.yaml` runs
`helpers/dismiss-remote-save-password.yaml` before its retry re-opens the door,
and again before its final hard wait. The helper taps the alert's left
(dismissive) button only when neither auth root is visible and no "Open in"
confirmation is pending.

## Required environment variables

Placeholders only — **never commit real credentials**. Pass them with `-e` (or export
them; Maestro injects `MAESTRO_*`-prefixed shell variables into flows).

| Variable | Used by | Meaning |
| --- | --- | --- |
| `MAESTRO_PARENT_EMAIL` / `MAESTRO_PARENT_PASSWORD` | parent/billing/offline/cross-tenant flows **and every learner flow** | Seeded parent account. For the subject flow it must guard a learner on an **active Pro plan**. Learner flows need it because the profile picker renders from device memory that only a parent sign-in creates (`helpers/learner-sign-in.yaml` bootstraps parent → sign out on this device → picker). |
| `MAESTRO_CAREGIVER_EMAIL` / `MAESTRO_CAREGIVER_PASSWORD` | `login-caregiver` | Seeded caregiver account. |
| `MAESTRO_TEACHER_EMAIL` / `MAESTRO_TEACHER_PASSWORD` | `login-teacher` | Seeded teacher account. |
| `MAESTRO_THERAPIST_EMAIL` / `MAESTRO_THERAPIST_PASSWORD` | `login-therapist` | Seeded therapist account. |
| `MAESTRO_LEARNER_NAME` | learner flows | First name on the learner profile tile (a learner of the seeded parent). |
| `MAESTRO_LEARNER_PIN_D1..D4` | learner flows | The learner's 4 PIN digits, one per variable (the PIN pad is tap-only, so the digits are tapped individually). |
| `MAESTRO_LEARNER_ID` | `rbac-learner-denied-parent-billing` | The seeded learner's id (used inside the denied deep link). |
| `MAESTRO_PRO_SUBJECT` | `parent-pro-subject-selection` | An eligible, currently **unselected** Pro subject name (e.g. `Science`). The flow toggles it on, saves, then reverts. |
| `MAESTRO_INVITE_TOKEN` | `push-deeplink-open` | A seeded invitation token (identity or collaboration invite). |
| `MAESTRO_COLLAB_INVITE_TOKEN` | `collaboration-invitation-acceptance` | Leased existing-account collaboration token; never print or interpolate into names. |
| `MAESTRO_COLLAB_EMAIL` / `MAESTRO_COLLAB_PASSWORD` | `collaboration-invitation-acceptance` | Addressed collaboration recipient and derived fixture password. |
| `MAESTRO_CARE_TEAM_INVITE_EMAIL` | `care-team-invitation-access` | Recipient address for the real CareTeam invite/revoke leg. |
| `MAESTRO_BASELINE_LEARNER_ID` / `MAESTRO_BASELINE_LEARNER_NAME` | `baseline-handoff` | Per-namespace learner with no baseline. |
| `MAESTRO_NOTIF_SESSION_ID` / `MAESTRO_NOTIF_LEGACY_ID` | `messages-notification-destinations` | Session-destination and legacy notification row ids. |
| `MAESTRO_SESSION_ID` | `session-review` | Completed learner.alpha lesson-shell session id. |
| `MAESTRO_FOREIGN_LEARNER_ID` / `MAESTRO_FOREIGN_LEARNER_NAME` | `cross-tenant-denial` | A learner id + display name seeded under a **different tenant** — the name is the leak marker that must never render. |
| `MAESTRO_CLERK_EMAIL` / `MAESTRO_CLERK_OTP` | `clerk-adult-signin`, `clerk-email-wrong-code` | A Clerk **test-mode** address (`…+clerk_test@example.com`) and the instance's fixed test OTP (`424242`). See the Clerk section below. |

## Clerk adult sign-in (tag: `clerk`)

The `clerk`-tagged flows cover the adult lanes end to end:

| Flow | Covers | Needs staging fixtures? |
|---|---|---|
| `clerk-adult-signin` | Happy path: unified start → email → test OTP → AIVO exchange → signed-in root | Yes (seeded Clerk account); also tagged `clerk-live-network` |
| `clerk-email-wrong-code` | An incorrect code fails honestly (app error banner, enumeration-safe copy) and stays recoverable | Yes (same account); also tagged `clerk-live-network` |
| `clerk-start-methods` | Which lanes the build advertises — and that phone/SMS stays **dark** without the flag | No |
| `clerk-navigation-back` | Every lane is escapable back to the start screen (no dead ends) | No |
| `clerk-password-escape` | Password lane's "email me a code instead" hatch | No |
| `clerk-learner-toggle` | The ADR 0022 boundary: a learner reaches the PIN world from the Clerk start, untouched by Clerk | No |

Four of the six need no staging fixtures at all, so they keep proving the
auth surface even when seeded accounts rot.

The two fixture-backed flows also carry the **`clerk-live-network`** tag: they are
the only flows that require live Clerk Frontend-API round-trips at run time
(send-code, verify). CI excludes that tag **on iOS only** (the `ios_tags` plan
in `.github/workflows/mobile-e2e.yml`): on the GitHub macOS runners, iOS
URLSession opens QUIC-only (UDP/443) connections to the Clerk host that never
fall back to TCP, so Clerk SDK initialization never completes — an environment
constraint, not an app defect, accepted as a coverage tradeoff. Android
executes both flows against the same instance and carries the full
Clerk→exchange chain coverage; the other four `clerk`-tagged flows still run
on iOS. The workflow comment holds the evidence and the re-enable condition.

**Not device-automatable** (deliberately uncovered, asserted only as
present on the start screen): social OAuth and enterprise SSO both hand off
to an external browser/IdP, and passkeys need platform biometrics. MFA
needs an enrolled second factor on the fixture account — worth adding once
one is seeded.

The seeded Clerk account is provisioned by the **Seed Clerk E2E test user**
workflow; without it the sign-in lane falls through to sign-up, which the
instance's bot protection blocks on native (see the web hand-off screen
`auth-clerk-web-signup-screen`).

`clerk-adult-signin.yaml` is tagged `clerk` and must only run against a build
whose profile sets `EXPO_PUBLIC_AUTH_PROVIDER=dual|clerk` **and** a `pk_test_…`
publishable key for a Clerk instance with test mode enabled (ADR 0022 — never
a production instance). Everywhere else, exclude it:

```bash
maestro test apps/mobile/.maestro --exclude-tags clerk -e …
# On a Clerk-configured runner:
maestro test apps/mobile/.maestro/flows/clerk-adult-signin.yaml \
  -e MAESTRO_CLERK_EMAIL=jane+clerk_test@example.com -e MAESTRO_CLERK_OTP=424242
```

Clerk test mode short-circuits real email delivery for `+clerk_test`
addresses and accepts the fixed code, so no mailbox automation is needed; the
AIVO exchange (`/api/auth/clerk/exchange`) still runs for real against the
seeded backend — the flow proves the whole chain into the signed-in shell.

## Flow inventory

| Flow | What it proves |
| --- | --- |
| `login-parent` / `login-caregiver` / `login-teacher` / `login-therapist` | Each adult persona's real email/password sign-in lands on that role's home surface. |
| `login-learner` | Learner profile-tile + real PIN verification (identity-svc `pin-login`) lands in the kid shell. The helper first signs the seeded parent in and back out on-device (that is what populates the picker — `src/familyDevice.ts`). |
| `learner-lesson-complete` | Happy path: tutor picker → adaptive lesson-shell session → server-acknowledged completion → summary screen. |
| `parent-pro-subject-selection` | The new Pro subject workflow: Settings → Billing → per-learner **Manage learning plan** → toggle subject → Save → asserts the banner that renders **only after the server confirmed the `PUT /api/billing/learners/:id/subjects` write** (then reverts). |
| `offline-resume` | (Android-only) Cold start offline resumes the persisted session; data screens fail loud offline; in-place retry recovers once back online. |
| `push-deeplink-open` | The push/email payload URL (`aivo://accept-invite?token=…`) opens the invitation surface via the same Linking handler a notification tap uses; malformed links degrade to a no-op. |
| `rbac-learner-denied-parent-billing` | Negative RBAC: a learner session cannot reach parent billing by deep link (custom scheme or universal link) — no billing UI renders, learner stays in the kid space. |
| `cross-tenant-denial` | A parent deep-linking at another tenant's learner id sees nothing of that tenant: no detail, not in the roster, no plan data (server-side tenant scoping). |
| `collaboration-invitation-acceptance` | Android collaboration token gate, addressed sign-in, acceptance destination, and consumed replay. |
| `care-team-invitation-access` | Real CareTeam invite/revoke surface and caregiver permission boundary; exact member acceptance requires email interception. |
| `iep-lifecycle` | Teacher IEP authoring transition and parent review/signature evidence. |
| `baseline-handoff` | Parent readiness handoff and learner baseline resume after relaunch. |
| `messages-notification-destinations` | Notification destination navigation, server read state, and legacy no-link row. |
| `session-review` | Completed session review and honest not-found deep link. |
| `classroom-sync` | Teacher weekly classroom freshness/results card and web handoff; no mobile sync trigger exists. |
| `parent-curriculum-sources-plans` | (Android, verified-link entry) Parent Curriculum tab: this week's effective sources answer with a known source kind; the weekly plans panel loads, offers the add control to the guardian, and its composer refuses an empty save; Cancel and the toggle close it. Never saves. |
| `homework-typed-entry-guided` / `homework-photo-unavailable-typed-entry` | (unscheduled, written not run) CC-1 variants of `homework-open-session-start`: a typed assignment is coached without the answer; with photo reading unavailable the intake offers no photo control and typed entry works. See "Homework Helper variants". |
| `learner-quiz-take-submit` / `learner-special-needs-feelings` | (unscheduled, written not run) RT-13: the quiz leave guard, answers kept across a relaunch, and review-then-submit. RT-04: Supports from the learner menu and a Feelings check-in that offers a calm break and a grown-up. See "Learner quiz submit and Supports check-in". |

Both learner-edit deep-link flows scroll to **Save changes** after the date-of-birth
and grade controls. They assert the writable form but never submit it.

The `baseline-handoff` learner must have an unfinished canonical onboarding
baseline. Parent home prefers that projection over legacy brain readiness and
roster status, while retaining the guardian-consent and required-input gates.
A missing first-run CTA is not satisfied by the normal active-home actions.

## Parent weekly plans

`parent-curriculum-sources-plans` reads learner alpha's effective sources and
weekly plans and cancels the composer, so it needs only `parent.primary` and
`learner.alpha`. What it does NOT prove, and what only a device run can:
that the panels render on a real screen and scroll into reach, that the
staging effective-sources read answers (a degraded read fails the flow), and
that the composer's validation shows. It does not run on the iOS simulator:
its entry is the verified app link, and the iOS nightly plan has no shard
left for it (`MAX_SHARDS.ios` in `scripts/e2e-plan.mjs`).

A save → "Your weekly plan" in effective sources → remove round trip is not
written yet. It needs a fixture alias that does not exist: one that converges
learner alpha to no parent weekly plan for the current week before the flow
runs and holds a `learner.alpha.weekly-plans` mutation domain, so a plan left
by a failed run cannot change what another lane's effective-sources read
shows. Add the alias to `e2e/fixtures/required-state.yaml` (and the
controller) first, then the flow and its journey group.

## Push-notification taps

Maestro cannot tap a real OS push notification cross-platform. Notification taps and
deep links converge on the same `Linking` handler in `App.tsx` (expo-notifications
response → payload URL), so `push-deeplink-open` exercises the identical code path
with `openLink`. If a device farm with notification support is available, the same
assertions apply after a real tap.

## School admin & district admin

There are **no mobile flows for school_admin / district_admin, deliberately**: the
super-app has no surfaces for those roles. `routeParity.ts` scopes mobile parity to
learner / parent / caregiver / teacher / therapist; there is no admin entry in
`nav.ts`, no admin screens, and no `mobile.pages.<admin>` i18n content — an admin
who signs in (mobile auth maps `NONPROFIT_ADMIN`/`FOUNDATION_ADMIN` → `district_admin`
and there is no hard login gate) lands in the generic adult shell with no admin
content rather than being blocked. Their real consoles are the web-only
`/admin/school` and `/admin/district` routes. Writing Maestro flows against
non-existent screens would fake coverage; if those surfaces ever ship on mobile, add
`login-school-admin` / `login-district-admin` flows here following the
`helpers/adult-sign-in.yaml` pattern.

## Known-failure ledger

`known-failures.json` lists each flow that is known to fail in Mobile E2E, so a new
failure stands out in a run that is already red. It never passes a failing flow, takes
a flow out of a lane or retries anything: a flow in the ledger still fails its lane
and the run.

Each entry has:

| Field | Meaning |
| --- | --- |
| `flow` | The flow's file name without `.yaml`. The file must exist under `flows/`. |
| `platforms` | Optional: `android`, `ios` or both. Left out, the entry covers both. |
| `message` | Optional: text the failure message must contain. A failure of the same flow with a different message is reported as new. |
| `cause` | One or two sentences on why it fails. |
| `issue` | The GitHub issue or pull request that tracks the fix. |
| `owner` | Who is fixing it. |
| `added`, `expires` | Dates as `yyyy-mm-dd`. An entry runs at most 30 days. |

What reads it (`scripts/ci/mobile-e2e-known-failures.mjs`):

- Every shard and device job of `mobile-e2e.yml` writes a section to its job summary:
  new failures first, then failures the ledger covers with their cause, link, owner and
  expiry, then flows that were never executed, then entries whose flow passed in that
  lane and can be removed. A lane with nothing to report writes nothing.
- The `mobile-e2e-verdict` job fails the run when an entry is past its expiry date.
  Fix the flow and remove the entry, or renew it in a reviewed commit that says why it
  still fails.
- `ci.yml` (`verify-static`) fails a pull request when the ledger is malformed or names
  a flow that does not exist. There an entry past expiry is a warning only, so it does
  not block unrelated changes.

Add an entry only for a failure seen in a run, with the run named in `cause`. Remove
it as soon as the flow passes on every platform the entry names.

```bash
node scripts/ci/mobile-e2e-known-failures.mjs validate
node scripts/ci/mobile-e2e-known-failures.mjs label path/to/journal.jsonl --summary summary.md
```
