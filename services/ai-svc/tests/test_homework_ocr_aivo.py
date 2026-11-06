# ruff: noqa: RUF001 - the tests assert on math symbols the pipeline emits.
"""HW-1: homework photos are read ONLY by the Aivo-hosted reading model.

Every test uses synthetic images (a valid file signature plus filler bytes)
and a stubbed Aivo model gateway. Nothing here is a real-model accuracy
result: the accuracy eval is human-run (ml/evals/homework_ocr/README.md).
"""

from __future__ import annotations

import base64
import json

import httpx
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import ai_svc.routes.homework as homework_mod
import ai_svc.services.llm_gateway as llm_gateway
import ai_svc.vision.aivo_ocr as aivo_ocr
import ai_svc.vision.ocr_processor as ocr_mod
from ai_svc.vision.ocr_postprocess import (
    estimate_confidence,
    extract_math_expressions,
    normalize_math,
    split_problems,
)
from ai_svc.vision.worksheet_redaction import redact_worksheet_text

HEADERS = {"X-Internal-Auth": "dev-tutor-svc-internal"}
GATEWAY = "http://model-serving.aivo.svc.cluster.local:8080"
PNG_B64 = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\x00" * 64).decode()
JPEG_B64 = base64.b64encode(b"\xff\xd8\xff\xe0" + b"\x00" * 64).decode()
TENANT = "tenant-synthetic-ocr"


@pytest.fixture(autouse=True)
def _aivo_ocr_env(monkeypatch):
    monkeypatch.setenv("AIVO_MODEL_GATEWAY_URL", GATEWAY)
    monkeypatch.setenv("AIVO_SELF_HOSTED_MODELS", "aivo-vision")
    monkeypatch.delenv("AIVO_SELF_HOSTED_FIRST", raising=False)
    monkeypatch.delenv("AIVO_OCR_CONFIRM_THRESHOLD", raising=False)
    monkeypatch.delenv("AIVO_WORKLOAD_TOKEN_FILE", raising=False)
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", "synthetic-static")

    # No hosted path may be touched, ever: the old hosted gateway and the
    # vendor SDK both fail the test if reached.
    async def hosted_forbidden(*_a, **_k):
        raise AssertionError("HW-D1: the homework OCR path reached a hosted model")

    monkeypatch.setattr(llm_gateway, "generate_completion", hosted_forbidden)
    try:
        import litellm

        monkeypatch.setattr(litellm, "acompletion", hosted_forbidden)
    except ImportError:  # pragma: no cover
        pass


class _Gateway:
    """A stubbed Aivo model gateway that records every outbound request."""

    def __init__(self, status: int = 200, output: dict | None = None, body: dict | None = None):
        self.status = status
        self.output = output if output is not None else {"text": ""}
        self.body = body
        self.requests: list[httpx.Request] = []

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.body is not None:
            return httpx.Response(self.status, json=self.body)
        if self.status != 200:
            return httpx.Response(
                self.status,
                json={
                    "unavailable": {"state": "unavailable", "reasonCodes": ["no-active-binding"]}
                },
            )
        return httpx.Response(
            200,
            json={
                "modelId": "aivo-vision",
                "deploymentId": "dep-synthetic",
                "artifactDigest": "sha256:" + "a" * 64,
                "modelVersion": "bakeoff-candidate",
                "stage": "canary",
                "output": self.output,
            },
        )


@pytest.fixture
def gateway(monkeypatch):
    holder: dict[str, _Gateway] = {"gw": _Gateway()}
    real_client = httpx.AsyncClient

    def _dispatch(request: httpx.Request) -> httpx.Response:
        return holder["gw"].handler(request)

    def client_factory(*args, **kwargs):
        kwargs["transport"] = httpx.MockTransport(_dispatch)
        return real_client(*args, **kwargs)

    monkeypatch.setattr(aivo_ocr.httpx, "AsyncClient", client_factory)

    def use(**kwargs) -> _Gateway:
        holder["gw"] = _Gateway(**kwargs)
        return holder["gw"]

    return use


def _client() -> TestClient:
    app = FastAPI()
    app.include_router(homework_mod.router)
    return TestClient(app)


def _ocr(image=PNG_B64, mime="image/png", tenant=TENANT):
    return _client().post(
        "/api/ai/homework/ocr",
        json={"image_base64": image, "mime_type": mime, "tenant_id": tenant},
        headers=HEADERS,
    )


def _only_aivo_gateway(gw: _Gateway) -> None:
    assert gw.requests, "the reading model was never asked"
    for req in gw.requests:
        assert f"{req.url.scheme}://{req.url.host}:{req.url.port}" == GATEWAY
        assert req.url.path == "/api/model-serving/v1/aivo-vision/invoke"


# --------------------------------------------------------------------------
# Wiring: one endpoint, no learner identifiers, typed results
# --------------------------------------------------------------------------


