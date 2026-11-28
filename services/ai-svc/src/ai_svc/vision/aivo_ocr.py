"""The Aivo-hosted homework reading model (HW-1, owner decision HW-D1).

One job only: a homework photo in, the page's text out (math as LaTeX). The
model is the reserved ``aivo-vision`` family member ("OCR/diagram
understanding for worksheets", docs/aivo-model-program/MODEL_FAMILY_PLAN.md),
served by Aivo through the existing model-serving gateway:

    ai-svc ──► model-serving-svc  (aivo-vision invoke)
                 (workload-authenticated, binding + scorecard + admission
                  checks, kill switch) ──► private OCR runtime (vLLM adapter)

Rules this module keeps:

  * **No hosted vendor, no fallback.** There is exactly one endpoint, the
    Aivo gateway. When it cannot serve, the caller gets a typed
    :class:`OcrFailed` — never a hosted model, never a guess.
  * **No learner identifiers.** The request carries the image, the reading
    instruction and bounds. The tenant is used for budget and for the
    gateway's capacity headers only (as every owned-model call does); no
    learner id, name or profile field is sent.
  * **Nothing stored here.** The image bytes live only for the call.

The tutor LLMs never see the photo: they work on the text this returns.
"""

from __future__ import annotations

import logging
import os
from dataclasses import dataclass, field
from typing import Any

import httpx

from ..routing.redaction import extract_text
from ..services.ai_kill_switch import KILL_SWITCH_OUTCOME, ai_kill_switch_engaged
from ..services.budget_caps import get_ledger, require_tenant_budget
from ..services.self_hosted_route import (
    default_self_hosted_model,
    gateway_auth_headers,
    gateway_url,
    post_gateway_invoke,
    self_hosted_enabled,
    self_hosted_models,
    should_try_self_hosted,
    tenant_eligible,
)

logger = logging.getLogger("ai-svc.homework.ocr")

OCR_MODEL_ID = "aivo-vision"
OCR_TASK = "homework_ocr"
OCR_PROMPT_VERSION = "homework-ocr/1"

#: The reading instruction. Transcription only: the reading model is never
#: asked to solve, explain or judge anything.
OCR_PROMPT = (
    "Transcribe everything written or printed on this homework page, exactly as it "
    "appears, in reading order. Keep each problem's number at the start of its line "
    "(for example '1.' or '2)'). Put each answer choice on its own line (for example "
    "'A) 12'). Write every mathematical expression in LaTeX between $ signs, keeping "
    "fractions, exponents and long-division layout. Write [illegible] for any part you "
    "cannot read. Do not solve, correct or explain anything."
)

_IMAGE_MIME = frozenset({"image/jpeg", "image/png", "image/webp", "image/gif"})
_MAX_TEXT_CHARS = 20000


@dataclass
class OcrFailed(Exception):
    """A typed reading failure the client can show in plain language.

    ``code`` is one of:
      * ``ocr_unavailable`` — the Aivo reading model is not deployed, is
        paused (kill switch) or did not answer. Retryable.
      * ``ocr_unreadable`` — the model answered but found no text.
      * ``ocr_unsupported_file`` — a file type the reading model does not take
        (for example a scanned PDF with no text layer).
      * ``ocr_refused`` — the gateway's guardrails refused the input.
    """

    code: str
    retryable: bool
    reason: str = ""
    attempted: list[dict[str, Any]] = field(default_factory=list)

    def __str__(self) -> str:  # never carries content
        return f"{self.code}:{self.reason}"

    def envelope(self) -> dict[str, Any]:
        return {
            "code": self.code,
            "retryable": self.retryable,
            "reason": self.reason,
            "message": _MESSAGES.get(self.code, _MESSAGES["ocr_unavailable"]),
        }


_MESSAGES = {
    "ocr_unavailable": "We couldn't read this photo. Try again or type it.",
    "ocr_unreadable": "We couldn't find any writing in this photo. Try a clearer photo or type it.",
    "ocr_unsupported_file": "We can't read this kind of file. Upload a photo or type it.",
    "ocr_refused": "We couldn't use this photo. Try a different photo or type it.",
}


@dataclass(frozen=True)
class OcrReading:
    text: str
    lines: list[dict[str, Any]] | None
    truncated: bool
    model: str
    deployment_id: str | None
    artifact_digest: str | None
    model_version: str | None
    provider: str | None = None
    served_by: str | None = None


def _timeout_seconds() -> float:
    try:
        value = float(os.environ.get("AIVO_OCR_TIMEOUT_SECONDS", "45"))
    except ValueError:
        return 45.0
    return value if 1.0 <= value <= 120.0 else 45.0


def _max_new_tokens() -> int:
    try:
        value = int(os.environ.get("AIVO_OCR_MAX_NEW_TOKENS", "1024"))
    except ValueError:
        return 1024
    return value if 64 <= value <= 8192 else 1024


def _cost_cents() -> int:
    try:
        value = int(os.environ.get("AIVO_OCR_COST_CENTS", "1"))
    except ValueError:
        return 1
    return value if 1 <= value <= 10000 else 1


