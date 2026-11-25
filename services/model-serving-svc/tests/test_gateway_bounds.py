"""CC-10 — gateway hard limits, proven BEFORE the registry and BEFORE any
runtime call.

Every request bound is measured server-side (admission.py): body bytes,
JSON nesting depth, prompt/context/output tokens, media count/bytes,
structured-output schema depth/size/keys/refs. Nothing a client declares is
trusted. These tests need no database: the registry lookup is replaced by a
recorder so the assertion "the lookup was never reached" is exact, and the
static-token auth mode is used (CC-05 leaves it open for local/test).
"""

from __future__ import annotations

import base64
import json

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import exc as sa_exc
from starlette.requests import Request

from model_serving_svc import admission, observability
from model_serving_svc.observability import UnsafeLabelError
from model_serving_svc.request_controls import (
    LIMIT_ENV_FIELDS,
    SHED_REASONS,
    AdmissionController,
    RequestShape,
    TenantLimits,
    limits_from_env,
)
from model_serving_svc.routes import invoke as invoke_module

TOKEN = {"x-service-token": "test-token"}
MODEL = "aivo-embed"
URL = f"/api/model-serving/v1/{MODEL}/invoke"


@pytest.fixture(autouse=True)
def _env(monkeypatch):
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "test-token")
    monkeypatch.delenv("AIVO_MODEL_KILL_SWITCH", raising=False)


@pytest.fixture()
def client():
    from model_serving_svc.main import app

    with TestClient(app) as c:
        yield c


@pytest.fixture()
def lookup_recorder(monkeypatch):
    """Replaces the registry lookup: counts how often the pipeline reached
    it. A bounds rejection must leave the count at zero."""
    calls: list[str] = []

    def fake_lookup(model_id: str):
        calls.append(model_id)
        return "registry-database-unconfigured", None

    monkeypatch.setattr(invoke_module, "_lookup_traffic_binding", fake_lookup)
    monkeypatch.setattr(invoke_module, "_lookup_baseline_binding", fake_lookup)
    return calls


def _gate(**limits):
    return admission.reset_for_tests(admission.GatewayAdmission(TenantLimits(**limits)))


# ── Token bound (tokenizer-agnostic, provable) ─────────────────────────────

PROSE = (
    "The quick brown fox jumps over the lazy dog while the teacher explains fractions "
    "to a class of curious learners, and every student writes a short reflection about "
    "what they understood. "
)
_RAW = bytes(range(256)) * 12
#: A deterministic corpus and the REAL cl100k_base token count of each item
#: (tiktoken 0.14.0, measured 2026-09-01 — the numbers are embedded so this
#: proof needs no tokenizer at test time). The adversarial items are the
#: outputs of a greedy / hill-climbing search for the WORST tokens-per-char
#: on cl100k: every ASCII class reaches 1.0 (lowercase letters included), so
#: no estimator charging less than one token per byte can be a bound.
CL100K_CORPUS: list[tuple[str, str, int]] = [
    ("prose", PROSE * 40, 1321),
    ("code", "def f(x):\n    return [i * i for i in range(x) if i % 3 == 0]\n\n" * 60, 1500),
    ("base64", base64.b64encode(_RAW).decode(), 2948),
    ("hex", _RAW.hex(), 3936),
    ("lowercase-hill-climb", "gjvzqkqgjyjy" * 300, 3301),
    ("lowercase-periodic", "fzq" * 1300, 3900),
    ("uppercase-greedy", "DQ" * 2000, 4000),
    ("mixed-case-greedy", "aA" * 2000, 4000),
    ("digit-letter-greedy", "0a" * 2000, 4000),
    ("whitespace-greedy", " \r" * 2000, 4000),
    ("punctuation-greedy", "#%" * 2000, 4000),
    ("digits", "0123456789" * 400, 1334),
    ("cjk", "學習數學很有趣" * 300, 4200),
    ("emoji", "😀🎉📚" * 500, 4000),
    ("cyrillic", "обучение" * 400, 1200),
    ("arabic", "التعلم" * 500, 2500),
    ("combining", "e\u0301" * 2000, 4000),  # e + COMBINING ACUTE: 3 bytes, 2 tokens
    ("zero-width", "\u200b" * 2000, 1000),
]


