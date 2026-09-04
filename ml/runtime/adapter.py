"""Private vLLM runtime adapter (Prompt 03, WS2).

Translates the EXISTING Aivo invocation contract
(``POST /v1/{model_id}/invoke``, owned by ``model-serving-svc``) into the
vLLM OpenAI-compatible endpoints. This is part of the model RUNTIME
layer, NOT a second gateway: it has no auth of its own, no alias
resolution, no tenant logic, no routing decisions. It is called only by
the gateway, with an already-verified request, and it returns a plain
result the gateway then attributes, validates and shapes.

What the adapter does:

  * maps an Aivo request body to a vLLM ``/v1/chat/completions`` (or
    ``/v1/completions``) payload with Aivo-controlled bounds applied;
  * refuses to emit any raw identity claim downstream — only the
    non-identifying runtime context (request id, derived cache salt,
    task, policy version) travels with the call;
  * clamps ``max_tokens`` to the runtime's Aivo ceiling, so a caller can
    never ask a Pod for an unbounded generation;
  * normalizes the vLLM response into the shape the gateway attributes,
    carrying usage for cost accounting and NEVER echoing the prompt.

Stdlib + httpx (already a model-serving dependency).
"""

from __future__ import annotations

import os
import re
from dataclasses import dataclass
from typing import Any

#: Aivo request fields the adapter understands. Anything else is ignored
#: rather than forwarded — the runtime never receives unknown caller data.
KNOWN_REQUEST_FIELDS: tuple[str, ...] = (
    "messages",
    "prompt",
    "maxOutputTokens",
    "temperature",
    "topP",
    "stop",
    "responseSchema",
    "images",
)

#: Identity-shaped keys that must never reach the runtime. Anchored on
#: word boundaries so ordinary generation parameters (`max_tokens`,
#: `prompt_tokens`) are not mistaken for credentials, while identity and
#: credential keys (`authToken`, `tenant_id`, `learnerId`) still match.
FORBIDDEN_DOWNSTREAM_KEYS = re.compile(
    r"(?:^|[^a-z])(?:tenant|learner|student|username|email|school|district|"
    r"parent|guardian|iep|diagnos|authorization|bearer|jwt|assertion)"
    r"|(?:^|[^a-z])user_?id\b"
    r"|(?:auth|access|api|service|bearer|id)_?token\b",
    re.IGNORECASE,
)

#: Payload keys THIS module sets deliberately with non-identifying values
#: (vLLM's `user` carries the derived cache salt, never an identity), so
#: they are exempt from the identity-key scan.
_ADAPTER_OWNED_KEYS: frozenset[str] = frozenset({"user"})


class AdapterRefused(Exception):
    """Fail-closed refusal before any runtime call is made."""

    def __init__(self, reasons: list[str]):
        super().__init__("runtime adapter refused: " + "; ".join(reasons))
        self.reasons = reasons


@dataclass(frozen=True)
class RuntimeBounds:
    """The Aivo ceilings this runtime enforces regardless of the caller."""

    max_output_tokens: int = 1024
    max_input_chars: int = 60000
    max_images: int = 4
    default_temperature: float = 0.2
    default_top_p: float = 0.9


# ── CC-35: version attribution on EVERY response ─────────────────────────

_ATTRIBUTION_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")
ATTRIBUTION_ENV: dict[str, str] = {
    "model_id": "AIVO_SERVED_MODEL_ID",
    "model_version": "AIVO_SERVED_MODEL_VERSION",
    "artifact_digest": "AIVO_SERVED_MODEL_DIGEST",
    "bundle_digest": "AIVO_SERVED_BUNDLE_DIGEST",
    "deployment_id": "AIVO_DEPLOYMENT_ID",
}


