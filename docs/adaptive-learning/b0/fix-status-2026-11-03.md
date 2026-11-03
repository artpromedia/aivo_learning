# B0 defect fixes: status at 2026-11-03

This note records what the first fix batch changed against the B0 report in this directory (`b0-report.md`). The B0 report itself is unchanged: it describes the code at `7714c218` and stays the evidence record. Commits are named by subject because SHAs can change on rebase; `git log --grep` finds them.

Every fix below landed with a test that fails on the code before it. The B1 to B6 feature programme in §5 of the B0 report is not part of this batch.

## Defects from §3 of the B0 report

| # | Status | What changed | Commit subject(s) |
|---|---|---|---|
| D1 | Fixed | The Main Brain monitor classifies its windows from recorded lesson evidence (`adaptive_mastery_evidence`), so findings no longer depend on the mastery model flag. Each finding records its `evidenceSource`. Learners with lesson evidence only are included in the sweep. | fix(recommendation-svc/main-brain): classify monitor windows from lesson evidence |
| D2 | Fixed | Approved supports are written in the canonical `{accommodation, source, required, …}` shape. Removing a required, IEP, teacher or therapist entry is refused. Old rows stay readable through tolerant helpers in `packages/db`; no migration. | fix(recommendation-svc): write canonical accommodation entries and refuse protected removals |
| D3 | Fixed | An approved functioning level is written to `functioning_level_profile.level`. brain-svc maps a legacy `functioningLevel` payload. | fix(recommendation-svc/brain-svc): land approved functioning level on functioning_level_profile.level; test(brain-svc): pin approved functioning level on the real brain row |
| D4 | Confirmed and fixed | A re-baseline carries forward facts it did not measure, including every required accommodation. | fix(assessment-svc): carry unmeasured profile facts forward on re-baseline |
| D5 | Fixed | An AAC accommodation outranks a defaulted response mode. | fix(pedagogy): an AAC accommodation outranks a defaulted response mode |
| D6 | Fixed | One normalisation of accommodation labels (case, spacing, synonyms) is shared by the access plan, the support catalogue and the renderer. `response_mode_flexibility` is catalogued as an input support. tutor-svc recognises AAC through the same catalogue. | fix(pedagogy/lesson-shell): one accommodation-token normalization for plan, supports and renderer; fix(pedagogy/lesson-shell/learning-svc/tutor-svc): catalogue response_mode_flexibility as an input support; fix(pedagogy/tutor-svc): recognise AAC through the shared support catalogue |
| D7 | Fixed | Each subject's delivery band drives its language and reading demand. A stored language level counts only as a cap set by an adult (parent, teacher, therapist, IEP or an approved recommendation) and can only lower demand. The baseline's global measure is kept as `baselineLanguageLevel`. Existing rows need no migration, because no adult ever set the old field. | fix(pedagogy/assessment-svc/learning-svc): drive language and reading demand from the subject's delivery band |
| D8 | Fixed | The access-plan preview resolves with the same governing profile and required-support floor as prepare. It returns 409 when consent is withdrawn and 503 when the profile cannot be read. | fix(learning-svc): resolve the access-plan preview with the governing profile |
| D9 | Fixed | A grade change in identity-svc (learner update and SIS roster upsert) sends a `brain.enrolled_grade.set` command through brain-svc's owned inbox. Only `grade_band` moves; mastery, delivery level and accommodations are untouched. No new `brain_states` writer. | fix(identity-svc/brain-svc): propagate enrolled grade changes to the brain |
| D10 | Fixed | Plans pin the brain's `state_seq`, which every applied inbox command bumps, and a null profile version when no approved revision exists. Migration 0380, with a down file. | fix(learning-svc/db): pin brain state_seq and a null profile version on lesson plans |
| D11 | Fixed | learning-svc's production values state `AIVO_LESSON_SCRIPT_MODE: authored_only` explicitly; a CI check holds it. No behaviour change. | fix(infra/helm): pin learning-svc's production lesson-script mode explicitly |
| D12 | Fixed | brain-svc `/regression-check` had no caller and is retired with 410. The regression mapping the `main-brain:invariants` gate pins is kept. Homework problem sessions are completed at homework end, and every caller of problem-session-svc now sends the internal service envelope (before, they were refused with 401). | refactor(brain-svc/recommendation-svc): retire the uncalled regression-check emitter; fix(brain-svc/recommendation-svc): keep the gate-pinned regression signal mapping; fix(tutor-svc/problem-session-svc): complete the homework problem session at homework end; fix(learning-svc/problem-session-svc): service-authenticate the lesson ledger create and telemetry relay; fix(assessment-svc): service-authenticate the baseline problem-session record |
| D13 | Fixed | Observation-derived suggestions notify the care team. Failed parent notifications are retried (5 min, 15 min, 1 h, 4 h; at most 5 attempts within 20 h). Task links go to each role's own route. comms-svc accepts the internal service envelope on `recommendation-pending` and requires the exact comms-svc audience. | fix(recommendation-svc): notify the care team for observation-derived recommendations; fix(recommendation-svc): role-appropriate deep links on care-team tasks; fix(comms-svc): accept the internal service envelope on recommendation-pending; fix(recommendation-svc): retry failed parent notification deliveries; fix(comms-svc): require an exact comms-svc audience on the internal service envelope |
| D14 | Not changed | Instruction-contract enforcement still defaults to `record`. Moving to `enforce` is a decision, listed in §6 of the B0 report. | — |
| D15 | Not changed | Content coverage gaps need authored and reviewed content, not code. | — |
| D16 | Confirmed and fixed | Generation reads `masteryBySkill` in its subject-family key space, so `current_mastery` reaches ai-svc. | fix(learning-svc/lesson-shell): read generation mastery in the family key space |
| D17 | Not changed | The mobile "stars" label is in Devin's protected redesign translations. | — |

