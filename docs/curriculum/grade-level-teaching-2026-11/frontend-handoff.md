# Frontend Handoff — Lesson UI States, Accessibility, K-Supports & Trust Boundaries

> **Target Owners**: Web (`apps/web`), iOS, and Android client teams.
> **Contract Source**: `@aivo/lesson-shell/client` (`projectLessonForClient`) + `docs/curriculum/grade-level-teaching-2026-11/k-supports-classification.json` + `services/learning-svc/src/services/concepts/science-ecosystems-bundle.ts`.

---

## 1. Strict Client/Server Trust Boundary

Clients **MUST** render strictly from the server-projected wire payload (`projectLessonForClient`). The following fields are held **server-side only** and must NEVER be requested, cached, bundled, or inferred on clients:
- Answer keys (`choices[].correct`, `scene.answerRule`, `answerKeyOrRubric`, `scoringGuide.requiredMatterCycleEdges/requiredEnergyFlowEdges`)
- Misconception lookup tables (`choices[].misconception`, `responseMisconceptions`, `prohibitedMisconceptionEdges`)
- Future reserve items (`reserve.recheck`, `reserve.delayed`, unserved `freshChecks`, `delayedReviewForms`)
- Internal rubric scoring keys and exposure ledgers (`scoringExclusions`, `disclosureTokens`)
- Learner IEP notes, free-text disability information, and raw private reflections (never emit into generic client telemetry or analytics)

---

## 2. Screen & Interaction States for Every Lesson Sequence

| Lesson Stage | Model State & Visible Content | Learner Action | Next-Step Label | Evidence Role Badge (Learner-Safe) |
| --- | --- | --- | --- | --- |
| `ready` (`entry_check`) | Single short warm-up prompt (`prompt` / `simplePrompt`); optional read-aloud (`readAloud`) | Select one comfort/entry option or skip without penalty | `"See how it works"` | Warm-up (unscored) |
| `learn` (`teaching`) | Concrete worked model (`chunks`, `vocab`, `visual` + mandatory `altDescription` / `caption`, optional `readAloud`) | Step through chunks, predict or inspect representation | `"Try one together"` | Model (unscored) |
| `guided` (`practice`) | Guided turn with fresh stimulus, `simplePrompt` toggle, and answer-neutral `hints[]` | Submit selection/input; on misconception, server returns `revealHint` + optional `misconceptionReteach` branch | `"Check my try"` → `"Try a new one together"` (on reteach) → `"Continue"` | Guided practice |
| `show` (`independent_check` / `transfer`) | Fresh unexposed stimulus; solution-giving hints faded; authorized access supports preserved | Submit independent choice, scene action, or constructed model | `"Submit answer"` → `"See feedback"` | Independent check / Fresh transfer (or `"Practice only — review pending"` when `reviewStatus === "draft_pending_review"`) |
| `recheck` (post-help return) | Server-injected reserve form (`~recheck`) using a distinct stimulus after reteach or answer-supplying aid | Complete fresh check without worked-example exposure | `"Try fresh check"` | Fresh recheck |
| `reflect` (`reflection`) | Untimed private reflection prompt; multiple choices valid | Pick reflection or skip | `"Finish session"` | Reflection (unscored) |

### Evidence Role Labels Displayed in Authorized Educator/Parent Views (Never Deficit Labels on Learner Screens)
- `scored_independent_check` → `"Independent check"` (or `"Practice only (pending educator review)"` while unreviewed)
- `guided_practice` / `assisted` → `"Guided / assisted practice"`
- `rubric_artifact_or_model` → `"Constructed model / artifact (rubric review)"`
- `adult_observation_4_state` (Pre-K) → `"Adult observation: independent | prompted | partner-assisted | not observed"`
- `private_reflection_or_practice` → `"Private practice / reflection (not scored)"`
- `slp_communication_practice` → `"Communication practice (separate from SLP speech sample)"`

---

## 3. Authentic Failure, Pause, and Unavailable-Support Screen Copy

Never fall back to raw HTTP codes, blank cards, or generic error strings. Render calm, age-respectful, action-oriented copy:

| Condition | Learner-Facing Heading | Learner-Facing Body Copy | Primary Action | Secondary Action |
| --- | --- | --- | --- | --- |
| **Session paused / sensory break** | `"Take a breather"` | `"Your progress is saved right here. Resume whenever you feel ready—there is no countdown."` | `"Resume where I left off"` | `"Return to Today"` |
| **Audio read-aloud unavailable** | `"Audio could not play right now"` | `"You can keep going with on-screen text and captions, retry the audio button, or switch to a reading-friendly view. This will not count against your work."` | `"Retry audio"` | `"Continue with text & captions"` |
| **Drawing / canvas / pen / drag unavailable** | `"Use the keyboard or statement builder"` | `"You can build the exact same answer using the keyboard table or structured statement tiles—no dragging or stylus needed."` | `"Switch to keyboard editor"` | `"Switch to AAC statement tiles"` |
| **AAC / switch input interrupted** | `"Input paused — nothing lost"` | `"Your partial work is saved. Reconnect your switch or AAC board, or ask an adult helper to switch input modes without losing your turn."` | `"Retry input"` | `"Save and pause"` |
| **Offline / network retry** | `"Waiting to reconnect"` | `"Your answer is safely queued on this device. We will sync it automatically as soon as the connection returns."` | `"Retry now"` | `"Keep paused safely"` |
| **Content pending review / feature gate off** | `"Practice mode"` | `"You can explore and practice this activity right now. It saves as practice while educators finish reviewing the scoring guide."` | `"Start practice"` | `"Back to Today"` |

