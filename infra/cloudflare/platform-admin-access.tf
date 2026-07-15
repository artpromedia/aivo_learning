# =============================================================================
# Cloudflare Access — Platform Admin control plane (admin.aivolearning.com)
# -----------------------------------------------------------------------------
# Infrastructure-as-code for the edge identity layer in the security chain
#   Cloudflare Access → Platform Admin auth → MFA/step-up → app RBAC →
#   resource policy → backend authz → audit  (docs/admin/platform-admin-separation.md §5)
#
# IMPORTANT: admin.aivolearning.com ALREADY EXISTS in Cloudflare. This config
# attaches an Access application + policies to the EXISTING hostname and zone.
# It does NOT create the DNS record or replace the zone. Import the existing
# zone/record before apply (see infra/cloudflare/README.md) and run
# `terraform plan` first — review the diff so nothing existing is recreated.
# =============================================================================

terraform {
  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 4.40"
    }
  }
}

# --- Access group: who is an authorized internal operator --------------------
# Membership is the explicit allowlist (§5 "membership in an explicit Platform
# Admin or internal operations group"). Prefer an IdP group claim over a raw
# email list so revocation is driven by the IdP.
resource "cloudflare_zero_trust_access_group" "platform_admins" {
  account_id = var.cloudflare_account_id
  name       = "AIVO Platform Admins"

  include {
    # Primary: an IdP group claim. Provider v4 names this block "azure"
    # (Azure-AD-style group object IDs, a list) regardless of IdP branding.
    azure {
      id                   = [var.platform_admin_idp_group_id]
      identity_provider_id = var.idp_id
    }
  }

  # Optional break-glass: explicit emails (keep short; audited).
  dynamic "include" {
    for_each = length(var.break_glass_emails) > 0 ? [1] : []
    content {
      email = var.break_glass_emails
    }
  }
}

# --- Access application: the protected hostname ------------------------------
resource "cloudflare_zero_trust_access_application" "platform_admin" {
  account_id                = var.cloudflare_account_id
  name                      = "AIVO Platform Admin"
  domain                    = "admin.aivolearning.com"
  type                      = "self_hosted"
  session_duration          = "30m" # short-lived, appropriate to admin risk (§5)
  app_launcher_visible      = false # not discoverable in the Access launcher (§16)
  auto_redirect_to_identity = true
  # Only the approved IdP(s).
  allowed_idps = [var.idp_id]

  # Cookie/security posture at the edge.
  http_only_cookie_attribute = true
  same_site_cookie_attribute = "strict"
  enable_binding_cookie      = true
}

# --- Allow policy (default deny is implicit) --------------------------------
# Requires: approved IdP + membership in the platform-admins group + MFA at the
# Access layer. Everything not matched is denied (Cloudflare Access is default-deny).
resource "cloudflare_zero_trust_access_policy" "allow_platform_admins" {
  account_id     = var.cloudflare_account_id
  application_id = cloudflare_zero_trust_access_application.platform_admin.id
  name           = "Allow AIVO Platform Admins (MFA required)"
  precedence     = 1
  decision       = "allow"

  include {
    group = [cloudflare_zero_trust_access_group.platform_admins.id]
  }

  # Step-up at the edge: require a second factor on the Access session.
  require {
    auth_method = "mfa"
  }

  # Optional device-posture / geo gates where security approves (§5).
  dynamic "require" {
    for_each = var.require_device_posture ? [1] : []
    content {
      device_posture = var.device_posture_rule_ids
    }
  }

  dynamic "require" {
    for_each = length(var.allowed_country_codes) > 0 ? [1] : []
    content {
      geo = var.allowed_country_codes
    }
  }
}

# Explicit deny fallthrough (belt-and-suspenders; Access is already default-deny).
resource "cloudflare_zero_trust_access_policy" "deny_everyone_else" {
  account_id     = var.cloudflare_account_id
  application_id = cloudflare_zero_trust_access_application.platform_admin.id
  name           = "Default deny"
  precedence     = 100
  decision       = "deny"
  include {
    everyone = true
  }
}

# --- Service token (origin verification / automation) -----------------------
# Used by approved automation and as the Cf-Access service identity the origin
# can validate (§6 "Cloudflare Access service-token validation where required").
resource "cloudflare_zero_trust_access_service_token" "platform_admin_origin" {
  account_id = var.cloudflare_account_id
  name       = "platform-admin-origin-verification"
  duration   = "8760h"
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

output "platform_admin_access_aud" {
  description = "Access application AUD tag — set as CF_ACCESS_AUD in the web-platform-admin Secret so the app verifies Cf-Access-Jwt-Assertion."
  value       = cloudflare_zero_trust_access_application.platform_admin.aud
}

output "platform_admin_service_token_client_id" {
  value     = cloudflare_zero_trust_access_service_token.platform_admin_origin.client_id
  sensitive = true
}
