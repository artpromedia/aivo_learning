# Post-merge follow-ups after PR #592 (2026-12-11)

PR #592 merged into `main` as `af0b8e18`. Staging run 48827833674 passed the
fixture lane 20/20 and the Clerk matrix 21/21. Three items remain open:

1. **F-1 Focus scope decision record.** Product, legal and accessibility must
   approve leaving Focus out of this release, and the approval must be
   committed as `docs/release/focus-scope-decision.json`.
2. **F-2 Focus production read-back.** An operator with production read access
   must run `scripts/ops/focus-production-readback.mjs` and record the result.
3. **F-3 Staging gate mismatch.** The candidate-evidence policy only accepts
   `push` CI runs for `claude/**` branches, but `ci.yml` no longer runs on
   `claude/**` pushes. A branch deploy therefore never gets the
   `staging-certified-<sha>` marker.

No agent can close F-1 or F-2 alone: each needs a named person. Agents
prepare the material, check it, and land the code and doc changes around it.
F-3 needs a policy decision first, then it is ordinary code work.

## How we work

| Role | Who | Does | Never |
|---|---|---|---|
| Lead | Claude Code | Creates the integration branch, pulls collaborator commits, runs the full checks, writes lead commits, opens the PR when every item is done | Merges without the owner's ask |
| Collaborator | Devin | F-1 and F-2 preparation (D-1 to D-3) | Writes approver names, approval links or dates; runs anything against production |
| Collaborator | Antigravity | F-3 tests and docs (A-1 to A-3) | Edits the policy before the owner picks an option |
| Owner | You | Decisions O-6 to O-9 below; asks the approvers and the operator | |

- **Integration branch:** `integration/followups-2026-12-11`, cut from `main`
  at `af0b8e18` plus this guide. Collaborators commit only there. The lead pulls,
  verifies and opens one PR to `main`.
- **Commit trailer:** every collaborator commit names its item, for example
  `Lane: devin (D-1)`.
- **Reports:** each collaborator adds `report-<agent>.md` in this folder. The
  report lists each item, the files changed, the commands run with pass
  counts, and anything that failed or was skipped. A report that leaves out a
  failure is worse than no report.
- **Secrets and people:** never put a database URL, kube context, token,
  approver name or approval link in a commit, a report or a chat message
  unless the owner supplied it for that purpose.

## Owner decisions needed first

| Id | Question | Blocks |
|---|---|---|
| O-6 | Have product, legal and accessibility approved leaving Focus out of this release? Who is the named approver for each role, where is the approval recorded (`approvalRef`), and on what date (`approvedAt`)? | F-1 |
| O-7 | Who is the operator with production read access? Which kube context is production, which read-only database login has SELECT on `district_settings` and `tenants`, and where should the read-back output be kept? | F-2 |
| O-8 | Which option fixes the gate: A, B or C (see F-3)? | F-3 code |
| O-9 | Should branches other than `claude/**` (Devin's, Antigravity's) be able to earn a staging certification? Today only `claude/**` can. | F-3 scope |

**Answers (owner, 2026-12-11):**

- **O-6:** product approved leaving Focus out; legal and accessibility
  ratified it. The record still needs the three approver names, the
  `approvalRef` link and the `approvedAt` date before L-F1 can write it.
- **O-7:** answered and run on 2026-12-11. The F-2 result is in
  `lead-status.md`.
  - **Operator:** the Copilot agent, on the owner's authorization, through
    the aivo-app1 bastion.
  - **Kube context:** `default` on aivo-app1 (`/etc/rancher/k3s/k3s.yaml`),
    namespace `aivo-prod`. One k3s cluster holds both `aivo-prod` and
    `aivo-staging`, so the namespace is what selects production.
  - **Read-only database login:** `aivo_focus_readback` on db1, database
    `aivo`. It was created for O-7 with:
    - column SELECT only on `district_settings(tenant_id, feature_overrides)`
      and `tenants(id, type)`;
    - `default_transaction_read_only=on`, `statement_timeout=30s`,
      `CONNECTION LIMIT 2`, no superuser, BYPASSRLS, replication or inherit;
    - one `pg_hba` line allowing it only from aivo-app1 (`10.0.0.2/32`).

    Its URL is kept only in Vault at `secret/aivo-prod/focus-readback`,
    field `FOCUS_READBACK_DATABASE_URL`.
  - **Output:** kept off-repo on aivo-app1 in
    `/var/lib/aivo/evidence/focus-readback/` (root, mode 0600): the JSON, the
    exit code and the filled record. Only the JSON's sha256 and the judgement
    are committed.
- **O-8:** option **A**.
- **O-9:** **no**. Branch certification stays limited to `claude/**`.

