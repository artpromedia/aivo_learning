# Agent Certification — the live-model eval gate, end to end

> Status: **gate machinery IMPLEMENTED and WIRED INTO THE RELEASE DAG** (this document
> describes code that exists and is regression-tested offline). Certification is MANDATORY
> and AUTOMATIC: every `build-artifacts.yml` run invokes `agent-certification.yml` against
> the exact digests it just pushed, and no release manifest — and therefore no staging or
> production deploy — can exist without the sealed scorecard it produces. A **certified
> scorecard for the 14 tutors is produced per release**, requires live provider credentials
> plus GHCR/evidence-store access, and is never committed: the only scorecard in the repo is
> the clearly-marked schema example [`example.uncertified.json`](./example.uncertified.json),
> and every verifier rejects anything not sealed by the CI pipeline described here.

The feature-flag registry (`packages/feature-flags/src/enterprise-flags.ts`, `tutorAgenticMode`)
says agentic mode "must stay OFF for a tutor until that tutor passes the real-model eval gate".
This is that gate. It replaces the PROPOSED design in
[`docs/structured-adaptive-lessons/04-evaluation-system.md` §6](../structured-adaptive-lessons/04-evaluation-system.md)
(mode 1: the pre-release behavioural gate).

## The release DAG

```
build-artifacts.yml (push to main / dispatch)
────────────────────────────────────────────────────────────────────────────
setup ─▶ matrix-build ──▶ certification-inputs ──▶ certify ──▶ manifest
          (build + push      (extract the EXACT       (workflow_call into      (embeds sealed
           EVERY image        ai-svc + tutor-svc       agent-certification.yml)  scorecard digest,
           BY DIGEST,         digests from the                                   evidence-manifest
           NO eval gate)      digest-* artifacts;                                digest, provider/
                              provider/model from                                model, cert run id;
  agent-eval (PRE-IMAGE       vars.AGENT_EVAL_PROVIDER                           verify-release-
  signal only — NOT in        / vars.AGENT_EVAL_MODEL,                           manifest.mjs FAILS
  the release path;           FAIL if unset)                                     without them)
  artifact: agent-eval-
  preimage-scorecard)

agent-certification.yml (the certify job — the CERTIFICATION ENVIRONMENT)
────────────────────────────────────────────────────────────────────────────
(a) validate git_sha + digests + provider/model; provider API key REQUIRED;
    GHCR_PAT REQUIRED (missing registry credential FAILS certification —
    the only fallback is the workflow_dispatch-only debug input
    allow_missing_ghcr_pat, never available to workflow_call);
    imagetools inspect asserts BOTH digests exist in GHCR
(b) isolated docker network on the runner (hermetic, throwaway):
      docker run ghcr.io/artpromedia/aivo-ai-svc@<digest>     (NODE_ENV=production,
        owned gateway + read-only workload assertion, ephemeral INTERNAL_AI_TOKEN,
        owned AIVO_AGENT_MODELS_DECISION, enabled responsible-AI guardrails)
      docker run ghcr.io/artpromedia/aivo-tutor-svc@<digest>  (postgres + nats
        service containers supply its production boot minimum)
      wait for BOTH /health endpoints (fail closed)
(c) live eval THROUGH THE PRODUCTION HTTP SURFACE:
      AGENT_EVAL_TARGET_URL=http://127.0.0.1:18080 python3 -m pytest
        services/ai-svc/tests/agent_quality_eval
      every scenario turn = POST /api/ai/tutor-agent/turn (X-Internal-Auth);
      evidence.jsonl records the raw HTTP request/response per round-trip;
      the served model identity comes from the RESPONSES; scorecard records
      executionMode: "post-image-http" (status: unsealed)
(d) python3 scripts/ci/upload_agent_evidence.py
      → S3 put (SSE-KMS) at agent-eval/{gitSha}/{aiSvcImageDigest}/evidence.jsonl
      → agent-eval-evidence-manifest.json
      → SEALS the scorecard (status: certified, evidenceManifest embedded)
(e) pnpm agent:eval:verify (fail-closed, independent; rejects any
    executionMode other than post-image-http)
(f) sealed scorecard + evidence manifest published as the
    agent-certification-scorecard artifact (the caller's manifest job embeds
    sha256(scorecard file) + sha256(evidence-manifest file) into
    release-manifest.json as agentCertification.*)

deploy-staging.yml / deploy-production.yml
────────────────────────────────────────────────────────────────────────────
resolve / verify-promotion ─▶ verify-certification ─▶ publish-scorecard-secret ─▶ deploys
  verify-certification (every deployment job needs it) downloads the release
  manifest + sealed scorecard from the build run for the EXACT resolved sha
  and fail-closes on: missing scorecard, null/malformed digest, pre-image
  scorecard (executionMode), stale scorecard (gitSha != resolved sha), digest
  mismatch vs the images being deployed, tampered files (sha256 bindings).
  publish-scorecard-secret creates the agent-eval-scorecard Secret from the
  VERIFIED scorecard (production binds the `production` Environment first).
  Helm (agentScorecard.* in values-<env>-{ai,tutor}-svc.yaml) mounts it and
  injects AGENT_SCORECARD_PATH + AGENT_IMAGE_DIGEST (each service's OWN
  digest from .Values.image.digest).

runtime (pod boot)
────────────────────────────────────────────────────────────────────────────
ai-svc  (certification/verify.py):        AGENT_IMAGE_DIGEST == scorecard.aiSvcImageDigest
tutor-svc (certification/verify-scorecard.ts): AGENT_IMAGE_DIGEST == scorecard.tutorSvcImageDigest
both: schema-valid, status certified, executionMode post-image-http, GIT_SHA
match when set, every AGENT_ENABLED_TUTORS tutor "passed" — or REFUSE TO START
(production/staging; dev disables the flag in-process).
```

