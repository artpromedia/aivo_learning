#!/usr/bin/env python3
"""SG-0 current-facts snapshot: what is ACTUALLY authorized and bounded.

Derives ``infra/runpod/capacity/current-facts.json`` from the committed
sources alone — the governed model registry, the synthetic qualification
profiles, the capacity policy document and the signed-ceiling twins — so
the snapshot can never say more than the repository does. No provider API
is consulted and nothing is mutated: live GPU inventory, prices and volume
observations are release-target compiler inputs, not facts this file may
assert.

Usage:
    python3 infra/runpod/scripts/capacity_facts.py --write   # regenerate
    python3 infra/runpod/scripts/capacity_facts.py --check   # CI drift gate
"""

from __future__ import annotations

import json
import sys
from dataclasses import asdict
from datetime import UTC, datetime
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(REPO_ROOT / "infra" / "runpod"))

from aivo_runpod import capacity_policy  # noqa: E402

POLICY_PATH = REPO_ROOT / "infra" / "runpod" / "capacity" / "capacity-policy.v1.json"
FACTS_PATH = REPO_ROOT / "infra" / "runpod" / "capacity" / "current-facts.json"
REGISTRY_DIR = REPO_ROOT / "ml" / "model-registry"
SERVERLESS_DIR = REPO_ROOT / "infra" / "runpod" / "serverless"


def _model_facts(record: dict) -> dict:
    serving_variant = record["servingVariant"]
    variant = next(v for v in record["variants"] if v["precision"] == serving_variant)
    profile = record["servingProfile"]
    ceiling = next(
        (c for c in capacity_policy.CEILING_TWINS if c.model_id == record["modelId"]), None
    )
    return {
        "modelId": record["modelId"],
        "pool": record["pool"],
        "servingVariant": serving_variant,
        "modelRef": variant["modelRef"],
        "revision": variant["revision"],
        "pinnedManifestDigest": variant["pinnedManifestDigest"],
        "safetensorsBytes": variant["safetensorsBytes"],
        "weightsDigest": variant["weightsDigest"],
        "artifactDigest": variant["artifactDigest"],
        "contextWindow": {
            "servingMaxModelLen": record["contextWindow"]["servingMaxModelLen"],
            "maxOutputTokens": record["contextWindow"]["maxOutputTokens"],
        },
        "maxNumSeqs": profile["maxNumSeqs"],
        "maxNumBatchedTokens": profile["maxNumBatchedTokens"],
        "gpuProfiles": profile["gpuProfiles"],
        "replicas": profile["replicas"],
        "approvedDeploymentEnvironments": record["approvedDeploymentEnvironments"],
        "readinessStatus": record["readinessStatus"],
        "signedCeiling": asdict(ceiling) if ceiling else None,
    }


def build_facts() -> dict:
    policy = capacity_policy.load_policy(POLICY_PATH)
    models = {}
    for path in sorted(REGISTRY_DIR.glob("*.json")):
        if path.name == "owned-role-split.json":
            continue
        record = json.loads(path.read_text(encoding="utf-8"))
        # This snapshot describes token-serving pools. A video registry
        # entry has shot variants and its capacity comes from GPU evidence.
        if record.get("modalities") == ["video"]:
            continue
        models[record["modelId"]] = _model_facts(record)
    profiles = {}
    for path in sorted(SERVERLESS_DIR.glob("*-qualification.json")):
        profile = json.loads(path.read_text(encoding="utf-8"))
        profiles[profile["modelId"]] = profile
    return {
        "kind": capacity_policy.FACTS_KIND,
        "note": (
            "Derived from committed sources only (regenerate with "
            "infra/runpod/scripts/capacity_facts.py --write; CI checks drift with "
            "--check). Live GPU inventory, prices and storage observations are "
            "NOT facts here — they are release-target compiler inputs."
        ),
        "capacityPolicy": {
            "path": "infra/runpod/capacity/capacity-policy.v1.json",
            "policyVersion": policy["policyVersion"],
        },
        "models": models,
        "qualificationProfiles": profiles,
        "productionActivationBlockers": capacity_policy.production_activation_issues(policy),
        "pilotExceptionActivationBlockers": capacity_policy.pilot_exception_activation_issues(
            policy, now=datetime.now(UTC), root=REPO_ROOT
        ),
    }


def main(argv: list[str]) -> int:
    if argv not in (["--write"], ["--check"]):
        print(__doc__, file=sys.stderr)
        return 2
    rendered = json.dumps(build_facts(), indent=2, sort_keys=True) + "\n"
    if argv == ["--write"]:
        FACTS_PATH.write_text(rendered, encoding="utf-8")
        print(f"wrote {FACTS_PATH.relative_to(REPO_ROOT)}")
        return 0
    committed = FACTS_PATH.read_text(encoding="utf-8") if FACTS_PATH.is_file() else ""
    if committed != rendered:
        print("current-facts.json is stale: regenerate with --write", file=sys.stderr)
        return 1
    print("current-facts.json matches its sources")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
