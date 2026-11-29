# Temporary Anthropic fallback in staging and production

The production and staging ai-svc Helm overlays enable a temporary Anthropic
bridge. Healthy owned inference stays first. Eligible text requests give owned
inference the owned-first timeout of their surface (see "Owned-first timeout
per surface" below), then make one Anthropic call with a 30-second deadline
and SDK retries disabled. Production uses
`anthropic/claude-sonnet-4-6` and staging uses `anthropic/claude-opus-5`,
both priced in the existing gateway price table.

## Deploy for the investor demonstration

1. Confirm `ANTHROPIC_API_KEY` exists in the namespace's existing secret
   imports (`aivo-common-env` / `ai-common-secrets`); use the secret manager.
   Do not put a key in Git, the frontend, a prompt, or this values file.
   The shared production ExternalSecret already maps the Anthropic key.
2. Merge the change, build ai-svc, and promote its digest through the existing
   staging and production release workflows. The enabled flag is valid in
   production; this change does not remove the release evidence gates or
   owned-plane configuration required at boot. Enabled fallback with a missing
   key, unpriced model, or invalid timeout refuses to boot.
3. Check ai-svc rollout readiness and that the deployed image is the new
   digest. Key presence alone, or an HTTP health 200, does not prove inference.
4. Use an existing synthetic demonstration learner with an active recorded
   `third_party_ai` permission. Run the real learner tutor conversation from
   the application. Ask for a nature-based explanation, then a follow-up that
   depends on the previous turn. Confirm both replies render and the follow-up
   preserves the conversation.
5. Verify the routing receipt: the served model must be the configured
   Anthropic model when owned serving is unavailable, the pool must be
   `hosted-fallback`, validation must pass, and tenant spend must increase.
   When owned inference is healthy, an owned model is the expected result.
   Exercise fallback under an isolated staging outage; do not disable healthy
   production models merely to force a test.
6. Exercise the same demo path after production rollout. A live provider call
   is required to confirm model access, key validity, outbound HTTPS, and
   latency. The automated suite uses a fake upstream and does not prove those.

## Configuration

| Variable | Behavior |
| --- | --- |
| `AIVO_ANTHROPIC_FALLBACK_ENABLED` | Off in application defaults; explicitly on in both ai-svc Helm overlays. |
| `AIVO_ANTHROPIC_FALLBACK_MODEL` | Required explicit `anthropic/` model with an existing price-table entry. |
| `ANTHROPIC_API_KEY` | Required secret when enabled. |
| `AIVO_OWNED_FIRST_TIMEOUT_SECONDS` | One owned-first timeout per surface, for both hosted paths. See the next section. Replaces `AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS` and `AIVO_TEST_BRIDGE_OWNED_TIMEOUT_SECONDS`; ai-svc refuses to boot if either is still set. |
| `AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS` | Default 30; finite, positive, maximum 120. |
| `AIVO_ANTHROPIC_FALLBACK_TENANTS` | Required comma-separated allowlist, from Vault. Unset or empty permits no tenant (`anthropic_fallback.py`, `AnthropicFallbackConfig.allows`). With the fallback enabled, an empty list, no test bridge and no owned traffic binding, ai-svc refuses to boot (release blocker B1). |

| `AIVO_AI_KILL_SWITCH` | Global AI kill switch (B8). Unset, empty, `0`, `false`, `off` or `no` is off (today's behaviour). `1`, `true`, `on`, `yes` or any unrecognised value engages it: ai-svc sends nothing to any model, owned or hosted (gateway text calls, the Anthropic fallback, the legacy chains, OCR, owned media, shadow fan-out). Text routes answer the existing retryable 503 `dependency-unavailable` envelope (`AiKillSwitchEngaged`, a `SelfHostedUnavailable`); OCR and media answer their own typed refusals with reason `ai_kill_switch_engaged`. Read on every call; not a boot check. |

## Owned-first timeout per surface

`AIVO_OWNED_FIRST_TIMEOUT_SECONDS` says how long the owned model gets before
the hosted backup is considered, for a request that may use it. It holds one
value per surface:

```text
AIVO_OWNED_FIRST_TIMEOUT_SECONDS="tutoring=5,hints=5,explanations=5,lesson_generation=150,other=5"
```

| Surface | Requests | Staging | Production | Why |
| --- | --- | --- | --- | --- |
| `tutoring` | `tutor_conversation`, `encouragement` | 5 s | 5 s | The wait a learner had before this setting existed. |
| `hints` | `hint`, and every homework coaching call | 5 s | 5 s | Same. |
| `explanations` | `curriculum_question`, `complex_stem`, `multi_step_reasoning`, `misconception_diagnosis`, `grade_level_rewrite`, `accessibility_adaptation`, `summarization`, `translation` | 5 s | 5 s | Same. Raise it only with measured owned latency from shadow serving: the routing policy budgets 10 to 30 s for these tasks (`routing/policy.py`, `LATENCY_BUDGET_MS`). |
| `lesson_generation` | lesson, practice and leveling generation (by purpose, prompt family or task type) | 150 s | 150 s | The owned runtime deadline (`AIVO_MODEL_RUNTIME_TIMEOUT_SECONDS: "150"` in `values-staging-model-serving-svc.yaml`). At 5 s every owned generation for a bridge tenant was cut off and sent to Anthropic. |
| `other` | any task not listed above | 5 s | 5 s | The previous default. |

Rules, all enforced in `services/ai-svc/src/ai_svc/services/owned_first_timeout.py`
and `llm_gateway.generate_completion`:

- A bare number applies to every surface. A surface that is not named keeps
  5 s. Values must be greater than 0 and at most 600.
- A malformed value, an unknown surface, or either replaced knob still being
  set refuses boot.
- The timeout applies only when the request may use a hosted path (tenant
  listed, purpose allowed, caller did not veto). Otherwise the owned call has
  no clock here; its own deadlines bound it.
- When the timeout fires, the gateway reads the learner's consent before it
  gives up the owned call. If consent is missing, or the request carries no
  learner reference, the owned generation is kept and awaited. Before this
  change such a learner lost a slow owned answer and then got a refusal.
- Every fired timeout is counted in `aivo_owned_first_timeout_total` with the
  labels `surface` and `outcome` (`hosted_backup` or `owned_kept`). A kept
  generation is also logged as `owned_first_wait_extended` with the surface
  and the refusal code, and no tenant or learner identifier.

Today no owned model serves a learner in either environment (staging sets
`AIVO_SELF_HOSTED_FIRST: "off"`; production's signed ceilings cap both
models), so the owned call is skipped or refused at once and these values
cost nothing. They matter from the first owned traffic binding.

## Checking the tenant lists and consent records

The tenant lists arrive from Vault and consent lives in the web database, so
neither can be read from the repository. Run the read-only check inside an
ai-svc pod of the environment in question:

```bash
kubectl -n aivo-staging exec deploy/ai-svc -- python -m ai_svc.ops.hosted_tenant_consent_check --environment staging --expect-bridge-tenants '*' --expect-fallback-tenants ''
```

`deploy/ai-svc` is an assumption about the Helm release name: confirm it with
`kubectl -n aivo-staging get deploy`. The image sets `PYTHONPATH=/app/src`
(`docker/Dockerfile.python-service`), which is what lets `python -m ai_svc...`
resolve; the command has been run against a local PostgreSQL, not inside a
pod.

Pass the lists you intend (`--expect-fallback-tenants`, `--expect-bridge-tenants`:
comma-separated ids, `''` for none, `'*'` for the staging wildcard, or
`@file`). The command reports, per listed tenant, how many learners the
consent database holds and how many have an active guardian `third_party_ai`
consent, using the same reading of the `scope` column as the per-request
gate. It prints tenant ids and counts only: no learner id or name, no key,
no connection string. It opens the database read-only and runs two `SELECT`
statements.

Exit status 0 means nothing was found. 1 means findings, listed at the end:
a list that differs from the intended one, an enabled path with an empty
list, `*` in production, a listed tenant with no learner (a mistyped id or
the wrong database), learners without consent, a consent that names a
learner missing from the directory, a closed hosted window with the bridge
still enabled, or a replaced timeout knob. 2 means the check could not be
completed (the named environment does not match the pod, or the database is
not reachable). For production, the namespace is `aivo-prod` and the owner or
an operator runs it; `--environment production` refuses to report from a pod
whose settings are not production.

There is deliberately no hard self-hosted-only boot guard while this
temporary fallback is in use (owner decision B8, 2026-11-15); the kill
switch above is the emergency lever for all AI traffic. To engage it, set
`AIVO_AI_KILL_SWITCH=1` on the ai-svc deployment through the platform's
normal emergency change process and restart the pods; unset it (or set
`0`) to resume. Persist the value in the ai-svc Helm overlay if it must
survive the next deploy.

Disabling the flag requires an ai-svc environment update/rollout. Set
`AIVO_ANTHROPIC_FALLBACK_ENABLED=false` in both overlays and redeploy when
the owned models are serving reliably. Keep the strict owned-plane chains
unchanged. For an immediate operator kill switch, update only this deployment
environment variable using the platform's normal emergency change process,
then persist the disabled value in Git so the next deploy retains it.

## Scope and controls

- Eligible routes include tutor chat, lesson/practice generation, discovery
  chapters, and other text gateway calls carrying a task routing context.
  Learner profile and interest prompts are retained; no fabricated educational
  answer is substituted when inference fails.
- Unclassified gateway calls, formal assessments, learning-path decisions,
  IEP adaptations/high-impact contexts, and queued human reviews stay on their
  existing owned/review paths. This bridge does **not** make fresh baseline or
  IEP onboarding work while their owned models are unavailable. Prepare an
  existing demonstration learner; do not claim an end-to-end onboarding pass.
- Strict `generate_completion_self_hosted` callers remain strictly owned,
  including certification, syllabus/skill mapping and media paths. This is a
  text fallback; ASR, TTS, images and video are not rerouted to Anthropic.
- Explicit `hosted_allowed=False`, budget denials, terminal guardrail refusals,
  provider safety breakers, and validation failures never authorize fallback.
- Learner-linked requests without a trusted permission assertion re-read the
  active, non-revoked `third_party_ai` scope, scoped by tenant and learner,
  before egress. Missing/failed consent reads deny egress. There is no positive
  permission cache. The brain route retains its existing verified consent gate.
- Anthropic replies run the existing educational validation stages, caller
  contract validator and JSON schema check. Truncated, refused, empty, unsafe,
  PII-bearing or contract-invalid outputs are not served. Paid invalid replies
  still count toward the tenant ledger and receive a failed routing receipt.
- Known direct identifiers detected by the existing PII patterns block prompt
  transfer before the vendor call. This pattern check is not a guarantee of
  complete anonymization; use a synthetic demonstration learner.
- Tenant identity and a budget check are mandatory before vendor egress.
  Charges round up fractional cents; missing usage uses a conservative request
  ceiling. The existing ledger is post-call accounting, not an atomic spend
  reservation: parallel requests can cross the cap, and database degradation
  retains its existing per-replica behavior.
- Vendor responses are labeled `self_hosted=false` and `hosted-fallback`, with
  the real Anthropic model and validation receipt. They never get an AIVO
  artifact/deployment identity or an owned-model certification claim. Failed
  vendor calls return a sanitized retryable error that does not claim that no
  third party was contacted.

## Handoff to Claude Code or Devin

```text
Deploy the reviewed temporary Anthropic fallback change to AIVO staging, then
production using the repository's existing digest-pinned release workflows.
Verify the actual namespace secret contains ANTHROPIC_API_KEY without printing
it. Keep the enabled flag, selected model and deadlines from the ai-svc overlays.
Keep all existing release gates and learner consent checks. Run the real tutor
conversation with an existing synthetic, consented demo learner, including a
nature-based explanation and a follow-up. Check the Anthropic routing receipt,
validation verdict, tenant accounting and frontend rendering. Report deployed
image digest and evidence of a successful real provider call; if a gate, key,
consent or network requirement blocks it, report the concrete blocker and do
not label the demo ready. Do not change certification records or fabricate
learner responses. Once owned serving is verified, set the fallback enable
flag false in both overlays and roll ai-svc again.
```