## The binding fields (schema v2)

### Certification runtime configuration

The runner must reach the real owned model gateway and responsible-AI service.
Set repository variables `AIVO_MODEL_GATEWAY_URL` (HTTPS),
`AIVO_SELF_HOSTED_MODELS` (comma-separated `aivo-*` IDs, no whitespace),
`AIVO_SELF_HOSTED_DEFAULT_MODEL` (a member of that allowlist), and
`RESPONSIBLE_AI_SVC_URL` (HTTPS). Set repository secrets
`AIVO_CONTENT_EVAL_WORKLOAD_TOKEN` (a model-plane-issued workload assertion)
and `INTERNAL_SERVICE_TOKEN` (matching responsible-ai-svc). The build workflow
explicitly forwards both secrets to certification. Do not generate a random
replacement for the workload assertion or use a static service token for
model-gateway authentication.

For the current dual-model path, set `AIVO_SELF_HOSTED_MODELS` to
`aivo-tutor,aivo-reasoner` and `AIVO_SELF_HOSTED_DEFAULT_MODEL` to `aivo-tutor`.
Certification refuses the legacy `aivo-educore` configuration. Decision/teach
use the tutor, plan uses the reasoner, and rollout remains internal-eval at zero
percent. These are routing inputs, not permission to serve the reasoner:
approved traffic bindings and model qualification remain mandatory.
The earlier `AGENT_CERT_MODEL_GATEWAY_URL` and `AGENT_CERT_WORKLOAD_TOKEN`
secret names remain fallbacks for direct access; private SSH mode obtains fresh
credentials at run time and needs neither stored token.

The assertion is held in a private runner directory, mounted read-only into
the exact ai-svc image, and removed during unconditional cleanup. Certification
keeps production boot guards, owned speech adapters, and responsible-AI
guardrails enabled. Missing configuration fails before Docker startup; an
exited container fails health polling immediately.

The scorecard and independent verifier pin the **owned serving model**
(`provider.name: aivo`), not the vendor `provider`/`model` inputs used for
governed modules. Evidence must still prove every response used that exact
owned model; changing the identity cannot waive model-drift verification.
Passing this configuration check does not prove service reachability,
workload authorization, or certification quality.

#### Interim Anthropic serving (`AIVO_CERTIFICATION_SERVING=anthropic-interim`)

