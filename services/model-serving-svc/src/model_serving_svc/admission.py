"""Gateway admission (CC-10): every bound a request must survive BEFORE a
runtime call is made, and the machinery that keeps the plane bounded while
the call runs.

Layered on request_controls.AdmissionController (the per-boundary sync
decision: shape ceilings, rate limit, retry budget, breaker, budget) it adds
what a real event loop needs:

  * **Bounded body, before parsing.** :func:`read_bounded_body` refuses a
    body larger than the limit from the Content-Length header when one is
    declared and from the stream itself when one is not — the bytes are
    never fully buffered, let alone parsed.
  * **Depth-bounded parsing.** :func:`parse_body` pre-scans the raw bytes
    for JSON nesting depth (a bracket bomb never reaches ``json.loads``).
  * **Server-side measurement.** :func:`measure_body` bounds prompt tokens
    with :func:`token_bound` — the UTF-8 byte count of EVERY string the
    runtime would see (values AND keys, text inside media items, and a
    ``data:`` URL anywhere outside the body's own media keys: a string the
    runtime adapter reads as text is text, whatever it looks like).
    No byte-level tokenizer emits more than one token per byte, so the
    bound is a proof, not an estimate: a smarter estimator is gameable
    (an adversarial search drives cl100k_base to 1.0 token per character
    on every ASCII class, lowercase letters included) and was replaced.
    It also sizes inline media, bounds structured-output schemas (depth,
    bytes, keys, non-local ``$ref``) and validates the requested output
    cap. Nothing a client declares about itself is trusted; when no output
    cap is requested the gateway injects its own.
  * **Bounded concurrency.** :class:`BoundedSlots` is a cancellation-safe
    FIFO semaphore with a queue-wait limit; :class:`GatewayAdmission` holds
    one global and one per boundary — the AUTHENTICATED workload subject
    (:func:`boundary_key`), never a tenant id the body names, so a caller
    cannot rotate identifiers to escape its limits; the boundary tables
    are themselves bounded. Overload answers 429/503 with a Retry-After
    BEFORE any runtime work — admission fails first, so a GPU OOM is
    unreachable through this gateway.
  * **Deadline + cancellation.** :func:`run_bounded` runs the runtime call
    under the remaining total deadline and cancels it the moment the client
    disconnects; slots are released in every path.

Privacy: boundaries are keyed by a digest, counters carry no identifiers,
and no prompt content is ever logged or exposed here.
"""

from __future__ import annotations

import asyncio
import contextlib
import hashlib
import json
import os
import time
from collections import deque
from collections.abc import Awaitable, Callable, Mapping
from dataclasses import dataclass
from typing import Any, TypeVar

from starlette.requests import ClientDisconnect, Request

from model_serving_svc.request_controls import (
    AdmissionController,
    RequestShape,
    TenantLimits,
    limits_from_env,
)

T = TypeVar("T")

GLOBAL_CONCURRENCY_ENV = "AIVO_GATEWAY_GLOBAL_CONCURRENCY"
MAX_QUEUE_DEPTH_ENV = "AIVO_GATEWAY_MAX_QUEUE_DEPTH"
MAX_TRACKED_BOUNDARIES_ENV = "AIVO_GATEWAY_MAX_TRACKED_BOUNDARIES"
DEFAULT_GLOBAL_CONCURRENCY = 64
DEFAULT_MAX_QUEUE_DEPTH = 64
DEFAULT_MAX_TRACKED_BOUNDARIES = 10_000
#: How often the served call is checked for a client disconnect.
DISCONNECT_POLL_SECONDS = 0.05

#: Body keys whose values are media references / inline media.
MEDIA_KEYS: frozenset[str] = frozenset(
    {"media", "images", "image", "attachments", "audio", "files", "video", "frames"}
)
#: Keys inside a media item that carry inline bytes (base64 or raw).
INLINE_DATA_KEYS: frozenset[str] = frozenset(
    {"data", "base64", "b64", "bytes", "content", "inline", "blob"}
)
#: Keys whose values are structured-output schemas sent to the runtime.
SCHEMA_KEYS: frozenset[str] = frozenset(
    {
        "schema",
        "responseSchema",
        "response_schema",
        "jsonSchema",
        "json_schema",
        "outputSchema",
        "output_schema",
        "responseFormat",
        "response_format",
    }
)
#: Every alias a client could use to request an output cap — each present
#: alias is validated; the canonical key the runtime reads is the first.
OUTPUT_TOKEN_KEYS: tuple[str, ...] = (
    "maxNewTokens",
    "max_new_tokens",
    "maxTokens",
    "max_tokens",
    "maxOutputTokens",
    "max_output_tokens",
    "max_completion_tokens",
)
#: Nested option blocks that may also carry an output cap.
OPTION_BLOCK_KEYS: tuple[str, ...] = (
    "options",
    "parameters",
    "generationConfig",
    "generation_config",
)
TOOL_KEYS: tuple[str, ...] = ("tools", "toolCalls", "tool_calls", "functions")
MAX_SCHEMA_REFS = 64

