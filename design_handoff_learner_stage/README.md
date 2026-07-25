# AIVO Learner Stage + Lesson Shell — Engineering Handoff

Design package for the adaptive Learner Stage (activity primitives) and the six-stage Lesson Shell (lesson lifecycle), K–12 across all 14 tutors. Built against the AIVO Learning Design System and audited against `artpromedia/aivo-learning-enterprise-ready` (lesson-shell registry, templates, content-pack seeds).

## Open the designs

Everything in `designs/` runs in a browser as-is (no build). Files cross-link.

| File | Surface | Status |
|---|---|---|
| `designs/AivoLessonShell.dc.html` | **Six-stage lesson shell** — 14 tutor rooms + homework desk, registry-true | Full e2e playable, all 14 lessons |
| `designs/AivoLearnerStage.dc.html` | Hero Stage prototype — "3+2" scene, drag+snap, ink layer, read-aloud, scaffolds, celebration, 3 theme packs (Space/Ocean/Dinos) | Full e2e playable |
| `designs/AivoStageAllTutors.dc.html` | Topic Stage — 31 K–5 scenes across 14 tutors (tap-only primitives) | Full e2e playable |
| `designs/AivoStageCurriculum.dc.html` | K–12 coverage matrix (14 subjects × 3 bands) + 6 flagship specialized interfaces (balance algebra, coordinate plane, function grapher, fraction line, angle tool, evidence highlighter) + 25 operable design specs | Playable + operable specs |

## Repo mapping

| Design | Implements against |
|---|---|
| Lesson shell chrome, rooms, scoring modes, meter labels, homework intake | `packages/lesson-shell/src/registry.ts` (colors/promises/archetypes copied verbatim), `src/templates/*`, `apps/web /learner/stage/[tutorId]` |
| Six-stage roadmap + step kinds | `LESSON_STAGES` + `StepKind` in `packages/lesson-shell/src/types.ts` (welcome/intake, checkin, teach, guided, mcq, speak, order, reflect, exit) |
| "I'm stuck" ladder, no-hint-penalty on show steps, pause/7-day resume, session summary | `src/score.ts`, `src/machine.ts`, `src/summary.ts` |
| Stage activity primitives | new step-kind candidates for `content-pack` activities (see SPECS.md §1) |
| Adaptation hooks (band registers, motion budget, gentle modes) | `brain-svc` tutor-adaptation profile; render flags only — never labels |

## Color reconciliation (decision needed)

Two palettes exist. The **lesson shell** follows the repo registry (authoritative for product): Chrono `#6366F1`, Pixel `#06B6D4`, Harmony `#8B5CF6`, Atlas `#14B8A6`, Vigor `#22C55E`, Forge `#EF4444`, Compass `#F97316`. The **Stage files** predate the audit and use the marketing-guide palette (Chrono `#EA580C`, Pixel `#6366F1`, Forge `#64748B`, Compass `#B45309`, …). Recommend: registry tokens everywhere; treat Stage colors as world/theme art, not tutor identity.

## Non-negotiables carried through every design

- WCAG 2.2 AA; focus rings on every interactive element; never color-only meaning
- Full tap-tap alternative to dragging; everything keyboard operable; switch-scanning friendly targets (≥ 44 px, learner surfaces ≥ 64 px)
- Captions for all tutor audio (CC line in Echo's card); read-aloud with word highlighting
- No red X, no buzzers, no timers, no streaks; incorrect = scene softens + scaffold + work stays on the board
- `prefers-reduced-motion` honored everywhere (bob/burst/eq animations gate off)
- Gentle scoring modes never mark wrong (Echo, Harmony, Vigor, Forge); Muse is unscored-reflective

## Contents

- `SPECS.md` — primitive inventory, SceneSpec example, motion + sound maps, scoring contract
- `CLAUDE-CODE-PROMPT.md` — paste-ready kickoff prompt for implementation
- `designs/` — the four self-contained design files + assets + tokens

## Known gaps / next steps

1. Speech recording is simulated (2.2–2.6 s timer + waveform); wire real capture + consent flow.
2. The 25 curriculum spec interfaces are operable single-loop mocks; production versions belong in `content-pack` as authored activities.
3. Ink handwriting recognition ("Nova reads it") is design intent only.
4. Mobile (Expo) shell port not designed — repo notes it stays on the legacy beat runner.
5. Functioning-level variants (5 levels incl. pre-symbolic) not yet designed; motion budget hooks are in place.
