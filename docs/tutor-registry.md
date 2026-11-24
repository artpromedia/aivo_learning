# Tutor Shell Registry

The backend-authoritative registry of the 14 tutor shells (+ homework mode): identity anchored to the billing catalog, pedagogy/presentation metadata owned by the lesson-shell engine.

> Date: 2026-07-03 · Branch: `claude/adaptive-lesson-shell-tutors-3ufoab`
> Code: `packages/lesson-shell/src/registry.ts` · Identity: `packages/billing-entitlements/src/tutors.ts`
> Companions: [adaptive-tutor-lesson-shell](./adaptive-tutor-lesson-shell.md) (architecture) · [homework-tutor-flow](./homework-tutor-flow.md) · [adaptive-lesson-api](./adaptive-lesson-api.md) (endpoints)

## One identity list, two layers

Tutor **identity** (key, SKU, display name, primary domain) is owned by `@aivo/billing-entitlements` — `TUTOR_CATALOG` keyed by `TutorKey`. That file's rule stands: *"Do NOT maintain a second tutor list anywhere."* The shell registry does not duplicate identity; it is keyed by the **same** `TutorKey` and layers shell/pedagogy metadata on top. Alignment is enforced by `packages/lesson-shell/tests/engine.test.ts`:

- `TUTOR_SHELLS` covers exactly `ALL_TUTOR_KEYS` (14 tutors, no more, no fewer);
- every shell's `slug` equals its catalog key and its `name` equals `TUTOR_CATALOG[key].displayName`.

Colors/tints mirror the `packages/brand` tutor tokens and the design handoff (`lesson-data.js`).

## `TutorShellDefinition` fields

Defined in `registry.ts` (extends the wire-facing `TutorShellIdentity` from `types.ts`):

| Field | Type | Meaning |
|---|---|---|
| `slug` | `TutorKey \| "homework"` | Canonical key (billing-catalog identity; `"homework"` only for the mode frame) |
| `name`, `emoji`, `subject` | `string` | Display identity (name must match `TUTOR_CATALOG.displayName`) |
| `color`, `tint`, `border` | `string` (hex) | Shell theming tokens (mirror `@aivo/brand`) |
| `promise` | `string` | Learner-facing tutor promise line |
| `purpose` | `string` | Adult/docs-facing one-liner |
| `shell` | `string` | Human shell name ("Math workspace", "Voice room", …) |
| `archetype` | `ShellArchetype` | Machine key for the shell skin (15 values incl. `homework_desk`) |
| `allowedActivityTypes` | `StepKind[]` | Step kinds this tutor's shell may render — composition never exceeds it |
| `defaultLessonStages` | `LessonStage[]` | The six roadmap stages (all tutors use the full six today) |
| `brainUse` | `string` | How the learning brain shapes this tutor's lessons (adult/docs-facing, never rendered to learners) |
| `meterLabel` | `"mastery" \| "feeling" \| "homework"` (optional) | Mastery-meter label override; absent = standard "Skill mastery" |
| `scoringMode` | `"graded" \| "gentle" \| "unscored_reflective"` | How the scoring ladder treats this tutor (see [tutor-session-state-machine](./tutor-session-state-machine.md)) |

Scoring modes in one line: `graded` runs the full ladder; `gentle` never marks a speak attempt wrong (accepted with ½ credit + star); `unscored_reflective` (Muse) accepts every activity answer — reflection replaces scoring.

In every scoring mode a `move` step (the learner-paced movement counter) is participation: any submission is accepted and advances, and it earns no mastery and no star. The tap count is the learner's own report of movement nobody observed, so it is never a motor-skill measurement.

## The 14 tutors

