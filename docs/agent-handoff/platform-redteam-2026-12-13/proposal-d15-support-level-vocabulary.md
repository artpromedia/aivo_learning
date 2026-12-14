# Proposal D15: One support-level vocabulary across evidence, goal forms, and assessments (IA-11)

**Status:** Proposed (Gate B — not built; requires owner approval)
**Author:** Devin
**Refs:** IA-11, FA-4, BRIEF §8 item 25, `permissions.csv` lines 18–20

## Problem
Lesson mastery stores numeric percentages (`brain_states.mastery_levels`), legacy IEP progress stores numeric 0–100 values (`iep_goal_progress.value`), and family/educator screens collapse independent and prompted work into ambiguous labels ("With support"). V2 requires four disjoint levels with observer and date:
1. `alone` (*did it alone*)
2. `prompted` (*with a prompt*)
3. `modeled` (*shown how*)
4. `not_observed` (*not yet observed*)

## Smallest option (recommended)
- **Shared package enum:** Export `SupportLevel = "alone" | "prompted" | "modeled" | "not_observed"` from `@aivo/contracts` (or `@aivo/security`/shared types).
- **Migration (additive):** Add nullable `support_level` (`varchar(20)`), `observer_id` (`uuid`), and `observed_at` (`timestamptz`) to observation/progress tables (`iep_goal_progress`, `iep_observations`, and `lesson_sessions` summary JSONB) without breaking existing numeric `value` rows.
- **API contract:** Return disjoint counts `{ alone, prompted, modeled, notObserved, asOf, windowDays }` alongside `observer` and `observedAt` on per-skill evidence reads.

## What the screen shows without this
Screens must only show the real 2-level or numeric values already stored, explicitly labeled with their actual window and source, and must NOT render a fabricated 4-level breakdown or single "overall support level".
