"""Fail-closed 0-to-8 unit AMD AI GPU server rack inventory, allocator & capacity model.

Pure-Python planning and verification module (imports NO HTTP client and can
NEVER place a purchase order or provision cloud compute).

Enforces:
  1. Works cleanly with 0 through 8 physically installed units and supports
     adding or removing a single unit without perturbing other slots.
  2. Strictly distinguishes ``reserved`` (empty), ``physically_installed``
     (hardware present, uncertified -> 0 serving capacity), and ``qualified``
     (installed + healthy + AMD-specific hardware/quality/load receipt).
  3. A CUDA / NVIDIA receipt NEVER qualifies an AMD unit.
  4. Single rack = 1 physical failure domain; one unit alone can NEVER cover
     its own N-1 failure; cold overflow & empty slots supply 0 warm capacity.
  5. Dedicated training units NEVER overlap live inference GPUs.
  6. Paid hardware/energy spend is strictly separate from forecast estimates.
  7. Implements the exact 1M-registered-learner RPS sizing formula while
     labeling modeled future configurations as ``forecast_unmeasured``.
"""

from __future__ import annotations

import copy
import re
from collections.abc import Mapping
from typing import Any

INVENTORY_SCHEMA = "aivo.amd-rack-inventory/1"
RACK_PLAN_SCHEMA = "aivo.amd-rack-provision-plan/1"
MAX_RACK_SLOTS = 8

SLOT_STATES: tuple[str, ...] = ("reserved", "physically_installed", "qualified")
UNIT_ROLES: tuple[str, ...] = (
    "unassigned",
    "routine_tutor",
    "deeper_teaching",
    "warm_recovery",
    "evaluation",
    "dedicated_training",
)
SERVING_ROLES: frozenset[str] = frozenset({"routine_tutor", "deeper_teaching"})

_SLOT_ID_RE = re.compile(r"^slot-0[1-8]$")
_DIGEST_RE = re.compile(r"^sha256:[0-9a-f]{64}$")


def validate_rack_plan(plan: Mapping[str, Any]) -> list[str]:
    issues: list[str] = []
    if plan.get("schema") != RACK_PLAN_SCHEMA:
        issues.append(f"unexpected-rack-plan-schema:{plan.get('schema')!r}")
    if plan.get("maxSlots") != MAX_RACK_SLOTS:
        issues.append(f"rack-plan-maxSlots-must-be-{MAX_RACK_SLOTS}")
    if plan.get("configurableHardwareSelection") is not True:
        issues.append("rack-plan-must-keep-hardware-selection-configurable")
    slots = plan.get("slots")
    if not isinstance(slots, list) or len(slots) != MAX_RACK_SLOTS:
        issues.append("rack-plan-must-define-exact-8-slots")
    else:
        ids = [str(s.get("slotId") or "") for s in slots if isinstance(s, Mapping)]
        if ids != [f"slot-0{i}" for i in range(1, MAX_RACK_SLOTS + 1)]:
            issues.append(f"rack-plan-slot-ids-noncanonical:{ids}")
    site = plan.get("physicalSiteDomain")
    if not isinstance(site, Mapping) or site.get("failureDomainsProvidedBySingleRack") != 1:
        issues.append("single-rack-must-declare-failureDomainsProvidedBySingleRack=1")
    net = (plan.get("facilitiesEnvelopeForEightUnits") or {}).get("networking", {})
    if net.get("publicInboundPortsAllowed") is not False:
        issues.append("rack-networking-must-forbid-public-inbound-ports")
    if net.get("privateAuthenticatedGatewayOnly") is not True:
        issues.append("rack-networking-must-require-private-authenticated-gateway")
    return issues


