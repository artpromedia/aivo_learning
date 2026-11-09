# Runbook — assessing prior DSAR export exposure of credential material

**Owner:** Security engineering, with Privacy/DPO sign-off on any subject notification.
**Trigger:** the GL-F03 remediation (allowlisted governance export DTOs) landed, or the
`governance:export-secrets` gate / the runtime refusal fires in any environment.

This runbook exists because a code path *could* have placed credential material into a
downloadable privacy artifact. It is an **assessment** procedure. It does not assert that
any artifact was produced, downloaded, or misused — establish that from the evidence below
before taking any action that depends on it.

> Do **not** delete artifacts, rotate production credentials, or invalidate sessions on the
> strength of this document alone. Deleting rows destroys the evidence needed to scope the
> exposure, and a fleet-wide rotation is itself a customer-facing incident. Steps 1–3 are
> read-only and must complete first.

## What the defect was

Before the fix, three governance export handlers built their bundles with
`db.select().from(table)` and handed the raw rows to the orchestrator, which carried them
through assembly, serialization and durable storage untouched:

| Owner | Table | Field | Nature |
|---|---|---|---|
| identity-svc | `sessions` | `refresh_token` | live bearer credential — highest concern |
| identity-svc | `users` | `password_hash` | Argon2/bcrypt verifier, not a plaintext password |
| identity-svc | `users` | `totp_secret_encrypted` | encrypted MFA seed |
| identity-svc | `webauthn_credentials` | `credential_id`, `public_key` | authenticator material |
| billing-svc | `subscriptions` | `google_purchase_token` | replayable against the Play Developer API |
| integration-svc | `family_settings` | `coughdrop_api_key_encrypted` | third-party vendor credential |

A separate defect in the same handler: billing invoices were selected by `tenant_id`, so a
subject's export could contain **other people's** invoices from the same tenant.

Exposure requires all of: a DSAR of type `access`/`portability`/etc. was **fulfilled**, the
subject's row actually had the field populated, and the one-time download link was minted
and used. Each of those is checkable.

## 1. Establish whether any artifact exists (read-only)

Artifacts are rows in `dsar_export_artifacts` with the bytes in the configured private
store (`DGOV_EXPORT_S3_BUCKET` or `DGOV_EXPORT_LOCAL_DIR`).

```sql
-- Candidate artifacts: built before the fix shipped, still holding bytes.
SELECT id, dsar_id, tenant_id, subject_id, subject_type, regulation, status,
       size_bytes, created_at, completed_at, downloaded_at, download_expires_at
FROM dsar_export_artifacts
WHERE created_at < :fix_deployed_at
  AND status IN ('ready', 'partial', 'expired')
ORDER BY created_at DESC;
```

Record the count. `status = 'erased'` rows already have no bytes (`storage_ref` is null) —
they are out of scope for byte inspection but stay in scope for the download history in
step 2.

## 2. Establish whether any artifact was downloaded (read-only)

`downloaded_at` on the artifact row is the single-use marker. The audit trail is
authoritative and independent:

```sql
SELECT resource_id, actor_id, actor_role, created_at, metadata
FROM audit_events
WHERE action IN ('dsar_export_downloaded', 'dsar_export_download_link_issued')
  AND created_at < :fix_deployed_at
ORDER BY created_at DESC;
```

An artifact with a null `downloaded_at` and no `dsar_export_downloaded` event was never
served. That materially narrows the exposure: the bytes existed in private storage but
left it for nobody.

## 3. Establish whether the fields were populated (read-only)

Presence of the code path is not presence of the data. For each subject from step 1:

```sql
-- Did this subject actually have credential material at the time?
SELECT u.id,
       (u.password_hash IS NOT NULL)          AS had_password_hash,
       (u.totp_secret_encrypted IS NOT NULL)  AS had_totp_secret,
       (SELECT count(*) FROM sessions s WHERE s.user_id = u.id) AS session_rows
FROM users u WHERE u.id = :subject_id;
```

An SSO-only account with no local password and no TOTP had no credential to expose through
`users`. A subject with zero `sessions` rows at export time had no refresh token in the
bundle. Note that sessions are transient — a session that existed at export time may be
gone now, so treat a zero count as inconclusive and fall back to step 4.

