variable "cloudflare_account_id" {
  type        = string
  description = "Cloudflare account ID that owns the aivolearning.com zone."
}

variable "cloudflare_zone_id" {
  type        = string
  description = "Zone ID for aivolearning.com (EXISTING — do not recreate)."
}
