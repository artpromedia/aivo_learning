# Staging journey evidence fixes: work split (2026-12-11)

Findings, evidence and the seven fix prompts are in `docs/redteam-staging-journey-evidence-2026-12-11.md`. This folder splits that work between three agents and says how it comes back together.

## Roles

- **Claude Code (lead).** Owns the lesson-generation defect and the CI gate wording, integrates every lane, runs all git actions apart from the collaborators' own commits and pushes, runs the full local verification, and opens the one pull request. It opens nothing until the definition of done below is met.
- **Antigravity (collaborator).** Owns the two auth and e2e fixes: the J10 step-up locator and the collaboration-invitation acceptance. Brief: `handoff-antigravity.md`.
- **Devin (collaborator).** Owns fixture honesty for `lesson.servable` and the Focus-off web work, including the inert scope-decision mechanism. Brief: `handoff-devin.md`.

Both collaborators read `SHARED-BRIEF.md` first. Its rules override their own handoff.

## Integration branch

`integration/staging-evidence-2026-12-11` on `origin`, created by the lead from the commit that added this folder.

- Collaborators commit and push their work there, and nowhere else. Their file lanes do not overlap, so a rebase onto the branch tip cannot conflict unless someone leaves their lane.
- The lead fetches the branch, merges it into the lead branch `claude/busy-goldberg-upcblj`, compiles, tests, and opens the pull request from the lead branch.

## Work split

| Item | Owner | Red-team prompt | What it fixes |
|---|---|---|---|
| L-1 | Lead | P1 | learning-svc refuses correct lessons for 4.NF.C.5 (`objective_drift`, `role=target`); names the `schema_invalid` stage |
| L-2 | Lead | P6 | `assert-journeys-ran.mjs` calls deferred `test.fixme` rows an "operator waiver" |
| L-3 | Lead | | Integration, shared generated files, full local verification |
| L-4 | Lead | P3 Task C | Identity-svc pre-link for invitation acceptance, only if the owner approves O-1 |
| AG-1 | Antigravity | P4 | J10 helper loses the step-up form after the enrolment heading changed |
| AG-2 | Antigravity | P3 Tasks A, B | Collaboration invite: link the fixture recipient, fail fast on accept-invite, honest 409 UI |
| AG-3 | Antigravity | P3 Task C | Written proposal for the pre-link rule (input to O-1) |
| DV-1 | Devin | P2 | `lesson.servable` counts reserve rows the journey cannot claim |
| DV-2 | Devin | P5 Task A | Web still advertises Focus when it is off |
| DV-3 | Devin | P5 Task B | Read-only production read-back of the Focus flag and tenant overrides |
| DV-4 | Devin | P5 Task C | Inert scope-decision path for the launch ledger and production certificate |
| P7 | Owner | P7 | Clerk staging and production configuration checklist |

## Decisions the owner has to make

| Id | Question | Lead's recommendation | Blocks |
|---|---|---|---|
| O-1 | Should accepting a collaboration invitation link a pre-Clerk adult through an explicit pre-link (a `clerk_migration_ledger` row for that Clerk user), using the same rule ordinary sign-in uses? Email possession alone would still never link. | Yes, ledger row only. Read AG-3 first. | L-4 |
| O-2 | If L-1 finds the target-role prompt must change, bump `LESSON_PROMPT_VERSION`? A bump invalidates cached cells and the sealed scorecard. | No. Fix the gate side first and bump only if a staging run still shows drift. | L-1 only if needed |
| O-3 | Approve a first-release scope without Focus (product, legal, accessibility), per `docs/focus/rollout.md:42-49`. | Yes, once DV-4 has landed. | Production certificate, not staging |
| O-4 | Dispatch `Build & Publish Artifacts` and then `Deploy - Staging` with `git_sha` set to the integrated lead-branch SHA before the pull request opens. The lead cannot start GitHub Actions from its environment. Note: this displaces main's build on shared staging for the length of the run. | Yes. It is the only proof that everything is fixed. | Definition of done item 3 |
| O-5 | Complete the P7 staging items: TOTP MFA on the staging Clerk instance, `STAGING_CLERK_MATRIX_WAIVER` unset, Clerk and fixture secrets present. | Yes, before O-4. | J10, clean marker |

## Definition of done (the pull request opens only after all of this)

1. Every lane item is closed in its report: AG-1, AG-2, AG-3, DV-1 to DV-4, L-1, L-2. L-4 is either implemented (O-1 yes) or recorded as a known gap with the owner's answer (O-1 no).
2. On the integrated lead branch, every check in `LEAD-INTEGRATION.md` "Verification" passes, or fails identically on the base and is listed as pre-existing.
3. A `Deploy - Staging` run on the integrated SHA (O-4) shows: core lane green; fixture lane 20 of 20; contract lane green; Clerk matrix 21 of 21; exchange lane with 3 live and 18 rows labelled deferred; the clean `staging-certified-<sha>` marker. If the owner declines O-4, the pull request opens with the staging result recorded as pending and says so in its first line.
4. `docs/redteam-staging-journey-evidence-2026-12-11.md` is updated with what each fix actually did and with the staging run id.

## Order

1. The owner sends `handoff-antigravity.md` and `handoff-devin.md` to the collaborators and answers O-1 and O-5.
2. Lanes run in parallel. Each collaborator pushes after every closed item, not only at the end.
3. The lead integrates after each push, so breakage is found early.
4. When all items are closed: full verification, then O-4, then the pull request.

Progress is logged in `lead-status.md`.
