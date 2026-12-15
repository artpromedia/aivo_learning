# Run 1298: why it failed and what fixes it

Brief of 2026-12-14. The owner asked for prompts to fix the causes of Deploy — Staging run 1298 (`49214606556`), which failed in `journey-evidence` at 06:59 UTC. The evidence is in `../evidence/aivo-focus.md` ("Run 1298") and in the lead's record in `../lead-status.md` ("The release run").

## 1. What failed

The lesson did not cause it. `lesson.servable` passed with 3 reviewed lessons (floor 2, 6 ready in the reserve), and `focus.entitlement` was granted.

1. Run 1298 cancelled the scheduled Mobile E2E run `49207841560` (#1635) at 05:43:47, as designed.
2. Its `ios-turn` gate and the iOS shards behind it were gated on `always()`. GitHub does not cancel a running job whose condition is still true, so the gate ended as success at 05:44:48 and the five iOS shards started at 05:44:51 (FC-13).
3. iOS shard 2 ran no Focus flow, but its `learner-work` group declared the Focus domain, so it held `learner.alpha.focus` and `learner.alpha.progress` exclusively from 05:55 to 07:38 (FC-7).
4. The web converge waited 976 seconds for `learner.alpha.focus`, was refused, released its other leases and changed nothing. Four aliases failed behind that one refusal, the Focus strict journeys were skipped, and 15 journeys did not pass.
5. The cancelled run went on after that. Its four device lanes, also gated on `always()`, started at 08:25 and the last ended at 11:01.

The same shard also failed on its own. `learner-lesson-complete` on iOS used about 26 minutes per attempt, twice. Each attempt tapped through some 975 steps of the lesson without reaching its end, and the second ended with "Assertion is false: id: learner-session-complete is not visible". The run was cancelled, so this is not a verdict, but the exact-release Mobile E2E that certification starts runs this flow.

## 2. What is already done

On the integration branch, by the lead, not on `main`:

| Commit | What | Item |
| --- | --- | --- |
| `35894415d` | The five device gates of `mobile-e2e.yml` (`ios-turn`, `device-turn`, `ios-e2e`, `android-device-e2e`, `ios-device-e2e`) read `!cancelled()`. iOS still runs when Android fails; a cancelled run starts no new device work. The two cert jobs and the verdict keep `always()` | F16 (FC-13) |
| `43b5b257f` | A lane leases `learner.alpha.focus` only when `learner-lesson-lock`, the group's one lock flow, is selected | F10 (FC-7) |
| `657b4ce13`, `e683d35b5` | The red summary names a failed prerequisite alias and does not advise a re-run | F7 (FC-9) |
| `1fa8c741d` | The summary names a refused lease and its holder as the cause | Run 1298 |

None is proven on a runner yet.

On 2026-12-14 I applied them onto `main` (`ef4731fa9`) in a scratch copy, in the order `43b5b257f`, `657b4ce13`, `e683d35b5`, `1fa8c741d`, `35894415d`. The first four apply cleanly. `35894415d` conflicts in one comment above `ios-turn`: the integration branch's comment mentions the `pr` fixture family, which `main` does not have.

## 3. What remains

| Item | Owner | Done means |
| --- | --- | --- |
| R1. A narrow release pull request into `main` with the five commits and nothing else | Lead | The pull request is open with its tests passing; the F16 test fails on `main` and passes on the branch |
| R2. Merge timing | Lead (advice), owner (merge) | The owner is told not to merge while a scheduled Mobile E2E run is in progress. A run that started before the merge keeps the old `always()` gates |
| R3. First proof on a runner | Lead | The first Deploy — Staging run on the merged commit is read: whether it cancelled a Mobile E2E run, and if it did, that run's iOS jobs were skipped or cancelled, not started |
| R4. Classify the iOS `learner-lesson-complete` failure | Antigravity, then Devin if the cause is on the server | The cause is named with evidence (flow, app or lesson) and fixed in the right lane, with a test that fails on the base |
| R5. The remaining overlap risks, each with a proposal | Lead | Recorded in `lead-status.md`; nothing built without the owner (section 4) |

## 4. Owner decisions

1. **The release pull request.** Handing the lead its prompt approves opening the one pull request in R1. Merging it is a separate approval.
2. **A proof run before merge (optional).** A Mobile E2E dispatch on the release branch, cancelled while `ios-turn` waits, would show the iOS shards skipped. It seeds staging fixtures, so it needs your approval and must not overlap a staging certification.
3. **Fixture families (later).** The scheduled run used `FIXTURE_FAMILY_MODE: shared`. In `split` mode the iOS shards use the `ios` family, with their own accounts and lease names, and would not have met the web converge. Whether a split run has passed is not known. Changing the repository variable `MOBILE_E2E_FIXTURE_FAMILIES` is your decision, after a dispatched split run is green.

## 5. Rules

- Run 1298 is not re-run. The next certification is a new candidate's run on the merged commit.
- No gate is weakened: no journey removed or skipped, no floor lowered, no wait lengthened (the 1,200-second lease wait and the 2,700-second supersede wait stay), no retry added, no timeout raised to pass a flow.
- Only the lead opens pull requests, runs workflows or touches staging. The other agents push only to the integration branch.
- Production needs the owner's approval each time.

## 6. Prompts

| Agent | Prompt | Part |
| --- | --- | --- |
| Claude Code (integration lead) | `prompt-claude-code.md` | R1, R2, R3, R5; integrates R4 |
| Antigravity | `prompt-antigravity.md` | R4, the classification and any flow fix |
| Devin | `prompt-devin.md` | R4 if the cause is on the server |
| Codex | `prompt-codex.md` | No work from run 1298; a note so its lane stays clear |
