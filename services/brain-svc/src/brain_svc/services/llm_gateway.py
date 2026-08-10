import logging
import os
import time

import litellm

logger = logging.getLogger("brain-svc.llm_gateway")

litellm.set_verbose = False

# Parity pair with services/ai-svc/src/ai_svc/services/llm_gateway.py
# MODEL_PRIORITY. There is no cross-service Python import in this repo, so
# the two gateways pin the same literal chain and
# tests/test_llm_gateway_parity.py fails CI when either side drifts (the
# established twin-literal pattern, cf. the ADR 0042 approval contract).
MODEL_PRIORITY = [
    "anthropic/claude-opus-5",
    "anthropic/claude-opus-4-8",
    "anthropic/claude-sonnet-4-6",
    "anthropic/claude-haiku-4-5",
    "gemini/gemini-3.0-pro",
    "openai/gpt-5.5",
]


def _upstream_timeout_seconds() -> float:
    """Per-request ceiling on a single provider call — mirrors ai-svc.

    A provider that accepts a request and never answers is the one failure
    the fallback loop cannot see (it only advances on `except Exception`).
    Bounding the call converts a silent hang into an ordinary error the
    fallback chain already handles. brain-svc historically lacked this bound,
    so a hung upstream stalled clone-pipeline narration forever.
    """
    raw = os.getenv("AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS", "").strip()
    if raw:
        try:
            parsed = float(raw)
            if parsed > 0:
                return parsed
            logger.warning(
                "AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS=%s is not positive; using default", raw
            )
        except ValueError:
            logger.warning(
                "AIVO_LLM_UPSTREAM_TIMEOUT_SECONDS=%s is not a number; using default", raw
            )
    return 45.0


def build_model_chain(preferred_model: str | None) -> list[str]:
    """Order models to try, putting ``preferred_model`` first WITHOUT
    duplicating it when it is already in ``MODEL_PRIORITY`` (the old
    ``[preferred] + MODEL_PRIORITY`` double-tried the preferred model on
    failure, wasting a retry)."""
    if not preferred_model:
        return list(MODEL_PRIORITY)
    return [preferred_model] + [m for m in MODEL_PRIORITY if m != preferred_model]


async def generate_completion(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.7,
    max_tokens: int = 2000,
    preferred_model: str | None = None,
) -> dict:
    models_to_try = build_model_chain(preferred_model)

    last_error = None
    for model in models_to_try:
        if model is None:
            continue
        started = time.monotonic()
        try:
            response = await litellm.acompletion(
                model=model,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                temperature=temperature,
                max_tokens=max_tokens,
                timeout=_upstream_timeout_seconds(),
            )

            content = response.choices[0].message.content
            usage = response.usage
            prompt_tokens = usage.prompt_tokens if usage else 0
            completion_tokens = usage.completion_tokens if usage else 0
            latency_ms = int((time.monotonic() - started) * 1000)

            # Per-call metric line (parseable by the LLM cost log pipeline).
            logger.info(
                "llm_call service=brain-svc model=%s status=ok latency_ms=%d "
                "prompt_tokens=%d completion_tokens=%d",
                model, latency_ms, prompt_tokens, completion_tokens,
            )

            return {
                "content": content,
                "model": model,
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "total_tokens": prompt_tokens + completion_tokens,
                "latency_ms": latency_ms,
            }
        except Exception as e:
            latency_ms = int((time.monotonic() - started) * 1000)
            logger.warning(
                "llm_call service=brain-svc model=%s status=error latency_ms=%d error=%s",
                model, latency_ms, e,
            )
            last_error = e
            continue

    raise Exception(f"All models failed. Last error: {last_error}")
