"""Time-boxed permission for hosted vendors (Anthropic text, OpenAI speech).

Outside production, hosted vendors stay operator opt-in exactly as before.
In production they are refused unless ``AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL``
names a UTC date (``YYYY-MM-DD``, inclusive) that has not passed and is at
most ``MAX_WINDOW_DAYS`` ahead. Boot refuses outside the window and the
runtime stops egress the moment it closes, so a temporary hosted-vendor test
period cannot silently become permanent. Per-learner guardian
``third_party_ai`` consent is still enforced by the callers.
"""

from __future__ import annotations

import os
from collections.abc import Mapping
from datetime import UTC, date, datetime, timedelta

UNTIL_ENV = "AIVO_HOSTED_VENDORS_PRODUCTION_UNTIL"
MAX_WINDOW_DAYS = 14
PRODUCTION_ENV_KEYS = ("NODE_ENV", "ENV", "AIVO_ENV", "APP_ENV", "ENVIRONMENT", "DEPLOY_ENV")


class HostedVendorWindowError(RuntimeError):
    pass


def is_production(env: Mapping[str, str] | None = None) -> bool:
    e = os.environ if env is None else env
    return any(
        (e.get(k) or "").strip().lower() in {"production", "prod"} for k in PRODUCTION_ENV_KEYS
    )


def production_window_end(env: Mapping[str, str] | None = None) -> datetime | None:
    """Exclusive UTC end of the production window, or None when unset."""
    e = os.environ if env is None else env
    raw = (e.get(UNTIL_ENV) or "").strip()
    if not raw:
        return None
    try:
        last_day = date.fromisoformat(raw)
    except ValueError:
        raise HostedVendorWindowError(
            f"{UNTIL_ENV} must be a YYYY-MM-DD date, got {raw!r}"
        ) from None
    return datetime(last_day.year, last_day.month, last_day.day, tzinfo=UTC) + timedelta(days=1)


def hosted_vendors_permitted(
    env: Mapping[str, str] | None = None, *, now: datetime | None = None
) -> bool:
    if not is_production(env):
        return True
    try:
        end = production_window_end(env)
    except HostedVendorWindowError:
        return False
    current = now or datetime.now(UTC)
    return end is not None and current < end <= current + timedelta(days=MAX_WINDOW_DAYS + 1)


def assert_hosted_vendors_permitted(
    what: str, env: Mapping[str, str] | None = None, *, now: datetime | None = None
) -> None:
    if is_production(env):
        production_window_end(env)  # malformed dates fail loudly
    if not hosted_vendors_permitted(env, now=now):
        raise HostedVendorWindowError(
            f"{what} is forbidden in production outside a hosted-vendor test window: set "
            f"{UNTIL_ENV} to a date that has not passed and is at most {MAX_WINDOW_DAYS} days ahead, "
            "or revert to the owned plane."
        )


__all__ = [
    "MAX_WINDOW_DAYS",
    "UNTIL_ENV",
    "HostedVendorWindowError",
    "assert_hosted_vendors_permitted",
    "hosted_vendors_permitted",
    "is_production",
    "production_window_end",
]
