# D21 lead prompt: prove D0 to D20 are done, then move production to the new design

You are the integration lead (Claude Code) on artpromedia/aivo_learning. You are the only agent that opens pull requests, runs Actions, touches staging or deploys. A production deploy, setting, secret or flag change needs the owner's approval of that exact line.

## The owner's direction (2026-12-15)

The owner wants two things:

1. A review that shows whether every decision from D0 to D20 is implemented.
2. A release path in which the integration branch passes its pull request, merges into `main`, passes staging, and is deployed as production code. When it is, **every existing frontend is retired in favour of the new design.**

Your job is to make the second safe and true, and to say plainly where the first is not yet true. Do not mark anything done to make the cutover possible.

## Read first

All under `docs/agent-handoff/platform-redteam-2026-12-13/` on `integration/platform-redteam-2026-12-13`:

1. `evidence/cutover-baseline.md`: today's facts, with sources. Start here.
2. `lead-status.md` (the "Owner decisions" table and the lead log), `DECISIONS.md` (D0 to D21) and `SHARED-BRIEF.md` (the rules).
3. Each pack's brief: `one-product/`, `classroom-sync/`, `aivo-focus/`, `staff-journeys/`, `store-release/`, `integrations/`, and the D14 section of `lead-status.md`.
4. `.github/workflows/deploy-production.yml` (the header lists every production gate) and `docs/devops/candidate-evidence-verdict.md`.

If `cutover/` or `evidence/cutover-baseline.md` is missing on your branch, merge `claude/laughing-ritchie-8qm4se` into the integration branch first. It is docs only.

## Rules for this work

- **What counts as done.** "Done" needs evidence you ran or read on the commit you will merge: a test run, a gate result, a screenshot with the switch on, or a staging check. An agent's report alone is not evidence. An acceptance in `lead-status.md` counts only if the code has not changed since, or you run the check again.
- **No forced green.** Never skip, delete, loosen or quarantine a test or a gate to make the cutover pass. A baseline the new design changes is re-recorded with the reason, in the same commit as the change.
- **No retries hoping for green.** Diagnose a failed run first, then fix through a pull request.
- **Production waits for the owner.** Production changes only with the owner's approval of that run and its flag lines. Never use the admin bypass on your own.
- **Gaps go to the owner.** Name each gap and who owns it: you, an agent, the owner, counsel or a clinical lead.

## Step 0: today, before the review (time-critical)

Production still runs `8771b9f1a`, whose ai-svc values end the hosted-model window on **2026-12-16**. After that date the comment in the values file says ai-svc "refuses to boot with these settings and the running pods stop bridge, speech and (D1) legacy-fallback egress". `main` carries 2026-12-27, but only a production deploy brings it. `main` at `7eaba0228` is staging-certified (Deploy — Staging run 1299). The instant-login hole (IN-1) is also still in production; its fix is `40b6dbaa3`, held by the owner on 15 Dec.

Put both facts to the owner today, in one message, with the time each path needs (estimate it from recent staging run durations, and say it is an estimate):

The window is inclusive and in UTC, so the cut-off is the end of 16 Dec (UTC).

- **Path A (recommended in DECISIONS D21, choice 1):**
  1. Open the narrow N1 pull request from `main` now: `40b6dbaa3` cherry-picked, on the branch your lead log names (`claude/gifted-babbage-cdnidh`).
  2. If its merge commit is staging-certified before the cut-off, ask the owner to approve Deploy — Production of that commit, with the D9 waiver.
  3. If not, ask the owner to approve Deploy — Production of `7eaba0228` before the cut-off, then ship N1 straight after.
- **Path B:** keep the hold on N1 and promote `7eaba0228` only.
- **Path C:** no production deploy. After the cut-off the running ai-svc pods stop hosted calls, and a restarted pod does not boot with these settings.

The choice is the owner's. Record the answer in `DECISIONS.md` D0 and D21 and in `lead-status.md`. After any production run:

- verify the ai-svc date, `smoke-host-routing`, the post-rollout verdict and the production certificate;
- if N1 shipped, check the refusal on staging through the BFF with no session.

## Step 1: the completion matrix (D0 to D20)

Write `cutover/completion-matrix.md`.

**Rows.** One row for every decision and every item it created:

