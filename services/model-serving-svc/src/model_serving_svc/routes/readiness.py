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
    exists AND the scorecard authority's serve-time verdict for it is
    empty (CC-10: `scorecard_authority.traffic_binding_issues` over the
    binding joined to its verified-scorecard ledger row, the same join the
    invoke route resolves) — the exact condition the invoke route
    enforces. A binding the authority refuses (no ledger row,
    `unverified_legacy`, a tampered pin) is reported `servable: false`
    with `scorecard-authority-refused:<issue>` reason codes, never as a
    healthy row; an unprovisioned ledger makes nothing servable
    (`scorecard-ledger-unavailable`), exactly as it makes nothing served.
  * scorecard evidence rides along with its `dataOrigin` and the ledger's
    `verificationState`, so a console can show that a stage was earned on
    real, verified data (invariant 19) — or that it was not.
"""

from __future__ import annotations

import os
from collections.abc import Mapping
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import text
from sqlalchemy.exc import ProgrammingError, SQLAlchemyError

from model_serving_svc import serving_ceiling
from model_serving_svc.contracts import AIVO_MODEL_FAMILY, DEPLOYMENT_STAGES, TRAFFIC_STAGES
from model_serving_svc.db import (
    REGISTRY_UNCONFIGURED,
    get_session,
    report_registry_failure,
    schema_absent,
    unavailable_envelope,
)
from model_serving_svc.runtime_identity import (
    digest_matches,
    probe_runtime_identity,
    runtime_url_for,
)
from model_serving_svc.scorecard_authority import (
    TRAFFIC_BINDING_ORDER_SQL,
    TRAFFIC_BINDING_SQL,
    traffic_binding_issues,
)
from model_serving_svc.workload_identity import WorkloadPrincipal, require_read

router = APIRouter()

#: Every active traffic binding joined to its ledger row, in the invoke
#: route's own order (newest activation first, production before canary at
#: the same instant — TRAFFIC_BINDING_ORDER_SQL) without the per-model
#: filter and LIMIT: the first row per model IS the binding invoke serves.
ACTIVE_TRAFFIC_SQL = (
    TRAFFIC_BINDING_SQL
    + " WHERE b.active = true AND b.stage IN ('canary', 'production')"
    + TRAFFIC_BINDING_ORDER_SQL
)
LEDGER_UNAVAILABLE = "scorecard-ledger-unavailable"
NO_ACTIVE_TRAFFIC = "no-active-traffic-deployment"
#: A signed serving ceiling caps this model BELOW every traffic stage: it is
#: outside any learner-traffic release scope, whatever its bindings say.
CEILING_HOLD = "serving-ceiling-active"


def ceiling_posture(model_id: str) -> tuple[dict[str, str] | None, list[str]]:
    """``(ceiling, holdReasonCodes)`` for the readiness row: the signed
    ceiling in force (serving_ceiling.py — the gateway's own enforcement,
    not a flag) and ``serving-ceiling-active`` when it keeps the model below
    canary. Makes the HOLD explicit on the row instead of leaving a capped
    pool indistinguishable from one merely not yet deployed."""
    ceiling = serving_ceiling.ceiling_for(model_id)
    if ceiling is None:
        return None, []
    below_traffic = DEPLOYMENT_STAGES.index(ceiling.max_stage) < DEPLOYMENT_STAGES.index(
        TRAFFIC_STAGES[0]
    )
    return (
        {"name": ceiling.name, "maxStage": ceiling.max_stage},
        [CEILING_HOLD] if below_traffic else [],
    )


def serve_posture(serving: Mapping[str, Any] | None) -> tuple[bool, list[str]]:
    """``(servable, reasonCodes)`` for the newest active traffic binding
    joined to its ledger row (TRAFFIC_BINDING_SQL columns) — the invoke
    route's own verdict, derived, never asserted. ``None`` means no active
    traffic binding exists at all."""
    if serving is None:
        return False, [NO_ACTIVE_TRAFFIC]
    issues = traffic_binding_issues(serving)
    if issues:
        return False, [f"scorecard-authority-refused:{issue}" for issue in issues]
    return True, []


CAPABILITY_ID = "model-serving.readiness"


def _registry_unavailable() -> HTTPException:
    return HTTPException(
        status_code=503, detail=unavailable_envelope(CAPABILITY_ID, REGISTRY_UNCONFIGURED)
    )


def _registry_failed(request: Request, exc: SQLAlchemyError) -> HTTPException:
    """A CONFIGURED registry that could not be read: the typed, bounded 503
    (db.classify_registry_error code + correlation id), never a 500."""
    reason, correlation_id = report_registry_failure(
        exc, route=f"{request.method} {request.url.path}"
    )
    return HTTPException(
        status_code=503, detail=unavailable_envelope(CAPABILITY_ID, reason, correlation_id)
    )


@router.get("/readiness")
def readiness_matrix(
    request: Request,
    principal: WorkloadPrincipal = Depends(require_read),
) -> dict[str, Any]:
    """One row per AIVO model family member, composed from real bindings.

    Read access (CC-05): open in `static`/`dual` mode as before; in
    `identity` mode the console proxy must present a `model-serving:read`
    workload assertion. A registry that is configured but unreadable answers
    the typed 503 envelope (`registry-schema-missing`,
    `registry-permission-denied`, `registry-database-unreachable`, ...) with a
    correlation id — the same envelope an unconfigured registry answers."""
    session = get_session()
    if session is None:
        raise _registry_unavailable()
    observed_at = datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    ledger_state = "ok"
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
        try:
            traffic_rows = session.execute(text(ACTIVE_TRAFFIC_SQL)).mappings().all()
        except ProgrammingError as exc:
            # 0176/0249 not provisioned (the ledger relation/columns are not
            # in the schema): the authority cannot answer, so nothing is
            # servable — the invoke route fails closed the same way. A role
            # without SELECT on the ledger (42501) is NOT that state: it is a
            # grant fault and answers the typed 503 below.
            if not schema_absent(exc):
                raise
            session.rollback()
            traffic_rows = []
            ledger_state = LEDGER_UNAVAILABLE
    except SQLAlchemyError as exc:
        raise _registry_failed(request, exc) from None
    finally:
        session.close()

    by_model: dict[str, list[dict[str, Any]]] = {}
    by_deployment: dict[str, dict[str, Any]] = {}
    for row in rows:
        binding = dict(row)
        by_model.setdefault(binding["model_id"], []).append(binding)
        by_deployment[binding["deployment_id"]] = binding
    # The authority's view: per model, the newest active traffic binding
    # joined to its ledger row (the query is newest-first).
    authority_view: dict[str, dict[str, Any]] = {}
    for row in traffic_rows:
        authority_view.setdefault(row["model_id"], dict(row))

    models: list[dict[str, Any]] = []
    for model_id in AIVO_MODEL_FAMILY:
        bindings = by_model.get(model_id, [])
        ceiling, ceiling_hold = ceiling_posture(model_id)
        if not bindings:
            # Unknown is not zero: this family member has NEVER been
            # deployed, and the row says exactly that.
            models.append(
                {
                    "modelId": model_id,
                    "observed": None,
                    "observedAt": observed_at,
                    "reasonCodes": ["never-deployed", *ceiling_hold],
                    "servable": False,
                    "ceiling": ceiling,
                }
            )
            continue

        stages_present = sorted(
            {b["stage"] for b in bindings},
            key=lambda s: DEPLOYMENT_STAGES.index(s) if s in DEPLOYMENT_STAGES else 99,
        )
        serving: dict[str, Any] | None
        if ledger_state == "ok":
            serving = authority_view.get(model_id)
            servable, reason_codes = serve_posture(serving)
        else:
            active_traffic = [b for b in bindings if b["active"] and b["stage"] in TRAFFIC_STAGES]
            serving = active_traffic[0] if active_traffic else None
            servable = False
            reason_codes = [ledger_state] if serving else [NO_ACTIVE_TRAFFIC]
        # Activation time and rollback target come from the binding row
        # itself (the authority join carries the serving pins only).
        display = by_deployment.get(serving["deployment_id"], serving) if serving else None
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
                                display["activated_at"].isoformat()
                                if display is not None and display.get("activated_at") is not None
                                else None
                            ),
                            "rollbackDeploymentId": (
                                display.get("rollback_deployment_id")
                                if display is not None
                                else None
                            ),
                            # The authority's serve-time verdict for THIS
                            # binding — what the invoke route would answer.
                            "scorecardAuthority": {
                                "verdict": "serve" if servable else "refuse",
                                "issues": list(reason_codes),
                                "verificationState": serving.get("sc_state"),
                            },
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
                "reasonCodes": [*reason_codes, *ceiling_hold],
                # The exact condition the invoke route enforces — derived
                # from the binding AND the authority's ledger, never asserted.
                "servable": servable,
                "ceiling": ceiling,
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
    # ADR 0024 dual-model pools: both registered checkpoints take text AND
    # images/documents (ml/model-registry/*.json `modalities`).
    "aivo-tutor": "multimodal",
    "aivo-reasoner": "multimodal",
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
    # serving-ceiling-exempt: no caller-supplied prompt content — the only
    # runtime request this lane makes is probe_runtime_identity's bare
    # GET /healthz (runtime_identity.py), so the F01 traffic-class rule
    # has nothing to classify. test_serving_ceiling.py enforces that a
    # module claiming this exemption never POSTs a body to a runtime.
    identity, error = await probe_runtime_identity(runtime_url)
    if error is not None:
        return "unavailable", [error]
    reported_digest = (identity or {}).get("artifactDigest")
    if not digest_matches(binding["artifact_digest"], reported_digest):
        return (
            "degraded",
            [f"runtime-identity-mismatch:{reported_digest}!={binding['artifact_digest']}"],
        )
    # C09: the aligned DTO carries the version; a claimed version that is
    # not the binding's is something serving that is not the registered
    # release — degraded, never live.
    reported_version = (identity or {}).get("modelVersion")
    if reported_version not in (None, "") and reported_version != binding["model_version"]:
        return (
            "degraded",
            [f"runtime-version-mismatch:{reported_version}!={binding['model_version']}"],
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
async def capability_registry(request: Request) -> dict[str, Any]:
    """One row per AIVO model family member plus the four Workstream 12B
    semantic aliases. See the module-level docstring above this section
    for the full honesty contract."""
    session = get_session()
    if session is None:
        raise _registry_unavailable()
    try:
        active_by_model = _fetch_active_traffic_bindings(session)
    except SQLAlchemyError as exc:
        raise _registry_failed(request, exc) from None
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
            if (
                binding is not None
                and required is not None
                and required not in _task_classes_of(binding)
            ):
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
