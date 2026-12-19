# Mobile E2E fixture-lease authority — model, trusted-PR behavior, migration plan

Companion to the fixture-authority response (branch
`claude/mobile-e2e-fixture-secrets-rinnz9`; observed baseline main
`74f74879fb77de2316f9446d614751b0090b1cbd`, post-deploy run 33433327407) and
to `docs/mobile-app/27-credential-exposure-2026-08-31.md` (the P0 companion).

## 1. The proven problems this closes

1. The trusted PR lane ran semantic fixture health but **skipped
   convergence**, renewing only the identity invitation — so PR health
   validated **stale repository-variable IDs and previously consumed mutable
   state** (401 Invalid PIN; a missing not-started lesson run) while the
   non-PR lane's converge was the only producer of the authoritative
   manifest.
2. Android and iOS depended on **shared mutable staging identities**, with a
   per-ref GitHub concurrency group that can never isolate globally shared
   fixtures: two different PRs (or a PR racing the nightly) could still
   mutate the same learner.
3. The iOS shard split let the **billing** flows mutate the tenant-scoped
   subscription context that tutor-svc's learner-entitlement projection
   reads, while another shard's learner flows rendered from it (run
   33433327407: every tutor locked at 21:14 after the tenant context was
   proven pro-entitled at 21:01 — the two reads hit **different stores**).

## 2. The runtime fixture contract (manifest schema v3)

One authoritative leased runtime manifest per run, produced by the
controller's `converge` and adopted fail-closed by every device job:

| field | contract |
|---|---|
| `schemaVersion: 3` | consumers refuse any other vocabulary (v3 added `readiness` and the `not-selected` entry status) |
| `readiness` | aggregate verdict, distinct from `stateHashes.converged`: `ready` only when every required alias verified and no blocking postcondition failed; adoption refuses anything else |
| `fixtureRevision` | must equal the checkout's `required-state.yaml` revision |
| `releaseSha` | the exact deployed 40-hex release; consumers refuse any other (local runs carry all-zeros, never adoptable) |
| `generation` | strictly increasing per producing run; recorded in every lane-result |
| `lease.leaseId` / `issuedAt` / `createdAt` / `expiresAt` / `leaseOwner` / `lane` | the run lease; adoption refuses an expired lease or another run's owner |
| `identity` | tenant id, parent actor id, exact learner ids per alias |
| `resolvedEnv` | non-secret `MAESTRO_*` bridge incl. the **exact not-started lesson-run id** (`MAESTRO_LESSON_RUN_ID`) and the **contract-selected lesson tutor slug** (`MAESTRO_LESSON_TUTOR_SLUG`) |
| `entries[]` | per-alias verification + expected entitlement state; invitation metadata as `sha256:<12>` fingerprints — **never token values** |
| `checksums` | `requiredState` (contract text) + `resolvedEnv` (content); adoption recomputes and refuses a mismatch |

Secrets (PINs, passwords, tokens, raw invitations) never enter the manifest:
the schema's secret-name refusal, the serializer's self-scan, and the
adoption-side re-filter are all still in force.

**Consumption (every mobile job):** download → `adopt-fixture-manifest`
verifies schema/revision/release/owner/expiry/checksum **fail-closed** →
exports the safe resolvedEnv + `MANIFEST_DIGEST` (sha256 of the artifact
file) + `MANIFEST_GENERATION` → `e2e-lane-result` records both, so every
lane's evidence names the exact generation it executed against. There is no
repository-variable fallback left on any lane.

## 3. Trusted-PR behavior

Same-repo PRs run the full protected chain: release verification
(consistency mode against current staging) → fixture-route diagnosis →
**scoped converge** (`--only` = the aliases the selected suite's flows
actually read, flow-YAML-derived) → leased manifest → fail-closed adoption in
the android shards → semantic health against the controller-resolved state
only. A same-repo PR without `FIXTURE_AUTH_TOKEN` fails with the
provisioning gap named — never a silent repo-var fallback.
Every step of that chain acts as the `pr` fixture family (§5.1), so a PR run
never leases or signs in as what an exact-release or scheduled run uses.