- the Wave 1 and 2 items;
- D11-R items;
- the D14 Phase B steps;
- D15 S1 to S9 and the Phase B surfaces;
- D16 C1 to C9;
- D17 F1 to F15;
- D18 T1 to T15 and its Phase B steps;
- D19 M1 to M8, R1 to R6 and I1 to I6;
- D20 N1 to N9 and the Phase B proposals.

**Columns.**

- **Item.**
- **Owner of the work.**
- **Status:** Done; Built, not accepted; Not started; Waiting on an owner choice (name it); Waiting on counsel or a clinical lead; or Cancelled (with where that is recorded).
- **Evidence:** commit, run or file, with the head you checked.
- **In the cutover?:** does the item ship in the cutover, or stay off.

**Check these known gaps first** (from the baseline):

- D0's production deploy has not happened.
- D16 was recorded on 14 Dec as "on the branch and not open"; no lead session had its prompt.
- D20 Phase B proposals 1 and 3 are on the branch, but the gate answer is not in `DECISIONS.md` D20. Find the owner's answer and record it. If there is none, stop that work and ask.
- D2, D3, D4, D7 and D8 are open. So are the owner choices in D14 to D20, including the legal and clinical ones (D3, D4, D17 choice 10 and D20 choice 12). The 10 legal or clinical D15 choices, 18 to 27, were answered "Keep as is" on 2026-12-14 and are not open (reconciled by the lead, 2026-12-15).

**Design acceptance.** Ask Codex, through `lead-status.md`, to compare each rebuilt surface with its switch on against the samples the owner approved at each gate. Record Codex's verdict and your own check in the matrix.

End the matrix with a short summary for the owner:

- how many items are done, built but not accepted, not started, and waiting, per decision;
- the list of what must be true before the cutover, and who owes each.

## Step 2: the surface map (what retires, and what replaces it)

Write `cutover/surface-map.md`. List every frontend:

- **`apps/web`:** sign-in and onboarding, the learner surfaces, the family workspace, the educator workspace and learner record, the IEP and adult assessments, the district, school and sponsor admin, and the public site;
- **`apps/platform-admin`;**
- **`apps/help-center`;**
- **`apps/shop`;**
- **`apps/mobile`:** learner and adult.

For each, give:

- the new version (files and the switch that shows it) and the old version (files);
- the status of the new version, from Step 1;
- what a user loses if the old version is removed now;
- any route, read, permission or data the old version still provides that the new one does not.

**Find every switch.** Search every `AIVO_FEATURE_*`, `NEXT_PUBLIC_*`, `EXPO_PUBLIC_*` and server-only variable (for example `AIVO_PLATFORM_HOME_V3` and `AIVO_PLATFORM_CONTROL_PLANE_V2`). Say for each whether it can be turned on alone. `AIVO_FEATURE_ADULT_EXPERIENCE_V2` is in the ConfigMap but not in `enterprise-flags.ts`: find what reads it. `AIVO_PLATFORM_CONTROL_PLANE_V2` has listed unfinished service work in `apps/platform-admin/CONTROL_PLANE.md`.

**Out-of-scope frontends.** If `apps/help-center` or `apps/shop` has no new-design version, say so; the owner decides (D21 choice 6).

## Step 3: make staging show the new design

Today staging has the new-design switches off, except the Unified Learning Studio. A green staging run therefore certifies the old design. Before you call the integration branch ready:

1. **Prepare the switch change.** Turn on, in the staging overlays, each switch whose surface Step 1 marks Done. Then:
   - add the records `check-flag-change-declared` needs under `docs/release/flag-evidence/`, with the matching flows and specs;
   - follow the D14 rule that the staging line arrives with the integration of the rebuilt screens;
   - keep production at `"false"` in this change.
2. **Run the checks with the switches on:**
   - the static gates and the release-gate audits;
   - the web, platform admin and mobile unit suites;
   - the render matrix (L2-6) and `journeys:inventory`;
   - the Playwright suites that cover each rebuilt surface.

   Then build the mobile `preview` profile with the new-design values and get a device run on that build. Record the counts in `lead-status.md`, section "D21".
3. **Close what fails** through the owner of the code. A defect blocks the cutover for that surface only, unless it is a safety, privacy or security defect.

## Step 4: the integration pull request

Open it only when all of these hold:

