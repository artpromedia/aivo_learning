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

from .hosted_vendor_window import (
    MAX_WINDOW_DAYS,
    UNTIL_ENV as HOSTED_VENDOR_UNTIL_ENV,
    hosted_vendors_permitted,
    is_production,
)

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

    D1 (E2E-01): in production the fallback is time-boxed like the test
    bridge. Outside the hosted-vendor window (AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL,
    inclusive UTC, at most MAX_WINDOW_DAYS ahead) a valid configuration is
    inert (None): no learner text reaches Anthropic and callers see the
    owned-plane outcome. Invalid configuration still fails closed first.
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

    owned_timeout = timeout("AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS", "5", 60)
    provider_timeout = timeout("AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS", "30", 120)
    if is_production(e) and not hosted_vendors_permitted(e):
        return None
    return AnthropicFallbackConfig(
        model=model,
        owned_timeout=owned_timeout,
        provider_timeout=provider_timeout,
        tenants=_parse_csv_set(e.get("AIVO_ANTHROPIC_FALLBACK_TENANTS", "")),
        cutover_tenants=_parse_csv_set(e.get("AIVO_ANTHROPIC_FALLBACK_CUTOVER_TENANTS", "")),
    )


def _active_owned_traffic_bindings(
    env: Mapping[str, str],
    truth_path: str | None = None,
) -> int:
    """Return the number of active owned traffic bindings.

    Reads an explicit runtime override ``AIVO_OWNED_TRAFFIC_BINDINGS`` (CSV of
    bound roles) if set; otherwise inspects ``MODEL_PROGRAM_TRUTH.json``
    ``activeTrafficBindings`` (defaults fail-closed to 0 when unreadable).
    """
    explicit = _parse_csv_set(env.get("AIVO_OWNED_TRAFFIC_BINDINGS", ""))
    if explicit:
        return len(explicit)
    import json
    from pathlib import Path

    candidates: list[Path] = []
    if truth_path:
        candidates.append(Path(truth_path))
    else:
        here = Path(__file__).resolve()
        for parent in here.parents:
            cand = parent / "docs" / "aivo-model-program" / "MODEL_PROGRAM_TRUTH.json"
            if cand.is_file():
                candidates.append(cand)
                break
    for path in candidates:
        try:
            doc = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        raw = doc.get("activeTrafficBindings")
        if isinstance(raw, int) and not isinstance(raw, bool):
            return max(0, raw)
        serving = doc.get("servingPlane")
        if isinstance(serving, dict) and isinstance(serving.get("activeTrafficBindings"), int):
            return max(0, int(serving["activeTrafficBindings"]))
    return 0


def assert_anthropic_fallback_boot_viable(
    priced_models: Mapping,
    env: Mapping[str, str] | None = None,
    *,
    truth_path: str | None = None,
) -> AnthropicFallbackConfig | None:
    """PR1 / B1 + Prompt T0 boot guard: refuse to boot into a zero-model state.

    Boot succeeds when:
      * the interim Anthropic test bridge (``AIVO_TEST_BRIDGE_ENABLED=true``)
        has a non-empty active tenant list (``AIVO_TEST_BRIDGE_TENANTS`` minus
        ``AIVO_TEST_BRIDGE_CUTOVER_TENANTS``) and ``ANTHROPIC_API_KEY``, OR
      * the legacy Anthropic fallback has a non-empty
        ``AIVO_ANTHROPIC_FALLBACK_TENANTS`` allow-list, OR
      * at least one owned model has an active traffic binding
        (``activeTrafficBindings > 0`` or ``AIVO_OWNED_TRAFFIC_BINDINGS``), OR
      * neither the test bridge nor the legacy fallback is enabled.

    Otherwise refuse to boot with an actionable operator message (release
    blocker B1). Always validates test-bridge configuration when enabled.
    """
    from .anthropic_test_bridge import test_bridge_config

    e = os.environ if env is None else env
    bridge_cfg = test_bridge_config(e)
    cfg = anthropic_fallback_config(priced_models, e)

    active_bridge_tenants = (
        bridge_cfg.tenants - bridge_cfg.cutover_tenants if bridge_cfg is not None else frozenset()
    )
    active_owned = _active_owned_traffic_bindings(e, truth_path=truth_path)

    if bridge_cfg is not None:
        # Any one of these naming production is enough: a pod that sets only
        # NODE_ENV=production (the platform-wide convention) must not slip by.
        # Production is admitted only inside the time-boxed hosted-vendor window.
        env_names = {
            (e.get(key) or "").strip().lower() for key in ("ENVIRONMENT", "AIVO_ENV", "NODE_ENV")
        }
        if env_names & {"production", "prod"} and not hosted_vendors_permitted(e):
            raise RuntimeError(
                "ai-svc refused to boot: AIVO_TEST_BRIDGE_ENABLED=true is forbidden in "
                "production outside a hosted-vendor test window "
                f"({HOSTED_VENDOR_UNTIL_ENV}, at most {MAX_WINDOW_DAYS} days ahead)."
            )
        if active_bridge_tenants or active_owned > 0:
            return cfg
        raise RuntimeError(
            "ai-svc refused to boot (release blocker B1): "
            "AIVO_TEST_BRIDGE_ENABLED=true with empty active "
            "AIVO_TEST_BRIDGE_TENANTS and activeTrafficBindings=0 "
            "(no owned model has a live traffic binding). Operator decision "
            "required: populate AIVO_TEST_BRIDGE_TENANTS from Vault with "
            "explicit test/pilot tenant IDs, OR bind an owned serving role."
        )

    if cfg is None:
        return None
    if not cfg.tenants and active_owned == 0:
        raise RuntimeError(
            "ai-svc refused to boot (release blocker B1): "
            "AIVO_ANTHROPIC_FALLBACK_ENABLED=true with empty "
            "AIVO_ANTHROPIC_FALLBACK_TENANTS and activeTrafficBindings=0 "
            "(no owned model has a live traffic binding). Every tutoring turn "
            "would be denied by the fail-closed tenant allow-list and drop to "
            "deterministic fallback. Operator decision required: either "
            "enable the interim test bridge (AIVO_TEST_BRIDGE_ENABLED=true + "
            "AIVO_TEST_BRIDGE_TENANTS from Vault), populate "
            "AIVO_ANTHROPIC_FALLBACK_TENANTS from the secret store with "
            "explicit pilot/demo tenant IDs, OR bind an owned serving role "
            "and set AIVO_ANTHROPIC_FALLBACK_ENABLED=false."
        )
    return cfg


__all__ = [
    "EXCLUDED_FALLBACK_PURPOSES",
    "AnthropicFallbackConfig",
    "anthropic_fallback_config",
    "assert_anthropic_fallback_boot_viable",
    "is_lesson_generation_purpose",
]
