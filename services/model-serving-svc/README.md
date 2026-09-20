# model-serving-svc — the AIVO model gateway (Workstream A8)

The ONE authenticated internal gateway for self-hosted AIVO model inference
(charter: application code never calls raw model runtimes). Two halves:

- **Registry** — `model_deployment_bindings` (packages/db migration 0201),
  written only through `POST /api/model-serving/internal/deployments`
  (service-token gated). Registration enforces the frozen contract
  (`ModelDeploymentBinding` in @aivo/aivo-intelligence-contracts) with the
  full issue list on refusal: exact `sha256:` artifact digest, scorecard
  must describe the bound model, and canary/production require a REAL-data
  scorecard (invariant 19) plus a rollback target. Registration also
  requires the SIGNED training receipt (ADR 0018, migration 0215) and — at
  canary/production — the pinned `scorecardDocument` the promotion
  authority verifies (CC-10, migration 0249; see "Registration at a
  traffic stage" below). Registering an active binding deactivates the
  previous one for the same (model, stage) in the same transaction and
  returns it as the natural rollback pointer.
- **Gateway** — `POST /api/model-serving/v1/{modelId}/invoke`
  (service-token gated). Serves ONLY when an active canary/production
  binding exists, the scorecard authority's serve-time verdict for that
  binding is "serve" (its ledger row is `verified`, `real`, passed and
  pin-for-pin identical to what was registered) AND the model's runtime is configured
  (`AIVO_MODEL_RUNTIME_<MODEL_ID>_URL`, e.g.
  `AIVO_MODEL_RUNTIME_AIVO_KT_URL`) and reachable. Every other condition
  answers the truthful `UnavailableStateEnvelope` — **no mock inference
  exists in this service**. Results carry the deployment id, model version,
  artifact digest and stage, so every output is version-attributable.

Kill switch: `AIVO_MODEL_KILL_SWITCH=aivo-kt,aivo-tts` disables models
instantly (503 with `reasonCodes: ["kill-switch"]`).

## Gateway bounds (CC-10)

Every request bound is measured server-side and enforced BEFORE the
registry and BEFORE any runtime call (`admission.py`, `request_controls.py`,
`routes/invoke.py`): request bytes, JSON depth, a provable prompt-token
bound, output cap (every alias validated, injected when absent), context,
media count/bytes, structured-output schema depth/bytes/keys/`$ref`,
tool calls, per-boundary rate and concurrency (the boundary is the
AUTHENTICATED workload subject, never a body `tenantId`), bounded boundary
tables, global concurrency, queue depth, queue wait, a total deadline and
client-disconnect cancellation. Defaults come from the code
(`request_controls.TenantLimits`, `admission.DEFAULT_*`): 1 MiB body, JSON
depth 32, 8192 prompt tokens, 1024 output tokens, 16384 context tokens,
4 media items / 8 MiB / 4 MiB per item, schema 8 deep / 32 KiB / 256 keys,
8 tool calls, 120 requests/min and 8 concurrent per boundary, 10 000
tracked boundaries, 64 global slots, queue depth 64, queue wait 2 s, total
deadline 30 s. Overrides are the `AIVO_GATEWAY_*` variables listed with
their ceilings in `docs/aivo-model-program/INFERENCE_SECURITY_RUNBOOK.md`
§6.1; a malformed value makes the gateway answer 503
`gateway-bounds-misconfigured` rather than serve unbounded.

**The prompt-token bound is a byte count**: the UTF-8 bytes of EVERY string
the runtime adapter could read as text — values, dict keys, scalars, text
inside media items, and any `data:` URL outside the body's own media keys
(bounded as prompt AND sized as media). Media and schema subtrees are
recognised on the body's own keys only (`body["images"]`,
`body["responseSchema"]`, …); the same names nested inside `messages` count
as prompt bytes. No tokenizer in use emits more than one token per byte, so
`tokens ≤ bound` for every input (runbook §6.2 for the measurement).

Responses: 413/422 `request_rejected` (out of bounds), 429 (boundary
quota/concurrency) and 503 (global overload, queue full, breaker open,
boundary table saturated) with `Retry-After`, 504 `deadline-exceeded`,
499 on client disconnect. Only runtime failures feed the breaker.

## Registration at a traffic stage — the scorecard promotion authority (CC-10)

`POST /internal/deployments` at `canary` / `production` (scope `promote`)
MUST carry `scorecardDocument` — the `aivo_ml.evals.ModelScorecard` shape
(artifact digest, receipt digest, dataset manifest digests, eval suite
version + digest, code SHA, runtime image digest, data origin, per-category
results). `scorecard_authority.evaluate_registration` verifies it against:

1. the binding (`scorecardId`, `modelId`, `modelVersion`, `evaluatedAt`,
   `dataOrigin` of the ref; the EXACT `artifactDigest`);
2. the SIGNED receipt the receipt gate just verified (`receiptDigest`,
   receipt `inputs.data_origin`);
3. the frozen suite, through the campaign gate's own
   `aivo_ml.evals.qualification_blockers` (one rule, one policy constant
   `model_program.SCORECARD_REGISTRY_BINDING_REQUIRED`);
