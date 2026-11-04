# Secret rotation after the 4 November 2026 red team (operator runbook)

SEC-2, design note `docs/security/redteam-2026-11-04-backend-design.md`.

Until this change, every Helm service received the same 57 credentials, and
every Helm pod also mounted `aivo-common-env`, a whole-document copy of eight
Vault documents: 73 keys per pod. Anyone who could read the environment of
any one pod therefore held:

- the access-token signing key;
- the session cookie secrets;
- the MFA encryption key;
- the internal service tokens;
- the live Stripe key;
- the owner `DATABASE_URL`.

Scoping (§1) stops the spread. Rotation (§2–§6) retires what has already
spread.

**These are operator steps. None of them has been performed.** Each section
says what the code supports **today** and what the operator must **wait for**.
Never print a secret value. Write each value through stdin
(`vault kv patch … FIELD=-`), as `scripts/ops/vault-seed-paths.sh` does.

## 0. Order

| # | Step | Can run today? |
|---|---|---|
| 1 | Deploy SEC-2 scoping, with the audience check in `accept` mode | Yes, after the Vault seeding in §1 and with the verify-only key mode shipped in the same build |
| 2 | Internal service token: dual accept, then signed per-service tokens (`AIVO_SERVICE_AUTH_MODE` from `accept` to `enforce`) | Dual accept: yes, with a caveat. Signed tokens: when the SEC-2 `@aivo/security` change is deployed. Enforce: no; the Python services do not sign yet |
| 3 | JWT signing key: publish the new public key beside the old, switch the signer, wait one token lifetime, retire the old key | **No.** Verifiers accept exactly one public key today |
| 4 | `COOKIE_SECRET`: dual verify, then rotate | **No.** Single key everywhere today |
| 5 | `MFA_ENCRYPTION_KEY`: re-encrypt with both keys available, then rotate | **No.** Single key, no re-encryption job |
| 6 | `AIVO_JWT_AUDIENCE_MODE=enforce` | After step 3 |

Do step 1 first, so a rotated value goes only to the pods that need it and
is never copied to the whole fleet again. Run every step in staging first.

## 1. Deploy the scoping

1. **Seed Vault, phase 1**, staging and then production:
   `VAULT_ADDR=… VAULT_TOKEN=… bash scripts/ops/vault-seed-paths.sh <env>`,
   then the same command with `--check`. This does three things:
   - creates `service-keys/<service>` for the 27 services that depend on
     `@aivo/security`: the public key, the private key parked as
     `SERVICE_SIGNING_KEY_PENDING`, and an **empty** `SERVICE_SIGNING_KEY`;
   - creates `GEOCODIO_API_KEY` (identity) and `GEMINI_API_KEY` (ai) as empty
     values if no real value was ever supplied.

   This is required before the deploy. Each service's own ExternalSecret now
   names those fields, and a missing field stalls that service's sync. A
   stalled Secret keeps its last contents, which are the old 57 keys, so the
   scoping would silently not take effect.
2. **Ship the verify-only key mode in the same build.** `initKeys()` in
   `packages/security` must accept `JWT_PUBLIC_KEY` alone. Verifiers no
   longer receive `JWT_PRIVATE_KEY`, and the current code refuses to boot
   without it in production. `node scripts/ci/check-secret-scoping.mjs`
   prints a `DEPLOY ORDER` note while the code still needs the private key.
3. **Deploy staging.** For every service:
   - `kubectl -n aivo-staging get externalsecret <svc> -o jsonpath='{.status.conditions[?(@.type=="Ready")].status}'`
     prints `True`;
   - `kubectl -n aivo-staging get secret <svc>-external -o json | jq -r '.data | keys[]'`
     lists **names only**, and they match
     `node scripts/ci/check-secret-scoping.mjs --report`;
   - no Helm Deployment mounts `aivo-common-env`, `billing-svc-secrets` or
     `ai-common-secrets` any more:
     `kubectl -n aivo-staging get deploy -o json | jq -r '.items[] | .metadata.name + " " + ([.spec.template.spec.containers[].envFrom[]?.secretRef.name] | join(","))'`.
