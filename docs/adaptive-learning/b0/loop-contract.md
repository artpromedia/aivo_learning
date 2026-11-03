# Adaptive learning loop contract

Status: **proposal for owner sign-off** (B0, 2 November 2026). Verified against `main` at `7714c218`.
Evidence: `gap-matrix-2026-11.json` and `b0-report.md` in this directory. Paths below are repo-relative. `LS` is `services/learning-svc/src/routes/lesson-shell.ts`, `ALP` is `services/learning-svc/src/services/adaptive-lesson-planner.ts`, `AP` is `packages/pedagogy/src/adaptive/access-plan.ts`, `RS` is `services/recommendation-svc/src/services/apply-persistence.ts`.

This document says what the loop must do. Each section separates **today** (what `main` does) from **contract** (what B1 to B6 must make true). Anything marked **[sign-off]** is a value or rule I am proposing and you decide.

## 1. The loop in one paragraph

A lesson is planned from the learner's approved, versioned profile and the grade-level target. During the lesson the engine moves difficulty and support up and down automatically, inside what the approved profile allows, and logs every move for adults. Between lessons, evidence moves the next lesson's difficulty and scaffolds automatically, inside the same bounds. When the evidence says the profile itself should change, the system proposes the change to the adults allowed to decide it. An approved change writes a new profile version, and the next lesson planned after approval uses it and says so.

Three kinds of change follow from that:

| Kind | Who decides | Example |
|---|---|---|
| In-session move | Engine, automatically, logged | Hint after a miss; a stretch item after sustained success |
| Cross-session move inside the profile | Engine, automatically, logged | Fade a scaffold rung; move practice difficulty within the approved delivery level |
| Profile change | Adults, by approval policy | Raise or lower the delivery level; add or remove a support; change functioning level |

The invariants in the shared rules apply to every row below. In particular: no input lowers the curriculum target (moves change access, support, item difficulty and pacing only), the learner sees presentation and never levels or labels, and a language model never decides a move.

## 2. Decision table

Columns: **Trigger** is the evidence that causes the change. **Mode** is automatic or approval. **Approver** is today's rule, then the proposed rule. **IEP** is the IEP rule. **Explained** is the explainability record today and the contract. **Reader** is the lesson code that reads the effect today, or the packet that must add it.

### 2.1 In-session moves (automatic, logged)

| # | Change | Trigger (today) | Mode | IEP | Explained: today → contract | Reader |
|---|---|---|---|---|---|---|
| S1 | Reveal hint | First graded miss on an item (`packages/lesson-shell/src/score.ts:367-378`) | Auto | n/a | Verdict + `scaffold_applied{auto_hint}` event only → adult move log (B3) | Works |
| S2 | Solve together | Second miss on an item (`score.ts:380-390`), ¼ credit | Auto | n/a | Verdict row only → move log (B3) | Works |
| S3 | Diagnose and re-teach | A check step ends in solve-together, once per skill per session (`packages/lesson-shell/src/reteach.ts:81-100,245-275`) | Auto | n/a | `difficulty_adjusted` event (LS:4518) → move log; diagnosis feeds next plan (B3) | Works in session; diagnosis unread by the next plan (B3) |
| S4 | Drop remaining challenge practice | ≥ 2 solve-togethers in the session (`reteach.ts:218-224`) | Auto | n/a | `difficulty_adjusted` → move log (B3) | Works |
| S5 | Stuck ladder | Learner taps "I'm stuck": hint → another way → show me (`score.ts:426-464`, LS:4661-4680) | Auto | n/a | Event row → move log (B3) | Works |
| S6 | Another representation | "Another way" or "explain again" (LS:4681-4733) | Auto | n/a | Event row only → move log (B3) | Works in place; structural actions behind `/adapt` have no caller (B3 decides wire or delete) |
| S7 | Record as access barrier | Required support reported unavailable (`services/learning-svc/src/routes/lesson-shell-supports.ts:50`, LS:4291-4300) | Auto | n/a | `support_delivery_reported` → move log | Works; answers recorded unscored, never as low ability |
| S8 | **Up move**: stretch or transfer item, fewer scaffolds | **Missing.** Contract: controller window above the success band (section 5) | Auto | n/a | → move log (B3) | **B3** |
| S9 | **Supportive action** (offer break, switch modality, re-teach) | **Missing.** Breaks are counted but read by nothing (`packages/lesson-shell/src/machine.ts:234-240`); no frustration producer exists. Contract: repeated misses, "I'm stuck", end early, break request or regulation check-in | Auto, never punitive or diagnostic | n/a | → move log; emit `frustration_signal_detected` (`packages/events/src/problem-session-events.ts:50-60`) | **B3** |

