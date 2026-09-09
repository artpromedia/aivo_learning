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
    carrying usage for cost accounting and NEVER echoing the prompt;
  * (ADR 0024) selects the pool's thinking mode per request — a mode the
    pool does not allow is refused, never silently downgraded — and DROPS
    every private-reasoning artefact (``reasoning_content``, ``<think>``
    blocks) before the result leaves the runtime layer: private reasoning
    never reaches a client, a log line or an analytics record;
  * (ADR 0024) carries bounded inline images to the multimodal pools as
    OpenAI content parts — data URLs of an allowlisted image type only,
    never a remote reference the runtime would have to fetch.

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
    # The gateway's injected output cap (admission.bounded_forward_body).
    "maxNewTokens",
    "temperature",
    "topP",
    "stop",
    "responseSchema",
    "images",
    # ADR 0024: {"thinking": "non_thinking" | "thinking"} — per-request mode
    # selection within the pool's allowed set. Nothing else in the block is
    # forwarded.
    "runtimeOptions",
)

#: ADR 0024 — thinking modes (twin of ml/model-registry servingProfile.thinkingModes).
THINKING_MODES: tuple[str, ...] = ("non_thinking", "thinking")

#: Inline image references a multimodal pool accepts: a data URL of an
#: allowlisted raster type. A remote URL is refused — the runtime has no
#: egress, and a fetchable reference is an SSRF/exfiltration primitive.
IMAGE_DATA_URL_RE = re.compile(r"^data:image/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$")

#: Private-reasoning artefacts. A terminated block is removed wherever it
#: sits; an UNTERMINATED block (the generation budget ran out mid-thought)
#: hides everything from the opening tag onward — a half-thought is still
#: private reasoning. Case-insensitive; a stray closing tag is dropped too.
_THINK_BLOCK_RE = re.compile(r"<think>.*?</think>", re.DOTALL | re.IGNORECASE)
_THINK_OPEN_RE = re.compile(r"<think>.*\Z", re.DOTALL | re.IGNORECASE)
_THINK_STRAY_CLOSE_RE = re.compile(r"</think>", re.IGNORECASE)

