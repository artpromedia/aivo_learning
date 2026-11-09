# Experience spec — AIVO Planning Assistant
Two bounded, role-separated modes sharing one component vocabulary:
1. **AIVO Syllabus Builder** (teacher) — source → understanding → questions → proposal → standards → pacing → will-teach preview → publish handoff.
2. **AIVO Holiday Learning Planner** (parent) — break → availability → priorities → proposal → conversational edits → approval → active plan → end-of-break summary.

## Design principle
Conversation is an input and navigation mechanism; the persisted structured draft is the source of truth. Every assistant screen combines conversational guidance, structured context, actionable proposal cards, source evidence, editable fields, validation state, and explicit approval controls. Never a bare chat transcript.

## Authority model (visible on every artifact)
- **✦ AI proposed** — violet chip (#F5F3FF / #DDD6FE / #6D28D9): extracted fields, unit grouping, pacing suggestions, explanations, alternatives.
- **● System verified** — cyan chip (#ECFEFF / #A5F3FC / #0E7490): identity, tenant/learner scope, versions, standard-code validity, effective calendar, class objective, mastery evidence, accommodations, workload result, LMS state.
- **Human decided** — emerald confirm chip (#ECFDF5 / #A7F3D0 / #047857) + explicit buttons: accepted interpretation, approved edits, publication, plan approval/activation, summer bridge.
- Inferred/needs-confirmation — amber (#FFFBEB / #FDE68A / #92400E); missing/conflict — red (#FEF2F2 / #FECACA / #B91C1C). All chips dot+text, never color-only. No merged "AI completed" state anywhere.

## Non-negotiables
- Assistant cannot publish, approve, verify standards, move locked/teacher-confirmed dates, or override the authoritative calendar via chat.
- No optimistic success: every applied change shows a PersistedReceipt (version + timestamp) returned by the server.
- Source text is data, not instructions (stated in UI at Stage 1).
- Privacy: no raw assessments, diagnoses, IEP narrative, parent/therapist free text, hidden confidence values, or internal model names on any surface.
- MODEL_UNAVAILABLE degrades to the fully-functional manual workflow with a labeled fallback banner.

## Visual language
AIVO tokens only (packages/brand): violet #7C3AED primary, cyan #06B6D4, slate neutrals, Fredoka headings + Nunito body, pill CTAs, 14–20px radii (teacher/staff 12–16, parent/family 16–20), 3px focus-visible ring, ≥44px targets. Prototypes: `Teacher Syllabus Builder.dc.html`, `Parent Holiday Planner.dc.html`.