@pytest.mark.parametrize(
    ("name", "text", "cl100k"), CL100K_CORPUS, ids=[c[0] for c in CL100K_CORPUS]
)
def test_token_bound_is_never_below_the_real_tokenizer(name, text, cl100k):
    bound = admission.token_bound(text)
    assert bound >= cl100k, (name, bound, cl100k)
    assert bound == len(text.encode("utf-8"))
    if "greedy" in name or name == "lowercase-periodic":
        # The adversarial classes sit EXACTLY on the bound: one token per
        # byte. This is the measurement that retired the rate estimator.
        assert bound == cl100k


def test_token_bound_measured_safety_factors_are_as_documented():
    factors = {name: admission.token_bound(text) / real for name, text, real in CL100K_CORPUS}
    assert 5.5 <= factors["prose"] <= 5.7  # the documented price on English prose
    assert 1.3 <= factors["base64"] <= 1.4 and 1.5 <= factors["hex"] <= 1.6
    assert 1.0 <= factors["lowercase-hill-climb"] <= 1.1
    assert min(factors.values()) >= 1.0


def test_token_bound_live_against_cl100k_when_available():
    """Cross-check the embedded numbers against the real tokenizer when it is
    installed (it is in the CC-10 environment); elsewhere the embedded
    counts above remain the proof — this test then states why it did not
    run rather than passing vacuously."""
    tiktoken = pytest.importorskip("tiktoken", reason="tiktoken not installed here")
    try:
        enc = tiktoken.get_encoding("cl100k_base")
    except Exception as exc:  # the BPE file is fetched on first use
        pytest.skip(f"cl100k_base unavailable offline: {type(exc).__name__}")
    for name, text, cl100k in CL100K_CORPUS:
        assert len(enc.encode(text, disallowed_special=())) == cl100k, name


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("", 0),
        ("hello world", 11),
        ("日本語", 9),
        ("café", 5),
        ("a" * 4000, 4000),
        ("\ud800", 3),  # a lone surrogate from JSON counts, never raises
    ],
)
def test_token_bound_is_the_utf8_length(text, expected):
    assert admission.token_bound(text) == expected


# ── Raw-body bounds ────────────────────────────────────────────────────────


def test_json_depth_scan_ignores_brackets_inside_strings_and_escapes():
    assert admission.json_nesting_depth(b'{"a": "[[[[", "b": "\\"[["}', 10) == 1
    assert admission.json_nesting_depth(b"[[[[]]]]", 10) == 4
    assert admission.json_nesting_depth(b"[" * 500, 32) == 33  # early exit past the limit


def test_bracket_bomb_is_refused_before_the_decoder(monkeypatch):
    limits = TenantLimits(max_json_depth=8)
    bomb = b"[" * 100_000 + b"]" * 100_000
    with pytest.raises(admission.RequestRejected) as exc:
        admission.parse_body(bomb, limits)
    assert exc.value.status == 422 and exc.value.reasons == ["json-depth-exceeded"]


def test_parse_body_shapes():
    limits = TenantLimits()
    assert admission.parse_body(b"", limits) == {}
    assert admission.parse_body(b"   ", limits) == {}
    with pytest.raises(admission.RequestRejected) as not_json:
        admission.parse_body(b"{not json", limits)
    assert not_json.value.status == 400
    with pytest.raises(admission.RequestRejected) as not_object:
        admission.parse_body(b"[1, 2, 3]", limits)
    assert not_object.value.reasons == ["request-body-not-object"]


@pytest.mark.asyncio
async def test_streamed_body_without_content_length_is_cut_at_the_cap():
    """A chunked upload (no Content-Length) is refused the moment the cap is
    crossed — the remaining chunks are never consumed."""
    chunks = [b"x" * 600, b"y" * 600, b"z" * 600]
    consumed: list[int] = []

    async def receive():
        if not chunks:
            return {"type": "http.request", "body": b"", "more_body": False}
        chunk = chunks.pop(0)
        consumed.append(len(chunk))
        return {"type": "http.request", "body": chunk, "more_body": bool(chunks)}

    scope = {"type": "http", "method": "POST", "path": "/", "headers": [], "query_string": b""}
    request = Request(scope, receive)
    with pytest.raises(admission.RequestRejected) as exc:
        await admission.read_bounded_body(request, 1000)
    assert exc.value.status == 413 and exc.value.reasons == ["request-bytes-exceeded"]
    assert consumed == [600, 600]  # the third chunk was never read


# ── Measurement ────────────────────────────────────────────────────────────


def _measure(body: dict, **limits) -> admission.RequestMeasure:
    raw = json.dumps(body).encode("utf-8")
    return admission.measure_body(raw, body, TenantLimits(**limits))


