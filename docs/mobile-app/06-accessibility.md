# Accessibility

## Switch access — two pathways, deliberately

AIVO ships its own single-switch scanner: a highlight auto-advances through
registered targets and an on-screen bar activates whichever it has landed on.
The scan interval comes from the canonical `@aivo/accessibility-contract`
(learner-tunable, clamped, synced across devices), not a hardcoded constant.

That scanner used to be the **only** way in. `ScanTarget` wrapped its children
in a bare `View`, and the keyboard listener was `Platform.OS === "web"` only.
iOS Switch Control and Android Switch Access drive the **accessibility tree**,
not key events — so a learner who already had Switch Control configured, with
their own switch mapping and their own timings, could only navigate whatever
the child element happened to expose.

Every scan target is now a real accessibility element:

```
accessible                      // only when the control can actually be operated
accessibilityRole="button"
accessibilityLabel={label}
accessibilityState={{ selected }}
onAccessibilityTap                // Switch Control / Switch Access / VoiceOver
accessibilityActions={[{ name: "activate" }]}
onAccessibilityAction
```

Both pathways reach the same handler. A disabled target leaves **both** — a
switch user must never burn a scan pass, or a platform focus step, on a control
that would no-op.

| Technology | Covered by |
| --- | --- |
| iOS Switch Control | platform accessibility elements + activate action |
| Android Switch Access | same |
| VoiceOver / TalkBack | same, plus labels/roles/state throughout |
| Web / tablet-browser keyboard | the web key listener (Space/Enter = select, Tab/→ = next) |
| Native external keyboard | **not covered** — RN does not deliver hardware key events to views without a native module. Switch users on native are served by the platform pathway above. |

Known limitation: **scan order follows mount order**, not visual order.
Correct for today's single-column learner screens; a reading-order pass is
needed before any multi-column learner layout ships.

## Learner accessibility profile

`learnerProfile` applies the approved profile to text size, reading demand,
choice count, response mode, motion, audio, visual supports, session duration,
break policy, prompt hierarchy, AAC and scanning. Support level 1–5 and
audio-first are learner-adjustable from the header sheet.

Response mode is never used to infer cognitive ability.

## Throughout the app

- Visible labels on every tab; `accessibilityRole="tab"` with
  `accessibilityState.selected`; 48dp minimum targets (56dp for learner tabs);
  nav labels never below 11sp.
- Badge counts live in the control's **accessible name** ("Messages, 3 new");
  the pip is hidden from assistive tech so it is not announced twice.
- State changes that swap content are announced (`AccessibilityInfo
  .announceForAccessibility`), and skeletons are hidden from assistive tech.
- Status is never carried by colour alone — every state in the kit pairs colour
  with an icon and text.
- The scan highlight is a 3px ring plus a background wash, not a colour shift.
- RTL: `I18nManager` mirroring, and directional icons (chevrons, send) mirror
  about the viewBox centre. Symbolic icons deliberately do not.
