#!/usr/bin/env python3
"""Fail-closed validator for Model-Stack 2026-11 RunPod trial manifests.

Validates every pod manifest in ``infra/runpod/model-stack-2026-11/`` through the
canonical ``aivo_runpod.sync.load_config_file`` + ``DeploymentLifecycle.render_spec``
engine, verifies 2 distinct failure domains per serving pool, verifies security
posture (no public ports, read-only inference weights, egress disabled, separate
training principal & spend controls), and proves that ``validate_for_execute()``
fails closed while weight/volume digests remain unpinned.
"""

from __future__ import annotations

import argparse
import json
import sys
import tempfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[3]
RUNPOD_ROOT = REPO_ROOT / "infra" / "runpod"
ML_SRC = REPO_ROOT / "ml" / "src"
for p in (str(RUNPOD_ROOT), str(ML_SRC)):
    if p not in sys.path:
        sys.path.insert(0, p)

from aivo_runpod.client import FakeRunPodClient  # noqa: E402
from aivo_runpod.lifecycle import DeploymentLifecycle  # noqa: E402
from aivo_runpod.sync import (  # noqa: E402
    UNPINNED_TEMPLATE_ISSUE_PREFIXES,
    desired_state,
    load_config_file,
)

DEFAULT_DIR = RUNPOD_ROOT / "model-stack-2026-11"

_EXPECTED_UNPINNED_EXECUTE_PREFIXES: tuple[str, ...] = (
    *UNPINNED_TEMPLATE_ISSUE_PREFIXES,
    "execute-refused:model-snapshot-digest-null",
    "execute-refused:snapshot-object-key-missing",
    "execute-refused:storage-binding-resource-not-pinned",
)


def validate_runpod_model_stack(
    directory: Path = DEFAULT_DIR,
    *,
    require_executable_pins: bool = False,
) -> dict[str, Any]:
    plan_path = directory / "trial-plan.json"
    issues: list[str] = []
    if not plan_path.is_file():
        return {"valid": False, "issues": [f"missing:{plan_path}"]}

    plan = json.loads(plan_path.read_text(encoding="utf-8"))
    if plan.get("schema") != "aivo.runpod-trial-plan/1":
        issues.append(f"unexpected-trial-plan-schema:{plan.get('schema')!r}")
    if plan.get("ownedAmdUnitsRequired") != 0:
        issues.append("runpod-trial-must-require-0-owned-amd-units")
    if plan.get("cohortControls", {}).get("maxDistinctExposedStudents") != 5000:
        issues.append("runpod-pilot-must-cap-maxDistinctExposedStudents-at-5000")
    if plan.get("cohortControls", {}).get("withdrawalReopensSlot") is not False:
        issues.append("withdrawal-must-never-reopen-slot-past-cap")

    pod_files = sorted(p for p in directory.glob("*.json") if p.name != "trial-plan.json")
    lifecycle = DeploymentLifecycle(FakeRunPodClient(), Path(tempfile.gettempdir()))
    rendered_summary: list[dict[str, Any]] = []
    pool_dcs: dict[str, set[str]] = {}
    pool_replicas: dict[str, int] = {}

    for path in pod_files:
        cfg = load_config_file(path)
        structural = [
            i
            for i in cfg.validate()
            if require_executable_pins or not i.startswith(UNPINNED_TEMPLATE_ISSUE_PREFIXES)
        ]
        if structural:
            issues.extend(f"{path.name}:structural:{i}" for i in structural)

        execute_issues = cfg.validate_for_execute()
        if require_executable_pins:
            if execute_issues:
                issues.extend(f"{path.name}:execute:{i}" for i in execute_issues)
        else:
            # In unacquired repo templates, execute validation MUST fail closed
            # solely on unpinned snapshot/storage resource IDs — never silently pass!
            if not execute_issues:
                issues.append(f"{path.name}:expected-unpinned-template-to-block-execute")
            unexpected = [
                e for e in execute_issues if not e.startswith(_EXPECTED_UNPINNED_EXECUTE_PREFIXES)
            ]
            if unexpected:
                issues.extend(f"{path.name}:unexpected-execute-issue:{u}" for u in unexpected)

        desired = desired_state(cfg, lifecycle)
        role_alias = cfg.env.get("AIVO_MODEL_ROLE_ALIAS", "")
        if cfg.workload == "inference" and cfg.env.get("AIVO_EVAL_ONLY") != "1":
            pool_dcs.setdefault(role_alias, set()).update(cfg.data_center_ids)
            pool_replicas[role_alias] = pool_replicas.get(role_alias, 0) + 1
            if cfg.env.get("AIVO_DEFAULT_THINKING_MODE") != "non_thinking":
                issues.append(f"{path.name}:omniedu-serving-must-default-non_thinking")
            if cfg.ports:
                issues.append(f"{path.name}:public-ports-forbidden")
            if not cfg.volume_read_only:
                issues.append(f"{path.name}:inference-volume-must-be-read-only")
        elif cfg.workload == "training":
            if cfg.spend_controls is None or not cfg.spend_controls.hard_stop_at_ceiling:
                issues.append(f"{path.name}:training-pod-missing-hard-spend-stop")
            if cfg.principal != "aivo-model-training-rw":
                issues.append(f"{path.name}:training-pod-wrong-principal:{cfg.principal}")
            if cfg.env.get("AIVO_SEPARATE_COMPUTE_FROM_SERVING") != "1":
                issues.append(f"{path.name}:training-pod-must-declare-separate-compute")

        rendered_summary.append(
            {
                "file": path.name,
                "name": cfg.name,
                "workload": cfg.workload,
                "gpuProfile": cfg.gpu_profile,
                "dataCenterIds": list(cfg.data_center_ids),
                "roleAlias": role_alias or None,
                "evalOnly": cfg.env.get("AIVO_EVAL_ONLY") == "1",
                "principal": cfg.principal,
                "configDigest": desired["configDigest"],
                "renderedSpecDigest": desired["renderedSpecDigest"],
                "executeBlockedCount": len(execute_issues),
            }
        )

    for required_role in ("omniedu-9b-routine-tutor", "omniedu-27b-deeper-teaching"):
        if pool_replicas.get(required_role, 0) < 2:
            issues.append(f"serving-pool-fewer-than-2-replicas:{required_role}")
        if len(pool_dcs.get(required_role, set())) < 2:
            issues.append(f"serving-pool-fewer-than-2-failure-domains:{required_role}")

    return {
        "schema": "aivo.runpod-model-stack-validation/1",
        "directory": str(directory),
        "podManifestCount": len(rendered_summary),
        "valid": not issues,
        "pods": rendered_summary,
        "issues": issues,
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--dir", default=str(DEFAULT_DIR))
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--require-executable-pins", action="store_true")
    args = ap.parse_args(argv)
    report = validate_runpod_model_stack(
        Path(args.dir), require_executable_pins=args.require_executable_pins
    )
    print(json.dumps(report, indent=2))
    return 0 if report["valid"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
