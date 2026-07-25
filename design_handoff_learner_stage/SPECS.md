# SPECS — Learner Stage primitives, motion & sound

## 1. Primitive inventory (proven in the designs)

| Primitive | States designed | Proven in | Repo target |
|---|---|---|---|
| Manipulative (drag + tap-tap) | resting/bob, grabbed (scale 1.14 + shadow), dragging, snap-settle, counted (badge pop), return-home | AivoLearnerStage | new step kind `manipulate` |
| Drop zone / container | empty (dashed + ghost numeral), eligible (accent ring, scale 1.12), filled, complete | AivoLearnerStage | ditto |
| Prompt card + read-aloud | idle, word-by-word highlight (320 ms/word), skill eyebrow | all four files | shell header |
| Ink layer | off, pen (2 colors), eraser, undo, stylus auto-enter, answer box | AivoLearnerStage | scratch-pad pkg |
| Number pad + check | idle, disabled-until-answer, checking | AivoLearnerStage | `mcq`/numeric |
| Scaffolds (ten-frame) | hidden, arrive (scaleIn 500 ms), fill-by-progress | AivoLearnerStage | support ladder |
| Tutor presence (Cloud Coach) | idle float, speech bubble (aria-live), help ladder nudge→strategy→show-me | all | shell coach |
| Feedback | correct: theme-native burst 2–3 s skippable; incorrect: scene dim 0.28 + soft chime, work preserved | all | `score.ts` UX |
| Sort/sequence/bins (tap-tap) | select, eligible, wrong-wiggle (400 ms), settle, stack | AivoStageAllTutors (31 scenes) | `order` |
| Code grid / debug | plan chips, removable step, run stepping 420 ms, bug framing | AllTutors + Curriculum | `pixel` shells |
| Rhythm pads / speech card / feelings + breathing / counter / canvas | per-scene | AivoStageAllTutors | subject shells |
| Balance algebra, coordinate plane, function grapher, fraction line, angle tool, evidence highlighter | full interaction loops | AivoStageCurriculum | 6–8 / 9–12 activities |
| 25 band interfaces (sliders/timeline/notation/GIS/circuit/truss/budget/…) | operable single loop + steps + a11y notes | AivoStageCurriculum specs | content-pack authoring |

## 2. SceneSpec (agent-authored scene, example)

```json
{
  "sceneId": "add-within-5-space-01",
  "tutor": "nova", "band": "k5", "theme": "space",
  "skill": "K.OA.A.2", "prompt": "3 astronauts are on the Moon…",
  "primitive": "manipulate",
  "manipulatives": [{ "sprite": "astronaut", "group": "a", "count": 3 }, { "sprite": "astronaut", "group": "b", "count": 2 }],
  "container": { "art": "cargo-bay", "slots": 5 },
  "answer": { "kind": "choice", "options": [4, 5, 6], "correct": 5 },
  "scaffolds": ["ten-frame", "count-on"],
  "celebration": "stars"
}
```
Theme pack = token set: world gradient, sprite family, container art, ink colors, particle set, progress metaphor, sound palette. Same SceneSpec renders in all three packs (proven in AivoLearnerStage).

## 3. Motion map

| Moment | Duration / easing |
|---|---|
| Snap settle / return home | 400 ms `cubic-bezier(0,0,.2,1)` |
| Grab lift | 200 ms ease, scale 1.14 |
| Badge pop | 350 ms ease, overshoot 1.35 |
| Card/scaffold arrive | 300–500 ms scaleIn (.86→1, +10 px rise) |
| Wrong wiggle | 400 ms ±7 px, never red |
| Scene dim (incorrect) | 600 ms in, auto-release 1.6 s |
| Celebration burst | particles 1.1–1.9 s, ≤26 (band 9–12: ≤10); overlay skippable |
| Theme crossfade | 700 ms opacity |
| Idle bob / coach float | 3.4–4 s loop; off for `prefers-reduced-motion` and 9–12 register |
| Breathing circle | 3.6 s per phase, 3 cycles |
| Robot step / beat step | 420 ms / 520 ms |

## 4. Sound cue map (WebAudio, all optional — full UX works muted)

| Cue | Synth |
|---|---|
| pick | triangle 392 Hz, 120 ms |
| snap | sine 523→659 Hz two-note, 100/120 ms |
| count n | sine 440·1.122ⁿ, 200 ms (rising per item) |
| tap/key | triangle 600 Hz, 50 ms |
| read-aloud tick | sine 1150 Hz, 40 ms/word |
| soft (incorrect) | sine 330→294 Hz, 300/350 ms — falling, gentle |
| scaffold chime | sine 880→1109 Hz |
| win | arpeggio 523/659/784/1047, 110 ms apart |
| pads | 196/330/660 Hz; chords C/F/G/Am triads (roots 262/349/392/440) |

## 5. Scoring + register contract

- Modes per registry: graded / gentle / unscored_reflective. Gentle: wrong answers accepted with warm reframe + auto-hint; never marked. Unscored: every answer advances; reflection replaces scoring.
- Show-what-you-know steps: `isCheck: true`, `noHintPenalty` — ladder stays available, badge says so.
- Band registers: K–5 concrete worlds/64 px targets/full celebration; 6–8 structured tools; 9–12 studio dark, coach 58 px no-bob, quiet win copy.
- Meters: "Mastery" default; Harmony "Feeling stronger"; homework "Homework power". Meter is fill-only — it never decreases on a miss.
