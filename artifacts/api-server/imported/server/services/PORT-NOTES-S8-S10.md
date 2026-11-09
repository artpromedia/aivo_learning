# PORT-NOTES — S8/S9/S10 surface enrichments

StandardsProgress, Integrations/Analytics, and Content Studio were **already built + wired** (services
+ UI + routes + tests). Per the S8/S9/S10 prompts ("ENRICH / ADD"), each got one real, additive
capability ported from the legacy repos, surfaced in the existing UI, and tested.

## S8 — Bayesian Knowledge Tracing (StandardsProgress)
- `services/progress/bkt.ts`: pure `pKnown()` (BKT-as-HMM Bayes update + learn transition, ported from
  `aivo-pro/.../knowledge_tracing.py`) + `getLearnerBkt` computing **calibrated mastery** per CBM series
  from the real probe history (a probe "counts" when it clears the aim midpoint). Route
  `GET /api/progress/:learnerId/bkt`; UI adds a **"Calibrated mastery (BKT)"** card to the Progress tab
  alongside the existing EWMA/CBM trend.

## S9 — Caliper/xAPI analytics egress (Integrations & Analytics)
- `services/integrations/egress-emit.ts`: `emitAnalytics(format)` maps the domain `event_log` to a
  Caliper 1.2 / xAPI statement batch (the egress-emitter concept), audited + publishes
  `analytics.egress.emitted`. Route `POST /api/integrations/analytics/emit`; UI adds **Emit Caliper /
  Emit xAPI** actions to the Analytics tab's warehouse card.

## S10 — Auto item generation (Content Studio)
- `services/content/generate.ts`: `generateItems(lessonId)` ports the question-generation heuristics
  (`aivo-platform/.../question-generation-svc`) — Bloom's level + difficulty estimate + distractor
  synthesis — producing **draft QTI 3.0 choice items** tagged `status:"draft"` in their QTI metadata,
  for **SME review (never auto-published)**. Route `POST /api/content/:lessonId/generate-items`; UI adds
  a per-lesson **✨ Generate practice items** action in the library.

## Notes / deferred
- All three reuse existing perms (`progress:read` / `integrations:manage` / `content:manage`),
  tenant-scoping, audit, and the event spine — additive, no contract-freeze churn (standalone types).
- Deferred to the real services behind these seams: a trained BKT-parameter fit per skill (EM), a true
  LRS POST for the egress batch, and an LLM-backed item generator (via `ai-svc`) replacing the
  heuristic distractors. The data paths (probe history, event spine, QTI item store) are all real.

## Tests
`__tests__/surface-enrichments.test.ts` (4): BKT math + calibrated mastery (tenant-scoped), Caliper/xAPI
emit (count + audit + event), QTI item generation (draft-tagged + audit + cross-tenant denial).
`tsc` clean · `next lint` clean · full web suite **165 green**.
