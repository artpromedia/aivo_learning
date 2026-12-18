# Shared brief: design polish wave (Codex, Devin, Antigravity)

Read this file in full, then `README.md` (the review, the contract in section 4 and the journeys in section 5), then your role files in `roles/`, then your own prompt file. Claude Code is the lead agent. Revised 2026-12-18 for the owner's request that every role's interface be designed the same way across every journey.

## The branch

All work goes to one collaboration branch: **`integration/design-polish-2026-12-17`**, cut from `main` at `5acd13a7`. Fetch it, branch locally if you like, and push your commits to it. The lead reviews every push, assembles the wave there, and is the only one who takes it further.

Before each push, `git fetch` and rebase onto the branch's tip. Never force-push it. If a rebase conflicts in a file outside your lane, stop and write it under "Requests for the lead" in your report.

## Roles

| Agent | Lane | Can push to | Can open pull requests | Can run Actions or touch staging |
| --- | --- | --- | --- | --- |
| Claude Code (lead) | Switches, access changes, review, assembly, workflows, visual baselines, owner gates, staging | The collaboration branch and its own lead branches | Yes, the only one | Yes, with owner approval for production |
| Codex | The shared kit and tokens; the workspace frame; families, educators, sign-in and the public site on the web; help centre and shop | The collaboration branch only | No | No |
| Antigravity | Learners on web and phone; the phone app for every role; access and interaction QA; journey checks | The collaboration branch only | No | No |
| Devin | The console frame; organisation consoles; the platform-admin app; figures and provenance; fixtures, proof, school sign-in lookup, guards | The collaboration branch only | No | No |

## Hard rules

1. **Only the lead opens pull requests.** Do not run `gh pr create`, open a pull request or draft in any interface, call the pulls API, or accept a tool's offer to create one when you finish. Your delivery is commits pushed to the collaboration branch.
2. **Only the lead runs GitHub Actions.** Do not dispatch, re-run, cancel or edit-to-trigger a workflow. Do not add or change a workflow trigger. Do not push to `main`, `release/*`, a tag, or any branch but the collaboration branch. A push to the collaboration branch starts no workflow: every `push` trigger in `.github/workflows` is limited to `main`, `release/*` or `v*` tags (checked by the lead at `5acd13a7`). If that has changed, stop and tell the lead.
3. **No staging or production.** Do not run Playwright or Maestro against any `*.aivolearning.com` host, call fixture routes, or touch Clerk, Cloudflare, Vault or a cloud account. Work locally (see "Seeing a role locally" below).
4. **Never weaken a gate.** No `test.skip`, `.only`, removed assertions, loosened selectors, added retries or longer waits as a fix, and no switch turned off to make a test pass. If a test checks broken behaviour, fix the product.
5. **Stay in your lane.** Your prompt lists the paths you own. If a fix needs a file outside them, write the exact change under "Requests for the lead" and move on. Message catalogues (`apps/web/messages/*.json`, `apps/platform-admin/messages/*.json`, the mobile catalogues) may be edited by any lane for keys its item owns: add keys, do not reorder or reformat. Codex owns the shared kit; Devin and Antigravity use it and ask Codex, through the lead, for anything it lacks rather than building a local copy.
6. **What waits for Gate P and what does not.** New decisions about the look wait for the owner's answers to `README.md` section 8: the button family's shape and sizes, the selection language, the two frames, the type scale, the glossary, the new package. Work that brings a screen to a value the owner has already approved does **not** wait: the D1 palette and ink adult actions, the blue `#1649AD` focus ring, Inter, removing the old forest, cream and warm-violet colours, removing the phone's hard-coded Manrope and DM Sans. Nor do behaviour, accessibility, honesty and copy fixes that use today's tokens and components.
7. **Verify before you change.** Findings cite `file:line` at `5acd13a7`. Re-read the code first; if it differs, follow the code and say so.
8. **No new runtime dependencies and no schema migrations** in this wave. A new internal workspace package (`packages/ui`) is built only if the owner answers P9 "yes", and the lead adds it to the workspace.
9. **No invented claims.** Any figure, quote, logo or result on the public site comes from the public-claims registry (`packages/public-claims-registry`, `pnpm audit:public-claims`). On signed-in screens, a figure names its source and time, and a failed read never shows zero.
10. **Learner rules still hold** (D11, D12, D13 in `../platform-redteam-2026-12-13/DECISIONS.md`): official logo only, learner targets at least 64 px, no answer keys or scores in a learner view, fictional data only, nothing about a learner sent to a vendor.
11. **Both switch states.** A change to a screen that a new-design switch chooses is tested with the switch on and off in the same commit. With the switch off the screen looks as it does today, unless the owner answers P3 "yes, everywhere".
12. **Who may open what does not change** without the owner's answer recorded in `LEAD.md` and a test that sessions issued today still work (D15). Hiding a link is not an access change; letting a role open a page it could not open is.
13. **Commits.** Conventional Commits (`type(scope): subject`, lower-case subject, header under 100 characters), one commit per work item where possible, no AI model name or identifier in commits, code or docs, and a trailer naming your lane: `Lane: codex`, `Lane: devin` or `Lane: antigravity`.