def _validate_hardware_capture(hw: Any, slot_id: str) -> list[str]:
    issues: list[str] = []
    if not isinstance(hw, Mapping):
        return [f"{slot_id}:missing-hardware-capture"]
    if str(hw.get("vendor") or "").strip().lower() != "amd":
        issues.append(f"{slot_id}:hardware-vendor-must-be-amd:{hw.get('vendor')!r}")
    for key in ("sku", "storageSummary", "networkSummary"):
        if not str(hw.get(key) or "").strip():
            issues.append(f"{slot_id}:hardware-missing-{key}")
    for num_key in ("systemRamGb", "usableGpuMemoryGb"):
        val = hw.get(num_key)
        if not isinstance(val, (int, float)) or isinstance(val, bool) or val <= 0:
            issues.append(f"{slot_id}:hardware-invalid-{num_key}:{val!r}")
    sys_ram = hw.get("systemRamGb")
    gpu_mem = hw.get("usableGpuMemoryGb")
    if (
        isinstance(sys_ram, (int, float))
        and isinstance(gpu_mem, (int, float))
        and not isinstance(sys_ram, bool)
        and not isinstance(gpu_mem, bool)
        and gpu_mem > sys_ram
        and hw.get("unifiedMemory") is True
    ):
        issues.append(f"{slot_id}:usableGpuMemoryGb-exceeds-unified-systemRamGb")
    return issues


def _validate_qualification_receipt(receipt: Any, slot_id: str) -> list[str]:
    issues: list[str] = []
    if not isinstance(receipt, Mapping):
        return [f"{slot_id}:qualified-unit-missing-qualificationReceipt"]
    vendor = str(receipt.get("vendor") or "").strip().lower()
    if vendor != "amd":
        issues.append(f"{slot_id}:cross-vendor-certification-refused:receipt-vendor={vendor!r}")
    runtime_backend = str(receipt.get("backend") or "").strip()
    if runtime_backend not in ("vllm_rocm", "llamacpp_hip"):
        issues.append(f"{slot_id}:amd-receipt-invalid-backend:{runtime_backend!r}")
    if receipt.get("rpcEnabled") is True:
        issues.append(f"{slot_id}:llamacpp-rpc-forbidden-on-qualified-serving-unit")
    if receipt.get("thermalAndRestartVerified") is not True:
        issues.append(f"{slot_id}:amd-receipt-missing-thermalAndRestartVerified")
    if receipt.get("pathAlignmentReplayPassed") is not True:
        issues.append(f"{slot_id}:amd-receipt-missing-pathAlignmentReplayPassed")
    if not _DIGEST_RE.match(str(receipt.get("receiptDigest") or "")):
        issues.append(f"{slot_id}:amd-receipt-missing-valid-receiptDigest")
    if not _DIGEST_RE.match(str(receipt.get("runtimeBuildDigest") or "")):
        issues.append(f"{slot_id}:amd-receipt-missing-valid-runtimeBuildDigest")
    return issues


