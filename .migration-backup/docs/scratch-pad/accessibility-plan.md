# Scratch Pad Accessibility Plan

Principle: **every canvas capability has a non-canvas equivalent.** The mode
registry enforces it structurally — a mode with zero
`accessibilityAlternatives` fails `validateModeRegistry()` and the unit
suite.

## Input methods

| Input | Support |
|---|---|
| Finger touch | Pointer Events (web) / responder system (native); ≥44px targets, 56px for K-2 or larger-target profiles |
| Stylus / Apple Pencil / S Pen / Chromebook stylus | `pointerType: "pen"` with pressure + tilt capture; pressure-aware stroke width |
| Mouse / trackpad | same pointer pipeline |
| Palm rejection | touch contacts ignored for 1s after any pen contact (`ScratchPadCanvas.handlePointerDown`) |
| Keyboard | full toolbar operability, Ctrl/Cmd+Z / Shift+Z / Y undo-redo, arrow-key label movement, "Type instead" text entry counted as equivalent work |
| Switch / partner-assisted | mobile tools are `ScanTarget`s in the existing SwitchScan system; typed/tap alternatives serve partner-assisted entry |
| AAC / speech | `aac_response` and `speech_to_text` registered as mode alternatives; typed-text blocks carry the response |
| Eye gaze | `eye_gaze_selection` alternative on placement modes (tap-to-place targets are large discrete buttons) |
| Photo upload | `photo_upload` alternative registered for paper-based work with adult help |

## Non-canvas alternatives (per registry)

- `keyboard_text` — typed text block, first-class recognition path
  (deterministic, 0.98 confidence — *better* than ink).
- `drag_and_drop` / `tap_to_place` — label bank chips place structured
  `placed_label` objects; keyboard placement (Enter places at center, arrows
  move); recognition compares `targetId` deterministically.
- `multiple_choice_confirm` — recognition uncertainty routes to
  confirmation, never to a wrong mark.
- `switch_scanning`, `eye_gaze_selection`, `aac_response`,
  `partner_assisted`, `photo_upload` — declared per mode; every one of the
  19 modes ships at least one.

## Screen readers and announcements

- Canvas is `role="img"` with a live label from `describeSnapshot()`
  (counts, never content: "Scratch pad with 3 strokes, 2 labels").
- `aria-live="polite"` regions announce autosave state, label placement,
  typed-save, and canvas summaries.
- Clear is a two-step `role="alertdialog"` confirmation — a stray tap can
  never destroy work.
- Toolbar buttons carry `aria-pressed`, visible focus rings, and tooltips.

## Visual and motor adaptations (`resolveAdaptation`)

Canvas scale, line spacing, guide thickness, glyph scale, grid size, stroke
width, high contrast, reduced motion (no transitions, no trace animations),
left-handed layout (toolbar mirrored), palm rejection, touch-target size,
reduced toolbars (essential tools only), guide levels
(model_and_trace → trace → dotted → start_dot_only → freeform) with start
dots and direction arrows, step-by-step mode, audio/visual instructions,
simplified prompts, break reminders, extended time (no hard caps), undo/redo,
autosave, and assisted mode. Subscription plan is never an input.

## Handwriting practice (K–5)

Trace path + ghost glyph + start dot + direction arrows; repetitions with
"try again" encouragement (never shaming); guide-fading ladder steps down on
success and back up on struggle (`nextGuideLevel`); model animation is
suppressed under reduced motion. Glyph sets are locale-aware
(`glyphSetForLocale`): Latin with es/fr/de/pt diacritics, Arabic (RTL),
Devanagari, hanzi/kana/hangul starters — Latin is never assumed.

## RTL and i18n

All 10 locales translated (101 keys each); Arabic renders RTL end-to-end
(`dir` attribute from the adaptation, `isRTL` locale contract, RTL glyph
picker). No color-only meaning (bands have text labels), no flashing
content, templates are high-contrast safe with color-independent guides
(registry-enforced).
