"""Actual cost and lifecycle evidence for checklist §10 (CC-02).

The thirteen measurements the checklist demands are DERIVED from two
operator-supplied inputs and one measured record — never typed in and
never defaulted:

  * a **billing export** (``kind: runpod-billing-export``) the operator
    produces from the RunPod billing page / API for the Pod's lifetime:
    hourly Pod / storage / egress costs, checkpoint-transfer and
    failed-run costs, the campaign total, and whether the budget alert,
    hard stop, idle shutdown and final artifact sync were OBSERVED;
  * the **smoke-campaign receipt** ``metrics`` block (startup model-load
    seconds, idle-vs-training utilisation, throughput);
  * the measured **control-plane record** (hourly rate cross-check).

A field that is genuinely absent stays ``null`` and the step is
``BLOCKED_REAL_ENV`` naming it; a rate above the template ceiling, a
total above ``maxTotalSpendUsd``, a control that was NOT observed, an
export carrying identifiers, or an hourly rate that disagrees with the
control plane is ``FAIL``. Only the named fields are copied out of the
export (plus its sha256 and period) — the raw export is never evidence.
Stdlib-only.
"""

from __future__ import annotations

import hashlib
import json
import math
import re
from typing import Any, TypeGuard

from aivo_runpod.config import DeploymentConfig
from aivo_runpod.redact import SENSITIVE_KEYS

BILLING_EXPORT_KIND = "runpod-billing-export"

#: Field → source. ``export`` = billing export, ``smoke`` = smoke receipt
#: ``metrics``.
COST_FIELDS: dict[str, str] = {
    "hourlyPodCostUsd": "export",
    "hourlyStorageCostUsd": "export",
    "networkEgressCostUsd": "export",
    "startupModelLoadSeconds": "smoke",
    "idleVsTrainingUtilization": "smoke",
    "tokensExamplesStepsPerSecond": "smoke",
    "checkpointTransferCostUsd": "export",
    "failedRetriedRunCostUsd": "export",
    "totalSmokeCampaignCostUsd": "export",
    "budgetAlertObserved": "export",
    "hardStopObserved": "export",
    "idleShutdownObserved": "export",
    "finalArtifactSyncBeforeTerminationObserved": "export",
}
OBSERVED_CONTROLS: tuple[str, ...] = (
    "budgetAlertObserved",
    "hardStopObserved",
    "idleShutdownObserved",
    "finalArtifactSyncBeforeTerminationObserved",
)
_NUMERIC_FIELDS = tuple(
    f for f in COST_FIELDS if f not in OBSERVED_CONTROLS and f != "idleVsTrainingUtilization"
)
_ISO_UTC_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")
_CREDENTIAL_RE = re.compile(
    r"rpa_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|hf_[A-Za-z0-9]{16,}|sk-[A-Za-z0-9]{16,}"
    r"|-----BEGIN[A-Z ]*PRIVATE KEY-----|(?i:bearer\s+[A-Za-z0-9._\-]{8,})"
)
_IPV4_RE = re.compile(r"\b(?:\d{1,3}\.){3}\d{1,3}\b")
_RATE_TOLERANCE = 0.01


def _is_number(value: Any) -> TypeGuard[float]:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def _keys(doc: Any) -> set[str]:
    out: set[str] = set()
    if isinstance(doc, dict):
        for key, value in doc.items():
            out.add(str(key))
            out |= _keys(value)
    elif isinstance(doc, list):
        for item in doc:
            out |= _keys(item)
    return out