4. **Deploy production** and run the same checks.
5. Holders that remain outside the Helm fleet:
   - `web-learner` still receives `JWT_PRIVATE_KEY` through `aivo-common-env`;
   - `web-platform-admin` receives it through `web-platform-admin-secrets`.

   Both are listed as temporary exceptions in the gate, because the BFFs
   still mint tokens. The namespace Secrets `identity-svc-secrets`,
   `integration-svc-secrets`, `admin-svc-secrets`, `comms-svc-secrets`,
   `audit-svc-secrets` and `tenant-svc-secrets`
   (`infra/k8s/external-secrets/<env>`) are no longer mounted by any workload
   in this repository. `integration-svc-secrets` copies the whole identity
   document, signing key included. Confirm on the cluster that nothing else
   mounts these Secrets, then remove or narrow them in a reviewed change.

## 2. Internal service token, and the move to signed service tokens

**Today.** `INTERNAL_SERVICE_TOKEN` and `INTERNAL_SERVICE_KEY` are two names
for one secret (matrix ID-005). Receivers that check through
`@aivo/security` (`internalServiceTokenCandidates`) accept **either** name.
Senders send `INTERNAL_SERVICE_TOKEN` first. That allows a dual-accept
rotation today, for those receivers:

1. **Phase A:** `vault kv patch -mount=secret aivo-<env>/internal-auth INTERNAL_SERVICE_KEY=-`
   with the new value on stdin. Wait for the ESO refresh (5 minutes in
   production, 1 hour in staging; or force a sync with the `force-sync`
   annotation) and for the reloader restarts. Candidate receivers now accept
   both the old value (TOKEN) and the new one (KEY).
2. **Phase B:** patch `INTERNAL_SERVICE_TOKEN` to the same new value. Senders
   switch to it.

**Caveat (not zero-downtime for every receiver).** These services read only
`INTERNAL_SERVICE_TOKEN`, so they hold one value at a time: alerts-proxy-svc,
i18n-svc, math-recognizer-svc, reports-svc, responsible-ai-svc,
science-solver-svc, subject-brain-svc, brain-svc, curriculum-svc and
mastery-svc (from the scoping trace). In phase B, their callers can get 401s
for the few minutes between pod restarts. Run phase B in a quiet window and
restart those receivers right after the refresh. Rehearse both phases in
staging, and watch for internal-auth 401s.

`INTERNAL_AI_TOKEN` and `AIVO_INTERNAL_SECRET` have one name each and no
dual accept. Rotate each in a quiet window; every holder picks up the new
value within the refresh interval.

**The real fix is signed per-service tokens (§4).** Once every caller signs
and `AIVO_SERVICE_AUTH_MODE=enforce`, the static token is worthless to an
attacker and can be removed from Vault and the values files.

## 3. JWT signing key (`JWT_PRIVATE_KEY` / `JWT_PUBLIC_KEY`)

**Holders after §1.**

- Signers: identity-svc, plus the two temporary BFF exceptions
  (`web-learner`, `web-platform-admin`).
- Verifiers hold `JWT_PUBLIC_KEY`: 17 TypeScript services through
  `verifyJWT` (identity-svc among them), curriculum-svc (Python, PyJWT), the
  web and platform-admin.

**Today.** Each verifier holds one public key. `verifyJWT` checks that single
key with issuer `aivo:identity-svc`, and tokens carry no `kid`. The
verify-only mode (§1.2) lets verifiers boot on the public key alone. Nothing
yet accepts **two** public keys.

**Wait for this code** before a zero-downtime rotation:

- verifiers accept a key set: for example `JWT_PUBLIC_KEY` plus
  `JWT_PUBLIC_KEY_NEXT` (or a JSON list), tried in order or chosen by `kid`.
  This applies to `@aivo/security`, curriculum-svc, the web and
  platform-admin;
- signers set `kid`;
- every verifier's values file delivers `JWT_PUBLIC_KEY_NEXT`. The scoping
  gate requires the field as soon as the code reads it.

**Zero-downtime order, once that exists:**

1. Generate the new RS256 pair (the same `openssl genpkey` command as
   vault-seed-paths.sh) without printing it. Write `JWT_PUBLIC_KEY_NEXT` to
   `aivo-<env>/identity` and deploy. Every verifier now accepts the old key
   and the new one.
2. Switch the signer: `JWT_PRIVATE_KEY` := new private key, in
   `aivo-<env>/identity`. Identity-svc and both BFFs read this field. Wait for
   the refresh and the restarts. New tokens are signed with the new key, and
   old tokens still verify.
3. Wait one token lifetime **after the last signer restarted**:
   - access tokens: 15 minutes (`mintAccessToken`, and the Clerk exchange
     maximum);
   - MFA challenge tokens: 15 minutes;
   - impersonation tokens: up to 30 minutes (`HARD_CAP_SECONDS`).

   Wait at least 30 minutes; 60 is safer.
