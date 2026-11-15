#!/usr/bin/env bash
# Root-only, staging-only provisioning. The input is a public SSH key.
set -euo pipefail

if [ "$(id -u)" -ne 0 ] || [ "$#" -ne 1 ]; then
  echo "Usage (root): install-agent-certification-access.sh PUBLIC_KEY_FILE" >&2
  exit 1
fi
public_key_file="$1"
ssh-keygen -lf "$public_key_file" >/dev/null
grep -Eq '^ssh-ed25519 [A-Za-z0-9+/=]+( .*)?$' "$public_key_file" || {
  echo "Only a plain ED25519 public key is accepted" >&2
  exit 1
}
test "$(wc -l < "$public_key_file")" -eq 1
script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if ! id aivo-certification >/dev/null 2>&1; then
  useradd --system --create-home --home-dir /var/lib/aivo-certification --shell /bin/sh aivo-certification
fi
test "$(getent passwd aivo-certification | cut -d: -f6)" = /var/lib/aivo-certification
install -o root -g root -m 0755 "$script_dir/agent-certification-bridge.py" /usr/local/sbin/aivo-certification-bridge
install -d -o root -g root -m 0755 /etc/ssh/authorized_keys
if [ -e /etc/ssh/authorized_keys/aivo-certification ]; then
  cmp -s "$public_key_file" /etc/ssh/authorized_keys/aivo-certification || {
    echo "An existing certification key differs; use a reviewed rotation, not an overwrite" >&2
    exit 1
  }
fi
install -o root -g root -m 0644 "$public_key_file" /etc/ssh/authorized_keys/aivo-certification
printf '%s\n' 'aivo-certification ALL=(root) NOPASSWD: /usr/local/sbin/aivo-certification-bridge ""' \
  > /etc/sudoers.d/aivo-certification
chmod 0440 /etc/sudoers.d/aivo-certification
visudo -cf /etc/sudoers.d/aivo-certification

kubectl -n aivo-staging get svc model-serving-svc responsible-ai-svc -o name
match_file="$(mktemp)"
trap 'rm -f -- "$match_file"' EXIT
cat > "$match_file" <<EOF
Match User aivo-certification
    AuthorizedKeysFile /etc/ssh/authorized_keys/aivo-certification
    AuthenticationMethods publickey
    PasswordAuthentication no
    KbdInteractiveAuthentication no
    AllowAgentForwarding no
    X11Forwarding no
    PermitTTY no
    PermitUserRC no
    PermitTunnel no
    AllowTcpForwarding local
    AllowStreamLocalForwarding no
    PermitOpen 127.0.0.1:39080 127.0.0.1:39081
    ForceCommand /usr/bin/sudo -n /usr/local/sbin/aivo-certification-bridge
Match all
EOF
if [ -e /etc/ssh/aivo-certification.conf ] && ! cmp -s "$match_file" /etc/ssh/aivo-certification.conf; then
  echo "Existing SSH restrictions differ; refusing to overwrite them" >&2
  exit 1
fi
install -o root -g root -m 0644 "$match_file" /etc/ssh/aivo-certification.conf
backup="/etc/ssh/sshd_config.aivo-certification.$(date +%s).bak"
cp -p /etc/ssh/sshd_config "$backup"
trap 'cp -p "$backup" /etc/ssh/sshd_config; echo "SSH provisioning failed; original main config restored" >&2' ERR
if ! grep -Fxq 'Include /etc/ssh/aivo-certification.conf' /etc/ssh/sshd_config; then
  printf '\nInclude /etc/ssh/aivo-certification.conf\n' >> /etc/ssh/sshd_config
fi
sshd -t

kubectl apply -f - <<'YAML'
apiVersion: v1
kind: ServiceAccount
metadata:
  name: agent-certification
  namespace: aivo-staging
automountServiceAccountToken: false
YAML
python3 - <<'PY'
import json, subprocess
cmd = ["kubectl", "-n", "aivo-staging"]
doc = json.loads(subprocess.check_output([*cmd, "get", "configmap", "model-serving-workload-trust", "-o", "json"]))
trust = json.loads(doc["data"]["trust.json"])
issuer = "https://kubernetes.default.svc.cluster.local"
subject = "system:serviceaccount:aivo-staging:agent-certification"
if not any(x["issuer"] == issuer for x in trust["issuers"]):
    raise SystemExit("The staging cluster issuer is not trusted")
matches = [x for x in trust["grants"] if x["issuer"] == issuer and x["subject"] == subject]
scopes = ["invoke", "internal-eval"]
# Only the earlier invoke-only grant may be upgraded; any other grant is refused.
if matches and (len(matches) != 1 or sorted(matches[0].get("scopes", [])) not in (["invoke"], sorted(scopes))):
    raise SystemExit("Existing certification grant differs; refusing privilege changes")
if not matches or sorted(matches[0]["scopes"]) != sorted(scopes):
    if matches:
        matches[0]["scopes"] = scopes
    else:
        trust["grants"].append({"issuer": issuer, "subject": subject, "scopes": scopes})
    doc["data"]["trust.json"] = json.dumps(trust, indent=2)
    subprocess.run([*cmd, "replace", "-f", "-"], input=json.dumps(doc), text=True, check=True)
print("Verified staging certification grant: invoke + internal-eval; no Kubernetes RBAC role granted")
PY
while read -r name service port; do
  cat > "/etc/systemd/system/aivo-certification-${name}.service" <<EOF
[Unit]
Description=AIVO staging certification ${name} loopback forward
After=network-online.target k3s.service
Wants=network-online.target

[Service]
Type=simple
User=root
Environment=KUBECONFIG=/etc/rancher/k3s/k3s.yaml
ExecStart=/usr/local/bin/kubectl --namespace=aivo-staging port-forward --address=127.0.0.1 service/${service} ${port}:3000
Restart=always
RestartSec=3
NoNewPrivileges=yes
PrivateTmp=yes

[Install]
WantedBy=multi-user.target
EOF
done <<'FORWARDS'
model model-serving-svc 39080
responsible-ai responsible-ai-svc 39081
FORWARDS
# kubectl port-forward binds one pod; when a staging rollout replaces it the
# process usually keeps running with a dead stream, so Restart=always never
# fires and certification fails "private service health". Probe each loopback
# forward every minute and restart only the one whose /health stops answering.
cat > /usr/local/sbin/aivo-certification-forward-watchdog <<'EOF'
#!/usr/bin/env bash
set -u
while read -r name port; do
  if ! curl --noproxy '*' --fail --silent --max-time 8 -o /dev/null "http://127.0.0.1:${port}/health"; then
    echo "forward ${name} (127.0.0.1:${port}) unhealthy; restarting"
    systemctl restart "aivo-certification-${name}.service"
  fi
done <<'FORWARDS'
model 39080
responsible-ai 39081
FORWARDS
EOF
chmod 0755 /usr/local/sbin/aivo-certification-forward-watchdog
cat > /etc/systemd/system/aivo-certification-forward-watchdog.service <<'EOF'
[Unit]
Description=Restart stale AIVO certification loopback forwards

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/aivo-certification-forward-watchdog
EOF
cat > /etc/systemd/system/aivo-certification-forward-watchdog.timer <<'EOF'
[Unit]
Description=Probe AIVO certification loopback forwards every minute

[Timer]
OnBootSec=2min
OnUnitActiveSec=1min
AccuracySec=10s

[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now aivo-certification-model.service aivo-certification-responsible-ai.service
systemctl enable --now aivo-certification-forward-watchdog.timer
systemctl reload ssh
trap - ERR
echo "Restricted staging SSH access installed; independently verify forced-command and forwarding limits."
