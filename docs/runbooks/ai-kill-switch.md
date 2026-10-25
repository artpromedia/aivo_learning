# AI kill switch (`AIVO_KILL_AI`)

One variable stops every model call ai-svc makes. Use it when the self-hosted
model misbehaves in a way the guardrails do not catch (unsafe or wrong answers
reaching learners, a privacy incident, a runaway cost or load event), or when
legal or safety review asks for AI to stop now.

## What it does

With `AIVO_KILL_AI=1` on ai-svc:

| Surface | Answer |
|---|---|
| Tutor chat, homework chat and OCR, content generation, brain generation | `503 {"code": "ai.temporarily_unavailable"}` before any model call |
| Homework adaptation | the original problems, unadapted (existing fallback) |
| Other model-backed helpers (baseline generation and presentation, IEP drafting, planning assistant, syllabus parsing) | their existing non-AI fallback, or the same typed 503 where they have none |
| Tutor agent turn (`/api/ai/tutor-agent/turn`) | `200` with the deterministic fallback action (`kind: "fallback"`); the session keeps going |
| Parent summary | `summary: null`; tutor-svc keeps its deterministic summary |
| Speech Buddy session start | `503 {"code": "ai.temporarily_unavailable"}`; a running session ends through the deterministic degraded pause on its next turn |
| Baseline images | the existing emoji presentation when the concept has one, else `503 {"code": "ai.temporarily_unavailable"}` |
| `/api/ai/transcribe` | `503 {"code": "ai.temporarily_unavailable"}` |

Lessons, assessments, IEP records, family and billing features do not depend on
the model and keep working. Nothing is sent to the gateway, to curriculum-svc's
grounding provider, or to any vendor while the switch is on.

The enterprise flag manifest lists the same switch as `aiKill`
(`packages/feature-flags`, env `AIVO_KILL_AI`, default off) so the flag console
shows its state. ai-svc reads the environment variable directly; per-tenant
overrides of `aiKill` are not consumed by ai-svc.

## Turn it on

1. Set `AIVO_KILL_AI: "1"` in the ai-svc env (`infra/helm/aivo-service/values-production-ai-svc.yaml`,
   or `values-staging-ai-svc.yaml`), or for an emergency patch the live deployment:
   `kubectl -n aivo-prod set env deployment/ai-svc AIVO_KILL_AI=1`
2. Wait for the rollout: `kubectl -n aivo-prod rollout status deployment/ai-svc`.
3. Verify: `GET /api/ai/health/llm` reports `inference.aiKilled: true`, and a tutor
   chat call answers `503 {"code": "ai.temporarily_unavailable"}`.
4. Record the incident (who, when, why) in the responsible-AI incident log.

## Turn it off

1. Confirm the cause is fixed and the reviewers who asked for the stop agree.
2. Set `AIVO_KILL_AI: "0"` (or remove the override) and roll out ai-svc.
3. Verify `inference.aiKilled: false` and one canary request through the
   gateway.

## Related switches

- `AIVO_INFERENCE_MODE` is `self_hosted_only` in staging and production and
  cannot be changed there (boot refuses anything else).
- `AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_TUTOR` / `AIVO_SELF_HOSTED_TENANTS_AIVO_TUTOR`
  narrow the canary cohort; tenants outside it get `ai.temporarily_unavailable`.
- The serving-side rollback (gateway binding rollback) is model-serving-svc's;
  see `docs/aivo-model-program/RUNPOD_DEPLOYMENT_RUNBOOK.md`.