### 2.2 Cross-session moves inside the approved profile (automatic, logged)

| # | Change | Trigger (today) | Mode | IEP | Explained: today → contract | Reader |
|---|---|---|---|---|---|---|
| X1 | Scaffold rung fade or restore (0–3 per skill) | Fade after 2 qualifying sessions (≥ 4 items, ≥ 80% unaided, no solve-together, ≥ 8 items across the streak); restore +1 after a session with a solve-together (`services/learning-svc/src/services/scaffold-fading.ts:59-135`; brain-svc adjudicates, `services/brain-svc/src/brain_svc/services/inbox.py:179-222`) | Auto | Never fades an IEP accommodation; rungs are scaffolds, not accommodations | `adaptive_explainability_events` row marked *proposed* (LS:6024-6049) → also log brain-svc's applied/refused outcome (B3) | Works (`brain_states.scaffold_levels`, LS:2375 → AP) |
| X2 | Next skill (prerequisite walk) | Mastered / stale / regressed / gap sets from the last 50 completed sessions of the same tutor (LS:2242-2270; ALP:430-449) | Auto | n/a | `adaptive_next_action_decisions` reason codes → adult plan explanation (B1) | Works only when an authored template binds the walked skill (`packages/lesson-shell/src/select.ts:116-197`); otherwise band selection (B2) |
| X3 | **Difficulty band from lesson evidence** | **Locked to baseline θ** whenever θ exists (`packages/lesson-shell/src/adaptation.ts:142-163`) | Contract: auto, guarded (section 5.3) | n/a | → move log (B3) | **B3** |
| X4 | **Practice item chosen by difficulty** | **Missing.** IRT only in the baseline; in-lesson items are fixed refs | Auto | n/a | → move log (B3) | **B3** |

### 2.3 Profile changes (approval)

"Generated" means generated under the committed production configuration. "Unread" means no lesson-path code reads the applied value. Evidence for each row is in `b0-report.md` §3.