4. Retire the old key: `JWT_PUBLIC_KEY` := new public key, delete
   `JWT_PUBLIC_KEY_NEXT`, and deploy.

**Emergency, if the key is known to be compromised before that code exists.**
Rotate both fields in one step. Every token signed with the old key fails
verification from the moment each verifier restarts. Users see 401s until
their session obtains a new token or they sign in again, and active
impersonation sessions end. Announce it beforehand.

## 4. Per-service signing keys (`SERVICE_SIGNING_KEY`, `SERVICE_PUBLIC_KEYS_JSON`)

**Status.** The code is landing with SEC-2 in `packages/security`
(`service-token.ts`, `service-client.ts`). It uses Ed25519. The private key
is PKCS8 PEM. `SERVICE_PUBLIC_KEYS_JSON` is
`{"<service>": "<SPKI PEM>" | [current, next]}`. A receiver **refuses** a
signed token it cannot verify (unknown caller, bad signature) and never falls
back to the static secret. Therefore **no caller may hold a usable signing
key before every receiver has the public keys.**

The 27 TypeScript services that depend on `@aivo/security` reference
`service-keys/<service>#SERVICE_SIGNING_KEY` in their values. The Python
services (ai-svc, brain-svc, curriculum-svc, mastery-svc, model-serving-svc)
do not sign yet.

1. **Phase 1, seeded in §1.** `SERVICE_SIGNING_KEY` is empty, so callers do
   not sign and keep sending the static token.
2. **Publish the public keys.** Build the map from Vault. These are public
   keys, so nothing secret is printed:

   ```bash
   env=aivo-prod   # or aivo-staging
   for svc in $(sed -n 's/^SERVICE_KEY_SERVICES=(\(.*\))$/\1/p' scripts/ops/vault-seed-paths.sh); do
     vault kv get -mount=secret -field=SERVICE_PUBLIC_KEY "${env}/service-keys/${svc}" \
       | jq -Rs --arg s "${svc}" '{($s): .}'
   done | jq -cs 'add'
   ```

   Put the one-line JSON into `SERVICE_PUBLIC_KEYS_JSON` in
   `infra/helm/aivo-service/values-<env>.yaml`, single-quoted YAML. Get it
   reviewed, then deploy. Confirm no service logs `public_keys_invalid`.
3. **Activate the signing keys:**
   `bash scripts/ops/vault-seed-paths.sh <env> --activate-service-keys`. This
   moves each `SERVICE_SIGNING_KEY_PENDING` into `SERVICE_SIGNING_KEY`
   through stdin, never printing it. After the ESO refresh and the reloader
   restarts, callers send `x-aivo-service-token`. Watch for `service_token_*`
   401 reasons. To roll back, patch one service's `SERVICE_SIGNING_KEY` back
   to empty: in `accept` mode that service returns to the static token.
4. **Enforce** (`AIVO_SERVICE_AUTH_MODE=enforce`). Do this only on a receiver
   whose callers **all** sign. Today the Python services call identity-svc,
   audit-svc, admin-svc, comms-svc, family-svc, homework-svc,
   engagement-svc, responsible-ai-svc, assessment-svc, learning-svc,
   recommendation-svc and each other with the static token, so enforce is
   **not** possible fleet-wide until they sign too. Staging first, and per
   receiver if needed.
5. **Rotating one service key later:**
   1. publish `[current, next]` for that service in `SERVICE_PUBLIC_KEYS_JSON`
      and deploy;
   2. set its `SERVICE_SIGNING_KEY` to the next key;
   3. wait 5 minutes (`SERVICE_TOKEN_MAX_TTL_SECONDS` is 300);
   4. drop the old public key.

## 5. `COOKIE_SECRET` (and `AUTH_SECRET`, `SURFACE_COOKIE_SECRET`)

**Holders after §1.**

- identity-svc: `@fastify/cookie` signed cookies, from `aivo-<env>/identity`.
- web-learner: seals the web session, from `aivo-<env>/identity` through
  `aivo-common-env`.
- web-platform-admin: its **own** `aivo-<env>/platform-admin#COOKIE_SECRET`,
  a different field.
- `SURFACE_COOKIE_SECRET`: identity-svc and the web.

**Today.** One key in each place. Nothing verifies with a previous key.
`@fastify/cookie` itself accepts an array (`[current, previous]`), but
identity-svc passes a single string. The web and platform-admin
`cookie-crypto.ts` take one key.

