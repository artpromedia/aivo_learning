#!/usr/bin/env python3
"""Read-only provider authentication check, never GPU qualification evidence."""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from aivo_runpod.client import RunPodUnavailable
from aivo_runpod.restv2 import RunPodRestV2Client

API_BASE = "https://api.runpod.io/v2"
KEY_ENV = "AIVO_RUNPOD_API_KEY"


def check_access(client: RunPodRestV2Client, volume_id: str) -> dict[str, Any]:
    report: dict[str, Any] = {
        "kind": "aivo.runpod-access-preflight/1",
        "checkedAt": datetime.now(UTC).isoformat(),
        "status": "BLOCKED_REAL_ENV",
        "resourceMutations": False,
        "qualificationMeasured": False,
        "writePermissionsVerified": False,
        "checks": {},
        "issues": [],
    }
    if not re.fullmatch(r"[a-z0-9-]{1,64}", volume_id):
        report["issues"].append("invalid-volume-id")
        return report
    for name, read in (
        ("pods.read", client.list_pods),
        ("snapshot-volume.read", lambda: client.get_network_volume(volume_id)),
    ):
        try:
            result = read()
        except RunPodUnavailable as exc:
            # Provider bodies and exception messages may echo request material.
            report["checks"][name] = {
                "status": "unavailable",
                "errorType": type(exc).__name__,
            }
            status = getattr(exc, "status", None)
            if isinstance(status, int):
                report["checks"][name]["httpStatus"] = status
            report["issues"].append(f"{name}:unavailable")
            continue
        if name == "pods.read":
            if not isinstance(result, list) or any(
                not isinstance(pod, dict) or not pod.get("id") for pod in result
            ):
                report["issues"].append("pods.read:invalid-response")
                report["checks"][name] = {"status": "invalid-response"}
            else:
                report["checks"][name] = {"status": "ok", "count": len(result)}
        elif not isinstance(result, dict) or result.get("id") != volume_id:
            report["issues"].append("snapshot-volume.read:missing-or-mismatched")
            report["checks"][name] = {"status": "missing-or-mismatched"}
        else:
            report["checks"][name] = {"status": "ok", "volumeId": volume_id}
    if not report["issues"]:
        report["status"] = "READ_ACCESS_VERIFIED"
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--volume-id", required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    client = RunPodRestV2Client(
        base_url=API_BASE,
        environ={KEY_ENV: os.environ.get(KEY_ENV, "")},
        timeout=20,
    )
    report = check_access(client, args.volume_id)
    args.out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, sort_keys=True))
    return 0 if report["status"] == "READ_ACCESS_VERIFIED" else 2


if __name__ == "__main__":
    raise SystemExit(main())
