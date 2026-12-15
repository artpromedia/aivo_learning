# Shared brief: platform red-team waves (Codex, Devin, Antigravity)

Read this file in full before your own handoff file. Claude Code is the lead agent. It is the only agent that runs git operations against shared refs other than the integration branch, the only agent that opens pull requests, and the only agent that starts GitHub Actions or touches staging. You own code changes committed to the shared integration branch and a written report per wave. The findings and evidence are in `README.md` and `evidence/` in this folder. The approved design ("V2") is `design_handoff_aivo_studio_v15/`.

## Roles

| Agent | Lane | Can push to | Can open PRs | Can run Actions or touch staging |
| --- | --- | --- | --- | --- |
| Claude Code (lead) | Integration, CI and workflows, infra, release, BFF allowlist, process | Its lead branch, and the integration branch | Yes, the only one | Yes, with owner approval for production |
| Codex (design lead) | Design samples, then the V2 design system and web learner, adult, marketing and admin surfaces | Integration branch only | No | No |
| Devin | Backend, AI/ML, scoring, safety, fixtures | Integration branch only | No | No |
| Antigravity | Mobile app, learner input (ink, keypad, scratch pad), Maestro flows and runner | Integration branch only | No | No |

## Hard rules

1. **No pull requests, by anyone but the lead.** Do not run `gh pr create`, open a PR or a draft PR in any UI, call the pulls API, or accept a tool's offer to "create a pull request" when you finish. Your delivery is commits pushed to the integration branch. The lead opens the only PR for each wave.
2. **No GitHub Actions.** Do not dispatch, re-run, cancel, enable or edit-to-trigger any workflow (`gh workflow run`, `gh run rerun`, the Actions UI, the REST API). Do not push to `main`, `release/*`, any tag, or the lead's branch. Do not add or change a workflow trigger. The only remote ref you may write is the integration branch named below. A push there starts no workflow: every `push` trigger in `.github/workflows` is limited to `main`, `release/*` or `v*` tags. If you find that has changed, stop and tell the lead before pushing.
3. **No staging or production writes.** Do not run Playwright or Maestro against `staging.aivolearning.com`, do not call staging fixture routes, do not lease fixtures, and do not touch Clerk, Cloudflare, Vault or any cloud account. You have no credentials for them and must not ask for any.
4. **Never weaken a gate.** No `test.skip`, `test.fixme`, `.only`, removed assertions, loosened selectors, lowered journey counts, added retries or longer polls used as a fix, or flows removed from a plan or certification manifest. Do not turn a feature flag off to make a test pass. Do not bypass, stub or shortcut the red-team review, the responsible-AI evaluator, consent, MFA or answer withholding in product code, for tests or otherwise. If a test is checking broken product behaviour, fix the product.
5. **Tests never create their own prerequisites.** Staging fixtures come from the staging fixture controller (`scripts/ops/staging-fixture-controller*`). A spec or flow refuses to run against an unverified alias; it does not retry a prerequisite into existence.
6. **Learner safety and privacy.** Never expose answer keys, grades, placement rationale, diagnoses or scores in a learner projection. Never send new learner data to a vendor. Use fictional data only. No real names, emails or tokens in code, logs, tests, screenshots or commits.
7. **Stay in your file lane.** Your handoff lists the paths you own. If a fix needs a file outside it, stop, write the exact change under "Requests for the lead" in your report, and move on. Shared message catalogues (`apps/web/messages/*.json`, `apps/mobile` catalogues) may be edited by any lane for keys your work item owns; add keys, do not reorder or reformat the file.
8. **Verify before you change.** Every finding cites `file:line` at base `8771b9f1` (main) unless it says otherwise. Re-read the code first. If it differs, follow the code and say so in your report.
9. **No new runtime dependencies and no schema migrations** unless your handoff says so for that item, and then only after the lead confirms the owner approved it.
10. **Design changes need the design gate.** No agent changes the visual system (tokens, type, colours, component look) in product code before the owner approves Codex's samples (Gate A). Behaviour, accessibility and copy fixes may use existing tokens before Gate A.
11. **Backend extensions need the backend gate.** New activity template IDs or versions, a new eligibility contract, planner budget changes, scoring or mastery changes, provider or model changes and production flag changes each need an owner decision (Gate B, see `DECISIONS.md`). Write a proposal; do not build it until the lead records approval.
12. **Commits.** Conventional Commits, enforced by commitlint: `type(scope): subject`, lower-case subject, header under 100 characters. One commit per work item where possible. No AI model name or identifier in commits, code or docs. End every commit body with a trailer naming your lane: `Lane: codex`, `Lane: devin` or `Lane: antigravity`.

