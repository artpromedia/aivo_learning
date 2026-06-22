# Serving per-student adapters (dynamic multi-LoRA)

The web app calls an **OpenAI-compatible** endpoint with the per-student adapter id as the model name:

```
POST {LORA_SERVING_URL}/v1/chat/completions
Authorization: Bearer {LORA_SERVING_KEY}
{ "model": "lora-{tenant}-{learner}", "messages": [ {role,content}... ], "max_tokens": 80 }
```

That contract is all `brain/llm.ts` depends on. Any server that (a) keeps one base model in memory,
(b) hot-loads many small adapters by id from the shared `adapters/` volume, and (c) speaks
`/v1/chat/completions` works. Two good options:

## Option A — LoRAX (recommended for per-student)

[LoRAX](https://github.com/predibase/lorax) is purpose-built for serving **thousands** of adapters
against one base model, loading each on demand. Adapter id = the directory name the trainer wrote
under `adapters/` (e.g. `lora-tenant-demo-liam`). See `serve.sh`.

## Option B — vLLM with runtime LoRA

[vLLM](https://docs.vllm.ai) supports multi-LoRA via `--enable-lora`. Register an adapter at runtime
(requires `VLLM_ALLOW_RUNTIME_LORA_UPDATING=1`):

```
POST /v1/load_lora_adapter { "lora_name": "lora-tenant-demo-liam", "lora_path": "/adapters/lora-tenant-demo-liam" }
```

then call `/v1/chat/completions` with `model: "lora-tenant-demo-liam"`. The web app's
`syncAdapterStatus` is the natural place to fire this registration when a job flips to `ready`
(see `apps/web/.../services/brain/personalization.ts`).

> Exact CLI flags differ by version — verify against the docs for the image tag you pin. The pieces
> that must hold are the OpenAI-compatible route, adapter-by-id resolution, and the shared volume.

## Authorization & isolation

Terminate auth at a gateway (or the server's API-key flag) using `LORA_SERVING_KEY`. The web app only
ever requests the adapter id it resolved for the authenticated learner, so a student is never served
another student's adapter. Keep this service in-region for data residency.