def validate_rack_inventory(inventory: Mapping[str, Any]) -> list[str]:
    issues: list[str] = []
    if inventory.get("schema") != INVENTORY_SCHEMA:
        issues.append(f"unexpected-inventory-schema:{inventory.get('schema')!r}")
    if inventory.get("autoProvisionOrPurchaseAllowed") is not False:
        issues.append("rack-inventory-must-set-autoProvisionOrPurchaseAllowed=false")

    headroom = inventory.get("provisionalServingHeadroomFraction")
    if not isinstance(headroom, (int, float)) or isinstance(headroom, bool) or not (0.0 < headroom < 0.8):
        issues.append(f"invalid-provisionalServingHeadroomFraction:{headroom!r}")

    paid = inventory.get("paidCostsLedger")
    forecast = inventory.get("forecastEstimates")
    if not isinstance(paid, Mapping):
        issues.append("missing-paidCostsLedger")
    if not isinstance(forecast, Mapping) or forecast.get("classification") != "forecast_unmeasured":
        issues.append("forecastEstimates-must-be-separate-and-labeled-forecast_unmeasured")

    reservations = inventory.get("resourceReservations")
    if not isinstance(reservations, Mapping):
        issues.append("missing-resourceReservations")
    elif reservations.get("trainingOverlapsLiveInferenceGpu") is not False:
        issues.append("training-must-never-overlap-live-inference-gpu")

    slots = inventory.get("slots")
    if not isinstance(slots, list) or len(slots) != MAX_RACK_SLOTS:
        issues.append(f"inventory-must-contain-exact-{MAX_RACK_SLOTS}-slots")
        return issues

    seen_ids: set[str] = set()
    for entry in slots:
        if not isinstance(entry, Mapping):
            issues.append("slot-entry-not-object")
            continue
        slot_id = str(entry.get("slotId") or "")
        if not _SLOT_ID_RE.match(slot_id):
            issues.append(f"invalid-slotId:{slot_id!r}")
        if slot_id in seen_ids:
            issues.append(f"duplicate-slotId:{slot_id}")
        seen_ids.add(slot_id)

        state = str(entry.get("state") or "")
        role = str(entry.get("role") or "")
        if state not in SLOT_STATES:
            issues.append(f"{slot_id}:invalid-state:{state!r}")
            continue
        if role not in UNIT_ROLES:
            issues.append(f"{slot_id}:invalid-role:{role!r}")

        paid_usd = entry.get("paidHardwareUsd")
        if not isinstance(paid_usd, (int, float)) or isinstance(paid_usd, bool) or paid_usd < 0:
            issues.append(f"{slot_id}:invalid-paidHardwareUsd:{paid_usd!r}")

        if state == "reserved":
            if role != "unassigned":
                issues.append(f"{slot_id}:reserved-slot-must-be-unassigned")
            if entry.get("healthy") is not False:
                issues.append(f"{slot_id}:reserved-slot-cannot-be-healthy")
            if entry.get("hardware") is not None:
                issues.append(f"{slot_id}:reserved-slot-cannot-carry-hardware")
            if entry.get("qualificationReceipt") is not None:
                issues.append(f"{slot_id}:reserved-slot-cannot-carry-qualificationReceipt")
            if entry.get("measuredSuccessfulRps") is not None:
                issues.append(f"{slot_id}:reserved-slot-cannot-carry-measuredSuccessfulRps")
            if paid_usd != 0:
                issues.append(f"{slot_id}:reserved-slot-must-have-zero-paidHardwareUsd")
        elif state == "physically_installed":
            issues.extend(_validate_hardware_capture(entry.get("hardware"), slot_id))
            if entry.get("qualificationReceipt") is not None:
                issues.append(f"{slot_id}:unqualified-slot-should-not-carry-active-receipt")
        elif state == "qualified":
            issues.extend(_validate_hardware_capture(entry.get("hardware"), slot_id))
            issues.extend(_validate_qualification_receipt(entry.get("qualificationReceipt"), slot_id))
            if role == "unassigned":
                issues.append(f"{slot_id}:qualified-unit-must-have-assigned-role")
            if role in SERVING_ROLES:
                rps = entry.get("measuredSuccessfulRps")
                if not isinstance(rps, (int, float)) or isinstance(rps, bool) or rps <= 0:
                    issues.append(f"{slot_id}:qualified-serving-unit-requires-positive-measuredSuccessfulRps")

    return issues


def add_unit(
    inventory: Mapping[str, Any],
    *,
    slot_id: str,
    hardware: Mapping[str, Any],
    paid_hardware_usd: float,
    healthy: bool = True,
) -> dict[str, Any]:
    """Install one physical AMD unit into a reserved slot (unqualified until certified)."""
    updated = copy.deepcopy(dict(inventory))
    for slot in updated["slots"]:
        if slot["slotId"] == slot_id:
            if slot["state"] != "reserved":
                raise ValueError(f"{slot_id} is not reserved (current state: {slot['state']})")
            slot["state"] = "physically_installed"
            slot["role"] = "unassigned"
            slot["healthy"] = bool(healthy)
            slot["hardware"] = copy.deepcopy(dict(hardware))
            slot["qualificationReceipt"] = None
            slot["measuredSuccessfulRps"] = None
            slot["paidHardwareUsd"] = float(paid_hardware_usd)
            break
    else:
        raise KeyError(f"unknown slot_id {slot_id!r}")
    updated["paidCostsLedger"]["actualHardwareSpendUsd"] = round(
        sum(float(s["paidHardwareUsd"]) for s in updated["slots"]), 2
    )
    issues = validate_rack_inventory(updated)
    if issues:
        raise ValueError("invalid inventory after add_unit: " + "; ".join(issues))
    return updated