# Reason → HTTP status. 413/422 = the request itself is out of bounds;
# 429 = this boundary is over its quota; 503 = the plane is overloaded.
_STATUS_BY_REASON: dict[str, int] = {
    "request-bytes-exceeded": 413,
    "media-bytes-exceeded": 413,
    "media-item-bytes-exceeded": 413,
    "input-tokens-exceeded": 422,
    "output-tokens-exceeded": 422,
    "context-size-exceeded": 422,
    "image-count-exceeded": 422,
    "image-dimensions-exceeded": 422,
    "tool-call-limit-exceeded": 422,
    "schema-depth-exceeded": 422,
    "schema-size-exceeded": 422,
    "schema-keys-exceeded": 422,
    "json-depth-exceeded": 422,
    "rate-limit-exceeded": 429,
    "concurrency-limit-exceeded": 429,
    "retry-budget-exhausted": 429,
    "duplicate-request": 429,
    "session-duration-exceeded": 429,
    "monthly-gpu-budget-exhausted": 429,
    "runaway-loop-detected": 429,
    "queue-wait-exceeded": 429,
    "queue-full": 503,
    "circuit-open": 503,
    "global-concurrency-exceeded": 503,
    "boundary-table-saturated": 503,
}
_OVERLOAD_STATUSES = (429, 503)


# ── Exceptions (machine-readable, never carrying payload) ─────────────────


class RequestRejected(Exception):
    """The request is out of bounds (413/422/400); nothing was forwarded."""

    def __init__(self, status: int, reasons: list[str], detail: str = "") -> None:
        super().__init__(", ".join(reasons))
        self.status = status
        self.reasons = reasons
        self.detail = detail

    def envelope(self, model_id: str) -> dict[str, Any]:
        return {
            "error": "request_rejected",
            "capabilityId": f"model-serving.invoke.{model_id}",
            "reasonCodes": list(self.reasons),
            "detail": self.detail,
        }


