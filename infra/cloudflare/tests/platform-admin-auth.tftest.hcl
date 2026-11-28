mock_provider "cloudflare" {}

variables {
  cloudflare_account_id = "00000000000000000000000000000000"
  cloudflare_zone_id    = "11111111111111111111111111111111"
}

run "email_otp" {
  command = plan

  variables {
    platform_admin_emails = ["Admin@example.com", " admin@example.com "]
    break_glass_emails    = ["rescue@example.com"]
  }

  assert {
    condition     = toset(tolist(cloudflare_zero_trust_access_group.platform_admins.include)[0].email) == toset(["admin@example.com", "rescue@example.com"])
    error_message = "OTP must use only the normalized, deduplicated explicit email allowlist."
  }

  assert {
    condition     = cloudflare_zero_trust_access_application.platform_admin.allowed_idps == null && length(cloudflare_zero_trust_access_policy.allow_platform_admins.require) == 0
    error_message = "OTP must not require an external IdP or edge MFA."
  }
}

run "external_sso" {
  command = plan

  variables {
    idp_id                      = "22222222-2222-2222-2222-222222222222"
    platform_admin_idp_group_id = "33333333-3333-3333-3333-333333333333"
    require_device_posture      = true
    device_posture_rule_ids     = ["44444444-4444-4444-4444-444444444444"]
    allowed_country_codes       = ["US"]
  }

  assert {
    condition     = cloudflare_zero_trust_access_application.platform_admin.allowed_idps == toset([var.idp_id])
    error_message = "External SSO must restrict login to the approved IdP."
  }

  assert {
    condition     = toset(tolist(cloudflare_zero_trust_access_group.platform_admins.include)[0].azure[0].id) == toset([var.platform_admin_idp_group_id])
    error_message = "External SSO must retain the explicit IdP group."
  }

  assert {
    condition     = length(cloudflare_zero_trust_access_policy.allow_platform_admins.require) == 3 && anytrue([for rule in cloudflare_zero_trust_access_policy.allow_platform_admins.require : rule.auth_method == "mfa"])
    error_message = "External SSO must retain MFA, device posture, and geo requirements."
  }
}

run "break_glass_only" {
  command = plan

  variables {
    break_glass_emails = ["rescue@example.com"]
  }
}

run "no_authentication_fails_closed" {
  command = plan

  expect_failures = [cloudflare_zero_trust_access_group.platform_admins, cloudflare_zero_trust_access_application.platform_admin]
}

run "incomplete_sso_fails_closed" {
  command = plan

  variables {
    idp_id = "22222222-2222-2222-2222-222222222222"
  }

  expect_failures = [cloudflare_zero_trust_access_group.platform_admins, cloudflare_zero_trust_access_application.platform_admin]
}

run "blank_email_rejected" {
  command = plan

  variables {
    platform_admin_emails = [" "]
  }

  expect_failures = [var.platform_admin_emails]
}
