#!/usr/bin/env bash
# =============================================================================
# infra/cloudflare/apply.sh — operator wrapper to apply the Platform Admin
# Cloudflare Access IaC (§5/§15). Requires Cloudflare credentials; this is an
# operator-run step (it mutates the live Cloudflare zone), not a CI default.
#
# Required env:
#   CLOUDFLARE_API_TOKEN  — Access + Zone edit scope
#   TF_VAR_cloudflare_account_id, TF_VAR_cloudflare_zone_id
#   TF_VAR_idp_id + TF_VAR_platform_admin_idp_group_id, OR
#   CLOUDFLARE_PLATFORM_ADMIN_EMAILS / TF_VAR_platform_admin_emails (JSON array)
#   Optional: TF_VAR_break_glass_emails (JSON array)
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
export TF_VAR_idp_id="${TF_VAR_idp_id:-${CLOUDFLARE_ACCESS_IDP_ID:-}}"
export TF_VAR_platform_admin_idp_group_id="${TF_VAR_platform_admin_idp_group_id:-${CLOUDFLARE_PLATFORM_ADMIN_IDP_GROUP_ID:-}}"
export TF_VAR_platform_admin_emails="${TF_VAR_platform_admin_emails:-${CLOUDFLARE_PLATFORM_ADMIN_EMAILS:-[]}}"
export TF_VAR_break_glass_emails="${TF_VAR_break_glass_emails:-[]}"

command -v jq >/dev/null || { echo "jq not installed" >&2; exit 1; }
for name in TF_VAR_platform_admin_emails TF_VAR_break_glass_emails; do
  if ! jq -e 'type == "array" and all(.[]; type == "string" and test("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$"))' <<< "${!name}" >/dev/null; then
    echo "Error: ${name} must be a JSON array of non-empty email addresses." >&2
    exit 1
  fi
done
if [[ -z "${TF_VAR_idp_id//[[:space:]]/}" || -z "${TF_VAR_platform_admin_idp_group_id//[[:space:]]/}" ]] &&
  ! jq -e -s 'add | length > 0' <(printf '%s\n' "$TF_VAR_platform_admin_emails" "$TF_VAR_break_glass_emails") >/dev/null; then
  echo "Error: configure an IdP + admin group or a platform admin / break-glass email allowlist." >&2
  exit 1
fi

command -v terraform >/dev/null || { echo "terraform not installed"; exit 1; }

terraform init -input=false
terraform fmt -check
terraform validate

case "$ACTION" in
  plan)
    terraform plan -input=false -out tfplan
    echo
    echo "Review the plan above. NOTHING under the existing zone/DNS should be"
    echo "destroyed or recreated. Then run: $0 apply"
    ;;
  apply)
    terraform apply -input=false tfplan
    echo
    echo "Access AUD (set as CF_ACCESS_AUD in web-platform-admin-secrets):"
    terraform output -raw platform_admin_access_aud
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