| # | Change | Trigger today | Generated? | Approver today → proposed | IEP | Explained | Reader |
|---|---|---|---|---|---|---|---|
| P1 | Raise delivery level | ≥ 3 skills in a subject at score ≥ 0.65, on-grade or stretching, confidence ≥ 0.6, band below grade (`services/recommendation-svc/src/services/progression-candidates.ts:233-261`) | Yes | Parent (teacher if delegated) → section 6 | Not IEP-affecting | v2 summaries | Works, after a 60–90 s outbox lag (B1 removes the lag from correctness) |
| P2 | Stretch one grade ahead | ≥ 3 skills at `stretching`, score ≥ 0.85 (effectively 0.9), band = grade (`progression-candidates.ts:194-230`) | Yes | Same as P1 | Same | Same | Works, capped at grade + 1 |
| P3 | Lower delivery level | Needs `long_text_abandon_rate`, which nothing emits (`recommendation-generator.ts:109-123`) | **Never** | Same as P1 | Same | Same | Reader exists; **B3** adds evidence, **B4** the rule |
| P4 | Add a support (accommodation) | Monitor access-barrier finding (`monitor-rules.ts:233-246`) | **Never in prod** (monitor needs mastery-svc, off in prod) | Parent → section 6 | Adding is never blocked by IEP; an IEP-listed support stays required | v2 summaries | **Unread**: written as `{token, required:false}` (RS:637-651) instead of `AccommodationEntry.accommodation`; proposed token `response_mode_flexibility` is in no catalogue. **B1** (shape), **B4** (catalogue) |
| P5 | Remove or fade a non-IEP support | No generator | Never | Parent → section 6 | IEP supports are never removed or faded automatically; IEP-affecting removals go to the IEP process | v2 | Remove filters on `a.token`, so it cannot remove canonical entries (RS:650-651). **B1** + **B4** |
| P6 | Functioning-level change | No generator | Never | Parent → section 6 (two-party, see 6.2) | IEP-affecting when the IEP names a level | v2 | **Unread**: writes `functioningLevel`, lessons read `level` (RS:369-379 vs LS:2373). **B1** + **B4** |
| P7 | Language support | No generator | Never | Parent → section 6 | Not IEP-affecting unless the IEP lists it | v2 | **Unread**. **B4** |
| P8 | Tutor strategy | Monitor plateau (dead in prod) or care-team observations (best effort) | Rarely | Parent (teacher if delegated) | Not IEP-affecting | v2 | **Unread**. **B4** |
| P9 | Preferred surface or modality | Problem-session signals (`/complete` never called) or tutor agent (off) | Never | Parent (teacher if delegated) | Not IEP-affecting | v2 | **Unread**. **B4** |
| P10 | Self-regulation support | Care-team observations or homework signals (dead) | Rarely | Parent (caregiver if delegated) | Not IEP-affecting | v2 | **Unread**: writes `accessProfile.regulationSupports = ["on"]`, pedagogy reads `synthesisProfile.regulationSupports`. **B4** |
| P11 | Sensory setting | Care-team sensory-overload observations | Rarely | Parent (caregiver if delegated) | Not IEP-affecting | v2 | **Unread** (`preset:"calm"` read by nothing). **B2** maps sensory to composition, **B4** wires the apply |
| P12 | Mastery adjustment (±0.1) | Baseline or regression signal only | Never (lesson signals are source `lesson`) | Parent (teacher if delegated) | Not IEP-affecting | v2 | Reader exists (`adaptation.ts:118-130`), but superseded by X3 in B3; propose retiring this type |
| P13 | Re-baseline request | Baseline age ≥ 90 days; school framework change | Yes (age, framework) | Parent | Not IEP-affecting | v2 | Offers a re-baseline (not a lesson reader). **B1** must stop a re-baseline from dropping required accommodations (to verify) |
| P14 | Teacher review request | Monitor prerequisite gap | Never in prod | Parent | n/a | v2 | Task centre only |
| P15 | Interest add or remove | **No type** | n/a | Proposed: parent; learner may suggest | No | → v2 | **B2** uses interests via template slots; **B4** adds the type |
| P16 | Goal | **No v2 type** (legacy `goal_suggestion` has no effect) | n/a | Proposed: routes to the goal or IEP process, never applied directly | IEP process | → IEP record | **B4** |

## 3. Signal map

Captured during a lesson or session, where it is stored, and what consumes it. **Contract** is the consumer B3/B4 must add.

| Signal | Stored | Consumed today | Contract |
|---|---|---|---|
| Answer and server verdict | `lesson_shell_events` `response_submitted` (LS:4446) + verdict row (LS:4487); session state | Hint ladder, credit, re-teach, scaffold fold, next skill walk, upward progression | Also the controller window (B3) |
| Hints used | `response_submitted.payload.hintsUsed` | Credit tier; supported (not independent) outcome | Help-seeking counted as healthy, never as failure (B3, B5) |
| Input mode | `response_submitted.payload.inputMode` | **None**: completion reads `answer_graded`, which nothing writes (LS:5774-5796) | Fix the read (B3); AAC never read as comprehension |
| Latency (`clientMs`) | `response_submitted.payload.clientMs` | **None** (same bug) | Supportive only: offer help or a break; never credit or pressure (B3) |
| Solve-together | Verdict `scaffold_applied` | Trim, re-teach, rung restore, mastery classification | Controller down-move (B3) |
| Re-teach diagnosis | `difficulty_adjusted` event, session state | Adult summaries only | Next plan and scaffold rung (B3, gap R07) |
| Breaks | `state.breaks`, event rows | **None** | Supportive actions (B3) |
| End early / pause / abandon | `lesson_paused`; `ABANDONED` status | **None** (walk reads completed sessions only) | Supportive signal; abandon evidence for P3 (B3) |
| Read-aloud use | Event row | **None** | Evidence for reading-access proposals (B4) |
| Voice fallback | Event row | Access-barrier outcome → monitor | Keep |
| Required support unavailable | Support ledger | Unscored access-barrier attempts | Keep |
| Regulation hub use | `web_learner_events` (pseudonymous analytics only) | Aggregate analytics | Session signal `regulation_tool_used` (B3) |
| Chat, stage telemetry, emergency assist, engagement lifecycle | Event rows | **None** | No decision; keep for analytics |
| Frustration | **No producer** | n/a | Emitted by the lesson shell (B3) |
| Care-team observations | NATS core publish, best effort (`services/family-svc/src/routes/observations.ts:153-160`) | Observation consumer → suggestions | Durable outbox (B4) |
| `care_support_evidence` | family-svc table | Export and erase only | Suggestion input, consent-checked (B4) |
| `brain_insights` | brain-svc | Brain creation; conflicts view | Suggestion input (B4) |

