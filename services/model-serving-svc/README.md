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

## Two binding identity kinds (Workstream 12A)

`POST /internal/deployments` accepts an optional `identityKind`
(default `aivo_derivative` — every pre-existing binding and test is this
kind, unchanged):

- **`aivo_derivative`** — the original path. Requires a SIGNED training
  receipt, verified exactly as before (ADR 0018).
- **`approved_stock`** — an UNMODIFIED upstream checkpoint that never went
  through an AIVO training campaign. It must NOT carry a training receipt
  (refused if it does — that would misrepresent it as AIVO-trained).
  Instead it carries a `stockAcquisition` record
  (`contracts.validate_stock_acquisition`) proving the full lifecycle:
  candidate → metadata captured → terms reviewed (`termsReview`, decision
  `approved`) → security reviewed (`securityReview`, decision `approved`)
  → acquired with an immutable `upstreamArtifactDigest` → compatibility
  verified → AIVO evaluation passed — plus the `certifiedTaskClasses` it
  may serve and explicit `useRestrictions`. The record is stored and
  digested in the same `receipt`/`receipt_digest`/`receipt_status`
  columns the derivative path uses (no schema change), tagged
  `identityKind` so a reader can tell the two apart.

Both kinds climb the exact same offline→shadow→staging→canary→production
ladder, the same real-data-scorecard-at-traffic-stage rule, and the same
rollback-target rule — the ladder predecessor check is scoped per
identity kind, so a derivative and a stock candidate sharing a
(modelId, modelVersion) never borrow each other's rungs.

## Semantic aliases (Workstream 12B) and the certified-task-class seam

An OPTIONAL top-level `certifiedTaskClasses` (from
`contracts.CERTIFIED_TASK_CLASSES = ("general", "math", "code")`) on any
binding — required for `approved_stock`, optional for `aivo_derivative`
— lets `GET /capability-registry` (below) resolve the packet's four
semantic aliases (`aivo-general`, `aivo-math`, `aivo-code`,
`aivo-general-fallback`) to the family member (currently `aivo-educore`
for all three real aliases) whose active traffic binding is certified for
the matching task class. Applications are meant to call the alias;
provider/checkpoint identity stays in the governed binding.

## GET /capability-registry — the model-plane capability read model (Workstream 14)

Extends this readiness plane (not a new system) with one row per AIVO
model family member plus the four semantic aliases, in the canonical
shape `apps/platform-admin`'s adaptive-intel console already reads
(`lib/adaptive-intel/readers.ts` → `capability-shared.ts`'s closed state
vocabulary): `capability, surface, tutorSubject, gradeBand, locale,
modality, worker, state, lastVerifiedAt, evidenceRef, fallback, owner,
runbookRef`.

Every row is DERIVED, never asserted: `state` is `unavailable` unless an
active canary/production binding exists AND a runtime is configured AND —
Workstream 12C's **runtime identity guard** — the runtime's own
self-reported `artifactDigest` (`GET {runtime}/healthz`, the identity
contract `ml/src/aivo_ml/runtime.py` already documents) matches the
binding's declared digest. A binding that looks servable but whose
runtime reports a DIFFERENT artifact renders `degraded`, never `live`.
`invoke.py` enforces the same digest check on the live serving path (a
proven mismatch refuses to serve; a runtime that reports no identity at
all is unchanged behavior — the guard blocks a proven lie, not silence).

Today, with no qualified binding anywhere, every alias honestly renders
`unavailable` with `fallback: "hosted/deterministic"` — that is the truth
and the deliverable, not a placeholder.

Scope: this endpoint answers for the MODEL plane only — it does not
invent rows for deterministic capabilities other services own.
