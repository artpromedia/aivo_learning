# 09 · Accessibility (WCAG 2.2 AA + native)

- Deep-link resolution: focus lands on the destination's heading (or recovery heading); transition announced (accessibilityLiveRegion/UIAccessibility post).
- All flows keyboard + switch operable: score grid Enter/↓ traversal; question reorder = focus + ▲▼ buttons (drag is enhancement); sheets trap focus, ESC/back keeps drafts.
- Dynamic type to 200%: cards reflow, grade grid falls back to card list; no truncation of amounts/scores.
- Non-color status everywhere: chips = icon+text; dirty/saved/invalid have distinct glyphs.
- Touch ≥44px (learner surfaces ≥48px); tablet + landscape layouts specified per board.
- Validation: field-level aria-invalid equivalents + top summary with anchors; announced politely.
- Loading/success announced once; progress not looped.
- Reduced motion: skeletons static, celebrations → badge, functioning-level motion budgets on learner surfaces.
- Screen-reader names: rows read "Maya H., score 9 of 10, edited, not saved" — state in the name, not adjacent.
