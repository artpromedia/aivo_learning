"""HTTP routes serving generated picture-prompt images.

Two doors, both authenticated, both scoped by VERIFIED relationships
(CC-10, ledger P2-BASELINE-IMAGE-TENANT-SPOOF):

``GET /api/ai/baseline-image?concept=cat&learner_id=<uuid>``
    Bearer-authenticated (identity-svc RS256 JWT). The tenant is NEVER
    read from the request: ``resolve_learner_scope`` derives it from the
    learner's row after proving the caller's relationship to the learner
    (self / parent / accepted care-team link / access grant / caseload /
    PLATFORM_ADMIN) and that a tenant-bearing token matches the learner's
    tenant. ``learner_id`` may be omitted by a PIN-login learner session
    whose token carries ``learnerId``.

``GET /api/ai/internal/baseline-image`` (``X-Internal-Auth``)
    Service-to-service path for the BFFs, which have already authorized
    the end user. The caller asserts ``x-tenant-id``/``x-learner-id``
    under the shared service credential and the learner∈tenant fact is
    STILL verified against the authoritative table.

Both return the cached PNG (or generate it on demand) with a strong ETag
equal to the tenant-scoped cache key and ``Cache-Control: private`` —
the content is tenant-scoped, so shared caches must not store it. The
response shape is identical for a cache hit and a miss (no hit/miss
header): there is no existence oracle, and a different tenant asking for
the same concept gets a different key and its own generation.

When the feature flag is off the route 302-redirects to the equivalent
Twemoji CDN URL so callers don't need to implement their own fallback.

Logging carries reason codes, digests and pseudonyms only — never the
concept, never a tenant/learner id (see ``log_redaction``).
"""

from __future__ import annotations

import logging
import re

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from starlette.concurrency import run_in_threadpool

from ..auth import (
    AuthClaims,
    LearnerScope,
    RelationshipLookup,
    get_relationship_lookup,
    require_auth,
    require_internal_service,
    resolve_learner_scope,
    resolve_service_learner_scope,
)
from ..log_redaction import content_digest, hash_stable_id
from ..services.ai_errors import ProcessorUnavailable, SelfHostedUnavailable
from ..services.budget_caps import BudgetExceeded
from ..services.inference_policy import ai_killed, self_hosted_only
from ..services.image_generator import (
    DEFAULT_MEDIA_PURPOSE,
    DEFAULT_MODEL,
    DEFAULT_STYLE,
    ImageGenerationBlocked,
    ImageGenerationDisabled,
    ImageGenerationFailed,
    MediaScopeRequired,
    compute_cache_key,
    get_or_generate_image_bytes,
    is_enabled,
)

logger = logging.getLogger("ai_svc.routes.baseline_images")

router = APIRouter(prefix="/api/ai", tags=["baseline-images"])

TWEMOJI_CDN_BASE = "https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg"

# Curated keyword→emoji map so a server-side fallback for an English
# keyword (``cat``) still returns a usable picture even when generation
# is off.
KEYWORD_TO_EMOJI: dict[str, str] = {
    "cat": "🐱", "kitten": "🐱", "dog": "🐶", "puppy": "🐶",
    "bird": "🐦", "fish": "🐟", "cow": "🐮", "pig": "🐷",
    "horse": "🐴", "rabbit": "🐰", "bunny": "🐰", "mouse": "🐭",
    "bear": "🐻", "lion": "🦁", "tiger": "🐯", "elephant": "🐘",
    "monkey": "🐵", "frog": "🐸", "duck": "🦆", "butterfly": "🦋",
    "bee": "🐝", "sun": "☀️", "moon": "🌙", "star": "⭐",
    "cloud": "☁️", "rain": "🌧️", "snow": "❄️", "tree": "🌳",
    "flower": "🌸", "apple": "🍎", "banana": "🍌", "bread": "🍞",
    "cake": "🎂", "pizza": "🍕", "milk": "🥛", "water": "💧",
    "ice": "🧊", "car": "🚗", "bus": "🚌", "truck": "🚚",
    "bike": "🚲", "boat": "⛵", "plane": "✈️", "ball": "⚽",
    "book": "📖", "smile": "😊", "happy": "😊", "sad": "😢",
    "angry": "😠", "baby": "👶", "circle": "⭕", "square": "🟥",
    "triangle": "🔺", "heart": "❤️",
}  # fmt: skip