Fork PRs (and any event without protected credentials) receive no secrets,
run no device jobs, and emit an explicit machine-readable
`no-protected-device-evidence` classification artifact; the hermetic checks
selected by repository policy (mobile.yml's static gates) carry their signal.

## 4. Concurrency safety — the interim lease pool (control B)

`required-state.yaml mutableLeases.resources` now covers the full mutation
domain set, 1:1 with the journey groups' own `mutates` declarations:

```
subjects:learner.alpha · parent.billing · tenant.entitlements ·
learner.alpha.progress · lesson_run.beta · parent.school-affiliation ·
parent.roster · parent.language-preferences
```

- **Atomic acquisition** through the shared fixture-lease store (family-svc
  `POST /api/__test__/fixture-lease`, single-statement compare-and-set), with
  owner `${repo}/${runId}/${attempt}#${lane}`, TTL (135 min — a lease must
  outlast a device shard window; leases are not renewed, so the shard
  planner refuses any shard whose lease window does not end 5 minutes
  inside it), stale takeover, idempotent release, and cross-tenant refusal —
  all unit-tested.
- **Converging verbs cycle** the full set (held only across their writes),
  now with a **bounded wait** (`--lease-wait-seconds`) so a run racing
  another's device window serializes instead of failing instantly, and fails
  honestly naming the holder when the wait expires.
- **Every shard preflight HOLDS exactly its flows' scopes** for the device
  window, taken from the plan (`matrix.shard.leaseResources` /
  `sharedLeaseResources`), which derives them from the same journey-group
  declarations the packer schedules by — the lease scope can never drift from
  the shard plan. A lane may WRITE a leased resource only while it holds it
  exclusively (plan re-arm needs `tenant.entitlements`, subject re-arm needs
  `subjects:learner.alpha`, roster repair and transient reaping need
  `parent.roster`); everything else is verified read-only.
- Two concurrent runs therefore **cannot both acquire or mutate the same
  leased resource** (controller-level test), and a killed run's leases expire
  and are recovered as recorded stale takeovers (acceptance #8/#9).
- The `tenant.entitlements` domain **co-schedules every writer of the tenant's
  billing/entitlement state in one unit** — billing, learner-work and (P06)
  onboarding, whose explicit Free choice is a tenant-scoped
  `activateFreePlan` write — closing the run-33433327407 cross-shard
  read/write race inside a single run.

### Readers are part of the lock (P06)

Nightly 35815707186: android shard 2's `language-settings-restart-later`
saved العربية to the canonical parent's account (04:34:23–04:37:06) while
shard 3's `deeplink-parent-curriculum-tab` — "read-only", so it leased
nothing — signed in as that parent and found the learner-detail tabs in
Arabic. Mutation-only leases cannot see a consumer.

- Journey groups now declare `reads` as well as `mutates`
  (`e2e-journey-groups.mjs`). Every flow that signs in as the canonical parent
  — directly or through `helpers/learner-sign-in.yaml` — READS
  `parent.language-preferences`; a static test walks every flow's helper
  closure and fails if one does not say so.
- A read is a **shared (reader) lease** (`--lease-shared-resources`): up to
  12 reader slots per resource beside the exclusive record. A writer records
  its exclusive intent first (no NEW reader is admitted), then waits — bounded
  — for the live readers to drain; a reader re-checks for a writer after
  claiming its slot and backs out if one arrived (interleaving-tested).
- The account-language **writers** (`language-account`: settings saves and
  the sign-in promotion of an anonymous pick) cannot be co-located with their
  readers — nearly every group reads the account language — so they run as an
  **exclusive segment**: the trailing flows of the shard whose main phase ends
  last, started only after `run-maestro-flows --gate-cmd` acquired the domain
  (`e2e-exclusive-gate.mjs`: drop this lane's own reader slot, then
  `preflight --lease-resources parent.language-preferences` with the plan's
  bounded wait). A gate that is not acquired records the segment
  NOT-EXECUTED — a failure, never an unguarded run. The gate always releases,
  and **release restores the account canonical first** (as does any lane
  cleanup that still holds the domain), so a writer that died mid-switch
  never leaks into the next reader.
- The runner strips `FIXTURE_AUTH_TOKEN` and `E2E_STAGING_*` from every
  Maestro child (Maestro copies its environment into the uploaded debug
  artifacts); only the gate shard's runner step receives them at all.

### Transient learners are bounded (P06)

The onboarding journeys add a learner every run. Their names used to carry
no namespace marker, so nothing could remove them (the iPad lane's switcher
showed 40+ chips). They are now minted inside the namespace
(`Ext<run><platform><shard> E2E`, `required-state.yaml
canonical.namespace.transientLearners`), never counted against the exact
roster, reaped only by the lane holding `parent.roster` through the
namespace-guarded removal route, and bounded (`maxResident`) for every other
lane. Pre-namespace debris is reported, never deleted.

### The therapist caseload is bounded (P06 review)

The same growth hit the E2E therapist: nightly 35815707186's android shard 3
therapist-journey hierarchy lists 17 client chips — "Alpha E2E" twice (the
canonical learner.alpha of two fixture parents), "Mia", and 14 "E2E Alpha"
learners a pre-#182 converge created under the retired canon name and linked
to the therapist; nothing ever unlinked them. `canonical.therapistCaseload`
declares the bound: a link from the E2E therapist to a learner of THIS parent
other than learner.alpha, named E2E-managed or exactly a declared retired
canon name (validated as the old spelling of a canonical row), is stale. The
`parent.roster` holder on a converging verb soft-revokes the E2E therapist's
membership through the parent's own learner-team route (history kept, no
learner deleted) and re-reads the caseload; `therapist.caseload.bounded`
fails any run where stale links remain above `maxStaleResident` (0). Links on
other parents' learners are counted and reported, never touched — the
converge only speaks for its own fixture parent.

### Device lanes (P06 review)

Before this change the device-matrix smoke lanes leased only their READ (the
account language). Their smoke WRITE — `learner-lesson-complete`, which walks
learner alpha's lesson (`learner.alpha.progress`) and renders tutor cards
from the tenant entitlement projection (`tenant.entitlements`) — was not
leased at all, and `android-device-e2e` started together with `ios-e2e`
(nightly 35815707186: device lanes 05:02–05:40 beside the iOS shards
05:02–06:16, whose shard 1 held exactly those domains exclusively). The two
small-phone/tablet lanes also walked that same lesson at the same time.

Now:

- **Ordering.** `android-device-e2e` needs `ios-e2e` as well as
  `android-e2e`; `ios-device-e2e` already followed `ios-e2e`. No device lane
  of a run can overlap a shard lane of that run (a workflow-graph test pins
  it).
- **Per-flow writes.** A journey group may name `readOnlyFlows`: members that
  write none of the group's domains (`android-back-navigation`,
  `parent-learner-switch` in parent-navigation — a static test proves they
  reach no write trigger, and that the group's writer does). Shards still
  schedule and lease whole groups; a device lane's smoke subset leases exactly
  what its own flows write.
- **Gated device writes.** Each device lane runs its read-only smoke flows
  first, under the shared account-language lease, and its writing flows
  (`learner-lesson-complete`) as a trailing segment behind the same
  `e2e-exclusive-gate.mjs` the shards use: the gate takes
  `learner.alpha.progress` + `tenant.entitlements` EXCLUSIVELY and re-acquires
  the lane's reader slot for the segment (re-entrant: a fresh expiry — leases
  are never renewed by time). Four device lanes share learner alpha, so the
  gate serializes their lesson walks; a gate that cannot acquire within the
  plan's wait records the segment NOT-EXECUTED (a FAIL).