| Slug | Name | Emoji | Subject | Color | Shell archetype | Scoring mode | Meter label |
|---|---|---|---|---|---|---|---|
| `nova` | Nova | 🔢 | Math | `#7C3AED` | `math_workspace` — Math workspace | graded | mastery (default) |
| `sage` | Sage | 📚 | Reading & ELA | `#10B981` | `reading_room` — Reading room | graded | mastery |
| `spark` | Spark | 🔬 | Science | `#F59E0B` | `discovery_lab` — Discovery lab | graded | mastery |
| `chrono` | Chrono | 🏛️ | History | `#6366F1` | `time_machine` — Time machine | graded | mastery |
| `pixel` | Pixel | 💻 | Coding | `#06B6D4` | `code_studio` — Code studio | graded | mastery |
| `echo` | Echo | 🗣️ | Speech | `#EC4899` | `voice_room` — Voice room | **gentle** | mastery |
| `harmony` | Harmony | 💜 | Feelings & SEL | `#8B5CF6` | `calm_corner` — Calm corner | **gentle** | **feeling** ("Feeling stronger") |
| `atlas` | Atlas | 🌍 | Geography | `#14B8A6` | `explorer_deck` — Explorer deck | graded | mastery |
| `cadence` | Cadence | 🎵 | Music | `#D946EF` | `music_studio` — Music studio | graded | mastery |
| `vigor` | Vigor | 🏃 | PE & Health | `#22C55E` | `movement_mat` — Movement mat | **gentle** | mastery |
| `lingua` | Lingua | 🌐 | Languages | `#0EA5E9` | `language_cafe` — Language café | graded | mastery |
| `forge` | Forge | ⚙️ | STEM projects | `#EF4444` | `maker_bench` — Maker bench | **gentle** | mastery |
| `compass` | Compass | 🧭 | Life skills | `#F97316` | `planning_desk` — Planning desk | graded | mastery |
| `muse` | Muse | 🎨 | Creative arts | `#A855F7` | `art_studio` — Art studio | **unscored_reflective** | mastery |

All 14 use the full six-stage roadmap and the core activity set (`welcome, checkin, teach, guided, mcq, speak, order, reflect, exit`).

## Homework is a mode, not a 15th tutor

`HOMEWORK_SHELL` (slug `"homework"`, 🎒 "Homework help", `homework_desk` archetype, teal `#0D9488`, meter label `homework` — "Homework power") is a **shell frame**, deliberately excluded from `TUTOR_SHELLS`. Its activity set starts with `intake` instead of `welcome`. Subject detection routes the learner into the *subject tutor's* shell in homework mode: `detectHomeworkTutor()` resolves an explicit chip via `HOMEWORK_SUBJECT_TO_TUTOR` (14 chip keys → tutors, e.g. `math→nova`, `writing→sage`, `"social studies"→chrono`, `other→compass`), then falls back to an ordered keyword-regex scan over free text (8 patterns), then to Compass (planning support) — confidence reported as `"chip" | "keyword" | "fallback"`. In homework mode, prepare presents the homework-desk frame with the *subject tutor's* name/emoji/subject, and scoring uses the homework shell's `graded` mode. Full flow and guardrails: [homework-tutor-flow](./homework-tutor-flow.md).

Enforced by tests: `engine.test.ts` "homework is a mode, not a 15th tutor" (`getTutorShell("homework")` returns the frame; `TUTOR_SHELLS` has no `homework` key) and "detects homework subjects deterministically".

## Registry API

Backend-authoritative — the client renders whatever the registry returns, never a local list:

| Endpoint | Backend | Response |
|---|---|---|
| `GET /api/learning/lesson-shell/tutors` | learning-svc (`src/routes/lesson-shell.ts`, operationId `listLessonShellTutors`) | `{ tutors: TutorShellDefinition[14], homework: TutorShellDefinition }` |
| `GET /api/lesson-shell/tutors` | apps/web in-process mirror (`src/app/api/lesson-shell/tutors/route.ts`, auth `learn:participate`) | same payload inside the web `{status:"success", data}` envelope |

Both call the same `listTutorShells()` / `HOMEWORK_SHELL` exports. The learning-svc integration test (`services/learning-svc/tests/lesson-shell.test.ts`) asserts 14 tutors + the homework frame.

Helper lookups: `getTutorShell(slug)` (returns `HOMEWORK_SHELL` for `"homework"`, `null` for unknown slugs — prepare turns unknown slugs into a 404, never a fallback chat) and `listTutorShells()` (catalog order via `ALL_TUTOR_KEYS`).

Note: entitlement filtering is **not** the registry's job — the registry describes all 14 shells; which tutors a learner may open is decided server-side at prepare time ([tutor-entitlement-usage](./tutor-entitlement-usage.md)).
