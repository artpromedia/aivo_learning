# Branch governance for `main` — required checks, ruleset, verification

> **Status: governance contract, not a change record.** This document defines
> what MUST be enforced on `main` and gives the exact operator commands to
> enforce and verify it. **Running these commands is an operator action.**
> Nothing in this repository — including this document, any CI job, or any
> agent — changes branch protection by existing; this document never claims
> protection *was* changed, only what enforcement must look like and how to
> read it back.
>
> Canonical machine mirror: `scripts/ci/check-branch-protection.mjs`
> (`REQUIRED_CHECKS`). Change that list and this document **in the same
> commit** — `scripts/ci/e2e-closure.mjs` consumes the same list for the
> same-SHA closure verdict.
>
> **Policy, not results.** These rules govern what may merge; they say nothing
> about whether a *selected release commit's* runs succeeded. Production
> promotion reads the actual per-SHA results through the P01 candidate-evidence
> verdict (`scripts/ci/verify-candidate-evidence.mjs`,
> `docs/devops/candidate-evidence-verdict.md`), whose policy demands every
> required check below (and the device checks listed for promotion) as latest-
> attempt evidence for the exact SHA — `production-mutation-graph.test.mjs`
> fails if a required check here is not demanded there.

## 1. Required status checks

Context strings below are the **exact check-run names** GitHub Actions
produces for this repository (verified against the workflow files on
2026-08-20): a job without a `name:` reports under its **job id**, and a job
that `uses:` a reusable workflow reports each called job as
`<caller-job> / <called-job>`.

| # | Context (exact string) | Workflow (`name:`) | What it proves |
|---|---|---|---|
| 1 | `verify` | `.github/workflows/ci.yml` (CI) | Typecheck, lint, unit/contract/route tests, boundary + design gates, build — and (P07, added 2026-09-23) the real-Postgres family-svc + iep-svc + apps/web + learning-svc + integration-svc + assessment-svc + tutor-svc certification: `db-certification-family`, `db-certification-iep`, `db-certification-web`, `db-certification-learning`, `db-certification-integration`, `db-certification-assessment`, `db-certification-tutor` and their fan-in `db-certification` are `verify` legs, so every manifest-listed DB suite (app_runtime RLS read matrix, observations-atomic, C06/C07 consent binding + races, and the P08 contract holding the web's family-svc stand-in to the real routes; the web app's C09 safety lease/takeover + delivery races, C10 claim races + legacy ledger and P08 two-replica revocation proof, on the web app's own journal-migrated database; learning-svc's P04 durable completion + reconciler, C04 concurrent-writer / simultaneous-submission races and Free-plan usage ledger; integration-svc's LMS classroom-sync readiness / convergence / class authority / push inbox, connector disconnect / imported-data delete and credential-refresh bounded retry, SIS import idempotency and provider registry; assessment-svc's transactional baseline finalize, the family view's governing revision + guardian acknowledgement and reviewed-bank serving / `bank_insufficient` refusal, with the reviewed v2 bank imported; tutor-svc's K-lesson route and objective rotation, C05 fencing/decision races, homework safety/app_runtime RLS, entitlements and agent ops/availability) must execute with zero skips for `verify` to pass. The combined record is the `db-certification-attestation` artifact. Also (P02) the real-Postgres model-plane suites (`model-program-integration`, incl. the audited-read regressions that may not skip) |
| 2 | `release-gate` | `.github/workflows/ci.yml` (CI) | Zero-tolerance auditor sweep (meta-tests first, every auditor blocks on P0–P3) |
| 3 | `cross-platform-status` | `.github/workflows/ci.yml` (CI) | CI's gate job — asserts the Mobile workflow concluded green for the same head SHA |
| 3a | `admin-svc-district-certification` | `.github/workflows/ci.yml` (CI) | District release certification: the full admin-svc suite against a real Postgres 16 (route-registration honesty, readiness migration floor, tenant + LKG-snapshot isolation, metrics label hygiene) — added 2026-08-25 after the district dashboard outage |
| 4 | `migration-cycle / migration-cycle` | `.github/workflows/migrations.yml` (Database Migrations), called from ci.yml's `migration-cycle` job via `workflow_call` | Full migration lifecycle (up → verify → reviewed down → up) against real Postgres |
| 5 | `validate` | `.github/workflows/mobile.yml` (Mobile) | Mobile static validation: typecheck, contract + persona tests, parity auditors, Metro export |
| 6 | `api-e2e` | `.github/workflows/e2e.yml` (E2E (API + UI journeys)) | Web E2E fan-in: fails unless `api-lanes` (API journeys, real-infra suites, district certification) and every `ui-journeys` matrix lane (real-browser UI journeys, one dev server per runner) succeeded |
| 7 | `security-gate` | `.github/workflows/security.yml` (Security & Supply-Chain) | Fail-closed fan-in over gitleaks, dependency-review, trivy (fs+config), kube policy, actions security, SBOM |
| 8 | `gitleaks` | `.github/workflows/security.yml` (Security & Supply-Chain) | Secret scan (job inside the security workflow) |
| 9 | `scan` | `.github/workflows/gitleaks.yml` (gitleaks) | Standalone gitleaks workflow (runs on every push/PR without path filters) |

