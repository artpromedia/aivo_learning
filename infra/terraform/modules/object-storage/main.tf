# =============================================================================
# object-storage — per-environment buckets, lifecycle, WORM, SSE-KMS keys and
# per-consumer credentials (STORE-001..005, STORE-009/010, DGOV-001/002, AI-020)
# -----------------------------------------------------------------------------
# Buckets (all names are aivo-<env>-*, matching the credential matrix and the
# helm values files):
#   avatars                    identity-svc avatar uploads      (STORE-001..004)
#   compliance-evidence        admin-svc SOC2 evidence + agent-certification
#                              evidence, Object-Lock COMPLIANCE (STORE-005, AI-020)
#   speech-buddy-transcripts   ai-svc transcript store, SSE-KMS (STORE-009/010)
#   dsar-exports               data-governance-svc DSAR artifacts (DGOV-001/002)
#   reports                    reports-svc rendered report artifacts
#   pg-backups                 CloudNativePG barman object store  (STORE-006)
#
# KMS (consistent with modules/minio-server): four KES key names per env —
#   aivo-<env>-speech-transcript, aivo-<env>-dsar-export, aivo-<env>-report,
#   aivo-<env>-agent-evidence — created by the hardening Job below and set as
# each bucket's default SSE-KMS key. These names ARE the values services see
# in SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID / EVIDENCE_S3_KMS_KEY_ID.
#
# Credentials: consumers that use prefixed env vars (AVATAR_S3_*,
# DGOV_EXPORT_S3_*) get their own MinIO service account scoped to their
# bucket. ai-svc and admin-svc use the AWS SDK default chain
# (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY + AWS_ENDPOINT_URL_S3), so they
# share ONE "app-shared" service account scoped to the transcript + evidence
# + reports buckets. Every key pair is written to Vault KV
# (secret/aivo-<env>/storage/<consumer>) — never to files or outputs.
# =============================================================================

locals {
  labels = merge(var.tags, {
    "app.kubernetes.io/part-of"    = "aivo-platform"
    "app.kubernetes.io/managed-by" = "terraform"
    "aivo.dev/environment"         = var.environment
  })

  buckets = {
    avatars                  = { object_locking = false }
    compliance-evidence      = { object_locking = true }
    speech-buddy-transcripts = { object_locking = false }
    dsar-exports             = { object_locking = false }
    reports                  = { object_locking = false }
    pg-backups               = { object_locking = false }
  }

  bucket_name = { for k, v in local.buckets : k => "${var.env_prefix}-${k}" }

  kms_keys = {
    speech-transcript = "${var.env_prefix}-speech-transcript"
    dsar-export       = "${var.env_prefix}-dsar-export"
    report            = "${var.env_prefix}-report"
    agent-evidence    = "${var.env_prefix}-agent-evidence"
  }

  # bucket key -> default SSE-KMS key (buckets absent here use SSE-S3 default).
  bucket_sse = {
    speech-buddy-transcripts = local.kms_keys.speech-transcript
    dsar-exports             = local.kms_keys.dsar-export
    reports                  = local.kms_keys.report
    compliance-evidence      = local.kms_keys.agent-evidence
  }
}

# --- Buckets -------------------------------------------------------------------
resource "minio_s3_bucket" "bucket" {
  for_each = local.buckets

  bucket         = local.bucket_name[each.key]
  acl            = "private"
  object_locking = each.value.object_locking
}

resource "minio_s3_bucket_versioning" "bucket" {
  # Object-locked buckets are created with versioning enabled and MinIO
  # rejects re-configuring it; enable it explicitly everywhere else.
  for_each = { for k, v in local.buckets : k => v if !v.object_locking }

  bucket = minio_s3_bucket.bucket[each.key].bucket

  versioning_configuration {
    status = "Enabled"
  }
}

# --- Lifecycle -------------------------------------------------------------------
resource "minio_ilm_policy" "avatars" {
  bucket = minio_s3_bucket.bucket["avatars"].bucket

  rule {
    id                 = "expire-noncurrent-30d"
    noncurrent_expiration_days = 30
  }

  depends_on = [minio_s3_bucket_versioning.bucket]
}

resource "minio_ilm_policy" "dsar_exports" {
  bucket = minio_s3_bucket.bucket["dsar-exports"].bucket

  rule {
    id         = "expire-dsar-artifacts"
    expiration = "${var.dsar_export_expiry_days}d"
  }

  depends_on = [minio_s3_bucket_versioning.bucket]
}

resource "minio_ilm_policy" "reports" {
  bucket = minio_s3_bucket.bucket["reports"].bucket

  rule {
    id                 = "expire-noncurrent-90d"
    noncurrent_expiration_days = 90
  }

  depends_on = [minio_s3_bucket_versioning.bucket]
}

resource "minio_ilm_policy" "pg_backups" {
  bucket = minio_s3_bucket.bucket["pg-backups"].bucket

  rule {
    id         = "expire-old-backups"
    expiration = "${var.backup_expiry_days}d"
  }

  depends_on = [minio_s3_bucket_versioning.bucket]
}

