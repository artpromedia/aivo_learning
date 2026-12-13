# Lead integration: Claude Code

You are the lead. You are the only agent that opens pull requests, runs GitHub Actions, touches staging, or deploys, and you need the owner's approval before anything reaches production. Codex, Devin and Antigravity push only to `integration/platform-redteam-2026-12-13`. Read `README.md`, `SHARED-BRIEF.md`, `DECISIONS.md` and the three handoffs before Wave 0.

Keep `lead-status.md` on the integration branch current: which wave is open, the base SHA, which items are cancelled or reassigned, and every owner decision with its date. The other agents read it before each work item.

## Wave 0: before anything else (target 2026-12-15)

### L0-1 · Release before the vendor window closes (D0)

`main` stops hosted generation in production after 2026-12-16. PR #598 (`claude/busy-goldberg-upcblj`, head `5e2b44de`) moves the date to 2026-12-27 and carries the host-routing fixes that failed Deploy — Production #125 (admin health behind Cloudflare Access, www to apex redirect losing the path).

1. Find out why PR #598 is `blocked` (required checks or review) and fix what is in reach without weakening a check.
2. Ask the owner to approve merging PR #598 and running Deploy — Production. Use D9 for the mobile evidence: the last promotion used the waiver; if the owner keeps it, record the reason in the run input.
3. After the deploy, confirm the production ai-svc pods run with the new date, `smoke-host-routing` passes, and post-rollout evidence is recorded. If the deploy fails, report the failing job and log lines to the owner before 2026-12-16.

### L0-2 · Make the next Mobile E2E run able to reach devices