def validate_billing_export(export: Any) -> list[str]:
    """Shape + leak issues of a billing export; empty = usable."""
    if not isinstance(export, dict):
        return ["billing-export-not-an-object"]
    issues: list[str] = []
    if export.get("kind") != BILLING_EXPORT_KIND:
        issues.append(f"billing-export-kind:{export.get('kind')!r} != {BILLING_EXPORT_KIND!r}")
    for name in ("periodStartUtc", "periodEndUtc"):
        value = export.get(name)
        if not isinstance(value, str) or not _ISO_UTC_RE.match(value):
            issues.append(f"billing-export-{name}-missing-or-not-utc")
    if not isinstance(export.get("source"), str) or not str(export.get("source")).strip():
        issues.append("billing-export-source-missing")
    for name, source in COST_FIELDS.items():
        if source != "export" or name not in export:
            continue
        value = export[name]
        if name in OBSERVED_CONTROLS:
            if not isinstance(value, bool):
                issues.append(f"billing-export-field-not-boolean:{name}")
        elif not _is_number(value) or value < 0:
            issues.append(f"billing-export-field-not-a-non-negative-number:{name}")
    identifiers = sorted(_keys(export) & SENSITIVE_KEYS)
    if identifiers:
        issues.append("billing-export-carries-identifiers:" + ",".join(identifiers))
    text = json.dumps(export, sort_keys=True)
    if _CREDENTIAL_RE.search(text):
        issues.append("credential-shaped-string-in-billing-export")
    if _IPV4_RE.search(text):
        issues.append("ipv4-address-in-billing-export")
    return issues


def _smoke_metrics(smoke_receipt: dict[str, Any] | None) -> dict[str, Any]:
    if not isinstance(smoke_receipt, dict):
        return {}
    receipt = smoke_receipt.get("receipt")
    metrics = (receipt if isinstance(receipt, dict) else smoke_receipt).get("metrics")
    return metrics if isinstance(metrics, dict) else {}


