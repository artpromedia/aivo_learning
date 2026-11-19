# Grade learner integration

The [coverage ledger](grade-learner-coverage.md) describes the current offering. Grade and subject rows do not imply a playable, reviewed lesson. A unit or database test is not browser or installed-app evidence.

## Today and lesson identity

- Web and native prefer Today V2 and fall back to V1. An exact V2 lesson start validates the authenticated learner, current plan and occurrence, and the deterministic activation command. The start receipt confirms the selected occurrence but does not mark it in progress.
- With learning-svc configured, the web BFF registers the immutable Today occurrence in `learner_plan_task_occurrences` using the same occurrence ID. Learning-svc owns launch and settlement for that topology; the web Today projection can reconcile completed sessions by occurrence ID. The web-local topology keeps that work in `web_adaptive_task_occurrences`. Both use existing tables.
- Prepare checks the selected objective and graph skill against the served lesson and atomically claims the occurrence with the newly created session. The optional `todayBinding` carries `taskOccurrenceId`, `objectiveId`, `graphSkillId`, the served template's `lessonId`, and `commandId`. Exact resume and prepare replay return the stored binding. The already-started resume card opens the saved session rather than creating a second binding for the card.
- An older learning service may omit the binding; that alone does not reject the launch. A present conflicting binding is actionable: return to Today and select the task again. A rejected exact prepare leaves the original occurrence ready. Completion uses the bound session and occurrence; duplicate completion must not settle another task or emit another academic settlement.

## Audio and kindergarten access

- A learner's explicit read-aloud request goes through the shared `read_aloud_requested` event with `directions`, `stimulus`, or `choices`. Stage prompt replay records the event without replacing the stage media owner. Auto playback does not record a learner request and does not play a target on a directions-only step. Playback remains subject to the step's read-aloud policy. The service distinguishes directions from target exposure when applying the scoring policy.
- Tutor-svc projects supported, typed accommodations from the approved governing profile on K open and step refresh. K web and native preserve adult-required settings in the step resolver, apply large text and untimed pacing, and show a recovery message when required support is not available. Unmapped adult requirements are counted without sending their raw labels to the learner.
- K sessions do not live in the learning-svc lesson-shell store, so its support-delivery endpoint cannot resolve them. K hosts submit the rendered step's requested, applied, used and unavailable capabilities to the tutor-svc support-evidence endpoint, pinned to the session, step and plan version. The persisted record is client-declared audit evidence, not a claim of scoring validity. A rendered adjustment is not proof the learner used it; current K reports leave `used` empty where use is unobserved. K support reports are not yet available as durable offline writes.

## Remaining review and evidence

- Claude Code: review use receipts, governed alternatives for inaccessible K steps, and any additional resolver capabilities against the approved access profile. K AAC and switch scanning are not delivered by this adapter. Review remaining unmapped adult requirements and authored support phrases before adding mappings, rather than treating a label as implementation.
- Antigravity: review the workbook examples, instructional/rubric validity (including read-aloud exposure and alternate input), high-school course enrolment and exact objective eligibility. Resolve the PE tutor discrepancy and published coverage gaps with curriculum owners. An authored template, a practice wrapper, an audit record or a registry entry does not make a grade–subject–client cell passed.
- Confirm mounted web and installed iOS/Android anchor journeys, exact curriculum revisions, and retained receipts before adding journey evidence to the ledger. Per-skill learner path/review, native Today Help, and per-studio journey certification are separate follow-up work while those checks are absent.