### Transitive mobile enforcement + promotion list

Two audits the store-remediation brief names as "required checks" are enforced
TRANSITIVELY — they run inside jobs that are already required, so a PR cannot
merge with either red even though neither has its own context string
(machine-readable mirror: `TRANSITIVE_MOBILE_ENFORCEMENT` in
`scripts/ci/check-branch-protection.mjs`):

- **release-scope audit** (`audit:release-scope`) — runs in Mobile `validate`
  (per-PR) and in CI `release-gate`; the release workflow additionally runs it
  `--prebuild --require-native` before any build.
- **store-contract audit** (`mobile:store-identity`) — runs in `release-gate`;
  its drift-lock tests run in Mobile `validate`.

The device-E2E lanes (`android-e2e-cert`, `ios-e2e-cert`,
`mobile-e2e-verdict`) are the
`PROMOTE_WHEN_GREEN` list: `node scripts/ci/check-branch-protection.mjs
--print-operator-commands` emits the verify/apply/promote commands, so
promotion is one paste the day the lanes hold a green streak.

### Deliberately NOT a PR-required context

- `android-e2e-cert` — the Android device-E2E certification fan-in
  (`mobile-e2e.yml`; aggregates every `android-e2e (shard N)` journal into
  the manifest — the shard contexts themselves vary with the matrix and are
  never required directly). The device lane produced its FIRST Maestro
  executions on 2026-08-24 and has not
  yet held a green streak; it is also path-filtered. Requiring a never-green,
  path-filtered check would freeze main the day the ruleset is applied.
  Mobile coverage is enforced transitively by `cross-platform-status`, and
  the release path enforces device evidence via the promotion gates
  (mobile waiver machinery in deploy-production). Promote it into the
  required list — here AND in `scripts/ci/check-branch-protection.mjs` AND
  in `.github/rulesets/main-branch-protection.json` — once the lane is
  certified green.
- `certify / certify` — the release certification produced by
  `.github/workflows/build-artifacts.yml` (job `certify` calling
  `agent-certification.yml`, whose job is also `certify`). It triggers on
  **push to `main`** and `workflow_call`, never on `pull_request`, so
  requiring it on PRs would make every PR unmergeable. Its enforcement lives
  in the release path instead: `build-artifacts.yml`'s `manifest` job runs
  only `if: needs.certify.result == 'success'`, and no deployable release
  manifest exists without it (`scripts/ci/verify-release-manifest.mjs`).
  The same-SHA closure aggregator (`scripts/ci/e2e-closure.mjs`) accepts its
  result as a collected check when certifying a release SHA.

### Required checks run on every PR

`mobile.yml` runs `validate` on every PR to `main`, including test-only and
documentation-only changes. Only its push trigger retains path filters.
CI's `cross-platform-status` fails if the PR head has no Mobile run.

CI always calls `migrations.yml` and runs the full migration cycle on PRs and
pushes. Skipping the reusable-workflow caller emits `migration-cycle`, not
the required `migration-cycle / migration-cycle` context; the old path-based
skip therefore left otherwise-green PRs waiting for an absent check.

These checks intentionally add validation work to every PR. The required
contexts, review requirements, and strict up-to-date policy are unchanged;
neither synthetic success statuses nor administrator bypasses replace them.

## 2. Ruleset the operator applies

One repository ruleset on the default branch enforcing, exactly:

- the ten required status checks above (strict / up-to-date-with-base
  policy),
- pull requests required with **≥ 1 approving review** and stale-review
  dismissal,
- **no force pushes** (`non_fast_forward`),
- **no branch deletion** (`deletion`),
- **restricted bypass** — exactly one bypass actor: the repository-admin
  role (`RepositoryRole` actor_id 5, `bypass_mode: always`) so a solo
  operator can land an emergency hotfix; the verifier tolerates only
  repository/organization admins and flags anything wider,