def test_prompt_bound_covers_every_string_the_runtime_would_see_keys_included():
    measure = _measure(
        {"prompt": "hello world", "messages": [{"role": "user", "content": "hi there"}]}
    )
    keys = len("prompt") + len("messages") + len("role") + len("content")
    values = len("hello world") + len("user") + len("hi there")
    assert measure.prompt_token_bound == keys + values
    assert measure.media_count == 0 and measure.schema_token_bound == 0


def test_large_dict_keys_and_scalars_are_counted():
    huge_key = "k" * 50_000
    measure = _measure({huge_key: 1, "n": [12345, 2.5, True, None]})
    # key 50 000 + "1" + key "n" + "12345" + "2.5" + a boolean (5) + null (4)
    assert measure.prompt_token_bound == 50_000 + 1 + 1 + 5 + 3 + 5 + 4


def test_text_inside_media_items_is_counted_towards_the_prompt_bound():
    caption = "c" * 30_000
    measure = _measure(
        {"images": [{"caption": caption, "data": "A" * 400, "meta": {"alt": "x" * 100}}]}
    )
    assert measure.media_count == 1 and measure.media_bytes == 300
    assert measure.prompt_token_bound == (
        len("images") + len("caption") + 30_000 + len("data") + len("meta") + len("alt") + 100
    )
    urls = _measure({"images": ["https://media.example/" + "u" * 500]})
    assert urls.media_bytes == 0 and urls.prompt_token_bound == len("images") + 22 + 500


def test_inline_media_is_sized_and_excluded_from_prompt_tokens():
    b64 = "A" * 4000
    measure = _measure(
        {
            "prompt": "describe",
            "images": [{"data": b64}, "data:image/png;base64," + "B" * 400],
            "attachments": {"url": "https://media.example/x", "bytes": 12},
        }
    )
    assert measure.media_count == 3
    assert measure.media_bytes == 3000 + 300 + 12
    assert measure.media_item_max_bytes == 3000
    # Inline bytes never count as prompt; every other string and key does.
    assert measure.prompt_token_bound == (
        len("prompt")
        + len("describe")
        + len("images")
        + len("data")
        + len("attachments")
        + len("url")
        + len("https://media.example/x")
        + len("bytes")
    )


def test_data_url_outside_a_media_subtree_is_prompt_text_and_media():
    """Review of r2 (P1): a string that merely LOOKS like a data URL used to
    be dropped from the prompt bound. The runtime adapter reads ``prompt``
    / ``messages[].content`` as text whatever it looks like, so it is
    bounded in full as text — and, being a data URL, sized as media too."""
    url = "data:image/jpeg;base64," + "C" * 800
    measure = _measure({"prompt": url})
    assert measure.prompt_token_bound == len("prompt") + len(url)
    assert measure.media_count == 1 and measure.media_bytes == 600
    chat = _measure({"messages": [{"role": "user", "content": url}]})
    assert chat.prompt_token_bound == (
        len("messages") + len("role") + len("user") + len("content") + len(url)
    )
    parts = _measure({"messages": [{"role": "user", "content": [{"type": "text", "text": url}]}]})
    assert parts.prompt_token_bound >= len(url)


def test_media_and_schema_keys_are_recognised_on_the_body_only():
    """The contract's media/schema subtrees are keys of the body itself —
    what the runtime adapter reads (``body["images"]``,
    ``body["responseSchema"]``). The same key names nested inside
    ``messages`` are forwarded as part of the text payload, so they are
    bounded as prompt bytes, never parked in a media or schema budget."""
    nested = {
        "messages": [
            {
                "role": "user",
                "content": "x",
                "images": ["A" * 4000],
                "responseSchema": {"type": "object"},
            }
        ]
    }
    measure = _measure(nested)
    assert measure.media_count == 0 and measure.media_bytes == 0
    assert measure.schema_token_bound == 0 and measure.schema_depth == 0
    assert measure.prompt_token_bound == (
        len("messages")
        + len("role")
        + len("user")
        + len("content")
        + 1
        + len("images")
        + 4000
        + len("responseSchema")
        + len("type")
        + len("object")
    )
    # A tool-call list is counted wherever it sits (chat messages carry them).
    assert _measure({"messages": [{"tool_calls": [{}, {}]}]}).tool_calls == 2


_PAYLOAD = "data:text/plain," + "p" * 5000


