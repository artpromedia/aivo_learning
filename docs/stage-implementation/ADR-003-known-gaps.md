# ADR-003 — Known gaps: speech capture, ink recognition, mobile, functioning levels

**Status:** Accepted (records deliberate v1 boundaries)

## Decisions

1. **Real speech capture ships behind a feature flag.** The designed speak
   experience (model line → recording with waveform → warm acceptance) ships
   with the *simulated* recording (2.2–2.6 s timer + waveform) as the
   default. Wiring real microphone capture is gated on a consent flow that
   is still TBD (COPPA/FERPA posture, guardian consent surface). The flag
   (`stage_real_speech_capture`) exists from Session 0 so the renderer has
   one switch; the tap-to-continue fallback ("I said it — tap counts too")
   is permanent and never removed, regardless of the flag.

2. **Ink handwriting recognition is an interface stub.** "Nova reads it" is
   design intent only. The engine defines an `InkAssessor` interface:
   strokes (normalized point arrays) plus a rendered PNG in,
   `{ value, confidence }` out. v1 ships a stub that never resolves a value
   (confidence 0), so the coach warmly asks the learner to also tap the
   number pad — the designed fallback. Model choice (on-device vs service)
   is deferred; nothing may block on the assessor.

3. **Mobile/Expo Stage: core port shipped, edges deferred.** (Amended —
   originally "out of scope".) The Expo app now runs the real Stage for
   `manipulate` scenes (`StageSceneNative`, driven by the same pure scene
   engine as web: both dialects, tap-tap primary + drag, zones, theme
   worlds, number pad, scaffold, help ladder, phases), plus native rhythm
   pads and the code grid. The six deterministic band interfaces are now
   native as well. Still web-only: the full-stage ink layer (native ink
   scenes fall back to the unscored acknowledge card) and sound cues (no
   native audio dependency — the lights carry the beat, per the
   every-cue-optional contract).

4. **Functioning-level variants are not yet designed.** The five
   functioning levels (incl. pre-symbolic) have no Stage designs yet. The
   motion-budget and register hooks (band register, bob/celebration gating,
   particle caps) are in place in `@aivo/stage-engine` so variants can be
   expressed as render flags later — flags only, never learner-facing
   labels, levels, or diagnoses (matching the `RenderProfile` posture in
   `@aivo/lesson-shell`).

## P1b domain-surface update

Domain-task panels now expose STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL and
PRE_SYMBOLIC presentation variants; `safe_unknown` falls back to SUPPORTED.
This closes the domain-panel presentation gap only, not the broader Stage
variant gap or the separate Pre-Symbolic production route. Mobile
`TutorStage` context wiring remains proposed in
`docs/subject-screens/P1b/proposed-diffs.md`.
