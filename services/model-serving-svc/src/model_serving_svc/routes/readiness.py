"""Model-plane readiness read model (C2C-004's sibling — C2C-003).

The platform-admin console needs "which AIVO models exist, at what stage,
justified by what evidence, rollback-able to where" WITHOUT inventing
metrics. This endpoint composes that view from the registry the gateway
already enforces — the same `model_deployment_bindings` rows that gate
serving — so the console reads the truth the runtime obeys, not a copy.

The honesty rules the payload encodes:

  * **unknown stays distinct from zero.** A model family member with no
    bindings at all reports `observed: null` with reason `never-deployed`
    — never an empty-looking row that renders as "0 deployments, fine".
  * every observation carries `observedAt` (the query time) and the
    version refs it was derived from, so a stale console is detectably
    stale rather than silently wrong.
  * the serve posture is DERIVED from binding rows, never asserted: a
    model is `servable` only when an active canary/production binding
    exists — the exact condition the invoke route enforces.
  * scorecard evidence rides along with its `dataOrigin`, so a console can
    show that a stage was earned on real data (invariant 19) — or that it
    was not.
"""
from __future__ import annotations

import os
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, HTTPException
from sqlalchemy import text

from model_serving_svc.contracts import AIVO_MODEL_FAMILY, DEPLOYMENT_STAGES, TRAFFIC_STAGES
from model_serving_svc.db import get_session
from model_serving_svc.runtime_identity import (
    digest_matches,
    probe_runtime_identity,
    runtime_url_for,
)

router = APIRouter()


def _registry_unavailable() -> HTTPException:
    return HTTPException(
        status_code=503,
        detail={
            "unavailable": {
                "state": "unavailable",
                "capabilityId": "model-serving.readiness",
                "reasonCodes": ["registry-database-unconfigured"],
                "fallback": "none",
            }
        },
    )


@router.get("/readiness")
def readiness_matrix() -> dict[str, Any]:
    """One row per AIVO model family member, composed from real bindings."""
    session = get_session()
    if session is None:
        raise _registry_unavailable()
    observed_at = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    try:
        rows = (
            session.execute(
                text(
                    "SELECT deployment_id, model_id, model_version, artifact_digest, "
                    "stage, scorecard, activated_at, rollback_deployment_id, active "
                    "FROM model_deployment_bindings ORDER BY activated_at DESC"
                )
            )
            .mappings()
            .all()
        )
    finally:
        session.close()

    by_model: dict[str, list[dict[str, Any]]] = {}
    for row in rows:
        by_model.setdefault(row["model_id"], []).append(dict(row))

    models: list[dict[str, Any]] = []
    for model_id in AIVO_MODEL_FAMILY:
        bindings = by_model.get(model_id, [])
        if not bindings:
            # Unknown is not zero: this family member has NEVER been
            # deployed, and the row says exactly that.
            models.append(
                {
                    "modelId": model_id,
                    "observed": None,
                    "observedAt": observed_at,
                    "reasonCodes": ["never-deployed"],
                    "servable": False,
                }
            )
            continue

        stages_present = sorted(
            {b["stage"] for b in bindings},
            key=lambda s: DEPLOYMENT_STAGES.index(s) if s in DEPLOYMENT_STAGES else 99,
        )
        active_traffic = [
            b for b in bindings if b["active"] and b["stage"] in TRAFFIC_STAGES
        ]
        serving = active_traffic[0] if active_traffic else None
        scorecard = (serving or bindings[0]).get("scorecard") or {}
        models.append(
            {
                "modelId": model_id,
                "observed": {
                    "stagesPresent": stages_present,
                    "totalBindings": len(bindings),
                    "activeTraffic": (
                        {
                            "deploymentId": serving["deployment_id"],
                            "modelVersion": serving["model_version"],
                            "stage": serving["stage"],
                            "artifactDigest": serving["artifact_digest"],
                            "activatedAt": (
                                serving["activated_at"].isoformat()
                                if serving["activated_at"] is not None
                                else None
                            ),
                            "rollbackDeploymentId": serving["rollback_deployment_id"],
                        }
                        if serving
                        else None
                    ),
                    "latestScorecard": {
                        "dataOrigin": scorecard.get("dataOrigin"),
                        "evaluatedAt": scorecard.get("evaluatedAt"),
                        "modelVersion": scorecard.get("modelVersion"),
                    }
                    if scorecard
                    else None,
                },
                "observedAt": observed_at,
                "reasonCodes": [] if serving else ["no-active-traffic-deployment"],
                # The exact condition the invoke route enforces — derived,
                # never asserted.
                "servable": serving is not None,
            }
        )

    return {
        "observedAt": observed_at,
        "source": "model-serving-svc.model_deployment_bindings",
        "models": models,
    }