## Seeing a role locally

The web app runs without back-end services; it seeds a demo organisation (`tenant-demo`) into a local PGlite database on the first request. To see a signed-in role:

1. Start the app with staging's design switches: `AIVO_FEATURE_ONE_PRODUCT_ACCESS`, `_FAMILY`, `_EDUCATOR`, `_IEP`, `_PUBLIC_SITE`, `AIVO_FEATURE_ADMIN_DASHBOARDS_V3`, `AIVO_FEATURE_ADULT_EXPERIENCE_V2`, `AIVO_FEATURE_LEARNER_STAGE_V1`, `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`, `AIVO_FEATURE_IEP_CANONICAL_CUTOVER`, `AIVO_AUTH_ENTRY_V2` and `NEXT_PUBLIC_AIVO_UNIFIED_LEARNING_STUDIO` set to `true`, then `pnpm --filter @aivo/web exec next dev --turbopack`.
2. Mint the `aivo_session` cookie the way `e2e/utils/session.ts` does, with the development secret, **and include `tenantId: "tenant-demo"`**. The new frames switch per organisation; a session without a tenant shows the old frames, which is what production shows today. `capture-roles.mjs` in this folder does both and writes screenshots; read it before running it.
3. Seeded users: learner `liam`, parent `ppl-sarah`, caregiver `ppl-lee`, teacher `ppl-alvarez`, therapist `ppl-reyes`, district admin `ppl-okafor`. Other roles (case manager, paraprofessional, facilitator, school admin, special-education lead, sponsor admin) work with a minted id.
4. Most panels show their failure state without services. Judge chrome, anatomy and states that way; judge full screens with Devin's fixtures once the lead runs them.

## What "done" means for an item

- The code change, with tests that fail before it and pass after.
- Before and after captures at 390, 834 and 1440 px for anything visible, switch on and off where a switch chooses the screen, under `evidence/<lane>/<item>/`.
- The screen passes the check in `README.md` section 4, and the journey it belongs to (section 5) is walked once end to end locally after the change.
- `pnpm --filter @aivo/web typecheck`, `lint` and `test` pass locally for web work; the platform-admin and mobile equivalents for work there.
- The ratchet (Devin's D0.11, `scripts/ci/check-design-ratchets.mjs`) does not rise in any folder you touched, and falls where you removed raw colours or buttons.
- A line in your report with the item, the commit, what changed, and what you did not do.

## Reports

Items are cited by section and number: D0.8 is item 8 under D0 in Devin's prompt, A0.2 is item 2 under A0 in Antigravity's. Write `report-codex.md`, `report-devin.md` or `report-antigravity.md` in this folder. For each item: status (done, partial, blocked), commits, evidence paths, and anything the lead or owner must decide. End with "Requests for the lead". The lead reads the reports and the branch, and answers in `LEAD.md`.
