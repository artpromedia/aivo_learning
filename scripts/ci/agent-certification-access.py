#!/usr/bin/env python3
"""Open/close the staging-only SSH transport; never log the bridge response."""

import ipaddress
import http.client
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time


class AccessError(RuntimeError):
    pass


def command(args: list[str], label: str, timeout: int = 45) -> str:
    try:
        result = subprocess.run(args, capture_output=True, text=True, timeout=timeout, check=False)
    except (OSError, subprocess.TimeoutExpired) as exc:
        raise AccessError(f"{label} unavailable") from exc
    if result.returncode:
        raise AccessError(f"{label} failed; verify the pinned host, restricted key, and staging bridge")
    return result.stdout.strip()


def export(values: dict[str, str], secret_names: tuple[str, ...] = ()) -> None:
    for name, value in values.items():
        if not value or "\n" in value or "\r" in value:
            raise AccessError(f"{name} is missing or multiline")
    for name in secret_names:
        escaped = values[name].replace("%", "%25")
        print(f"::add-mask::{escaped}", flush=True)
    with open(os.environ["GITHUB_ENV"], "a", encoding="utf-8") as handle:
        for name, value in values.items():
            handle.write(f"{name}={value}\n")


def private_target(value: str, port: int) -> str:
    if value != f"127.0.0.1:{port}":
        raise AccessError("bridge target must match its fixed loopback Kubernetes forward")
    return value


def ssh_options(directory: Path) -> list[str]:
    return [
        "-i", str(directory / "key"),
        "-o", "IdentitiesOnly=yes", "-o", "BatchMode=yes",
        "-o", "ConnectTimeout=15", "-o", "StrictHostKeyChecking=yes",
        "-o", f"UserKnownHostsFile={directory / 'known_hosts'}",
        "-o", "ServerAliveInterval=30", "-o", "ServerAliveCountMax=3",
    ]


def credentials(directory: Path, host: str) -> dict:
    response = json.loads(command(
        ["ssh", *ssh_options(directory), f"aivo-certification@{host}"],
        "staging credential bridge",
    ))
    if response.get("namespace") != "aivo-staging" or response.get("expiresAt", 0) < time.time() + 3300:
        raise AccessError("bridge must return fresh, bounded staging credentials")
    return response


def close_access(directory: Path) -> None:
    parent = Path(os.environ["RUNNER_TEMP"]).resolve()
    if directory.parent.resolve() != parent or not directory.name.startswith("agent-cert-ssh-") or directory.is_symlink():
        raise AccessError("refusing cleanup outside the private runner directory")
    if not directory.exists():
        return
    control = directory / "control"
    if control.exists():
        state = json.loads((directory / "state.json").read_text())
    try:
        if control.exists():
            command(
                ["ssh", "-S", str(control), "-O", "exit", f"aivo-certification@{state['host']}"],
                "SSH tunnel shutdown",
            )
    finally:
        for name in ("key", "known_hosts", "state.json", "control"):
            (directory / name).unlink(missing_ok=True)
        directory.rmdir()


def open_access() -> None:
    host = os.environ.get("AIVO_CERTIFICATION_SSH_HOST", "")
    ipaddress.IPv4Address(host)
    key = os.environ.get("AIVO_CERTIFICATION_SSH_KEY", "").strip()
    host_key = os.environ.get("AIVO_CERTIFICATION_SSH_HOST_KEY", "").strip()
    if not key or not host_key:
        raise AccessError("restricted SSH key and pinned known-host entry are required")
    directory = Path(tempfile.mkdtemp(prefix="agent-cert-ssh-", dir=os.environ["RUNNER_TEMP"]))
    export({"CERT_SSH_STATE_DIR": str(directory)})
    (directory / "state.json").write_text(json.dumps({"host": host}))
    try:
        for name, value in (("key", key), ("known_hosts", host_key)):
            path = directory / name
            path.write_text(value + "\n")
            path.chmod(0o600)
        options = ssh_options(directory)
        target = f"aivo-certification@{host}"
        response = credentials(directory, host)
        model_target = private_target(response["modelTarget"], 39080)
        responsible_target = private_target(response["responsibleAiTarget"], 39081)
        network = os.environ["CERT_NETWORK"]
        command(["docker", "network", "create", network], "isolated certification network")
        gateway = command(
            ["docker", "network", "inspect", network, "--format", "{{(index .IPAM.Config 0).Gateway}}"],
            "certification network inspection",
        )
        if not ipaddress.IPv4Address(gateway).is_private:
            raise AccessError("Docker bridge must have a private IPv4 gateway")
        command([
            "ssh", *options, "-M", "-S", str(directory / "control"), "-f", "-N",
            "-o", "ExitOnForwardFailure=yes",
            "-L", f"{gateway}:19080:{model_target}",
            "-L", f"{gateway}:19081:{responsible_target}",
            target,
        ], "restricted SSH forwarding")
        # A listener alone does not prove that the private services are reachable.
        for port in (19080, 19081):
            command([
                "curl", "--noproxy", "*", "--fail", "--silent", "--show-error",
                "--max-time", "15", f"http://{gateway}:{port}/health",
            ], "private service health", timeout=20)
        export({
            "CERT_SSH_BIND_ADDRESS": gateway,
            "CERT_SSH_CONTROL_PATH": str(directory / "control"),
            "AIVO_MODEL_GATEWAY_URL": f"http://{gateway}:19080",
            "RESPONSIBLE_AI_SVC_URL": f"http://{gateway}:19081",
            "WORKLOAD_ASSERTION": response["workloadAssertion"],
            "INTERNAL_SERVICE_TOKEN": response["internalServiceToken"],
        }, ("WORKLOAD_ASSERTION", "INTERNAL_SERVICE_TOKEN"))
    except (AccessError, ValueError, KeyError, TypeError):
        close_access(directory)
        raise


