"""Typed AI outcomes that leave ai-svc as fixed, frontend-facing bodies (B08).

Every learner-visible AI failure in ``self_hosted_only`` mode is one of these.
``install_error_envelope_handlers`` answers them directly, and also when a
route wrapped one in its own ``HTTPException`` (most routes catch
``Exception`` around the gateway call): the typed body wins, so a learner
surface always sees the same small vocabulary:

    403 {"code": "ai.guardian_permission_required", "learnerId", "purpose"}
    422 {"code": "ai.refused", "reasonCodes", "message"}
    422 {"code": "ai.unsupported_scope", "scope"}
    503 {"code": "ai.temporarily_unavailable"}
    503 {"code": "ai.processor_unavailable", "feature"}

None of these subclass ``RuntimeError`` on purpose: several call sites map
``RuntimeError`` to unrelated statuses (speech-buddy's 409).
"""

from __future__ import annotations

from typing import Any

#: ``transcription`` is the stand-alone /api/ai/transcribe route (speech-eval
#: ASR); the other three are the learner features named in the B08 contract.
PROCESSOR_FEATURES: tuple[str, ...] = ("speech_buddy", "image", "vision", "transcription")

#: Shown when the gateway's refusal carried no learner-safe message.
DEFAULT_REFUSAL_MESSAGE = (
    "I can't help with that request. Let's try a different question about your lesson."
)


class AiTypedError(Exception):
    status_code: int = 503

    def body(self) -> dict[str, Any]:  # pragma: no cover - abstract
        raise NotImplementedError


class SelfHostedUnavailable(AiTypedError):
    """No certified self-hosted binding answered: plane down or timed out,
    canary halted, tenant outside the rollout cohort, no workload token,
    no binding, or the AI kill switch. Never falls back to a vendor."""

    status_code = 503

    def __init__(self, reason: str):
        super().__init__(f"self-hosted inference unavailable: {reason}")
        self.reason = reason

    def body(self) -> dict[str, Any]:
        return {"code": "ai.temporarily_unavailable"}


class HostedProviderForbidden(SelfHostedUnavailable):
    """A non-``aivo-*`` model id reached the LiteLLM call site while the
    inference mode is ``self_hosted_only``. A programming error; the learner
    sees the ordinary unavailable state and nothing is sent."""

    def __init__(self, model: str):
        super().__init__(f"hosted-provider-forbidden:{model}")
        self.model = model


class AiRefused(AiTypedError):
    """The gateway's guardrail refused the request (``state: refused``)."""

    status_code = 422

    def __init__(self, reason_codes: list[str], message: str | None):
        super().__init__("self-hosted guardrail refused the request")
        self.reason_codes = [str(c) for c in reason_codes]
        self.message = message if message and message.strip() else DEFAULT_REFUSAL_MESSAGE

    def body(self) -> dict[str, Any]:
        return {"code": "ai.refused", "reasonCodes": self.reason_codes, "message": self.message}


class AiUnsupportedScope(AiTypedError):
    """The curriculum scope (or modality) is outside what the serving model is
    evaluated for. Raised before the gateway is called when the grounding
    provider says so, or mapped from the gateway's ``unsupported`` state."""

    status_code = 422

    def __init__(self, scope: dict[str, Any] | None, reason_codes: list[str] | None = None):
        super().__init__("curriculum scope is not supported by the serving model")
        self.scope = dict(scope or {})
        self.reason_codes = [str(c) for c in (reason_codes or [])]

    def body(self) -> dict[str, Any]:
        return {"code": "ai.unsupported_scope", "scope": self.scope}


class ProcessorUnavailable(AiTypedError):
    """The feature needs a processor AIVO does not self-host (audio, image
    generation, or vision without an image-capable bound model)."""

    status_code = 503

    def __init__(self, feature: str):
        if feature not in PROCESSOR_FEATURES:
            raise ValueError(f"unknown processor feature: {feature}")
        super().__init__(f"no self-hosted processor for {feature}")
        self.feature = feature

    def body(self) -> dict[str, Any]:
        return {"code": "ai.processor_unavailable", "feature": self.feature}


class GuardianPermissionRequired(AiTypedError):
    """The consent ledger holds no active ``ai_personalization`` grant for
    this learner (or could not be read). Nothing was sent to any model."""

    status_code = 403
    PURPOSE = "ai_personalization"

    def __init__(self, learner_id: str):
        super().__init__("guardian permission for AI processing is required")
        self.learner_id = learner_id

    def body(self) -> dict[str, Any]:
        return {
            "code": "ai.guardian_permission_required",
            "learnerId": self.learner_id,
            "purpose": self.PURPOSE,
        }


class LearnerIdentityRequired(AiTypedError):
    """A learner-bound route was called without ``x-aivo-learner-id`` (or with
    one that disagrees with the body)."""

    status_code = 400

    def __init__(self, reason: str):
        super().__init__(f"learner identity required: {reason}")
        self.reason = reason

    def body(self) -> dict[str, Any]:
        return {"code": "ai.learner_id_required", "reason": self.reason}


def find_typed_error(exc: BaseException | None) -> AiTypedError | None:
    """The first ``AiTypedError`` in ``exc``'s cause/context chain."""
    seen: set[int] = set()
    current = exc
    while current is not None and id(current) not in seen:
        if isinstance(current, AiTypedError):
            return current
        seen.add(id(current))
        current = current.__cause__ or current.__context__
    return None
