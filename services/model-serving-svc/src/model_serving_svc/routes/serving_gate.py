"""The post-rollout SERVING gate's read half (P03).

    GET /serving-gate?pools=<model-id>[,<model-id>...]

Dependency readiness (``/readyz``) says whether a replica can serve AND be
managed. Whether the release's REQUIRED pools can actually take traffic is a
different question with a different answer, and the release must name the
pools it requires — there is no default, so an empty or implied scope can
never read as a PASS. For each required pool this route reports, derived
from the same facts the invoke route enforces and never asserted:

* the pool's serving binding — the newest active canary/production binding
  joined to its verified-scorecard ledger row (the invoke route's own query
  and order) and the scorecard authority's serve-time verdict for it;
* the signed serving ceiling (serving_ceiling.py): a pool capped below
  canary is outside any learner-traffic scope whatever its bindings say;
* both kill-switch levers (kill_switch.py), including an unreadable shared
  lever (fail closed);
* the ACCEPTED RUNTIME IDENTITY — the runtime's own ``GET /healthz`` claim
  (runtime_identity.py) must name the binding's artifact digest and, when
  it reports one, its model version. A runtime that cannot be probed is
  unverified, never assumed to match.

A pool is ``PASS`` only when every check is clear; the document is ``PASS``
only when every required pool is. It performs registry reads and bare
identity probes only — no inference, no mutation — so it sits behind the
``read`` scope like every other audited GET. The synthetic canary
transaction that completes the serving gate needs an ``invoke`` identity
and is therefore NOT made here: ``python -m model_serving_svc.serving_gate``
runs it through the real invoke route after this read passes, and binds its
receipt to the deployment and digest reported here.
"""

from __future__ import annotations

import asyncio
import re
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError, SQLAlchemyError
from starlette.concurrency import run_in_threadpool

from model_serving_svc import kill_switch
from model_serving_svc.contracts import AIVO_MODEL_FAMILY
from model_serving_svc.db import (
    REGISTRY_UNCONFIGURED,
    get_session,
    report_registry_failure,
    schema_absent,
    unavailable_envelope,
)
from model_serving_svc.routes.readiness import (
    ACTIVE_TRAFFIC_SQL,
    LEDGER_UNAVAILABLE,
    ceiling_posture,
    serve_posture,
)
from model_serving_svc.runtime_identity import (
    digest_matches,
    probe_runtime_identity,
    runtime_url_for,
)
from model_serving_svc.workload_identity import WorkloadPrincipal, require_read

router = APIRouter()

GATE_KIND = "aivo.model-serving.serving-gate/1"
CAPABILITY_ID = "model-serving.serving-gate"
#: Seconds one runtime identity probe may take (the audit's per-request
#: deadline is 10 s; a gate over several pools probes them concurrently).
IDENTITY_PROBE_TIMEOUT_SECONDS = 4.0
BINDINGS_PRESENT_SQL = (
    "SELECT deployment_id, model_id, model_version, artifact_digest, stage, active "
    "FROM model_deployment_bindings LIMIT 0"
)

_DIGEST = re.compile(r"^sha256:[0-9a-f]{64}$")
_CODE = re.compile(r"^[a-z0-9][a-z0-9-]{0,80}$")
_SUFFIX = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")


def closed_reason(reason: str) -> str:
    """``code`` or ``code:suffix`` from the closed shape only: a suffix that
    is not a short token (an egress prose message, a URL, a digest pair) is
    dropped — the code alone still names the failure."""
    code, _, suffix = reason.partition(":")
    if not _CODE.match(code):
        return "reason-unrecognized"
    return f"{code}:{suffix}" if suffix and _SUFFIX.match(suffix) else code


def parse_pools(raw: str | None) -> list[str]:
    """The release's required pools. Explicit, known, unique — or a 422."""
    if raw is None or not raw.strip():
        raise HTTPException(
            status_code=422,
            detail={"error": "invalid-request", "reasonCodes": ["serving-gate-pools-required"]},
        )
    pools = [entry.strip() for entry in raw.split(",")]
    if any(pool not in AIVO_MODEL_FAMILY for pool in pools) or len(set(pools)) != len(pools):
        raise HTTPException(
            status_code=422,
            detail={"error": "invalid-request", "reasonCodes": ["serving-gate-pools-invalid"]},
        )
    return pools


def _read_traffic_view() -> tuple[str, dict[str, dict[str, Any]]] | None:
    """``(ledgerState, model_id -> newest active traffic binding ⋈ ledger)``;
    None when no registry is configured. Registry failures propagate."""
    session = get_session()
    if session is None:
        return None
    try:
        # The registry itself first: an absent or unreadable bindings
        # relation is a typed 503, never "ledger unavailable".
        session.execute(text(BINDINGS_PRESENT_SQL)).all()
        try:
            rows = session.execute(text(ACTIVE_TRAFFIC_SQL)).mappings().all()
            ledger_state = "ok"
        except ProgrammingError as exc:
            # The ledger relation/columns are not in the schema: the
            # authority cannot answer, so nothing is servable (the invoke
            # route fails closed the same way). A missing GRANT is not that.
            if not schema_absent(exc):
                raise
            session.rollback()
            return LEDGER_UNAVAILABLE, {}
    finally:
        session.close()
    view: dict[str, dict[str, Any]] = {}
    for row in rows:
        view.setdefault(str(row["model_id"]), dict(row))
    return ledger_state, view


