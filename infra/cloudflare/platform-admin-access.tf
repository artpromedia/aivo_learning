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

locals {
  use_external_idp = trimspace(var.idp_id) != "" && trimspace(var.platform_admin_idp_group_id) != ""
  all_admin_emails = distinct([for email in concat(var.platform_admin_emails, var.break_glass_emails) : lower(trimspace(email))])
  has_admin_emails = length(local.all_admin_emails) > 0
}

# --- Access group: who is an authorized internal operator --------------------
# Membership is the explicit allowlist (§5 "membership in an explicit Platform
# Admin or internal operations group"). Prefer an IdP group claim over a raw
# email list so revocation is driven by the IdP.
resource "cloudflare_zero_trust_access_group" "platform_admins" {
  account_id = var.cloudflare_account_id
  name       = "AIVO Platform Admins"

  include {
    email = local.has_admin_emails ? local.all_admin_emails : null

    dynamic "azure" {
      for_each = local.use_external_idp ? [1] : []
      content {
        id                   = [trimspace(var.platform_admin_idp_group_id)]
        identity_provider_id = trimspace(var.idp_id)
      }
    }
  }

  lifecycle {
    precondition {
      condition     = local.use_external_idp || local.has_admin_emails
      error_message = "Fail-closed: configure idp_id + platform_admin_idp_group_id or at least one platform_admin_emails / break_glass_emails address."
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
  # With no external SSO, use the account's enabled One-Time PIN login.
  allowed_idps = local.use_external_idp ? [trimspace(var.idp_id)] : null

  # Cookie/security posture at the edge.
  http_only_cookie_attribute = true
  same_site_cookie_attribute = "strict"
  enable_binding_cookie      = true

  lifecycle {
    precondition {
      condition     = local.use_external_idp || local.has_admin_emails
      error_message = "Fail-closed: configure idp_id + platform_admin_idp_group_id or at least one platform_admin_emails / break_glass_emails address."
    }
  }
}

# --- Allow policy (default deny is implicit) --------------------------------
# Requires explicit group membership; external SSO also requires edge MFA.
# One-Time PIN is not MFA; the application's own MFA/step-up remains required.
resource "cloudflare_zero_trust_access_policy" "allow_platform_admins" {
  account_id     = var.cloudflare_account_id
  application_id = cloudflare_zero_trust_access_application.platform_admin.id
  name           = local.use_external_idp ? "Allow AIVO Platform Admins (MFA required)" : "Allow AIVO Platform Admins (One-Time PIN)"
  precedence     = 1
  decision       = "allow"

  include {
    group = [cloudflare_zero_trust_access_group.platform_admins.id]
  }

  dynamic "require" {
    for_each = local.use_external_idp ? [1] : []
    content {
      auth_method = "mfa"
    }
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