def qualify_unit(
    inventory: Mapping[str, Any],
    *,
    slot_id: str,
    role: str,
    qualification_receipt: Mapping[str, Any],
    measured_successful_rps: float | None = None,
) -> dict[str, Any]:
    """Promote one physically installed healthy AMD unit to ``qualified`` for ``role``."""
    updated = copy.deepcopy(dict(inventory))
    for slot in updated["slots"]:
        if slot["slotId"] == slot_id:
            if slot["state"] != "physically_installed":
                raise ValueError(
                    f"{slot_id} must be physically_installed before qualification "
                    f"(current state: {slot['state']})"
                )
            if not slot["healthy"]:
                raise ValueError(f"{slot_id} is unhealthy and cannot be qualified")
            slot["state"] = "qualified"
            slot["role"] = role
            slot["qualificationReceipt"] = copy.deepcopy(dict(qualification_receipt))
            slot["measuredSuccessfulRps"] = (
                float(measured_successful_rps) if measured_successful_rps is not None else None
            )
            break
    else:
        raise KeyError(f"unknown slot_id {slot_id!r}")
    issues = validate_rack_inventory(updated)
    if issues:
        raise ValueError("qualification refused: " + "; ".join(issues))
    return updated


def remove_unit(inventory: Mapping[str, Any], *, slot_id: str) -> dict[str, Any]:
    """Remove a single unit cleanly back to ``reserved`` without affecting other slots."""
    updated = copy.deepcopy(dict(inventory))
    for slot in updated["slots"]:
        if slot["slotId"] == slot_id:
            if slot["state"] == "reserved":
                raise ValueError(f"{slot_id} is already reserved (empty)")
            slot["state"] = "reserved"
            slot["role"] = "unassigned"
            slot["healthy"] = False
            slot["hardware"] = None
            slot["qualificationReceipt"] = None
            slot["measuredSuccessfulRps"] = None
            slot["paidHardwareUsd"] = 0.0
            break
    else:
        raise KeyError(f"unknown slot_id {slot_id!r}")
    updated["paidCostsLedger"]["actualHardwareSpendUsd"] = round(
        sum(float(s["paidHardwareUsd"]) for s in updated["slots"]), 2
    )
    issues = validate_rack_inventory(updated)
    if issues:
        raise ValueError("invalid inventory after remove_unit: " + "; ".join(issues))
    return updated


def compute_fleet_rps(
    *,
    registered_learners: int,
    simultaneous_active_fraction: float,
    turns_per_active_learner_per_min: float,
    routed_share: float,
    escalation_rate: float = 0.0,
) -> dict[str, float]:
    """Exact Prompt §6 fleet-sizing RPS formula.

    ``model_rps = simultaneous_active_learners * turns_per_active_learner_per_min / 60
                  * routed_share * (1 + escalation_rate)``
    """
    if registered_learners < 0:
        raise ValueError("registered_learners must be >= 0")
    if not (0.0 <= simultaneous_active_fraction <= 1.0):
        raise ValueError("simultaneous_active_fraction must be in [0, 1]")
    if turns_per_active_learner_per_min < 0:
        raise ValueError("turns_per_active_learner_per_min must be >= 0")
    if not (0.0 <= routed_share <= 1.0):
        raise ValueError("routed_share must be in [0, 1]")
    if escalation_rate < 0:
        raise ValueError("escalation_rate must be >= 0")

    simultaneous_active = registered_learners * simultaneous_active_fraction
    base_rps = simultaneous_active * turns_per_active_learner_per_min / 60.0 * routed_share
    escalation_rps = base_rps * escalation_rate
    total_rps = base_rps + escalation_rps
    return {
        "registeredLearners": float(registered_learners),
        "simultaneousActiveLearners": round(simultaneous_active, 4),
        "baseModelRps": round(base_rps, 6),
        "escalationRps": round(escalation_rps, 6),
        "totalModelRps": round(total_rps, 6),
    }