- **Measured device budgets.** `e2e-plan.mjs deviceLanes` plans every device
  lane from the device profiles in `e2e-timing-baseline.json`: the gate wait
  is the sum of the peer lanes' longest legitimate segment holds (each peer
  holds once, for at most its gate lease: every gated flow to its hang cap
  twice plus the recover-cmd and the transition) plus a poll hand-off each.
  The measured holds are not a bound: in exact-release 43492141321 the
  tablet's wait (2735 s, the measured sum) expired 12 s before a peer that
  was still inside its caps released. Budgets, the one retry reserve, the
  overshoot, lease windows and the job timeout use the shard arithmetic with
  the device profile's measured setup/teardown. The worst-case caps (about
  240–300 minutes, under the 360-minute hosted-runner cap) are the honest
  cost of four lanes sharing one learner until the per-run identities of §5
  exist.

### A cancelled step's processes are stopped before the release

Deploy — Staging run 1300 (15 Dec 2026) cancelled a scheduled Mobile E2E run.
In its `ios-device-e2e (small-iphone)` job the smoke step ended cancelled at
07:43:17, the release step ran from 07:43:19 to 07:43:26, and
`learner.alpha.progress` was taken by that lane at 07:43:38. No step was left
to release it, so it stood for its whole 135 minutes and refused the staging
converge.

The cause is how GitHub cancels a step. It signals the step's entry process
only (the shell of a `run:` step, node for a JavaScript action): SIGINT,
SIGTERM 7.5 s later, and a kill of the process tree only if that one process
ignores both. A shell that is waiting for its child sits the SIGINT out and
dies of the SIGTERM without stopping the child. So the flow runner, the gate
it started and the gate's controller live on until the job ends, still
waiting for the lease, and take it when a peer lane releases. The same holds
for a controller that a `run:` step started directly and that is waiting out
`--lease-wait-seconds`.

