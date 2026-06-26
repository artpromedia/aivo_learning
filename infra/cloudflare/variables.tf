variable "cloudflare_account_id" {
  type        = string
  description = "Cloudflare account ID that owns the aivolearning.com zone."
}

variable "cloudflare_zone_id" {
  type        = string
  description = "Zone ID for aivolearning.com (EXISTING — do not recreate)."
}

variable "idp_id" {
  type        = string
  description = "Cloudflare Access identity-provider ID (the approved AIVO IdP)."
}

variable "platform_admin_idp_group_id" {
  type        = string
  description = "IdP group object ID whose members are authorized Platform Admins."
}

variable "break_glass_emails" {
  type        = list(string)
  default     = []
  description = "Optional short break-glass email allowlist. Keep minimal; every use is audited."
}

variable "require_device_posture" {
  type        = bool
  default     = false
  description = "Require device-posture checks (where the org supports them)."
}

variable "device_posture_rule_ids" {
  type        = list(string)
  default     = []
  description = "Device-posture rule IDs to require when require_device_posture = true."
}

variable "allowed_country_codes" {
  type        = list(string)
  default     = []
  description = "Optional ISO country allowlist for geo restriction (security-approved)."
}
