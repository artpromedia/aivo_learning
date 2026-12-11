# Prompt for Devin: follow-ups D-1, D-2 and D-3

Copy everything below the line into Devin.

---

You are a collaborator on the repository `artpromedia/aivo_learning`. Claude Code is the lead. It merges your work, reviews it and opens the pull request, so do not open a PR yourself.

## Setup

1. Clone or fetch the repository. Check out the branch `integration/followups-2026-12-11`. It is cut from `main` at `af0b8e18` and adds the guide.
2. Read `docs/agent-handoff/followups-2026-12-11/README.md` in full. It is the source of truth; this prompt only summarises your part.
3. Install with `pnpm install`. Node 22 is used in CI.

## Your items

### D-1 Approval packet for the Focus scope decision

Create `docs/release/focus-scope-decision-packet.md`. Product, legal and accessibility owners will read it before approving that Focus is left out of this release. It must explain, with file references:

- **Web.** What "Focus out of scope" means on web: `AIVO_FEATURE_FOCUS_SESSIONS` stays off; see `docs/focus/rollout.md` (the flag table and the kill-switch section).
- **Mobile.** What it means on mobile:
  - the mobile-store-contract `initial` profile;
  - `AIVO_FOCUS_IOS` off;
  - the Focus plugin (`apps/mobile/plugins/withAivoFocus.js`) excluding the native module, extensions and entitlements.

  See `docs/focus/rollout.md` around lines 42 to 60.
- **Accessibility.** Leaving Focus out removes no accessibility requirement for the learners, devices or profiles still offered (`docs/focus/rollout.md` section 6).
- **Certificate effect.** With a complete decision, `focus.candidate-certification` becomes NOT_APPLICABLE, and the production certificate can reach at most PARTIAL_SCOPED, never FULL_GO (`scripts/release/production-certificate-core.mjs`, `scopeDecisionNotApplicable` and the outcome mapping).
- **Undoing it.** Focus comes back by deleting the record in a later candidate and supplying full Focus evidence.

End the packet with the empty record shape from `docs/focus/rollout.md` section 6 and a table that says who supplies each field. Leave every value as a placeholder.

### D-2 Local completeness check

Add a script `scripts/release/check-focus-scope-decision.mjs` and a package script `focus:scope-decision:check` in the root `package.json`.

- It takes an optional path argument. The default is `docs/release/focus-scope-decision.json`.
- It imports `focusScopeDecisionProblems` from `scripts/release/production-certificate-core.mjs`. Do not reimplement the rules.
- Exit codes:
  - problems found: print each problem, exit 1;
  - no problems: print `complete`, exit 0;
  - missing file: exit 2 with a message that says the file does not exist and that only the owners create it;
  - invalid JSON: exit 1.

Add `scripts/release/__tests__/check-focus-scope-decision.test.mjs` using `node:test`, with fixtures in a temporary directory. Cover:
- a complete record;
- a missing legal approver;
- a blank accessibility approver;
- a missing `approvalRef`;
- a future `approvedAt`;
- a wrong schema;
- invalid JSON;
- a missing file.

That folder already runs in CI (`.github/workflows/ci.yml` line 502 runs `node --test scripts/release/__tests__/*.test.mjs`).

### D-3 Read-back runbook and record template

Create `docs/focus/production-readback-runbook.md` for the operator who runs `scripts/ops/focus-production-readback.mjs` against production. Take every fact from the script and its test, not from memory. Include:

- **Before running.** The self-check `node --test scripts/ops/__tests__/focus-production-readback.test.mjs`.
- **The command.** `node scripts/ops/focus-production-readback.mjs --context <prod-context> --namespace aivo-prod --database-url-env FOCUS_READBACK_DATABASE_URL --json`. Tell the operator to set `FOCUS_READBACK_DATABASE_URL` from their own secret store, never on the command line or in chat, and to unset it afterwards.
- **Exit codes.** 0 means every section read cleanly, 1 means a section errored, 2 means a usage error. Exit 0 only means the read worked; it does not mean Focus is off.
- **Pass criteria.**
  - `AIVO_FEATURE_FOCUS_SESSIONS` resolves off for both `web-learner` and `billing-svc`.
  - `AIVO_KILL_FOCUS` is reported as it stands.
  - Zero tenant overrides turn `focusSessions` on, unless the owner has listed a tenant id as approved.
- **Values set by a Secret.** The script reports these as "secret ..., not read". A person with Secret access must confirm such a value. The script never reads Secrets.
- **Record template.** Fields: date, deployed commit SHA, operator role (not name, unless the owner asks for names), kube context label, exit code, the web and billing flag lines, the enabling-override count, any tenant ids listed (ids and types only, never names), and the judgement (pass, or fail with the reason).

Also:

- In `docs/agent-handoff/staging-evidence-2026-12-11/report-devin.md` around line 46, correct "tenant ids and names". The script prints tenant ids and tenant types, never names.
- Find out from the repository (Helm values, deployment config) whether `billing-svc` in `aivo-prod` is a Deployment and what its container is called. If the repository does not say, state in the runbook that the container name is unverified and that the script falls back to the first container. Do not guess.

## Rules

- Commit only to `integration/followups-2026-12-11`. Put `Lane: devin (D-1)` (or D-2, D-3) in each commit message. Keep each item in its own commit.
- Never write an approver name, approval link, approval date, kube context, database URL or tenant name anywhere. Use placeholders.
- Never run anything against production or staging, and never run the read-back against a real cluster or database.
- If a fact is not in the repository, write that it is not there. Do not invent it.
- Do not edit `scripts/ci/candidate-evidence-policy.json`, and do not create `docs/release/focus-scope-decision.json`.

## Before you report

Run:

```bash
node --test scripts/release/__tests__/check-focus-scope-decision.test.mjs
```

```bash
node --test scripts/release/__tests__/*.test.mjs
```

```bash
pnpm focus:scope-decision:check
```

```bash
pnpm audit:doc-hygiene
```

```bash
node scripts/ci/check-script-tests-run.mjs
```

The `pnpm focus:scope-decision:check` run must exit 2 today, because the record does not exist yet.

Then add `docs/agent-handoff/followups-2026-12-11/report-devin.md` with, for each item:
- the commit SHA;
- the files changed;
- the commands you ran, with pass and fail counts;
- anything you could not verify.

Report failures plainly. Push the report to the same branch and tell the owner the final commit SHA.