@pytest.mark.parametrize(
    "body",
    [
        {"prompt": _PAYLOAD},
        {"messages": [{"role": "user", "content": _PAYLOAD}]},
        {"messages": [{"role": "user", "content": [{"type": "text", "text": _PAYLOAD}]}]},
        {"messages": [{"role": "user", "content": "x", "images": [_PAYLOAD]}]},
        {"content": _PAYLOAD},
        {"data": _PAYLOAD},
        {"prompt": {"nested": {"deeper": [_PAYLOAD]}}},
        {"prompt": "x", "system": _PAYLOAD},
        {"images": [{"caption": _PAYLOAD, "data": "A" * 8}]},
        {"images": [{"url": "https://media.example/x", "alt": _PAYLOAD}]},
    ],
    ids=[
        "prompt",
        "messages-content",
        "messages-content-parts",
        "nested-images-key",
        "top-level-content-key",
        "top-level-data-key",
        "deep-nesting",
        "system",
        "media-caption",
        "media-alt",
    ],
)
def test_every_text_path_is_bounded_whatever_the_text_looks_like(body):
    """No shape of body carries the payload past the prompt bound: the bound
    is at least the payload's byte length in every one of these places."""
    assert _measure(body).prompt_token_bound >= len(_PAYLOAD)


def test_declared_media_size_is_not_trusted_downwards_but_is_honoured_upwards():
    small_claim = _measure({"images": [{"data": "D" * 4000, "bytes": 1}]})
    assert small_claim.media_item_max_bytes == 3000  # measured wins over the claim
    big_claim = _measure({"images": [{"url": "https://media.example/x", "bytes": 10**9}]})
    assert big_claim.media_item_max_bytes == 10**9  # a declared-huge item refuses early


def test_schema_measurement_depth_keys_bytes_and_refs():
    schema = {"type": "object", "properties": {"a": {"type": "array", "items": {"type": "string"}}}}
    measure = _measure({"prompt": "x", "responseSchema": schema})
    assert measure.schema_depth == 4
    assert measure.schema_keys == 6
    assert measure.schema_bytes == len(json.dumps(schema, separators=(",", ":")))
    assert measure.schema_token_bound == measure.schema_bytes
    assert measure.prompt_token_bound == len("prompt") + 1 + len("responseSchema")
    remote = _measure({"schema": {"$ref": "https://evil.example/schema.json"}})
    assert "schema-ref-not-local" in remote.schema_issues
    local = _measure({"schema": {"$ref": "#/definitions/x"}})
    assert local.schema_issues == ()


def test_schema_depth_bomb_is_measured_not_recursed():
    node: dict = {"type": "string"}
    for _ in range(300):
        node = {"type": "object", "properties": {"n": node}}
    measure = _measure({"schema": node})
    assert measure.schema_depth == 601


@pytest.mark.parametrize(
    ("body", "requested", "issues"),
    [
        ({"maxNewTokens": 12}, 12, ()),
        ({"max_tokens": 5, "maxNewTokens": 9}, 9, ()),
        ({"options": {"max_output_tokens": 77}}, 77, ()),
        ({"maxTokens": "999"}, None, ("output-tokens-invalid:maxTokens",)),
        ({"maxTokens": True}, None, ("output-tokens-invalid:maxTokens",)),
        ({"maxNewTokens": 0}, None, ("output-tokens-invalid:maxNewTokens",)),
        ({}, None, ()),
    ],
)
def test_output_cap_aliases_are_validated_server_side(body, requested, issues):
    measure = _measure(body)
    assert measure.requested_output_tokens == requested
    assert measure.output_token_issues == issues


def test_missing_output_cap_is_injected_never_left_unbounded():
    body = {"prompt": "x"}
    measure = _measure(body)
    forwarded = admission.bounded_forward_body(body, measure, TenantLimits(max_output_tokens=256))
    assert forwarded["maxNewTokens"] == 256
    assert "maxNewTokens" not in body  # the caller's body is not mutated
    explicit = {"prompt": "x", "maxNewTokens": 5}
    assert admission.bounded_forward_body(explicit, _measure(explicit), TenantLimits()) == explicit


def test_context_tokens_add_prompt_schema_and_output():
    body = {"prompt": "one two three", "maxNewTokens": 10, "schema": {"type": "object"}}
    measure = _measure(body)
    prompt = len("prompt") + len("one two three") + len("maxNewTokens") + len("10") + len("schema")
    assert measure.prompt_token_bound == prompt
    assert measure.context_tokens(1024) == prompt + measure.schema_token_bound + 10
    shape = admission.request_shape(measure, body, TenantLimits())
    assert shape.context_tokens == measure.context_tokens(1024)
    assert shape.output_tokens == 10 and shape.input_tokens == prompt