# --- IAM: per-consumer users, scoped policies, service-account keys -------------
locals {
  consumers = {
    avatar = {
      buckets = ["avatars"]
      fields  = ["AVATAR_S3_ACCESS_KEY_ID", "AVATAR_S3_SECRET_ACCESS_KEY"]
    }
    dgov = {
      buckets = ["dsar-exports"]
      fields  = ["DGOV_EXPORT_S3_ACCESS_KEY_ID", "DGOV_EXPORT_S3_SECRET_ACCESS_KEY"]
    }
    # ai-svc (transcripts) + admin-svc (SOC2 evidence) + reports-svc use the
    # AWS SDK default credential chain, so they share one account.
    app-shared = {
      buckets = ["speech-buddy-transcripts", "compliance-evidence", "reports"]
      fields  = ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"]
    }
    backup = {
      buckets = ["pg-backups"]
      fields  = ["ACCESS_KEY_ID", "ACCESS_SECRET_KEY"]
    }
  }
}

resource "minio_iam_user" "consumer" {
  for_each = local.consumers

  name          = "${var.env_prefix}-${each.key}"
  force_destroy = true
  tags          = { environment = var.environment }
}

resource "minio_iam_policy" "consumer" {
  for_each = local.consumers

  name = "${var.env_prefix}-${each.key}-rw"

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "BucketOps"
        Effect   = "Allow"
        Action   = ["s3:ListBucket", "s3:GetBucketLocation"]
        Resource = [for b in each.value.buckets : "arn:aws:s3:::${local.bucket_name[b]}"]
      },
      {
        Sid    = "ObjectOps"
        Effect = "Allow"
        Action = [
          "s3:GetObject",
          "s3:PutObject",
          "s3:DeleteObject",
          "s3:GetObjectRetention",
          "s3:PutObjectRetention",
        ]
        Resource = [for b in each.value.buckets : "arn:aws:s3:::${local.bucket_name[b]}/*"]
      },
    ]
  })
}

resource "minio_iam_user_policy_attachment" "consumer" {
  for_each = local.consumers

  user_name   = minio_iam_user.consumer[each.key].name
  policy_name = minio_iam_policy.consumer[each.key].name
}

resource "minio_iam_service_account" "consumer" {
  for_each = local.consumers

  target_user = minio_iam_user.consumer[each.key].name

  depends_on = [minio_iam_user_policy_attachment.consumer]
}

# --- Vault: deliver each key pair to ESO's remoteRef path ------------------------
resource "vault_kv_secret_v2" "storage_credentials" {
  for_each = local.consumers

  mount               = var.kv_mount
  name                = "${var.env_prefix}/storage/${each.key}"
  delete_all_versions = false

  data_json = jsonencode({
    (each.value.fields[0]) = minio_iam_service_account.consumer[each.key].access_key
    (each.value.fields[1]) = minio_iam_service_account.consumer[each.key].secret_key
  })

  custom_metadata {
    data = {
      managed_by  = "terraform"
      module      = "infra/terraform/modules/object-storage"
      environment = var.environment
      buckets     = join(",", [for b in each.value.buckets : local.bucket_name[b]])
    }
  }
}

# --- Hardening Job: KES keys, bucket default SSE-KMS, WORM default retention ----
# `mc admin kms key create` is the only supported way to mint KES keys and
# `mc encrypt set` / `mc retention set` the only way to set bucket defaults;
# neither has a terraform resource, so a Job applies them idempotently.
locals {
  hardening_script = join("\n", concat(
    [
      "#!/bin/sh",
      "set -eu",
      "mc alias set aivo \"$MINIO_ENDPOINT\" \"$MINIO_ROOT_USER\" \"$MINIO_ROOT_PASSWORD\"",
    ],
    [for _, key in local.kms_keys :
      "mc admin kms key create aivo ${key} 2>/dev/null || echo \"key ${key} exists\""
    ],
    [for b, key in local.bucket_sse :
      "mc encrypt set sse-kms ${key} aivo/${local.bucket_name[b]}"
    ],
    [
      "mc retention set --default COMPLIANCE ${var.evidence_retention_days}d aivo/${local.bucket_name["compliance-evidence"]}",
      "echo hardening-complete",
    ],
  ))
}

resource "kubernetes_job_v1" "bucket_hardening" {
  metadata {
    # Jobs are immutable: a content-derived suffix forces replacement when the
    # hardening script changes.
    name      = "${var.env_prefix}-bucket-hardening-${substr(sha1(local.hardening_script), 0, 8)}"
    namespace = var.minio_job_namespace
    labels    = local.labels
  }

  spec {
    backoff_limit              = 3
    ttl_seconds_after_finished = 3600

    template {
      metadata {
        labels = local.labels
      }

      spec {
        restart_policy = "Never"

        container {
          name    = "harden"
          image   = var.mc_image
          command = ["/bin/sh", "-c", local.hardening_script]

          env {
            name  = "MINIO_ENDPOINT"
            value = var.s3_endpoint_url
          }

          env {
            name = "MINIO_ROOT_USER"
            value_from {
              secret_key_ref {
                name = var.minio_admin_secret_name
                key  = "rootUser"
              }
            }
          }

          env {
            name = "MINIO_ROOT_PASSWORD"
            value_from {
              secret_key_ref {
                name = var.minio_admin_secret_name
                key  = "rootPassword"
              }
            }
          }
        }
      }
    }
  }

  wait_for_completion = false

  depends_on = [minio_s3_bucket.bucket]
}
