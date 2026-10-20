"""N6: a bounded fair admission queue in the existing registry database."""

from __future__ import annotations

import asyncio
import json
import logging
import math
import os
import time
import uuid
from dataclasses import dataclass
from typing import Any

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from model_serving_svc import capacity_metrics


def configured_policy(max_runtime_seconds: float) -> tuple[str, dict[str, int]]:
    pool = os.environ.get("AIVO_CAPACITY_POOL_ID", "").strip()
    raw = json.loads(os.environ.get("AIVO_SHARED_CAPACITY_POLICY", "{}"))
    names = {
        "pool_slots",
        "tenant_slots",
        "background_slots",
        "max_queued",
        "tenant_queued",
        "lease_seconds",
    }
    if (
        not pool
        or set(raw) != names
        or any(
            isinstance(v, bool) or not isinstance(v, int) or v < 1 for v in raw.values()
        )
    ):
        raise ValueError("shared_capacity_policy_unconfigured")
    hard_runtime = float(
        os.environ.get("AIVO_CAPACITY_RUNTIME_HARD_LIMIT_SECONDS", "nan")
    )
    if (
        not math.isfinite(hard_runtime)
        or not max_runtime_seconds <= hard_runtime <= 3600
    ):
        raise ValueError("shared_capacity_runtime_bound_unconfigured")
    if (
        raw["tenant_slots"] >= raw["pool_slots"]
        or raw["background_slots"] >= raw["pool_slots"]
        or raw["tenant_queued"] > raw["max_queued"]
        or raw["lease_seconds"] < hard_runtime + 30
    ):
        raise ValueError("shared_capacity_policy_invalid")
    return pool, raw


@dataclass
class SharedCapacityLease:
    engine: Any
    request_id: str
    runtime_unconfirmed: bool = False
    workload_class: str = "background"

    def begin_runtime(self) -> None:
        self.runtime_unconfirmed = True

    def complete_runtime(self) -> None:
        self.runtime_unconfirmed = False

    def release(self) -> None:
        # A database outage leaves a conservative lease until the bounded runtime
        # horizon, rather than relaxing into process-local quotas.
        if self.runtime_unconfirmed:
            # HTTP disconnect is not proof of GPU cancellation. Retain the
            # shared slot through the declared hard runtime horizon.
            capacity_metrics.probe(self.workload_class, "runtime_unconfirmed")
            logging.getLogger("model-serving-svc.capacity").warning(
                "shared_capacity_runtime_unconfirmed_lease_retained"
            )
            return
        try:
            from model_serving_svc import db

            with db.request_budget(1.0), self.engine.begin() as conn:
                conn.execute(
                    text(
                        "UPDATE model_serving_capacity_requests SET state='released' WHERE id=CAST(:id AS uuid) AND state IN ('active','queued')"
                    ),
                    {"id": self.request_id},
                )
        except (SQLAlchemyError, OSError, TimeoutError):
            logging.getLogger("model-serving-svc.capacity").warning(
                "shared_capacity_release_unavailable"
            )


async def acquire_shared_capacity(
    *, tenant: str, workload_class: str, wait_seconds: float, max_runtime_seconds: float
) -> SharedCapacityLease:
    from model_serving_svc import db
    from model_serving_svc.admission import AdmissionRefused

    engine = db.get_engine()
    if engine is None:
        raise AdmissionRefused(503, "shared-capacity-unavailable", 2.0)
    try:
        pool, policy = configured_policy(max_runtime_seconds)
    except (ValueError, TypeError):
        raise AdmissionRefused(
            503, "shared-capacity-policy-unconfigured", 2.0
        ) from None
    request_id = str(uuid.uuid4())
    lease = SharedCapacityLease(engine, request_id, workload_class=workload_class)
    started = time.monotonic()

    def attempt(remaining: float) -> str:
        with db.request_budget(remaining), engine.begin() as conn:
            conn.execute(
                text("SELECT set_config('statement_timeout',:timeout,true)"),
                {"timeout": str(max(1, int(remaining * 1000)))},
            )
            state = str(
                conn.execute(
                    text(
                        "SELECT aivo_capacity_enter(CAST(:id AS uuid),:pool,:tenant,:work,CAST(:policy AS jsonb),:wait)"
                    ),
                    {
                        "id": request_id,
                        "pool": pool,
                        "tenant": tenant,
                        "work": workload_class,
                        "policy": json.dumps(policy),
                        "wait": wait_seconds,
                    },
                ).scalar_one()
            )
            rows = conn.execute(
                text("""SELECT workload_class,state,count(*) AS n,
                max(extract(epoch FROM clock_timestamp()-created_at)) AS age,
                (SELECT count(DISTINCT tenant_boundary) FROM model_serving_capacity_requests a WHERE a.pool_id=:pool AND a.state='active' AND a.workload_class=q.workload_class) AS active_tenants,
                coalesce((SELECT max(n) FROM (SELECT count(*) AS n FROM model_serving_capacity_requests a WHERE a.pool_id=:pool AND a.state='active' AND a.workload_class=q.workload_class GROUP BY tenant_boundary) c),0) AS peak_tenant_active
                FROM model_serving_capacity_requests q WHERE pool_id=:pool AND state IN ('active','queued') GROUP BY workload_class,state"""),
                {"pool": pool},
            )
            capacity_metrics.observe_pool(list(rows.mappings()))
            return state

    try:
        while time.monotonic() - started < wait_seconds:
            try:
                pending = asyncio.create_task(
                    asyncio.to_thread(
                        attempt, max(0.001, wait_seconds - (time.monotonic() - started))
                    )
                )
                try:
                    state = await asyncio.shield(pending)
                except asyncio.CancelledError:
                    # Do not let a late SQL admission survive a cancelled queue wait.
                    try:
                        await asyncio.shield(pending)
                    finally:
                        lease.release()
                    raise
            except (SQLAlchemyError, OSError, TimeoutError):
                raise AdmissionRefused(
                    503, "shared-capacity-unavailable", 2.0
                ) from None
            capacity_metrics.probe(
                workload_class,
                state,
                time.monotonic() - started if state == "active" else None,
            )
            if state == "active":
                return lease
            if state != "queued":
                raise AdmissionRefused(
                    503 if state in {"policy_mismatch", "queue_full"} else 429,
                    "shared-capacity-" + state.replace("_", "-"),
                    2.0,
                )
            await asyncio.sleep(
                min(0.05, max(0.001, wait_seconds - (time.monotonic() - started)))
            )
        raise AdmissionRefused(429, "shared-capacity-queue-timeout", 2.0)
    except BaseException as error:
        capacity_metrics.probe(
            workload_class,
            "cancelled"
            if isinstance(error, asyncio.CancelledError)
            else "timeout"
            if time.monotonic() - started >= wait_seconds
            else "unavailable",
            time.monotonic() - started,
        )
        lease.release()
        raise
