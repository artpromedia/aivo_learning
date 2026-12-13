# =============================================================================
# Cloudflare edge settings for Platform Admin (admin.aivolearning.com)
# -----------------------------------------------------------------------------
# Cloudflare is the DNS/CDN proxy for the admin host, and Cloudflare Access
# gates it at the edge. The Access application and its policies are managed
# in the Cloudflare Zero Trust dashboard (team "aivolearning"), NOT here:
# this root must never create or change Access resources, so an apply cannot
# create a duplicate application or overwrite the dashboard settings. The
# Platform Admin app verifies the Access JWT (CF_ACCESS_AUD, team domain
# aivolearning.cloudflareaccess.com) and then enforces its own sign-in, MFA,
# RBAC and same-origin checks. This root only manages the cache-bypass
# ruleset.
#
# Earlier revisions of this root also declared an Access application, group,
# policies and service token. That code is gone. If Terraform state still
# tracks any of those old resources, the next apply plans to destroy them, and
# only them (see README.md). The dashboard application was never created by
# Terraform, so it is not in state unless someone imported it; review the
# plan before applying.
#
# IMPORTANT: admin.aivolearning.com ALREADY EXISTS in Cloudflare. This config
# does NOT create the DNS record or replace the zone. Run `terraform plan`
# first and review the diff so nothing existing is recreated.
# =============================================================================

terraform {
  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.40"
    }
  }
}

# --- Cache rule: never cache authenticated control-plane responses (§15) -----
# Ruleset disables caching for the admin host; only immutable static assets may
# be cached (handled by the app's asset hashing + a narrower rule if desired).
resource "cloudflare_ruleset" "platform_admin_cache_bypass" {
  zone_id = var.cloudflare_zone_id
  name    = "platform-admin-cache-bypass"
  kind    = "zone"
  phase   = "http_request_cache_settings"

  rules {
    action      = "set_cache_settings"
    description = "Bypass cache for admin.aivolearning.com (authenticated control plane)"
    expression  = "(http.host eq \"admin.aivolearning.com\" and not starts_with(http.request.uri.path, \"/_next/static/\"))"
    enabled     = true
    action_parameters {
      cache = false
    }
  }
}
