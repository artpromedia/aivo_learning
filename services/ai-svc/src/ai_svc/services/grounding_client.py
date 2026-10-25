"""Client for curriculum-svc's grounding reference provider (B21).

    POST {CURRICULUM_SVC_URL}/internal/grounding/references   (X-Service-Token)
    { subject, gradeBand, language, jurisdiction, curriculum?, standardCodes? (<= 32),
      skillId?, query (<= 2000 chars), maxReferences? (1..12), maxBytes? (1..16384) }
    -> 200 { references: [{ passage, passageDigest: "sha256:<hex>",
                            standardCode: "CCSS.Math.Content.3.NBT.A.2", authority }],
             scope: { subject, gradeBand, language, jurisdiction, curriculum },
             coverage: "supported" | "evaluated-limited" | "unsupported", assetDigest }
       401 unauthorized | 422 validation-failed | 503 dependency-unavailable

The gateway never fetches references itself (SERVING_GUARDRAILS.md §4). The
returned ``references`` and ``scope`` are handed to the gateway UNCHANGED as
``curriculumReferences`` / ``curriculumScope``: the provider fills in the
registered curriculum and always answers the full official standard code,
and the gateway rejects anything else.

Fails closed: transport error, non-200, malformed body or a digest mismatch
raises :class:`SelfHostedUnavailable`; ``coverage: "unsupported"`` or an
empty reference list raises :class:`AiUnsupportedScope`, so the caller
answers the honest unsupported state WITHOUT calling the gateway.
"""

from __future__ import annotations

import hashlib
import json
import logging
import os
from dataclasses import dataclass
from typing import Any

import httpx

from .ai_errors import AiUnsupportedScope, SelfHostedUnavailable

logger = logging.getLogger("ai-svc.grounding_client")

REFERENCES_PATH = "/internal/grounding/references"
MAX_QUERY_CHARS = 2000
MAX_STANDARD_CODES = 32
MAX_REFERENCES = 12
MAX_REFERENCE_BYTES = 16384
COVERAGE_STATES = ("supported", "evaluated-limited", "unsupported")
_DEV_SERVICE_TOKEN = "aivo-internal-dev-token"  # noqa: S105 (dev-only, same as curriculum_client)


@dataclass(frozen=True)
class GroundingReferences:
    references: list[dict[str, Any]]
    scope: dict[str, Any]
    coverage: str
    asset_digest: str | None


def _base_url() -> str:
    return os.environ.get("CURRICULUM_SVC_URL", "http://localhost:3013").rstrip("/")


def _timeout_seconds() -> float:
    raw = os.environ.get("AIVO_GROUNDING_TIMEOUT_SECONDS", "").strip()
    try:
        value = float(raw)
        if value > 0:
            return value
    except ValueError:
        pass
    return 3.0


def _service_headers() -> dict[str, str]:
    token = os.environ.get("INTERNAL_SERVICE_TOKEN", "")
    if not token and os.environ.get("NODE_ENV") != "production" and os.environ.get("ENV") != "production":
        token = _DEV_SERVICE_TOKEN
    return {"X-Service-Token": token} if token else {}


def passage_digest(passage: str) -> str:
    """Twin of model-serving-svc ``guardrails.grounding.passage_digest``."""
    return "sha256:" + hashlib.sha256(passage.encode("utf-8")).hexdigest()


def _reference_intact(raw: Any) -> bool:
    if not isinstance(raw, dict):
        return False
    passage = raw.get("passage")
    return (
        isinstance(passage, str)
        and bool(passage.strip())
        and raw.get("passageDigest") == passage_digest(passage)
    )


async def fetch_references(
    scope: dict[str, str],
    *,
    query: str,
    standard_codes: list[str] | tuple[str, ...] = (),
    skill_id: str | None = None,
    max_references: int = MAX_REFERENCES,
) -> GroundingReferences:
    body: dict[str, Any] = {
        **scope,
        "query": (query or "")[:MAX_QUERY_CHARS],
        "maxReferences": max(1, min(MAX_REFERENCES, int(max_references))),
        "maxBytes": MAX_REFERENCE_BYTES,
    }
    if standard_codes:
        body["standardCodes"] = list(standard_codes)[:MAX_STANDARD_CODES]
    if skill_id:
        body["skillId"] = skill_id
    try:
        async with httpx.AsyncClient(timeout=_timeout_seconds()) as client:
            resp = await client.post(
                f"{_base_url()}{REFERENCES_PATH}", json=body, headers=_service_headers()
            )
    except httpx.HTTPError as exc:
        logger.warning(json.dumps({"event": "grounding_references_failed", "reason": type(exc).__name__}))
        raise SelfHostedUnavailable("grounding-references-unreachable") from exc
    if resp.status_code != 200:
        logger.warning(
            json.dumps({"event": "grounding_references_failed", "reason": f"http_{resp.status_code}"})
        )
        raise SelfHostedUnavailable(f"grounding-references-http_{resp.status_code}")
    try:
        payload = resp.json()
    except ValueError as exc:
        raise SelfHostedUnavailable("grounding-references-unparseable") from exc
    if (
        not isinstance(payload, dict)
        or payload.get("coverage") not in COVERAGE_STATES
        or not isinstance(payload.get("references"), list)
        or not isinstance(payload.get("scope"), dict)
    ):
        raise SelfHostedUnavailable("grounding-references-malformed")
    coverage = str(payload["coverage"])
    references: list[dict[str, Any]] = payload["references"]
    provider_scope: dict[str, Any] = payload["scope"]
    if coverage == "unsupported" or not references:
        raise AiUnsupportedScope(
            provider_scope or scope,
            ["grounding.unsupported_curriculum" if coverage == "unsupported" else "grounding.references_unavailable"],
        )
    if not all(_reference_intact(r) for r in references):
        # The gateway would refuse these as grounding.reference_integrity.
        raise SelfHostedUnavailable("grounding-references-integrity")
    total = sum(len(r["passage"].encode("utf-8")) for r in references)
    if len(references) > MAX_REFERENCES or total > MAX_REFERENCE_BYTES:
        raise SelfHostedUnavailable("grounding-references-out-of-bounds")
    return GroundingReferences(
        references=references,
        scope=provider_scope,
        coverage=coverage,
        asset_digest=payload.get("assetDigest") if isinstance(payload.get("assetDigest"), str) else None,
    )
