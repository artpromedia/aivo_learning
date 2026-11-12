# OD-4: prompt for the native FD-2 lanes and the staging journey

These seven certification paths are open: `ANDROID-01` to `-03`, `IOS-01` to
`-03` and `STG-01` in `docs/release/onboarding-discovery-certification.json`.
They are not a design problem. They need an environment the build agent did
not have. This file is the prompt for the person or agent who has it.

## What was tried in the build environment, and what it showed

| Check | Result |
| --- | --- |
| Hardware virtualization | none: no `/dev/kvm`, no `vmx` or `svm` CPU flags |
| Android emulator | the SDK installs, and a headless Android 11 (API 30, x86_64) image boots in software mode in about 4.5 minutes |
| Emulator speed | one `adb shell input keyevent` took 16 seconds. UI flows with 30 to 60 second waits would time out |
| Maestro CLI | not installable: its release download from GitHub returned 403 in that session |
| App build | not attempted: about 8.7 GB of disk was free after the SDK, too little for a React Native build with the NDK |
| iOS | impossible on Linux |
| Staging | no access, accounts, secrets or test inbox |

So the native runner changes on this branch are proven by jest with a mocked
API only (48 cases in the runner lane, 3,552 in the whole component suite).

## What the runner needs

- The candidate branch `claude/wizardly-cori-c68vxt` (or the commit it is
  merged as) deployed to staging, with service schema
  `0394_baseline_finalization_state` and web schema
  `0074_assessment_actor_scope_outbox_snapshot` applied.
- The Mobile E2E workflow's Android and iOS lanes (`.github/workflows/mobile-e2e.yml`),
  which already have devices, Maestro and the staging secret store.
- The staging fixture controller (`scripts/ops/staging-fixture-controller-core.mts`,
  workflow `provision-staging-e2e-fixtures.yml`).
- A verified test inbox for the staging journey.

All accounts and learners must be synthetic. Never use a real learner record.

## Prompt

Paste this to the agent or engineer with staging and device access.

> You are finishing the release certification for onboarding and Discovery.
> Seven paths are open in `docs/release/onboarding-discovery-certification.json`:
> the six native FD-2 paths and the staging journey. Close them with real runs.
> Do not weaken an assertion, skip a flow or mark a path certified without a
> run.
>
> **1. Deploy.** Deploy the candidate to staging. Confirm the service journal
> head is `0394_baseline_finalization_state` and the web journal head is
> `0074_assessment_actor_scope_outbox_snapshot`. Both migrations are registered
> as unsafe for application rollback in `docs/devops/rollback-runbook.md`; read
> those rows before you deploy.
>
> **2. Provision three synthetic fixtures** in the staging fixture controller,
> following its existing fixture pattern (lease, converge, verify, publish the
> variables). The contracts are in
> `docs/discovery-handoff/FD-2-mobile-fixture-request.md`. This branch adds two
> constraints the controller must meet:
> - the required-teacher account must hold the `TEACHER` role and a verified
>   address. An invitation is now seated or accepted only for an account that
>   holds the invited role;
> - the no-consent learner's consent must be granted in the app by the fixture
>   parent, who must hold a guardian seat for that learner. A teacher or district
>   account cannot record it (`403 CONSENT_AUTHORITY_REQUIRED`).
>
> Publish `MAESTRO_FD2_PARENT_EMAIL`, `MAESTRO_FD2_PARENT_PASSWORD`,
> `MAESTRO_FD2_READY_LEARNER_ID`, `MAESTRO_FD2_NO_CONSENT_LEARNER_ID`,
> `MAESTRO_FD2_REQUIRED_TEACHER_EMAIL`, `MAESTRO_FD2_REQUIRED_TEACHER_PASSWORD`
> and `MAESTRO_FD2_REQUIRED_TEACHER_LEARNER_ID` through the staging secret
> store. Make each fixture's verify step fail when its state is wrong, so a run
> stops at fixtures and not three minutes into a flow.
>
> **3. Promote the flows.** Move the three YAML files from
> `apps/mobile/.maestro/pending-fixture/` to `apps/mobile/.maestro/flows/`
> (their `../helpers/` references stay valid). Run the Maestro flow and testID
> audits. Build the app with Activation V2 enabled, targeting the same staging
> namespace as the fixtures.
>
> **4. Run both native lanes** (Android and iOS) of the Mobile E2E workflow.
> All three flows must pass on each platform with no skip. While you are there,
> exercise on a device what this branch changed in the native runner, which is
> proven only by jest so far: withdraw the fixture parent's consent mid-run
> and confirm the parent is taken to the consent step (a learner session gets
> the waiting screen), then grant it and confirm the same run resumes.
>
> **5. Run the staging journey** with disposable accounts and the verified
> test inbox: sign up, verify the email, add a learner, invite a teacher and
> confirm the invitation email arrives and its link works, record consent,
> complete the parent and teacher instruments, run Discovery to the end,
> finalize, review the profile, start the first lesson.
>
> **6. Record the results.** In
> `docs/release/onboarding-discovery-certification.json`, for the lanes
> `mobile-fd2-android`, `mobile-fd2-ios` and `staging-journey`: set
> `status: "passed"`, the 40-character commit in `sha`, the `schema`, and
> `executed`, `passed`, `failed`, `skipped`; remove `blocker`, `owner` and
> `recovery`. For each path a lane now proves, set `status: "certified"` and
> `blocker: null`, and remove `owner` and `recovery`. Update `release.openPaths`
> and `release.verdict`. Then run:
>
> ```bash
> pnpm onboarding-discovery:certification:structure
> ```
>
> ```bash
> pnpm onboarding-discovery:certification:render
> ```
>
> The first must exit 0. The second rewrites the readable view
> (`docs/e2e/onboarding-discovery-release-certification.md`) from the ledger;
> commit both files. The gate refuses a device path while its flow is still
> under `pending-fixture/`, refuses a lane with a skipped case, and refuses a
> verdict that does not match the paths. A lane that fails stays `failed` with
> its blocker; do not delete the row.

## If no staging or device farm is available

An Android-only run against scratch services is possible on a machine with
hardware virtualization (KVM), about 30 GB of free disk and the Maestro CLI:
build the app with `EXPO_PUBLIC_AUTH_PROVIDER=legacy` and
`EXPO_PUBLIC_API_URL` pointing at a local web BFF, run identity-svc beside the
scratch stack so the sign-in helper works, and seed the three fixtures with
SQL. I did not try this path, so treat it as a plan and not as a verified
procedure. It would certify the three Android paths with scratch services. It
does not replace iOS or the staging journey.