- **Registry.** The flow runner, the exclusive gate, the controller and
  `seed-fixture-families.mjs` each write `<pid>.json` into
  `$RUNNER_TEMP/fixture-lease-processes/` when they start and remove it when
  they exit (`scripts/ci/lease-process-registry.mjs`). Outside CI nothing is
  written.
- **Stop, then release.** Every step of `mobile-e2e.yml` that releases leases
  (the four lane jobs and both `seed-preflight` release steps) first runs
  `scripts/ci/stop-lease-processes.mjs`. It takes the registered processes
  that are still alive and whose command line still names the registered
  script, freezes them and everything they started, kills them, and waits
  for them to go, for at most 10 seconds. Then the step releases as before; release is by owner,
  so it also releases what a stopped process had taken. Nothing else is
  killed: not a process outside the registry and its descendants, not a pid
  that now runs another program, not the step's own ancestors.
- **Unchanged.** No journey, floor, wait, timeout or retry. A release step
  with nothing to stop behaves as before, and so does a lane that certifies a
  release older than the script (the step skips the stop when the checkout
  has no such file).
- **Not covered.** A job that GitHub ends before its release step runs (the
  5-minute cancellation limit, a lost runner) still leaves its leases to
  expire. A converge in another workflow has no such stop. The wait is
  bounded: a process still alive after 10 seconds is named as a survivor and
  the script exits 1, but the release step ignores that exit (`|| true`) and
  releases anyway, so a finished release step does not prove that every
  registered process stopped. Its log line does.

`scripts/ci/__tests__/stop-lease-processes.test.mjs` cancels a real flow
step the way GitHub does and runs each release step from the workflow file.

### Shard plans come from measured timings (P06)

Every scheduled iOS run since 35179413228 exhausted its fixed 3300 s budget
with mandatory flows unexecuted (35815707186: 6 on shard 1, 3 on shard 2):
the plan counted flows (`names.length * 150`) and capped iOS at two shards.
`e2e-timing-baseline.json` now records per-flow wall clock from the runner
journals of four scheduled runs (every sample names its run, job and SHA);
`e2e-plan.mjs` packs units into the fewest shards whose main-phase budget —
the runner's own guard over those numbers plus one retry reserve — fits,
checks every lease window against the TTL, and derives each job's timeout
from measured setup + bounded lease wait + budget + one admitted retry +
measured teardown. A flow with no measurement, or a unit no shard can hold,
fails planning; not-executed flows remain failures downstream.

