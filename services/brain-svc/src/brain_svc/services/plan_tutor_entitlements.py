"""Plan eligibility supplied by billing-svc, independent of usage limits."""

import os
from collections.abc import Callable
from urllib.parse import quote

import httpx

from brain_svc.internal_secret import internal_sender_secret
from brain_svc.services.adaptation_profile import TUTOR_SUBJECTS

PlanTutorEntitlements = Callable[[str, str], frozenset[str] | None]


def fetch_plan_tutor_entitlements(tenant_id: str, learner_id: str) -> frozenset[str] | None:
    """An unavailable response has no authority. An empty, scoped answer does."""
    base_url = (os.environ.get("BILLING_SVC_URL") or "").strip().rstrip("/")
    secret = internal_sender_secret("INTERNAL_SERVICE_TOKEN")
    if not base_url or not secret:
        return None
    try:
        response = httpx.get(
            f"{base_url}/api/billing/internal/learners/{quote(learner_id, safe='')}/plan-tutor-entitlements",
            headers={"x-internal-service": "brain-svc", "x-service-token": secret, "x-tenant-id": tenant_id},
            timeout=5.0,
        )
        response.raise_for_status()
        result = response.json()
    except (httpx.HTTPError, httpx.InvalidURL, ValueError):
        return None
    if not isinstance(result, dict) or result.get("tenantId") != tenant_id or result.get("learnerId") != learner_id:
        return None
    keys = result.get("allowedTutorKeys")
    if not isinstance(keys, list) or not all(isinstance(key, str) and key in TUTOR_SUBJECTS for key in keys):
        return None
    return frozenset(keys)