def test_printed_worksheet_is_read_by_aivo_vision_only(gateway):
    gw = gateway(
        output={
            "text": "1. 3 + 4 = ?\n2. Which is bigger?\nA) 1/2\nB) 1/4\n3. Name a shape with 3 sides.",
            "finishReason": "stop",
        }
    )
    res = _ocr()
    assert res.status_code == 200, res.text
    body = res.json()
    _only_aivo_gateway(gw)
    assert [p["number"] for p in body["problems"]] == [1, 2, 3]
    mcq = body["problems"][1]
    assert mcq["problem_type"] == "MCQ"
    assert mcq["extracted_choices"] == ["A) 1/2", "B) 1/4"]
    assert all(not p["needs_confirmation"] for p in body["problems"])
    assert body["model"] == "aivo-vision"
    assert body["deployment_id"] == "dep-synthetic"
    assert body["engine_version"].startswith("aivo-ocr-pipeline/")


def test_request_carries_the_image_and_no_learner_identifiers(gateway):
    gw = gateway(output={"text": "1. 2 + 2 = ?"})
    res = _ocr(image=JPEG_B64, mime="image/jpeg")
    assert res.status_code == 200, res.text
    sent = json.loads(gw.requests[0].content)
    assert sent["task"] == "homework_ocr"
    assert sent["images"] == [{"base64": JPEG_B64, "mimeType": "image/jpeg"}]
    # Exactly these keys — nothing about the learner rides along. The
    # traffic class is the gateway's data-class declaration, not an id.
    assert set(sent) == {
        "task",
        "trafficDataClass",
        "policyVersion",
        "prompt",
        "images",
        "maxNewTokens",
        "temperature",
        "runtimeOptions",
    }
    assert sent["trafficDataClass"] == "real_learner"
    assert TENANT not in json.dumps(sent)
    # The reading model is never asked to solve anything.
    assert "do not solve" in sent["prompt"].lower()


