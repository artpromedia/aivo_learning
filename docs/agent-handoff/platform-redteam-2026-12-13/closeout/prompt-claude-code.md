# Close-out: the lead (Claude Code)

Written by the lead for the lead, 2026-12-16, at branch head `bd2f8999`. It is the lead's own open list, so that a new session can pick it up. `cutover/prompt-claude-code.md` and `switch-on/prompt-claude-code.md` still hold the rules and Parts 1 to 4; this file says what is left.

## Standing instructions from the owner

1. The lead is the only agent that opens pull requests, runs Actions, touches staging or deploys. Every production run, switch line, setting or secret needs the owner's approval of that line.
2. **15 Dec: "please stop running PRs untill all fixes are in so that you dont use up the actions budget".** #607 is closed at `cfc9f633`. No pull request is opened and no workflow is started until the owner says the fixes are in, or asks for one. Then #607 is reopened once.
3. 15 Dec: "all approved" and "follow all your recommendations". Every gate with a recommendation on file is answered as recommended (`switch-on/owner-gates.md`, "Answered by the owner, 2026-12-15"). That approves no production run, switch line, setting, secret, migration run or removal of an old screen.
4. Never invent a recommendation. Record each answer verbatim in `DECISIONS.md` and in `lead-status.md`, "Owner decisions".
5. No forced green, no retry hoping for green, no admin bypass, no merge while a pull request's state is anything but clean.

## L1. Review the 47 lane commits since `f57d95d5`

No check has run on any of them. State on 16 Dec:

| Lane | Commits | Read and run by the lead | Read only | Not reviewed |
| --- | --- | --- | --- | --- |
| Devin | 12 code | `c7b35ed0`, `b49d00d2` (math check); `0f5bff73` (S9, real migrator); `88d3d2af`, `b81c2e68` (R2, three suites) | `75d0c829` (proposal), `25d7664d` (S1) | `84faa83b` (checkout), `18cb0218` (D22 O1, O2), `6c4e1d8b` (T14), `5b8e483c` (R5), `1fbddf40` (S1) |
| Codex | 9 | none | `b66157d2` (file list) | all nine |
| Antigravity | 13 code | none | `99a81a16` (the projection) | the rest |

Review each against its item, run its tests in this container (dependencies install with the filtered `pnpm install`; `@aivo/pedagogy` needs its five dependencies built first), and write the result in `lead-status.md`. A commit whose fix the lead cannot show failing before and passing after is not reviewed.

## L2. The branch fails a CI gate: three browser specs are in no lane

`node --test scripts/ci/__tests__/e2e-heavy-isolation.test.mjs` fails on `bd2f8999`: `admin-input-charts-and-boards`, `admin-input-shells` and `learner-stage-switch` are on disk and in no lane of `.github/workflows/e2e.yml`. `ci.yml:864` runs that test, so #607 cannot go green until it passes.

- Antigravity fixes the specs first (their G2): three of them assert less than their headers say.
- Then add each spec to exactly one lane, and run the gate test.
- If Antigravity cannot run a browser, run the specs here (Chromium is installed) against a local server, switch off and on, before they go into a lane. A spec that fails on its first CI run costs a run.

## L3. Checks Codex could not run

Codex worked in a sparse checkout. On Codex's nine commits, and on each new one if Codex still cannot: the web and platform-admin typechecks, both unit suites, the design ratchets, `extract-bff-calls --check`, `run-all-audits` (67 gates), and the generated-id check through the real layout (the record still says the frame id difference is open).

## L4. The 13 open review threads on #607

Answer each thread when its fix is on the branch and the lead has checked it; resolve it then. Until then, no reply.

| Subject | Closed by |
| --- | --- |
| Math check: forms newly passing or newly refused | `b49d00d2`, checked. Ready to answer |
| The prompt pin | Devin A2, with the 4.MD.B.4 build |
| S1, hinted Studio evidence | `25d7664d`; run its test first |
| R2: over-refusal, lost contract, golden cases, documentation, Python cases | `b81c2e68` for three; the lost-contract thread stays open until B6.6 and B6.7 are answered |
| Regulation widgets hidden in served sessions | Antigravity G1 (B6.7) |
| `numericGrammar` missing in the client projection | `99a81a16`; ready to answer once B6.8 is answered |
| Coupon bulk retry | Codex C1 and Devin A4 |

## L5. Lines to the owner