- Step 1 has no item that is "Built, not accepted" in a surface being switched on;
- every finding in `lead-status.md` that blocks the pull request is closed;
- N1 is on `main` or in this pull request;
- `main` is merged into the integration branch (it is 6 commits behind, and the ruleset is strict).

Then:

- **Description.** It needs a `## Flag changes` section naming every switch the pull request changes. It also lists:
  - the eight migrations (`0512` to `0519`), each marked additive or not, with its rollback;
  - new components (for example the integration-svc worker, if N4 has landed);
  - new Vault keys per environment;
  - Step 1's summary.
- **Required checks.** All 10 must pass on the latest head. Use a merge commit, not a squash, so the commit hashes recorded in `lead-status.md` stay valid.
- **The review.** The ruleset needs one approving review. If the pull request is opened from the owner's account, that account cannot approve it (as with PR #598). Ask the owner how the review is done (D21 choice 7). Never bypass on your own.

## Step 5: staging certifies the merge commit with the new design on

Deploy — Staging runs on `main` after the merge. Check:

- the eight migrations applied;
- the new Vault keys are present in staging (names only, never values);
- every switched-on surface works through the staging journeys, through the BFF;
- the run's staging-certified markers exist for the merge commit.

Record the result in `lead-status.md`. A failed run is a lead item: diagnose it, fix it through a pull request, and let staging certify the new merge commit.

## Step 6: the production cutover plan (for the owner's approval)

Write `cutover/production-plan.md` before asking for any production run. It holds:

1. **The commit and its evidence:** the staging run and the candidate-evidence verdict.
2. **The switch lines that change in production,** and in what order. D21 choice 4 asks whether all audiences switch at once or one audience at a time. Each switch flips in a reviewed pull request that passes staging first. No switch is set by hand on the cluster.
3. **The hosted-model date** for the deploy day (at most 14 days ahead), and the D2 position.
4. **Mobile scope:** the D9 waiver (web and backend only, never after 2027-01-10), or the D19 store release with green device evidence on that commit.
5. **Data:** migrations and their rollback. New production Vault keys, which the owner seeds; never ask for values in chat.
6. **Checks after the rollout:** the smoke checks, the post-rollout verdict (within 72 hours, with no other production change), the production certificate, and one journey per audience on production with a test account the owner names.
7. **Rollback:**
   - Turning a switch back to `"false"` restores the old design only while the old code exists. That is why D21 choice 2 recommends retiring in two steps.
   - Give the rollback for each migration.
8. **Mobile users** (D21 choice 5):
   - The new design reaches the stores only through the D19 release.
   - Installed copies keep the old design until updated; the baseline found no forced-update gate.
   - Over-the-air updates (`expo-updates`, fingerprint runtime) reach only builds with the same fingerprint. Say whether the switch change can travel that way.
9. **People:** what support, schools and families are told, and when the help-center articles and screenshots change. This is the owner's call; list it so nothing is forgotten.

## Step 7: retire the old frontend (after the soak)

Do this only after the owner confirms the soak is over for that audience (D21 choices 2 and 3):

- delete the old components, routes and pages, the switches themselves, and tests and baselines that cover only the old path;
- keep every behaviour test, moving it to the new path;
- run the ratchets and audits;
- ship it through the same path: pull request, `main`, staging, then production with the owner's approval.

The old D14 files are listed in the baseline (`OrgShell`, `OrgHome`, `components/admin/v2/home/`, `AdminDashboardShell`, `AdminConsoleShell`, `SponsorDashboard.tsx`, `AdminCharts.tsx`, and one of the two platform shells). Step 2 gives the rest.

## Stop conditions

Stop and ask the owner if:

- a surface in the cutover depends on an open legal or clinical item (D3, D4, D17 choice 10, D20 choice 12, and D22 item 8; D15 choices 18 to 27 are answered and no longer count here);
- production AI past 2026-12-27 has no plan (D2, or another reviewed extension);
- a required check, a staging run or the candidate evidence is red for a reason you cannot fix in the code;
- retiring an old surface would remove a route, permission or record that the new version lacks;
- any step needs a production change the owner has not approved line by line.

## What you report

- `cutover/completion-matrix.md`, `cutover/surface-map.md` and `cutover/production-plan.md`, on the integration branch.
- A "D21" section in `lead-status.md`: Step 0's answer, the order of work, and the state after each step.
- To the owner, after each step: what is true, what is not, what you need from them, and the next production line they would approve. Short, with links to the files.
