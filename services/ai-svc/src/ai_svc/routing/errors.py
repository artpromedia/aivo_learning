"""Typed outcomes the routes translate into contract envelopes."""

from __future__ import annotations


class HighImpactReviewQueued(Exception):
    """A high-impact task could not be served with a validated answer and was
    queued for a human — NEVER downgraded to a lesser model or a weaker
    answer. Routes answer 503 with a non-retryable envelope naming the
    review id (no content, no scores)."""

    def __init__(self, *, task_type: str, review_id: str | None, reason_codes: list[str]):
        super().__init__(f"high-impact task {task_type} queued for human review")
        self.task_type = task_type
        self.review_id = review_id
        self.reason_codes = list(reason_codes)

    def envelope(self) -> dict[str, object]:
        return {
            "code": "review-queued",
            "message": "This request needs a human review before it can be served.",
            "retryable": False,
            "details": {"taskType": self.task_type, "reviewId": self.review_id},
        }


class ThirdPartyTransferNotPermitted(Exception):
    """A hosted (third-party) provider was the only way to serve this
    request, and the transfer is not permitted for this learner.

    The subprocessor register records the hosted AI processor with
    ``parentalPermission: "required"``: prompt content derived from a
    learner may not leave for a third party without an explicit, active
    guardian permission scoped to third-party AI. Self-hosted inference is
    not a transfer and is never gated by this.

    Raised INSTEAD of falling back to the hosted chain — the point is that
    the transfer does not happen, so there is no answer to return. Routes
    translate it into a non-retryable 403 naming the permission, and the
    surface asks a grown-up rather than showing an error: a decision nobody
    has made yet is not a failure.
    """

    def __init__(self, *, learner_id: str | None = None, purpose: str | None = None):
        super().__init__("third-party AI transfer is not permitted for this learner")
        self.learner_id = learner_id
        self.purpose = purpose

    #: The API error vocabulary is CLOSED and mirrored in
    #: packages/aivo-intelligence-contracts (schema + built dist), so this
    #: refusal speaks the existing ``forbidden`` code and carries its
    #: specificity in ``details.permission`` rather than widening a shared,
    #: versioned contract for one refusal.
    PERMISSION = "third_party_ai"
    MESSAGE = (
        "This needs a grown-up's permission before it can be sent to our AI "
        "helper. Nothing has been sent."
    )

    def details(self) -> dict[str, object]:
        return {"permission": self.PERMISSION, "purpose": self.purpose}


class SelfHostedUnavailable(Exception):
    """A self-hosted-only request could not be served by any AIVO pool or
    plane deployment (BX03: content generation never reaches a hosted
    vendor).

    Raised INSTEAD of the hosted cascade — nothing left the building, so
    there is no answer to return. Unlike ``ThirdPartyTransferNotPermitted``
    (a permission that nobody has granted), this is an availability state:
    the routes translate it into a RETRYABLE 503 so callers (the
    pre-generation job, the intake resolver) back off and retry when a
    deployment comes up, rather than asking a guardian for anything.
    """

    def __init__(self, *, task_type: str | None = None, attempted: list[dict] | None = None):
        super().__init__("no self-hosted deployment could serve this request")
        self.task_type = task_type
        #: The attempted ladder with per-model outcomes (same entries the
        #: routing receipt records), so the envelope says what was tried
        #: without the caller needing receipt access.
        self.attempted = list(attempted or [])

    def envelope(self) -> dict[str, object]:
        return {
            "code": "self_hosted_unavailable",
            "message": (
                "Lesson generation runs only on AIVO's own models, and none "
                "could serve this request right now. Nothing was sent to a "
                "third-party provider."
            ),
            "retryable": True,
            "details": {
                "taskType": self.task_type,
                "attempted": self.attempted,
            },
        }


class AnthropicFallbackUnavailable(SelfHostedUnavailable):
    """A vendor attempt failed; never claim that no third party was called."""

    def envelope(self) -> dict[str, object]:
        return {
            "code": "dependency-unavailable",
            "message": "AI generation is temporarily unavailable. Please try again.",
            "retryable": True,
            "details": {"taskType": self.task_type, "attempted": self.attempted},
        }