Added to `switch-on/owner-gates.md` on 16 Dec: B6.6 to B6.13 and D4.4 to D4.6. Answerable now: **B6.5** (the fixture register route; `seed-preflight` fails on every pull request without it. That check is not required for a merge, so it does not hold #607, but #607 cannot be all green without it), **B6.6**, **B6.8**, **B6.12**, and **B1.13** (the name; holds D15 areas 2, 6 and 7). The rest arrive with their proposals; read each proposal against the code before it goes to the owner, as with the 4.MD.B.4 one.

Still open from before: B2.4, B5.1, the Clever statement in B5.3, B6.2, C2, D1.1 to D1.3, D3.1, D4.2, D4.3, D5.7.

Also check, and bring a line if there is none: Devin's "classic completion counts practice as independent" proposal (`report-devin-wave2.md`, near line 59); the DV2-9 wire fields both Devin and Antigravity say await the lead's agreement; Devin's request to pin a value in `candidate-evidence-policy.json` (near line 211); and that the owner was told of the unmasked tenant name in support account lookup.

## L6. The switch-on job (Part 3 of the switch-on prompt)

Nothing in `.github` names any of the twelve switches, and every switch is "false" in every manifest. Before a switch can be turned on in staging its screens must pass with it on. Build one job (it starts no run by itself):

- the three browser specs with their switches on, and off;
- the plane spec with `AIVO_PLATFORM_HOME_V3` on (today only the off branch asserts);
- the Maestro flows with the learner stage on (Antigravity names the lane and fixture, their G5);
- later, the D15 specs per area.

D6.1 says the job is required on `main` too. That is a ruleset change and its own line to the owner.

## L7. When the owner says the fixes are in

In this order, each as few runs as possible:

1. Confirm the list in `closeout/README.md`, "What blocks what", first row.
2. Run locally everything that can run locally (typechecks, unit suites, the gate tests, the database suites on the local Postgres).
3. Update #607's title and description to what the branch now holds; reopen it once.
4. The fixture lease fix goes in its own narrow pull request (D3.2), from `claude/zealous-newton-g1q392` at `89461cec`, only when the owner asks for it. It has not been tested on macOS or against a real cancel.
5. D5.7: the approving review is a second maintainer's, or the owner's bypass. Never the lead's.

## L8. Things only Actions can show

- The iOS Focus plugin through `pod install` and `xcodebuild` (never run on any head).
- The Maestro flows on an emulator and a simulator.
- **`apps/mobile/.maestro/known-failures.json` expires two entries on 2026-12-20** (`learner-lesson-complete`, `learner-lesson-complete-recovery`). After that they count as failures. Decide before that date, with Antigravity's answer (their G5): fixed, or a new dated entry with the owner told why.

## L9. Left with the lead from earlier rounds

- `open-cells.json`: re-measure and retire.
- The mobile render-matrix runner: wire it or say it is dropped.
- Seven proxy allowlist entries (five admin, two integrations), each in the commit that applies its patch.
- The four sign-in forwarding entries, held on Devin's answers.
- The D20 pilot plan (choice 11): not started; nothing is authorised.
- The claims registry, brought into line with counsel's answer on sub-processors.

## L10. Staging and production

1. One staging run, on `main`, on the owner's word, after the 4.MD.B.4 fix is approved (B6.9), built and merged with the `2.7.0` pin and its scorecard. Run 1302 failed on `lesson.servable` at the red-team review; a run before the fix fails the same way.
2. The `0513` edit must be on `main` before any production deploy. It is on the branch (`0f5bff73`) and holds under the real migrator.
3. D4.1 is approved and not run; with B6.1 it no longer decides anything.
4. D1.1 (Cloudflare Access for the admin host), D1.2 (`media-worker` held), D1.3 (Database Migrations run 472, queued since 7 Dec): open with the owner.
5. A production run and each of its flag lines are approved by the owner one by one (D21).

## L11. Parts 3 and 4

Not started: the staging switch pull request (one switch line at a time, each approved), and retiring the old design. No switch line has been written anywhere.

## Stop conditions

Stop and go to the owner when: an answer changes who can open a page and there is no test for today's sessions; a fix needs a migration or a route Gate B has not approved; a switch-on check fails and a recorded decision would have to change; the lesson supply can only be fixed by lowering the floor or loosening a check.

---

## Lead, 2026-12-16, after the full-checkout run

L1 and L3 are done for every lane commit to `d218d501` (`evidence/closeout-checks-2026-12-16.md`). Each lane has an "E" list at the end of its prompt. What is left on the lead's side:

- The local run of the browser specs (L2) waits for Antigravity's G2.
- The switch-on job (L6): the platform suite passes with every switch on except the control plane, which stays off (D14 choice 4). Build the job with that set, the control plane in its own row that is allowed to fail until B1 to B10 are merged, and the web suite's switch-on result in mind.
- `helm` and `kustomize` must be on the path for the audits to mean anything; CI has them.
