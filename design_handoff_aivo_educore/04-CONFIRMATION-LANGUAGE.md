# Confirmation-Dialog Language (guarded actions)

Pattern: TutorControlConfirm 8-item contract, extended to model-ops. Every confirm shows: object name + version + digest(s) · current state → proposed state · affected tutors · affected tenants · active sessions (live read or honest em-dash) · fallback behavior · rollback target · required approver(s) · mandatory reason (≥8 chars, stored on row + audit event) · resulting audit event/receipt promise. Unmet gates render ABOVE the form; the server refuses regardless of UI.

Typed-phrase arming (mono, red) for worst actions:
- kill model: KILL EDUCORE V1-2-0 · kill tutor route: DISABLE <TUTOR>
- rollback: ROLLBACK EDUCORE CANARY · raise traffic: RAISE EDUCORE CANARY
- revoke base/dataset: REVOKE <ID> · delete checkpoint: DELETE <CKPT>
- disable hosted fallback: DISABLE HOSTED FALLBACK (also requires incident ref)

Voice rules (from copy.ts): title is a question ("Raise canary traffic for AIVO EduCore v1.2.0-awq?"); impact card = "What learners experience" (learner-continuity language: lessons continue, no error screens, no fabricated responses); recovery card = "How to undo it"; actor line = "Acting as {name} — recorded as updated-by and on the audit event"; step-up honesty = states whether a grant is active, its scope, and that entries are kept on re-verify; receipt = rendered only from the server response ("never from an assumption"). Success copy only after server confirmation.

Example reasons placeholder: "INC-341 resolved · post-incident review PIR-341 approved".
