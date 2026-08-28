# Accessibility — WCAG 2.2 AA
- Keyboard: full operation; drag (pacing, plan calendar) always has ↑↓/Move-button equivalents; roving tabindex in grids; Esc closes panels.
- Focus: 3px focus-visible ring, 2px offset, component accent; visible on dark rail too.
- Screen readers: parse pipeline + assistant state in aria-live=polite (existing IntakeModal pattern); question cards are labeled groups; chips are text, not color (dot+text everywhere); receipts role=status.
- Targets ≥44×44 (parent surfaces 44–48); switch-scanning: linear order, no hover-only actions; voice/AAC: visible text labels match accessible names.
- Reduced motion: honor prefers-reduced-motion + in-app toggle; no motion required to understand state.
- High contrast + 200% text: layouts reflow (workbench panes stack); no truncation of state text.
- Plain-language error recovery: every failure names what happened + one next step; neurodiversity-conscious density: one decision per card, progressive disclosure (why-this popovers, collapsed resolved questions).
