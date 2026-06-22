# AIVO per-student LoRA — trainer + serving scaffold

This is the self-hosted GPU side of "switch to per-student LoRA". It is **opt-in and isolated**: it
has its own (Python) dependencies and runs on your own GPU host — it does not touch the web app's
`pnpm` lockfile. Until you stand this up and point the web app at it, the platform keeps serving
**Claude + per-student context** (the default), and the `learner_interactions` corpus keeps growing.

```
┌────────────────────┐  POST /train (NDJSON dataset)   ┌─────────────────────┐
│  AIVO web (apps/web)│ ──────────────────────────────▶│  trainer/  (FastAPI) │
│  triggerLoraTraining│                                 │  PEFT LoRA SFT       │
│  resolveAdapter     │◀── GET /jobs/{id} (status) ─────│  writes adapter →    │
└─────────┬──────────┘                                  └──────────┬──────────┘
          │  POST /v1/chat/completions (model=adapterId)           │ shared
          ▼                                                        ▼ adapters/ volume
┌────────────────────┐   loads per-student adapter by id   ┌─────────────────────┐
│  serving/ (LoRAX or │◀────────────────────────────────── │  adapters/lora-…/    │
│  vLLM, multi-LoRA)  │                                     └─────────────────────┘
└────────────────────┘
```

## Lifecycle

1. **Collect** — the web app records every tutor turn as a `(situation → decision)` pair with a reward
   (`learner_interactions`). No GPU involved.
2. **Gate** — `loraReadiness` reports `accepted / threshold` (default 200). Below the bar, nothing
   trains; Claude+context serves.
3. **Train** — once ready, `triggerLoraTraining` `POST`s the curated SFT dataset (chat-format NDJSON)
   to this trainer. The trainer fine-tunes a LoRA adapter on a small open base model and saves the
   **adapter weights only** (a few MB) to the shared `adapters/` volume under a per-student id.
4. **Serve** — the serving layer (LoRAX for true dynamic multi-LoRA, or vLLM with runtime LoRA) loads
   that adapter by id and answers OpenAI-compatible `/v1/chat/completions`.
5. **Route** — when a learner has a `ready` adapter and `LORA_SERVING_URL` is set, the web app's
   `brain/llm.ts` routes that learner's generation to their adapter; everyone else stays on Claude.
   Any adapter error transparently falls back to Claude → deterministic.

## Why a *small open* base model here (and Claude everywhere else)

Claude is closed-weights/API-only — it cannot be LoRA'd. A per-student adapter therefore targets a
small **open** instruct model (1–3B) that you can fine-tune and host. It only beats Claude+context for
a learner with a large, consistent history, and it's the right tool when you additionally need
offline/edge, strict no-egress data residency, or extreme cost-at-scale. The base model is
configurable (`LORA_BASE_MODEL`); pick one whose license fits your deployment.

## Hardware (Hetzner)

A single 20 GB GPU (e.g. Hetzner **GEX44**, RTX 4000 Ada, ~€184/mo) is the entry point: it trains 1–3B
LoRA adapters and, via LoRAX/vLLM multi-LoRA, **serves many students' adapters from one base model in
memory** (adapters are tiny and swapped per request). Scale horizontally by adapter count / QPS.

## Run it

```bash
cp .env.example .env            # set TRAINER_API_KEY, LORA_BASE_MODEL, HF_TOKEN, …
docker compose up -d            # trainer on :8081, serving on :8080 (needs nvidia-container-toolkit)
curl localhost:8081/healthz
```

Then on the web app set: `LORA_TRAINER_URL=http://<host>:8081`, `LORA_TRAINER_KEY=<TRAINER_API_KEY>`,
`LORA_SERVING_URL=http://<host>:8080`, `LORA_SERVING_KEY=<SERVING_API_KEY>`.

## Security & privacy (read before production)

- **The dataset is learner PII.** Run the trainer **in-region** to honor data residency. It is written
  to a temp file for the duration of one job and deleted after; **message contents are never logged**
  (only counts). Do the same in any queue/object-store you add.
- **Auth**: every endpoint requires `Authorization: Bearer $TRAINER_API_KEY`. Put it behind your VPC /
  Vault-issued creds; never commit `.env`.
- **Tenant isolation**: adapters are namespaced `lora-{tenant}-{learner}`; serving authorizes by the
  same id the web app resolved. One student's adapter is never served to another.
- **Self-training drift**: turns produced *by* an adapter are recorded with `model = <adapterId>`; when
  you retrain, curate or exclude those rows to avoid a feedback loop (the export already filters to
  delivered, positive-reward examples — tighten further if needed).

## This is a scaffold

The job store is in-process and training runs in a background thread. For production: back jobs with a
real queue (Redis/RQ/Celery), store adapters in object storage, run one worker per GPU, and add
metrics/alerting. The HTTP contract and adapter-id convention are stable — those are what the web app
depends on.
