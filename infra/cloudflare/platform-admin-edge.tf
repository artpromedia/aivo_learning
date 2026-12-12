# =============================================================================
# Cloudflare edge settings for Platform Admin (admin.aivolearning.com)
# -----------------------------------------------------------------------------
# Cloudflare is the DNS/CDN proxy for the admin host. Sign-in is not enforced
# at the edge: Okta workforce SSO (OIDC with PKCE, phishing-resistant ACR) in
# the Platform Admin app is the only sign-in gate. The app also enforces the
# host allowlist, an isolated audience-pinned session, RBAC, MFA/step-up and
# same-origin checks. This root only manages the cache-bypass ruleset.
#
# Earlier revisions of this root also managed a Cloudflare Access application,
# group, policies and service token. They were removed from code; the next
# apply destroys those resources if they are still in state (see README.md).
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