**Wait for this code:**

- identity-svc passes `secret: [COOKIE_SECRET, COOKIE_SECRET_PREVIOUS]`;
- both `cookie-crypto.ts` files seal with the current key and unseal with the
  current key, then the previous one;
- `COOKIE_SECRET_PREVIOUS` is delivered only to those three workloads.

**Order, once that exists:**

1. Set `COOKIE_SECRET_PREVIOUS` to the current value and `COOKIE_SECRET` to
   the new one. Deploy; both keys now verify.
2. Wait the longest session lifetime: the web session cookie defaults to 7
   days, or the SEC-1 absolute TTL (`AIVO_SESSION_ABSOLUTE_TTL_SECONDS`, 12
   hours) once it ships.
3. Delete `COOKIE_SECRET_PREVIOUS`.

**Until then,** a rotation signs every user out once. That is acceptable only
as an announced emergency measure.

## 6. `MFA_ENCRYPTION_KEY`

**Holders after §1:** identity-svc (TOTP secrets), admin-svc (compliance),
family-svc (language-profile fields) and integration-svc (provider
credentials), all through `encryptSecret` / `decryptSecret`.

**Format.** AES-256-GCM, envelope `v1:<iv>:<tag>:<ct>`, with **no key id**.
The key must be exactly 64 hex characters (`mfa-crypto.ts` refuses any other
shape at boot). `vault-seed-paths.sh` used to generate a base64 value here;
it now generates 64 hex characters. That fix affects only fresh seeding,
because existing values are never overwritten.

**Today.** One key. Decrypting with any other key fails, so a plain rotation
would lock out every MFA user and make the stored integration credentials
unreadable. **Do not rotate yet.** The compensating control is §1: the key
now lives in 4 pods instead of 32.

**Wait for this code:**

1. `decryptSecret` tries `MFA_ENCRYPTION_KEY`, then
   `MFA_ENCRYPTION_KEY_PREVIOUS`, or a `v2:` envelope that names its key;
   `encryptSecret` always uses the current key.
2. An idempotent re-encryption job for every table that holds envelopes,
   reporting how many rows remain on the old key.
3. `MFA_ENCRYPTION_KEY_PREVIOUS` delivered only to the four holders.

**Order, once that exists:**

1. Deploy the dual-key code.
2. Set `PREVIOUS` to the old key and the current key to a new 64-hex value.
3. Run the re-encryption job until zero rows remain on the old key.
4. Delete `PREVIOUS`.

## 7. Audience enforcement

identity-svc adds `aud` to access tokens, and verifiers pass their own name
(SEC-2). After step 3 (§3), no token signed by the old key without an `aud`
can still be live. Then set `AIVO_JWT_AUDIENCE_MODE=enforce` in
`values-staging.yaml`, watch for wrong-audience 401s, and then do the same in
production.

## 8. The other formerly fleet-wide secrets

Every one of these reached every Helm pod before §1. Rotate each at its
provider, using the provider's overlap feature where one exists. Then patch
Vault through stdin and let ESO and the reloader roll the holders, which are
now only the services listed in their values files.

| Secret | Overlap available | Note |
|---|---|---|
| `STRIPE_SECRET_KEY` | Stripe "roll key" with an expiry window | billing-svc (and web-shop) |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook secret roll (overlap window) | billing-svc |
| Provider keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`) | create new key, patch, then revoke the old one | ai-svc |
| `POSTMARK_*`, `SENDGRID_*`, `TWILIO_*`, `APNS_*`, `FCM_SERVICE_ACCOUNT_JSON` | create new credential, patch, then revoke | comms-svc |
| `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SIGNING_SECRET` | Clerk dashboard roll | identity-svc; follow `docs/auth/clerk-cutover-runbook.md` step 1 for the field shapes |
| `LTI_PRIVATE_KEY` | **supported today**: `LTI_PRIVATE_KEY_PREVIOUS` / `LTI_KID_PREVIOUS` (`services/integration-svc/src/lti/keys.ts`) | integration-svc; platforms must fetch the new JWKS |
| `SCIM_TOKEN` | re-issue to the IdP, then patch | identity-svc |
| `DATABASE_URL` (owner role), `REDIS_URL`, `NATS_URL` passwords | none in code; rotate in a quiet window | terraform-owned `platform` document; also see the SEC-3 runtime-role plan |
| `AUDIT_LOG_SIGNING_KEY` | none (no Helm service reads it today) | confirm the audit-chain verifier's key handling before rotating |