While owned GPU serving is down, the repository variable
`AIVO_CERTIFICATION_SERVING=anthropic-interim` certifies on the image's
runtime Anthropic fallback (the same path staging/production run). The owned
configuration and gateway are still required and tried first; ai-svc
additionally gets `AIVO_ANTHROPIC_FALLBACK_*` scoped to the synthetic
`t_eval` tenant, and a synthetic `third_party_ai` consent is seeded in the
throwaway postgres. The scorecard and verifier then pin `provider.name:
anthropic` and `AIVO_CERTIFICATION_INTERIM_MODEL` (default
`anthropic/claude-opus-5`); every response must still come from that one
model. The run emits a warning and the summary discloses the mode. Delete the
variable (default `owned`) once owned serving is restored.

#### Graceful fallback (`AIVO_CERTIFICATION_SERVING=auto`)

`auto` starts the environment exactly like `anthropic-interim` but does not
pre-decide the serving model. A dedicated smoke step sends one synthetic turn:
if the owned pin (`AIVO_SELF_HOSTED_DEFAULT_MODEL`) serves it, the release is
certified on `aivo` exactly as in `owned` mode; if the owned GPUs cannot serve
(down, cold, or unreachable within the owned timeout) and the disclosed
fallback answers, the run warns "Owned GPUs not serving" and the scorecard and
verifier pin `anthropic` and `AIVO_CERTIFICATION_INTERIM_MODEL`. Any other
model, or no response at all, still fails closed, and the whole suite must
come from the single model the smoke observed. Because the owned attempt is
capped at a few seconds, switch the variable to `owned` once GPU serving is
steadily warm.

An Anthropic response rejected by the existing safety/schema validation gets
one corrective generation attempt with validation feedback, except for an
explicit provider refusal or content filter. The retry prompt names the
code-owned rejection reasons (failed stage codes and reply-contract field
rules, such as an over-long rationale) but never echoes the rejected text,
and reminds the model to use only the chosen action kind's fields.
Only a response that passes validation is served or counted; if the retry is
also rejected, the turn and certification still fail closed.

Agent replies must contain one final JSON object, not a draft followed by a
prose correction and another object. Action fields cannot be borrowed from
another action kind, even as empty strings. The readability ceiling also
applies to `remediate.focus`, `insert_scaffold.scaffold`, `advance.encouragement`,
and `say.text`; technical explanations belong in the audit-only `rationale`.
These producer instructions do not relax validation or the 0.75 pass threshold.
A prompt change requires a new image and fresh post-image certification.

### Private staging access (restricted SSH)

When the services are cluster-private, set repository variables
`AIVO_CERTIFICATION_SSH_HOST` (the approved bastion IPv4 address),
`AIVO_CERTIFICATION_SSH_HOST_KEY` (an independently verified known-host entry),
`AIVO_SELF_HOSTED_MODELS`, and `AIVO_SELF_HOSTED_DEFAULT_MODEL`. Store only the
**dedicated restricted** private key in `AIVO_CERTIFICATION_SSH_KEY`; never
upload the root/operator SSH identity. The build workflow explicitly forwards
this secret. The HTTPS/direct-credential mode above remains available when the
SSH host variable is unset.

On the bastion, install the staging bridge with
`bash scripts/ops/install-agent-certification-access.sh PUBLIC_KEY_FILE`
as root, with the adjacent `agent-certification-bridge.py` present. The installer
creates `aivo-certification`, a root-owned authorized-key file, a no-arguments
sudo rule for the fixed bridge, and an SSH Match rule. The account cannot open
a shell/PTY, use agent or Unix-socket forwarding, remotely forward ports, or
choose arbitrary destinations. It can forward only to `127.0.0.1:39080` and
`127.0.0.1:39081`. Independent approval and normal protected-branch checks still
apply to this code.

The staging trust ConfigMap must grant this exact subject both `invoke` and
`internal-eval`:

```json
{
  "issuer": "<the staging cluster's Kubernetes issuer>",
  "subject": "system:serviceaccount:aivo-staging:agent-certification",
  "scopes": ["invoke", "internal-eval"]
}
```

The bridge mints a one-hour assertion whose only audiences are
`model-serving:invoke` and `model-serving:internal-eval`. Do not add this
grant in production or to `ai-svc`: `internal-eval` is reserved for this
staging certification subject, and the gateway accepts it only when each
request declares synthetic traffic. Normal projected `ai-svc` tokens remain
invoke-only. The runner also denies unauthenticated invocation and read scope.