## 4. Single source of truth per profile field

**Today**: the approved profile (`learner_adaptive_profiles`, newest approved revision via `packages/db/src/governed-profile.ts`) is the source for access and cognitive fields and required accommodations. Grade, delivery band, functioning level and active accommodation tokens come from `brain_states`, which is updated by separate writers with no sync. The full table with writers and readers is in `b0-report.md` §4.

**Contract (B1)**: the approved profile is the single source of truth for every field below. `brain_states` becomes a derived cache stamped with the profile version it was built from. Every lesson plan records the profile version it used.

| Field | Source of truth (contract) | Today's lesson-path source | Change in B1 |
|---|---|---|---|
| Enrolled grade | Profile, synced from identity on grade change | `brain_states.curriculum_alignment.grade_band` (LS:1636); identity never updates it | Sync identity grade changes into the profile |
| Target curriculum grade | Profile | Computed; profile value unread | Planner reads the profile |
| Per-subject placement (independent, instructional, supported, target) | Profile `academicPlacements` | Not a planner input | Planner reads it |
| Delivery band per subject | Profile placement `currentInstructionalLevel` | `brain_states.curriculum_alignment.delivery_levels` after a 60–90 s outbox drain | Read from the profile; no lag in correctness |
| Functioning level | Profile `cognitiveProfile.functioningLevel` (one key) | `brain_states.functioning_level_profile.level` | One key, read from the profile |
| Access profile fields | Profile `accessProfile` | Profile (most fields) | Remove the baseline-frozen `languageComplexityLevel` override of the subject band; let an AAC accommodation win over default `responseMode` |
| Cognitive and executive-function fields | Profile `cognitiveProfile` | Only `attentionEnduranceMinutes` read | B2 maps them to composition |
| Sensory | Profile | Unread | B2 |
| Interests and strengths | Profile (approved interests only) | Unread in planning | B2 (template slots) |
| Accommodations | Profile `accommodations` as `AccommodationEntry {source, accommodation, required, confidence}` | Union of brain tokens and required profile labels, matched by substring | One shape; backfill brain tokens and recommendation `{token}` entries; normalized token vocabulary |
| Language supports, tutor strategy, preferred surfaces, self-regulation | Profile | Unread (self-regulation written to the wrong field) | B4 |
| Scaffold rung per skill | `brain_states.scaffold_levels` (engine state, not a profile field) | Same | Stays; stamped with profile version |
| Mastery per skill | One source of record chosen in B3 (`MASTERY_WRITE_AUTHORITY`) | `lesson_sessions.mastery_after` (sequencer), `brain_states.mastery_levels` (band), `adaptive_mastery_evidence` (monitor) | B3 picks one |

## 5. Difficulty controller (proposal) [sign-off]

Pure, versioned policy in `packages/pedagogy`, called by the lesson shell after each scored response (B3). Defaults below are my proposal; the success band in particular should come from you or your learning scientists.

### 5.1 What the controller counts

- **Success**: an independent correct answer (no hint, no solve-together, no exposure).
- **Failure**: a step that ends in solve-together, or an independent incorrect answer on a step that had no access barrier.
- **Neutral (excluded from the window)**: answers after a hint (help-seeking is healthy and never penalised), access-barrier attempts, AAC or partner-assisted responses that cannot be scored as comprehension, unscored tutor steps, re-teach guided reps.
- Response time never enters the window. It may trigger only supportive actions (S9).

### 5.2 In-session parameters

