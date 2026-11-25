# scored-lesson/v1: handoff to backend, frontend and integration

Two objective-bound scored lessons exist on the branch. This file says what each owner receives and what is
still owed. It records what was built and run; where something was not run it says so.

| Lesson | Skill | Grade | Review key and version | Content digest |
|---|---|---|---|---|
| `sage.self-correct-with-context.v1` | `ccss-ela.1.RF.4c` | 1 | `sage.self-correct-with-context` v1 | `ed6f94f4740ea9585716ec27a1e04a0db57cc384d0e1248282e19e32ab6b86f6` |
| `nova.equivalent-fractions.v1` | `ccss-math.3.NF.A.3a` | 3 | `nova.equivalent-fractions` v1 | `be506f9d2d6f7aaae61419b3429a5f57ed1c42194a28cd1f1168e26cc4947846` |

The digests are computed by the review registry and printed in `content-review-packet.md` (items 36 and 37).
The packet check fails when a lesson changes, so a reviewer is never handed stale wording.

**State.** Neither lesson has a recorded human review. `AIVO_FEATURE_SCORED_LESSONS` is `false` in both flag
ConfigMaps, so neither is served: each skill keeps its studio practice lesson, exactly as before. With the flag
on for a tenant the lesson is served as practice only until both reviewer groups approve the current digest.

On 2026-11-18 the owner reported that the subject reviewer and the access specialist approved both lessons. No
record of those decisions is committed, and none is in the only review table this work could read (a local,
disposable database with no rows), so nothing here counts them yet. Section 3.4 is how they are recorded and how
the record reaches the work order.

## 1. Backend

### 1.1 What a definition carries

`packages/lesson-shell/src/scored-lessons/`: `forms.ts` (the contract), `validate.ts` (the completeness gate),
`registry.ts`, `review.ts` (the reviewer copy), and one file per lesson.

| Field | Content |
|---|---|
| `targetSkillId`, `standardCode`, `gradeBand`, `locale` | The one graph skill the lesson credits, in the graph's spelling |
| `goal` | The learner's goal (the graph's own "I can" statement) and the skill's evidence statements |
| `template` | An ordinary `LessonTemplate` with `scoredLesson: { key, version }`. Not in `getAllTemplates()` or any rotation |
| `forms[]` | One record per scored item: `formId` (its own root item id), `role`, `construct`, `evidenceStatement`, `family`, `parameters`, `context`, `stimulusFingerprint`, `scoring { rule, description, acceptableVariants }`, `disclosure` |
| `reserve.recheck[]`, `reserve.delayed[]` | Stored steps that are never in the lesson script |
| `misconceptions[]` | Id, what the learner appears to be doing, and the next action |
| `aids` | `preserveIndependence[]` and `changeEvidence[]`, each with its effect |
| `responseMethods` | `supported[]` and `notSupported[]` with the reason for each |

Form roles: `guided`, `guided_reteach`, `practice`, `independent`, `transfer`, `recheck`, `delayed`.

### 1.2 Forms and scoring

| Lesson | Form | Role | Item family | Scoring rule |
|---|---|---|---|---|
| Sage | `sc-guided` | guided | `read.fix-the-miscue.one-sentence` | keyed choice "sand" |
| Sage | `sc-fresh-lamp~reteach-followup` | guided_reteach | same | keyed choice "lamp" |
| Sage | `sc-prove` | practice | `read.find-the-clue.one-sentence` | keyed choice "on her head" |
| Sage | `sc-check` | independent | `read.fix-the-miscue.one-sentence` | keyed choice "cup" |
| Sage | `sc-transfer` | transfer | `read.fix-the-miscue.clue-in-another-sentence` | keyed choice "shade" |
| Sage | `sc-recheck-bike` | recheck | `read.fix-the-miscue.one-sentence` | keyed choice "bike" |
| Sage | `sc-delayed-cake` | delayed | `read.fix-the-miscue.one-sentence` | keyed choice "cake" |
| Nova | `ef-guided` | guided | `nf3a.find-equal-point.line-cut-finer` | tick 2 of 6 (1/3) |
| Nova | `ef-fresh-strips~reteach-followup` | guided_reteach | `nf3a.equal-amount.two-strips` | keyed choice 2/8 |
| Nova | `ef-wholes` | practice | `nf3a.same-size-wholes` | keyed statement |
| Nova | `ef-size` | practice | `nf3a.judge-pair-by-size` | keyed statement |
| Nova | `ef-check` | independent | `nf3a.find-equal-point.line-cut-finer` | tick 6 of 8 (3/4) |
| Nova | `ef-transfer` | transfer | `nf3a.find-equal-point.measured-object` | tick 4 of 6 (2/3) |
| Nova | `ef-recheck-half-on-eighths` | recheck | `nf3a.find-equal-point.line-cut-finer` | tick 4 of 8 (1/2) |
| Nova | `ef-delayed-half-on-sixths` | delayed | `nf3a.find-equal-point.line-cut-finer` | tick 3 of 6 (1/2) |