#: Response keys a reasoning-capable runtime uses for private reasoning.
#: Their VALUES are never read; their presence only sets the redaction flag.
REASONING_RESPONSE_KEYS: frozenset[str] = frozenset(
    {"reasoning_content", "reasoning", "thinking", "thought", "thoughts"}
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
    #: Decoded size ceiling per inline image (the gateway's admission bound
    #: is the first line; this is the runtime's own, never looser).
    max_image_bytes: int = 4 * 1024 * 1024
    default_temperature: float = 0.2
    default_top_p: float = 0.9
    #: ADR 0024 — the thinking modes THIS pool may run and its default. A
    #: request for a mode outside the set is refused (fail closed), never
    #: silently downgraded to a cheaper mode.
    thinking_modes: tuple[str, ...] = ("non_thinking",)
    default_thinking_mode: str = "non_thinking"


def strip_private_reasoning(text: str) -> tuple[str, bool]:
    """Remove every private-reasoning artefact from model text.

    Returns ``(visible_text, redacted)``. The redaction flag is the ONLY
    trace that reasoning existed — the reasoning itself is discarded here
    and is never carried in a result, a log line or a metric."""
    if not text:
        return "", False
    cleaned, terminated = _THINK_BLOCK_RE.subn("", text)
    cleaned, unterminated = _THINK_OPEN_RE.subn("", cleaned)
    cleaned, stray = _THINK_STRAY_CLOSE_RE.subn("", cleaned)
    redacted = (terminated + unterminated + stray) > 0
    return (cleaned.strip() if redacted else cleaned), redacted


def resolve_thinking_mode(body: dict[str, Any], bounds: RuntimeBounds) -> str:
    """The thinking mode for one request: the caller's ask when the pool
    allows it, else the pool default when nothing was asked. An ask the pool
    does not allow is refused — a caller that needs private reasoning must be
    routed to a pool that has it, not quietly served without it."""
    options = body.get("runtimeOptions")
    requested = options.get("thinking") if isinstance(options, dict) else None
    if requested is None:
        mode = bounds.default_thinking_mode
    elif requested not in THINKING_MODES:
        raise AdapterRefused([f"thinking-mode-unknown:{requested!r}"])
    else:
        mode = str(requested)
    if mode not in bounds.thinking_modes:
        raise AdapterRefused([f"thinking-mode-not-allowed:{mode}"])
    return mode


def _image_part(item: Any, bounds: RuntimeBounds, index: int) -> dict[str, Any]:
    """One bounded inline image as an OpenAI content part."""
    if isinstance(item, dict):
        data_url = item.get("dataUrl")
        if data_url is None and item.get("base64") and item.get("mimeType"):
            data_url = f"data:{item['mimeType']};base64,{item['base64']}"
    else:
        data_url = item
    if not isinstance(data_url, str):
        raise AdapterRefused([f"image-not-inline:{index}"])
    match = IMAGE_DATA_URL_RE.match(data_url.strip())
    if match is None:
        raise AdapterRefused([f"image-type-or-reference-refused:{index}"])
    payload = re.sub(r"\s+", "", match.group(1))
    decoded = (len(payload) * 3) // 4 - payload.count("=", -2)
    if decoded > bounds.max_image_bytes:
        raise AdapterRefused([f"image-too-large:{index}:{decoded}>{bounds.max_image_bytes}"])
    return {"type": "image_url", "image_url": {"url": data_url.strip()}}


def _messages_with_images(
    messages: list[dict[str, Any]] | None,
    prompt: Any,
    images: list[Any],
    bounds: RuntimeBounds,
) -> list[dict[str, Any]]:
    """Attach the images to the LAST user turn (or build one from ``prompt``)."""
    parts = [_image_part(item, bounds, i) for i, item in enumerate(images)]
    if not messages:
        return [{"role": "user", "content": [{"type": "text", "text": str(prompt or "")}, *parts]}]
    rebuilt = [dict(m) for m in messages]
    for message in reversed(rebuilt):
        if message.get("role") == "user":
            content = message.get("content")
            if isinstance(content, list):
                message["content"] = [*content, *parts]
            else:
                message["content"] = [{"type": "text", "text": str(content or "")}, *parts]
            return rebuilt
    raise AdapterRefused(["images-without-a-user-turn"])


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
    if requested is None:
        requested = body.get("maxNewTokens")
    if requested is not None and (
        isinstance(requested, bool) or not isinstance(requested, int) or requested <= 0
    ):
        reasons.append("invalid-maxOutputTokens")
    if reasons:
        raise AdapterRefused(reasons)

    # ADR 0024: the thinking mode is resolved BEFORE any runtime call; a
    # disallowed ask is a refusal, not a downgrade.
    thinking_mode = resolve_thinking_mode(body, bounds)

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

    if images and isinstance(images, list):
        endpoint = "/v1/chat/completions"
        payload["messages"] = _messages_with_images(messages, prompt, images, bounds)
    elif messages:
        endpoint = "/v1/chat/completions"
        payload["messages"] = messages
    else:
        endpoint = "/v1/completions"
        payload["prompt"] = prompt

    if endpoint == "/v1/chat/completions" and bounds.thinking_modes != ("non_thinking",):
        # The pool runs a thinking-capable template: state the mode
        # explicitly on EVERY chat call so a template default can never
        # silently switch the pool into (or out of) private reasoning.
        payload["chat_template_kwargs"] = {"enable_thinking": thinking_mode == "thinking"}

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
    reasoning_present = False
    if isinstance(first, dict):
        message = first.get("message")
        if isinstance(message, dict):
            text = str(message.get("content") or "")
            # ADR 0024: the runtime's separated private reasoning is DROPPED
            # here — its presence is recorded as a flag, its content never is.
            reasoning_present = any(message.get(key) for key in REASONING_RESPONSE_KEYS)
        elif first.get("text") is not None:
            text = str(first.get("text"))
    text, redacted = strip_private_reasoning(text)
    usage = raw.get("usage") or {}
    details = usage.get("completion_tokens_details") or {}
    reasoning_tokens = details.get("reasoning_tokens") if isinstance(details, dict) else 0
    result: dict[str, Any] = {
        "text": text,
        "finishReason": (first or {}).get("finish_reason"),
        "reasoningRedacted": bool(redacted or reasoning_present),
        "usage": {
            "inputTokens": int(usage.get("prompt_tokens") or 0),
            "outputTokens": int(usage.get("completion_tokens") or 0),
            "totalTokens": int(usage.get("total_tokens") or 0),
            # A COUNT only: how much of the output budget was private reasoning.
            "reasoningTokens": int(reasoning_tokens or 0),
        },
    }
    assert_no_private_reasoning(result)
    if attribution is not None:
        return attribute_response(result, attribution, routing_receipt_id)
    return result


def assert_no_private_reasoning(result: dict[str, Any]) -> None:
    """Structural guard on a result about to leave the runtime layer: no
    reasoning-shaped KEY and no ``<think>`` tag anywhere in it."""
    offenders: list[str] = []

    def walk(node: Any, path: str) -> None:
        if isinstance(node, dict):
            for key, value in node.items():
                if str(key) in REASONING_RESPONSE_KEYS:
                    offenders.append(f"{path}.{key}")
                walk(value, f"{path}.{key}")
        elif isinstance(node, list):
            for i, value in enumerate(node):
                walk(value, f"{path}[{i}]")
        elif isinstance(node, str) and ("<think>" in node.lower() or "</think>" in node.lower()):
            offenders.append(path)

    walk(result, "$")
    if offenders:
        raise AdapterRefused([f"private-reasoning-would-leak:{o}" for o in sorted(set(offenders))])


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
