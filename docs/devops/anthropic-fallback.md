# Temporary Anthropic fallback in staging and production

The production and staging ai-svc Helm overlays enable a temporary Anthropic
bridge. Healthy owned inference stays first. Eligible text requests wait at
most five seconds for owned inference, then make one Anthropic call with a
30-second deadline and SDK retries disabled. Production uses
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
| `AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS` | Default 5; finite, positive, maximum 60. |
| `AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS` | Default 30; finite, positive, maximum 120. |
| `AIVO_ANTHROPIC_FALLBACK_TENANTS` | Optional comma-separated allowlist; empty permits all otherwise eligible tenants. |

| `AIVO_AI_KILL_SWITCH` | Global AI kill switch (B8). Unset, empty, `0`, `false`, `off` or `no` is off (today's behaviour). `1`, `true`, `on`, `yes` or any unrecognised value engages it: ai-svc sends nothing to any model, owned or hosted (gateway text calls, the Anthropic fallback, the legacy chains, OCR, owned media, shadow fan-out). Text routes answer the existing retryable 503 `dependency-unavailable` envelope (`AiKillSwitchEngaged`, a `SelfHostedUnavailable`); OCR and media answer their own typed refusals with reason `ai_kill_switch_engaged`. Read on every call; not a boot check. |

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
