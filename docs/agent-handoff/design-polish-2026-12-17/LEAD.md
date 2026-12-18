# Lead: own work and assembly

Claude Code is the lead for this wave. It is the only agent that opens pull requests, runs GitHub Actions, writes switches, workflows, access rules and visual baselines, touches staging, or writes to any branch but the collaboration branch. Revised 2026-12-18.

## Lead items

- **L1. Branch and briefs.** Cut `integration/design-polish-2026-12-17` from `main` at `5acd13a7` and push this folder. Done with the first commit. Revised on 2026-12-18 to cover every role and journey: `roles/`, the contract and journeys in `README.md`, new prompts, `capture-roles.mjs`.
- **L2. Captures.** Done locally: the homes of 13 roles at 390 and 1440 px and 37 more pages at 1440 px, with the design switches on and off (`evidence/roles/`). Still to do: the same on staging at 390, 834 and 1440 px once a browser is connected and Devin's D0.10 accounts exist; the platform-admin app running; the phone app on a simulator. Findings go into the role files with the next free number.
- **L3. Gate P.** Take Codex's C1 samples to the owner with questions P1 to P11 in `README.md` section 8, record the answers below, and tell each agent which items open.
- **L4. Ratchet.** Wire Devin's D0.11 ratchet into the CI workflow as a required check once its per-folder counts land; keep the `strict` lists; approve the visual baselines Antigravity's checks need.
- **L5. Assembly.** Review every push to the collaboration branch within the day: read the diff, run typecheck, lint and tests locally, look at the captures, walk the journey the item belongs to, and answer in the review log. Send back anything that breaks a rule in `SHARED-BRIEF.md`.
- **L6. Antigravity's A0.2.** Review the learner-stage switch change before it is accepted: the switch is read once per session on the server, a failed fetch never falls back to the old design, the switch's definition and manifests are untouched, and both switch states are tested.
- **L7. Access.** Record the owner's answer to P11 below. With "yes", make the EDU-02 change myself (`lib/iep/workspaceAccess.ts`, the staff and IEP layouts) with a test that sessions issued today still work, before Codex moves the case-manager and counselor journeys.
- **L8. The shared package.** With P9 "yes", add `packages/ui` to the workspace and its consumers' manifests, then hand it to Codex. With "no", record where the kit lives instead.
- **L9. Switches.** No switch changes in this wave unless the owner asks. Polish reaches production users only through shared primitives (P3) or the owner's D23 switch-on; say which applies in the pull request.
- **L10. One pull request for the wave.** When Phase 3 in `README.md` section 10 is complete, open one pull request from the collaboration branch to `main`, run the required checks, put it on staging, walk every journey in section 5 there at the three widths and on the phone, and bring the result to the owner. Production waits for the owner's approval.

## How assembly works

1. Agents push small commits to `integration/design-polish-2026-12-17`, each in its own lane, with a report entry.
2. The lead pulls, reviews, and either accepts (noted in the review log) or sends it back with the reason.
3. Conflicts across lanes are resolved by the lead, never by force-push.
4. Requests for the lead in the reports are answered here within the day, or passed to the owner.
5. At the end the lead opens the pull request, starts the checks, deploys to staging, and brings the result to the owner.

## Gate P answers

_None yet. Questions P1 to P11 are in `README.md` section 8._

- 2026-12-18: the owner will answer P1 to P11 after seeing Codex's C1 samples. C1 therefore comes first in Codex's lane; C2 to C4, Antigravity's A1 and Devin's D1 wait for the answers. Phase 0 work (C0, A0, D0) goes ahead.

## Review log

| Date | Agent | Commit | Item | Result |
| --- | --- | --- | --- | --- |
| 2026-12-18 | Lead | this commit | L1 revision | Review widened to 13 roles and 9 journeys; contract UC-1 to UC-14; lanes re-cut by role; prompts rewritten. Agents re-read before starting. |
