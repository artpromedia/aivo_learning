"""Admission for commissioned hosted providers. An ambiguous upstream result retains its reservation."""
import asyncio
import json
import os
from uuid import uuid4

from .budget_caps import FleetBudgetLedger, FleetBudgetUnavailable, get_ledger


def required():
    return (os.getenv("AI_SVC_HOSTED_RESERVATIONS") == "required"
            or os.getenv("AIVO_DEPLOYMENT_ENV", "").lower() in {"production", "staging"})


async def reserve(tenant, kwargs):
    if not required():
        return None
    from sqlalchemy import text

    ledger = get_ledger()
    if not isinstance(ledger, FleetBudgetLedger) or not tenant:
        raise FleetBudgetUnavailable("Shared admission ledger required")
    attempt = str(uuid4())
    model = kwargs["model"]
    # Count all provider parameters affecting the request; the commissioned tariff includes framework overhead.
    priced = {k: v for k, v in kwargs.items() if k not in {"api_key", "timeout", "num_retries"}}
    size = len(json.dumps(priced, ensure_ascii=False).encode("utf-8"))
    _, cap = ledger._limits_for(tenant)

    def admit():
        with ledger._engine.begin() as conn:
            return conn.execute(text("SELECT wf_reserve_hosted(:id,:tenant,:model,:size,:tokens,:cap)"),
                {"id": attempt,"tenant": tenant,"model": model,"size": size,"tokens": kwargs["max_tokens"],"cap": cap}).scalar_one()
    try:
        amount = await asyncio.to_thread(admit)
    except Exception as exc:
        raise FleetBudgetUnavailable("Price or spend authority unavailable") from exc
    if amount == 0:
        raise HostedCapacityExceeded("Insufficient unreserved tenant budget")
    return attempt


class HostedCapacityExceeded(FleetBudgetUnavailable):
    """Available balance is smaller than the priced worst case for this attempt."""


async def settle(attempt, tenant, actual):
    if attempt is None:
        if tenant and actual:
            await get_ledger().record(tenant, actual)
        return actual or 0
    from sqlalchemy import text

    ledger = get_ledger()
    if not isinstance(ledger, FleetBudgetLedger):
        # In-process ledger: no durable attempt row exists to settle, so the
        # charge is recorded the same way an unreserved completion is.
        if tenant and actual:
            await ledger.record(tenant, actual)
        return actual or 0
    def commit():
        with ledger._engine.begin() as conn:
            return conn.execute(text("SELECT wf_settle_hosted(:id,:charge)"),
                {"id":attempt,"charge":actual}).scalar_one()
    try:
        return await asyncio.to_thread(commit)
    except Exception as exc:
        raise FleetBudgetUnavailable("Provider result needs spend reconciliation") from exc