## Review findings from §2 also fixed in this batch

| Finding | What changed | Commit subject |
|---|---|---|
| #6: completion reads `answer_graded`, which nothing writes | Completion aggregates `response_submitted` rows per skill. Access-barrier attempts count toward neither input mode nor latency, and an uncaptured latency stays null. | fix(learning-svc): read real attempt rows for evidence input mode and latency |
| #9: no downward proposals | The monitor can propose lowering one subject's delivery band by one step. It fires only when independent success is below 0.55 in each of the last 3 sessions, each with at least 8 responses. Supported answers and access barriers never count against the learner. Parent approval is required, with a 14-day cooldown that a decline also starts. The policy is versioned `downward-delivery-policy/1` and marked `pending_owner_approval` in `b0-thresholds-signoff.md`. A lowered band no longer sends a "moved up" notice. | feat(recommendation-svc): propose lowering a delivery band from recorded lesson evidence |
| #9: self-regulation written to the wrong field | Approved regulation supports land in `synthesisProfile.regulationSupports`, where pedagogy reads them. | fix(recommendation-svc): write approved regulation supports where pedagogy reads them |
| #10: teacher Accept shows a generic error | Approval refusals carry a typed `code` (`approval_role_not_allowed`, `iep_process_required`, `delegation_not_enabled`, `relationship_required`) and a reason. | fix(recommendation-svc/enterprise-core): type approval refusals so the UI can explain them |
| Checkpoint codec | A null checkpoint `p` decodes as "no independent estimate" instead of near-zero ability, in TypeScript and Python. | fix(aivo-intelligence-contracts/mastery-svc): decode a null checkpoint p as no independent estimate |

## Other defects found and fixed while fixing these

| Defect | Commit subject |
|---|---|
| tutor-svc called a family-svc consent route that did not exist, so every tutor that requires consent failed. | fix(family-svc/tutor-svc): serve the tutor consent verify route tutor-svc calls |
| A tutor plan request skipped the consent check when it supplied any `consentRecordId` or omitted the tenant, and development consent lists were honoured in production (in tutor-svc and in family-svc's Speech Buddy verifier, which also fell back to the list when its database read failed). | fix(tutor-svc/family-svc): verify tutor consent server-side on every plan |
| identity-svc queued language-preference events that nothing consumes, so every row was dead-lettered. | fix(identity-svc): stop enqueueing language-preference rows nothing can deliver |
| family-svc queued `learner.language_context.updated` for tutor-svc, an audience its drain cannot route, so every row was dead-lettered. | fix(family-svc/events): stop enqueueing learner language rows nothing can deliver |
| identity-svc read the comms key under one env name only and sent invites with an empty key. | fix(identity-svc): resolve the comms internal key under either env name |
| The learner header had no language picker at 320px or while the profile loaded (the `api-e2e` language-picker failure). | fix(web/learner-shell): keep the icon-only language picker in the learner header at every width |

## Left open

- `iepAffecting` is still always `false` on generated rows. The harmful case, removing an IEP accommodation, is now refused at apply time, but marking IEP-affecting rows at generation needs the B4 approval-policy work.
- Nothing writes an adult language cap yet. If a simplified-language accommodation should cap language, the writer that applies it must set `languageComplexityLevel` together with `languageComplexitySource`.
- Lesson evidence rows do not record how many answers used support, so a mixed row below 0.8 correct is classified `emerging` and counts as independent, both in the monitor and in the downward rule.
- `/regression-insights` reads `causal_analyses`, which nothing writes now.
- The homework problem-session completion is best effort, not sent through the outbox.
- The contracts package lists the new `brain.enrolled_grade.set` command without a `CONTRACT_VERSION` bump; that bump rewrites every schema id and is the contract owner's call.
- The problem-session telemetry relay still falls back to the learner's most recent active session when no session matches the lesson.
