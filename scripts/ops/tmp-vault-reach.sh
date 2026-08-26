#!/usr/bin/env bash
# Can a pod in aivo-prod reach vault-active.vault:8200? (netpol check)
set -uo pipefail
kubectl -n aivo-prod run vault-reach-probe --rm -i --restart=Never --image=curlimages/curl:8.10.1 -q -- \
  sh -c 'curl -sk -m 6 -o /dev/null -w "vault health HTTP %{http_code}\n" "https://vault-active.vault.svc.cluster.local:8200/v1/sys/health?standbyok=true&sealedcode=200" || echo "UNREACHABLE"'
