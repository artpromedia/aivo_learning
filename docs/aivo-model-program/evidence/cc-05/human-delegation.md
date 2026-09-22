# C02 — human delegation, capability allowlist and worker credentials

Evidence record for the C02 slice of the RunPod training/production unlock
pack (2026-09-22). Implemented in this repository; no cluster, identity-svc
or RunPod Pod was reachable, so the live cutover is `BLOCKED_REAL_ENV` — every
result below is a local test result over the real routes and the real BFF
handler, never a simulated cluster outcome. Nothing in this file is a real
credential; the examples use `<…>` placeholders.

## 1. Root cause (pack C02, P0)

The generic platform-admin BFF checked platform membership/MFA, then presented
the console's `program.govern` workload token for **every** mutation verb while
forwarding the body verbatim. model-serving-svc's `_actor()` accepted any uuid
in `body.actorId`, and campaign / manifest / base-model separation-of-duties
compared those body values. The workload token proves the calling service, not
the human decision-maker.

## 2. Trust document shape (what the operator provisions)

```json
{
  "issuers": [
    { "issuer": "https://kubernetes.default.svc.cluster.local",
      "jwksFile": "/var/run/aivo/workload-trust/jwks.json",
      "algorithms": ["RS256"], "maxTokenTtlSeconds": 3600 },
    { "issuer": "aivo:platform-admin",
      "jwksFile": "/var/run/aivo/workload-trust/platform-admin-jwks.json",
      "algorithms": ["RS256"], "maxTokenTtlSeconds": 120 }
  ],
  "grants": [
    { "issuer": "https://kubernetes.default.svc.cluster.local",
      "subject": "system:serviceaccount:aivo-prod:web-platform-admin",
      "scopes": ["read", "program.govern"] },
    { "issuer": "https://token.actions.githubusercontent.com",
      "subject": "repo:artpromedia/AIVO-LEARNING-ENTERPRISE-READY:environment:production",
      "scopes": ["program.govern", "binding.register", "promote", "rollback"],
      "automationOperations": ["model_program.dataset_release.seed",
                               "model_program.campaign.transition.queued"],
      "automationActorId": "<uuid of the pipeline's users row>" }
  ]
}
```

- The `aivo:platform-admin` issuer needs **no grant**: a delegation is bound
  to a human, an operation and a request, not to a workload scope.
- `platform-admin-jwks.json` is the platform-admin `JWT_PUBLIC_KEY` as a JWKS
  whose `kid` is the RFC 7638 thumbprint (or `PLATFORM_ADMIN_DELEGATION_KID`);
  `PRODUCTION_AUTH_MIGRATION.md` §9.6 has the one-line generator.
- A grant naming a human-only decision in `automationOperations`, a non-uuid
  `automationActorId`, an unknown operation id, or one without
  `program.govern` is refused at parse time (the gateway does not boot on it).

## 3. Delegation assertion (what the BFF mints per request)

```
x-aivo-human-delegation: <RS256 compact JWS, header {alg, kid, typ:"JWT"}>
{
  "iss": "aivo:platform-admin",
  "sub": "<platform user uuid>",
  "aud": "model-serving:human-delegation",
  "act": "model_program.campaign.transition.approved",
  "htm": "POST",
  "htu": "/api/model-serving/internal/model-program/campaigns/<id>/transition",
  "bh":  "sha256:<hex of the forwarded canonical JSON bytes>",
  "role": "PLATFORM_ADMIN",
  "sid": "<login session id>",
  "sut": "sha256:<hex of x-step-up-token>",
  "jti": "<uuid>", "iat": <now>, "nbf": <now>, "exp": <now + 60>
}
```

Verification order at the gateway (`human_delegation.verify_delegation`):
issuer entry present → signature/kid/rotation/revocation (shared with
workload tokens) → `iss` is the delegation issuer → `aud` exactly
`["model-serving:human-delegation"]` → `exp`/`nbf`/`iat` with bounded skew and
a 120 s ttl ceiling → `sub` uuid → `act` = route operation → `htm`/`htu` →
`bh` over the raw request bytes → `role` present → `jti` present, not revoked
→ step-up: `sut` present, equals the presented grant's digest → `jti`
consumed in the shared replay store → identity-svc
`/api/auth/step-up/verify-internal` accepts the grant (subject, role, `sid`,
scope `config:update`, single-use) → role holds the operation's capability →
body `actorId` (if any) equals `sub`.

