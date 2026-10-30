#!/usr/bin/env python3
"""Staging-only forced SSH command. Its credential response must never be logged.

The dedicated subject receives only invoke + synthetic internal-eval audiences;
the staging trust document must grant those same two scopes.
"""

import base64
import ipaddress
import json
import subprocess
import sys
import time

NAMESPACE = "aivo-staging"
SERVICE_ACCOUNT = "agent-certification"
AUDIENCES = ("model-serving:invoke", "model-serving:internal-eval")
FORWARD_TARGETS = {
    "model-serving-svc": "127.0.0.1:39080",
    "responsible-ai-svc": "127.0.0.1:39081",
}


class BridgeError(RuntimeError):
    pass


def kubectl(*args: str) -> str:
    try:
        result = subprocess.run(  # noqa: S603 — fixed kubectl path; arguments are bridge-owned constants
            ["/usr/local/bin/kubectl", "-n", NAMESPACE, *args],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise BridgeError("cluster command unavailable") from exc
    if result.returncode:
        raise BridgeError("cluster command failed")
    return result.stdout.strip()


def target(service: str) -> str:
    obj = json.loads(kubectl("get", "service", service, "-o", "json"))
    address = ipaddress.ip_address(obj["spec"]["clusterIP"])
    ports = obj["spec"]["ports"]
    if not address.is_private or not any(p["port"] == 3000 for p in ports):
        raise BridgeError("expected private service on port 3000")
    return FORWARD_TARGETS[service]


def issue_credentials() -> dict:
    model_target = target("model-serving-svc")
    responsible_ai_target = target("responsible-ai-svc")
    token = kubectl(
        "create",
        "token",
        SERVICE_ACCOUNT,
        *(f"--audience={audience}" for audience in AUDIENCES),
        "--duration=3600s",
    )
    parts = token.split(".")
    if len(parts) != 3:
        raise BridgeError("TokenRequest returned a malformed assertion")
    claims = json.loads(base64.urlsafe_b64decode(parts[1] + "=" * (-len(parts[1]) % 4)))
    now = time.time()
    if (
        claims.get("sub") != f"system:serviceaccount:{NAMESPACE}:{SERVICE_ACCOUNT}"
        or not isinstance(claims.get("aud"), list)
        or len(claims["aud"]) != len(AUDIENCES)
        or set(claims["aud"]) != set(AUDIENCES)
        or not now + 300 < claims.get("exp", 0) <= now + 3660
    ):
        raise BridgeError("TokenRequest returned unexpected subject, audience, or lifetime")
    obj = json.loads(kubectl("get", "secret", "aivo-common-env", "-o", "json"))
    encoded = obj.get("data", {}).get("INTERNAL_SERVICE_TOKEN", "")
    service_token = base64.b64decode(encoded, validate=True).decode("utf-8").strip()
    if len(service_token) < 32 or "\n" in service_token or "\r" in service_token:
        raise BridgeError("staging responsible-AI credential is missing or malformed")
    return {
        "namespace": NAMESPACE,
        "modelTarget": model_target,
        "responsibleAiTarget": responsible_ai_target,
        "workloadAssertion": token,
        "internalServiceToken": service_token,
        "expiresAt": claims["exp"],
    }


def main() -> int:
    if len(sys.argv) != 1:
        print("BRIDGE-ERROR: arguments are not accepted", file=sys.stderr)
        return 1
    try:
        response = issue_credentials()
    except (BridgeError, ValueError, KeyError, TypeError) as exc:
        # Parsing/backend errors must not echo provider output or credential data.
        detail = str(exc) if isinstance(exc, BridgeError) else type(exc).__name__
        print(f"BRIDGE-ERROR: {detail}; staging credentials unavailable", file=sys.stderr)
        return 1
    json.dump(response, sys.stdout)
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