class AnthropicOutputRejected(AnthropicFallbackUnavailable):
    """A provider response failed validation and must not be served."""

    def __init__(
        self,
        *,
        attempted: list[dict],
        model: str,
        prompt_tokens: int,
        completion_tokens: int,
        retryable: bool,
        feedback: str = "",
        finish_reason: str | None = None,
        failed_stages: list[dict] | None = None,
        receipt_id: str | None = None,
        model_version: str | None = None,
        provider_request_id: str | None = None,
    ):
        super().__init__(attempted=attempted)
        self.model = model
        self.prompt_tokens = prompt_tokens
        self.completion_tokens = completion_tokens
        self.retryable = retryable
        # Code-owned rejection reasons for the corrective retry prompt. Never
        # part of str()/envelope(), so it never reaches logs or responses.
        self.feedback = feedback
        # Why the reply was withheld, for a route that reports a typed
        # outcome: the provider's finish reason ("refusal", "content_filter",
        # "length", …) and the validation stages that failed (stage and
        # closed code, no content); and what the provider said served it.
        self.finish_reason = finish_reason
        self.failed_stages = list(failed_stages or [])
        self.receipt_id = receipt_id
        self.model_version = model_version
        self.provider_request_id = provider_request_id


class GeneratedOutputRejected(SelfHostedUnavailable):
    """A single-generation request's one model output failed validation.

    Raised for a request whose CALLER owns the repair (the routing context's
    ``single_generation``): the routed pools produced an output, it was
    rejected, and nothing else was tried — no contract retry, no escalation,
    no plane ladder and no hosted fallback. It is a ``SelfHostedUnavailable``
    so a route that does not know it still answers without content, but it is
    NOT an availability state: the route that set ``single_generation``
    reports the typed mismatch from ``failed_stages`` instead.
    """

    def __init__(
        self,
        *,
        task_type: str | None,
        attempted: list[dict],
        model: str | None,
        failed_stages: list[dict],
        finish_reason: str | None,
        receipt_id: str | None,
        model_version: str | None = None,
    ):
        super().__init__(task_type=task_type, attempted=attempted)
        self.args = ("the generated output was rejected by validation",)
        self.model = model
        self.failed_stages = list(failed_stages)
        self.finish_reason = finish_reason
        self.receipt_id = receipt_id
        self.model_version = model_version
        #: The owned plane reports no request id of its own.
        self.provider_request_id: str | None = None

    def envelope(self) -> dict[str, object]:
        return {
            "code": "dependency-unavailable",
            "message": "The generated content did not pass validation. Nothing was served.",
            "retryable": False,
            "details": {"taskType": self.task_type, "attempted": self.attempted},
        }


class AiKillSwitchEngaged(SelfHostedUnavailable):
    """The global AI kill switch (``AIVO_AI_KILL_SWITCH``, B8) is engaged:
    ai-svc sends nothing to any model, owned or hosted.

    A ``SelfHostedUnavailable`` subclass on purpose: every route that answers
    ``SelfHostedUnavailable`` with a retryable 503 already handles it, and no
    fallback treats its outcome (``ai_kill_switch_engaged``) as an egress
    grant. The envelope speaks the existing closed ``dependency-unavailable``
    code (packages/aivo-intelligence-contracts) and says truthfully that
    nothing was sent to any model.
    """

    def __init__(self, *, task_type: str | None = None, attempted: list[dict] | None = None):
        super().__init__(task_type=task_type, attempted=attempted)
        self.args = ("AI model calls are switched off (AIVO_AI_KILL_SWITCH)",)

    def envelope(self) -> dict[str, object]:
        return {
            "code": "dependency-unavailable",
            "message": (
                "AI help is switched off right now. Nothing was sent to any "
                "model. Please try again later."
            ),
            "retryable": True,
            "details": {"taskType": self.task_type, "attempted": self.attempted},
        }
