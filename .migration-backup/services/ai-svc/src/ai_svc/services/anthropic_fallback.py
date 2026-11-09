"""Operator-controlled, temporary Anthropic fallback for text completions."""

import math
import os
from collections.abc import Mapping
from dataclasses import dataclass


@dataclass(frozen=True)
class AnthropicFallbackConfig:
    model: str
    owned_timeout: float
    provider_timeout: float
    tenants: frozenset[str]

    def allows(self, tenant_id: str | None) -> bool:
        return bool(tenant_id and (not self.tenants or tenant_id in self.tenants))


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
        tenants=frozenset(
            t.strip() for t in e.get("AIVO_ANTHROPIC_FALLBACK_TENANTS", "").split(",") if t.strip()
        ),
    )