def summarize_capacity(
    inventory: Mapping[str, Any],
    *,
    headroom_fraction: float | None = None,
    cloud_warm_replica_policy_permitted: bool = False,
    cloud_warm_replica_proven_rps: float = 0.0,
    cloud_warm_replica_proven_rps_by_role: Mapping[str, float] | None = None,
    rollback_target_warm_rps: float = 0.0,
    cold_overflow_rps_ignored: float = 0.0,
    turns_per_active_learner_per_min: float = 1.0,
    routed_share: float = 1.0,
    escalation_rate: float = 0.15,
) -> dict[str, Any]:
    """Summarize installed/qualified capacity per model role, failover after loss
    of EITHER failure domain, headroom, rollback preservation, and cohort ceiling.

    Note: ``cold_overflow_rps_ignored`` is intentionally excluded from warm
    capacity (a cold overflow route supplies ZERO warm capacity).
    """
    _ = cold_overflow_rps_ignored  # Explicitly never added to warm capacity.
    issues = validate_rack_inventory(inventory)
    if issues:
        raise ValueError("cannot summarize invalid rack inventory: " + "; ".join(issues))

    margin = (
        float(headroom_fraction)
        if headroom_fraction is not None
        else float(inventory["provisionalServingHeadroomFraction"])
    )
    if not (0.0 < margin < 0.8):
        raise ValueError(f"headroom_fraction out of bounds: {margin}")

    slots = inventory["slots"]
    reserved_count = sum(1 for s in slots if s["state"] == "reserved")
    installed_count = sum(1 for s in slots if s["state"] in ("physically_installed", "qualified"))
    qualified_healthy = [s for s in slots if s["state"] == "qualified" and s["healthy"]]

    by_role: dict[str, int] = {r: 0 for r in UNIT_ROLES if r != "unassigned"}
    for s in qualified_healthy:
        by_role[s["role"]] = by_role.get(s["role"], 0) + 1

    # Per-model-role serving RPS (routine_tutor and deeper_teaching are distinct
    # model roles that CANNOT cover each other's single-unit or domain loss).
    per_role_capacity: dict[str, dict[str, Any]] = {}
    cloud_by_role_clean: dict[str, float] = {}
    if cloud_warm_replica_policy_permitted and cloud_warm_replica_proven_rps_by_role is not None:
        for role_name in sorted(SERVING_ROLES):
            raw_val = float(cloud_warm_replica_proven_rps_by_role.get(role_name, 0.0))
            cloud_by_role_clean[role_name] = raw_val if raw_val > 0 else 0.0

    for role_name in sorted(SERVING_ROLES):
        role_rps_list = sorted(
            float(s["measuredSuccessfulRps"])
            for s in qualified_healthy
            if s["role"] == role_name and s["measuredSuccessfulRps"] is not None
        )
        role_gross_local = sum(role_rps_list)
        # N-1 WITHIN this model role: losing the busiest unit of THIS role.
        role_n_minus_1_local = sum(role_rps_list[:-1]) if len(role_rps_list) >= 2 else 0.0
        role_cloud_warm = cloud_by_role_clean.get(role_name, 0.0)
        # Loss of local rack domain -> only cloud warm replica for this role survives.
        role_loss_local_domain = role_cloud_warm
        # Loss of cloud domain -> only local serving units for this role survive.
        role_loss_cloud_domain = role_gross_local
        role_two_domain = bool(role_rps_list) and role_cloud_warm > 0.0
        role_worst_domain_loss = (
            min(role_loss_local_domain, role_loss_cloud_domain) if role_two_domain else 0.0
        )
        role_effective_failover = (
            min(role_worst_domain_loss, max(role_n_minus_1_local, role_cloud_warm))
            if role_two_domain
            else role_n_minus_1_local
        )
        per_role_capacity[role_name] = {
            "qualifiedLocalUnits": len(role_rps_list),
            "grossLocalServingRps": round(role_gross_local, 4),
            "nMinusOneLocalServingRps": round(role_n_minus_1_local, 4),
            "policyPermittedProvenCloudWarmRps": round(role_cloud_warm, 4),
            "lossOfLocalFailureDomainRps": round(role_loss_local_domain, 4),
            "lossOfCloudFailureDomainRps": round(role_loss_cloud_domain, 4),
            "worstFailureDomainLossRps": round(role_worst_domain_loss, 4),
            "sustainableRpsAfterFailoverAndHeadroom": round(
                role_effective_failover * (1.0 - margin), 4
            ),
            "twoFailureDomainEligible": role_two_domain,
        }

    gross_local_serving_rps = sum(r["grossLocalServingRps"] for r in per_role_capacity.values())
    # Aggregate N-1 is strictly the sum of per-role N-1 (never pretending a
    # deeper_teaching unit backs up a lone routine_tutor unit or vice versa).
    n_minus_1_local_rps = sum(r["nMinusOneLocalServingRps"] for r in per_role_capacity.values())

    # Cloud warm replica counts ONLY when policy-permitted AND proven > 0 RPS.
    if cloud_warm_replica_policy_permitted and cloud_warm_replica_proven_rps_by_role is not None:
        warm_cloud_rps = sum(cloud_by_role_clean.values())
    elif cloud_warm_replica_policy_permitted and cloud_warm_replica_proven_rps > 0:
        warm_cloud_rps = float(cloud_warm_replica_proven_rps)
    else:
        warm_cloud_rps = 0.0

    has_local_serving = gross_local_serving_rps > 0.0
    failure_domains_available = (1 if has_local_serving else 0) + (1 if warm_cloud_rps > 0 else 0)

    # Loss of EITHER failure domain:
    #   - If the single local rack loses power/WAN, local serving RPS drops to 0 and
    #     ONLY warm_cloud_rps survives.
    #   - If the cloud failure domain is lost, cloud RPS drops to 0 and ONLY local
    #     serving RPS survives.
    # Never add local + cloud together as if both survive a failure-domain outage.
    loss_of_local_domain_rps = warm_cloud_rps
    loss_of_cloud_domain_rps = gross_local_serving_rps
    worst_failure_domain_loss_rps = (
        min(loss_of_local_domain_rps, loss_of_cloud_domain_rps)
        if failure_domains_available >= 2
        else 0.0
    )

    if failure_domains_available >= 2:
        if cloud_warm_replica_proven_rps_by_role is not None:
            failover_warm_rps = sum(
                r["worstFailureDomainLossRps"] for r in per_role_capacity.values()
            )
        else:
            failover_warm_rps = worst_failure_domain_loss_rps
    else:
        failover_warm_rps = n_minus_1_local_rps
    sustainable_rps_after_headroom = failover_warm_rps * (1.0 - margin)

    # Convert sustainable RPS back into maximum simultaneous active learners.
    rps_per_active_learner = (
        turns_per_active_learner_per_min / 60.0 * routed_share * (1.0 + escalation_rate)
    )
    max_simultaneous_active_learners = (
        int(sustainable_rps_after_headroom / rps_per_active_learner)
        if rps_per_active_learner > 0
        else 0
    )

    active_local_roles = [
        role_name
        for role_name, info in per_role_capacity.items()
        if info["qualifiedLocalUnits"] > 0
    ]
    all_local_roles_two_domain = bool(active_local_roles) and all(
        per_role_capacity[role_name]["twoFailureDomainEligible"]
        for role_name in active_local_roles
    )
    rollback_capacity_preserved = bool(
        by_role.get("warm_recovery", 0) >= 1 or rollback_target_warm_rps > 0
    )
    production_two_domain_eligible = (
        failure_domains_available >= 2
        and (
            all_local_roles_two_domain
            if cloud_warm_replica_proven_rps_by_role is not None
            else len(active_local_roles) == 1
        )
    )
    review_triggers: list[str] = []
    if installed_count == 0:
        review_triggers.append("zero-owned-amd-units:use-authorized-runpod-trial-route")
    elif not qualified_healthy:
        review_triggers.append("installed-amd-units-not-yet-qualified")
    if installed_count > 0 and not production_two_domain_eligible:
        review_triggers.append("single-failure-domain-or-missing-per-role-redundancy")
    if (
        cloud_warm_replica_policy_permitted
        and cloud_warm_replica_proven_rps > 0
        and cloud_warm_replica_proven_rps_by_role is None
        and len(active_local_roles) > 1
    ):
        review_triggers.append("cloud-warm-rps-must-be-proven-per-model-role")
    if installed_count > 0 and not rollback_capacity_preserved:
        review_triggers.append(
            "rollback-capacity-unpreserved:retain-warm-recovery-or-proven-rollback-target"
        )
    if installed_count > 0 and by_role.get("dedicated_training", 0) == 0:
        review_triggers.append(
            "no-local-dedicated-training-unit:schedule-separate-budgeted-training-window"
        )
    if installed_count > 0 and by_role.get("evaluation", 0) == 0:
        review_triggers.append(
            "no-local-evaluation-unit:schedule-separate-budgeted-evaluation-window"
        )

    return {
        "schema": "aivo.amd-rack-capacity-summary/1",
        "siteId": inventory["siteId"],
        "stage": inventory["stage"],
        "maxSlots": MAX_RACK_SLOTS,
        "reservedEmptySlots": reserved_count,
        "physicallyInstalledUnits": installed_count,
        "qualifiedHealthyUnits": len(qualified_healthy),
        "qualifiedByRole": by_role,
        "perRoleCapacity": per_role_capacity,
        "headroomFraction": margin,
        "grossLocalServingRps": round(gross_local_serving_rps, 4),
        "nMinusOneLocalServingRps": round(n_minus_1_local_rps, 4),
        "policyPermittedProvenCloudWarmRps": round(warm_cloud_rps, 4),
        "lossOfLocalRackDomainRps": round(loss_of_local_domain_rps, 4),
        "lossOfCloudDomainRps": round(loss_of_cloud_domain_rps, 4),
        "worstFailureDomainLossRps": round(worst_failure_domain_loss_rps, 4),
        "coldOverflowWarmRps": 0.0,
        "sustainableRpsAfterFailoverAndHeadroom": round(sustainable_rps_after_headroom, 4),
        "maxSimultaneousActiveLearners": max_simultaneous_active_learners,
        "failureDomainsAvailable": failure_domains_available,
        "productionTwoFailureDomainEligible": production_two_domain_eligible,
        "rollbackCapacityPreserved": rollback_capacity_preserved,
        "separateTrainingAndEvaluationWindows": {
            "dedicatedTrainingUnits": by_role.get("dedicated_training", 0),
            "evaluationUnits": by_role.get("evaluation", 0),
            "trainingOverlapsLiveInferenceGpu": False,
            "separateBudgetedWindowRequired": (
                by_role.get("dedicated_training", 0) == 0 or by_role.get("evaluation", 0) == 0
            ),
        },
        "actualPaidHardwareSpendUsd": inventory["paidCostsLedger"]["actualHardwareSpendUsd"],
        "actualMonthlyEnergySpendUsd": inventory["paidCostsLedger"]["actualMonthlyEnergySpendUsd"],
        "capacityReviewRequired": bool(review_triggers),
        "capacityReviewTriggers": review_triggers,
        "autoPurchaseTriggered": False,
    }


__all__ = [
    "INVENTORY_SCHEMA",
    "MAX_RACK_SLOTS",
    "RACK_PLAN_SCHEMA",
    "SERVING_ROLES",
    "SLOT_STATES",
    "UNIT_ROLES",
    "add_unit",
    "compute_fleet_rps",
    "qualify_unit",
    "remove_unit",
    "summarize_capacity",
    "validate_rack_inventory",
    "validate_rack_plan",
]
