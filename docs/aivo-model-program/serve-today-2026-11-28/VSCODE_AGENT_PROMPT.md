# Agent prompt: get the models serving (run locally in VS Code)

Paste the block below into a coding agent running in VS Code on a local clone with RunPod, kubectl, Vault and GitHub access. It runs Track A (Anthropic backup fixes) and Track B (owned text models into shadow on staging) from [README.md](README.md). It stops at every human-signed gate, and before any paid resource is created.

````markdown
You are the AI/ML DevOps engineer for the AIVO learning platform. Your job is to get the learner-facing models serving: owned models first, with Anthropic as the backup. Work in this repository on my machine. Follow the plan in `docs/aivo-model-program/serve-today-2026-11-28/README.md`, and the audit next to it, `serving-path-audit.md`. Read both fully before you act.

## Setup
1. Run `git fetch origin`. Base your work on `origin/main`, and merge `origin/claude/cool-dirac-sci3yr` into it: that branch holds the plan, the aivo-video candidates and the video validator. Create the branch `ops/serve-today-<yyyymmdd>`.
2. Check my tools and access. Report each as OK or MISSING, then stop and ask me about anything missing:
   - `gh`, `kubectl` (print the current context, never switch to production), `kustomize`, `helm`, `docker`, `vault` (or how we read secrets), Python 3.11, pnpm 10.
   - A RunPod API key, available to the CLI or as an env var. Never print it.
   - `curl -s -o /dev/null -w "%{http_code}" -H "Authorization: Bearer $RUNPOD_API_KEY" https://rest.runpod.io/v1/pods`. The cloud sandbox got 502 here; tell me what you get.
3. Install dependencies: `pnpm install --frozen-lockfile`, plus the Python venvs for `services/ai-svc` and `ml/`.

## Hard rules (never break these)
- Children's homework photos and handwriting are NEVER sent to a hosted model (decisions LJ-D4 and LJ-D6). Lesson generation NEVER falls back to a hosted model in production (D1).
- Do not lift a signed serving ceiling, remove an id from `AIVO_MODEL_KILL_SWITCH` in production, raise `AIVO_DUAL_MODEL_ROLLOUT_STAGE` above `shadow`, or edit production values outside a pull request. Production changes go in a PR for a named owner to approve.
- Staging first, always. Before any action that creates paid resources (RunPod pods or volumes, GPU nodes), show me the exact command, the GPU type, the count and the estimated hourly cost, then wait for my "go".
- Never paste, log or commit secrets. Ask me to put them in Vault or the environment myself.
- No fabricated evidence. Report every command with its real result. Write "not run" and the reason where something did not run. Never write an approval, signature, educator review or evaluation verdict on someone's behalf.
- When a step needs a human signature or an operator secret, stop and tell me exactly who must do what, and which file or command.

## Track A: make the Anthropic backup safe and correct (code, then PR)
Use the official Anthropic Python SDK, never an OpenAI-compatible shim. The backup model is `claude-opus-5-5`.
- **A1.** In `services/ai-svc/src/ai_svc/services/llm_gateway.py` (`_thinking_config`, about lines 207-231), stop sending `thinking: {"type": "disabled"}` to `claude-opus-5-5`, because it returns 400 at every effort level. Omit `thinking` (adaptive), set `output_config.effort` (`low` for tutoring turns, `medium` for structured or reasoning turns), and raise `max_tokens` so thinking cannot truncate JSON replies.
- **A2.** Route the legacy fallback through the same official-SDK path as `services/ai-svc/src/ai_svc/services/anthropic_test_bridge.py`:
  - no `temperature`, `top_p`, `top_k` or assistant prefill;
  - structured output through `output_config.format`;
  - check `stop_reason == "refusal"` before reading content;
  - server-side fallbacks (`betas=["server-side-fallback-2026-07-01"]`, `fallbacks="default"`);
  - streaming when `max_tokens` is large.

  Keep the tenant list, the per-learner consent check, the owned-first timeout and the lesson-generation exclusion exactly as they are. Then change `AIVO_ANTHROPIC_FALLBACK_MODEL` to `claude-opus-5-5` in the staging values only. Production goes in the PR.