#: The model names this route may pass to the generator (closed).
ALLOWED_MODELS: frozenset[str] = frozenset({"dall-e-3", "dall-e-3-hd", "dall-e-2", "gpt-image-1"})
_STYLE_RE = re.compile(r"^[a-z0-9][a-z0-9-]{0,39}$")


def _emoji_to_twemoji_slug(emoji: str) -> str | None:
    """Convert an emoji to Twemoji's hex-codepoint filename slug."""
    parts: list[str] = []
    for ch in emoji:
        cp = ord(ch)
        # FE0F is the variation selector; Twemoji strips it from filenames.
        if cp == 0xFE0F:
            continue
        parts.append(f"{cp:x}")
    return "-".join(parts) if parts else None


def _twemoji_url_for(concept: str) -> str | None:
    """Best-effort: turn an emoji or English keyword into a Twemoji URL."""
    if not concept:
        return None
    # If the concept already looks like an emoji (any non-ASCII char), try
    # converting it directly.
    if any(ord(ch) > 127 for ch in concept):
        slug = _emoji_to_twemoji_slug(concept)
        if slug:
            return f"{TWEMOJI_CDN_BASE}/{slug}.svg"
    # Otherwise, English keyword fallback.
    lower = concept.strip().lower()
    matched = KEYWORD_TO_EMOJI.get(lower)
    if not matched:
        # Try whole-word match against the curated keys.
        for keyword, emoji in KEYWORD_TO_EMOJI.items():
            if re.search(rf"\b{re.escape(keyword)}\b", lower):
                matched = emoji
                break
    if matched:
        slug = _emoji_to_twemoji_slug(matched)
        if slug:
            return f"{TWEMOJI_CDN_BASE}/{slug}.svg"
    return None


def _log_fields(scope: LearnerScope, concept: str, **extra: object) -> dict[str, object]:
    return {
        "concept_sha256": content_digest(concept),
        "tenant_scope": hash_stable_id(scope.tenant_id),
        "learner_scope": hash_stable_id(scope.learner_id),
        "relationship": scope.relationship,
        **extra,
    }


async def _serve(
    request: Request,
    *,
    scope: LearnerScope,
    concept: str,
    style: str,
    model: str | None,
) -> Response:
    """The shared handler body once the scope has been VERIFIED."""
    if model is not None and model not in ALLOWED_MODELS:
        raise HTTPException(
            status_code=422, detail={"code": "model-not-allowed", "retryable": False}
        )
    if not _STYLE_RE.match(style):
        raise HTTPException(status_code=422, detail={"code": "style-invalid", "retryable": False})

    twemoji_fallback = _twemoji_url_for(concept)

    # B08: AIVO self-hosts no image generator. The existing non-AI emoji
    # presentation still serves when the concept has one; otherwise the
    # caller gets the typed unavailable state (the baseline item renders
    # without a picture).
    if ai_killed() or self_hosted_only():
        if twemoji_fallback:
            return RedirectResponse(url=twemoji_fallback, status_code=302)
        if ai_killed():
            raise SelfHostedUnavailable("kill_switch")
        raise ProcessorUnavailable("image")

    if not is_enabled():
        if twemoji_fallback:
            return RedirectResponse(url=twemoji_fallback, status_code=302)
        raise HTTPException(status_code=404, detail="no image for concept")

    chosen_model = model or DEFAULT_MODEL
    if chosen_model not in ALLOWED_MODELS:
        # The env default (``BASELINE_IMAGE_MODEL``) is outside the closed
        # set: a misconfiguration, never a vocabulary bypass. Fail closed
        # with a reason code; the model NAME is operational and may be logged.
        logger.error(
            "baseline_image.model_misconfigured",
            extra={"reason_code": "model-config-invalid", "model": chosen_model},
        )
        raise HTTPException(
            status_code=500, detail={"code": "model-config-invalid", "retryable": False}
        )
    try:
        expected_key = compute_cache_key(
            concept,
            tenant_id=scope.tenant_id,
            purpose=DEFAULT_MEDIA_PURPOSE,
            model=chosen_model,
            style=style,
        )
    except MediaScopeRequired as exc:
        # Unreachable once the scope resolved, kept as a fail-closed guard.
        raise HTTPException(status_code=403, detail={"code": "media-scope-required"}) from exc

    # ETag short-circuit (content-addressed by the TENANT-SCOPED cache key,
    # so a 304 can only ever confirm this tenant's own prior response).
    if_none_match = request.headers.get("if-none-match")
    if if_none_match and if_none_match.strip('"') == expected_key:
        return Response(status_code=304, headers=_headers(expected_key))

    try:
        data, key, _cached = await get_or_generate_image_bytes(
            concept,
            model=chosen_model,
            style=style,
            tenant_id=scope.tenant_id,
            learner_id=scope.learner_id,
            purpose=DEFAULT_MEDIA_PURPOSE,
        )
    except ImageGenerationDisabled as err:
        if twemoji_fallback:
            return RedirectResponse(url=twemoji_fallback, status_code=302)
        raise HTTPException(status_code=404, detail="image generation disabled") from err
    except ImageGenerationBlocked as exc:
        # Safety pre-check rejected the concept. We deliberately DO NOT
        # fall back to Twemoji here for blocks that look like people —
        # the explicit 422 makes the upstream pipeline notice. The log
        # carries a reason code and the concept DIGEST, never the concept.
        logger.info(
            "baseline_image.blocked",
            extra=_log_fields(scope, concept, reason_code="restricted-concept"),
        )
        raise HTTPException(
            status_code=422,
            detail={"code": "concept-blocked", "message": str(exc), "retryable": False},
        ) from exc
    except BudgetExceeded as exc:
        # The learner's tenant is past its daily cap. Serve Twemoji so the
        # learner still sees a picture; ops sees the soft-fail by scope.
        logger.warning(
            "baseline_image.budget_exceeded",
            extra=_log_fields(scope, concept, reason_code="tenant-budget-exceeded"),
        )
        if twemoji_fallback:
            return RedirectResponse(url=twemoji_fallback, status_code=302)
        raise HTTPException(status_code=402, detail="tenant budget exceeded") from exc
    except ImageGenerationFailed as exc:
        logger.warning(
            "baseline_image.failed",
            extra=_log_fields(
                scope, concept, reason_code="provider-failure", error_type=type(exc).__name__
            ),
        )
        if twemoji_fallback:
            return RedirectResponse(url=twemoji_fallback, status_code=302)
        raise HTTPException(status_code=502, detail="image generation failed") from exc

    return Response(content=data, media_type="image/png", headers=_headers(key))