Every rule is deterministic and server-side: the stored step's keyed choice, or the scene's `count` rule. No
rubric and no model scores anything. No form has an acceptable variant: only the key counts. Keys, the reply to
each wrong answer, the reteach branch and the reserve forms never leave the server before an answer.

### 1.3 Runtime rules added (all additive)

| Rule | Where | Effect |
|---|---|---|
| Review gate | `services/learning-svc/src/services/scored-lesson-serve.ts`, read in prepare | `evidenceRole` is `graph` only when every required reviewer group has approved the current digest and no reviewer's latest decision asks for changes. Otherwise `practice_only`. An unreadable review table is `practice_only` |
| Serve receipt | `quality_gate_result.scoredLesson` | `{ version: "scored-lesson-serve/v1", key, contentVersion, contentDigest, reviewStatus, missingGroups, changesRequested, evidenceRole, heldReason }` |
| Selection | `selectLesson({ scoredLessons })` | Gate on: the lesson whose target is the validated objective comes first; a bridge skill's lesson comes ahead of studio practice. Offered once in a row. Gate off: unchanged |
| Misconception reply | `scoreAnswer` | A wrong choice or tick that names a misconception returns its own reply in `revealHint` and `misconceptionId` on the outcome. The `scaffold_applied` row carries `{ kind: "misconception_reply", misconceptionId }` |
| Guided practice | answer route, `scoredLessonPracticeFor` | `guided` and `guided_reteach` forms are `practice: "guided"`, reason `teaching_guided_phase`. `practice` forms keep the credit they earn and are `practice: "guided"`, reason `scored_lesson_practice`, so completion observes them as supported, never independent |
| Return check | answer route, `scoredLessonFreshChecks` | After a failed check the recheck is the reserve form (`<formId>~recheck`), never the failed item |
| Audio exposure | event route, `read_aloud_requested` | On a step with `readAloudScope: "directions_only"`, `payload.scope` of `stimulus` or `choices` adds the item to `state.adaptive.audioExposedItemIds`. The answer is `practice: "guided"`, reason `target_read_aloud`. No scope, or `directions`, changes nothing |

Evidence ownership: every scored step names the target (`objectiveRole: "target"`, `constructId` = the skill).
Nothing in either lesson credits another skill.

### 1.4 Fresh-form and exposure rules

1. Each form has its own root item id. The exposure ledger keys on the root, so exposing one form never exposes another.
2. A fresh form (`guided_reteach`, `independent`, `transfer`, `recheck`, `delayed`) is held to every step that can precede it, the reteach included: none may state its key. The completeness gate checks this with the form's own `disclosure` tokens.
3. `independent`, `recheck` and `delayed` share one item family. Whether their parameters make them equally hard is the subject reviewer's judgement; the packet shows the parameters beside each form.
4. A shown answer (solve-together, show-me) exposes the item. A later answer to it is `guided`, `answer_exposed_by_support`, at a quarter of the credit.
5. Audio of the sentence or choices is its own ledger. The answer was not shown, so credit follows the attempt and the evidence is guided.
6. A lesson just completed is not selected again next: the skill falls back to the authored rotation or its studio practice lesson.

### 1.5 Owed by backend