def refresh_access() -> None:
    directory = Path(os.environ["CERT_SSH_STATE_DIR"])
    state = json.loads((directory / "state.json").read_text())
    response = credentials(directory, state["host"])
    if response["internalServiceToken"] != os.environ["INTERNAL_SERVICE_TOKEN"]:
        raise AccessError("responsible-AI credential rotated during certification; restart the run")
    path = Path(os.environ["CERT_WORKLOAD_TOKEN_FILE"])
    if (
        path.name != "token" or path.is_symlink()
        or path.parent.parent.resolve() != Path(os.environ["RUNNER_TEMP"]).resolve()
        or not path.parent.name.startswith("agent-eval-workload.")
    ):
        raise AccessError("workload assertion file is outside the private runner directory")
    value = response["workloadAssertion"]
    if not value or "\n" in value or "\r" in value:
        raise AccessError("workload assertion is missing or multiline")
    print(f"::add-mask::{value.replace('%', '%25')}", flush=True)
    # Keep the inode: the image's read-only file bind must see the refresh.
    path.chmod(0o600)
    try:
        path.write_text(value)
    finally:
        path.chmod(0o444)

def probe_request(gateway: str, path: str, token: str = "", method: str = "POST") -> tuple[int, dict]:
    connection = http.client.HTTPConnection(gateway, 19080, timeout=15)
    try:
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = f"Bearer {token}"
        connection.request(method, path, body=b"{}" if method == "POST" else None, headers=headers)
        response = connection.getresponse()
        return response.status, json.loads(response.read(4096))
    except (OSError, http.client.HTTPException, ValueError) as exc:
        raise AccessError("gateway credential probe failed; response content withheld") from exc
    finally:
        connection.close()


def probe_access() -> None:
    gateway = os.environ["CERT_SSH_BIND_ADDRESS"]
    if not ipaddress.IPv4Address(gateway).is_private:
        raise AccessError("credential probe requires the private SSH bridge")
    if os.environ["AIVO_MODEL_GATEWAY_URL"] != f"http://{gateway}:19080":
        raise AccessError("credential probe endpoint does not match the private SSH bridge")
    token_file = os.environ.get("CERT_WORKLOAD_TOKEN_FILE")
    token = Path(token_file).read_text().strip() if token_file else os.environ["WORKLOAD_ASSERTION"]
    if not token:
        raise AccessError("credential probe requires a workload assertion")
    # Unknown IDs fail after auth and before registry lookup, admission, or runtime access.
    model = "credential-probe-not-a-model"
    path = f"/api/model-serving/v1/{model}/invoke"
    status, body = probe_request(gateway, path, token)
    if status != 404 or body.get("detail") != f"unknown model id: {model}":
        raise AccessError(f"invoke identity was not verified by the no-inference probe (HTTP {status})")
    status, _ = probe_request(gateway, path)
    if status != 401:
        raise AccessError("gateway did not reject an unauthenticated invoke request")
    status, _ = probe_request(gateway, "/api/model-serving/deployments", token, "GET")
    if status != 403:
        raise AccessError("invoke-only identity unexpectedly passed the read-scope boundary")
    print(json.dumps({
        "invokeAuthentication": "passed",
        "unauthenticatedInvoke": "denied",
        "readScope": "denied",
        "modelInference": "not-attempted",
    }))


def main() -> int:
    try:
        if sys.argv[1:] == ["--close"]:
            value = os.environ.get("CERT_SSH_STATE_DIR")
            if value:
                close_access(Path(value))
        elif sys.argv[1:] == ["--refresh"]:
            refresh_access()
        elif sys.argv[1:] == ["--probe"]:
            probe_access()
        elif not sys.argv[1:]:
            open_access()
        else:
            raise AccessError("only --close, --refresh, or --probe is accepted")
    except (AccessError, ValueError, KeyError, TypeError, OSError) as exc:
        detail = str(exc) if isinstance(exc, AccessError) else type(exc).__name__
        print(f"::error::Private certification access failed: {detail}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