---

## F-1 Focus scope decision record

### What the repository expects

- **The file.** `docs/release/focus-scope-decision.json` must exist in the
  frozen candidate commit. It does not exist on `main` today. The repository
  never writes it and no tool creates it (`docs/focus/rollout.md` section 6).
- **The shape.**

  ```json
  {
    "schema": "aivo.focus-scope-decision/v1",
    "decision": "focus-out-of-scope",
    "approvers": { "product": "<name>", "legal": "<name>", "accessibility": "<name>" },
    "approvalRef": "<link to the recorded approval>",
    "approvedAt": "YYYY-MM-DD"
  }
  ```

- **What counts as complete.** `focusScopeDecisionProblems()` in
  `scripts/release/production-certificate-core.mjs` defines it:
  - the schema and decision must match exactly;
  - each of the three approvers and `approvalRef` must be a non-blank string;
  - `approvedAt` must be an ISO date that is not in the future.

  An empty problem list means complete.
- **What the record does in the release pipeline.**
  - **Ledger.** `scripts/release/produce-launch-ledger-block.mjs --block focus`
    reads the record from the candidate commit with `git show`, so an
    uncommitted file is ignored. A complete record writes the `focus` block
    with `inclusive: false`.
  - **Failures.** An incomplete record, invalid JSON, or a record combined with
    `AIVO_FOCUS_EVIDENCE_JSON` fails the run and writes nothing.
  - **Certificate.** `focus.candidate-certification` becomes NOT_APPLICABLE
    only for a complete, candidate-bound decision. The best outcome is then
    PARTIAL_SCOPED, never FULL_GO.
- **What the record does not do.** It has no field for platform scope and
  changes no flag. "Web Focus off, native mobile Focus excluded" must be stated
  in the approval document behind `approvalRef`:
  - `AIVO_FEATURE_FOCUS_SESSIONS` off on web;
  - the mobile-store-contract `initial` profile with `AIVO_FOCUS_IOS` off;
  - the Focus plugin excluding the native module.

  The flags stay off and are checked by F-2.

### Tasks

**D-1 (Devin): approval packet.** Write
`docs/release/focus-scope-decision-packet.md` for the three approvers.
It must say, with file references:
- what "Focus out of scope" means on web and on mobile (flags above, the
  `initial` store profile, the excluded native module);
- that accessibility requirements for everything still offered do not change
  (`rollout.md` section 6);
- that the certificate can reach at most PARTIAL_SCOPED;
- how Focus comes back: delete the record in a later candidate and supply full
  Focus evidence.

End the packet with the empty JSON shape above and a field-by-field note of
who fills what. Do not fill any field.

**D-2 (Devin): local completeness check.** Add `pnpm focus:scope-decision:check`.
- It runs `focusScopeDecisionProblems()` on the file at a path argument
  (default `docs/release/focus-scope-decision.json`).
- It prints each problem and exits 1 if there are any, or prints `complete`
  and exits 0. A missing file exits 2 with a clear message.
- Add a node test under `scripts/release/__tests__/` covering complete,
  missing approver, future date, wrong schema and missing file. That folder
  already runs in CI (`ci.yml` line 502), so the script-tests check
  stays green.

**L-F1 (Claude Code): commit the record, only after O-6.**
1. The owner gives the three names, the link and the date.
2. The lead writes the file, runs `pnpm focus:scope-decision:check`,
   `pnpm release:certificate:test`, `pnpm release:certificate:validate`
   and `pnpm audit:focus-truth`, and commits the file on its own with the
   owner named as the source in the commit message.
3. That commit becomes the frozen candidate. After it merges to `main`, an
   operator runs the ledger block:

```bash
gh workflow run launch-ledger-blocks.yml --ref main -f candidate_sha=<40-hex candidate> -f block=focus
```

`AIVO_FOCUS_EVIDENCE_JSON` must be empty in the `launch-human-evidence`
environment, or the producer refuses.

### Done when

- the record is committed and the check prints `complete`;
- the ledger `focus` block shows `inclusive: false` with the record's sha256;
- the production certificate lists `focus.candidate-certification` as
  NOT_APPLICABLE with a `scope-decision` reason.

---

## F-2 Focus production read-back

### What the script does

`scripts/ops/focus-production-readback.mjs` is strictly read-only.
- **Kubernetes:** it runs only `kubectl get deployment|configmap`, never
  Secrets.
- **Database:** it runs one SELECT inside `BEGIN TRANSACTION READ ONLY ...
  ROLLBACK` with `default_transaction_read_only=on`.
