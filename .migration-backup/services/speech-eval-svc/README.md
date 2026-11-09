# speech-eval-svc

Lightweight Fastify service that evaluates learner voice recordings:
ASR transcript + pronunciation/fluency scores.

## Endpoint

```
POST /api/speech-eval/evaluate
Content-Type: multipart/form-data

Fields:
  audio       — binary audio blob (webm, mp4, ogg, …)
  targetText  — the phrase/passage the learner was asked to say
  language    — BCP-47 code, e.g. "en-US" or "es-MX"
```

### Response

```json
{
  "transcript": "Sunday Monday Tuesday",
  "scores": {
    "pronunciation": 82,
    "fluency": 78,
    "perWord": [{ "word": "sunday", "score": 85 }, ...]
  },
  "degraded": true,
  "language": "en-US"
}
```

`degraded: true` is returned whenever mock scores are used (see below).

## Feature flag

| `SPEECH_EVAL_MODE` | Behaviour                                                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `mock` (default)   | Returns deterministic mock scores with `degraded: true`. No Whisper or cloud ASR required. Use this until real hosting is provisioned. |
| `live`             | Transcribes through the configured ASR provider (below) and scores against `targetText`; refuses (503, no fabricated scores) when it is unavailable. |

## ASR provider (live mode)

Learner audio never leaves this service toward a hosted vendor directly.
The only transcription backend is ai-svc's governed route
(`POST /api/ai/transcribe`), reached over the shared internal-service
credential; ai-svc applies self-hosted-first routing policy, the per-tenant
budget ledger and a routing receipt (modality / provider / model / tenant /
byte counts — never the audio).

| Variable            | Meaning                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| `ASR_PROVIDER`      | `ai-svc` (the only live provider). Unset → `NullProvider` (503). `openai` / `azure` are retired and resolve to `NullProvider` with reason `direct_hosted_asr_removed_use_ai_svc`. |
| `AI_SVC_URL`        | ai-svc base URL (defaults to `http://localhost:3004` outside production).                            |
| `INTERNAL_AI_TOKEN` | The `X-Internal-Auth` shared secret (dev fallback outside production; required in production).      |

The tenant charged for the call is the caller's verified JWT `tenantId`, or
the `x-tenant-id` a peer service sends with its `x-service-token`. Without a
tenant the provider refuses (`tenant_required`) — no egress is ever
attributed to an invented tenant.

## Development

```bash
SPEECH_EVAL_MODE=mock pnpm dev
```

Service starts on port `3080` (override with `SPEECH_EVAL_PORT`).

Swagger UI: http://localhost:3080/docs
