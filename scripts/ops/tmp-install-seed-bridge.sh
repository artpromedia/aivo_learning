#!/usr/bin/env bash
# Install the GitHub->bastion Clerk seed bridge:
#  1. /root/clerk-seed-bridge.py  (stdin JSON -> kubectl exec vault-0; names-only output)
#  2. dedicated ed25519 keypair, authorized_keys FORCED-COMMAND entry
# Prints the PRIVATE key LAST (piped into gh secret set; never logged elsewhere).
set -euo pipefail

cat > /root/clerk-seed-bridge.py <<'PY'
#!/usr/bin/env python3
"""GitHub->Vault seed bridge (forced SSH command; see repo scripts/ops/clerk-seed-bridge.py).

stdin: one JSON document:
  {"mode":"check|seed","environment":"staging|production","token":"<vault token>",
   "fields":{"CLERK_SECRET_KEY":"...", ...}}
Output: field NAMES + FOUND/MISSING/WROTE only. Values never printed, never argv.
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
PY
chmod 700 /root/clerk-seed-bridge.py

KEY=/root/.ssh/github-clerk-seed
rm -f "${KEY}" "${KEY}.pub"
ssh-keygen -t ed25519 -N "" -C github-clerk-seed -f "${KEY}" -q
PUB="$(cat "${KEY}.pub")"
# Replace any previous bridge entry, then append the restricted one.
grep -v "github-clerk-seed" /root/.ssh/authorized_keys > /root/.ssh/authorized_keys.new || true
echo "command=\"/usr/bin/python3 /root/clerk-seed-bridge.py\",no-agent-forwarding,no-port-forwarding,no-pty,no-X11-forwarding,no-user-rc ${PUB}" >> /root/.ssh/authorized_keys.new
mv /root/.ssh/authorized_keys.new /root/.ssh/authorized_keys
chmod 600 /root/.ssh/authorized_keys
echo "bridge installed; authorized_keys entry added" >&2
ssh-keyscan -t ed25519 127.0.0.1 2>/dev/null | sed 's/^127.0.0.1/95.216.245.40/' >&2
cat "${KEY}"
rm -f "${KEY}" "${KEY}.pub"
