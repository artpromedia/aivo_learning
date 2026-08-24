#!/usr/bin/env python3
"""GitHub->Vault seed bridge — the ONLY thing the CLERK_SEED_SSH_KEY can run.

Vault is ClusterIP-only AND netpol-isolated (probed 2026-08-24: unreachable
from workload namespaces and from the node host; kubectl port-forward from a
GitHub runner hangs in the API server's stream upgrade). The one proven
channel is the bastion's kubectl exec into vault-0 — this bridge wraps exactly
that, installed at /root/clerk-seed-bridge.py behind a forced-command
authorized_keys entry (no-pty, no-port-forwarding, no-agent-forwarding), so
the runner-held key cannot open a shell or reach anything else.

stdin: one JSON document:
  {"mode":"check|seed","environment":"staging|production","token":"<vault token>",
   "fields":{"CLERK_SECRET_KEY":"...", ...}}
Output: field NAMES + FOUND/MISSING/WROTE only. Values are never printed and
never appear in argv (kv patch reads them from stdin inside the pod). The
token is scoped by Vault policy (github-clerk-seed-prod) to the environment's
secret prefix — the bridge cannot escalate past it.

Deploying a new version: copy this file to /root/clerk-seed-bridge.py on the
bastion (the authorized_keys forced command points there).
"""
import json
import subprocess
import sys

ALLOWED = {
    "CLERK_SECRET_KEY",
    "CLERK_JWT_KEY",
    "CLERK_WEBHOOK_SIGNING_SECRET",
    "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
    "CLERK_ISSUER",
    "CLERK_METHOD_CAPABILITIES",
}


def fail(msg: str) -> None:
    print(f"BRIDGE-ERROR: {msg}", file=sys.stderr)
    sys.exit(1)


try:
    req = json.load(sys.stdin)
except Exception:
    fail("stdin is not a single JSON document")

mode = req.get("mode")
env = req.get("environment")
token = req.get("token") or ""
fields = req.get("fields") or {}
if mode not in ("check", "seed"):
    fail("mode must be check|seed")
if env not in ("staging", "production"):
    fail("environment must be staging|production")
if not token:
    fail("token missing")
if not isinstance(fields, dict) or not set(fields) <= ALLOWED:
    fail("fields must be a subset of the Clerk identity fields")
prefix = "aivo-staging" if env == "staging" else "aivo-prod"
doc = f"secret/{prefix}/identity"


def vault(args: str, extra_stdin: str = "") -> subprocess.CompletedProcess:
    # First stdin line is consumed as the token inside the pod; the remainder
    # streams into vault(1) itself (kv patch FIELD=- reads the value there).
    shell = (
        "read -r VAULT_TOKEN; export VAULT_TOKEN VAULT_SKIP_VERIFY=1; "
        f"exec vault {args}"
    )
    return subprocess.run(
        ["kubectl", "-n", "vault", "exec", "-i", "vault-0", "--", "sh", "-c", shell],
        input=token + "\n" + extra_stdin,
        capture_output=True,
        text=True,
        timeout=60,
    )


rc = 0
if mode == "check":
    for name in sorted(ALLOWED):
        r = vault(f"kv get -field={name} {doc}")
        status = "FOUND" if r.returncode == 0 and r.stdout.strip() else "MISSING"
        if status == "MISSING":
            rc = 1
        print(f"{name}: {status}")
else:
    if not fields:
        fail("seed mode requires fields")
    for name in sorted(fields):
        value = fields[name]
        if not isinstance(value, str) or not value.strip():
            print(f"{name}: SKIPPED-EMPTY")
            continue
        r = vault(f"kv patch {doc} {name}=-", extra_stdin=value)
        if r.returncode != 0:
            print(f"{name}: WRITE-FAILED", file=sys.stderr)
            rc = 1
        else:
            print(f"{name}: WROTE")
sys.exit(rc)
