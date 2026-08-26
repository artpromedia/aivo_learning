#!/usr/bin/env bash
set -uo pipefail
kubectl -n aivo-prod exec deploy/identity-svc -- sh -c '
if [ -f dist/scripts/clerk-migrate.js ]; then
  node dist/scripts/clerk-migrate.js --user=3977dafd-8150-476e-97ce-32c02bbaedb2 --adopt-clerk-user=user_3ICg9dhfZXfTu9lGK0zXl0LerbZ --privileged-evidence=OPS-2026-08-21-clerk-exchange-incident --out=/tmp/adoption-report
else
  echo "dist/scripts missing; listing dist:"; ls dist; ls dist/scripts 2>/dev/null
fi'
