# 06 — Accessibility: keyboard, TalkBack, large text, reduced motion, focus order

Applies to every board. Existing rules kept: status = glyph + words; `focus-visible` ring 3px with offset; ≥44px web / ≥48dp native targets; dialogs trap focus and return it to the opener.

## Notifications

**Web keyboard.** Tab order: heading → filter tablist (Left/Right moves, Enter selects; the URL updates) → learner chip → rows in order: open link → mark-read button → Try again (if present). Enter on the link navigates; Enter/Space on the button marks read, then focus moves to the row's link (the button unmounts). The stale banner is `role="status"`. Retry lines are `role="status"` (polite). Nothing steals focus on data refresh.
**Web screen reader.** Link name "Open: {title}" (destination kind read from the visible "{destLabel} ›" text, not from the icon). Button name "Mark as read: {title}". Informational rows expose "Notice" as text. Unread dot has `aria-label="Unread"`.
**Android TalkBack.** Row Pressable: `accessibilityRole="button"`, label = "{Unread, }{title}, {time}", hint "Opens the update" (destination rows only). Mark-read Pressable: label "Mark as read", `accessibilityState.busy` while writing; announce "Marked as read" / "Couldn't mark as read" (existing). Opening announces "Opening…" then the destination header (`accessibilityRole="header"`). Context strip is a live region announced once on arrival.
**Large text (fontScale 2.0 / browser 200%).** Rows wrap to two lines; the trailing controls stack under the text below 360dp; no truncation of the title (numberOfLines ≥ 3); min row height grows, never clips. Banner text wraps.
**Reduced motion.** No slide/pop on row state changes; the unread dot fades only with `motion-safe`.

## Invitations

**Focus order (web).** Language control → card heading (`h1`, focus target on route change) → permissions list → email box (read-only) → Accept → Decline → trust line. Terminal states: heading (`role="alert"`, `aria-live="polite"` as shipped) → primary recovery → secondary → "Return to sign in". Wrong-account: heading → Switch account.
**TalkBack (Android).** `InviteGate` states set `accessibilityRole="header"` on titles; probing uses `accessibilityLiveRegion="polite"`; mismatch banner polite; accepted state assertive (as shipped); Accept disabled state announced ("Accept invitation, dimmed") while mismatch shows. The universal back is always the last focusable in the card.
**Large text.** Cards scroll; CTAs keep 54dp height and wrap labels; masked email may wrap.
**Reduced motion.** `animate-pop-in` / `animate-floaty` only `motion-safe`.

## Web Focus

**Guard card.** `role="dialog"`, `aria-modal`, labelled by heading, described by body; focus → heading (`tabIndex=-1`) then Keep going; Tab contained; Escape = Keep going (leaving is never the accidental default); focus returns to the opener on close. Strict mode: the "Ask a grown-up to unlock" result line is `role="status"` polite. All buttons ≥48px; text ≥15px.
**Chip.** Button with `aria-haspopup="dialog"`, `aria-expanded`; the `sr-only` live region stays mounted in every state so a change is announced (existing). New states `reconnecting` and `completed` join `FOCUS_STATE_LABEL_KEYS` so the announcement text exists.
**Details sheet.** Focus trap; Close is last; Emergency help inside the trap (existing).
**Parent release dialog.** Confirm first in DOM, Cancel second; Escape cancels; the "Released by you · time" line is `role="status"`.
**Large text.** State cards wrap; chip drops the minutes on narrow widths (existing `sm:` rule) but keeps the state word.
**Reduced motion.** `motion-safe:animate-pop-in` only; no pulsing on the reconnecting chip (use a static glyph ◌).

## Android journeys (cross-cutting)

- Every screen title `accessibilityRole="header"`; DataState loading announces "Loading" once; errors `accessibilityRole="alert"`.
- Care team invite form: labels via `accessibilityLabel`; role and scope choices are `accessibilityRole="checkbox"/"radio"` with state; send button `accessibilityState.busy`; success/failed lines polite.
- Baseline handoff: the "Hand off to {learner}" CTA announces the learner name; PinGate unchanged (`auth-pin-screen`); the resume line "picking up where you left off" is a polite live region.
- Session review: mastery bar has `accessibilityRole="progressbar"` with value (existing); Back is the first focusable.
- Classroom sync: freshness is text ("● Fresh", "◐ Stale", "○ Never"); per-item result rows read "{item}, {result}, {reason}"; Sync now `busy` while running; results list announces its count on completion.
- Large text: chips wrap (`flexWrap`), no `numberOfLines={1}` on primary content; min heights, not fixed heights.
- Reduced motion: honour `AccessibilityInfo.isReduceMotionEnabled` — no `LayoutAnimation` on list changes.
