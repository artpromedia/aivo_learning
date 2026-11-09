# 07 · Component specs (mobile-ui, AIVO DS tokens)

- **RecoveryCard** — icon tile + heading + explanation + primary/secondary actions; 11 variants (board 1b); focus → heading; role="alert" only for failures.
- **IntentRouterOverlay** — resolving skeleton (≤2s budget) with wordmark; reduced-motion: text steps.
- **SubviewTabs** — LearnerDetail tab row + intent.subview mount selection + write-back to NavEntry; announces tab change.
- **GradeRow / ScoreCard** — grid cell (tablet) and stepper card (phone); states: saved ✓ / edited ● / invalid ✕ / excused —; Enter/↓ rapid entry.
- **QuestionEditorSheet** — type picker, prompt, options, answer key, points; full-screen phone / bottom-sheet tablet; autosave + dirty dot.
- **PublishConfirmSheet** — consequence list, v2-branch warning, focus-trapped.
- **OutboxBanner** — queued/sending/confirmed/failed; shared with assessment outbox (BaselineReadiness 1j) — one implementation.
- **ConflictCard** — both values + who/when + pick; never auto-resolves.
- **WebHandoffCard** — PE-01/02/05 handoff; signed-token launch; "return to app" continuity note.
- **ReportRow** — status chip + Preview/Share actions; caregiver permission-gated variant.
- **OnboardingStepper** — server-cursor-driven; steps show truth-state chips, not local checkmarks.
All ≥44px targets; icon+text status (never color-only); dynamic type reflow to 200%; switch-access order documented per screen; reduced-motion honored.
