#!/usr/bin/env bash
# =============================================================================
# infra/cloudflare/apply.sh: operator wrapper to apply the Platform Admin
# Cloudflare edge IaC (cache-bypass ruleset, §15). Requires Cloudflare
# credentials; this is an operator-run step (it mutates the live Cloudflare
# zone), not a CI default.
#
# The Cloudflare Access application for admin.aivolearning.com is managed in
# the Zero Trust dashboard (team "aivolearning"), not by this root.
#
# Required env:
#   CLOUDFLARE_API_TOKEN: Zone edit scope (plus Access edit scope only if the
#                         plan shows stale Access resources still in state that
#                         must be destroyed; see README.md)
#   TF_VAR_cloudflare_account_id, TF_VAR_cloudflare_zone_id
#
# Usage:  infra/cloudflare/apply.sh plan   # review (default)
#         infra/cloudflare/apply.sh apply  # apply after reviewing the plan
# =============================================================================
set -euo pipefail
cd "$(dirname "$0")"
ACTION="${1:-plan}"

: "${CLOUDFLARE_API_TOKEN:?set CLOUDFLARE_API_TOKEN}"
: "${TF_VAR_cloudflare_account_id:?set TF_VAR_cloudflare_account_id}"
: "${TF_VAR_cloudflare_zone_id:?set TF_VAR_cloudflare_zone_id}"

command -v terraform >/dev/null || { echo "terraform not installed"; exit 1; }

terraform init -input=false
terraform fmt -check
terraform validate

case "$ACTION" in
  plan)
    terraform plan -input=false -out tfplan
    echo
    echo "Review the plan above. NOTHING under the existing zone/DNS should be"
    echo "destroyed or recreated, and nothing should be created under"
    echo "cloudflare_zero_trust_access_* (the Access app is dashboard-managed)."
    echo "This root has no remote backend: the plan uses the local terraform.tfstate"
    echo "in this directory, if any. A destroy of cloudflare_zero_trust_access_* is"
    echo "only expected if that local state came from an apply of an earlier"
    echo "revision of this root. Compare each application id in the plan with the"
    echo "dashboard app; if one matches, run 'terraform state rm <address>' for it"
    echo "instead of letting apply destroy it. Access resources an earlier CI apply"
    echo "created are in no state: find and delete them in the dashboard"
    echo "(README.md, 'Stale Access resources from earlier revisions'). Then run: $0 apply"
    ;;
  apply)
    terraform apply -input=false tfplan
    echo
    echo "NEXT (manual, §6): enable Authenticated Origin Pulls for"
    echo "admin.aivolearning.com (Cloudflare → SSL/TLS → Origin Server →"
    echo "Authenticated Origin Pulls), then run:"
    echo "  PLATFORM_HOST=admin.aivolearning.com DISTRICT_HOST=district.aivolearning.com \\"
    echo "  ORIGIN_IP=<origin-ip> scripts/verify-platform-origin-protection.sh"
    ;;
  *)
    echo "usage: $0 [plan|apply]"; exit 2;;
esac