def test_tool_calls_are_counted():
    assert _measure({"tools": [{}, {}, {}]}).tool_calls == 3


# ── Tenant boundary + labels (privacy) ─────────────────────────────────────


def test_boundary_key_is_a_digest_of_the_authenticated_subject_only():
    key = admission.boundary_key("system:sa:ai-svc")
    assert len(key) == 32 and "ai-svc" not in key and "system" not in key
    assert key != admission.boundary_key("system:sa:other")
    assert key == admission.boundary_key("system:sa:ai-svc")
    with pytest.raises(ValueError):
        admission.boundary_key("")


def test_body_tenant_ids_cannot_rotate_out_of_the_principal_boundary(client, lookup_recorder):
    """One authenticated workload, 20 000 distinct tenantId values: the
    boundary never changes, so the per-boundary rate limit still applies and
    no table grows — the quota is bound to the principal, not to client
    input."""
    gate = _gate(requests_per_minute=3)
    statuses = []
    for i in range(6):
        res = client.post(URL, json={"prompt": "x", "tenantId": f"tenant-{i}"}, headers=TOKEN)
        statuses.append(res.status_code)
    assert statuses == [503, 503, 503, 429, 429, 429]  # admitted (no registry) x3, then shed
    assert lookup_recorder == [MODEL] * 3
    assert gate.tracked_boundaries == 1 and gate.controller.tracked_boundaries == 1
    keys = {admission.boundary_key("system:sa:ai-svc") for _ in range(20_000)}
    assert len(keys) == 1


def test_admission_counters_refuse_identifier_labels_and_keep_reasons_closed():
    observability.record_admission(MODEL, "shed", "rate-limit-exceeded:detail that must not label")
    snapshot = observability.admission_snapshot()
    assert snapshot["aivo_model_admission_shed_total"] == [
        {"model_id": MODEL, "outcome": "shed", "shed_reason": "rate-limit-exceeded", "value": 1}
    ]
    with pytest.raises(UnsafeLabelError):
        observability.record_admission("learner-42", "shed", "rate-limit-exceeded")
    with pytest.raises(UnsafeLabelError):
        observability.record_admission(MODEL, "not-an-outcome")
    assert "shed_reason" in observability.metric_contract()["allowedLabels"]


def test_every_shed_reason_has_a_status():
    for reason in SHED_REASONS:
        if reason == "deadline-exceeded":  # answered by the serving path (504)
            continue
        assert reason in admission._STATUS_BY_REASON, reason


# ── Configuration (fail closed) ────────────────────────────────────────────


def test_limits_from_env_reports_every_malformed_variable():
    with pytest.raises(ValueError) as exc:
        limits_from_env(
            {
                "AIVO_GATEWAY_MAX_REQUEST_BYTES": "lots",
                "AIVO_GATEWAY_MAX_OUTPUT_TOKENS": "-5",
                "AIVO_GATEWAY_TOTAL_DEADLINE_SECONDS": "99999",
            }
        )
    message = str(exc.value)
    assert "AIVO_GATEWAY_MAX_REQUEST_BYTES: not a number" in message
    assert "AIVO_GATEWAY_MAX_OUTPUT_TOKENS: must be > 0" in message
    assert "AIVO_GATEWAY_TOTAL_DEADLINE_SECONDS: above ceiling" in message
    with pytest.raises(ValueError, match="exceeds the total deadline"):
        limits_from_env(
            {
                "AIVO_GATEWAY_MAX_QUEUE_WAIT_SECONDS": "10",
                "AIVO_GATEWAY_TOTAL_DEADLINE_SECONDS": "5",
            }
        )
    limits = limits_from_env(
        {"AIVO_GATEWAY_MAX_REQUEST_BYTES": "2048", "AIVO_GATEWAY_MAX_MEDIA_COUNT": "1"}
    )
    assert limits.max_request_bytes == 2048 and limits.max_images == 1
    assert set(LIMIT_ENV_FIELDS.values()) <= set(TenantLimits.__dataclass_fields__)


