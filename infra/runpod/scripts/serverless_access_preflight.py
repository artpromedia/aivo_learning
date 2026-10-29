#!/usr/bin/env python3
"""Read Serverless inventory and volume metadata without starting workers."""

from __future__ import annotations

import argparse
import json
import os
import re
from datetime import UTC, datetime
from http.client import HTTPException
from pathlib import Path
from typing import Any
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, Request, build_opener

API_BASE = "https://rest.runpod.io/v1"
KEY_ENV = "AIVO_RUNPOD_API_KEY"
MAX_RESPONSE_BYTES = 4 * 1024 * 1024


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _read(path: str, key: str) -> Any:
    request = Request(  # noqa: S310 - fixed HTTPS origin; redirects are refused
        API_BASE + path,
        headers={
            "Authorization": f"Bearer {key}",
            "Accept": "application/json",
            "User-Agent": "aivo-runpod-serverless-preflight/1",
        },
        method="GET",
    )
    with build_opener(_NoRedirect()).open(request, timeout=20) as response:
        if response.status != 200:
            raise ValueError("unexpected-response-status")
        body = response.read(MAX_RESPONSE_BYTES + 1)
    if len(body) > MAX_RESPONSE_BYTES:
        raise ValueError("response-too-large")
    return json.loads(body)


def check_access(key: str, volume_id: str, data_center: str) -> dict[str, Any]:
    report: dict[str, Any] = {
        "kind": "aivo.runpod-serverless-access-preflight/1",
        "checkedAt": datetime.now(UTC).isoformat(),
        "apiBase": API_BASE,
        "status": "BLOCKED_REAL_ENV",
        "resourceMutations": False,
        "qualificationMeasured": False,
        "writePermissionsVerified": False,
        "cacheBytesVerified": False,
        "shutdownVerified": False,
        "checks": {},
        "issues": [],
    }
    if not re.fullmatch(r"[a-z0-9-]{1,64}", volume_id):
        report["issues"].append("invalid-volume-id")
    if not re.fullmatch(r"[A-Z0-9]+(?:-[A-Z0-9]+)+", data_center):
        report["issues"].append("invalid-data-center")
    if not key.strip() or any(c.isspace() for c in key):
        report["issues"].append("missing-or-invalid-provider-key")
    if report["issues"]:
        return report

    for name, path in (
        ("endpoints.read", "/endpoints"),
        ("snapshot-volume.read", f"/networkvolumes/{volume_id}"),
    ):
        try:
            value = _read(path, key)
        except HTTPError as exc:
            # Never include provider bodies, headers, or exception messages.
            report["checks"][name] = {"status": "unavailable", "httpStatus": exc.code}
            exc.close()
            report["issues"].append(f"{name}:unavailable")
            continue
        except (OSError, HTTPException, ValueError) as exc:
            report["checks"][name] = {
                "status": "unavailable",
                "errorType": type(exc).__name__,
            }
            report["issues"].append(f"{name}:unavailable")
            continue
        if name == "endpoints.read":
            valid = isinstance(value, list) and all(
                isinstance(item, dict)
                and isinstance(item.get("id"), str)
                and re.fullmatch(r"[a-zA-Z0-9-]{1,64}", item["id"])
                for item in value
            )
            if valid:
                report["checks"][name] = {"status": "ok", "count": len(value)}
        else:
            valid = (
                isinstance(value, dict)
                and value.get("id") == volume_id
                and value.get("dataCenterId") == data_center
                and type(value.get("size")) is int
                and value["size"] > 0
            )
            if valid:
                report["checks"][name] = {
                    "status": "ok",
                    "volumeId": volume_id,
                    "dataCenterId": data_center,
                    "sizeGB": value["size"],
                }
        if not valid:
            report["checks"][name] = {"status": "invalid-or-mismatched-response"}
            report["issues"].append(f"{name}:invalid-or-mismatched-response")
    if not report["issues"]:
        report["status"] = "READ_ACCESS_VERIFIED"
    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--volume-id", required=True)
    parser.add_argument("--data-center", required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    report = check_access(os.environ.get(KEY_ENV, ""), args.volume_id, args.data_center)
    args.out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, sort_keys=True))
    return 0 if report["status"] == "READ_ACCESS_VERIFIED" else 2


if __name__ == "__main__":
    raise SystemExit(main())
