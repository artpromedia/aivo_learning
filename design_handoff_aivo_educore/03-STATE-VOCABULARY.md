# State Vocabulary

## Object lifecycle states (truthful statuses; icon/dot + word, never color alone)
absent · candidate · terms_review · security_review · approved_base · rejected · commercially_blocked · dataset_draft · dataset_review · dataset_approved · queued · training · checkpointed · completed · evaluation_pending · evaluation_failed · qualified · registered · shadow · staging · canary · production · degraded · paused · killed · rolled_back · revoked · retired · unavailable

Tones: ok=emerald(approved_base, dataset_approved, completed, qualified, production) · warn=amber(terms_review, dataset_review, degraded, paused) · danger=red(rejected, commercially_blocked, evaluation_failed, killed, revoked) · info=sky(security_review, shadow, staging) · violet=purple(training, canary, trained AIVO artifacts) · neutral=slate(absent, candidate, queued, registered, retired, rolled_back, unavailable).

## Evaluation category verdicts
pass · fail · not run · insufficient evidence · blocked · warning.
**not run and insufficient evidence are BLOCKING for traffic stages — never neutral.** No weighted aggregate may include or hide a hard-gate failure; a failed hard gate renders DISQUALIFIED with no aggregate score.

## Data-honesty states (per read, from FreshnessBadge contract)
live · stale (As of HH:MM) · partial (X unavailable) · estimated · unavailable ("It is not zero." + Retry). Missing signal = em-dash + "not yet instrumented" tooltip. Unknown ≠ empty: unrecognized wire shape renders unavailable, never an empty-but-plausible table.

## Screen-level design states (all 13 screens)
loading (skeleton rows, no fabricated numbers) · empty ("Nothing here yet") · unavailable (read failed + reason code + retry) · stale · permission denied (COPY.permission.denied*) · blocked (named blocker + owner) · failed · degraded · paused · killed · rolled back · superseded · revoked · not run · insufficient evidence · awaiting human approval · success (server-confirmed only).

## Mutation lifecycle (COPY.lifecycle)
Checking… → Saving… → Started/Saved · Not saved · Partly completed · Conflict (Review/Keep/Take) · Cancelled · Rolled back · No response yet (Check status — the operation may still have run).