| Item | Detail |
|---|---|
| Delayed check | `reserve.delayed` exists for both lessons and nothing serves it. `adaptive-domain-view.ts` reports `NextCheck.scheduled: false` and `retentionChecks.tracked: false`; no scheduler exists. Expected read model once built: a `retention` step from `scoredLessonDelayedForms(templateId)`, due `retentionCheckAfterDays` (7) after completion, served only if the form's root is not exposed, scored as an independent check when first-try and unassisted |
| Planner preference | `authoredLessonPreference` counts only the authored rotation. With the gate on, the generic walk still prefers a skill an authored-rotation lesson teaches, so a new learner's ordinary launch does not reach either lesson (receipts `normal-entry-*`). Threading the gate into the planner and the hub readiness is a runtime decision with hub parity at stake; it was not made here |
| Web in-process runtime | `apps/web` has its own prepare. The shared `scoreAnswer`, `planContinuation` and selection changes reach it; the review gate, the reserve recheck and the audio rule were added to learning-svc only. Production prepare is learning-svc |
| Serving qualification | Every serve is `unqualified_practice`: no cell in `ml/evals/coverage/supported-matrix.json` is `supported`. Nothing here changes that, and no gate was relaxed |
| Migration 0420 | Adds `scored_lesson_forms` to `learning_content_reviews_content_kind_check`. Down migration and rollback export are written; `db:check:down` passes. Not applied to any deployed database |

## 2. Frontend

### 2.1 What is on the wire

The wire lesson is the ordinary `ClientLesson`. Additions a client can read:

| Field | Meaning |
|---|---|
| `step.readAloudScope: "directions_only"` | The step's `readAloud` script is the directions. Speak that. If the client offers audio of the sentence or of the choices, send `read_aloud_requested` with `payload.scope` set to `stimulus` or `choices` |
| `scene.bandActivity.displayDenominator` | Fraction number line only. The fraction to place is `numerator/displayDenominator`; the line is cut into `denominator` parts. Both renderers were changed to show it (`FractionLine.tsx`, `FractionLineNative.tsx`) |
| `AnswerResponse.revealHint` | Unchanged field. On a first miss it now carries the reply written for that error |

Nothing else changes for a client. A client that ignores both new fields renders the lessons correctly; the
only loss is that audio of a sentence would not be recorded as exposure.

### 2.2 Learner-safe copy

All copy is in the two definition files and in the packet. Register: grade 1 (Sage) and grade 3 (Nova), short
sentences, no grade, level or diagnosis named. A wrong answer is answered with what to look at next; the gate
refuses replies containing words such as "wrong" or "mistake". No `already` list is asserted.

| State | Copy or behaviour |
|---|---|
| Check-in | "Any answer is fine." Unscored; the third choice is the I'm-new route |
| Help | Up to two hints, then "another way", then solve-together. The first hint on the independent check costs nothing |
| Correction | The reply for the error picked, then a retry. A second miss is solved together and, on the check, followed by a reteach and a fresh check |
| Assisted | The verdict's `practice` is `guided`. Show it as practice with help, never as a mark against the learner |
| Unscored | While review is pending the session's `evidenceRole` is `practice_only`. The lesson looks the same; summaries must not claim progress on the skill |
| Break | `break_started` / `break_ended`; the step index is unchanged |
| Completion | The existing summary. `nextUp` names the next objective in learner words |

### 2.3 Pictures, audio and rights

| Asset | Source | Text equivalent |
|---|---|---|
| Sentence visuals (Sage) | Authored text rendered by the existing `sentence` visual | The sentence itself; the highlighted word is the miscue |
| Scene captions | Emoji plus an authored caption | The caption |
| Bars and number line (Nova) | The existing `bars` visual and `FractionLine` tool, drawn from numbers | Bar labels; the tool's tick labels ("Tick n of d") |

No image, audio or third-party asset is used. All text was authored for this work. There is no recorded audio:
read-aloud is device text-to-speech, and it was not listened to.

### 2.4 Owed by frontend

| Item | Detail |
|---|---|
| Audio scope | Send `payload.scope` on `read_aloud_requested`. No client sends it today, so a client that speaks a sentence would not be recorded |
| Misconception reply | `revealHint` is already rendered. Confirm on both clients that the longer reply fits the hint surface at the grade 1 register |
| Switch and AAC on the number line | Not verified. The lesson lists both as not supported for the number-line items |
| Device runs | None. The web renderer test is jsdom and the native test is jest; neither is a device |

## 3. Integration

### 3.1 Entries and expected receipts

All receipts are in `docs/adaptive-learning/fixtures/scored-lessons/`, class `ci-local-synthetic`: an automated
test against the real routes on a local database with synthetic rows. None is a browser, native or deployed run.

