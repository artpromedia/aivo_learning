# Per-Student Personalization — Claude + Context now, per-student LoRA later

This is a two-phase plan with a single data spine. Phase A ships today and serves all traffic;
Phase B (per-student LoRA) is wired as a gated switch that turns on once a learner has accumulated
enough data. The two phases share the same `learner_interactions` corpus, so collecting data for the
future never blocks the personalization we get now.

## Why not just fine-tune per student from day one?

Claude is closed-weights / API-only — there is no customer or managed fine-tuning surface for it. So
"personalize the model" on the Claude path means **personalize the prompt**, not the weights. That is
strictly better for cold-start (works on turn 1), ops (no GPU), and quality (top-tier model), and it
is what Phase A does. A per-student LoRA adapter only becomes worthwhile for a learner who has
generated a substantial, consistent behavior history — and even then it targets a *small open model*,
reserved for offline/edge, strict no-egress residency, or extreme cost-at-scale. Until a learner
crosses that bar, the Claude+context path is the right answer; the corpus just accumulates.

## Phase A — Claude + per-student context (live)

**Profile card → cached prompt prefix.** `services/brain/personalization.ts:buildLearnerProfile`
distills the Brain Clone state (`brain_states`), tutor memories, IEP goals, and "strategies that have
worked" into a deterministic, byte-stable card stored in `learner_profiles`. `getLearnerContext`
returns it as `cachedPrefix`.

**Caching mechanics** (see `docs`/the `claude-api` prompt-caching guidance):
- `brain/llm.ts:buildMessageRequest` places the profile as the **first** `system` block with
  `cache_control: {type:"ephemeral"}`, the persona second, the per-turn prompt last. Prompt caching is
  a prefix match, so the *stable* learner profile must precede the volatile persona/turn content.
- **Volatile mastery percentages are deliberately excluded from the card** and ride in the per-turn
  user prompt instead. If they were in the prefix, every mastery move (most turns) would change the
  prefix bytes and the cache would be cold every turn. The card re-renders (version bump) only when a
  durable fact changes (accommodation, goal, sensory profile, a strategy crossing a 10% bucket).
- Cache reads cost ~0.1× input; the per-learner prefix is reused across that learner's turns/sessions.
  Note the **4096-token minimum** on Opus 4.8 — thin profiles silently won't cache (no error, just no
  benefit); the benefit scales with how rich the learner's profile is.

**Where it runs.** `brain/orchestrator.ts` loads the cached context for the model-enriched tutor
utterance and passes it via `generate({ ..., cachedContext })`. The deterministic fallback is
untouched, so no API key is required for tests or degraded operation.

## Phase B — per-student LoRA (gated switch)

**The corpus.** Every tutor turn is appended to `learner_interactions` as a (situation → teaching
decision) pair with a reward signal:
- `systemText` + `promptText` = the input (persona + live situation), `completionText` = the decision
  (`action: utterance`). For a per-student adapter the profile is implicit in the weights, so the
  input intentionally omits the big profile card.
- `reward ∈ [0,1]`: `0` if the utterance was blocked by guardrails, else `0.5` centered on the mastery
  movement that turn. `accepted = !blocked`.

**Readiness + export.** `loraReadiness` reports `accepted / threshold` (threshold = `LORA_MIN_SAMPLES`,
default 200; acceptance bar `LORA_MIN_REWARD`, default 0.5). `exportLoraDataset` emits chat-format SFT
JSONL (`{messages:[system,user,assistant], reward, metadata}`) of the delivered, positive examples —
directly consumable by standard LoRA trainers (PEFT/axolotl).

**The switch.** `triggerLoraTraining` is gated on readiness and audited:
- not ready → `{status:"not_ready"}` (Claude+context keeps serving).
- ready, no trainer configured → `{status:"deferred"}` with the ready dataset size (honest; no fake
  success).
- ready, `LORA_TRAINER_URL` set → real `POST {url}/train` of the JSONL (bearer `LORA_TRAINER_KEY` when
  present) → `{status:"submitted", jobRef}`.

**Serving + routing (the loop closes).** A trained adapter is tracked per learner in
`learner_adapters` (`pending → training → ready | failed`):
- `triggerLoraTraining` records the row (`training` + `jobRef` + `adapterId` on submit; `pending` when
  deferred). `syncAdapterStatus` reconciles an in-flight job against the trainer's `/jobs/{id}` and
  flips it to `ready` (called best-effort whenever the personalization API is read).
- `resolveAdapter` returns a served adapter only when `LORA_SERVING_URL` is set **and** the learner has
  a `ready` row. The orchestrator calls it each turn: a learner with a ready adapter is served by it;
  everyone else stays on Claude+context.
- `brain/llm.ts` is now a four-tier ladder — **(1)** per-student adapter via an OpenAI-compatible
  endpoint (`buildAdapterRequest` → `POST {serving}/v1/chat/completions`, plain `fetch`, no new dep),
  **(2)** AAIE, our own general engine, over the same contract when `AIVO_AAIE_BASE_URL` is set,
  **(3)** Claude + cached context, **(4)** deterministic. Any tier's failure falls through to the next,
  so a serving outage never breaks a turn. The adapter encodes the student in its weights, so the big
  cached profile prefix is *not* sent on the adapter path — AAIE is one shared model, so it still gets
  the profile. A learner's own adapter outranks AAIE: personal weights beat a shared engine.

**The GPU side is scaffolded in `infra/lora/`** — a FastAPI trainer (PEFT LoRA SFT) whose HTTP
contract matches `triggerLoraTraining`, a LoRAX/vLLM dynamic multi-LoRA serving config, a
`docker-compose.yml`, and a README with the Hetzner GPU setup. It is isolated (its own Python deps; it
does not touch the web `pnpm` lockfile) and entirely opt-in. No GPU or dependency lives in this repo.

**Erasure of weights.** A trained adapter is derived PII. The FERPA erasure cascade calls
`purgeAdapter`, which best-effort asks the trainer to delete the learner's adapter directory
(`DELETE /adapters/{id}`) in addition to removing the `learner_adapters` row.

## API

| Method | Route | Perm | Purpose |
|---|---|---|---|
| GET  | `/api/brain/personalization/:learnerId` | `brain:read` | Profile card (facts, version, cache key) + LoRA readiness |
| GET  | `/api/brain/personalization/:learnerId/lora-export` | `brain:manage` | Curated SFT dataset (JSONL) for inspection |
| POST | `/api/brain/personalization/:learnerId/lora-train` | `brain:manage` | The readiness-gated training switch |

## Privacy

`learner_profiles` and `learner_interactions` are tenant-scoped and included in the FERPA full-record
export and the right-to-erasure cascade (`services/compliance/dataRights.ts`). The card is for the
model, never read aloud to the child.

## Configuration

| Env | Default | Meaning |
|---|---|---|
| `ANTHROPIC_API_KEY` | — | Enables the Claude path (else deterministic fallback) |
| `ANTHROPIC_MODEL` | `claude-opus-4-8` | Model for tutor generation |
| `LORA_MIN_SAMPLES` | `200` | Accepted examples before a per-student adapter is worth training |
| `LORA_MIN_REWARD` | `0.5` | Acceptance bar for corpus/export |
| `LORA_TRAINER_URL` | — | When set, `lora-train` POSTs the dataset here; else it defers |
| `LORA_TRAINER_KEY` | — | Bearer token for the trainer endpoint |