def test_misconfigured_bounds_refuse_to_serve(client, monkeypatch, lookup_recorder):
    monkeypatch.setenv("AIVO_GATEWAY_MAX_REQUEST_BYTES", "unbounded")
    admission.reset_for_tests()
    res = client.post(URL, json={"prompt": "x"}, headers=TOKEN)
    assert res.status_code == 503
    assert res.json()["unavailable"]["reasonCodes"] == ["gateway-bounds-misconfigured"]
    assert lookup_recorder == []


# ── The route: every bound refuses BEFORE the registry lookup ──────────────


def test_control_request_reaches_the_registry_after_admission(client, lookup_recorder):
    _gate()
    res = client.post(URL, json={"prompt": "hello"}, headers=TOKEN)
    assert res.status_code == 503
    assert res.json()["unavailable"]["reasonCodes"] == ["registry-database-unconfigured"]
    assert lookup_recorder == [MODEL]
    admitted = observability.admission_snapshot()["aivo_model_requests_total"]
    assert admitted == [{"model_id": MODEL, "outcome": "admitted", "value": 1}]


def test_oversized_declared_body_is_413_before_anything(client, lookup_recorder):
    _gate(max_request_bytes=256)
    res = client.post(
        URL,
        content=b'{"prompt": "' + b"x" * 1000 + b'"}',
        headers={**TOKEN, "content-type": "application/json"},
    )
    assert res.status_code == 413
    body = res.json()
    assert body["error"] == "request_rejected"
    assert body["reasonCodes"] == ["request-bytes-exceeded"]
    assert lookup_recorder == []


def test_json_depth_bomb_is_422_before_anything(client, lookup_recorder):
    _gate(max_json_depth=8)
    bomb = b'{"prompt": ' + b"[" * 5000 + b"]" * 5000 + b"}"
    res = client.post(URL, content=bomb, headers={**TOKEN, "content-type": "application/json"})
    assert res.status_code == 422
    assert res.json()["reasonCodes"] == ["json-depth-exceeded"]
    assert lookup_recorder == []


def test_prompt_tokens_over_the_limit_are_422(client, lookup_recorder):
    _gate(max_input_tokens=50)
    res = client.post(URL, json={"prompt": "word " * 200}, headers=TOKEN)
    assert res.status_code == 422
    assert res.json()["reasonCodes"] == ["input-tokens-exceeded"]
    assert lookup_recorder == []


def test_client_declared_output_cap_over_the_limit_is_422(client, lookup_recorder):
    _gate(max_output_tokens=64)
    res = client.post(URL, json={"prompt": "x", "max_tokens": 100_000}, headers=TOKEN)
    assert res.status_code == 422
    assert res.json()["reasonCodes"] == ["output-tokens-exceeded"]
    assert lookup_recorder == []


def test_invalid_output_cap_is_422(client, lookup_recorder):
    _gate()
    res = client.post(URL, json={"prompt": "x", "maxTokens": "1e9"}, headers=TOKEN)
    assert res.status_code == 422
    assert res.json()["reasonCodes"] == ["output-tokens-invalid:maxTokens"]
    assert lookup_recorder == []


def test_context_over_the_limit_is_422(client, lookup_recorder):
    _gate(max_input_tokens=100, max_output_tokens=100, max_context_tokens=120)
    # 71 prompt bytes (within the input bound) + 100 output > 120 context.
    res = client.post(URL, json={"prompt": "word " * 10, "maxNewTokens": 100}, headers=TOKEN)
    assert res.status_code == 422
    assert res.json()["reasonCodes"] == ["context-size-exceeded"]
    assert lookup_recorder == []


_DATA_URL_PROMPT = "data:text/plain," + "p" * 700_000  # 700 KB < the 1 MiB request cap


@pytest.mark.parametrize(
    "body",
    [
        {"prompt": _DATA_URL_PROMPT},
        {"messages": [{"role": "user", "content": _DATA_URL_PROMPT}]},
        {"messages": [{"role": "user", "content": [{"type": "text", "text": _DATA_URL_PROMPT}]}]},
        {"messages": [{"role": "user", "content": "x", "images": [_DATA_URL_PROMPT]}]},
    ],
    ids=["prompt", "messages-content", "messages-content-parts", "nested-images-key"],
)
def test_data_url_prompt_cannot_bypass_the_token_bound(client, lookup_recorder, body):
    """Review of r2 (P1), reproduced at the route with the DEFAULT limits
    (8192 prompt tokens, 1 MiB body): a ~700 KB prompt that starts with
    ``data:`` was admitted (counted as media only) and forwarded verbatim;
    the same prompt without the prefix was refused. Both are refused now,
    before the registry is ever consulted."""
    _gate()
    res = client.post(URL, json=body, headers=TOKEN)
    assert res.status_code == 422, res.text
    assert res.json()["reasonCodes"] == ["input-tokens-exceeded"]
    assert lookup_recorder == []