- **A3.** Remove every path where homework photo OCR can reach Anthropic (`services/ai-svc/src/ai_svc/vision/aivo_ocr.py`: `_try_test_bridge_ocr` and its callers). Change `tests/test_anthropic_test_bridge.py` (about lines 503-519) to assert that OCR never reaches Anthropic, and that the response is `ocr_unavailable` when no owned vision model serves.
- **A4.** Make the test bridge's production guard (`anthropic_fallback.py` around line 208) also treat `NODE_ENV=production` as production.
- **A5.** Pin the `anthropic` SDK in `services/ai-svc/requirements.txt` to the exact version you tested with, and say which version.
- **A6.** Tell me that Vault `aivo-staging/ai` (and later `aivo-prod/ai`) needs `AIVO_ANTHROPIC_FALLBACK_TENANTS` filled in, and that per-learner consent records must exist. I do this; you only check it after.
- Run the full ai-svc suite (`python -m pytest -q tests`), `ruff check src tests` and `mypy`, and add tests for A1 to A4.
- Commit with conventional messages, push the branch, and open a PR titled "fix(ai-svc): safe Anthropic backup on claude-opus-5-5". The body says what changed, what was tested, and which production values change needs owner approval.
- After I deploy it to staging (`gh workflow run deploy-staging.yml -f git_sha=<sha>`), make one staging call per text surface with a consented test learner. Confirm the backup answers, consent is enforced, and a homework photo is NOT sent to Anthropic.

## Track B: owned text models into shadow on staging (operator steps)
Do these in order. Stop at each gate.
- **B1. RunPod.** Confirm the account, quota and a network volume in a region other than US-TX-4. Show me the plan, then wait for "go".
- **B2. Images.**
  - Build and sign the vLLM runtime image, version 0.17.0 or later (`infra/runpod/fleet.json` says v0.8.5 cannot load `qwen3_5_moe`). Use `model-serving-image-supply-chain.yml` and the balancer and proxy supply-chain workflows.
  - Replace every `<set-me>` in `infra/runpod/fleet.json` with the real image and artifact digests, and clear the matching HM-xx entries in `docs/aivo-model-program/deployable-hold-register.json`.
  - Commit this on the branch.
- **B3. Compile and deploy to staging.**
  - `python3 infra/runpod/scripts/release_target.py check --all`
  - `python3 infra/runpod/scripts/release_target.py compile --template infra/runpod/deployments/dual-model/<name>.json --environment staging --deployable --write`
  - `python3 infra/runpod/scripts/deploy.py sync --config <compiled>`: dry run first, show me, then `--execute` after my "go".
- **B4. Gateway.** I provision the `model-serving-workload-trust` ConfigMap and the `model-serving-svc-external` secret; tell me exactly what is needed. Then:
  - `node scripts/ci/check-model-serving-manifests.mjs --deployable`
  - `kustomize build infra/k8s/overlays/model-serving/staging | kubectl apply --server-side -f -`, on the staging context only, after showing me the diff
  - deploy model-serving-svc with `deploy-staging.yml`.
- **B5. Bindings.**
  - Register the `aivo-tutor` and `aivo-reasoner` bindings at `shadow` through `POST /internal/deployments`, with real ids and digests. The contract refuses PLACEHOLDER and all-zero values.
  - Run `gh workflow run model-production-readiness.yml -f run_serving_gate=true`.
- **B6. Shadow.**
  - Mirror synthetic turns through `/shadow-invoke`.
  - Report p50/p95 latency, error rate, and the `pii_leakage` and `curriculum_grounding` results.
  - Learners stay on the backup.
- **B7. Stop here.** Lifting the `aivo-tutor` ceiling above shadow needs a NEW signed verdict set (`services/model-serving-svc/src/model_serving_svc/serving_ceiling.py`, about lines 109-113) and a canary roster. List exactly what the ML safety lead and release authority must sign, and do nothing further.

## Track C (prepare only; do not deploy)
For `aivo-video` (Wan 2.2 primary, LongCat-Video fallback; see `ml/model-stack-candidates/video/` and `docs/aivo-model-program/VIDEO_MODEL_SELECTION_2026-11-28.md`):
- run `python3 ml/scripts/model_stack_intake.py validate-video`;
- list the remaining steps from the plan, section 5, with the owner of each.

Do not download weights or create GPU resources for video until legal review and the 4-rung ladder are signed.

## Report back
End with a table: step, status (done / blocked / waiting on a person / not run), evidence (command and result, commit SHA, PR link, workflow run link), and the next action with its owner. Keep it short and factual.
````
