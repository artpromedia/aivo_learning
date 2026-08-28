# Component contracts (Slice 0)
All in `apps/web/src/components/planning-assistant/` (RN twins in `apps/mobile/src/components/planning-assistant/`). Props are server-state driven; no client-invented authority.

- **PlanningAssistantShell** { mode: 'teacher'|'parent'; stage; state: AssistantState; onExit } — responsive 3-pane (≥1280) / 2-pane (≥834) / stepper (<834).
- **AssistantConversation** { messages; disabledReason?; onSend } · **AssistantMessage** { role; body; sourceBadge? }
- **AssistantQuestionCard** { question; control: select|date|number|multiselect|calendar|confirm|text; resolved?; onAnswer }
- **AssistantActionCard** { kind: info|proposal|persisted|approvalRequired|refusal|failure; receipt? }
- **AssistantProgress** { stages; current } · **AssistantFallbackBanner** { state; manualHref }
- **AssistantSourceBadge** { authority: 'ai'|'verified'|'human'|'inferred'|'missing'|'conflict' } — dot+text chip
- **SourceEvidencePanel** { documentId; anchor; confidence; onCompare }
- **MissingInformationChecklist** { facts: FactStatus[] } · **ProposalDiff** { removals; moves; edits; workloadImpact; conflicts; onApply; onDiscard }
- **PersistedReceipt** { version; at; changedCount; href }
- **CurriculumProposalEditor** — wraps existing ReviewEditor unit model; adds evidence anchors, restore-AI, ask-AIVO-to-revise
- **StandardsValidationPanel** { standards: {code, status: proposed|recognized|valid|unrecognized|invalid|pending, suggestions, affectedObjectives}[] }
- **PacingTimeline** { weeks; units; holidays; locks; conflicts; onMove; onLock; onRebalance; onRestore } — drag + ↑↓ keyboard alternative
- **WhatAivoWillTeachPreview** { scope; date; classGoal; adaptation; freshness; degradation }
- **HolidayBreakCard** · **HolidayAvailabilityForm** · **LearningPrioritiesPanel** · **HolidayPlanCalendar** · **HolidayPlanAgenda** · **WorkloadSummary** · **HolidayPlanApprovalSummary** · **WhyThisRecommendation**

Translation namespaces: `assistant.shared.*`, `teacher.assistant.*`, `parent.holiday.*`. Telemetry: `assistant_{mode}_{stage}_{event}` via existing pattern. Feature flags: `planning_assistant_teacher`, `planning_assistant_parent` (off → labeled disabled state).