- **Output:** for the web and billing deployments, the value each pod would
  see for `AIVO_FEATURE_FOCUS_SESSIONS` and `AIVO_KILL_FOCUS`, plus every
  tenant override that turns `focusSessions` on. It prints tenant ids and
  tenant types only, never tenant names.

| Item | Value |
|---|---|
| Flags | `--context`, `--namespace` (default `aivo-prod`), `--web-deployment` (default `web-learner`), `--billing-deployment` (default `billing-svc`), `--database-url-env` (default `FOCUS_READBACK_DATABASE_URL`), `--json` |
| Database URL | Only from the named environment variable. It is refused on the command line and scrubbed from all output |
| Exit codes | 0 every section read cleanly; 1 a section returned an error; 2 usage error |
| Meaning of exit 0 | The read worked. It does not mean Focus is off; the operator judges the values |
| Expected production values | `AIVO_FEATURE_FOCUS_SESSIONS` off on web and billing; no tenant override turning Focus on unless O-7 lists it as approved |

### Tasks

**D-3 (Devin): runbook and record template.** Add
`docs/focus/production-readback-runbook.md`:
- the commands below;
- the pass criteria above;
- what to do when a value is reported as "set by secret ..., not read": a
  person with Secret access confirms it, and the script still never reads
  Secrets;
- a record template with these fields: date, candidate SHA, operator,
  context name, exit code, the two flag lines, the enabling-override count,
  and the judgement (pass or fail with reason).

Also:
- correct `docs/agent-handoff/staging-evidence-2026-12-11/report-devin.md`
  line 46, which says the output includes tenant names (it prints tenant
  types);
- confirm the real container name of `billing-svc` in `aivo-prod` from the
  Helm values, or say in the runbook that it is unverified. No `billing-svc`
  Deployment manifest exists under `infra/k8s`, so the script falls back to
  the first container.

**Operator (person from O-7): run it.** From a checkout of the deployed
commit:

```bash
node --test scripts/ops/__tests__/focus-production-readback.test.mjs
```

```bash
kubectl config get-contexts
```

Set `FOCUS_READBACK_DATABASE_URL` from your own secret store. Never paste it
into chat, a command line or a commit.

```bash
node scripts/ops/focus-production-readback.mjs --context <prod-context> --namespace aivo-prod --database-url-env FOCUS_READBACK_DATABASE_URL --json > focus-readback-<date>.json; echo "exit=$?"
```

```bash
unset FOCUS_READBACK_DATABASE_URL
```

Fill in the runbook's record template. Keep the JSON where O-7 says.

**L-F2 (Claude Code):** review D-3 and land it. When the operator returns the
filled record, check it against the pass criteria and record the outcome in
`lead-status.md` without copying any value O-7 says to keep private.

### Done when

- the runbook is merged;
- the operator's record shows exit 0, `AIVO_FEATURE_FOCUS_SESSIONS` off on
  web and billing, and zero unapproved enabling overrides;
- the record is stored where O-7 says.

---

## F-3 Staging gate mismatch

### The cause

- **Policy side.** In `scripts/ci/candidate-evidence-policy.json`, the `ci`
  and `db-certification` evidence entries override only `branches` for the
  `staging-certification` phase (to `main` and `claude/**`). They inherit
  `events: ["push"]`.
- **CI side.** Commit `4f4b4785` (2026-11-04) removed `claude/**` from
  `ci.yml`'s push trigger to halve Actions minutes. Its message says it
  knowingly left the policy's `claude/**` entries inert.
- **Result.** A branch SHA deployed with Deploy - Staging gets a green deploy
  and journeys, but `verify-candidate-ci` HOLDs on
  `identity-event-mismatch` and `certify` is skipped.

### Options for O-8

| Option | Change | Cost |
|---|---|---|
| **A (recommended)** | In both overrides, set `"events": ["push", "workflow_dispatch"]` next to `branches`. The top-level `events: ["push"]` stays, so production phases still accept only `main` pushes. Certifying a branch SHA then means: dispatch `ci.yml` on the branch, then Build & Publish Artifacts, then Deploy - Staging, each with the full SHA | A policy-digest change (see below) |
| B | Put `claude/**` back in `ci.yml`'s push trigger | Undoes the Actions-minutes saving. Breaks the pinned test at `production-mutation-graph.test.mjs` line 740 |
| C | Certify only `main` SHAs, and optionally delete the inert `claude/**` entries | No branch certification at all. Also changes the digest if the entries are deleted |

`pull_request` must stay excluded under every option. A pull-request run
tests a synthetic merge commit, while its API reports the PR head SHA, so
accepting it would certify a SHA whose own tree never ran. The core already
treats it as a merge-commit event.

Overrides replace rather than merge (`candidate-evidence-core.mjs`, the
`requiredEvidence` function), so the override must list `push` as well.