async def _runtime_identity(model_id: str, binding: dict[str, Any]) -> dict[str, Any]:
    """The runtime's own identity claim against the binding's pins."""
    # serving-ceiling-exempt: no caller-supplied prompt content — the only
    # runtime request made here is probe_runtime_identity's bare GET /healthz
    # (runtime_identity.py); nothing is POSTed to a runtime from this module.
    runtime_url = runtime_url_for(model_id)
    if runtime_url is None:
        return {
            "status": "unverified",
            "reportedDigest": None,
            "reportedVersion": None,
            "reason": "runtime-unconfigured",
        }
    identity, error = await probe_runtime_identity(
        runtime_url, timeout_seconds=IDENTITY_PROBE_TIMEOUT_SECONDS
    )
    if error is not None:
        return {
            "status": "unverified",
            "reportedDigest": None,
            "reportedVersion": None,
            "reason": closed_reason(error),
        }
    reported_digest = (identity or {}).get("artifactDigest")
    reported_version = (identity or {}).get("modelVersion")
    shown_digest = (
        reported_digest
        if isinstance(reported_digest, str) and _DIGEST.match(reported_digest)
        else None
    )
    shown_version = (
        reported_version
        if isinstance(reported_version, str) and _SUFFIX.match(reported_version)
        else None
    )
    if not digest_matches(binding["artifact_digest"], reported_digest):
        return {
            "status": "mismatch",
            "reportedDigest": shown_digest,
            "reportedVersion": shown_version,
            "reason": "runtime-identity-mismatch",
        }
    if reported_version not in (None, "") and reported_version != binding["model_version"]:
        return {
            "status": "mismatch",
            "reportedDigest": shown_digest,
            "reportedVersion": shown_version,
            "reason": "runtime-version-mismatch",
        }
    return {
        "status": "accepted",
        "reportedDigest": shown_digest,
        "reportedVersion": shown_version,
        "reason": None,
    }


async def evaluate_pool(
    model_id: str, binding: dict[str, Any] | None, ledger_state: str, lever: str | None
) -> dict[str, Any]:
    """One required pool. ``lever`` is kill_switch.blocking_reason(model_id),
    read by the caller BEFORE the concurrent identity probes (the shared
    lever's first read on a cold replica is not safe to race)."""
    reasons: list[str] = []
    ceiling, ceiling_hold = ceiling_posture(model_id)
    if ledger_state != "ok":
        # Without the ledger the authority cannot answer: nothing serves.
        servable, authority = False, [LEDGER_UNAVAILABLE]
    else:
        servable, authority = serve_posture(binding)
    reasons.extend(authority)
    reasons.extend(ceiling_hold)
    kill = {"kill-switch": "engaged", "kill-switch-state-unavailable": "state-unavailable"}.get(
        lever or "", "clear"
    )
    if kill == "engaged":
        reasons.append("kill-switch-engaged")
    elif kill == "state-unavailable":
        reasons.append("kill-switch-state-unavailable")
    if binding is None:
        identity: dict[str, Any] = {
            "status": "not-probed",
            "reportedDigest": None,
            "reportedVersion": None,
            "reason": None,
        }
    else:
        identity = await _runtime_identity(model_id, binding)
        if identity["reason"] is not None:
            reasons.append(identity["reason"])
    closed = list(dict.fromkeys(closed_reason(r) for r in reasons))
    return {
        "modelId": model_id,
        "decision": "PASS" if not closed and servable else "HOLD",
        "servable": servable,
        "binding": (
            {
                "deploymentId": binding["deployment_id"],
                "modelVersion": binding["model_version"],
                "stage": binding["stage"],
                "artifactDigest": binding["artifact_digest"],
                "identityKind": binding.get("identity_kind"),
            }
            if binding is not None
            else None
        ),
        "ceiling": ceiling,
        "killSwitch": kill,
        "runtimeIdentity": identity,
        "reasonCodes": closed,
    }


@router.get("/serving-gate")
async def serving_gate(
    request: Request,
    pools: str | None = Query(default=None),
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    required = parse_pools(pools)
    try:
        view = await run_in_threadpool(_read_traffic_view)
    except SQLAlchemyError as exc:
        reason, correlation_id = report_registry_failure(
            exc, route=f"{request.method} {request.url.path}"
        )
        raise HTTPException(
            status_code=503, detail=unavailable_envelope(CAPABILITY_ID, reason, correlation_id)
        ) from None
    if view is None:
        raise HTTPException(
            status_code=503, detail=unavailable_envelope(CAPABILITY_ID, REGISTRY_UNCONFIGURED)
        )
    ledger_state, by_model = view
    observed_at = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    # Both kill-switch levers, sequentially (the shared one is a bounded
    # registry read), then the identity probes concurrently — each bounded.
    levers = await run_in_threadpool(lambda: {m: kill_switch.blocking_reason(m) for m in required})
    evaluated = list(
        await asyncio.gather(
            *(evaluate_pool(m, by_model.get(m), ledger_state, levers[m]) for m in required)
        )
    )
    return {
        "kind": GATE_KIND,
        "observedAt": observed_at,
        "requiredPools": required,
        "ledgerState": ledger_state,
        "decision": "PASS" if all(p["decision"] == "PASS" for p in evaluated) else "HOLD",
        "pools": evaluated,
        # The canary transaction needs an INVOKE identity; this read never
        # makes one. The post-rollout gate does, bound to the pins above.
        "canaryTransaction": {
            "observedHere": False,
            "provenBy": "python -m model_serving_svc.serving_gate",
        },
    }
