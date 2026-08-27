# speech-eval-svc

Lightweight Fastify service that evaluates learner voice recordings:
ASR transcript + pronunciation/fluency scores.

## Endpoints

```
POST /api/speech-eval/evaluate
Content-Type: multipart/form-data

Fields:
  audio       — binary audio blob (webm, mp4, ogg, …)
  targetText  — the phrase/passage the learner was asked to say
  language    — BCP-47 code, e.g. "en-US" or "es-MX"
```

```
GET /api/speech-eval/capabilities
```
Reports the active `mode` (`live`/`mock`), the bound ASR provider identity,
per-language capability state (`live | degraded | unavailable | unsupported`
— closed union), the scoring-method identity/version/grade, and the audio
retention posture. Everything in this response is derived from real
config/bindings; nothing is fabricated. Use this to detect degraded/mock
state instead of guessing from a single request's `degraded` flag.

### `/evaluate` response

```json
{
  "transcript": "Sunday Monday Tuesday",
  "scores": {
    "pronunciation": 82,
    "fluency": 78,
    "perWord": [{ "word": "sunday", "score": 85 }, ...]
  },
  "degraded": false,
  "state": "live",
  "language": "en-US",
  "provenance": {
    "provider": "openai-whisper",
    "model": "whisper-1",
    "asrConfidence": 0.91,
    "scoringMethod": {
      "id": "token-set-coverage-heuristic",
      "version": "1.0.0",
      "grade": "degraded",
      "description": "..."
    }
  }
}
```

`state` is one of:

| state | meaning |
| --- | --- |
| `live` | A real ASR transcript was scored (via the coarse token-set heuristic — see `scoringMethod.grade`, always `"degraded"` today; no phoneme-level scoring exists yet). |
| `degraded` | Explicit dev/test mock scores (`SPEECH_EVAL_MODE=mock`). Never served in production. |
| `not-enough-evidence` | A real ASR transcript came back, but its own confidence was below `SPEECH_EVAL_MIN_ASR_CONFIDENCE` (default 0.4) — `scores.pronunciation`/`fluency` are `null`, never a fabricated low score. |
| `unavailable` | No usable ASR result (missing/failed provider, or mock reached in production by mistake) — HTTP 503, never a fabricated score. |

`degraded: true` is kept for existing callers and is set on both `degraded`
and `not-enough-evidence` states (i.e. "do not treat this number as a
trustworthy measurement").

## Mode

| `SPEECH_EVAL_MODE` | Behaviour |
| --- | --- |
| unset / anything other than `live` or `mock` | **Never mock.** Attempts the live path; if no `ASR_PROVIDER` is configured this fails closed with a 503 `unavailable` response — it does not silently fabricate scores. |
| `mock` | Explicit opt-in only. Returns deterministic mock scores with `degraded: true`, `state: "degraded"`. Forbidden in production and staging (`boot-env.ts`, `index.ts` `start()`, and the route's own defense-in-depth 503 all enforce this). |
| `live` | Selects a real ASR provider via `ASR_PROVIDER` (`openai` → Whisper, `azure` → Azure Speech) and scores the transcript with the token-set heuristic (`scoreAgainstTarget`). Required in production. |

Mock scoring is an **explicit opt-in**, never a default — see
`src/services/mode.ts`.

## Development

```bash
SPEECH_EVAL_MODE=mock pnpm dev
```

Service starts on port `3080` (override with `SPEECH_EVAL_PORT`).

Swagger UI: http://localhost:3080/docs
