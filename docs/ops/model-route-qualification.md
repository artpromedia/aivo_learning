## Learner-route and balancer qualification (Prompt 05)

For the committed `approved-stock` / `aivo-tutor` release, the audit also reads
the **ai-svc Deployment**, not Secrets. It binds that image to `ai-svc` in the
same exact-candidate release manifest, requires a finished rollout, and checks
the ADR 0024 default-pool controls, self-hosted tutor eligibility, gateway origin,
cohort, and kill-switch configuration. An unused gateway pool cannot qualify
the learner route. Missing permission, indirect `envFrom`/`valueFrom` route
controls, disabled or partial rollout, or the production self-hosted allowlist (`AIVO_SELF_HOSTED_MODELS: "aivo-tutor,aivo-reasoner"`, `infra/helm/aivo-service/values-production-ai-svc.yaml`)
remain HOLD. Make route controls explicit in an operator-reviewed plan; this
audit never changes them or authorizes their activation. Diagnostic scopes do
not replace the committed release scope.

The `productRoute.proof` value is `deployment-config-only`. It is **not** a
runtime request receipt, safety scorecard, human approval, or production GO.
Tenant and learner authorization in `brain_generate`, consent-gated hosted
fallback, the internal-only routing status endpoint, and runtime halt behavior
are unchanged. Before P11 qualification, operators must prove a selected-tutor,
entitled learner request traverses this route and retain content-free receipts
and binding/replica identities without exposing learner content or credentials.

The manual, main-only `model-runtime-balancer-supply-chain` workflow builds the
current `infra/runpod/balancer/Dockerfile` from the repository root with an
operator-reviewed `python:3.12-slim` digest (`base_digest` input or
`AIVO_BALANCER_BASE_IMAGE_DIGEST` repository variable) and `AIVO_REGISTRY_TOKEN`.
The Dockerfile has no default base and refuses a build without the input. This lane
uses no GPU and performs no installation or traffic activation. Its offline
image contract probes use synthetic identities and cannot qualify a model.
It produces the non-root contract, unexcluded CycloneDX SBOM, Grype scan (high
and critical fail), exact-workflow keyless signature and provenance, linkage
with full source SHA/run/attempt, and `image-evidence-runtime-balancer`.
Failed scan/contract artifacts are retained; never relabel them as success.

`runtimeBalancerImage` is an additive lane in the canonical image-evidence
policy. Structural emission does **not** register or approve an image. The
release policy rejects an unrecorded balancer image until platform/security
owners review the genuine output, pin deployment manifests, record its measured
identity, and clear all applicable vulnerability and approval requirements.
No supply-chain record or live manifest is fabricated by this workflow.

Only after budget/installation authority, current signed runtime identities,
two identical replicas, genuine evaluation/scorecard approval, and signed
traffic authority exist should operators dispatch readiness with the exact
candidate and `run_serving_gate=true`. Retain each run's latest attempt and
failures, test quarantine/timeout/overload/kill-switch/readiness/rollback in the
approved isolated environment, and hand substantive receipts to P01/P11.
Absent any of these, the production decision remains **HOLD**.
