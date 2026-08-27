# Planning Assistant — rollout

## Flags (manifest `packages/feature-flags/src/enterprise-flags.ts`)

| Flag | Env | Default | Kill |
|---|---|---|---|
| `planningAssistant` | `AIVO_FEATURE_PLANNING_ASSISTANT` | false | `AIVO_KILL_PLANNING_ASSISTANT` |
| `syllabusAssistant` | `AIVO_FEATURE_SYLLABUS_ASSISTANT` | false | `AIVO_KILL_SYLLABUS_ASSISTANT` |
| `holidayLearningAssistant` | `AIVO_FEATURE_HOLIDAY_LEARNING_ASSISTANT` | false | `AIVO_KILL_HOLIDAY_LEARNING_ASSISTANT` |

`planningAssistant` is the platform master: both workflows require it AND
their own flag. Kill switches are honored by the BASE flag resolver (one
env stops the feature everywhere at once — server-side gating, both
clients). Per-tenant resolution rides the existing tenant flag resolver.

## Semantics

- Flag off → assistant routes answer 409 `feature_disabled`; web/mobile
  render the labeled disabled state; the MANUAL workflows (upload / paste
  / author / review / publish; break selection / preferences / preview /
  edit / approve / activate) are untouched and fully functional.
- Kill during rollout: new AI turns stop immediately. Persisted
  curriculum drafts, proposals, and holiday plans REMAIN readable and
  manually editable; an ACTIVE holiday plan keeps running (learner
  launches are lesson-shell routes, not assistant routes).
- Rollback preserves all drafts and plans: 0242's down exports the five
  assistant tables via `destructive-exports.json` before dropping.

## Stages

1. **Dark** — merged, flags off, gates green.
2. **Pilot teachers** — `planningAssistant` + `syllabusAssistant` for
   pilot tenants. Watch fallback rate, validation-retry rate, tool error
   rate, proposal-conflict rate.
3. **Pilot parents** — add `holidayLearningAssistant` ahead of a
   scheduled break (calendar verified). Watch approval rate, workload
   warnings, replan rate.
4. **Wide** — per-ring defaults after two clean pilot weeks.

## Model dependency

ai-svc unavailable → turn routes return typed `MODEL_UNAVAILABLE`;
sessions and proposals persist; the UI offers manual continuation. The
assistant is an enhancement, never an availability dependency.