@pytest.mark.asyncio
async def test_gateway_redirect_never_sends_image_to_another_endpoint():
    requests: list[httpx.Request] = []

    def redirect(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return httpx.Response(307, headers={"location": "https://example.invalid/elsewhere"})

    with pytest.raises(aivo_ocr.OcrFailed, match="ocr_unavailable"):
        await aivo_ocr.read_homework_image(
            image_base64=PNG_B64,
            mime_type="image/png",
            tenant_id=TENANT,
            transport=httpx.MockTransport(redirect),
        )
    assert len(requests) == 1
    assert requests[0].url.host == "model-serving.aivo.svc.cluster.local"


def test_handwritten_illegible_problem_needs_confirmation(gateway):
    gateway(output={"text": "1. 12 - 5 = ?\n2. 4 x [illegible] = 2[illegible]"})
    body = _ocr().json()
    first, second = body["problems"]
    assert first["needs_confirmation"] is False
    assert second["needs_confirmation"] is True
    assert second["confidence_source"] == "heuristic"
    assert second["confidence"] < body["confirm_threshold"]
    assert body["needs_confirmation_count"] == 1


def test_runtime_line_scores_win_over_the_heuristic(gateway):
    gateway(
        output={
            "text": "1. 7 + 8 = ?\n2. 9 + 6 = ?",
            "lines": [
                {"text": "1. 7 + 8 = ?", "confidence": 0.98},
                {"text": "9 + 6 = ?", "confidence": 0.41},
            ],
        }
    )
    body = _ocr().json()
    assert body["problems"][1]["confidence_source"] == "runtime"
    assert body["problems"][1]["confidence"] == 0.41
    assert body["problems"][1]["needs_confirmation"] is True


def test_math_is_kept_as_latex(gateway):
    gateway(
        output={
            "text": "1. Add $\\frac{3}{4} + \\frac{1}{4}$\n2. What is 2^3?\n3. 156 ÷ 12 = ?",
        }
    )
    body = _ocr().json()
    assert "\\frac{3}{4} + \\frac{1}{4}" in body["problems"][0]["detected_equations_latex"]
    assert any("^{3}" in latex for latex in body["problems"][1]["detected_equations_latex"])
    assert any("\\div" in latex for latex in body["problems"][2]["detected_equations_latex"])


def test_threshold_is_an_operator_setting(gateway, monkeypatch):
    monkeypatch.setenv("AIVO_OCR_CONFIRM_THRESHOLD", "0.99")
    gateway(output={"text": "1. 3 + 4 = ?"})
    body = _ocr().json()
    assert body["confirm_threshold"] == 0.99
    assert body["problems"][0]["needs_confirmation"] is True


# --------------------------------------------------------------------------
# Failures are typed, never swallowed
# --------------------------------------------------------------------------


def test_unconfigured_reading_model_is_a_typed_503(gateway, monkeypatch):
    gw = gateway(output={"text": "1. 1+1"})
    monkeypatch.delenv("AIVO_SELF_HOSTED_MODELS")
    res = _ocr()
    assert res.status_code == 503
    err = res.json()["detail"]["error"]
    assert err["code"] == "ocr_unavailable" and err["retryable"] is True
    assert err["message"] == "We couldn't read this photo. Try again or type it."
    assert gw.requests == []


def test_gateway_unavailable_is_a_typed_503_not_an_empty_page(gateway):
    gateway(status=503)
    res = _ocr()
    assert res.status_code == 503
    assert res.json()["detail"]["error"]["code"] == "ocr_unavailable"
    assert "problems" not in res.json()


def test_gateway_refusal_is_a_typed_422(gateway):
    gateway(status=422)
    res = _ocr()
    assert res.status_code == 422
    assert res.json()["detail"]["error"]["code"] == "ocr_refused"


def test_blank_page_is_ocr_unreadable(gateway):
    gateway(output={"text": "   "})
    res = _ocr()
    assert res.status_code == 422
    assert res.json()["detail"]["error"]["code"] == "ocr_unreadable"


def test_unattributed_gateway_reply_is_not_used(gateway):
    gateway(body={"output": {"text": "1. 2+2"}})
    res = _ocr()
    assert res.status_code == 503
    assert res.json()["detail"]["error"]["reason"] == "unattributed_response"


def test_scanned_pdf_is_refused_without_any_model_call(gateway):
    gw = gateway(output={"text": "1. 2+2"})
    pdf = base64.b64encode(
        b"%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n"
        b"2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n"
        b"3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 10 10]>>endobj\n"
        b"trailer<</Root 1 0 R>>\n%%EOF"
    ).decode()
    res = _ocr(image=pdf, mime="application/pdf")
    assert res.status_code == 422, res.text
    assert res.json()["detail"]["error"]["code"] == "ocr_unsupported_file"
    assert gw.requests == []


def test_no_tenant_means_no_model_call(gateway):
    gw = gateway(output={"text": "1. 2+2"})
    res = _ocr(tenant=None)
    assert res.status_code == 400
    assert gw.requests == []


def test_the_ocr_module_names_no_hosted_model():
    import inspect

    for module in (ocr_mod, aivo_ocr):
        source = inspect.getsource(module)
        assert "VISION_MODEL_PRIORITY" not in source
        for vendor in ("anthropic/", "gemini/", "openai/", "litellm"):
            assert vendor not in source


# --------------------------------------------------------------------------
# Redaction (HW-4.5): personal details never reach a later model call
# --------------------------------------------------------------------------


def test_worksheet_header_details_are_removed_before_storage(gateway):
    gateway(
        output={
            "text": (
                "Name: Jamie Synthetic\nTeacher: Ms. Example\n"
                "Parent email: parent.synthetic@example.com\n"
                "Call 555-123-4567 with questions\n"
                "1. Maria has 3 apples and buys 4 more. How many now?"
            )
        }
    )
    body = _ocr().json()
    flat = json.dumps(body)
    for leaked in (
        "Jamie Synthetic",
        "Ms. Example",
        "parent.synthetic@example.com",
        "555-123-4567",
    ):
        assert leaked not in flat
    # A name inside the problem is part of the problem.
    assert "Maria has 3 apples" in body["problems"][0]["problem_text"]
    assert body["redactions"]["labelled_field"] >= 2


def test_redaction_keeps_arithmetic():
    out = redact_worksheet_text("1. 1234567 + 89 = ?\n2. 12 - 4 = ?").text
    assert "1234567 + 89" in out and "12 - 4" in out


# --------------------------------------------------------------------------
# Post-processing units (the ONE home — port of homework-svc latex.ts)
# --------------------------------------------------------------------------


def test_normalize_math_fixes_common_misreads():
    text, subs = normalize_math("3 x 4 = l2 and 2**3 and sqrt 9 and pi")
    assert "3 × 4" in text and "2^3" in text and "√" in text and "π" in text
    assert {s["type"] for s in subs} >= {"operator", "function", "greek"}


def test_extract_math_classifies_fractions_and_equations():
    kinds = {e.type: e.latex for e in extract_math_expressions("Find 3/4 then 2 + 3 = 5")}
    assert kinds["fraction"] == "\\frac{3}{4}"
    assert kinds["equation"] == "2 + 3 = 5"


def test_split_problems_falls_back_to_blocks_then_whole():
    assert [p.number for p in split_problems("Read the story.\n\nWrite two sentences.")] == [1, 2]
    assert len(split_problems("Just one question here")) == 1
    assert split_problems("   ") == []


def test_confidence_drops_for_garbage_and_cutoffs():
    assert estimate_confidence("What is 3 + 4?") >= 0.9
    assert estimate_confidence("W#@t ¤¤ 3 ¤ 4?") < 0.75
    assert estimate_confidence("What is 3 + 4?", truncated=True) < 0.75
    assert estimate_confidence("") == 0.0