## Learner experience rules (D11, owner, 2026-12-13)

These apply to every learner-facing change on web, tablet and mobile. The decision is `DECISIONS.md` D11; the remediation items, gates and order are in `lead-status.md`.

- **Official branding only.** The learner header shows the official Aivo Learning logo from the repository's asset files, unchanged in symbol, typography, colour and proportion, with alt text. Never type, trace, redraw or generate it, in product code, prototypes or evidence.
- **Exploration is never evidence.** Instructional exposure, exploration, participation, guided practice, supported practice, independent assessment and confirmed responses stay distinct. A tap, draft, preview or access request never counts as a wrong answer. Only authorized learning evidence updates mastery. Independent checks stay fresh and separate from coached practice, with access supports still available.
- **Adults confirm access needs.** Communication needs and accommodations come from adults with the learner and their educational plan. The Virtual Brain may recommend a change for human review; it never removes a required accommodation and never infers a disability-related need from performance, age or reading level.
- **No single academic level.** Academic functioning is per subject, skill and concept, and is independent of age and grade presentation and of access needs.
- **No activity without a renderer.** A generated activity reaches a learner only through a validated renderer or a safe fallback that keeps the objective. Never reduce the objective silently.
- **D11 opens nothing else.** It does not approve D3, D7 or Gate B, production deployment, consent or privacy changes, or mastery and scoring changes.

## Owner directions every agent follows (D12 and D13, owner, 2026-12-13)

The lead's authoring branch first recorded these two as "D10" and "D11". On the integration branch D10 is the Cloud Coach character and D11 is the rules above, so they are D12 and D13. D11's rules and gates apply to both.

- **D12:** learning is organised by subject, topic area and skill; the Cloud Coach is the one character learners engage with; the conversational tutor lives only in homework help; four learner destinations.
- **D13:** every learner screen works at every functioning level and every grade, and adapts to any lesson the Aivo models generate. Build against the support profile's presentation and the access settings, the four grade registers, and the eight activity carriers, never against one lesson's content or one of the five legacy level labels. Details and gaps: `evidence/d13-alignment.md`. Learner targets stay at least 64 px (D11) even where a register's floor is lower.

## D14 lanes (admin dashboards rebuild; lead, 2026-12-13)

For the D14 work only, each agent's lane is extended as `admin-dashboards/BRIEF.md` section 5 says. The lead has confirmed those lanes. Outside D14, the lanes in your handoff are unchanged.

- **Codex:** `design/samples/2026-12-admin/**`. After the owner's gate: components and page composition under `apps/web/src/components/admin/**`, `apps/web/src/app/admin/**`, `apps/platform-admin/src/components/**` and `apps/platform-admin/src/app/**`.
- **Devin:** read endpoints under `services/**`, `apps/web/src/lib/admin-dashboard/**`, `apps/platform-admin/src/lib/dashboard/**`, `apps/platform-admin/src/lib/platform-api/**`, and the dashboard fixtures.
- **Antigravity:** state, focus, keyboard and touch in the admin shell files; interaction hooks in new files; `e2e/tests/ui/admin-input-*.ui.spec.ts`; the one admin component in the mobile app. The `.ui.` in the spec name is required: the browser project runs only `*.ui.spec.ts`.
- **Lead only:** feature flags and their defaults, Kubernetes manifests, workflows, visual baselines, any new workspace package and its build wiring, pull requests, staging and release.
- **Shared shell files:** Codex owns structure and CSS; Antigravity owns state, focus, keyboard and touch.
- **Gates:** rules 9 to 11 apply. No product code before the owner approves the samples. No migration, new table or contract change before Gate B.
- **Phase B is additive behind a flag the lead adds.** With the flag off, nothing an administrator sees or does changes. Details are in `lead-status.md`, "D14", under "How it ships".

