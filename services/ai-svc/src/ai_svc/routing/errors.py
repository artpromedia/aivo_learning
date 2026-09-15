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