@dataclass(frozen=True)
class RuntimeAttribution:
    """What every runtime result must name: the exact model, version,
    artifact, bundle and deployment that produced it. The gateway adds its
    routing receipt; nothing here is optional at serve time."""

    model_id: str
    model_version: str
    artifact_digest: str
    bundle_digest: str
    deployment_id: str

    def validate(self) -> list[str]:
        issues: list[str] = []
        for name in ("model_id", "model_version", "deployment_id"):
            if not str(getattr(self, name) or "").strip():
                issues.append(f"attribution-missing:{name}")
        for name in ("artifact_digest", "bundle_digest"):
            if not _ATTRIBUTION_DIGEST_RE.match(str(getattr(self, name) or "")):
                issues.append(f"attribution-digest-invalid:{name}")
        return issues

    def to_dict(self) -> dict[str, str]:
        return {
            "modelId": self.model_id,
            "modelVersion": self.model_version,
            "artifactDigest": self.artifact_digest,
            "bundleDigest": self.bundle_digest,
            "deploymentId": self.deployment_id,
        }


def attribution_from_env(env: dict[str, str] | None = None) -> RuntimeAttribution | None:
    """The attribution the replica's environment pins (``vllm_config.to_env``),
    or None when any field is absent — a partial identity is never stamped."""
    source = dict(env) if env is not None else dict(os.environ)
    values = {
        field_name: source.get(var, "").strip() for field_name, var in ATTRIBUTION_ENV.items()
    }
    if not all(values.values()):
        return None
    attribution = RuntimeAttribution(**values)
    return attribution if not attribution.validate() else None


def attribute_response(
    result: dict[str, Any],
    attribution: RuntimeAttribution,
    routing_receipt_id: str | None = None,
) -> dict[str, Any]:
    """Stamp the identity on a normalized result. A result that already
    names a DIFFERENT artifact or bundle (the runtime's own healthz/identity
    echo) is refused rather than silently relabelled."""
    issues = attribution.validate()
    if issues:
        raise AdapterRefused(issues)
    for key, expected in (
        ("artifactDigest", attribution.artifact_digest),
        ("bundleDigest", attribution.bundle_digest),
        ("modelVersion", attribution.model_version),
        ("modelId", attribution.model_id),
    ):
        declared = result.get(key)
        if declared not in (None, "") and declared != expected:
            raise AdapterRefused([f"attribution-drift:{key}:{declared}!={expected}"])
    stamped = dict(result)
    stamped.update(attribution.to_dict())
    stamped["attribution"] = {
        **attribution.to_dict(),
        "routingReceiptId": routing_receipt_id,
    }
    return stamped


def assert_no_identity_leak(payload: dict[str, Any]) -> None:
    """Structural guard: no identity-shaped KEY may cross to the runtime."""
    offenders: list[str] = []

    def walk(node: Any, path: str) -> None:
        if isinstance(node, dict):
            for key, value in node.items():
                is_adapter_owned = path == "$" and key in _ADAPTER_OWNED_KEYS
                if not is_adapter_owned and FORBIDDEN_DOWNSTREAM_KEYS.search(str(key)):
                    offenders.append(f"{path}.{key}")
                walk(value, f"{path}.{key}")
        elif isinstance(node, list):
            for i, value in enumerate(node):
                walk(value, f"{path}[{i}]")

    walk(payload, "$")
    if offenders:
        raise AdapterRefused(
            [f"identity-claim-would-be-forwarded:{o}" for o in sorted(set(offenders))]
        )