4. every manifest id the ref names, resolved to a digest the document pins;
5. the campaign: at a traffic stage the document must be digest-identical to
   the scorecard stored on the artifact's campaign (`training_campaigns`
   by artifact + receipt digest) and that campaign must be in a
   post-qualification state (`qualified` … `production`). Qualification
   (`evaluating → qualified` in `routes/model_program.py`) is a
   `program-govern`-scoped, blocker-gated transition whose actor must
   differ from BOTH the campaign author and its training approver (F20) —
   a different scope and a different person from register/promote.

The verified record is written to `model_scorecards` in the SAME transaction
(`verification_state = 'verified'`, `data_origin`, every pin). Below
traffic the document is optional and, when present, recorded with its
honest `passed` verdict. Response fields: `receiptDigest`, `receiptStatus`
(`verified`), `scorecardVerification` (`verified` | `null`),
`scorecardPassed`, `scorecardLedger` (`recorded` | `existing` — an
identical re-registration is idempotent | `null`), `scorecardCampaignId`.
Refusals: 422 `scorecard:<issue>` (e.g. `scorecard:artifact-digest-drift`,
`scorecard:receipt-digest-drift`, `scorecard:manifest-not-pinned`,
`scorecard:blocker:<category>`, `scorecard:campaign-not-qualified:<status>`,
`scorecard:campaign-scorecard-digest-mismatch`), 409
`scorecard:ledger-tamper` (a different document under a known scorecard id)
/ `scorecard:ledger-conflict` (a concurrent registration of the same id),
503 `scorecard-authority-unavailable` / `campaign-registry-unavailable` /
`manifest-registry-unavailable`.

`model_scorecards.verification_state`: `verified` (authority-written, pins
complete) or `unverified_legacy` (the default; every pre-0249 row). The
0249 CHECK `model_scorecards_traffic_verified_real_ck` refuses every NEW
canary/production `passed` row that is not verified on real data. Every
reader that gates a decision on the table requires `verification_state =
'verified' AND data_origin = 'real'` — this service's `traffic_binding_issues`
(serve time, readiness, rollback), mastery-svc `dkt.py verify_scorecard`
and recommendation-svc `monitor-agent.ts agentScorecardPassed`; the Drizzle
table (`packages/db/src/schema/main-brain.ts modelScorecards`) carries the
columns. A legacy traffic binding without a ledger row does not serve until
re-registered with its document.

## Readiness — `GET /readiness` (scope `read`)

One row per AIVO model family member, composed from the registry. For a
model with an active traffic binding, `observed.activeTraffic` carries
`deploymentId`, `modelVersion`, `stage`, `artifactDigest`, `activatedAt`,
`rollbackDeploymentId` and `scorecardAuthority: { verdict: "serve" |
"refuse", issues: [...], verificationState }` — the authority's serve-time
verdict for THAT binding, derived from the same `TRAFFIC_BINDING_SQL` join
and the same `traffic_binding_issues` the invoke route applies. `servable`
is derived, never asserted: a binding the authority refuses is `servable:
false` with `scorecard-authority-refused:<issue>` reason codes, and an
unprovisioned ledger makes every model unservable
(`scorecard-ledger-unavailable`) exactly as it makes nothing served.

Serving-binding selection: when several active traffic bindings exist, both
invoke and readiness take the most recently activated one and, at the same
instant, production before canary — one shared clause
(`scorecard_authority.TRAFFIC_BINDING_ORDER_SQL`), so the console names the
binding the gateway serves.

Contract parity: `tests/test_contract_parity.py` pins the Python twin
literals against the FROZEN JSON Schema artifacts in
`packages/aivo-intelligence-contracts/schemas/` — a drift on either side
fails CI.

Placeholder pins (F02): registration refuses the repo's HOLD markers with
`artifact-digest-placeholder` (the all-zero `sha256:0…0` digest — valid
hex, evidence of nothing) and `deployment-id-placeholder` (a
`PLACEHOLDER`-carrying id; real ids are minted only by an ADR 0018
traffic-stage binding). The rule is mirrored across all four lock-stepped
layers via the golden corpus (Zod, generated JSON Schema, this twin, and
the PostgreSQL CHECKs of migration 0277).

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
`invoke.py` enforces the same check on the live serving path and, since
F07-A, FAILS CLOSED on silence too: a mismatch refuses with
`runtime-identity-mismatch:<got>!=<want>` and a runtime that reports no
`artifactDigest` at all refuses with `runtime-identity-unverified:<model>`
(every runtime this repo builds reports it; an identity nobody proved is
never attested). `/shadow-invoke` gates its SERVED (production) output the
same way — the shadow candidate's output stays best-effort diagnostics.
A served receipt now carries the explicit requested-vs-served pair:
`artifactDigest` (the binding's, runtime-proven equal),
`runtimeArtifactDigest` (the runtime's own claim) and
`identityVerified: true` — a receipt is only ever emitted verified.

Today, with no qualified binding anywhere, every alias honestly renders
`unavailable` with `fallback: "hosted/deterministic"` — that is the truth
and the deliverable, not a placeholder.

Scope: this endpoint answers for the MODEL plane only — it does not
invent rows for deterministic capabilities other services own.