| Entry | Request | Expected | Receipt |
|---|---|---|---|
| Gate off, objective named | `prepare { tutorSlug, objectiveGraphSkillId }` | The studio practice lesson, `practice_only`, no `scoredLesson` receipt | `gate-off-{sage,nova}` |
| Gate on, objective named | same | The scored lesson, `objectiveBinding: target`, `practice_only`, `reviewStatus: draft_pending_review`, both groups missing | `review-pending-{sage,nova}` |
| Teacher-assigned, prerequisites met | `POST /assignments` with `objectiveSnapshot.skillIds`, then `prepare { entrySource: "teacher_assigned", assignmentId, assignmentVersion }` | `entry.objectiveBinding.state: bound`, the scored lesson, `servedRole: target` | `normal-entry-{sage,nova}` |
| Teacher-assigned, prerequisites not met | same | The planner selects a prerequisite on the path; no authored lesson teaches it; `state: unbound`, `reason: no_lesson_for_objective` | `normal-entry-{sage,nova}` |
| Ordinary launch, no evidence | `prepare { tutorSlug }` | Another skill is targeted; the scored lesson is not served | `normal-entry-{sage,nova}` |
| Approved digest | Two approvals through `POST /content-reviews` | `evidenceRole: graph`; a clean walk writes `masteryAfter` under the skill and no other | `approved-binds-{sage,nova}` |
| Stale digest | A review bound to another digest | The route returns 409 `review_digest_mismatch`; stored rows for another digest are ignored | `expired-content-version` |

The reviewers in the approved case are test fixtures in a disposable database. They are not a review.

### 3.2 Cases covered by the route suite

`services/learning-svc/tests/scored-lessons.integration.test.ts`, 10 cases, all passing on PostgreSQL 16:
misconception reply and reteach; a repeated lesson is not served next; fresh independent success; assisted
answer (shown, and audio); a response method that would change the construct (audio of the sentence);
paused lesson and resume; replayed answer; expired content version; one approval not enough; an unregistered
subject teacher not enough; changes requested returns the lesson to practice only.

### 3.3 Rollout and rollback

1. Each reviewer's decision is recorded against the digests above through the review route (section 3.4).
2. Export the record and regenerate the work order (section 3.4). The three rows leave `review_pending`.
3. Open `AIVO_FEATURE_SCORED_LESSONS` for one tenant (`district_settings.feature_overrides.scoredLessons`).
4. Verify a learner request with the objective named returns `evidenceRole: graph` and the `scoredLesson` receipt shows `reviewed`.

Rollback: remove the tenant override, or set the flag false. New serves return to the studio practice lesson.
Sessions already served keep their stored lesson, state, attempts and recorded evidence role: nothing in
`lesson_sessions`, `lesson_shell_events` or `mastery_observations` is touched, and a stored session resolves its
template by id (`getTemplateById`). The test `approved content binds…` asserts that a session served while
approved stays `graph` after a later changes-requested decision. The down migration deletes review rows of the
new kind after exporting them; it does not touch sessions.

### 3.4 Recording a review, and getting it into the work order

A review is recorded by a person. The route refuses a service token, so no agent or script can record one on
its own, and the command below sends nothing until the person at the keyboard types `SIGN`.

```bash
pnpm review:sign
```