def _headers(key: str) -> dict[str, str]:
    return {
        "ETag": f'"{key}"',
        # Tenant-scoped content: browser-cacheable, never a shared proxy.
        # No hit/miss header — a hit and a miss have the same shape.
        "Cache-Control": "private, max-age=31536000, immutable",
        "Vary": "Authorization, X-Internal-Auth, X-Tenant-Id, X-Learner-Id",
    }


@router.get("/baseline-image")
async def get_baseline_image(
    request: Request,
    concept: str = Query(..., min_length=1, max_length=120),
    style: str = Query(DEFAULT_STYLE, max_length=40),
    model: str | None = Query(None, max_length=80),
    learner_id: str | None = Query(None, max_length=80),
    claims: AuthClaims = Depends(require_auth),
    lookup: RelationshipLookup = Depends(get_relationship_lookup),
) -> Response:
    """Serve the picture for ``concept`` to a caller with a VERIFIED
    relationship to ``learner_id`` (or to the token's own learner).

    The tenant used for budget attribution and cache scoping is the
    learner's tenant from the authoritative table — a ``tenant_id`` query
    parameter or header is ignored entirely.

    The lookup is synchronous SQL (two round-trips, bounded by the lookup's
    connect/statement timeouts) and runs OFF the event loop so a slow or
    stalled database degrades into the documented 503 without blocking
    every other request in the process.
    """
    scope = await run_in_threadpool(resolve_learner_scope, claims, learner_id, lookup)
    return await _serve(request, scope=scope, concept=concept, style=style, model=model)


@router.get("/internal/baseline-image")
async def get_baseline_image_internal(
    request: Request,
    concept: str = Query(..., min_length=1, max_length=120),
    style: str = Query(DEFAULT_STYLE, max_length=40),
    model: str | None = Query(None, max_length=80),
    tenant_id: str | None = Header(None, alias="x-tenant-id", max_length=80),
    learner_id: str | None = Header(None, alias="x-learner-id", max_length=80),
    caller: str = Depends(require_internal_service),
    lookup: RelationshipLookup = Depends(get_relationship_lookup),
) -> Response:
    """Service-to-service door: ``X-Internal-Auth`` + asserted scope headers,
    with the learner∈tenant fact re-verified against the authoritative table
    (off the event loop, like the public door)."""
    scope = await run_in_threadpool(
        resolve_service_learner_scope, tenant_id, learner_id, lookup, caller
    )
    return await _serve(request, scope=scope, concept=concept, style=style, model=model)