- **signed commits where organization policy permits** — a second,
  optional ruleset (`required_signatures`); its absence is an advisory
  warning, never a silent gap.

The executable documents live IN this repository and are the exact bodies
the commands below apply:

- `.github/rulesets/main-branch-protection.json` (mandatory)
- `.github/rulesets/main-required-signatures.json` (where policy permits)

The `Branch Governance Audit` workflow proves on every change to either
file that they still satisfy the canonical contract — the applied ruleset
can never drift from the verified one.

### Create (operator action)

```bash
# From a clone of the repository (owner/repo resolved by gh). REVIEW BEFORE RUNNING.
gh api "repos/{owner}/{repo}/rulesets" -X POST \
  --input .github/rulesets/main-branch-protection.json

# Where organization policy permits commit signing:
gh api "repos/{owner}/{repo}/rulesets" -X POST \
  --input .github/rulesets/main-required-signatures.json
```

### Promoting BEFORE the ruleset is applied (explicit waiver)

`Deploy — Production`'s `verify-branch-governance` job reads back the live
rules and fails closed while no conforming ruleset exists. Until the
operator applies the ruleset above, every promotion must carry the waiver
— loudly, with a mandatory reason recorded in the job summary:

```bash
gh workflow run "Deploy — Production" \
  -f git_sha=<full-sha> \
  -f accept_governance_waiver=true \
  -f governance_waiver_reason="main-branch ruleset not yet applied (docs/ops/branch-protection.md); solo-operator direct-push workflow still in effect" \
  ... # plus the usual promotion inputs (mobile/clerk waivers as applicable)
```

The waiver never becomes ambient: it is a per-dispatch input, defaults to
false, refuses to run without a reason, and each use is shouted into the
run summary. Apply the ruleset and stop passing it.

### Update (operator action)

```bash
# Find the ruleset id, then PUT the corrected document over it.
gh api "repos/{owner}/{repo}/rulesets" --jq '.[] | {id, name, enforcement}'
gh api "repos/{owner}/{repo}/rulesets/<RULESET_ID>" -X PUT \
  --input .github/rulesets/main-branch-protection.json
```

## 3. Readback + verification (the only accepted proof)

A ruleset is **verified**, never assumed. The effective-rules endpoint is the
authoritative readback (note: `GET /repos/{owner}/{repo}/rulesets` lists
rulesets **without** their `rules` array — do not use the list response as
proof):

```bash
# Effective rules on main (aggregates every active ruleset + legacy protection):
gh api "repos/{owner}/{repo}/rules/branches/main" > ruleset-readback.json

# Validate the readback against this document's contract:
node scripts/ci/check-branch-protection.mjs --file ruleset-readback.json
# or:
gh api "repos/{owner}/{repo}/rules/branches/main" | node scripts/ci/check-branch-protection.mjs
```

`check-branch-protection.mjs` exits `1` listing every missing required
context, a missing/insufficient PR-review rule, a missing force-push or
deletion block, or an unrestricted bypass actor. Bypass actors appear only
on ruleset OBJECTS, so pass those too when you want the bypass audit
(append each `gh api repos/{owner}/{repo}/rulesets/<id>` result to the
readback array — the script accepts a mixed array of rule objects and
ruleset objects). A missing `required_signatures` rule is an advisory
`::warning`, honoring "signed commits where organization policy permits".
`--print-expected` dumps the canonical expectation as JSON — that is the
machine interface `scripts/ci/e2e-closure.mjs` mirrors.

### Continuous verification (no operator memory required)

Two workflows keep this contract honest without waiting for a human to
re-run the commands:

- **`.github/workflows/branch-governance-audit.yml`** — weekly + on every
  change to the verifier or the ruleset files: self-consistency of the
  committed rulesets on PRs, and the LIVE readback + verification on
  schedule/dispatch/push (fails when protections are absent; uploads the
  readback as evidence).
- **`deploy-production.yml` → `verify-branch-governance`** — the same live
  verification as a **promotion gate**: the `deploy` job `needs` it, so
  production cannot promote while main-branch protection is missing or
  weakened.

The same-SHA closure aggregator **requires** this readback: run it as

```bash
node scripts/ci/e2e-closure.mjs \
  --sha <40-hex> \
  --results <collected-results-dir> \
  --branch-protection ruleset-readback.json
```

and it returns `NOT_READY` with the named reason
`branch-protection-not-verified` whenever the readback is absent — an
unverified ruleset is treated exactly like a failed check.
