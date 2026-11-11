# Runbook — release rollback & cutover reversal

Scope: rolling back an iep-svc release, and reversing a tenant's canonical
cutover. Invariant: **no rollback corrupts or truncates the legal record** —
immutable versions, signatures, notices, and audit rows survive every
procedure below.

## Release rollback (code)

1. Redeploy the prior image digest via the release manifest (standard
   platform procedure; iep-svc is a stateless service over `sped_*`).
2. Migrations: `packages/db/drizzle` down migrations are reviewed and
   reversibility-tested in CI (`db:verify:reversibility`). Run the down
   migration ONLY if the release introduced one AND the new columns/tables
   hold no production rows a prior release cannot ignore. Additive columns
   are left in place by default (forward-compatible reads beat destructive
   down-migration).
3. Outbox: the publisher drains normally on the old release; events emitted
   by the new release are envelope-versioned — consumers ignore unknown
   fields (additive contract rule).
4. Verify: health, outbox backlog, consumer dedupe, a spot-check learner
   read, `pnpm iep:canonical`.

## Cutover reversal (per tenant)

1. Flip `iep_canonical_cutover` OFF for the tenant: clients return to legacy
   read/write paths; legacy 410s lift (flag-driven, no deploy).
2. If canonical-side data must be discarded (bad migration apply): run the
   migration rollback (removes the rows the run wrote, with a receipt). The
   legacy plane was read-only input, so it is intact. The service refuses
   the rollback while the flag is still on (`cutover_flag_on` — do step 1
   first) and when people have built on the migrated records
   (`rollback_blocked` — step 3 applies). See `cutover-rehearsal.md`.
3. If the tenant operated on the canonical plane post-cutover (writes exist
   that legacy never saw): DO NOT flip back silently — those writes are
   legal-record changes. Export the canonical delta (versions, consents,
   signatures, notices since cutover), file an incident, and either
   remediate forward on the canonical plane or perform a supervised
   back-port into the legacy store with district sign-off. There is no
   automated back-sync by design.
4. Re-run the dual-read comparator before any re-cutover.

## Drill

Stage 3 of the release plan requires one full rollback drill against
production-shaped data: prior release restored, records verified
uncorrupted, receipts intact, comparator green. File the drill evidence with
the release manifest.

## One-time repair: legacy `iep-svc` Deployment blocks the first helm deploy

Symptom (first canonical deploy to a long-lived cluster):

```
Error: UPGRADE FAILED: cannot patch "iep-svc" with kind Deployment:
Deployment.apps "iep-svc" is invalid: spec.selector: Invalid value ...
```

Cause: the pre-canonical enterprise stack (kustomize overlay
`infra/k8s/overlays/hetzner`, entry dated 2026-08-10) left a legacy
`iep-svc` Deployment whose label selector differs from the helm chart's
(`app.kubernetes.io/name` + `instance`). Kubernetes selectors are
immutable, so helm can neither patch nor roll it back. The legacy
deployment belongs to the headless pre-canonical IEP stack
(CURRENT_STATE_AUDIT §assessment-svc) and serves no frontend traffic.

Repair (operator with cluster credentials; per environment, once):

```
helm -n aivo-staging history iep-svc          # inspect what exists
helm -n aivo-staging uninstall iep-svc || true
kubectl -n aivo-staging delete deployment iep-svc --ignore-not-found
# then re-run the Deploy workflow (or push to main)
```

The next deploy installs the canonical iep-svc cleanly under the chart's
selectors. Do NOT rename the canonical release to dodge the collision —
the canonical service owns the `iep-svc` name; the legacy object is what
retires.