Runs 1632 (PR #598) and 1634 (scheduled `main`) both failed in `seed-preflight`, before any device started:

- **Served-lesson gate:** `learner.alpha` with Nova got HTTP 503 `lesson_generation_unavailable` (`ai_unreachable` in 1632, request `lsp-03d2545861c2`; `schema_invalid` at `step:s5.activity.content` in 1634, request `lsp-2676ce4568f3`), and the stocked reserve was keyed to a different request. Pull the learning-svc and ai-svc staging logs for both request ids and attach them to the integration branch as `evidence/staging-preflight-2026-12-13.md` (no learner data, no secrets) for Devin's DV1-6.
- **Transient learners:** 6 survive reaping, which is exactly the bound of 6, because removal is refused with `42501 permission denied for table learner_intervener_assignments`. Deploy the family-svc fix from `dcebc06f` to staging (it is in PR #598), then run the one-time authorized cleanup the controller asks for, through the documented fixture route or runbook in `docs/ops/staging-fixture-routes.md`, never by hand in the database.
- Check staging ai-svc health and hosted bridge reachability around the run 1632 timestamp.

Do not start another full Mobile E2E run until both are addressed; each run costs about four hours of device time.

### L0-3 · Quiesce competing runs (D5)

Runs 1632, 1633 and 1634 ran at once on the same fixture leases. Until D5 is answered, start no PR-lane Mobile E2E run while an exact-release or scheduled run holds leases. Let run 1633 (`integration/followups-2026-12-11`, same SHA as PR #598) finish or cancel it, with the owner's okay, since it duplicates 1632.

### L0-4 · Open the integration branch

Create `integration/platform-redteam-2026-12-13` from `main` after PR #598 merges, or from `claude/busy-goldberg-upcblj` if it has not merged by 2026-12-15. Include this folder (`docs/agent-handoff/platform-redteam-2026-12-13/`) and `design_handoff_aivo_studio_v15/`. Confirm no workflow has a `push` trigger that matches `integration/**`. Write `lead-status.md` with the base SHA and "Wave 1 open", and push.

### L0-5 · Collect decisions

Send the owner D1 to D9 from `DECISIONS.md` and record the answers. D12 (subjects first, one guide in lessons, the tutor only in homework help) was decided on 2026-12-13; copy it into `lead-status.md` so every agent sees it. D0 and D9 are needed now; D1 variants and D6 come at Gate A; D7 comes after Devin's DV2-7.

## Wave 1: honest input, safe generation, a suite that can go green

### Integrate

For each agent push: `git fetch origin integration/platform-redteam-2026-12-13`, read the commits (`git log --format='%h %s%n%b' base..origin/integration/platform-redteam-2026-12-13`), check each commit's `Lane:` trailer against the files it touches, and check that no commit weakens a gate (rule 4), names a model, or adds a dependency or migration without approval. Run the verification commands from each handoff on the integrated head. Resolve cross-lane conflicts yourself and record them in `lead-status.md`. Never force-push the integration branch.

### Your own items

- **L1-1 · Print the failing attempt's log.** `.github/workflows/mobile-e2e.yml` (about lines 2562 and 4468 at `8771b9f1`) prints only the last test directory's `maestro.log`. Print the failing attempt's log tail and `adb logcat -b crash`, matching Antigravity's AG1-3 journal fields.
- **L1-2 · Concurrency and fixture isolation** per D5: one concurrency group for exact-release and scheduled runs; PR lanes either on their own fixture family or queued behind it.
- **L1-3 · Lesson abandon route.** `apps/web/src/lib/services/bff-allowlist.ts` has no "abandon" entry. Confirm the learning-svc route the mobile client calls, add the allowlist entry, and add a test that the BFF forwards it with the learner's own auth.
- **L1-4 · Requests from agents.** Apply the "Requests for the lead" from each Wave 1 report, or answer each one in `lead-status.md`.

### Ship Wave 1

1. Open one pull request from the integration branch to `main`. Follow the repository's PR template, list every closed item with its test, and list what is not done.
2. Get CI green without weakening anything. Merge only with the owner's approval.
3. Run Deploy — Staging. Staging deploys succeeded 2 times in the last 25 runs: if it fails, fix that first (it is a lead item, not an agent item).
4. Dispatch Mobile E2E in the exact-release lane once staging serves the merged SHA and Devin's `lesson.pinned_alpha` alias has converged.
5. **Exit criterion:** the full suite passes, or every failing flow fails final as a named product failure with a hierarchy and an owner, not a timeout retried as infrastructure.

### Gate A

When Codex's Wave 1 samples are on the integration branch, publish a private preview for the owner (screenshots at 390, 834 and 1440 px, plus the right-to-left Home and the variant pairs for D1 and D6). Record the owner's verdict in `DECISIONS.md` and `lead-status.md`. Wave 2 visual work starts only after approval.

## Wave 2: close the loop, keep it green

- **L2-1 · Known-failure ledger.** A tracked file listing each known failing flow with an issue link, owner and expiry date. The run still fails; the ledger only labels the failure in the job summary so a new failure stands out. A ledger entry past its expiry fails the run.
- **L2-2 · CODEOWNERS** for `apps/mobile/.maestro/**`, the Studio and stage packages, and the lesson-shell, so a product change that breaks a flow gets reviewed by the flow's owner.
- **L2-3 · Flag-change check.** When a production flag that changes a learner surface changes (for example `EXPO_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO`, `learnerExperienceV2`, `AIVO_FEATURE_LEARNER_STAGE_V1`), CI requires the matching flows or evidence to change in the same PR. Fix the web flag guard first: `scripts/ci/check-web-feature-flags.mjs:139` matches `flags.<key>` but not `enterpriseFeatureFlags.<key>`, so it does not see `learnerExperienceV2`.
- **L2-4 · Staging deploy and journey evidence.** Fix the recurring Deploy — Staging failure and the stale journey evidence it leaves.
- **L2-5 · Branch and PR clean-up proposal (D8).** Write the list of PRs and branches the policy would close, send it to the owner, and act only on approval.
- **L2-6 · Render matrix in CI (D13).** A check that keeps the owner's direction D13 true after the agents finish: fixture lessons that cover every v1 template and carrier, rendered for each register (`prek2`, `g35`, `g68`, `g912`) and for key presentations (standard; two choices with no reading; switch scanning; eye gaze; AAC; CVI with low stimulation; extended pacing with confirm before submit). Web runs through Playwright with axe at 390 px and 1280 px; mobile runs through `lesson-walk-sim`. A step with no reachable control, a target below the larger of the register floor and `minTargetPx`, horizontal scrolling at 390 px, or a new axe violation fails the run. Start it with the cells that pass today and grow it as DV2-9 and AG2-8 land; keep a known-failure entry (L2-1) for each cell still open.
- **L2-7 · Admin dashboards rebuild (D14).** Run the rebuild of the platform admin, district and school admin, and partner (sponsor) admin dashboards. Your full prompt is `admin-dashboards/prompt-claude-code.md`. In short: schedule Phase A for the three agents without taking anyone off D0 or the open wave; review what lands against `admin-dashboards/BRIEF.md`; give the owner one gate page with the samples and the six choices in DECISIONS D14 and record the answers; decide how the new homes are held back until staging evidence exists (`AIVO_FEATURE_ORG_ADMIN_V2` is already on, `AIVO_PLATFORM_CONTROL_PLANE_V2` is set nowhere); extend the visual and accessibility tests to the sponsor home and refresh baselines once from the approved build; integrate, ship, and remove the older homes.
- Integrate Wave 2 from all three agents and ship it the same way as Wave 1. Present Devin's Gate B proposals (DV2-7 for V2, DV2-8 for D12, and the band proposal in DV2-9 for D13) to the owner and record the answers under D7, D12 and D13.

## Wave 3: V2 on staging

- Enable V2 for staging fixture learners only through the server eligibility decision (DV3-1); no client flag or query parameter.
- Prove the Nova "Count to five" pilot (`design_handoff_aivo_studio_v15/Integration/Implementation.md`): `place-on-a-line@1`, `put-in-order@2`, `sort-into-groups@2`, `look-back@2` served, walked and scored on staging.
- Add the V2 Maestro flows Antigravity writes to the plan and certification manifest.
- Integrate the D12 work (Devin DV3-6, Codex CX3-5, Antigravity AG3-1, AG3-5 and AG3-6), apply the claims-registry changes Codex sends for the end of "14 AI tutors", and confirm old `/learner/path/[tutorId]` and `/learner/stage/[tutorId]` links still resolve.
- Re-run the production certificate on staging (the V2 evidence recorded 28 holds and 3 of 24 passing) and report the delta.

## Wave 4: production (owner approval at each step)

- Roll V2 to a production cohort through eligibility, with the rollback in V2 `Integration/Implementation.md` rehearsed on staging first.
- Enable the Studio in the production EAS profile (`apps/mobile/eas.json`) and prepare a store release with real Mobile E2E evidence, no waiver.
- Record the production certificate and post-rollout evidence.

## Status you owe the owner

After each wave: what merged, what deployed where, the Mobile E2E verdict with run links, decisions still open, and the next date that matters.