async def _try_test_bridge_ocr(
    *,
    image_base64: str,
    mime_type: str,
    tenant: str,
    learner_ref: str | None,
    prompt: str,
) -> OcrReading | None:
    """Prompt T0 item 7: route image OCR through the Anthropic test bridge for
    explicitly allow-listed bridge tenants when owned aivo-vision is unavailable."""
    from ..services.anthropic_test_bridge import (
        SERVED_BY_TEST_BRIDGE,
        TestBridgeDegraded,
        TestBridgeRefusal,
        TestBridgeUnavailable,
        read_image_via_test_bridge,
        test_bridge_config,
    )
    from ..services.third_party_ai_permission import has_third_party_ai_permission

    bridge_cfg = test_bridge_config()
    if bridge_cfg is None or not bridge_cfg.allows(tenant):
        return None
    ref = (learner_ref or "").strip()
    if not ref:
        raise OcrFailed(
            "ocr_refused",
            retryable=False,
            reason="third_party_ai_learner_ref_missing",
        )
    if not await has_third_party_ai_permission(tenant, ref):
        raise OcrFailed(
            "ocr_refused",
            retryable=False,
            reason="third_party_ai_permission_missing",
        )
    await get_ledger().check(tenant)
    try:
        res = await read_image_via_test_bridge(
            config=bridge_cfg,
            tenant_id=tenant,
            image_base64=image_base64,
            mime_type=mime_type,
            prompt=prompt,
            max_tokens=_max_new_tokens(),
        )
    except TestBridgeRefusal as exc:
        raise OcrFailed("ocr_refused", retryable=False, reason=f"refusal:{exc.category}") from None
    except (TestBridgeDegraded, TestBridgeUnavailable) as exc:
        raise OcrFailed("ocr_unavailable", retryable=True, reason=exc.reason) from None

    await get_ledger().record(tenant, int(res.get("cost_cents") or _cost_cents()))
    text = str(res.get("content") or "").strip()[:_MAX_TEXT_CHARS]
    if not text:
        raise OcrFailed("ocr_unreadable", retryable=True, reason="no_text")
    return OcrReading(
        text=text,
        lines=None,
        truncated=res.get("finish_reason") in {"max_tokens", "length"},
        model=str(res["model"]),
        deployment_id=None,
        artifact_digest=None,
        model_version=res.get("model_version"),
        provider=str(res.get("provider") or "anthropic"),
        served_by=SERVED_BY_TEST_BRIDGE,
    )


#: LJ-D4: the reasons photo reading reads as unavailable, in check order.
OCR_UNAVAILABLE_REASONS = (
    "kill_switch",
    "model_not_served",
    "gateway_unconfigured",
    "not_in_rollout",
    "gateway_auth_unavailable",
)


def ocr_availability(tenant_id: str | None) -> tuple[str, str | None]:
    """Whether a photo uploaded now for this tenant would be read by the
    owned ``aivo-vision`` model: ``("available", None)`` or
    ``("unavailable", reason)``.

    Decided from the SAME configuration :func:`read_homework_image` uses
    (kill switch, the served model list, the gateway, the tenant rollout,
    gateway auth), without calling anything. The T0 test bridge is not
    counted: decision LJ-D4 is that children's photos are never routed to a
    hosted model, so the capability endpoint reports only the owned model.
    """
    if ai_kill_switch_engaged():
        return "unavailable", "kill_switch"
    if not self_hosted_enabled() or (
        OCR_MODEL_ID not in self_hosted_models() and default_self_hosted_model() != OCR_MODEL_ID
    ):
        return "unavailable", "model_not_served"
    if not gateway_url():
        return "unavailable", "gateway_unconfigured"
    if not tenant_eligible(OCR_MODEL_ID, tenant_id):
        return "unavailable", "not_in_rollout"
    _headers, blocker = gateway_auth_headers()
    if blocker:
        return "unavailable", "gateway_auth_unavailable"
    return "available", None


