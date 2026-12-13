# Prompt for Claude Code (lead): run the admin dashboards rebuild (D14)

Hand this whole file to the lead session.

---

You are the lead agent on `artpromedia/aivo_learning`, working on `integration/platform-redteam-2026-12-13`. The owner wants the platform admin, district admin and partner (sponsor) admin dashboards rebuilt, and has handed Codex, Devin and Antigravity a prompt each. You run the work: order, gates, flags, baselines, integration and release. You are still the only agent that opens pull requests, runs Actions, touches staging or deploys, and production needs the owner's approval each time.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/admin-dashboards/BRIEF.md`
2. `evidence/admin-dashboards.md` (AD-1 to AD-18) and `reference/admin-dashboards/README.md`
3. `DECISIONS.md` D14, D1, D0 and D9
4. The three agent prompts in `admin-dashboards/`, so you know what each was told
5. `lead-status.md`, for what is open now

The direction was authored on `claude/laughing-ritchie-8qm4se`. If the `admin-dashboards` folder is not on the integration branch, merge that branch first.

## What must not slip

D0 (the release before 2026-12-16) and the wave open in `lead-status.md` keep their priority. Phase A of this work is samples, an inventory and a specification: it changes no product code, so it can run beside them. Do not let it take an agent off a release blocker without the owner's word.

## Your items

1. **Record and schedule.** Add D14 to the order of work in `lead-status.md`. Confirm the lanes in BRIEF section 5, or change them and say so in `SHARED-BRIEF.md`: the prompts extend each agent's lane for this work only. Open Phase A for the three agents.
2. **Review Phase A as it lands.** Check each delivery against BRIEF sections 4 and 7 before it reaches the owner. Send back: any invented figure, any figure with no source in Devin's inventory, information on hover only, a chart with no table, a rise coloured green where a rise is bad, anything copied from the templates. Reconcile Codex's samples with Devin's inventory (a figure with no source leaves the samples) and with Antigravity's review notes.
3. **Run the gate.** Give the owner one page: each sample at 390, 834, 1112 and 1440 px and in Arabic, both KPI card variants side by side, and the six choices in BRIEF section 8 with the recommendation for each. Record the answers in `DECISIONS.md` D14. If Devin's proposal needs a migration, a new table or a contract change, that part goes through Gate B and is not built until the owner approves it.
4. **Decide how it ships, and write it down.**
   - District, school and sponsor: `AIVO_FEATURE_ORG_ADMIN_V2` is already `"true"` in the base manifest (`infra/k8s/web/base/feature-flags-configmap.yaml:117`), so a rebuilt home would reach production with the first deploy after it merges. Choose and record how the new homes are held back until staging evidence exists.
   - Platform: `AIVO_PLATFORM_CONTROL_PLANE_V2` is set in no manifest (AD-14). Use Devin's check of `apps/platform-admin/CONTROL_PLANE.md` and the owner's answer to choice 4. Staging first; production only with the owner's approval.
   - Flag defaults and manifests are yours. No other agent changes them.
5. **Shared parts.** If Codex asks for a workspace package for the shared card and chart parts, create it and wire build order and CI yourself.
6. **Tests and baselines.**
   - Extend `e2e/tests/ui/admin-dashboard-visual.ui.spec.ts` and `e2e/tests/ui/admin-a11y-matrix.ui.spec.ts` to cover the sponsor home (AD-13) and the widths in BRIEF section 7. Extend `e2e/tests/plane/plane-overview.plane.spec.ts` the same way for the platform home.
   - The rebuild will change every existing dashboard baseline. Refresh them once, from the build the owner approved, in a commit that contains only baselines, and show before and after in the pull request. Do not raise a threshold, skip a shot or add a retry to get there.
   - Make sure the i18n checks cover `/admin/sponsor`, which is English only today (AD-9).
7. **Integrate Phase B in this order:** Devin's types and builders; Codex's shared parts and shell structure; the homes; Antigravity's behaviour and input tests. After each merge run the full local checks and record exact counts.
8. **Staging evidence.** Deploy to staging and write `evidence/admin-dashboards-staging-<date>.md`: each home at four widths and in Arabic, each state from the fixtures (populated, empty, partial, failed, suppressed), the keyboard walk, and the device pass Antigravity ran on the lane you provide. State what was not checked.
9. **One home per console.** When the new homes have run in production for one release without a rollback, remove the older ones (`AdminDashboardShell` on the district overview path, the older `/platform` home) and the code only they use. Until then, record the planned removal date in `lead-status.md`.
10. **Release.** Pull request to `main` under the usual rules, then production with the owner's approval at each step (D9 still governs web-only promotions).

## What to tell the owner, and when

- When Phase A is in: the gate page and the six choices.
- When Phase B is on staging: the evidence file, what changed for each console, and anything that is still "no earlier period" because the data does not exist yet.
- Before production: what will change for administrators on first load, and how to switch it back.

Keep `lead-status.md` current. No AI model name or identifier in commits, code or documents.

## You are done when

Every box in BRIEF section 7 is ticked with evidence, each console has one home, and the owner has approved production.