---

## 4. Accessible Model Construction UI (`bundle.science.ecosystems.matter-energy` — `ec-model-pond-transfer`)

To support full NGSS MS-LS2-3 claims without excluding learners with motor, vision, or speech differences, clients MUST offer all 3 construct-equivalent input modes from `modelConstructionTasks[0].accessibleModes`:
1. **`graphic_node_link_canvas`** (`requiresPointerDrag: true`): Interactive pond boundary ring + blue closed-loop matter arrows + amber one-way energy arrows + duckweed shade toggle.
2. **`keyboard_relationship_editor`** (`requiresPointerDrag: false`): Full Tab/Enter boundary checklist + structured `(Source → Relationship Type → Target)` table rows + screen-reader full-statement announcements + duckweed revision note.
3. **`aac_structured_statement_builder`** (`requiresPointerDrag: false`): Switch/AAC tile slots assembling `[Component] transfers [matter (atoms) / energy] to [Component] [inside pond boundary / leaving pond as heat]` + duckweed impact tile.

All three modes submit the **identical relational graph JSON** to the server so `ecosystem_model_rubric_v1` evaluates the exact same scientific construct across modalities.

---

## 5. Kindergarten Support Controls (1,689 Strings → 9 Bounded Canonical Controls)

All 1,689 distinct Kindergarten support strings across 48 packs from `docs/curriculum/k12-7/k-unimplemented-supports.md` are classified in [`k-supports-classification.json`](./k-supports-classification.json) (`0` currently implemented in K client; `1,689` awaiting client/adult wiring). Frontend teams should implement the **5 client/audio canonical controls** (772 strings total) and render the remaining **4 server/adult/realia buckets** (917 strings) cleanly outside ad-hoc child widgets:

| Canonical Control (`canonicalControlKey`) | Delivery Target | Count | Default Construct Impact | Frontend / Runtime Behavior |
| --- | --- | ---: | --- | --- |
| `visual_zoom_contrast_or_layout_cue` | `client_ui_control` | 336 | `preserve_construct` | Zoomable media/map viewport, large-print/high-contrast toggle, line-focus mask, highlight pulse, or reduced clutter (never reveals keyed answers). |
| `pacing_break_and_routine_cue` | `client_ui_control` | 130 | `preserve_construct` | Untimed chunked cards, visual turn/finished routine indicator, and pause/break control with durable resume. |
| `aac_switch_or_gaze_response` | `client_ui_control` | 61 | `preserve_construct` | Keyboard, switch-scanning, gaze-target, AAC symbol board, or yes/no card input preserving identical item semantics (`requiresPointerDrag: false`). |
| `worked_example_or_model_replay` | `client_ui_control` | 22 | `change_evidence_when_decoding_or_target` | Model replay / worked-example toggle; opening during an independent check marks item exposed and routes to a fresh reserve form. |
| `read_aloud_or_audio_playback` | `audio_read_aloud_control` | 223 | `change_evidence_when_decoding_or_target` | Repeatable TTS / prerecorded audio button honoring `step.readAloudScope` (`directions_only` preserves construct; target-word TTS records `markItemAudioExposed`). |
| `verbal_or_symbolic_scaffold_prompt` | `instructional_direction` | 594 | `preserve_construct` | Answer-neutral cue, glossary/word-bank reminder, or strategy prompt stripped of answer keys on checks. |
| `scoring_tolerance_or_credit_rule` | `instructional_direction` | 63 | `alternate_measurement_needed` | Server-side scoring accommodation or rubric tolerance rule (approximation accepted, untimed, partial credit, or observational record). |
| `physical_tactile_or_classroom_material` | `physical_tactile_material` | 176 | `preserve_construct` | Off-screen manipulative / sensory realia checklist in the adult prep card paired with an equivalent on-screen accessible alternative. |
| `adult_guided_facilitation_or_scribe` | `adult_facilitation_action` | 84 | `change_evidence_when_decoding_or_target` | Adult-facing facilitation card (outside learner DOM) distinguishing adult model, adult scribe, and prompted observation. |

- **Totals verified**: `336 + 130 + 61 + 22 = 549` (`client_ui_control`), `223` (`audio_read_aloud_control`), `594 + 63 = 657` (`instructional_direction`), `176` (`physical_tactile_material`), `84` (`adult_facilitation_action`) = **`1,689`** exact strings.

