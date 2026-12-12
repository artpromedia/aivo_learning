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
  default     = ""
  description = "Cloudflare Access identity-provider ID (optional until external SSO is connected)."
}

variable "platform_admin_idp_group_id" {
  type        = string
  default     = ""
  description = "Platform Admin IdP group object ID (optional until external SSO is connected)."
}

variable "platform_admin_emails" {
  type        = list(string)
  default     = []
  description = "Explicit admin email allowlist for Cloudflare One-Time PIN login."
  sensitive   = true

  validation {
    condition     = alltrue([for email in var.platform_admin_emails : can(regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", trimspace(email)))])
    error_message = "platform_admin_emails must contain only non-empty email addresses."
  }
}

variable "break_glass_emails" {
  type        = list(string)
  default     = []
  description = "Optional short break-glass email allowlist. Keep minimal; every use is audited."
  sensitive   = true

  validation {
    condition     = alltrue([for email in var.break_glass_emails : can(regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$", trimspace(email)))])
    error_message = "break_glass_emails must contain only non-empty email addresses."
  }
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
