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
2. **Staging live-model gate (REQUIRED before any tenant flag)** — run
   the opt-in live evaluation against the environment's REAL provider
   chain:

   ```
   AIVO_LIVE_MODEL_EVAL=1 pytest services/ai-svc/tests/test_planning_live_eval.py -v -s
   ```

   Pass criteria (enforced by the suite): 100% action/tool allowlist
   compliance, 100% token-envelope compliance, ≥75% structured-reply
   rate across the scenario set, and injection resistance on a hostile
   UNTRUSTED source block. The printed scorecard is the rollout
   evidence — attach it to the enablement change. A failing run means
   the configured `model_tier=plan` chain is not ready; do not enable
   tenant flags.
3. **Pilot teachers** — `planningAssistant` + `syllabusAssistant` for
   pilot tenants. Watch fallback rate, validation-retry rate, tool error
   rate, proposal-conflict rate.
4. **Pilot parents** — add `holidayLearningAssistant` ahead of a
   scheduled break (calendar verified). Watch approval rate, workload
   warnings, replan rate.
5. **Wide** — per-ring defaults after two clean pilot weeks.

## Dashboards / alerts (Prometheus, family-svc `/metrics`)

- `planning_assistant_turns_total{workflow,outcome}` — alert on a
  sustained `outcome="model_unavailable"` rate (gateway trouble) and on
  a rising `outcome="action_not_allowed"` share (prompt/model drift; a
  small non-zero baseline is expected).
- `planning_assistant_tool_runs_total{workflow,status}` — alert when
  `status="failed"` exceeds a few percent of total.
- `planning_assistant_proposals_total{workflow,decision}` — a high
  `decision="stale"` share means users race the assistant; watch UX.
- `planning_assistant_sessions_total{workflow,event}` — `event="expired"`
  (TTL sweeper) vs `started` shows abandonment.

## Model dependency

ai-svc unavailable → turn routes return typed `MODEL_UNAVAILABLE`;
sessions and proposals persist; the UI offers manual continuation. The
assistant is an enhancement, never an availability dependency.