Two persistent systemd units, `aivo-certification-model` and
`aivo-certification-responsible-ai`, forward those loopback listeners through
the Kubernetes API to the two **staging** services. They do not expose public
ports or widen workload NetworkPolicies. This avoids treating node-to-pod
connectivity as equivalent to an allowed workload identity. `kubectl` remains
on the bastion; CI receives no kubeconfig or Kubernetes API credentials.

The forced command has no caller-selected arguments, environment, namespace,
service account, or secret names. It issues a one-hour
TokenRequest with exactly the `model-serving:invoke` and
`model-serving:internal-eval` audiences for
`system:serviceaccount:aivo-staging:agent-certification`, whose gateway
grant is exactly `invoke` and `internal-eval` and which has no Kubernetes
RBAC role. The installer upgrades an earlier invoke-only grant and refuses
any other existing grant. It returns that
assertion plus the staging responsible-AI credential over the encrypted SSH
session. CI masks both before exporting them. The assertion is refreshed in
the **same mounted inode** immediately before the bounded 45-minute live eval;
a responsible-AI credential rotation during the run fails closed.

The runner binds its SSH listeners only to its isolated Docker bridge,
health-checks both real services, and removes its SSH master, private files,
and Docker network during unconditional cleanup. HTTP on that private bridge
and the bastion loopback is permitted only for this exact pinned SSH transport;
direct gateway access must still use HTTPS. The live safety client also sends
the shared service identity and audience headers required by receiver-wide
service authentication.

For operator rollback, revoke the certification subject's gateway trust grant,
remove its dedicated SSH authorized key, and stop/disable the two
`aivo-certification-*` systemd units. Remove only the managed SSH include and
Match file, validate with `sshd -t`, and reload SSH; preserve unrelated operator
access. Do not remove the cluster issuer or other workloads' trust grants.
This path does **not** create or qualify a production model gateway, approve
a serving binding, or waive any certification threshold.

Run **Agent Certification - Runtime Access Preflight** to validate this setup
without starting a model. It checks service health, invoke authentication with
an unknown model ID (rejected before any runtime access), unauthenticated and
read-scope denials, and a fresh assertion in the same mounted inode. Cleanup
always closes the private tunnel and removes runner credentials. A successful
preflight is not model readiness: an empty deployment registry still blocks
real certification, and no reasoner serving authorization is implied.
The existing **Agent Certification** dispatch also supports
`runtime_access_only=true` to run this same diagnostic job from a reviewed
branch. Image inputs are unused in that mode. The option is absent from
`workflow_call`, so Build & Publish Artifacts cannot use it to skip certification
or obtain a scorecard.

Before the full 42-turn behavioural suite, the release workflow runs one
synthetic tutor turn through the exact image, gateway, workload identity and
responsible-AI path. It must return a live model round-trip matching
`AIVO_SELF_HOSTED_DEFAULT_MODEL`; fallback, no deployment, authorization
failure or model drift stops the release before the longer evaluation. This
smoke is an availability/configuration gate, not a quality pass or serving
approval. The full sealed scorecard and its existing threshold remain
mandatory.

Schema source of truth: `services/ai-svc/src/ai_svc/certification/scorecard.py`.
JSON Schema rendering: [`agent-eval-scorecard.schema.json`](./agent-eval-scorecard.schema.json).

