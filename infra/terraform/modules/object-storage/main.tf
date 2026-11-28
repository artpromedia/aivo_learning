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
#   curriculum-documents       family-svc teacher curriculum + syllabus uploads
#                              and identity-svc curriculum-sync artifacts
#                              (SYLLABUS_S3_*, STORE-012), SSE-KMS
#   scratch-pad                learning-svc scratch pad work (vector JSON,
#                              previews) + tutor-svc homework ink and K photos
#                              (SCRATCH_PAD_S3_*, INK-03), SSE-KMS
#   pg-backups                 CloudNativePG barman object store  (STORE-006)
#
# KMS (consistent with modules/minio-server): six KES key names per env —
#   aivo-<env>-speech-transcript, aivo-<env>-dsar-export, aivo-<env>-report,
#   aivo-<env>-agent-evidence, aivo-<env>-curriculum-document,
#   aivo-<env>-scratch-pad-work — minted by the
#   hardening Job and set as each
# bucket's default SSE-KMS key. These names ARE the values services see in
# SPEECH_BUDDY_TRANSCRIPT_KMS_KEY_ID / EVIDENCE_S3_KMS_KEY_ID.
#
# Credentials: consumers that use prefixed env vars (AVATAR_S3_*,
# DGOV_EXPORT_S3_*) get their own MinIO service account scoped to their
# bucket. ai-svc and admin-svc use the AWS SDK default chain
# (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY + AWS_ENDPOINT_URL_S3), so they
# share ONE "app-shared" service account scoped to the transcript + evidence
# + reports + curriculum-documents buckets. family-svc and identity-svc join
# it for curriculum-documents: their SYLLABUS_S3_* clients pass explicit
# credentials only when SYLLABUS_S3_ACCESS_KEY_ID is set, and otherwise use
# the same default chain — so the bucket needs no new Vault field and no new
# fleet-wide ExternalSecret remoteRef. learning-svc and tutor-svc join it for
# scratch-pad on the same terms (SCRATCH_PAD_S3_ACCESS_KEY_ID unset) (one that is not yet seeded would stall
# every service's sync). Key material is terraform-minted (random_password),
# applied by the hardening Job (mc admin), and written to Vault KV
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
    curriculum-documents     = { object_locking = false }
    scratch-pad              = { object_locking = false }
    pg-backups               = { object_locking = false }
  }

  bucket_name = { for k, v in local.buckets : k => "${var.env_prefix}-${k}" }

  # Adding a key also changes the hardening script, so the content-named Job
  # is replaced and re-applies every consumer policy (the policy JSON travels
  # in the env Secret, not the script — a bucket added to a consumer without
  # a script change would never reach MinIO IAM).
  kms_keys = {
    speech-transcript   = "${var.env_prefix}-speech-transcript"
    dsar-export         = "${var.env_prefix}-dsar-export"
    report              = "${var.env_prefix}-report"
    agent-evidence      = "${var.env_prefix}-agent-evidence"
    curriculum-document = "${var.env_prefix}-curriculum-document"
    scratch-pad-work    = "${var.env_prefix}-scratch-pad-work"
  }

  # bucket key -> default SSE-KMS key (buckets absent here use SSE-S3 default).
  bucket_sse = {
    speech-buddy-transcripts = local.kms_keys.speech-transcript
    dsar-exports             = local.kms_keys.dsar-export
    reports                  = local.kms_keys.report
    compliance-evidence      = local.kms_keys.agent-evidence
    curriculum-documents     = local.kms_keys.curriculum-document
    scratch-pad              = local.kms_keys.scratch-pad-work
  }
}

# --- Buckets -------------------------------------------------------------------
resource "aws_s3_bucket" "bucket" {
  for_each = local.buckets

  bucket              = local.bucket_name[each.key]
  object_lock_enabled = each.value.object_locking
  force_destroy       = false

  tags = {
    environment = var.environment
    managed-by  = "terraform"
  }
}

resource "aws_s3_bucket_versioning" "bucket" {
  for_each = local.buckets

  bucket = aws_s3_bucket.bucket[each.key].id

  versioning_configuration {
    status = "Enabled"
  }
}

# WORM: COMPLIANCE-mode default retention on the evidence bucket (STORE-005).
resource "aws_s3_bucket_object_lock_configuration" "evidence" {
  bucket = aws_s3_bucket.bucket["compliance-evidence"].id

  rule {
    default_retention {
      mode = "COMPLIANCE"
      days = var.evidence_retention_days
    }
  }

  depends_on = [aws_s3_bucket_versioning.bucket]
}

