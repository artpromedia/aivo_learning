# P1b skill gaps

- The synthetic gallery covers all 26 schemas for presentation review; it does
  not establish learning-skill coverage or replace graph-authored exemplars.
- New task-support families NOVA-WP, LANG-SENT and LANG-TENSE require continued
  authoring and scorer review across all four registers.
- Confirm production TTS/audio availability by schema and target language;
  allowlist eligibility alone never guarantees audio.
- Switch, eye-gaze, partner, voice, handwriting and camera pathways depend on
  existing renderer/device support. This implementation does not claim a
  missing input mode was added.
- The mobile `TutorStage` call site remains out of scope. Its default register
  and presentation mode are safe fallbacks until the proposed wiring is
  approved.
- Pre-Symbolic content is served through its separate production route; the
  standard domain panel's PRE_SYMBOLIC flag is not a route replacement.
- Native NOVA-WP, LANG-SENT and LANG-TENSE components already exist; P1b adds
  presentation context around them rather than introducing new schemas.