| Field | Binds the run to | Invalidated by |
|---|---|---|
| `executionMode` | HOW the suite executed: `post-image-http` (turns went through the RUNNING image's `POST /api/ai/tutor-agent/turn`) vs `in-process` (checkout import — PR signal/local dev only) | anything except `post-image-http` is rejected by the sealer, the CI verifier, the manifest builder/verifier, and both boot verifiers — a pre-image scorecard can never certify a release |
| `gitSha` | the exact commit | any new commit |
| `aiSvcImageDigest` | the exact ai-svc image (`sha256:<64 hex>`, from build-artifacts) | **any rebuild** — even of identical source — and any image mutation |
| `tutorSvcImageDigest` | the exact tutor-svc image | same |
| `provider {name, model, modelVersion?}` | the pinned owned serving model that made every decision | switching provider/model (verifier `--expect-provider/--expect-model`) |
| `promptVersions` | the full `PROMPT_VERSIONS` registry (`ai_svc/prompts/versions.py`) at eval time | any prompt bump (versions are re-read from the working tree at verify time) |
| `corpusSha256` | canonical STRUCTURAL serialization of scenarios + tutor roster + personas + rubric + threshold (`tests/agent_quality_eval/corpus.py`) | any content change to the eval corpus (reformatting does **not** churn it) |
| `scenarioSha256` | the ordered scenario definitions only (ids, observations, acceptable/unacceptable sets, …) | any scenario edit |
| `orchestratorSha256` | the agent-loop SOURCE (`ai_svc/agent/*.py`, sorted, LF-normalized) | any edit to the loop/actions/prompts/tiering code |
| `evidenceSha256` | the raw-evidence JSONL (one line per live round-trip, full request + response) | any evidence tampering |
| `evidenceManifest {bucket, key, sha256}` | the uploaded evidence object + the manifest file written at sealing (`sha256` = hash of the manifest file; the manifest itself records the evidence hash, size, encryption mode/key fingerprint, and upload time) | manifest tampering; missing = never sealed |
| `passThreshold`, `tutors{status, score, hardFail, runs[]}` | the per-tutor verdicts (0.75 + zero-unacceptable-actions) | — (consumed by the per-tutor runtime gate) |
| `status` | `certified` \| `unsealed` \| `uncertified-local` | anything except `certified` certifies nothing |

**The operational rule in one sentence: certification is a property of an exact image digest —
a rebuilt, re-tagged, or mutated image has a different digest and is uncertified by
construction; re-run the workflow to certify it.**

## The pieces

| Piece | Path | Role |
|---|---|---|
| Live eval suite | `services/ai-svc/tests/agent_quality_eval/` | Runs the 4 behavioural scenarios × 14 tutors. **HTTP mode** (`AGENT_EVAL_TARGET_URL` set — the certification mode): every turn is a `POST /api/ai/tutor-agent/turn` to the RUNNING ai-svc image; evidence records the raw HTTP request/response and the served model comes from the responses; never skips — an unreachable/unauthenticated target is a hard failure. **In-process mode** (no target URL — PR pre-image signal / local dev only): turns go through the checkout's `run_turn`; skips without a key (never fakes a verdict). |
| HTTP turn runner | `services/ai-svc/tests/agent_quality_eval/http_runner.py` | Stdlib-only transport for HTTP mode: X-Internal-Auth via `AGENT_EVAL_INTERNAL_AI_TOKEN`, one `model_round_trip` evidence line per response that reports a served model (a turn with no served model is recorded as `http_turn_no_model` and can never satisfy the verifier's live-round-trip requirement). |
| Corpus canonicalizer + hash CLI | `services/ai-svc/tests/agent_quality_eval/corpus.py` | `canonical_corpus_bytes()` / `scenario_sha256()` / scoring rubric; `python3 …/corpus.py --json` recomputes working-tree hashes for the verifier. |
| Schema + sealing | `services/ai-svc/src/ai_svc/certification/scorecard.py` | Single source of truth. `AGENT_EVAL_REQUIRE_IMAGE_DIGEST=1` ⇒ creation **raises** on null/missing/malformed gitSha, image digests, provider.model, hashes, or an `executionMode` other than `post-image-http`. Unset (local dev) ⇒ hashes still computed, status `uncertified-local`, which nothing ever accepts as certification. `seal_scorecard()` also refuses in-process scorecards. |
| Evidence uploader/sealer | `scripts/ci/upload_agent_evidence.py` (boto3) | Uploads evidence with required server-side encryption: SSE-KMS by default, or SSE-C for providers such as Hetzner Object Storage. The object key is `agent-eval/{gitSha}/{aiSvcImageDigest}/evidence.jsonl`; SSE-C manifests retain only a SHA-256 key fingerprint, never the customer key. Missing configuration or any client error exits non-zero and never writes a sealed scorecard (regression-tested). |
| CI verifier | `scripts/ci/verify-agent-scorecard.mjs` (`pnpm agent:eval:verify`) | Zero-dep Node, modeled on `verify-release-manifest.mjs`. Validates schema v2 completely; digest regex; `--git-sha` match; **rejects `uncertified-local`**; **rejects any `executionMode` other than `post-image-http`** (a pre-image scorecard can never certify a release); rejects scripted/fallback/non-live evidence and any (tutor, scenario) run with zero live round-trips whose `response.model` matches `provider.model`; recomputes corpus/scenario/orchestrator hashes + prompt versions from the working tree; verifies `evidenceSha256` against the local evidence file, or the manifest hash chain when the evidence is remote. |
| Certification workflow | `.github/workflows/agent-certification.yml` | Invoked AUTOMATICALLY by build-artifacts (`workflow_call`); manual dispatch remains for re-runs/debugging. Boots the exact images by digest in an isolated docker network (postgres + nats service containers for tutor-svc's boot minimum), health-gates them, then runs order (a)–(f) above; **no `continue-on-error` anywhere**; fails if the provider key, GHCR_PAT, or evidence-store secrets are absent. |
| Release wiring | `.github/workflows/build-artifacts.yml` (`certification-inputs`, `certify`, `manifest`) | Extracts the exact pushed ai-svc/tutor-svc digests from the `digest-*` artifacts, pins provider/model from repo variables `AGENT_EVAL_PROVIDER` / `AGENT_EVAL_MODEL`, calls the certification workflow, and embeds the sealed result into the release manifest. Supported providers are Anthropic, OpenAI, and Gemini. The workflow's own default is `anthropic` / `anthropic/claude-opus-5`, tracking the head of ai-svc's `MODEL_PRIORITY`. **Repo variables outrank that default**, so a release can certify a model that appears nowhere in the source tree — check `AGENT_EVAL_PROVIDER` / `AGENT_EVAL_MODEL` in repo settings before concluding which model a given release was certified against. |
| Manifest embedding | `scripts/ci/build-release-manifest.mjs` / `scripts/ci/verify-release-manifest.mjs` | The manifest's `agentCertification` block carries `scorecardSha256` (sha256 of the sealed scorecard file), `evidenceManifestSha256`, `provider{name,model}`, `executionMode`, `workflowRunId`, and both image digests. The builder refuses unsealed/pre-image/stale/mismatched scorecards; the verifier fails when the block is missing/malformed or its digests don't match the manifest's ai-svc/tutor-svc component digests, and (with `--scorecard`/`--evidence-manifest`) hash-binds the actual files. |
| Deploy gates | `deploy-staging.yml` / `deploy-production.yml` (`verify-certification`, `publish-scorecard-secret`) | Every deployment job needs `verify-certification`, which downloads the build run's manifest + sealed scorecard for the exact resolved sha and runs BOTH verifiers (fail-closed on missing scorecard, malformed digests, pre-image executionMode, stale sha, digest mismatch). `publish-scorecard-secret` then creates the `agent-eval-scorecard` Secret from the verified file (production requires reviewer approval first). |
| Helm mount | `infra/helm/aivo-service` (`agentScorecard.*`; enabled in `values-{staging,production}-{ai,tutor}-svc.yaml`) | The chart mounts the Secret read-only and injects `AGENT_SCORECARD_PATH` + `AGENT_IMAGE_DIGEST` (from `.Values.image.digest`, which the chart already uses to pin the pod image — same digest, one source; each service therefore receives its OWN digest). Default disabled for all other services; render fails closed if enabled without `image.digest`/`secretName`. |
| ai-svc boot verification | `services/ai-svc/src/ai_svc/certification/verify.py` (wired in `main.py`) | Flag on ⇒ requires mounted scorecard, `AGENT_IMAGE_DIGEST == scorecard.aiSvcImageDigest`, schema-valid `certified` with `executionMode post-image-http`, `GIT_SHA` match when set, and status `passed` for every tutor in `AGENT_ENABLED_TUTORS`. Any mismatch: production/staging **refuse to start**; dev logs and disables agentic mode in-process. |
| tutor-svc boot verification | `services/tutor-svc/src/certification/verify-scorecard.ts` (wired in `src/index.ts` `buildApp`) | Same rules, bound to tutor-svc's OWN image digest: `AGENT_IMAGE_DIGEST == scorecard.tutorSvcImageDigest`. |
| Seam regression gate | `scripts/check-agentic-release.mjs` (`pnpm agentic:release`) + `scripts/ci/__tests__/release-dag-seams.test.mjs` | Fails when: matrix-build is gated on the pre-image eval again; build-artifacts stops calling agent-certification.yml; a deploy workflow loses its verify-certification gate; the verifier loses the executionMode rejection; or the GHCR step regrows an `exit 0` skip path. |

## Runtime env contract (both services)

| Env | Set by | Meaning |
|---|---|---|
| `AIVO_FEATURE_TUTOR_AGENTIC_MODE` | environment config | The gate only engages when truthy; OFF ⇒ verification is a no-op. |
| `AGENT_SCORECARD_PATH` | Helm (`agentScorecard.mountPath`/`fileName`) | Mounted sealed scorecard. Absent with the flag on ⇒ refuse (prod/staging). |
| `AGENT_IMAGE_DIGEST` | Helm (`.Values.image.digest`) | The running image's own digest. Absent/null in production with the flag on ⇒ refuse. |
| `GIT_SHA` | deploy (optional) | When set, must equal `scorecard.gitSha`. |
| `AGENT_ENABLED_TUTORS` | environment config | Comma list; every listed tutor must be `passed` in the scorecard. |

## Local development

Run the eval locally with a key and NO `AGENT_EVAL_REQUIRE_IMAGE_DIGEST`:
outputs land in `.sweep/agent-eval-evidence/` (gitignored) and the scorecard is stamped
`uncertified-local`. That artifact is useful for iterating on scenarios — and is rejected by
`pnpm agent:eval:verify`, by both boot verifiers, and by the sealer. Do not commit scorecards;
the schema example in this directory is the only sanctioned copy and is uncertified by
construction.

## Offline regression tests (no model key)

- `python3 -m pytest services/ai-svc/tests/test_certification.py -q` — creation fail-closed
  rules (incl. the executionMode/pre-image refusals), hash stability/sensitivity, sealing
  rules, boot verification (incl. the unsafe-response → `hardFail` → refusal path), uploader
  via moto, and the evidence-store-unavailable paths (missing env / boto3 client error exit
  non-zero and never seal).
- `python3 -m pytest services/ai-svc/tests/agent_quality_eval/test_http_runner.py -q` — the
  HTTP execution mode against a stub server: raw request/response evidence, response-derived
  model identity, auth/HTTP-error/unreachable fail-closed paths, no-model turns never counted
  as live round-trips.
- `pnpm agent:eval:verify:test` — the Node verifier against constructed sealed fixtures
  (schema/digest/drift/evidence/executionMode rejections + happy path).
- `node --test scripts/ci/__tests__/verify-release-manifest.test.mjs` — the manifest
  builder/verifier certification bindings (missing block, malformed hashes, wrong/mismatched
  digests for both services, pre-image executionMode, stale sha, tampered/missing files).
- `node --test scripts/ci/__tests__/release-dag-seams.test.mjs` — static workflow seams
  (build-first, automatic certify call, GHCR step has no `exit 0` skip path in release mode,
  deploy gates wired, no continue-on-error).
- `pnpm --filter @aivo/tutor-svc test` — includes
  `tests/certification-verify-scorecard.test.ts` (the boot mirror, incl. executionMode).
- `pnpm agentic:release` — the seam gate (`scripts/check-agentic-release.mjs`), including the
  release-DAG checks described above.

## What the automatic release path requires (secrets/variables)

1. A provider API key (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `GEMINI_API_KEY`) in the repo's Actions secrets —
   injected into the ai-svc container under certification, never handed to pytest.
2. `GHCR_PAT` with package read — **REQUIRED**: the certify job pulls the exact digests and
   existence-checks them; a missing registry credential FAILS certification (the
   `allow_missing_ghcr_pat` debug input exists only on manual dispatch, never for the release
   path).
3. A durable S3-compatible evidence store. AWS KMS mode uses
  `AGENT_EVAL_EVIDENCE_BUCKET`, `AGENT_EVAL_EVIDENCE_KMS_KEY_ID`, and
  `AGENT_EVAL_AWS_*`. Hetzner Object Storage uses the same boto3 credential names plus
  `AGENT_EVAL_EVIDENCE_ENDPOINT_URL=https://hel1.your-objectstorage.com`,
  `AGENT_EVAL_AWS_REGION=hel1`, `AGENT_EVAL_EVIDENCE_ENCRYPTION=sse-c`, and a
  64-hex/32-byte `AGENT_EVAL_EVIDENCE_SSE_C_KEY`. Hetzner supports SSE-C, not SSE-KMS;
  the key must be retained because the service discards it after encrypting each object.
  Any missing encryption or storage setting fails the run and nothing is sealed.
4. Repo **variables** `AGENT_EVAL_PROVIDER` and `AGENT_EVAL_MODEL` pinning the certified
  provider/model. They are OPTIONAL and they OUTRANK the workflow's documented defaults
  (`anthropic` / `anthropic/claude-opus-5`, which track the head of ai-svc's
  `MODEL_PRIORITY`): leaving them unset certifies on the default rather than failing the
  release. Because a repo variable is invisible from the source tree, check repo settings
  before concluding which model a given release was certified against.
   Whichever provider wins, its key secret must be present **and funded**. The job fails
  closed on a missing key, and a depleted account surfaces as a certify failure
  (`gateway_error`, HTTP 429) — never as a fallback to another provider, because the
  certified model is pinned precisely so the tier chain cannot silently substitute one.
  Both providers have hit this: the Gemini pin was itself a workaround for an Anthropic
  credit shortage, and it later failed the same way when the Gemini balance ran out.
  Switching providers moves the funding requirement; it does not remove it.
5. `AGENT_ENABLED_TUTORS` set per environment — the scorecard Secret and digest
   envs are wired by the deploy workflows and Helm values, and pre-deploy
   (`verify-certification`) verifies every enabled tutor passed before rollout.

Until certification passes for a build, no release manifest exists and staging/production
deploys are blocked by `verify-certification`. Even with the rollout flags committed ON, pods
fail closed at boot if the mounted sealed scorecard is missing, stale, digest-mismatched,
or shows any enabled tutor other than `passed`.

## Enablement

- **Baseline certification evidence:** `main` build run `43884430886` (job
  `133387331754`, commit `d4c36e9e`) sealed a `post-image-http` agent scorecard
  under `AIVO_CERTIFICATION_SERVING=auto` on the disclosed interim Anthropic
  model because owned GPU serving was unavailable. All 14 tutors passed the 0.75
  threshold over seven live scenarios each with zero hard fails (`pixel` and
  `atlas` scored 0.857, six of seven; the other twelve scored 1.0). Every merge to `main`
  re-certifies against its new image digests automatically in `Build & Publish
  Artifacts` → `agent-certification.yml`.
- **Committed configuration (`infra/k8s/base/enterprise/feature-flags-configmap.yaml`,
  `infra/helm/aivo-service/values-{staging,production}-{tutor,ai}-svc.yaml`):**
  - `AIVO_FEATURE_TUTOR_AGENTIC_MODE: "true"` in `aivo-enterprise-flags`
    (mounted non-optionally by both `tutor-svc` and `ai-svc`).
  - `TUTOR_AGENTIC_ENABLED: "1"` and `AGENT_ENABLED_TUTORS:
    nova,sage,spark,chrono,pixel,echo,harmony,atlas,cadence,vigor,lingua,forge,compass,muse`
    in both `tutor-svc` and `ai-svc` Helm `env` maps for `staging` and `production`.
- **Pre-deploy and drift gates:** `scripts/ci/check-agent-enabled-tutors-scorecard.mjs`
  runs in `verify-certification` (`deploy-staging.yml` and `deploy-production.yml`)
  to fail deployment before rollout if any enabled tutor is missing, failed, or
  hard-failed in the sealed scorecard. `scripts/ci/check-guardrail-flags-render.mjs`
  and `ci.yml` enforce lockstep parity between `tutor-svc` and `ai-svc`.
- **Rollback & full gate trace:** See
  [`docs/release/k12-7-agentic-enablement.md`](../release/k12-7-agentic-enablement.md)
  for the full gate trace (model tier routing, third-party AI consent & fallback
  behavior, tenant/tutor switches, web/mobile `/api/tutor/agent/*` entry points,
  reachable K12-7 packs, instant rollback via `AIVO_FEATURE_TUTOR_AGENTIC_MODE`,
  and owner-only environment/approval actions).