def test_data_url_prompt_cannot_bypass_the_context_bound(client, lookup_recorder):
    _gate(max_input_tokens=100_000, max_output_tokens=100, max_context_tokens=120)
    body = {"prompt": "data:text/plain," + "p" * 200, "maxNewTokens": 100}
    res = client.post(URL, json=body, headers=TOKEN)
    assert res.status_code == 422
    assert res.json()["reasonCodes"] == ["context-size-exceeded"]
    assert lookup_recorder == []


def test_too_many_media_items_is_422(client, lookup_recorder):
    _gate(max_images=2)
    res = client.post(
        URL, json={"images": ["https://m/1", "https://m/2", "https://m/3"]}, headers=TOKEN
    )
    assert res.status_code == 422
    assert res.json()["reasonCodes"] == ["image-count-exceeded"]
    assert lookup_recorder == []


def test_inline_media_bytes_over_the_limit_is_413(client, lookup_recorder):
    _gate(max_media_bytes=1000, max_media_item_bytes=1000, max_request_bytes=100_000)
    res = client.post(URL, json={"images": [{"data": "A" * 4000}]}, headers=TOKEN)
    assert res.status_code == 413
    assert res.json()["reasonCodes"] == ["media-bytes-exceeded"]
    assert lookup_recorder == []


def test_schema_depth_bomb_is_422(client, lookup_recorder):
    # Within the body's JSON-depth bound (so the schema bound, not the
    # bracket-bomb scan, is what refuses it): 12 levels = 25 schema levels.
    _gate(max_schema_depth=6, max_json_depth=64)
    node: dict = {"type": "string"}
    for _ in range(12):
        node = {"type": "object", "properties": {"n": node}}
    res = client.post(URL, json={"prompt": "x", "schema": node}, headers=TOKEN)
    assert res.status_code == 422
    assert res.json()["reasonCodes"] == ["schema-depth-exceeded"]
    assert lookup_recorder == []


def test_schema_key_flood_is_422(client, lookup_recorder):
    _gate(max_schema_keys=50)
    schema = {"type": "object", "properties": {f"k{i}": {"type": "string"} for i in range(200)}}
    res = client.post(URL, json={"prompt": "x", "schema": schema}, headers=TOKEN)
    assert res.status_code == 422
    assert res.json()["reasonCodes"] == ["schema-keys-exceeded"]
    assert lookup_recorder == []


def test_remote_schema_ref_is_422(client, lookup_recorder):
    _gate()
    res = client.post(URL, json={"schema": {"$ref": "https://evil.example/s.json"}}, headers=TOKEN)
    assert res.status_code == 422
    assert res.json()["reasonCodes"] == ["schema-ref-not-local"]
    assert lookup_recorder == []


def test_non_object_body_is_422(client, lookup_recorder):
    _gate()
    res = client.post(URL, content=b"[1,2]", headers={**TOKEN, "content-type": "application/json"})
    assert res.status_code == 422
    assert res.json()["reasonCodes"] == ["request-body-not-object"]
    assert lookup_recorder == []


def test_rejections_are_counted_without_identifiers(client, lookup_recorder):
    _gate(max_input_tokens=1)
    client.post(URL, json={"prompt": "two words", "tenantId": "tenant-acme"}, headers=TOKEN)
    shed = observability.admission_snapshot()["aivo_model_admission_shed_total"]
    assert shed == [
        {
            "model_id": MODEL,
            "outcome": "rejected",
            "shed_reason": "input-tokens-exceeded",
            "value": 1,
        }
    ]
    assert "acme" not in json.dumps(observability.admission_snapshot())


def test_kill_switch_still_wins_before_bounds(client, monkeypatch, lookup_recorder):
    monkeypatch.setenv("AIVO_MODEL_KILL_SWITCH", MODEL)
    _gate(max_request_bytes=10)
    res = client.post(URL, json={"prompt": "x" * 100}, headers=TOKEN)
    assert res.status_code == 503 and res.json()["unavailable"]["reasonCodes"] == ["kill-switch"]
    assert lookup_recorder == []