`scripts/review/sign-scored-lesson-review.mjs` is a terminal front end to `POST /api/learning/content-reviews`.
It needs Node 22 or later (the repository's `engines`) and no installed packages.

**The reviewer runs it, signed in as themselves (reviewer identity, migration 0451, 2026-11-25).** The review
route takes the reviewer from the authenticated caller: the account must be a platform admin bound to an active
entry in the reviewer registry (`content_reviewers.user_id`) that holds the qualification claimed, and, for a
subject role, is registered for the subject. An operator can no longer record a decision on a reviewer's behalf
(`403 reviewer_not_registered` / `reviewer_identity_mismatch`), and the command no longer asks for a reviewer id,
name or qualification detail (the route records the registry's) and no longer offers to register anyone. A
reviewer is registered, bound to their own account, by another platform admin
(`POST /api/learning/content-reviewers` with `userId`; nobody registers themselves). One approval per person per
lesson version: a second approval by the same account is refused (`409 reviewer_already_approved`, backed by a
unique index), so one person never fills both roles. Decisions recorded before 0451 (entered by an operator, with
no reviewer account) are kept but never counted by the serving gate.

It asks for the API base URL and the reviewer's own platform-admin access token, in one of two ways:

- **Pasted, at a hidden prompt.** A deployed browser never holds the bare token: it sits inside the signed
  session cookie. Paste the value of the platform console's `aivo_platform_session` cookie (or the web app's
  `aivo_session`) and the command reads the token from it. A bare token, `Bearer …`, `access_token=…`, a
  `Set-Cookie` line or a whole `Cookie:` header are accepted as well. A View As session is refused: its token is
  the impersonated user's, and a decision must be recorded under the admin's own account.
- **Signed in from the terminal**, with `--console <url>` (and `--console-host <host>` when the console is reached
  under another name). The command asks for the email, the password (hidden, with spaces preserved) and the
  email, authenticator or recovery code (also hidden), and sends them only to the console's own `/api/auth/login` and `/api/auth/mfa`, which apply every
  check they apply in a browser. The token is held in memory only. A passkey second factor cannot be completed in
  a terminal; a recovery code can stand in for it. Plain `http` is accepted only to this machine (an SSH tunnel).
  A rejected password lets you correct both email and password. A mistyped code can be retried, but throttling,
  an unavailable console or a broken response stops explicitly rather than consuming more MFA attempts.

`AIVO_API_URL`, `AIVO_ADMIN_TOKEN`, `AIVO_CONSOLE_URL` and `AIVO_CONSOLE_HOST` skip the prompts; do not set the
token inline on a command line, where the shell keeps it in its history. The API base URL must be `https`, or
plain `http` only to this machine (an SSH tunnel such as `http://127.0.0.1:18080`); any other `http` address is
refused before a token is asked for, so the token never crosses a network in clear text. Admin tokens live 15
minutes. The command prints when the token expires, and if it has expired or is refused by the time of sending,
it asks for a fresh one (or signs in again), checks it, and keeps every answer already typed.

**An environment with no public route to learning-svc.** Staging publishes neither learning-svc nor the platform
console. Reach both through the bastion (`docs/devops/server-inventory.md`) with one SSH command. Look the
ClusterIPs up first; they change when a Service is recreated:

```bash
ssh root@<bastion> kubectl -n aivo-staging get svc learning-svc web-platform-admin
```

```bash
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:18080:<learning-svc ClusterIP>:3000 -L 127.0.0.1:3200:<web-platform-admin ClusterIP>:3000 root@<bastion>
```

Leave that running, and in a second terminal:

```bash
pnpm review:sign --console http://127.0.0.1:3200 --console-host web-platform-admin.aivo-staging.svc.cluster.local
```

with `http://127.0.0.1:18080` as the API base URL. The console answers only the hosts on its allow list (any
other returns 404, which the command names); the staging overlay allows
`web-platform-admin.aivo-staging.svc.cluster.local`. A decision recorded this way is on the environment's own
record, but an export through the tunnel is marked `local` (below) and the work order does not count it.

| Step | What the command does |
|---|---|
| Status | Lists both lessons with version and what is on record for each role. While signing it prints no fingerprint; `--status` and `--export` do |
| Digest check | Refuses to continue when the environment's digest differs from this checkout's packet: the reviewer read other wording |
| Reviewer | Reads the registry entry bound to the signed-in account and prints it. Stops, sending nothing, when the account is not registered, the entry is inactive, it holds no qualification the chosen role takes, or (subject role) it is not registered for the subject. Then asks for the qualification (only when the entry holds more than one the role takes), decision, notes and signing date. It has no default for any of them; a qualification outside the role or a decision not typed in full is asked again. The date is typed twice and asked again until both entries agree |
| Fingerprint | Asks for the first eight characters of the fingerprint printed on the reviewer's packet page. Nothing on screen shows it first, so it can only come from the page |
| Registry | Never written. An approval for the subject role counts only from a reviewer registered for `reading` (Sage) or `math` (Nova); another platform admin registers or corrects the entry |
| Send | Shows the record with the signing date's weekday, then sends it only on `SIGN`, as the reviewer's own account (`recordedByUserId` = `reviewerUserId`) |
| Read back | Prints the lesson's state again: `REVIEWED`, or which role is still needed |

Run it once per reviewer per lesson: four runs for the two lessons. `--status` only reads. `--dry-run` asks
everything and prints the request without sending it.

#### Four-review session

1. **Prepare the environment first.** Merge the reviewed enablement PR after its required checks pass, apply
   the pending migrations (including `0420_scored_lesson_review_kind`) using the governed staging migration
   workflow, and deploy that exact release. Keep the scored-lessons feature flag off during review.
   Run the command with `--status` and the console options above. Both lesson keys below must be listed.
   If it reports no scored lessons or a different packet version, stop: a local rehearsal is not a deployed review.
2. **Read the packet.** In [the content review packet](./content-review-packet.md), review all of item 36 (Sage)
   and item 37 (Nova), including every scored/reserve/delayed form, answer key, response method, checklist and
   sign-off table. The subject reviewer checks correctness, grade/skill alignment and equivalent difficulty.
   The access specialist checks response methods, assistive support and whether assistance changes the evidence.
   Each person completes their own table with their actual decision, notes, date and signature.
3. **Record these four decisions, one run each, each by the reviewer signed in as themselves.** Before the
   session, another platform admin registers each reviewer bound to their own account, with their real
   qualification and (subject reviewers) subject. Select the lesson by its displayed key, not an assumed menu
   number.

   | Run | Lesson / packet item | Reviewer role | Qualification code / registration |
   |---|---|---|---|
   | 1 | `sage.self-correct-with-context` / 36 | Reading subject reviewer | `certified_teacher` or `curriculum_specialist`; registered for `reading` |
   | 2 | `sage.self-correct-with-context` / 36 | Access specialist | `sped_specialist` or `speech_language_pathologist` |
   | 3 | `nova.equivalent-fractions` / 37 | Mathematics subject reviewer | `certified_teacher` or `curriculum_specialist`; registered for `math` |
   | 4 | `nova.equivalent-fractions` / 37 | Access specialist | `sped_specialist` or `speech_language_pathologist` |

   The two roles on each lesson need two different people; the route enforces it (one approval per account per
   version). The same person may review both lessons when qualified. Only that person's latest decision for a
   lesson version counts. Nobody shares a password, token or MFA code, or pastes one into chat.

   Remove `--status` for each recording run. The reviewer enters their qualification (when asked), `approved`
   or `changes_requested`, notes, checked standards and signing date (twice), and copies the fingerprint prefix
   from their packet page. They read the entire confirmation and type `SIGN` only if it matches their signed
   table. Use `changes_requested` with notes whenever changes are needed.
4. **Verify before exporting.** Run `--status` again. Both lessons must say `REVIEWED`, both groups must be
   approved, and no change request may be open before describing them as reviewed. Otherwise finish the
   missing review or address the requested changes; never edit an export to manufacture approval. Each
   decision's recorder is the reviewer's own account.

Open the evidence/work-order PR only after the real exported record exists. The tunnel's `local` export does
not satisfy the work-order rule: use an authorized public HTTPS review endpoint or obtain a separately reviewed
provenance-policy change. Do not expose an admin service or relax that rule just to make the export count.

Corrections. Nothing recorded can be withdrawn; the review status keeps each reviewer's latest decision for a
version, and the items route reports it. Just before sending, the command reads that latest decision again. When
it carries identical answers, the same request is sent and the route reports it as already on record, so a retry
after a lost response adds nothing. Otherwise the request names the decision it follows and is recorded as the
reviewer's newest: corrected notes or a changed decision for the same date replace the first, and approving after
a change request (or objecting again after an approval) is never mistaken for a replay of the earlier, superseded
decision. A second approval of the same version is refused (`409 reviewer_already_approved`): an approval is
corrected by a change request and a new version, never by approving twice. Before `SIGN` the command shows which
decision on record the new one replaces. A date later than the true one outranks a correction, which is why it is
typed twice. The name and qualification detail are the registry's; another platform admin corrects them there.

The work order cannot read a review table, so a recorded review reaches it through one exported file:

```bash
pnpm review:sign --export --environment <name>
```

```bash
pnpm k12:work-order
```

`pnpm k12:work-order` reads `packages/skill-graphs/dist`. In a fresh checkout run `pnpm install` and
`pnpm --filter @aivo/skill-graphs... build` first; without the build it stops and says so. On Windows with
`core.autocrlf=true`, `pnpm k12:work-order --check` reports the committed files as stale because of line endings
alone; the generator writes LF, which is what is committed.

The export writes `docs/curriculum/k12-7/scored-lesson-review-record.json`: versions, digests, roles and dates,
and no reviewer name or id. The record is marked `deployed` only when the URL is https, names a DNS host that is
not a local or internal name (`localhost`, `*.local`, `*.internal`, `host.docker.internal`, a single-label
machine or container name, and the like), and that host resolves from the exporting machine only to public
addresses. An IP address, a private, loopback, link-local or NAT address, or a name that does not resolve marks it
`local`, with the reason in `source.basis`. An environment reachable only over a VPN or private network is
therefore marked `local`. The generator counts a lesson as reviewed only when that record is `deployed`, names
the lesson's current version and digest, and shows both roles approved with no change requested. A reviewed lesson moves from
`review_pending` to `policy_held` while the gate is off in the committed configuration, and to
`scored_teaching_unqualified` once it is on. A review never makes a row `qualified`: accepted assessment items,
a supported serving cell and an executed learner journey are still owed.

## 4. Tests run, not run, and approvals outstanding

| Suite | Result |
|---|---|
| `packages/lesson-shell` `vitest run` (full suite) | 247 files, 21,422 passed, 0 failed, 0 skipped. An earlier run failed 1 case, the pinned export list in `entry-points.test.ts`; the list was extended with the new server-only names and the suite re-run in full |
| `services/learning-svc` `pnpm test` (full suite, real PostgreSQL) | 1,410 passed, 0 failed, 0 skipped, in the runner's three batches (11, 4 and 1,395). It includes the 10 cases of `scored-lessons.integration.test.ts` and `lx-content-reviews`, whose pinned item count moved from 35 to 37 |
| `services/learning-svc` `scored-lessons.integration.test.ts`, re-run alone (Windows, Docker `postgres:16-alpine`, fresh migrated database, receipts regenerated) after practice steps were classified guided and decisions were bound to the one they supersede | 12 passed, 0 failed, 0 skipped. The two signing cases run the command as a child process against the real routes over HTTP, including a corrected rerun that replaces a decision, a token that expires before the send, and a change request repeated after an approval (recorded anew, then replayed on retry). The completion case checks that the practice steps are emitted as supported mastery observations and the check step is not. The full suite was not re-run after them |
| `scripts/review/__tests__/sign-scored-lesson-review.test.mjs` | 27 passed, including the supersede and retry sequence, refusal of a non-local `http` API address before the token prompt, terminal-mode credential hiding, exact password preservation, email correction, MFA throttling/outage handling, a truncated response, the host override, session-cookie and View As cases |
| `scripts/curriculum/__tests__/k12-7-delivery.test.mjs` | 26 passed, including the planted review-record cases |
| `packages/feature-flags` `vitest run` | 143 passed |
| `apps/web` `tsc --noEmit` | pass |
| `apps/web` `vitest run` over `src/lib/lesson-shell`, `src/components/learner/lesson-shell`, `src/components/learner/stage` and `src/server/__tests__` | 389 files and 5,072 cases passed, 0 failed. 6 files (22 cases) skipped: the `*.pg.test.ts` files, which skip by their own guard when the run has no database URL. None of them reads lesson content |
| `apps/mobile` `tsc --noEmit` | pass with a 6 GB heap. The default heap ran out of memory before it reported anything |
| `apps/mobile` `FractionLineNative.test.tsx` (jest, after `npm ci` in `apps/mobile`) | 8 passed, including the new equivalence case |
| `scripts/ci/db-certification.mjs check-manifest`, `check-flag-parity`, `db:check:down`, packet check | pass |

Not run: the `apps/web` tests outside the four directories named above; the six web database files that skipped;
the rest of the `apps/mobile` jest suite; Playwright; any browser, simulator or device; any assistive technology;
text-to-speech.

Latest CLI follow-up validation (Windows, Node 24): the combined CLI/work-order/tooling command passed 64 tests;
the lesson-shell build, `scored-lessons.test.ts` (35 cases), learning-svc type-check and database-test manifest
check passed. The remaining entry-point side-effect audit has an unchanged Windows path bug: it joins a Windows
directory with a literal `/`. On Windows with `core.autocrlf=true`, migrating a database from the checkout fails
at 0418 (the recorded hash of 0415 differs from the canonical LF file); migrate from LF copies of
`packages/db/drizzle`.

Outstanding human approvals: the subject reviewer's and the access specialist's decision for each lesson (four
records). They were reported as approved on 2026-11-18 and are not yet on record where this work can read them;
the frontend owner's confirmation of the two wire additions; the runtime owner's decision on the planner
preference and the delayed check.
