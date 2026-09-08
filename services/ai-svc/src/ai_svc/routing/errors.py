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