def test_shadow_invoke_enforces_the_same_bounds(client, lookup_recorder):
    _gate(max_input_tokens=3)
    res = client.post(
        f"/api/model-serving/v1/{MODEL}/shadow-invoke",
        json={"prompt": "one two three four five"},
        headers=TOKEN,
    )
    assert res.status_code == 422 and res.json()["reasonCodes"] == ["input-tokens-exceeded"]
    assert lookup_recorder == []


# ── The sync controller honours the new ceilings ───────────────────────────


@pytest.mark.parametrize(
    ("shape", "reason"),
    [
        (RequestShape(request_bytes=2_000_000), "request-bytes-exceeded"),
        (RequestShape(media_bytes=10**9), "media-bytes-exceeded"),
        (RequestShape(media_item_max_bytes=10**9), "media-item-bytes-exceeded"),
        (RequestShape(schema_depth=99), "schema-depth-exceeded"),
        (RequestShape(schema_bytes=10**7), "schema-size-exceeded"),
        (RequestShape(schema_keys=10**5), "schema-keys-exceeded"),
    ],
)
def test_controller_refuses_each_new_ceiling(shape, reason):
    decision = AdmissionController().admit("t", MODEL, shape)
    assert not decision.admitted and decision.reason == reason
    assert reason in SHED_REASONS


# ── The workforce modelOversight lever (0446) sits WITH the kill switch ────
#
# Same posture kill_switch.py documents for the shared runtime lever: a store
# that does not exist (no registry engine in local/test — production boot
# refuses that posture — or migration 0446 not applied here) is a DEFINITE
# empty answer and the other levers remain the authority; only a CONFIGURED,
# provisioned store that cannot be read is an unknown safety-lever state and
# fails closed. An absent lever must never mask the registry's own honest
# reason codes behind workforce-policy-unavailable.


class _PgError(Exception):
    def __init__(self, message: str, pgcode: str) -> None:
        super().__init__(message)
        self.pgcode = pgcode


def _missing_table() -> sa_exc.ProgrammingError:
    return sa_exc.ProgrammingError(
        "SELECT 1", {}, _PgError('relation "workforce_runtime_policy" does not exist', "42P01")
    )


def _unreadable_store() -> sa_exc.OperationalError:
    return sa_exc.OperationalError("SELECT 1", {}, _PgError("terminating connection", "57P01"))


def _raising(error: BaseException):
    def query(_fn):
        raise error

    return query


@pytest.mark.parametrize(
    ("registry_query", "blocked"),
    [
        (lambda _fn: None, None),  # no registry engine: the lever has no store
        (_raising(_missing_table()), None),  # 0446 not applied: unprovisioned, definite empty
        (_raising(_unreadable_store()), "workforce-policy-unavailable"),  # fail closed
        (lambda _fn: False, None),  # provisioned, no hold row
        (lambda _fn: True, "workforce-model-hold"),  # the hold stops serving
    ],
    ids=["unconfigured", "unprovisioned", "unreadable", "not-held", "held"],
)
def test_workforce_lever_postures_match_the_kill_switch_rules(
    monkeypatch, registry_query, blocked
):
    monkeypatch.setattr(invoke_module.kill_switch, "blocking_reason", lambda _m: None)
    monkeypatch.setattr(invoke_module, "registry_query", registry_query)
    assert invoke_module._kill_switch_block(MODEL) == blocked


def test_an_unreadable_workforce_store_fails_invoke_closed(client, lookup_recorder, monkeypatch):
    monkeypatch.setattr(invoke_module.kill_switch, "blocking_reason", lambda _m: None)
    monkeypatch.setattr(invoke_module, "registry_query", _raising(_unreadable_store()))
    res = client.post(URL, json={"prompt": "hi"}, headers=TOKEN)
    assert res.status_code == 503
    assert res.json()["unavailable"]["reasonCodes"] == ["workforce-policy-unavailable"]
    assert lookup_recorder == []  # refused before the registry was consulted


def test_an_absent_workforce_store_never_masks_the_registry_answer(
    client, lookup_recorder, monkeypatch
):
    monkeypatch.setattr(invoke_module.kill_switch, "blocking_reason", lambda _m: None)
    monkeypatch.setattr(invoke_module, "registry_query", lambda _fn: None)
    res = client.post(URL, json={"prompt": "hi"}, headers=TOKEN)
    assert res.status_code == 503
    assert res.json()["unavailable"]["reasonCodes"] == ["registry-database-unconfigured"]
    assert lookup_recorder == [MODEL]  # the registry WAS reached and answered honestly