class AdmissionRefused(Exception):
    """Admission shed the request (429/503) BEFORE any runtime work."""

    def __init__(
        self, status: int, reason: str, retry_after_seconds: float | None, detail: str = ""
    ) -> None:
        super().__init__(reason)
        self.status = status
        self.reason = reason
        self.retry_after_seconds = retry_after_seconds
        self.detail = detail

    def envelope(self, model_id: str) -> dict[str, Any]:
        return {
            "unavailable": {
                "state": "unavailable",
                "capabilityId": f"model-serving.invoke.{model_id}",
                "reasonCodes": [self.reason],
                "fallback": "none",
                "retryAfterSeconds": self.retry_after_seconds,
            }
        }

    def headers(self) -> dict[str, str]:
        seconds = max(1, int(-(-(self.retry_after_seconds or 1.0) // 1)))
        return {"Retry-After": str(seconds)}


class DeadlineExceeded(Exception):
    """The total request deadline elapsed; the runtime call was cancelled."""


class ClientGone(Exception):
    """The client disconnected; the runtime call was cancelled."""


class SlotTimeout(Exception):
    """A slot did not free up within the queue-wait limit."""


class GatewayMisconfigured(Exception):
    """The bound configuration is malformed; the gateway fails closed."""


# ── Server-side token bound ────────────────────────────────────────────────


def token_bound(text: str) -> int:
    """Upper bound on the tokens ANY byte-level tokenizer produces for
    ``text``: its UTF-8 length.

    Every byte-level BPE (the repo's own Track-B tokenizer,
    ``aivo_ml.tokenizer.bpe``; cl100k_base; the Llama-3 / Qwen families)
    and every byte-fallback SentencePiece model covers at least one byte
    per token, so ``tokens <= bytes`` holds for every input — this is the
    only tokenizer-agnostic statement that survives an adversary. Measured
    against cl100k_base (CC-10 evidence): the bound is 1.00-1.15x the real
    count on adversarial text (mixed-case, whitespace/punctuation patterns,
    ``0a0a…``: exactly 1.0), 1.3-1.8x on base64/hex/random letters and
    ~5.6x on English prose — the price of not trusting an estimator that a
    greedy/hill-climbing search beats on every character class (random
    lowercase reached 1.0 token/char). Operators size
    ``AIVO_GATEWAY_MAX_PROMPT_TOKENS`` as a bound on REAL tokens.

    Lone surrogates (a JSON ``"\\ud800"``) are counted as their 3-byte
    encoding rather than raising.
    """
    return len(text.encode("utf-8", errors="surrogatepass"))


# ── Raw-body bounds ────────────────────────────────────────────────────────


def json_nesting_depth(raw: bytes, limit: int) -> int:
    """Maximum bracket nesting depth of ``raw``, ignoring brackets inside
    strings. Returns early with ``limit + 1`` once the limit is crossed, so a
    bracket bomb costs at most ``limit`` openers of work past the check."""
    depth = 0
    max_depth = 0
    in_string = False
    escape = False
    for byte in raw:
        if in_string:
            if escape:
                escape = False
            elif byte == 0x5C:  # backslash
                escape = True
            elif byte == 0x22:  # quote
                in_string = False
            continue
        if byte == 0x22:
            in_string = True
        elif byte in (0x7B, 0x5B):  # { [
            depth += 1
            if depth > max_depth:
                max_depth = depth
                if max_depth > limit:
                    return max_depth
        elif byte in (0x7D, 0x5D) and depth > 0:  # } ]
            depth -= 1
    return max_depth


async def read_bounded_body(request: Request, max_bytes: int) -> bytes:
    """Read at most ``max_bytes`` of the request body. A larger declared
    length is refused before any byte is read; an undeclared (chunked)
    body is refused the moment the cap is crossed."""
    declared = request.headers.get("content-length")
    if declared is not None:
        try:
            length = int(declared)
        except ValueError:
            raise RequestRejected(400, ["content-length-invalid"]) from None
        if length > max_bytes:
            raise RequestRejected(
                413, ["request-bytes-exceeded"], f"declared {length} > {max_bytes}"
            )
    chunks: list[bytes] = []
    total = 0
    try:
        async for chunk in request.stream():
            total += len(chunk)
            if total > max_bytes:
                raise RequestRejected(
                    413, ["request-bytes-exceeded"], f"streamed >{max_bytes} bytes"
                )
            if chunk:
                chunks.append(chunk)
    except ClientDisconnect:
        raise ClientGone() from None
    return b"".join(chunks)


def parse_body(raw: bytes, limits: TenantLimits) -> dict[str, Any]:
    """JSON-decode a bounded body into an object, refusing a nesting bomb
    before the decoder ever recurses into it."""
    if not raw.strip():
        return {}
    openers = raw.count(b"{") + raw.count(b"[")
    if (
        openers > limits.max_json_depth
        and json_nesting_depth(raw, limits.max_json_depth) > limits.max_json_depth
    ):
        raise RequestRejected(
            422, ["json-depth-exceeded"], f"nesting deeper than {limits.max_json_depth}"
        )
    try:
        body = json.loads(raw)
    except (ValueError, RecursionError):
        raise RequestRejected(400, ["request-body-not-json"]) from None
    if not isinstance(body, dict):
        raise RequestRejected(422, ["request-body-not-object"])
    return body


# ── Measurement of a parsed body ───────────────────────────────────────────


@dataclass(frozen=True)
class RequestMeasure:
    """What the gateway measured server-side. No content survives here —
    only counts, sizes and a digest. ``prompt_token_bound`` /
    ``schema_token_bound`` are UTF-8 byte counts (:func:`token_bound`) of
    every string — keys included — the runtime would see outside the
    body's own media subtrees (a ``data:`` URL in a prompt or a chat
    message is counted in full), i.e. hard upper bounds on real tokens."""

    request_bytes: int
    prompt_token_bound: int
    schema_token_bound: int
    requested_output_tokens: int | None
    output_token_issues: tuple[str, ...]
    media_count: int
    media_bytes: int
    media_item_max_bytes: int
    schema_depth: int
    schema_bytes: int
    schema_keys: int
    schema_issues: tuple[str, ...]
    tool_calls: int
    prompt_digest: str

    def context_tokens(self, default_output_tokens: int) -> int:
        output = (
            self.requested_output_tokens
            if self.requested_output_tokens is not None
            else default_output_tokens
        )
        return self.prompt_token_bound + self.schema_token_bound + output


def _data_url_bytes(value: str) -> int:
    """Decoded size estimate of a ``data:`` URL payload."""
    comma = value.find(",")
    header = value[:comma] if comma >= 0 else value
    payload_len = len(value) - comma - 1 if comma >= 0 else 0
    return payload_len * 3 // 4 if ";base64" in header else payload_len


def _inline_bytes(value: str) -> int:
    if value.startswith("data:"):
        return _data_url_bytes(value)
    return len(value) * 3 // 4


def _scalar_bytes(node: Any) -> int:
    """Bytes a non-string scalar contributes to what the runtime reads
    (its JSON spelling: ``null`` 4, a boolean at most 5, a number its
    decimal length)."""
    if node is None:
        return 4
    if isinstance(node, bool):
        return 5
    return len(str(node))


def _measure_media_item(item: Any) -> tuple[int, int]:
    """(inline bytes, text bytes) one media item carries. Inline bytes are
    what the item embeds (base64 / ``data:`` URL / declared size — declared
    sizes are not trusted to be small, but a declared size ABOVE the limit
    is honoured as a reason to refuse early). Text bytes are every OTHER
    string in the item — captions, alt text, URLs, dict keys — which the
    runtime would read as prompt material and which therefore count
    towards the prompt token bound; a ``data:`` URL under such a text key
    counts as both."""
    if isinstance(item, str):
        if item.startswith(("http://", "https://")):
            return 0, token_bound(item)
        return _inline_bytes(item), 0
    if not isinstance(item, dict):
        return 0, _scalar_bytes(item)
    measured = 0
    declared = 0
    text_bytes = 0
    stack: list[Any] = [item]
    while stack:
        node = stack.pop()
        if isinstance(node, dict):
            for key, value in node.items():
                text_bytes += token_bound(key)
                if isinstance(value, str) and key in INLINE_DATA_KEYS:
                    measured += _inline_bytes(value)
                elif isinstance(value, str) and value.startswith("data:"):
                    # A data URL under a TEXT key (caption, alt, url): text to
                    # whatever reads the caption, media to whatever decodes
                    # it — it must satisfy both bounds.
                    measured += _inline_bytes(value)
                    text_bytes += token_bound(value)
                elif (
                    key in ("bytes", "size", "byteSize", "contentLength")
                    and isinstance(value, int)
                    and not isinstance(value, bool)
                ):
                    declared = max(declared, value)
                elif isinstance(value, str):
                    text_bytes += token_bound(value)
                elif isinstance(value, (dict, list)):
                    stack.append(value)
                else:
                    text_bytes += _scalar_bytes(value)
        elif isinstance(node, list):
            stack.extend(node)
        elif isinstance(node, str):
            text_bytes += token_bound(node)
        else:
            text_bytes += _scalar_bytes(node)
    return max(measured, declared), text_bytes


@dataclass
class _SchemaMeasure:
    depth: int = 0
    #: Serialized bytes — also the schema's token bound (token_bound).
    bytes: int = 0
    keys: int = 0
    refs: int = 0
    issues: list[str] | None = None


def _measure_schema(node: Any, acc: _SchemaMeasure) -> None:
    if acc.issues is None:
        acc.issues = []
    dumped = json.dumps(node, separators=(",", ":"), ensure_ascii=False)
    acc.bytes += token_bound(dumped)
    stack: list[tuple[Any, int]] = [(node, 1)]
    while stack:
        current, depth = stack.pop()
        acc.depth = max(acc.depth, depth)
        if isinstance(current, dict):
            acc.keys += len(current)
            for key, value in current.items():
                if key == "$ref":
                    acc.refs += 1
                    if not (isinstance(value, str) and value.startswith("#")):
                        acc.issues.append("schema-ref-not-local")
                if isinstance(value, (dict, list)):
                    stack.append((value, depth + 1))
        elif isinstance(current, list):
            for value in current:
                if isinstance(value, (dict, list)):
                    stack.append((value, depth + 1))
    if acc.refs > MAX_SCHEMA_REFS:
        acc.issues.append("schema-ref-count-exceeded")


def _output_cap(body: Mapping[str, Any]) -> tuple[int | None, list[str]]:
    """Every present output-cap alias, validated; the largest wins."""
    issues: list[str] = []
    requested: int | None = None
    blocks: list[Mapping[str, Any]] = [body]
    for key in OPTION_BLOCK_KEYS:
        block = body.get(key)
        if isinstance(block, dict):
            blocks.append(block)
    for block in blocks:
        for key in OUTPUT_TOKEN_KEYS:
            if key not in block:
                continue
            value = block[key]
            if isinstance(value, bool) or not isinstance(value, int) or value < 1:
                issues.append(f"output-tokens-invalid:{key}")
                continue
            requested = value if requested is None else max(requested, value)
    return requested, issues


def measure_body(raw: bytes, body: Mapping[str, Any], limits: TenantLimits) -> RequestMeasure:
    """Measure everything the bounds need — server-side, over the parsed
    body the runtime would receive.

    A media subtree is a MEDIA_KEYS key OF THE BODY ITSELF (the contract
    shape the runtime adapter reads as media — ``body["images"]``), a
    schema subtree a SCHEMA_KEYS key of the body itself; each is measured
    by its own walker. EVERY other string feeds the prompt token bound —
    values, dict keys, non-string scalars, text inside media items, the
    same key names nested inside ``messages``, and a ``data:`` URL that
    sits anywhere outside a media subtree: the runtime adapter reads
    ``prompt`` / ``messages[].content`` as text whatever the text looks
    like, so a URL-shaped prompt is bounded like any other prompt. Such a
    ``data:`` URL is ALSO sized as inline media (a multimodal runtime could
    decode it from a chat content part) and must satisfy both bounds.
    Nothing the runtime could read goes uncounted."""
    prompt_bound = 0
    media_count = 0
    media_bytes = 0
    media_item_max = 0
    tool_calls = 0
    schema = _SchemaMeasure(issues=[])
    # (node, top_level) — media and schema keys are recognised on the body's
    # own keys only; nested, they are forwarded as part of the text payload
    # and bounded as prompt bytes like everything else.
    stack: list[tuple[Any, bool]] = [(body, True)]
    while stack:
        node, top_level = stack.pop()
        if isinstance(node, dict):
            for key, value in node.items():
                prompt_bound += token_bound(key)
                if top_level and key in MEDIA_KEYS:
                    items = value if isinstance(value, list) else [value]
                    for item in items:
                        media_count += 1
                        size, text_bytes = _measure_media_item(item)
                        media_bytes += size
                        media_item_max = max(media_item_max, size)
                        prompt_bound += text_bytes
                    continue
                if top_level and key in SCHEMA_KEYS and isinstance(value, (dict, list)):
                    _measure_schema(value, schema)
                    continue
                if key in TOOL_KEYS and isinstance(value, list):
                    tool_calls += len(value)
                stack.append((value, False))
        elif isinstance(node, list):
            stack.extend((item, False) for item in node)
        elif isinstance(node, str):
            # Text to the runtime, whatever it looks like: bounded in full.
            prompt_bound += token_bound(node)
            if node.startswith("data:"):
                # ...and, being a data URL, also what a multimodal runtime
                # would decode: bounded as media too.
                media_count += 1
                size = _data_url_bytes(node)
                media_bytes += size
                media_item_max = max(media_item_max, size)
        else:
            prompt_bound += _scalar_bytes(node)
    requested, output_issues = _output_cap(body)
    digest = hashlib.sha256(
        json.dumps(body, sort_keys=True, separators=(",", ":"), default=str).encode("utf-8")
    ).hexdigest()
    return RequestMeasure(
        request_bytes=len(raw),
        prompt_token_bound=prompt_bound,
        schema_token_bound=schema.bytes,
        requested_output_tokens=requested,
        output_token_issues=tuple(output_issues),
        media_count=media_count,
        media_bytes=media_bytes,
        media_item_max_bytes=media_item_max,
        schema_depth=schema.depth,
        schema_bytes=schema.bytes,
        schema_keys=schema.keys,
        schema_issues=tuple(schema.issues or ()),
        tool_calls=tool_calls,
        prompt_digest=digest,
    )


def request_shape(
    measure: RequestMeasure, body: Mapping[str, Any], limits: TenantLimits
) -> RequestShape:
    """The AdmissionController's view of this request."""
    idempotency = body.get("idempotencyKey")
    attempt_raw = body.get("attempt")
    attempt = (
        attempt_raw
        if isinstance(attempt_raw, int) and not isinstance(attempt_raw, bool) and attempt_raw >= 1
        else 1
    )
    output = (
        measure.requested_output_tokens
        if measure.requested_output_tokens is not None
        else limits.max_output_tokens
    )
    return RequestShape(
        input_tokens=measure.prompt_token_bound,
        output_tokens=output,
        context_tokens=measure.context_tokens(limits.max_output_tokens),
        image_count=measure.media_count,
        tool_calls=measure.tool_calls,
        attempt=attempt,
        idempotency_key=idempotency if isinstance(idempotency, str) and idempotency else None,
        prompt_digest=measure.prompt_digest,
        request_bytes=measure.request_bytes,
        media_bytes=measure.media_bytes,
        media_item_max_bytes=measure.media_item_max_bytes,
        schema_depth=measure.schema_depth,
        schema_bytes=measure.schema_bytes,
        schema_keys=measure.schema_keys,
    )


def structural_rejection(measure: RequestMeasure) -> RequestRejected | None:
    """Rejections the measurement itself found (invalid caps, non-local refs)."""
    reasons = [*measure.output_token_issues, *measure.schema_issues]
    if reasons:
        return RequestRejected(422, reasons)
    return None


def bounded_forward_body(
    body: Mapping[str, Any], measure: RequestMeasure, limits: TenantLimits
) -> dict[str, Any]:
    """The body the runtime receives: identical, except that a request
    without an output cap gets the gateway's cap injected so the runtime
    never generates unbounded."""
    forwarded = dict(body)
    if measure.requested_output_tokens is None:
        forwarded["maxNewTokens"] = limits.max_output_tokens
    return forwarded


def boundary_key(subject: str) -> str:
    """The quota/concurrency boundary: the AUTHENTICATED workload subject
    (workload_identity.WorkloadPrincipal.subject), digested so the key is
    never an identifier and never appears in logs or metrics.

    Deliberately NOT anything the request body names: a ``tenantId`` in
    the payload is unverified client input, and a boundary keyed on it
    lets one authenticated workload rotate values to escape its own rate
    limit and concurrency slots (only the global slots would remain) while
    growing the boundary tables without bound. A per-tenant sub-boundary
    needs a tenant claim VERIFIED by the workload identity, which the trust
    document does not carry today (CC-10 evidence, HOLD)."""
    if not subject:
        raise ValueError("boundary_key requires an authenticated subject")
    return hashlib.sha256(("subject:" + subject).encode("utf-8")).hexdigest()[:32]


# ── Bounded slots (cancellation-safe FIFO semaphore) ───────────────────────


class BoundedSlots:
    """A FIFO semaphore whose waiters are bounded by time.

    Unlike ``asyncio.Semaphore`` it hands a slot to a waiter that is being
    cancelled at the same moment back to the next waiter (no leaked slot),
    supports a per-acquire timeout, and is loop-agnostic between requests
    (waiters are created on the loop that waits)."""

    def __init__(self, capacity: int) -> None:
        if capacity < 1:
            raise ValueError("capacity must be >= 1")
        self.capacity = capacity
        self._in_use = 0
        self._waiters: deque[asyncio.Future[bool]] = deque()

    @property
    def in_use(self) -> int:
        return self._in_use

    @property
    def available(self) -> int:
        return self.capacity - self._in_use

    @property
    def waiting(self) -> int:
        return sum(1 for w in self._waiters if not w.done())

    def try_acquire(self) -> bool:
        if self._in_use < self.capacity and self.waiting == 0:
            self._in_use += 1
            return True
        return False

    async def acquire(self, timeout: float) -> None:
        if self.try_acquire():
            return
        if timeout <= 0:
            raise SlotTimeout()
        loop = asyncio.get_running_loop()
        waiter: asyncio.Future[bool] = loop.create_future()
        self._waiters.append(waiter)

        def expire() -> None:
            if not waiter.done():
                waiter.set_exception(SlotTimeout())

        handle = loop.call_later(timeout, expire)
        try:
            await waiter
        except asyncio.CancelledError:
            # Granted and cancelled in the same tick: hand the slot on.
            if waiter.done() and not waiter.cancelled() and waiter.exception() is None:
                self.release()
            raise
        finally:
            handle.cancel()
            with contextlib.suppress(ValueError):
                self._waiters.remove(waiter)

    def release(self) -> None:
        if self._in_use <= 0:
            raise RuntimeError("release without acquire")
        self._in_use -= 1
        while self._waiters:
            waiter = self._waiters.popleft()
            if waiter.done():
                continue
            self._in_use += 1
            waiter.set_result(True)
            return


# ── The gate ───────────────────────────────────────────────────────────────


@dataclass
class AdmissionLease:
    """A held pair of slots; release exactly once (idempotent)."""

    gate: GatewayAdmission
    boundary: str
    model_id: str
    queue_wait_seconds: float
    shared_lease: Any = None
    _released: bool = False

    def release(self, ok: bool = True) -> None:
        if self._released:
            return
        self._released = True
        self.gate._release(self.boundary, self.model_id, ok)
        if self.shared_lease is not None:
            self.shared_lease.release()


class GatewayAdmission:
    """Per-boundary + global bounded concurrency over the sync controller.

    Both boundary tables (the controller's counters and the slot table
    here) are bounded by ``max_tracked_boundaries``: a new boundary evicts
    an idle one and is shed with the counted ``boundary-table-saturated``
    reason when every tracked boundary is active."""

    def __init__(
        self,
        limits: TenantLimits | None = None,
        *,
        global_concurrency: int = DEFAULT_GLOBAL_CONCURRENCY,
        max_queue_depth: int = DEFAULT_MAX_QUEUE_DEPTH,
        max_tracked_boundaries: int = DEFAULT_MAX_TRACKED_BOUNDARIES,
    ) -> None:
        if global_concurrency < 1 or max_queue_depth < 0 or max_tracked_boundaries < 1:
            raise GatewayMisconfigured("global_concurrency/max_queue_depth/max_tracked_boundaries")
        self.limits = limits or TenantLimits()
        self.controller = AdmissionController(
            self.limits,
            max_queue_depth=max_queue_depth,
            max_global_concurrency=global_concurrency,
            max_tracked_boundaries=max_tracked_boundaries,
        )
        self.global_slots = BoundedSlots(global_concurrency)
        self.max_queue_depth = max_queue_depth
        self.max_tracked_boundaries = max_tracked_boundaries
        self._boundary_slots: dict[str, BoundedSlots] = {}
        self._queued = 0
        self.shed_counts: dict[str, int] = {}

    @classmethod
    def from_env(cls, env: Mapping[str, str] | None = None) -> GatewayAdmission:
        source = env if env is not None else os.environ
        try:
            limits = limits_from_env(source)
            global_concurrency = _positive_int(
                source, GLOBAL_CONCURRENCY_ENV, DEFAULT_GLOBAL_CONCURRENCY
            )
            queue_depth = _non_negative_int(source, MAX_QUEUE_DEPTH_ENV, DEFAULT_MAX_QUEUE_DEPTH)
            tracked = _positive_int(
                source, MAX_TRACKED_BOUNDARIES_ENV, DEFAULT_MAX_TRACKED_BOUNDARIES
            )
        except ValueError as exc:
            raise GatewayMisconfigured(str(exc)) from None
        return cls(
            limits,
            global_concurrency=global_concurrency,
            max_queue_depth=queue_depth,
            max_tracked_boundaries=tracked,
        )

    # ── slots ─────────────────────────────────────────────────────────

    @property
    def tracked_boundaries(self) -> int:
        return len(self._boundary_slots)

    def boundary_slots(self, boundary: str) -> BoundedSlots:
        slots = self._boundary_slots.get(boundary)
        if slots is None:
            if len(self._boundary_slots) >= self.max_tracked_boundaries:
                self._evict_idle()
            if len(self._boundary_slots) >= self.max_tracked_boundaries:
                self._count_shed("boundary-table-saturated")
                raise AdmissionRefused(
                    503,
                    "boundary-table-saturated",
                    2.0,
                    f"{len(self._boundary_slots)} active boundaries hold slots",
                )
            slots = BoundedSlots(self.limits.concurrent_generations)
            self._boundary_slots[boundary] = slots
        return slots

    def _evict_idle(self) -> None:
        for key in [k for k, s in self._boundary_slots.items() if s.in_use == 0 and s.waiting == 0]:
            del self._boundary_slots[key]

    # ── admission ─────────────────────────────────────────────────────

    async def acquire(self, boundary: str, model_id: str, shape: RequestShape) -> AdmissionLease:
        """Decide (sync ceilings/quota/breaker) then take a boundary slot
        and a global slot, waiting at most the queue-wait limit. Any refusal
        raises :class:`AdmissionRefused` BEFORE any runtime work."""
        decision = self.controller.admit(boundary, model_id, shape)
        if not decision.admitted:
            reason = decision.reason or "admission-refused"
            self._count_shed(reason)
            raise AdmissionRefused(
                _STATUS_BY_REASON.get(reason, 503),
                reason,
                decision.retry_after_seconds,
                decision.detail,
            )
        slots = self.boundary_slots(boundary)
        wait_budget = self.limits.max_queue_wait_seconds
        needs_wait = not (slots.available > 0 and slots.waiting == 0) or not (
            self.global_slots.available > 0 and self.global_slots.waiting == 0
        )
        if needs_wait and self._queued >= self.max_queue_depth:
            self._count_shed("queue-full")
            raise AdmissionRefused(503, "queue-full", 2.0, f"queued={self._queued}")
        started = time.monotonic()
        self._queued += 1
        self.controller.state(boundary).queued += 1
        held_boundary = False
        try:
            try:
                await slots.acquire(wait_budget)
                held_boundary = True
            except SlotTimeout:
                self._count_shed("concurrency-limit-exceeded")
                raise AdmissionRefused(
                    429,
                    "concurrency-limit-exceeded",
                    wait_budget,
                    "boundary slots busy past the queue-wait limit",
                ) from None
            remaining = wait_budget - (time.monotonic() - started)
            try:
                await self.global_slots.acquire(max(0.0, remaining))
            except SlotTimeout:
                self._count_shed("global-concurrency-exceeded")
                raise AdmissionRefused(
                    503,
                    "global-concurrency-exceeded",
                    wait_budget,
                    "global slots busy past the queue-wait limit",
                ) from None
        except BaseException:
            if held_boundary:
                slots.release()
            raise
        finally:
            self._queued -= 1
            self.controller.state(boundary).queued -= 1
        self.controller.start(boundary)
        return AdmissionLease(self, boundary, model_id, time.monotonic() - started)

    def _release(self, boundary: str, model_id: str, ok: bool) -> None:
        self.controller.finish(boundary, model_id, ok=ok)
        self.global_slots.release()
        slots = self._boundary_slots.get(boundary)
        if slots is not None:
            slots.release()

    def _count_shed(self, reason: str) -> None:
        self.shed_counts[reason] = self.shed_counts.get(reason, 0) + 1

    def snapshot(self) -> dict[str, Any]:
        """Non-identifying operational snapshot."""
        return {
            "globalInUse": self.global_slots.in_use,
            "globalCapacity": self.global_slots.capacity,
            "globalWaiting": self.global_slots.waiting,
            "queued": self._queued,
            "maxQueueDepth": self.max_queue_depth,
            "trackedBoundaries": len(self._boundary_slots),
            "maxTrackedBoundaries": self.max_tracked_boundaries,
            "boundarySlotsInUse": sum(s.in_use for s in self._boundary_slots.values()),
            "shed": dict(sorted(self.shed_counts.items())),
            "controller": self.controller.snapshot(),
        }


def _positive_int(env: Mapping[str, str], key: str, default: int) -> int:
    raw = env.get(key, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        raise ValueError(f"{key}: not an integer") from None
    if value < 1:
        raise ValueError(f"{key}: must be >= 1")
    return value


def _non_negative_int(env: Mapping[str, str], key: str, default: int) -> int:
    raw = env.get(key, "").strip()
    if not raw:
        return default
    try:
        value = int(raw)
    except ValueError:
        raise ValueError(f"{key}: not an integer") from None
    if value < 0:
        raise ValueError(f"{key}: must be >= 0")
    return value


# ── Deadline + cancellation ────────────────────────────────────────────────


async def run_bounded(
    call: Callable[[], Awaitable[T]],
    *,
    deadline_seconds: float,
    disconnected: Callable[[], Awaitable[bool]],
    poll_seconds: float = DISCONNECT_POLL_SECONDS,
) -> T:
    """Run ``call`` under a total deadline, cancelling it when the client
    disconnects. The task is always torn down before this returns, so a
    caller's slot release in ``finally`` never races a still-running
    runtime call."""
    if deadline_seconds <= 0:
        raise DeadlineExceeded()
    loop = asyncio.get_running_loop()
    end = loop.time() + deadline_seconds
    task: asyncio.Task[T] = asyncio.ensure_future(call())
    try:
        while True:
            remaining = end - loop.time()
            if remaining <= 0:
                raise DeadlineExceeded()
            done, _ = await asyncio.wait({task}, timeout=min(poll_seconds, remaining))
            if done:
                return task.result()
            if await disconnected():
                raise ClientGone()
    finally:
        if not task.done():
            task.cancel()
            with contextlib.suppress(BaseException):
                await task


# ── Process-level gate ─────────────────────────────────────────────────────

_GATE: dict[str, GatewayAdmission | None] = {"gate": None}


def gate() -> GatewayAdmission:
    """The process gate, built once from the environment. Malformed bounds
    raise :class:`GatewayMisconfigured` on every call — the gateway refuses
    to serve rather than serve unbounded."""
    current = _GATE["gate"]
    if current is None:
        current = GatewayAdmission.from_env()
        _GATE["gate"] = current
    return current


def reset_for_tests(replacement: GatewayAdmission | None = None) -> GatewayAdmission | None:
    _GATE["gate"] = replacement
    return replacement


def is_overload_status(status: int) -> bool:
    return status in _OVERLOAD_STATUSES