**Digest consequence.** Every verdict records the policy's sha256, and
`verify` refuses a decision made under a different policy. A post-rollout run
HOLDs if its pre-mutation verdict used another policy. Merge the change only
when no production promotion is in flight, and say so in the PR.

**HMAC key.** `docs/devops/candidate-evidence-verdict.md` (around line 503)
notes the verdict key is readable on `claude/**` runs, which is why it is not
scoped to a main-only Environment. Option A widens branch certification, so a
security owner should look at that note before O-9 is answered yes.

### Tasks (O-8 = A)

**A-1 (Antigravity): tests first.** In
`scripts/ci/__tests__/verify-candidate-evidence.test.mjs` add:
1. `requiredEvidence(policy, "staging-certification")` gives `ci` and
   `db-certification` events `[push, workflow_dispatch]` and branches
   `[main, claude/**]`;
2. `pre-mutation`, `post-rollout`, `production-migration` and `mobile-ota`
   still give events `[push]` and branches `[main]`;
3. staging-certification PASSes for a `workflow_dispatch` run on `claude/x`;
4. staging-certification HOLDs `identity-event-mismatch` for `pull_request`
   on `claude/x`;
5. pre-mutation HOLDs for `workflow_dispatch` (event mismatch) and for
   `claude/x` (branch mismatch).

Tests 1 and 3 must fail on today's policy, and the report must show that.
The fixtures compute the policy digest from the live file, so no digest is
hard-coded.

**A-2 (Antigravity): docs.** Update `docs/devops/candidate-evidence-verdict.md`
around lines 59 to 62 ("also accepts `claude/**` pushes") to describe
dispatched CI. Fix the stale repository name there
(`artpromedia/AIVO-LEARNING-ENTERPRISE-READY` should be
`artpromedia/aivo_learning`). Add the branch certification steps from
option A to `docs/ci/run-ci-locally.md` or the verdict doc.

**A-3 (Antigravity): do not touch the policy file.** The lead makes the
policy edit, so the digest change has one owner and one commit.

**L-F3 (Claude Code):** edit the two overrides, then run:

```bash
node --test scripts/ci/__tests__/verify-candidate-evidence.test.mjs scripts/ci/__tests__/production-mutation-graph.test.mjs scripts/ci/__tests__/migrations-workflow-events.test.mjs scripts/ci/__tests__/journal-on-main.test.mjs scripts/__tests__/check-branch-protection.test.mjs scripts/ci/__tests__/release-dag-seams.test.mjs
```

```bash
node scripts/ci/check-certification-marker-invariants.mjs
```

Then confirm with the owner that no production promotion is running before
the PR merges.

### Done when

- the new tests pass, and tests 1 and 3 failed before the policy edit;
- after merge, one real run shows the chain working: a `claude/**` branch
  with a dispatched green CI run, then Build & Publish Artifacts, then
  Deploy - Staging, ends with `verify-candidate-ci` PHASE_PASS and the
  `certify` job stamping `staging-certified-<sha>`.

---

## Prompts to send

### To Devin

> You are a collaborator on `artpromedia/aivo_learning`. Read
> `docs/agent-handoff/followups-2026-12-11/README.md` in full. Do items D-1, D-2 and D-3 only.
> Commit to `integration/followups-2026-12-11` with `Lane: devin (D-n)` in each
> commit, then add `report-devin.md` in that folder listing files, commands
> and pass counts, including anything that failed.
>
> Never write an approver name, approval link, date, kube context or database
> URL. Never run anything against production or staging. If a fact is not in
> the repository, say so in the report instead of guessing.

### To Antigravity

> You are a collaborator on `artpromedia/aivo_learning`. Read
> `docs/agent-handoff/followups-2026-12-11/README.md` in full. The owner chose option
> A for F-3. Do items A-1 and A-2 only, and do not edit
> `scripts/ci/candidate-evidence-policy.json`.
>
> Commit to `integration/followups-2026-12-11` with `Lane: antigravity (A-n)` in each
> commit. Add `report-antigravity.md` in that folder showing the new tests
> failing on the current policy and the commands you ran.

### To Claude Code

> Lead the follow-ups in `docs/agent-handoff/followups-2026-12-11/README.md`.
> Create `integration/followups-2026-12-11` from `main`. When Devin and
> Antigravity report, merge their work, review it adversarially, and fix what
> is wrong. Do L-F3 once O-8 is answered, L-F1 once O-6 is answered, and L-F2
> once the operator returns the record.
>
> Run the full checks named in each item and open one PR to `main` only when
> every item that does not wait on a person is done. List the items still
> waiting on people in the PR body.