def build_runtime_payload(
    body: dict[str, Any],
    served_model_name: str,
    bounds: RuntimeBounds,
    runtime_context: dict[str, str],
) -> tuple[str, dict[str, Any]]:
    """(endpoint_path, payload) for one Aivo request. Raises on violation."""
    reasons: list[str] = []
    messages = body.get("messages")
    prompt = body.get("prompt")
    if not messages and not prompt:
        reasons.append("missing-input: neither messages nor prompt supplied")
    if messages is not None and not isinstance(messages, list):
        reasons.append("invalid-messages: expected a list")

    text_size = len(str(prompt or "")) + sum(
        len(str(m.get("content", ""))) for m in (messages or []) if isinstance(m, dict)
    )
    if text_size > bounds.max_input_chars:
        reasons.append(f"input-too-large:{text_size}>{bounds.max_input_chars}")

    images = body.get("images") or []
    if not isinstance(images, list):
        reasons.append("invalid-images: expected a list")
    elif len(images) > bounds.max_images:
        reasons.append(f"too-many-images:{len(images)}>{bounds.max_images}")

    requested = body.get("maxOutputTokens")
    if requested is not None and (not isinstance(requested, int) or requested <= 0):
        reasons.append("invalid-maxOutputTokens")
    if reasons:
        raise AdapterRefused(reasons)

    # Clamp: the runtime ceiling always wins over the caller's ask.
    max_tokens = min(int(requested or bounds.max_output_tokens), bounds.max_output_tokens)

    payload: dict[str, Any] = {
        "model": served_model_name,
        "max_tokens": max_tokens,
        "temperature": float(body.get("temperature", bounds.default_temperature)),
        "top_p": float(body.get("topP", bounds.default_top_p)),
        "stream": False,
        # Non-identifying correlation only — the gateway keeps identity.
        "user": runtime_context.get("cacheSalt", ""),
    }
    if body.get("stop"):
        payload["stop"] = body["stop"]
    if body.get("responseSchema"):
        payload["response_format"] = {
            "type": "json_schema",
            "json_schema": {"name": "aivo_response", "schema": body["responseSchema"]},
        }

    if messages:
        endpoint = "/v1/chat/completions"
        payload["messages"] = messages
    else:
        endpoint = "/v1/completions"
        payload["prompt"] = prompt

    assert_no_identity_leak(payload)
    return endpoint, payload


def normalize_runtime_response(
    raw: dict[str, Any],
    attribution: RuntimeAttribution | None = None,
    routing_receipt_id: str | None = None,
) -> dict[str, Any]:
    """vLLM response → the gateway's shape. The prompt is never echoed.
    With an ``attribution`` (CC-35) every result is stamped with the exact
    model / version / artifact / bundle / deployment and routing receipt."""
    choices = raw.get("choices") or []
    first = choices[0] if choices else {}
    text = ""
    if isinstance(first, dict):
        message = first.get("message")
        if isinstance(message, dict):
            text = str(message.get("content") or "")
        elif first.get("text") is not None:
            text = str(first.get("text"))
    usage = raw.get("usage") or {}
    result: dict[str, Any] = {
        "text": text,
        "finishReason": (first or {}).get("finish_reason"),
        "usage": {
            "inputTokens": int(usage.get("prompt_tokens") or 0),
            "outputTokens": int(usage.get("completion_tokens") or 0),
            "totalTokens": int(usage.get("total_tokens") or 0),
        },
    }
    if attribution is not None:
        return attribute_response(result, attribution, routing_receipt_id)
    return result


async def invoke_runtime(
    client: Any,
    runtime_url: str,
    body: dict[str, Any],
    served_model_name: str,
    bounds: RuntimeBounds,
    runtime_context: dict[str, str],
    api_key: str | None = None,
    attribution: RuntimeAttribution | None = None,
) -> dict[str, Any]:
    """Call the private runtime once. The caller (the gateway) owns
    retries, attribution and schema validation.

    The API key is ONE control among several (loopback binding, proxy
    auth, NetworkPolicy) — never the sole security control. With an
    ``attribution`` (CC-35) the result is stamped before it is returned.
    """
    endpoint, payload = build_runtime_payload(body, served_model_name, bounds, runtime_context)
    headers = {"x-aivo-request-id": runtime_context.get("requestId", "")}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    response = await client.post(
        f"{runtime_url.rstrip('/')}{endpoint}", json=payload, headers=headers
    )
    if response.status_code != 200:
        raise AdapterRefused([f"runtime-http-{response.status_code}"])
    return normalize_runtime_response(
        response.json(), attribution, runtime_context.get("routingReceiptId")
    )
