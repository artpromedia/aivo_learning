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

## 2. The runtime fixture contract (manifest schema v2)

One authoritative leased runtime manifest per run, produced by the
controller's `converge` and adopted fail-closed by every device job:

| field | contract |
|---|---|
| `schemaVersion: 2` | consumers refuse any other vocabulary |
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
  owner `${repo}/${runId}/${attempt}#${lane}`, TTL (75 min — a lease must
  outlast a device shard window), stale takeover, idempotent release, and
  cross-tenant refusal — unchanged properties, all unit-tested.
- **Converging verbs cycle** the full set (held only across their writes),
  now with a **bounded wait** (`--lease-wait-seconds`) so a run racing
  another's device window serializes instead of failing instantly, and fails
  honestly naming the holder when the wait expires.
- **Every mutating shard preflight HOLDS exactly its flows' resources** for
  the whole device window: the scope is derived at runtime from the same
  `mutates` declarations the shard packer schedules by
  (`e2e-journey-groups.mjs --lease-resources-for-flows`), so the lease scope
  can never drift from the shard plan. Read-only shards lease nothing.
- Two concurrent runs therefore **cannot both acquire or mutate the same
  leased resource** (controller-level test), and a killed run's leases expire
  and are recovered as recorded stale takeovers (acceptance #8/#9).
- The `tenant.entitlements` domain additionally **co-schedules billing with
  learner-work** on every platform, closing the run-33433327407 cross-shard
  read/write race inside a single run.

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
