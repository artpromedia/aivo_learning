"""Operator-controlled, temporary Anthropic fallback for text completions.

WS3 governance rules:
  * Explicit tenant allow-list (`AIVO_ANTHROPIC_FALLBACK_TENANTS`) is REQUIRED:
    an unset or empty allow-list means NO tenant is eligible (fail closed).
  * Per-tenant cutover (`AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS`): once a
    tenant is cut over to an owned canary role, listing it here excludes it
    from hosted fallback even if it still appears in the allow-list.
  * Lesson generation purposes are ALWAYS excluded from Anthropic fallback,
    regardless of tenant allow-list or operator flag (BX03 / WS3).
"""

from __future__ import annotations

import math
import os
from collections.abc import Mapping
from dataclasses import dataclass

#: Normalized purpose / prompt-family prefixes that are ALWAYS excluded from
#: Anthropic fallback (lesson generation runs exclusively on AIVO's owned plane).
EXCLUDED_FALLBACK_PURPOSES: frozenset[str] = frozenset(
    {
        "lesson_generation",
        "lesson_script",
        "lesson_studio",
        "lesson_studio_v1",
        "content_generation",
        "generated_lesson",
        "lesson_shell",
    }
)

_EXCLUDED_PURPOSE_PREFIXES: tuple[str, ...] = (
    "lesson_gen",
    "lesson_script",
    "lesson_studio",
    "content_generation",
    "generated_lesson",
    "lesson_shell",
)


def _normalize_purpose(value: str | None) -> str:
    if not value:
        return ""
    base = value.strip().lower().split("/", 1)[0]
    return base.replace("-", "_")


def is_lesson_generation_purpose(purpose: str | None) -> bool:
    """True when ``purpose`` (or prompt version family) identifies lesson
    generation, which is ALWAYS excluded from Anthropic fallback."""
    norm = _normalize_purpose(purpose)
    if not norm:
        return False
    if norm in EXCLUDED_FALLBACK_PURPOSES:
        return True
    return any(norm.startswith(prefix) for prefix in _EXCLUDED_PURPOSE_PREFIXES)


@dataclass(frozen=True)
class AnthropicFallbackConfig:
    model: str
    owned_timeout: float
    provider_timeout: float
    tenants: frozenset[str]
    cutover_tenants: frozenset[str] = frozenset()

    def is_purpose_excluded(self, purpose: str | None) -> bool:
        return is_lesson_generation_purpose(purpose)

    def allows(self, tenant_id: str | None, *, purpose: str | None = None) -> bool:
        """True only when ``tenant_id`` is explicitly allow-listed, not cut
        over to owned serving, and ``purpose`` is not lesson generation.

        An unset or empty ``AIVO_ANTHROPIC_FALLBACK_TENANTS`` allow-list denies
        every tenant (fail closed).
        """
        if not tenant_id or not self.tenants:
            return False
        if tenant_id in self.cutover_tenants:
            return False
        if self.is_purpose_excluded(purpose):
            return False
        return tenant_id in self.tenants


def _parse_csv_set(raw: str | None) -> frozenset[str]:
    if not raw:
        return frozenset()
    return frozenset(t.strip() for t in raw.split(",") if t.strip())


def anthropic_fallback_config(
    priced_models: Mapping, env: Mapping[str, str] | None = None
) -> AnthropicFallbackConfig | None:
    """Fail closed on bad enabled configuration, in every environment.

    No environment-name exception: operators may enable this in production.
    The existing owned-plane boot requirements remain in force.
    """
    e = os.environ if env is None else env
    enabled = e.get("AIVO_ANTHROPIC_FALLBACK_ENABLED", "false").strip().lower()
    if enabled in {"", "0", "false", "off", "no"}:
        return None
    if enabled not in {"1", "true", "on", "yes"}:
        raise RuntimeError("AIVO_ANTHROPIC_FALLBACK_ENABLED must be a boolean")
    model = e.get("AIVO_ANTHROPIC_FALLBACK_MODEL", "").strip()
    if not model.startswith("anthropic/") or model not in priced_models:
        raise RuntimeError(
            "Anthropic fallback requires an explicitly configured, priced anthropic/ model"
        )
    if not e.get("ANTHROPIC_API_KEY", "").strip():
        raise RuntimeError("Anthropic fallback requires ANTHROPIC_API_KEY")

    def timeout(name: str, default: str, maximum: float) -> float:
        try:
            value = float(e.get(name, default))
        except ValueError:
            raise RuntimeError(f"{name} must be a finite positive number") from None
        if not math.isfinite(value) or not 0 < value <= maximum:
            raise RuntimeError(f"{name} must be greater than zero and at most {maximum}")
        return value

    return AnthropicFallbackConfig(
        model=model,
        owned_timeout=timeout("AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS", "5", 60),
        provider_timeout=timeout("AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS", "30", 120),
        tenants=_parse_csv_set(e.get("AIVO_ANTHROPIC_FALLBACK_TENANTS", "")),
        cutover_tenants=_parse_csv_set(e.get("AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS", "")),
    )


__all__ = [
    "EXCLUDED_FALLBACK_PURPOSES",
    "AnthropicFallbackConfig",
    "anthropic_fallback_config",
    "is_lesson_generation_purpose",
]
