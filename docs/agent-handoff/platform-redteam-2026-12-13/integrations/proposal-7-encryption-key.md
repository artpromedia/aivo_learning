# Gate B Proposal 7 — Dedicated Provider-Token Encryption Key, Rotation & Boot Refusal

**Status:** Proposed (awaiting owner Gate B approval; no product code written).
**Addresses:** IN-18 (provider OAuth tokens currently share/fall back to generic keys without a dedicated key ID, rotation path, or fail-closed boot guard).

## Goal
Encrypt all stored provider OAuth tokens (`integration_connections.credentials`) with a dedicated AES-256-GCM key (`INTEGRATION_TOKEN_ENCRYPTION_KEY`) tagged with a key ID (`kid`), support zero-downtime key rotation via a keyring (`INTEGRATION_TOKEN_ENCRYPTION_KEYRING`), and refuse to boot `integration-svc` in production/staging if the dedicated key is missing or weak.

## Tables & Additive Migration
- Additive migration `05xx_connection_credential_kid.sql`:
  - Add nullable column `credentials_key_id` TEXT NULL to `integration_connections` (tracks which `kid` encrypted the row so rotation jobs can target only un-rotated rows).
  - Envelope format stored in `credentials` JSONB: `{ v: 2, kid: "<key-id>", iv: "<b64>", tag: "<b64>", ciphertext: "<b64>" }`.
  - Index: `(credentials_key_id) WHERE status != 'disconnected'`

## Routes & Roles
- Boot guard in `services/integration-svc/src/index.ts` and `src/lib/credentials.ts`:
  - In `NODE_ENV=production` (or when `REQUIRE_DEDICATED_TOKEN_KEY=true`), startup **throws and exits non-zero** if `INTEGRATION_TOKEN_ENCRYPTION_KEY` (32-byte key + `INTEGRATION_TOKEN_ENCRYPTION_KEY_ID`) is absent, shorter than 32 bytes, or equal to `JWT_SECRET` / `COOKIE_SECRET`.
- `POST /api/integrations/internal/rotate-credential-keys` — **Roles:** `PLATFORM_ADMIN` (with step-up) or internal operator CLI (`scripts/ops/rotate-integration-token-keys.mts`). Re-encrypts active rows whose `credentials_key_id !== currentKeyId` in batches of 100, using old keys from `INTEGRATION_TOKEN_ENCRYPTION_KEYRING` to decrypt and the current key to re-encrypt.
- `GET /api/integrations/providers/posture` (extends N6) — **Roles:** `PLATFORM_ADMIN`, `DISTRICT_ADMIN`. Adds `{ tokenKeyConfigured: boolean, activeKeyId: string | null }` (never key material).

## Scopes
- No provider OAuth scopes involved.

## Audit Events
- `integration.credentials.key_rotation_completed` (actorUserId, fromKeyIds, toKeyId, rotatedCount, failedCount)
- `integration.credentials.decrypt_failed` (tenantId, connectionId, kid) — never logs ciphertext or key material.

## Tests (Real Postgres)
1. Boot check refuses to start (throws) in production mode when `INTEGRATION_TOKEN_ENCRYPTION_KEY` is missing, too short, or equal to `JWT_SECRET`.
2. Encrypt -> store -> decrypt round-trip writes `v: 2`, `kid`, and `credentials_key_id` in Postgres; raw token string never appears in the DB row.
3. Rotation test: encrypt with `kid-1`, add `kid-2` as active while keeping `kid-1` in keyring, run rotation, verify `kid-1` can be removed from keyring and tokens still decrypt with `kid-2`.

## What Stays Out
- No Vault/Helm secret provisioning (lead-owned).
- No plaintext credential export endpoint.