# ═══════════════════════════════════════════════════════════════════════
# Workstream 14 — the canonical capability-registry read model.
#
# GET /capability-registry is the model plane's slice of the platform
# capability truth layer (GAP_LEDGER row 12), built by EXTENDING this
# readiness plane rather than standing up a fifth capability-truth system
# (docs ledgers, this /readiness matrix, public-claims-registry, and
# ci/components.json were already four — see CURRENT_STATE_AUDIT.md §10).
# apps/platform-admin already has a defensive reader wired to this exact
# path (apps/platform-admin/src/lib/adaptive-intel/readers.ts:
# `svcJsonMeta("model-serving", "/api/model-serving/capability-registry")`)
# and a wire adapter with a CLOSED state vocabulary
# (apps/platform-admin/.../capability-shared.ts CAPABILITY_STATES) — the
# row shape and state names below match that adapter exactly so this
# endpoint is a real, already-anticipated integration, not a new contract.
#
# Every row derives from a REAL source this service owns:
#   * the per-family-member rows come straight from the SAME active
#     canary/production binding query the invoke route itself enforces;
#   * the four semantic-alias rows (aivo-general/-math/-code/-general-
#     fallback — Workstream 12B) resolve to that same evidence, filtered
#     by the resolving binding's declared `certifiedTaskClasses`;
#   * `live` additionally requires the Workstream 12C runtime identity
#     guard to pass (declared digest == the runtime's own self-reported
#     digest) — a route's existence, or a binding's mere presence, never
#     renders live.
#
# Scope, stated honestly: this is the MODEL plane only. It does not
# attempt to certify deterministic capabilities other services own
# (mastery-svc's BKT, curriculum-svc's content, speech-eval-svc/
# math-recognizer-svc's evidence workers, ...) — this service has no real
# evidence source for those, and inventing rows for them would be exactly
# the fabrication this endpoint exists to refuse. A genuinely
# platform-wide registry aggregating every service remains open.
# ═══════════════════════════════════════════════════════════════════════

_RUNBOOK_REF = "docs/aivo-model-program/TRAINING_AND_PROMOTION_RUNBOOK.md"

#: Honest, declared modality per family member (what the model actually
#: takes/produces) — static metadata about a fixed, closed vocabulary, not
#: a runtime-probed fact.
_MODALITY_BY_MODEL: dict[str, str] = {
    "aivo-vision": "image",
    "aivo-asr": "audio",
    "aivo-tts": "audio",
}

#: Workstream 12B. Applications call the alias; the underlying family
#: member and any task-class restriction live here, governed, not
#: hard-coded per caller. `targetModelId: None` marks
#: `aivo-general-fallback`: it names the hosted/deterministic escape
#: valve itself, not a self-hosted binding — so it is honestly
#: "unavailable" today exactly like the others, never a disguised "always
#: live" row.
_SEMANTIC_ALIASES: tuple[dict[str, Any], ...] = (
    {
        "alias": "aivo-general",
        "targetModelId": "aivo-educore",
        "requiredTaskClass": None,
        "tutorSubject": "cross-subject",
    },
    {
        "alias": "aivo-math",
        "targetModelId": "aivo-educore",
        "requiredTaskClass": "math",
        "tutorSubject": "math",
    },
    {
        "alias": "aivo-code",
        "targetModelId": "aivo-educore",
        "requiredTaskClass": "code",
        "tutorSubject": "code",
    },
    {
        "alias": "aivo-general-fallback",
        "targetModelId": None,
        "requiredTaskClass": None,
        "tutorSubject": "cross-subject",
    },
)


def _kill_switched(model_id: str) -> bool:
    raw = os.environ.get("AIVO_MODEL_KILL_SWITCH", "")
    return model_id in {m.strip() for m in raw.split(",") if m.strip()}


def _task_classes_of(binding: dict[str, Any]) -> list[str]:
    """certifiedTaskClasses as stored on the binding's evidence column
    (registration-time, both identity kinds — contracts.validate_binding).
    Absent/malformed reads as "no declared restriction", never as "all"."""
    receipt = binding.get("receipt")
    if not isinstance(receipt, dict):
        return []
    classes = receipt.get("certifiedTaskClasses")
    return classes if isinstance(classes, list) else []


def _fetch_active_traffic_bindings(session: Any) -> dict[str, dict[str, Any]]:
    """model_id -> its most-recently-activated ACTIVE canary/production
    binding (including `receipt` for identity-kind/task-class
    introspection) — the exact row-set /invoke's own query selects from,
    reused rather than re-derived."""
    rows = (
        session.execute(
            text(
                "SELECT deployment_id, model_id, model_version, artifact_digest, "
                "stage, receipt "
                "FROM model_deployment_bindings "
                "WHERE active = true AND stage IN ('canary', 'production') "
                "ORDER BY model_id, activated_at DESC"
            )
        )
        .mappings()
        .all()
    )
    by_model: dict[str, dict[str, Any]] = {}
    for row in rows:
        by_model.setdefault(row["model_id"], dict(row))
    return by_model