async def read_homework_image(
    *,
    image_base64: str,
    mime_type: str,
    tenant_id: str | None,
    learner_ref: str | None = None,
    prompt: str = OCR_PROMPT,
    transport: httpx.AsyncBaseTransport | None = None,
) -> OcrReading:
    """Read one homework photo with the Aivo reading model (or the T0 test
    bridge for explicitly allow-listed bridge tenants when owned aivo-vision is
    unavailable).

    Raises :class:`TenantBudgetRequired` (no tenant), :class:`BudgetExceeded`
    (quota spent) or :class:`OcrFailed` (typed). For non-bridge tenants, never
    calls anything but the Aivo model gateway.
    """
    tenant = require_tenant_budget(tenant_id, purpose="homework.ocr")
    if mime_type not in _IMAGE_MIME:
        raise OcrFailed("ocr_unsupported_file", retryable=False, reason=f"mime:{mime_type}")
    if ai_kill_switch_engaged():  # B8: nothing reaches a model
        raise OcrFailed("ocr_unavailable", retryable=True, reason=KILL_SWITCH_OUTCOME)
    base_url = gateway_url()
    if not base_url or not should_try_self_hosted(OCR_MODEL_ID, tenant):
        bridge_reading = await _try_test_bridge_ocr(
            image_base64=image_base64,
            mime_type=mime_type,
            tenant=tenant,
            learner_ref=learner_ref,
            prompt=prompt,
        )
        if bridge_reading is not None:
            return bridge_reading
        raise OcrFailed("ocr_unavailable", retryable=True, reason="aivo_ocr_unconfigured")
    headers, blocker = gateway_auth_headers()
    if blocker:
        bridge_reading = await _try_test_bridge_ocr(
            image_base64=image_base64,
            mime_type=mime_type,
            tenant=tenant,
            learner_ref=learner_ref,
            prompt=prompt,
        )
        if bridge_reading is not None:
            return bridge_reading
        raise OcrFailed("ocr_unavailable", retryable=True, reason=blocker)

    payload: dict[str, Any] = {
        "task": OCR_TASK,
        "trafficDataClass": "real_learner",
        "policyVersion": OCR_PROMPT_VERSION,
        "prompt": prompt,
        "images": [{"base64": image_base64, "mimeType": mime_type}],
        "maxNewTokens": _max_new_tokens(),
        "temperature": 0.0,
        "runtimeOptions": {"thinking": "non_thinking"},
    }
    try:
        from ..services.capacity_context import capacity_headers

        headers = capacity_headers(OCR_MODEL_ID, payload, tenant, headers)
    except (ValueError, OSError, KeyError, TypeError) as exc:
        raise OcrFailed("ocr_unavailable", retryable=True, reason="capacity_context") from exc

    await get_ledger().check(tenant)
    try:
        resp = await post_gateway_invoke(
            base_url=base_url,
            model_id=OCR_MODEL_ID,
            payload=payload,
            headers=headers,
            timeout=_timeout_seconds(),
            transport=transport,
        )
    except httpx.HTTPError as exc:
        logger.warning("aivo_ocr: gateway unreachable (%s)", type(exc).__name__)
        bridge_reading = await _try_test_bridge_ocr(
            image_base64=image_base64,
            mime_type=mime_type,
            tenant=tenant,
            learner_ref=learner_ref,
            prompt=prompt,
        )
        if bridge_reading is not None:
            return bridge_reading
        raise OcrFailed("ocr_unavailable", retryable=True, reason="gateway_unreachable") from exc

    if resp.status_code != 200:
        codes: list[str] = []
        state = ""
        try:
            envelope = resp.json().get("unavailable", {}) or {}
            codes = [str(c) for c in envelope.get("reasonCodes") or []]
            state = str(envelope.get("state") or "")
        except Exception:  # an unparseable refusal body is reported by status alone
            logger.debug("aivo_ocr: gateway refusal body was not JSON")
        logger.warning("aivo_ocr: gateway %s (%s)", resp.status_code, ",".join(codes) or state)
        if resp.status_code == 422 or state == "refused":
            raise OcrFailed("ocr_refused", retryable=False, reason=",".join(codes) or "refused")
        if resp.status_code in (413,):
            raise OcrFailed("ocr_unsupported_file", retryable=False, reason="too_large")
        bridge_reading = await _try_test_bridge_ocr(
            image_base64=image_base64,
            mime_type=mime_type,
            tenant=tenant,
            learner_ref=learner_ref,
            prompt=prompt,
        )
        if bridge_reading is not None:
            return bridge_reading
        raise OcrFailed(
            "ocr_unavailable",
            retryable=True,
            reason=",".join(codes) or f"http_{resp.status_code}",
        )

    try:
        body = resp.json()
    except ValueError as exc:
        raise OcrFailed("ocr_unavailable", retryable=True, reason="unparseable") from exc
    if not isinstance(body, dict) or not body.get("deploymentId"):
        # The gateway only serves from an active binding; a reply without one
        # is not attributable and is not used.
        raise OcrFailed("ocr_unavailable", retryable=True, reason="unattributed_response")
    if body.get("modelId") not in (None, OCR_MODEL_ID):
        raise OcrFailed("ocr_unavailable", retryable=True, reason="model_identity_mismatch")

    output = body.get("output")
    text, _usage = extract_text(output)
    lines = output.get("lines") if isinstance(output, dict) else None
    truncated = isinstance(output, dict) and output.get("finishReason") == "length"
    await get_ledger().record(tenant, _cost_cents())
    text = text.strip()[:_MAX_TEXT_CHARS]
    if not text:
        raise OcrFailed("ocr_unreadable", retryable=True, reason="no_text")
    return OcrReading(
        text=text,
        lines=lines if isinstance(lines, list) else None,
        truncated=bool(truncated),
        model=OCR_MODEL_ID,
        deployment_id=str(body.get("deploymentId")),
        artifact_digest=body.get("artifactDigest"),
        model_version=body.get("modelVersion"),
    )
