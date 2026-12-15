# Proposal: branch and pull-request clean-up (D8, lead item L2-5)

13 December 2026 | Lead | For the owner's decision. Nothing in this proposal has been done.

The repository has 851 branches and 41 open pull requests. This lists what the policy in `DECISIONS.md` D8 would close or delete, what it would leave alone, and the questions the policy does not answer. The full branch list, one row per branch with its class, is `evidence/branch-cleanup-2026-12-13.csv`.

## The policy as proposed in D8

1. Close a pull request with no activity for 60 days, after a comment that names what replaced it.
2. Delete a branch whose pull request merged.
3. Keep one integration branch per handoff.

Closing a pull request and deleting a branch are visible to everyone and are done one at a time through GitHub, so each step below waits for the owner's yes.

## How the list was built

Read on 13 December 2026 from the GitHub API: every branch with its tip, every open pull request, and every closed pull request (556, of which 494 merged). "No activity" is the pull request's last-updated date; the cut-off is 14 October 2026. A branch counts as merged only when a pull request from it merged **and** the branch tip is still the commit that was merged. A branch with no pull request was compared with `main` where its tip is in the lead's checkout; for the rest only the API data is known.

## What the policy would do

### Pull requests to close (3)

All three are drafts from July with no activity since the day they were opened.

| Pull request | Opened | Last activity | Author | Title | Replacement to name in the closing comment |
| --- | --- | --- | --- | --- | --- |
| 6 | 2026-07-13 | 2026-07-13 | artpromedia | Production readiness: complete all stubbed workflows end to end | The owner names it; the lead found no single successor |
| 17 | 2026-07-17 | 2026-07-17 | Copilot | fix(admin-svc): make publish-floor validator injectable to fix content-cms tests | The owner names it, or "no longer needed" if the tests pass on `main` |
| 20 | 2026-07-18 | 2026-07-18 | Copilot | Accept raw kubeconfig secrets in scorecard publish and deploy workflows | The owner names it, or "no longer needed" |

The lead has not checked whether the changes in these three still apply to `main`. That check comes before the closing comment is written.

### Branches to delete (358)

| Class | Count | Why it is safe |
| --- | ---: | --- |
| Merged into `main`, tip unchanged since the merge | 350 | The pull request holds the full record, and GitHub can restore the branch from it |
| No pull request, tip already contained in `main` | 8 | Every commit is on `main` |

Four of the 350 are old integration branches whose pull requests merged: `integration/certification-320-321` (322), `integration/runpod-serverless-312-316` (317), `integration/e2e-model-ci-fe8c7d` (518) and `integration/followups-2026-12-11` (599). The number is the merged pull request.

### Kept without question (52)

| Class | Count |
| --- | ---: |
| Head of an open pull request | 41 |
| Base of an open pull request | 2 |
| Protected (`main`, three `release/*`, three `hotfix/*`) | 7 |
| The two current integration branches | 2 |

## What the policy does not decide (441 branches)

| Class | Count | The question |
| --- | ---: | --- |
| No pull request, tip not known to be in `main` | 355 | Delete after a per-branch check that nothing unmerged matters, or keep. By prefix: 186 `claude/`, 80 `devin/`, 36 `wip/`, 53 others. Four are old integration branches: `integration/merge-all-20261030`, `integration/staging-1282-journey-evidence`, `integration/staging-candidate-69a73f59`, `integration/staging-evidence-2026-12-11` |
| Pull request closed without merging | 57 | The work was abandoned on purpose or replaced. Delete, or keep as a record |
| Merged into another branch, not `main`, tip unchanged | 15 | Safe to delete only if the base branch itself reached `main`. Eight target `claude/modest-fermat-ao0gzj`, which has no pull request |
| Merged, but the branch received commits after the merge | 14 | The later commits are on no pull request. Listed below |

Branches with commits after their merge: `ccr-586d77dd-r9ib4p` (568), `ccr-ecadec0d-o88v9d` (566), `claude/aivo-privacy-analytics-system-ok561g` (94), `claude/aivo-production-deployment-71s0lw` (109), `claude/awesome-fermat-ase720` (141), `claude/e2e-teacher-locale-isolation-tvshfy` (111), `claude/fervent-planck-rndsb5` (538), `claude/great-bardeen-kqpn14` (359), `claude/jolly-newton-4z013h` (40), `claude/new-session-4i1kjm` (468), `claude/new-session-bghnlv` (444), `codex/opt-in-family-trials-30-days` (485), `devin/1790543813-lesson-completion-engagement-23502` (144) and `l10n/machine-translation` (570). The number is the merged pull request.

**Two branches in these classes are in use today and must be kept whatever the owner decides for the rest:** `ccr-586d77dd-r9ib4p`, the lesson-journey lead's branch, which has 19 commits not on `main` (notes, and one learning-svc fix); and `claude/laughing-ritchie-8qm4se`, the lead's authoring branch for this handoff, listed under "no pull request". The authoring branch was merged into `integration/platform-redteam-2026-12-13` on 13 December after this list was made, so nothing on it is unmerged any more, but another lead session may still write to it.

## Open pull requests the policy leaves open (38)

None of these is 60 days idle, so the policy closes none of them. Three things the owner may want to act on anyway:

- **Next to reach 60 days.** 304 (27 December), 346 and 350 (30 December), 374 (4 January) and 385 (5 January).
- **Stacked drafts.** Thirteen platform-admin control-plane drafts (578 to 590), eleven of them based on another draft's branch, and four curriculum pull requests (474, 476, 477, 479) based on each other. Deleting any base branch closes the pull request above it, so none of these branches is in the delete list.
- **Drafts.** 20 of the 41 open pull requests are drafts.

## What the lead asks the owner to decide

1. Whether to adopt the three rules as the standing policy (D8).
2. Whether to close pull requests 6, 17 and 20, and what each closing comment should name as the replacement.
3. Whether to delete the 358 branches in "Branches to delete".
4. What to do with each of the four classes under "What the policy does not decide". The lead recommends: delete the 57 closed-unmerged branches after the owner skims the list; leave the 14 moved branches and the 15 merged-elsewhere branches until someone checks each one; and for the 355 without a pull request, delete only after a per-branch comparison with `main` that the lead can run and report first.

## How it would be carried out, once approved

- One class at a time, smallest first, with the exact list from the CSV and a count before and after.
- Before each deletion the lead re-reads the branch tip and skips any branch whose tip has changed since 13 December 2026.
- A deleted branch whose pull request exists can be restored from the pull request page. A deleted branch without a pull request can be restored only by someone who still has the commit, so the lead records each deleted tip in this folder first.
- No protected branch, no branch with an open pull request and no current integration branch is touched.
