-- DB-04: Enforce at most one global (tenant_id IS NULL) retention policy per
-- data_class (service-local SQL mirror of packages/db/drizzle/0472_retention_policies_global_unique.sql).
WITH dup_classes AS (
  SELECT
    data_class,
    BOOL_OR(legal_hold) AS merged_legal_hold,
    BOOL_OR(retention_days IS NULL) AS has_indefinite,
    MAX(retention_days) AS max_retention_days,
    BOOL_OR(disposition = 'anonymize') AS has_anonymize,
    MAX(updated_at) AS max_updated_at
  FROM retention_policies
  WHERE tenant_id IS NULL
  GROUP BY data_class
  HAVING COUNT(*) > 1
),
ranked AS (
  SELECT
    rp.id,
    rp.data_class,
    ROW_NUMBER() OVER (
      PARTITION BY rp.data_class
      ORDER BY
        rp.legal_hold DESC,
        (rp.retention_days IS NULL) DESC,
        rp.retention_days DESC NULLS FIRST,
        rp.updated_at DESC,
        rp.id DESC
    ) AS rn
  FROM retention_policies rp
  INNER JOIN dup_classes dc ON dc.data_class = rp.data_class
  WHERE rp.tenant_id IS NULL
),
updated_survivors AS (
  UPDATE retention_policies rp
  SET
    legal_hold = dc.merged_legal_hold,
    retention_days = CASE WHEN dc.has_indefinite THEN NULL ELSE dc.max_retention_days END,
    disposition = CASE WHEN dc.has_anonymize THEN 'anonymize' ELSE rp.disposition END,
    updated_at = dc.max_updated_at
  FROM ranked r
  INNER JOIN dup_classes dc ON dc.data_class = r.data_class
  WHERE rp.id = r.id
    AND r.rn = 1
  RETURNING rp.id
)
DELETE FROM retention_policies rp
USING ranked r
WHERE rp.id = r.id
  AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS "idx_retention_policies_global_class"
  ON "retention_policies" ("data_class")
  WHERE "tenant_id" IS NULL;
