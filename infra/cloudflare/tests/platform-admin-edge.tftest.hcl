mock_provider "cloudflare" {}

variables {
  cloudflare_account_id = "00000000000000000000000000000000"
  cloudflare_zone_id    = "11111111111111111111111111111111"
}

run "cache_bypass_for_admin_host" {
  command = plan

  assert {
    condition     = cloudflare_ruleset.platform_admin_cache_bypass.zone_id == var.cloudflare_zone_id && cloudflare_ruleset.platform_admin_cache_bypass.phase == "http_request_cache_settings"
    error_message = "The cache-bypass ruleset must attach to the existing zone in the cache-settings phase."
  }

  assert {
    condition     = length(cloudflare_ruleset.platform_admin_cache_bypass.rules) == 1 && cloudflare_ruleset.platform_admin_cache_bypass.rules[0].enabled && cloudflare_ruleset.platform_admin_cache_bypass.rules[0].action_parameters[0].cache == false
    error_message = "Admin responses must not be cached."
  }

  assert {
    condition     = strcontains(cloudflare_ruleset.platform_admin_cache_bypass.rules[0].expression, "http.host eq \"admin.aivolearning.com\"") && strcontains(cloudflare_ruleset.platform_admin_cache_bypass.rules[0].expression, "not starts_with(http.request.uri.path, \"/_next/static/\")")
    error_message = "The bypass must cover admin.aivolearning.com and exempt only hashed static assets."
  }
}
