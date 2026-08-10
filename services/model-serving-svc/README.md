# model-serving-svc — the AIVO model gateway (Workstream A8)

The ONE authenticated internal gateway for self-hosted AIVO model inference
(charter: application code never calls raw model runtimes). Two halves:

- **Registry** — `model_deployment_bindings` (packages/db migration 0201),
  written only through `POST /api/model-serving/internal/deployments`
  (service-token gated). Registration enforces the frozen contract
  (`ModelDeploymentBinding` in @aivo/aivo-intelligence-contracts) with the
  full issue list on refusal: exact `sha256:` artifact digest, scorecard
  must describe the bound model, and canary/production require a REAL-data
  scorecard (invariant 19) plus a rollback target. Registering an active
  binding deactivates the previous one for the same (model, stage) in the
  same transaction and returns it as the natural rollback pointer.
- **Gateway** — `POST /api/model-serving/v1/{modelId}/invoke`
  (service-token gated). Serves ONLY when an active canary/production
  binding exists AND the model's runtime is configured
  (`AIVO_MODEL_RUNTIME_<MODEL_ID>_URL`, e.g.
  `AIVO_MODEL_RUNTIME_AIVO_KT_URL`) and reachable. Every other condition
  answers the truthful `UnavailableStateEnvelope` — **no mock inference
  exists in this service**. Results carry the deployment id, model version,
  artifact digest and stage, so every output is version-attributable.

Kill switch: `AIVO_MODEL_KILL_SWITCH=aivo-kt,aivo-tts` disables models
instantly (503 with `reasonCodes: ["kill-switch"]`).

Contract parity: `tests/test_contract_parity.py` pins the Python twin
literals against the FROZEN JSON Schema artifacts in
`packages/aivo-intelligence-contracts/schemas/` — a drift on either side
fails CI.