The derived caps also lengthen the path to the **run lease** (the seed
manifest's `lease.expiresAt`). Every shard and device job adopts that manifest
at entry and refuses an expired one. The device jobs wait for every shard lane,
so they adopt at up to seed-preflight 65 + android-build 50 + longest Android
shard + longest iOS shard minutes after the converge started (504 on the
current nightly plan: 65 + 50 + 176 + 213). `manifestAdoptionChain` computes
this from the plan's own matrices. Planning fails when that time plus 45
minutes of runner queueing exceeds `leases.ttlMinutes` (600). Tests pin the
caps to `mobile-e2e.yml` and the TTL to `required-state.yaml`.

The per-flow numbers come from `apps/mobile/scripts/e2e-timing-baseline.json`.
Refresh it after a full run by folding that run's job logs into the committed
file:

```bash
node apps/mobile/scripts/e2e-timing-baseline.mjs \
  --base apps/mobile/scripts/e2e-timing-baseline.json \
  --log <runId>:<jobId>:<sha>:<path/to/job-log.txt>
```

Without `--base` the tool rebuilds from the logs it is given alone, and logs
expire. The iOS numbers went stale that way: exact-release run 43282471920
killed `learner-lesson-complete` at a 1200 s cap derived from a 641 s sample,
while the walk needed about 1217 s and was on its completion screen. A flow
that needed a retry is left out of the fold by design, so its duration has to
come from a run where it passed first time.

**What generation fencing means here:** the manifest's `generation` +
`lease.leaseId` + `owner` uniquely identify the producing run; adoption
refuses any other owner, and semantic health verifies the leased state (the
exact lesson-run id, the exact tutor slug's live entitlement) against that
generation. Resource-level fencing is the exclusive lease itself: a
concurrent run cannot write a held resource, so state observed under a held
lease is this generation's by construction.

**Deliberately NOT done:** a repository-global mobile-staging lock (control
C). The GitHub `staging-fixtures-mutation` group still serializes the
non-PR mutating lanes as before; PR lanes join the *lease* arbitration
instead of a global group, so an unrelated read-only PR is never queued
behind a nightly.

## 5. Migration plan → per-run isolated identities (control A)

The lease pool is the documented interim. Target state: each run converges
its **own** learner family, so runs share nothing mutable and the lease pool
degenerates to a no-op.

1. **Namespace the roster per run** (controller change): derive the learner
   display names from the run namespace inside the E2E marker convention
   (e.g. `Alpha R<runId> E2E`), keeping the marker as the last token so the
   existing namespace guards, repair routes, and server-side marker pinning
   apply unchanged. `canonical.roster` becomes a template over the run
   namespace rather than fixed names.
2. **Per-run parent** (identity-svc seed-account route, which already exists
   for caregiver/therapist): extend `/api/__test__/seed-account` to `PARENT`
   so converge can mint `parent+e2e-r<runId>@…` with learners under it; the
   PIN, entitlement, lesson-session, brain, and baseline routes already take
   explicit learner/tenant ids and need no change.
3. **Reaping**: extend `cleanup` to remove the run's learner family through
   the namespace-guarded removal route (which already refuses anything
   outside the marker), plus a scheduled sweep for families older than 24 h
   (a crashed run must not accumulate).
4. **Cut-over**: keep the lease pool armed during the transition; once the
   per-run roster is the default, `mutableLeases.resources` shrinks to the
   truly global remainders (`tenant.entitlements`, if the billing flows keep
   writing tenant-scoped state) and the bounded waits disappear from the hot
   path.
5. **Exit criterion**: two simultaneously dispatched full runs green with
   zero lease waits and zero shared-identity reads — then delete the
   `staging-fixtures-mutation` concurrency group.

Prerequisites owned outside this repo's CI: seat/entitlement provisioning
for per-run families must stay non-chargeable (the existing pro-entitlement
fixture route already is), and staging capacity for ~4 learners per
concurrent run.

### 5.1 Implemented: separate fixture families per lane group

The first step toward control A is a family per lane group inside one run. A
**fixture family** is one parent account and everything the controller
converges under it (learners, caregiver, teacher, therapist, invitations), in
its own tenant. Lanes on one family must take turns; lanes on different
families share no mutable state and overlap.

| lane group | `shared` mode (default) | `split` mode | pull request (either mode) |
|---|---|---|---|
| seed-preflight's own converge | the family a deployment already has | the same | family `pr` |
| Android shards | the family a deployment already has | the same | family `pr` |
| iOS shards | the same family; start after every Android shard | family `ios`; start when their build is ready | family `pr`; start after every Android shard |
| Android device lanes | the same family; start after every shard | family `android-dev`; start when their build is ready | family `pr`; start after every shard |
| iOS device lanes | the same family; start after every shard | family `ios-dev`; start when their build is ready | family `pr`; start after every shard |

The mode is the `fixture_families` dispatch input, or the repository variable
`MOBILE_E2E_FIXTURE_FAMILIES` when the input is `default`. The secretless
plan job turns it into one family per lane group (`android_family`,
`ios_family`, `android_device_family`, `ios_device_family`). The iOS shards
get their own family only when Android runs too; alone they have nothing to
overlap with.

**The pull-request rule (owner decision D5, 2026-12-13).** A pull-request
run never contends with release fixtures. On a `pull_request` event the plan
puts every lane group of the run on the `pr` family in place of the
configured `shared` or `split` mode, and logs one line saying so (an unknown
mode is still an error, as on every event); `pr` is not a value the variable
or the input can select, so no other event reaches it. Inside the run the
lanes take turns on `pr` exactly as on the shared family in the `shared` mode:
PR lanes are smoke plus impacted flows, so one family per PR run is cheap
enough. Before this rule two PR lanes (per-ref concurrency groups
`mobile-e2e-<ref>`) and a scheduled run (group `staging-fixtures-mutation`)
overlapped and leased the same fixture family. Now:

- every non-PR event (schedule, exact-release and other dispatches) stays in
  the one `staging-fixtures-mutation` concurrency group, which
  `provision-staging-e2e-fixtures.yml` joins, on the families the mode gives
  it, exactly as before;
- a PR run keeps its per-ref group, which only supersedes the PR's own older
  run. Its isolation from release runs comes from the `pr` family, not from
  the group: its accounts are the `pr` family's and its leases sit under
  `pr::`;
- two PR runs share `pr` with each other and arbitrate through its leases with
  the usual bounded waits, as every run did before;
- a fork PR has no secrets and keeps its old behaviour: no device lane runs
  and the run is classified `no-protected-device-evidence`.

How it holds together:

- **Accounts.** `scripts/ci/fixture-family.mjs` resolves a family once per
  job. The parent is derived from the shared parent pair
  (`local+e2e-<family>@domain`, password plus a suffix); the caregiver,
  teacher and therapist are derived from the family's parent with the
  controller's own tags and suffixes. For the `ios` family a complete
  `MAESTRO_IOS_<ROLE>_EMAIL` / `_PASSWORD` pair overrides the derivation; the
  other families (`android-dev`, `ios-dev`, `pr`) take no secrets of their
  own. A family without secrets of its own also gets no configured
  collaboration pair: its recipient is derived from its parent.
  Nothing is created by hand: `converge` registers the parent and the
  teacher, seeds the caregiver and the therapist and creates the learners. A
  family that shares an address with the shared family or with another family
  is refused. Derived values are masked before they are used.
- **Converge.** `seed-preflight` converges the Android shards' family
  (`android_family`) with its inline steps, then
  `scripts/ci/seed-fixture-families.mjs` converges and health-checks each
  separate family with the same controller verb, and each named family's
  manifest is published as `journey-fixture-manifest-<family>-<run>-<attempt>`.
  On a pull request the inline steps first export the `pr` family
  (`fixture-family.mjs --mode export`), so their converge, health check and
  lease release act as `pr`, and their manifest is
  `journey-fixture-manifest-pr-<run>-<attempt>`; no separate family exists in
  such a run. A lane job adopts the artifact of its own family. The Android
  shard jobs reference no family but `android_family`, which is `shared` on
  every event but a pull request (tested).
- **Leases.** The lease store is keyed by resource name alone and refuses a
  record minted under another tenant even after it expires, so a second
  family on the same names would be refused forever. With `FIXTURE_FAMILY`
  set, the controller keeps every lease under `<family>::<resource>`
  (`scopedLeaseStore`, `scripts/ops/fixture-lease.mts`). Inside a family the
  lock is unchanged; between families nothing is shared. The unnamed family
  keeps the bare names. No server change is needed: `::` is inside the lease
  route's resource alphabet.
- **Order.** `needs:` is static, so the lane jobs depend on gate jobs
  (`scripts/ci/wait-for-platform-turn.mjs`): `ios-turn` in front of the iOS
  shards, `device-turn` in front of the device lanes. On the shared family a
  gate polls the run attempt's jobs until the phases before it are over
  (every planned shard completed, or its build ended without success, or the
  platform is not in the run). When every lane group behind it has a family
  of its own it returns at once. `pr` is a whole-run family (`wholeRun` in
  `FAMILIES`): lanes on it wait exactly as on the shared family, because every
  lane group of the run is on it. A gate waits on a Linux runner and fails
  closed: if the turn cannot be established the lanes behind it are skipped,
  which the verdict counts as not green.

What the split mode does not change: the two device lanes of one platform
still share a family and take turns at the lesson walk through the exclusive
gate, the plan's lease waits and the run-lease chain still assume the serial
order (a safe over-estimate), and non-PR runs still share the
`staging-fixtures-mutation` concurrency group. The billing and learner-work
journeys still share one shard on each platform; moving billing to a family
of its own is the same mechanism and is not done. Per-run families (steps 1
to 5 above) remain the target.

## 6. Semantic health contract (pre-device, per generation)

Before any device build boots, `staging-fixture-health.mjs` proves against
the leased manifest's resolved state: parent/caregiver/teacher/therapist
authenticate; the resolved learner belongs to the parent and matches the
manifest; **the exact leased lesson run exists and is not started/not
completed** (a consumed run fails preflight, never a simulator); the
**manifest tutor slug is unlocked through the same learner-facing tutor-svc
entitlement endpoint the mobile client renders from** (with a redacted
plan/status/counts summary — the discriminating evidence run 33433327407
lacked); quiz assigned+unsubmitted; homework READY; the invitation state
matches its expected branch; tenant isolation holds. Brain/baseline state is
converged and re-verified by the controller's own postconditions in the same
run (`entries[]` for `brain.approved` / `baseline.completed`), and
`state.converged` binds the observed projection to the canonical hash.
