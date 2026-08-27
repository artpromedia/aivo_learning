# Current state — AIVO Planning Assistant baseline
Repo: artpromedia/AIVO-LEARNING-ENTERPRISE-READY · branch claude/aivo-syllabus-sync-holiday-learning-om64uh

## Teacher curriculum (preserve, extend)
- `apps/web/src/app/teacher/syllabus/page.tsx` — one page, four tabs (requests / mine / needsReview / published); intake modal opened from header + request "Start the plan"; ReviewEditor renders in-page over the tab area. Assistant entry points attach here.
- `IntakeModal.tsx` — 3 modes (upload / paste / author), all through `api.uploadCurriculumDocument`; polls `listCurriculumDocuments` ~3s×20; aria-live parse narration; real retry via `retryCurriculumParse`. The assistant adds a 4th "Guide me" mode — the other three are untouched.
- `ReviewEditor.tsx` — editable units (title/weeks/term/topics/vocab/objectives/standards), array order = orderIndex, saves via `saveCurriculumVersionUnits`; standards render catalogue validationStatus as dot+text chips with suggestions from validationEvidence; confidence < 0.7 → amber left border + review.lowConfidence. The Stage-4 proposal workbench wraps this editor; it does not replace it.
- `PublishSheet.tsx` — scope from `listAssignableCurriculumTargets`; three invariants verbatim; pending standards require `acceptUnverifiedStandards` ack; 422 invalid_standards / unverified_standards and 403 render honestly. This remains the ONLY publish path (Stage 8 hands off to it).

## Parent curriculum (preserve, extend)
- `parent/learners/[learnerId]/curriculum/page.tsx` — composite curriculum-hub read; per-subject truth table; request lifecycle inline; resolver-down + read-only banners; server-computed states only. Holiday-planner cards mount here.

## Runtime + agent precedent
- Lesson launches: `learning-svc` lesson-shell routes + `LessonShellClient.tsx` / `useLessonSession.ts` (web), `TutorStage.tsx` + `WhyLessonChip.tsx` (mobile). Holiday items MUST launch through these.
- Bounded agent: `ai-svc/agent/{actions,loop,prompts}.py`, `tutor-svc/agent/orchestrator.ts`, ADR 0003 — typed actions, deterministic authority, model proposes only.

## Conventions to reuse
Result contracts + useResult; next-intl catalogs (no hard-coded English); Loading/ErrorState/EmptyState/ConfirmDialog; Badge dot+text (never color-only); toast only after persistence; feature-flag pages render labeled disabled states, never dead ends.
