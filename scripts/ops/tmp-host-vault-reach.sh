#!/usr/bin/env bash
# Can the bastion HOST reach vault-active's ClusterIP directly? (k3s host routing)
set -uo pipefail
IP="$(kubectl -n vault get svc vault-active -o jsonpath='{.spec.clusterIP}')"
echo "vault-active ClusterIP: ${IP}"
curl -sk -m 6 -o /dev/null -w "host->ClusterIP health: HTTP %{http_code}\n" "https://${IP}:8200/v1/sys/health?standbyok=true&sealedcode=200" || echo "UNREACHABLE from host"