def derive_cost_evidence(
    config: DeploymentConfig,
    export: dict[str, Any] | None,
    smoke_receipt: dict[str, Any] | None,
    control_record: dict[str, Any] | None,
) -> dict[str, Any]:
    """{status, fields, missing, issues, sources, ceilingChecks}."""
    fields: dict[str, Any] = dict.fromkeys(COST_FIELDS)
    issues: list[str] = []
    sources: dict[str, Any] = {
        "billingExport": None,
        "smokeReceipt": "smoke-campaign-receipt.json metrics"
        if _smoke_metrics(smoke_receipt)
        else None,
        "controlPlane": None,
    }
    export_issues = validate_billing_export(export) if export is not None else []
    if export is not None and export_issues:
        issues += export_issues
    elif isinstance(export, dict):
        sources["billingExport"] = {
            "sha256": hashlib.sha256(
                json.dumps(export, sort_keys=True, separators=(",", ":")).encode("utf-8")
            ).hexdigest(),
            "periodStartUtc": export.get("periodStartUtc"),
            "periodEndUtc": export.get("periodEndUtc"),
            "source": export.get("source"),
        }
        for name, source in COST_FIELDS.items():
            if source == "export" and name in export:
                fields[name] = export[name]
    metrics = _smoke_metrics(smoke_receipt)
    for name, source in COST_FIELDS.items():
        if source != "smoke":
            continue
        value = metrics.get(name)
        if name == "idleVsTrainingUtilization":
            if isinstance(value, dict) and all(
                _is_number(value.get(k)) for k in ("idlePercent", "trainingPercent")
            ):
                fields[name] = {
                    "idlePercent": value["idlePercent"],
                    "trainingPercent": value["trainingPercent"],
                }
            elif value is not None:
                issues.append("smoke-metric-malformed:idleVsTrainingUtilization")
        elif _is_number(value) and value >= 0:
            fields[name] = value
        elif value is not None:
            issues.append(f"smoke-metric-malformed:{name}")

    live = (control_record or {}).get("liveFields") if isinstance(control_record, dict) else None
    measured = bool(isinstance(control_record, dict) and control_record.get("measured"))
    control_rate = None
    if measured and isinstance(live, dict) and isinstance(live.get("spend"), dict):
        control_rate = live["spend"].get("costPerHourUsd")
        sources["controlPlane"] = {"costPerHourUsd": control_rate, "measured": True}

    ceiling = config.cost_ceiling_usd_per_hour
    max_total = config.spend_controls.max_total_spend_usd
    rate = fields["hourlyPodCostUsd"]
    total = fields["totalSmokeCampaignCostUsd"]
    ceiling_checks: dict[str, Any] = {
        "costCeilingUsdPerHour": ceiling,
        "maxTotalSpendUsd": max_total,
        "hourlyRateWithinCeiling": None,
        "totalWithinMaxSpend": None,
        "hourlyRateMatchesControlPlane": None,
    }
    if _is_number(rate) and _is_number(ceiling):
        rate_f, ceiling_f = float(rate), float(ceiling)
        ceiling_checks["hourlyRateWithinCeiling"] = rate_f <= ceiling_f
        if rate_f > ceiling_f:
            issues.append(f"hourly-rate-above-ceiling:{rate_f}>{ceiling_f}")
    if _is_number(rate) and _is_number(control_rate):
        rate_f, control_f = float(rate), float(control_rate)
        close = abs(rate_f - control_f) <= _RATE_TOLERANCE * max(control_f, 1e-9)
        ceiling_checks["hourlyRateMatchesControlPlane"] = close
        if not close:
            issues.append("hourly-rate-mismatch-with-control-plane")
    if _is_number(total) and _is_number(max_total):
        total_f, max_total_f = float(total), float(max_total)
        ceiling_checks["totalWithinMaxSpend"] = total_f <= max_total_f
        if total_f > max_total_f:
            issues.append(f"total-above-max-spend:{total_f}>{max_total_f}")
    for name in OBSERVED_CONTROLS:
        if fields[name] is False:
            issues.append(f"control-not-observed:{name}")
    missing = [name for name, value in fields.items() if value is None]
    if issues:
        status = "FAIL"
    elif missing:
        status = "BLOCKED_REAL_ENV"
    else:
        status = "PASS"
    return {
        "status": status,
        "fields": fields,
        "missing": missing,
        "issues": issues,
        "sources": sources,
        "ceilingChecks": ceiling_checks,
        "spend": spend_summary(config, fields, control_rate),
        "rule": "PASS only when all 13 measurements are present, the hourly rate is within the "
        "template ceiling and equals the control plane's, the total is within maxTotalSpendUsd "
        "and every control (alert, watchdog stop, idle shutdown, final sync) was observed",
    }


def spend_summary(
    config: DeploymentConfig, fields: dict[str, Any], control_rate: Any
) -> dict[str, Any]:
    """Three spend numbers that are never conflated (C04):

    ``requestedSpendUsd`` — the template's maxTotalSpendUsd (what was
    asked for); ``estimatedSpendUsd`` — the conservative plan at the
    ceiling (ceiling x maxRunHours), never the quote; ``measuredSpendUsd``
    — the billing export's campaign total, null until it exists. The
    provider guarantees no cap, so ``providerCapGuaranteed`` is false and
    the words "hard cap" appear nowhere."""
    spend = config.spend_controls
    ceiling = config.cost_ceiling_usd_per_hour
    estimated = (
        round(float(ceiling) * float(spend.max_run_hours), 6)
        if _is_number(ceiling) and _is_number(spend.max_run_hours) and spend.max_run_hours > 0
        else None
    )
    total = fields.get("totalSmokeCampaignCostUsd")
    return {
        "requestedSpendUsd": spend.max_total_spend_usd if spend.max_total_spend_usd > 0 else None,
        "estimatedSpendUsd": estimated,
        "measuredSpendUsd": float(total) if _is_number(total) else None,
        "measuredHourlyRateUsd": float(control_rate) if _is_number(control_rate) else None,
        "providerCapGuaranteed": False,
        "note": "requested = template limit; estimated = ceiling x maxRunHours (conservative); "
        "measured = provider billing export; the provider guarantees no spend cap",
    }