## 4. Worker credential (what a standalone RunPod worker holds)

```
claim response:
  "workerCredential": { "token": "aw1.<payload>.<hmac>", "expiresAt": "<iso8601>",
                        "audience": "model-serving:campaign.run",
                        "campaignId": "<uuid>", "attempt": 1, "runnerId": "<runner id>" }
presented as:  Authorization: AivoWorker aw1.<payload>.<hmac>
payload:       {"aud","cid","att","rid","jti","iat","exp"}   (exp = min(lease x 4, 6 h))
```

Refusals proven: another campaign (403 `worker-credential-campaign-mismatch`),
stale attempt (403 `…-attempt-mismatch`), other runner id in the body (403
`…-runner-mismatch`), expired / foreign audience / tampered signature (401),
replay after `fail`/`complete` (401 `worker-credential-consumed`), governance
or read routes (401 `malformed-authorization`), gateway without the key (503
`worker-credential-key-unconfigured`). The RunPod account API key and the
static runner token never enter the Pod (`PRODUCTION_AUTH_MIGRATION.md` §9.5).

## 5. Audit (what a governance event records)

```
training_campaign_events.actor   = "user:<sub>" | "user-unverified:<id>" | "service:<workload subject>"
training_campaign_events.details = {
  "requestingHuman": "<sub>" | null,
  "requestingHumanVerification": "delegation" | "none" | "automation-grant",
  "requestingRole": "<role>",
  "executingService": "service:<workload subject>",
  "operation": "<operation id>",
  "delegationJtiDigest": "<16 hex>", "stepUpTokenDigest": "sha256:<hex>",
  ...evidence digests (configDigest / scorecardDigest / artifactDigest / receiptDigest)
}
log line model-serving-svc.auth  {"event":"human_delegation_decision", "outcome", "reason",
  "subject", "role", "operation", "executingService", "delegationJtiDigest",
  "stepUpTokenDigest" (truncated), "headerUser", "headerUserAgrees"}   — never a token
```

## 6. Executed results (local, this environment)

| command | result |
|---|---|
| `cd services/model-serving-svc && python -m pytest -q` | see the C02 report (new: `test_human_delegation.py`, `test_worker_credentials.py`, `test_bff_governance_separation.py`; the one pre-existing assertion `test_auth_negative_suite.py::test_campaign_runner_identity_is_narrow` pins the pre-C02 contract) |
| `cd services/model-serving-svc && ruff check src tests && ruff format --check src tests` | clean for every C02 file |
| `cd packages/security && pnpm test` | 154 pass (matrix pinned incl. `model_program.*`) |
| `cd apps/platform-admin && pnpm exec vitest run` | new `model-program-operations.test.ts` (9), `bff-model-serving-allowlist.test.ts` (33); `bff-model-serving-identity.test.ts` pins the pre-C02 contract |
| `cd apps/platform-admin && pnpm exec tsc --noEmit` | exit 0 |
| `cd ml && python -m pytest -q tests/test_campaign_client_auth.py tests/test_campaign_runner.py` | 6 passed, 1 skipped (+ inline worker-credential smoke: precedence, atomic rotation, env bootstrap, fail-closed) |

## 7. Not done here (operator / follow-up)

- Publish the `aivo:platform-admin` JWKS + issuer entry, set
  `IDENTITY_SVC_URL` / `INTERNAL_SERVICE_KEY` / `MODEL_SERVING_WORKER_CREDENTIAL_KEY`
  on the gateway, ensure `MODEL_SERVING_SVC_URL` ends in `/api/model-serving`,
  provision `users` rows for automation actor ids (§9.6 of the runbook).
- Wire `useStepUp` into the licence decide / revoke island (operation keys
  `model_program.approve` / `model_program.revoke`).
- Update the two pre-C02 contract tests named above.
