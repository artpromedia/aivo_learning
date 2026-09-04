# Implementation slices
Each slice: problem, roles, files changed/new, routes, hierarchy, API assumptions, states, responsive, a11y, i18n keys, telemetry, tests. Merge order 0→6; every slice leaves manual flows working.

## Slice 0 — Shared assistant UI contracts
New: components/planning-assistant/* (see component-contracts.md), types/planning-assistant.ts (AssistantState union), i18n `assistant.shared` (en + existing locales), flags. Tests: chip authority rendering, action-card kind exhaustiveness, fallback banner per state.

## Slice 1 — Teacher assistant intake
Changed: teacher/syllabus/page.tsx (header CTA, request/sync/empty entries), IntakeModal.tsx (4th "Guide me" mode + 7 start options). New: app/teacher/syllabus/assistant/page.tsx (stages 1–3), source pipeline card. API: existing uploadCurriculumDocument / listCurriculumDocuments / retryCurriculumParse + new ai-svc session endpoints (create/answer/facts) following term_syllabus routes. States: IDLE→SOURCE_*→NEEDS_INPUT→PROPOSAL_READY, MODEL_UNAVAILABLE fallback to classic modal.

## Slice 2 — Teacher proposal workbench
New: assistant/[sessionId]/workbench (stages 4–8) wrapping ReviewEditor model; SourceEvidencePanel, StandardsValidationPanel, PacingTimeline (brain-svc pacing routes), WhatAivoWillTeachPreview (will-teach + curriculum_resolver), publish handoff → existing PublishSheet. Invariants: no publish from assistant; unverified-standards ack unchanged; locked dates immutable to AI.

## Slice 3 — Parent holiday-plan creation
Changed: parent curriculum hub (planner card, subject-row action), parent home (break card). New: learners/[learnerId]/holiday-plan route, stages 1–6 components. API: family-svc holiday-plan resource (draft/diff/apply/approve; server-computed states), brain-svc priorities read (privacy-filtered), calendar read. Approval is a dedicated endpoint + button.

## Slice 4 — Active holiday plan
New: holiday-plan/active (Today, progress, pause/resume, move/skip w/ confirm, replan diff, end-of-break summary). Launch via existing lesson-shell routes ONLY. Evidence/mastery text from brain-svc; never claims mastery from completion.

## Slice 5 — Mobile parity
RN screens mirroring slices 1–4: TeacherSyllabus.tsx additions, CurriculumTab.tsx planner card, HolidayPlan screens; native bottom sheets + date controls, safe areas, tablet split view, offline read states + outbox queued writes; lesson launch via TutorStage. No WebView.

## Slice 6 — Production hardening
Full locale catalogs; axe + keyboard journeys; visual regression on the state matrix; role/permission states (PERMISSION_DENIED honest 403s); flag states; telemetry review; manifest.json kept current.