## 4. Confirm from the bytes, if any remain

The stored artifact is canonical JSON. Inspect it **in a controlled environment**, and do
not paste contents into a ticket, a chat, or a log.

```bash
# Field NAMES only. Never print the values.
python3 - "$ARTIFACT_PATH" <<'PY'
import json, sys
paths = []
def walk(node, path=""):
    if isinstance(node, dict):
        for k, v in node.items():
            p = f"{path}.{k}" if path else k
            if isinstance(v, (dict, list)):
                walk(v, p)
            elif any(t in k.lower() for t in
                     ("password", "totp", "secret", "token", "credential", "apikey", "api_key")):
                paths.append(p)
    elif isinstance(node, list):
        for i, item in enumerate(node):
            walk(item, f"{path}[{i}]")
walk(json.load(open(sys.argv[1])))
print("\n".join(sorted(set(paths))) or "no credential-shaped fields present")
PY
```

Also check the cross-subject invoice question: `data["billing-svc"].invoices[*]` should
contain only invoices attributable to the subject's own Stripe customer/subscription ids.

## 5. Decide remediation — with an owner, not by default

Only now, and only for exposures steps 1–4 actually established:

- **Refresh tokens present AND artifact downloaded** → revoke those sessions
  (`DELETE FROM sessions WHERE id IN (...)`, or the identity-svc session-revocation
  endpoint so the fleet-wide revocation ledger is updated). Scope to the affected
  subjects; a global session purge logs out every customer and needs its own change
  approval.
- **TOTP secret present AND artifact downloaded** → require MFA re-enrollment for those
  subjects. Coordinate with Support first: this locks people out of their own accounts
  until they re-enroll.
- **Password hash present AND artifact downloaded** → a verifier is not a password, but
  treat it as offline-crackable. Force a password change on next login
  (`users.must_change_password = true`) for the affected subjects.
- **Google purchase token present AND artifact downloaded** → notify the billing owner;
  the token addresses the purchase at Google and cannot be rotated by us. Assess whether
  entitlement abuse is possible for those specific purchases.
- **Vendor API key present AND artifact downloaded** → rotate that family's CoughDrop key
  with the vendor and re-link.
- **Cross-subject invoices present** → this is a personal-data disclosure to a third
  party. Route to the DPO for breach-assessment; it does not require credential rotation.
- **No artifact, or none downloaded** → record the finding and close. Retain the evidence
  rows; do not purge them to make the query return zero.

## 6. Purge and re-issue the artifacts

Once the assessment is recorded, remove the stale bundles so the exposure cannot widen:

1. Expire the artifacts (this is the same path the erasure linkage uses, so the bytes go
   and the row keeps its audit history):
   `POST` nothing — run the storage delete and set
   `status = 'erased', storage_ref = NULL, download_token_hash = NULL, download_expires_at = NULL`.
2. For any subject whose request is still legally open, re-fulfil it. The rebuilt bundle
   goes through the allowlisted DTOs and carries no credential material.
3. Confirm `governance:export-secrets` passes and no runtime refusal appears in
   data-governance-svc logs (`dsar_export_refused_sensitive_fields`).

## 7. Notification

Whether any of this is a notifiable breach under GDPR Art. 33/34, FERPA, or state law is a
**legal determination**, not an engineering one. Hand the DPO: the artifact count, the
download count, which fields were populated, which subjects, and the exposure window
(first vulnerable deploy → fix deploy). Do not send subject communications without that
determination.

## Regression protection now in place

- `exportProjection()` per owner — excluded columns never leave the database, and a column
  added to the schema later is excluded until someone adds it to the allowlist on purpose.
- `assertNoSensitiveFields()` in the shared governance subscriber — a credential-bearing
  bundle is refused with `ok: false` and never reaches the orchestrator.
- `findSensitiveFields()` in the DSAR fulfillment route — a last scan before bytes are
  written; the refusal records **paths only**, never values.
- `pnpm governance:export-secrets` — fails CI when a table read by a governance export
  gains a credential-shaped column.