| Parameter | Proposed | Meaning |
|---|---|---|
| `targetBand` | **0.70 to 0.85** independent success | Aim of the controller |
| `windowSize` | 6 counted responses | Rolling window |
| `minEvidence` | 4 counted responses | No move before this |
| `minItemsBetweenMoves` | 3 | Cooldown between moves |
| `maxMovesPerSession` | 4, of which at most 2 up | Cap |
| `upRule` | Window rate > 0.85 and no failure in the last 3 counted | Next practice item one difficulty step harder, or one fewer scaffold, or a transfer/stretch item |
| `downRule` | Window rate < 0.70, or 2 failures in the last 3 counted | Reuse S1–S4 (hint, solve together, re-teach) before any easier item |
| `hysteresis` | No reversal of direction within 4 counted responses | No oscillation |
| `stepSize` | One step on the authored difficulty scale (easier / core / stretch) or one scaffold rung | Bounded |
| `targetFloor` | The curriculum target never changes in session | Invariant 1 |

### 5.3 Cross-session band (replaces the baseline θ lock)

| Parameter | Proposed |
|---|---|
| Sessions considered | Last 3 completed sessions in the subject, each with ≥ 8 counted responses |
| Up one band | Independent success > 0.85 across them |
| Down one band | Independent success < 0.55 across them, with no open access barrier |
| Cooldown | 2 sessions after any band move |
| Bounds | Within the approved delivery level ± 1 difficulty band; the delivery level itself changes only by approval (P1–P3) |
| Mode | Automatic, logged, visible to adults |

### 5.4 Open decisions

1. Mastery source of record: turn BKT (`AIVO_MASTERY_MODEL_ENABLED`) on per tenant, or retire it and use `adaptive_mastery_evidence`. This matters beyond B3: the hourly monitor reads BKT rows and is inert in production without it, so four suggestion types never fire.
2. Whether a learner-chosen challenge level (warm-up, just right, stretch) may shift `targetBand` within limits (B5).

## 6. Approval policy (proposal) [sign-off]

### 6.1 Rules for every type

- The parent (guardian relationship) may always decide a non-IEP-affecting suggestion.
- Delegation is set per district (`district_settings.approval_policy`) and, for caregivers, also requires the parent's grant (consistent with the 2 November decision that caregiver access follows the parent's grant).
- A therapist or case manager may recommend, comment and request review, but decides only inside the IEP process.
- IEP-affecting suggestions are marked `iepAffecting: true` and routed to `services/iep-svc`. One person never decides them.
- A 403 always carries a typed reason the UI can show: `approval_role_not_allowed`, `delegation_not_enabled`, `parent_grant_missing`, `iep_process_required`, `multi_party_pending`.
- Every decision is audited. An applied change can be undone inside a window by applying the inverse revision. Stale suggestions expire.

### 6.2 Per type and role

| Type | Parent | Teacher | Caregiver | Therapist / case manager | Multi-party | IEP |
|---|---|---|---|---|---|---|
| Delivery level up / stretch / down | Decide | Decide if district delegates | No | Recommend | No | No |
| Add a non-IEP support | Decide | Decide if delegated | Decide if delegated and parent-granted | Recommend | No | No |
| Remove or fade a non-IEP support | Decide | No | No | Recommend | No | Never touches IEP supports |
| Remove an IEP support | No | No | No | No | IEP team | **IEP process only** |
| Functioning-level change | Decide | Co-approve if delegated | No | Recommend | **Parent + one educator or case manager** [sign-off] | IEP process if the IEP names a level |
| Language support | Decide | Decide if delegated | No | Recommend | No | No |
| Tutor strategy, preferred modality or surface | Decide | Decide if delegated | No | Recommend | No | No |
| Self-regulation, sensory | Decide | No | Decide if delegated and parent-granted | Recommend | No | No |
| Interest add / remove | Decide | No | No | Recommend | No | No |
| Goal | Proposes to goal process | Proposes | No | Proposes | Goal or IEP team | **IEP process** when it touches IEP goals |
| Re-baseline | Decide | Request | No | Request | No | No |

### 6.3 Lifecycle defaults [sign-off]

| Setting | Proposed |
|---|---|
| Expiry of an undecided suggestion | 30 days, then `EXPIRED` with a reason |
| Undo window after apply | 14 days, by inverse revision, audited |
| Reminder | One reminder at day 7 |
| Push notification | Yes, through comms-svc, deep link to the approval on web and mobile |
