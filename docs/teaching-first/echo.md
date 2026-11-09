# Echo teaching studio — batch 1

The speech crosswalk preserves 261 canonical skills and source universe references. Missing references remain unresolved independently of family assignment. Only echo-01 generates models now; other families have `pending_studio` bindings and null specs, not substitute lessons.

The strict AAC board has deterministic message/function/goal engines, named misconception distractors, worked beats, guided meaning choices, a concrete misconception comparison, reteach, and a different transfer task. Unknown topics and avoided demonstration answers fail closed without changing the lesson.

Teaching is unscored. Optional AAC composition, typing and optional spoken rehearsal are separate modes. Participation never records or judges speech. No microphone is opened, no message is sent, and no diagnosis is inferred. Practice drafts stay local.

Web provides keyboard buttons, session-storage cursor resume, captions, static steps, replay/back/next and reduced-motion-aware playback. Native provides accessible tap targets, platform reduced motion and in-process cursor resume. Bridges use existing `trains`, `space` and `dinosaurs` slugs; Use plain removes the bridge. Cross-device resume remains a server responsibility.

## Review boundaries

The board models message meaning for echo-01. It does **not** emulate a personal device's folder navigation, editable page layout, prediction, spelling keyboard or stored-phrase library. Related scenarios describe those actions but do not yet provide their specialized interactions. These rows must not be called curriculum-complete solely because they generate a renderable model. Clinical review, individual device integration and assessment evidence remain outside unscored teaching.

Public exports and native Jest discovery requests are in `~/echo-work/shared-file-requests.md`; shared files were not edited. Studios currently import tutor-owned source modules directly.

Run `ECHO_DUMP=1 pnpm --filter @aivo/lesson-shell exec vitest run tests/domains/echo-dump.test.ts` to write `~/echo-work/echo-scripts-dump.txt` for review.