# Default SSE-KMS per data-class bucket (key names are KES keys, minted by the
# hardening Job before objects ever land).
resource "aws_s3_bucket_server_side_encryption_configuration" "sse_kms" {
  for_each = local.bucket_sse

  bucket = aws_s3_bucket.bucket[each.key].id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm     = "aws:kms"
      kms_master_key_id = each.value
    }
  }

  depends_on = [kubernetes_job_v1.bucket_hardening]
}

# --- Lifecycle -------------------------------------------------------------------
resource "aws_s3_bucket_lifecycle_configuration" "avatars" {
  bucket = aws_s3_bucket.bucket["avatars"].id

  rule {
    id     = "expire-noncurrent-30d"
    status = "Enabled"

    filter {}

    noncurrent_version_expiration {
      noncurrent_days = 30
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }

  depends_on = [aws_s3_bucket_versioning.bucket]
}

resource "aws_s3_bucket_lifecycle_configuration" "dsar_exports" {
  bucket = aws_s3_bucket.bucket["dsar-exports"].id

  rule {
    id     = "expire-dsar-artifacts"
    status = "Enabled"

    filter {}

    expiration {
      days = var.dsar_export_expiry_days
    }

    noncurrent_version_expiration {
      noncurrent_days = 7
    }
  }

  depends_on = [aws_s3_bucket_versioning.bucket]
}

resource "aws_s3_bucket_lifecycle_configuration" "reports" {
  bucket = aws_s3_bucket.bucket["reports"].id

  rule {
    id     = "expire-noncurrent-90d"
    status = "Enabled"

    filter {}

    noncurrent_version_expiration {
      noncurrent_days = 90
    }
  }

  depends_on = [aws_s3_bucket_versioning.bucket]
}

# Teacher uploads are the source of record for parsed curriculum versions
# (and for the authenticated download route), so current objects never
# expire; superseded versions go after 90 days, like reports.
resource "aws_s3_bucket_lifecycle_configuration" "curriculum_documents" {
  bucket = aws_s3_bucket.bucket["curriculum-documents"].id

  rule {
    id     = "expire-noncurrent-90d"
    status = "Enabled"

    filter {}

    noncurrent_version_expiration {
      noncurrent_days = 90
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
  }

  depends_on = [aws_s3_bucket_versioning.bucket]
}

# Children's handwriting (INK-03, INK-12). Current objects are NOT expired by
# the bucket: deletion follows the tenant's retention setting and erase
# requests, which learning-svc owns (a job that deletes the
# scratch-pad/<tenant>/<learner>/ prefix). The bucket only makes sure a
# deleted or overwritten object does not linger as a noncurrent version, and
# that abandoned multipart uploads are cleaned up.
resource "aws_s3_bucket_lifecycle_configuration" "scratch_pad" {
  bucket = aws_s3_bucket.bucket["scratch-pad"].id

  rule {
    id     = "expire-noncurrent-7d"
    status = "Enabled"

    filter {}

    noncurrent_version_expiration {
      noncurrent_days = 7
    }

    abort_incomplete_multipart_upload {
      days_after_initiation = 1
    }
  }

  depends_on = [aws_s3_bucket_versioning.bucket]
}

resource "aws_s3_bucket_lifecycle_configuration" "pg_backups" {
  bucket = aws_s3_bucket.bucket["pg-backups"].id

  rule {
    id     = "expire-old-backups"
    status = "Enabled"

    filter {}

    expiration {
      days = var.backup_expiry_days
    }
  }

  depends_on = [aws_s3_bucket_versioning.bucket]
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
    # ai-svc (transcripts) + admin-svc (SOC2 evidence) + reports-svc +
    # family-svc / identity-svc (curriculum documents) + learning-svc /
    # tutor-svc (scratch pad work) use the AWS SDK default credential chain,
    # so they share one account.
    app-shared = {
      buckets = ["speech-buddy-transcripts", "compliance-evidence", "reports", "curriculum-documents", "scratch-pad"]
      fields  = ["AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY"]
    }
    backup = {
      buckets = ["pg-backups"]
      fields  = ["ACCESS_KEY_ID", "ACCESS_SECRET_KEY"]
    }
  }
}

# Terraform mints all key material so it can be handed BOTH to MinIO (via the
# hardening Job) and to Vault (below) without ever being printed.
resource "random_password" "user_password" {
  for_each = local.consumers

  length  = 32
  special = false
}

resource "random_password" "svcacct_access_key" {
  for_each = local.consumers

  length  = 20
  special = false
}

resource "random_password" "svcacct_secret_key" {
  for_each = local.consumers

  length  = 40
  special = false
}

locals {
  consumer_policy_json = {
    for c, def in local.consumers : c => jsonencode({
      Version = "2012-10-17"
      Statement = [
        {
          Sid      = "BucketOps"
          Effect   = "Allow"
          Action   = ["s3:ListBucket", "s3:GetBucketLocation"]
          Resource = [for b in def.buckets : "arn:aws:s3:::${local.bucket_name[b]}"]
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
          Resource = [for b in def.buckets : "arn:aws:s3:::${local.bucket_name[b]}/*"]
        },
      ]
    })
  }
}

# --- Vault: deliver each key pair to ESO's remoteRef path ------------------------
resource "vault_kv_secret_v2" "storage_credentials" {
  for_each = local.consumers

  mount               = var.kv_mount
  name                = "${var.env_prefix}/storage/${each.key}"
  delete_all_versions = false

  data_json = jsonencode({
    (each.value.fields[0]) = random_password.svcacct_access_key[each.key].result
    (each.value.fields[1]) = random_password.svcacct_secret_key[each.key].result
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

# --- Hardening Job: KES keys + MinIO IAM (admin APIs, not S3 APIs) --------------
locals {
  hardening_script = join("\n", concat(
    [
      "#!/bin/sh",
      "set -eu",
      "mc alias set aivo \"$MINIO_ENDPOINT\" \"$MINIO_ROOT_USER\" \"$MINIO_ROOT_PASSWORD\"",
    ],
    [for _, key in local.kms_keys :
      "mc admin kms key create aivo ${key} 2>/dev/null || echo \"kms key ${key}: exists\""
    ],
    flatten([for c, def in local.consumers : [
      "mc admin user add aivo ${var.env_prefix}-${c} \"$USER_PASSWORD_${replace(upper(c), "-", "_")}\" || echo \"user ${c}: exists\"",
      "printf '%s' \"$POLICY_JSON_${replace(upper(c), "-", "_")}\" > /tmp/${c}.json",
      "mc admin policy create aivo ${var.env_prefix}-${c}-rw /tmp/${c}.json || echo \"policy ${c}: exists\"",
      "mc admin policy attach aivo ${var.env_prefix}-${c}-rw --user ${var.env_prefix}-${c} 2>/dev/null || echo \"policy ${c}: attached\"",
      "mc admin user svcacct add aivo ${var.env_prefix}-${c} --access-key \"$SVCACCT_ACCESS_${replace(upper(c), "-", "_")}\" --secret-key \"$SVCACCT_SECRET_${replace(upper(c), "-", "_")}\" 2>/dev/null || echo \"svcacct ${c}: exists\"",
    ]]),
    ["echo hardening-complete"],
  ))

  hardening_env = merge(
    { for c, _ in local.consumers :
      "USER_PASSWORD_${replace(upper(c), "-", "_")}" => random_password.user_password[c].result
    },
    { for c, _ in local.consumers :
      "SVCACCT_ACCESS_${replace(upper(c), "-", "_")}" => random_password.svcacct_access_key[c].result
    },
    { for c, _ in local.consumers :
      "SVCACCT_SECRET_${replace(upper(c), "-", "_")}" => random_password.svcacct_secret_key[c].result
    },
    { for c, _ in local.consumers :
      "POLICY_JSON_${replace(upper(c), "-", "_")}" => local.consumer_policy_json[c]
    },
  )
}

resource "kubernetes_secret_v1" "hardening_env" {
  metadata {
    name      = "${var.env_prefix}-bucket-hardening-env"
    namespace = var.minio_job_namespace
    labels    = local.labels
  }

  data = local.hardening_env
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

          env_from {
            secret_ref {
              name = kubernetes_secret_v1.hardening_env.metadata[0].name
            }
          }

          volume_mount {
            name       = "tmp"
            mount_path = "/tmp"
          }
        }

        volume {
          name = "tmp"

          empty_dir {}
        }
      }
    }
  }

  wait_for_completion = false

  depends_on = [aws_s3_bucket.bucket]
}