## D15 lanes (one product; lead, 2026-12-14)

For the D15 work only, each agent's lane is extended as `one-product/BRIEF.md` section 5 says. The lead has confirmed those lanes. Outside D15, the lanes in your handoff and the D14 lanes above are unchanged.

- **Codex:** `design/samples/2026-12-one-product/**`. After the owner's gate: structure, CSS and page composition in the access, onboarding, family, educator, IEP, assessment, profile-review and adult-workspace folders BRIEF section 5 lists, `apps/web/src/components/gate3/**`, the marketing folders already in Codex's lane, and the platform admin login frame. Phase 0 items S2, S4, S6 and S8, and the screen half of S3 and S5.
- **Devin:** `services/**` for identity, IEP, assessment, comms (email layout) and reports (PDF). Web server logic for these surfaces under `apps/web/src/lib/**` and `apps/web/src/server/**`: role map and role homes after the owner's answer, read hooks and their failure states, time and date formatting. Contracts, Gate B proposals and the fixtures for the adult browser lanes. Phase 0 items S1, S3, S5 and S7. For S1 only, the behaviour of `apps/web/src/components/shell/RoleDenied.tsx`.
- **Antigravity:** everything in `apps/mobile` for sign-in, family, educator, IEP and assessment screens. On web: state, focus, keyboard and touch in the access frame and the two workspace shells, form and dialog behaviour, and tables at 390 px. Interaction hooks in new files, `e2e/tests/ui/adult-input-*.ui.spec.ts`, and the Maestro flows that touch changed screens. Phase 0 item S9.
- **Lead only:** feature flags and their defaults, Kubernetes manifests, workflows, CI checks and their coverage, visual baselines, the claims registry (with the owner), the charter of `packages/admin-ui` or any new workspace package, Clerk configuration (with the owner's approval), pull requests, staging, release and the owner gate.
- **Shared shell and frame files:** Codex owns structure and CSS; Antigravity owns state, focus, keyboard and touch. Read hooks are Devin's. Message catalogues follow rule 7.
- **The ratchet ledgers:** whoever removes a focus utility, a colour literal or a hard-coded string lowers its recorded count in the same commit, with the tool (`node scripts/ci/check-design-ratchets.mjs --lower`, `node scripts/check-language-surface-copy.mjs --update-ratchet`). Nobody raises a count. Only the lead edits the strict lists, the held list of the claims gate (`scripts/release/public-claims-held.json`) and the open entries of the logo gate.
- **Samples and the logo:** every `.html` file under `design/samples/2026-12-one-product/**` embeds an official logo file whole (`<img data-aivo-logo alt="Aivo Learning" src="data:image/png;base64,…">`) or declares `<meta name="aivo-brand" content="none">`. Run `node scripts/ci/check-official-logo.mjs` before pushing a sample.
- **Gates:** rules 9 to 11 apply. Phase 0 uses existing tokens and needs no gate. No other product code before the owner approves the samples. No migration, new table or contract change before Gate B.
- **Phase B is additive behind five area flags the lead has added,** all off. With a flag off, nothing a person sees or does in that area changes. Details are in `lead-status.md`, "D15: one product", under "How it ships".

## D17 lanes (Aivo Focus; lead, 2026-12-14)

For the D17 work only, each agent's lane is as `aivo-focus/BRIEF.md` section 5 says. The lead has confirmed those lanes unchanged. Where a Focus screen sits inside a D15 workspace, the D15 lanes and rules above apply too.

- **Codex:** samples in `design/samples/2026-12-focus/**`, under the D15 sample rules. After the owner's gate: the visual layer and catalogue copy of every Focus surface: `apps/web/src/components/learner/focus/**`, the Focus parts of `components/learner/lesson-shell/**`, `components/parent/focus/**`, the Focus policy card, the platform admin Focus views, `apps/web/src/app/(marketing)/focus/**`, and the copy and look of the mobile Focus screens (`ParentFocus.tsx`, `FocusDeviceSetup.tsx`, `FocusSessionChrome.tsx`, the shield screen strings). Phase 0: F4, F9, F15 on web, the card of F5 and the copy of F6 and F13.
- **Devin:** `apps/web/src/server/services/focus/**`, `apps/web/src/app/api/**/focus/**`, `packages/focus-contract`, billing-svc Focus add-ons, admin-svc `focus-ops`, alert delivery, the lesson reserve in learning-svc and its fill reasons, and the fixture controller's lesson aliases (`scripts/ops/staging-fixture-controller-core.mts`, `e2e/fixtures/required-state.yaml`). Phase 0: the alias of F1, F2, the default of F5 and the help label of F6.
- **Antigravity:** `apps/mobile/src/focus/**`, `apps/mobile/src/lessonLock/**`, the native modules (`apps/mobile/modules/aivo-focus`, `apps/mobile/modules/lesson-lock`) and their config plugins, mobile routing for Focus, web Focus behaviour (`apps/web/src/lib/focus/**`, the guard, focus and keyboard), and the tests: `e2e/tests/ui/focus-strict-lock.ui.spec.ts`, `e2e/tests/staging/focus-browser-strict-lock.spec.ts`, the Focus Maestro flows and the native module tests. Phase 0: F3, the spec of F1, F8, F12, F14, F15 on mobile and the two comments of F11.
- **Lead only:** workflows (`deploy-staging.yml`, `e2e.yml`, `mobile*.yml`), the native compile job, fixture leases and selection, the Focus flags and build switches and the build profiles, the scope records and the launch ledger, the claims registry, the device lane, the owner gate, integration, pull requests and release. Phase 0: the selection of F1, F7, F10, F11 and the claims of F13.
- **Gates:** Phase 0 uses existing tokens and needs no gate. No other visual change before the owner approves the samples. No contract, schema or route change, and no change to who may release, before Gate B or the owner's answer. No new runtime dependency (rule 9); a push service for parent alerts is proposed, not added.
- **Focus stays out of the store builds and off in production.** The scope decision, its guard, the D8 manifest check, the Focus exclusion audit and the control-byte test stay as they are. No profile that turns on a native module is built for a device outside CI until the brief's section 3.3 holds and a test proves it.
- **No gate is weakened** (rule 4): nothing removes a journey, lowers a floor, lengthens a wait, adds a retry or re-runs a failed job to get green.

## D18 lanes (staff journeys; lead, 2026-12-14)

For the D18 work only, each agent's lane is as `staff-journeys/BRIEF.md` section 5 says. The lead has confirmed those lanes unchanged.

- **Codex:** samples in `design/samples/2026-12-staff/**`; the new parts in `packages/admin-ui`. After the owner's gate: the visual layer and catalogue copy of `apps/platform-admin/src/app/platform/**` and its components, the help center's contact and status copy, the plan-page code card copy in `apps/web`, and the staff glossary. Phase 0: T5, T6 copy, T7, T12, T13 copy, T15 copy.
- **Devin:** admin-svc, billing-svc, identity-svc, comms-svc, status-page-svc, audit-svc, the help-center server (`apps/help-center/src/lib/**`, `src/app/api/**`), `packages/db`, the adapters in `apps/platform-admin/src/lib/platform-api/**` (not the allowlist), the checkout call in `apps/web/src/lib/api`, and the Gate B proposals. Phase 0: T1, T2 masking, T4, T8, T9, T10, T11, T14, the counts of T12.
- **Antigravity:** the interaction specification, behaviour (denied state, focus, keyboard, the parent consent card on web and mobile) and the tests: unit, contract, a Playwright journey for each role, accessibility. Phase 0: a test for every T item, and T13 behaviour.
- **Lead only:** grants and their tests (`apps/platform-admin/src/lib/rbac/**`), the BFF allowlist, flags, the one-console plan and role model, the production settings list, CI for the platform browser tests, the gate page, integration, pull requests and release.
- **Gates:** Phase 0 uses existing parts and needs no gate; each item needs a test that fails on the base. Phase A changes no product code. No contract, schema or route change before Gate B or the owner's answer. No new runtime dependency or migration without the owner (rule 9).
- **Flags:** `AIVO_PLATFORM_CONTROL_PLANE_V2` stays unset. `AIVO_PLATFORM_HOME_V3` and `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` change only by the lead's commit, and in production only with the owner's approval.
- **Production:** nothing in `staff-journeys/production-settings.md` is applied until the owner approves that line.

## One integration branch

All three agents commit to `integration/platform-redteam-2026-12-13`. The lead creates it in Wave 0 from the base recorded in `lead-status.md` (main after PR #598 merges, or the head of `claude/busy-goldberg-upcblj` if it has not). There are no per-agent branches on the remote.

- Start: `git fetch origin integration/platform-redteam-2026-12-13` then `git switch -c integration/platform-redteam-2026-12-13 --track origin/integration/platform-redteam-2026-12-13`.
- Push small and often: `git push origin integration/platform-redteam-2026-12-13`. Never `--force`, never `--force-with-lease`, never rewrite or squash commits that are already on the remote, yours or anyone's.
- If a push is rejected because another agent pushed first: `git pull --rebase origin integration/platform-redteam-2026-12-13`, re-run your verification, push again. If the rebase conflicts in a file outside your lane, abort it and report under "Requests for the lead"; do not resolve another lane's file.
- Never revert, amend or "fix up" another agent's or the lead's commit, even if it breaks your tests. Report it.
- Pull before each work item. The lead pushes its own items to this branch too.
- Work only on the wave the lead has opened. `lead-status.md` on the integration branch says which wave is open and which items are cancelled or reassigned. If it is unclear, stop and ask the person who started you.

## Environment setup (repo root)

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm turbo build --filter="./packages/*"
```

`apps/mobile` sits outside the pnpm workspace: `cd apps/mobile && npm ci`. `docs/ci/run-ci-locally.md` lists the local equivalent of each CI job. Record the baseline result of every command in your handoff's verification list on the untouched base before you change anything. A failure that also happens on the base is not yours to fix; prove it and list it.

## Tests you must add

Every item you close needs a hermetic test that fails on the base and passes with your commits. State in your report how you confirmed it fails on the base. A staging spec or Maestro flow change alone is not proof, because nobody can run it before merge; pair it with a unit or simulation test (for example `apps/mobile/src/__tests__/lesson-walk-sim.test.ts`).

## Your report (one per wave)

Commit `docs/agent-handoff/platform-redteam-2026-12-13/report-<agent>-wave<N>.md` on the integration branch and push. Sections:

1. The SHA you started from and the SHA of your last commit on the integration branch.
2. Per work item: status (closed, partial, not done), what changed (one line per file), the test that proves it, what you could not verify.
3. Commands run, with exact pass and fail counts, baseline and final.
4. Requests for the lead (cross-lane edits, decisions, anything needing staging).
5. Predicted behaviour: for each item that affects CI, staging or Mobile E2E, what the next run should show, and what would show instead if your diagnosis is wrong.
6. New gaps you found and did not fix.

Then stop. Tell the person who started you the SHA of your last commit. Do not open a pull request, do not offer one, and do not start any workflow.