async def _resolve_worker_state(
    model_id: str, binding: dict[str, Any] | None
) -> tuple[str, list[str]]:
    """The exact truth the invoke route enforces (an active traffic
    binding, a configured runtime, not kill-switched), PLUS the
    Workstream 12C runtime identity guard: `live` additionally requires
    the runtime's own self-reported artifactDigest (GET {runtime}/healthz
    — ml/src/aivo_ml/runtime.py's documented identity contract) to match
    what this binding declared. A proven mismatch renders `degraded` —
    something is serving, but it is provably not the registered artifact
    — never `live`. Every other failure (no binding, no runtime, an
    unreachable/malformed probe, kill-switch) renders `unavailable`.
    Never asserted; always derived, exactly like GET /readiness."""
    if binding is None:
        return "unavailable", ["no-active-traffic-deployment"]
    if _kill_switched(model_id):
        return "unavailable", ["kill-switch"]
    runtime_url = runtime_url_for(model_id)
    if runtime_url is None:
        return "unavailable", [f"runtime-unconfigured:{model_id}"]
    identity, error = await probe_runtime_identity(runtime_url)
    if error is not None:
        return "unavailable", [error]
    reported_digest = (identity or {}).get("artifactDigest")
    if not digest_matches(binding["artifact_digest"], reported_digest):
        return (
            "degraded",
            [f"runtime-identity-mismatch:{reported_digest}!={binding['artifact_digest']}"],
        )
    return "live", []


def _capability_row(
    *,
    capability: str,
    surface: str,
    tutor_subject: str | None,
    grade_band: str | None,
    locale: str | None,
    modality: str | None,
    worker: str,
    state: str,
    observed_at: str,
    evidence_ref: str | None,
    fallback: str | None,
    owner: str,
    runbook_ref: str | None,
    reason_codes: list[str],
) -> dict[str, Any]:
    """The canonical row shape (Workstream 14), matching the wire keys the
    platform-admin adapter reads verbatim (capability-shared.ts). Every
    field the adapter checks before rendering `live` — evidenceRef AND
    lastVerifiedAt — is always populated here because this endpoint always
    performs a real check before it answers; there is no cached or
    assumed row."""
    return {
        "capability": capability,
        "surface": surface,
        "tutorSubject": tutor_subject,
        "gradeBand": grade_band,
        "locale": locale,
        "modality": modality,
        "worker": worker,
        "state": state,
        "lastVerifiedAt": observed_at,
        "evidenceRef": evidence_ref,
        "fallback": fallback,
        "owner": owner,
        "runbookRef": runbook_ref,
        "reasonCodes": reason_codes,
    }


@router.get("/capability-registry")
async def capability_registry() -> dict[str, Any]:
    """One row per AIVO model family member plus the four Workstream 12B
    semantic aliases. See the module-level docstring above this section
    for the full honesty contract."""
    session = get_session()
    if session is None:
        raise _registry_unavailable()
    try:
        active_by_model = _fetch_active_traffic_bindings(session)
    finally:
        session.close()

    observed_at = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    rows: list[dict[str, Any]] = []

    for model_id in AIVO_MODEL_FAMILY:
        state, reason_codes = await _resolve_worker_state(model_id, active_by_model.get(model_id))
        rows.append(
            _capability_row(
                capability=f"model-serving.{model_id}",
                surface="platform",
                tutor_subject=None,
                grade_band=None,
                locale=None,
                modality=_MODALITY_BY_MODEL.get(model_id, "text"),
                worker="model",
                state=state,
                observed_at=observed_at,
                evidence_ref="model-serving-svc.model_deployment_bindings",
                fallback="none",
                owner="model-serving-svc",
                runbook_ref=_RUNBOOK_REF,
                reason_codes=reason_codes,
            )
        )

    for alias in _SEMANTIC_ALIASES:
        target = alias["targetModelId"]
        required = alias["requiredTaskClass"]
        if target is None:
            state, reason_codes = "unavailable", ["fallback-alias-has-no-self-hosted-target"]
        else:
            binding = active_by_model.get(target)
            if binding is not None and required is not None and required not in _task_classes_of(binding):
                state, reason_codes = (
                    "unavailable",
                    [f"no-binding-certified-for-task-class:{required}"],
                )
            else:
                state, reason_codes = await _resolve_worker_state(target, binding)
        rows.append(
            _capability_row(
                capability=alias["alias"],
                surface="platform",
                tutor_subject=alias["tutorSubject"],
                grade_band=None,
                locale=None,
                modality="text",
                worker="model alias",
                state=state,
                observed_at=observed_at,
                evidence_ref="model-serving-svc.model_deployment_bindings",
                fallback="hosted/deterministic",
                owner="model-serving-svc",
                runbook_ref=_RUNBOOK_REF,
                reason_codes=reason_codes,
            )
        )

    return {
        "observedAt": observed_at,
        "source": "model-serving-svc.model_deployment_bindings",
        "capabilities": rows,
    }
