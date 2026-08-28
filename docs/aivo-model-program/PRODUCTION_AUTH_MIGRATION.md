# Production Authentication Migration — Model Plane (Red-Team Foundation, P0 design)

- **Starting commit:** `22a45266b1bfbb93537ec2dbd99dae5425be44bf`
- **Status:** DESIGN ONLY. No production traffic, alias, deployment binding,
  DNS record, or credential was changed by this prompt.
- **Owner:** application-security engineer + ML platform engineer.

## 1. The finding

The model-serving gateway authenticates every privileged call — model
inference (`POST /api/model-serving/v1/{model_id}/invoke`), shadow invoke, and
deployment registration/rollback — with a **single static shared secret**,
`INTERNAL_SERVICE_TOKEN`, compared for byte-equality.

Evidence:

- `services/model-serving-svc/src/model_serving_svc/routes/invoke.py:71` —
  `_require_internal_token` returns 503 when the token is unset (fails closed)
  and 401 on mismatch; the only credential is the shared string.
- `services/model-serving-svc/src/model_serving_svc/routes/deployments.py:38` —
  identical `_require_internal_token`; the same shared string authorizes
  **registering a production deployment binding**.
- `services/ai-svc/src/ai_svc/services/self_hosted_route.py:384` — the caller
  sends the same `INTERNAL_SERVICE_TOKEN` as the `x-service-token` header.

A static shared token is acceptable for **local development** (a developer
running the two services on one host). As the **sole production control** it is
a P0 weakness:

1. **No per-caller identity.** ai-svc, an operator's `curl`, and a compromised
   sidecar all present the same string; the gateway cannot tell an inference
   caller from a deployment registrar, so the *registration* endpoints (which
   decide what carries production traffic) are only as strong as the most
   widely-distributed copy of one secret.
2. **No rotation without a flag day.** Rotating the secret requires every
   caller and the gateway to cut over simultaneously.
3. **Broad blast radius.** One leak (a log, an env dump, an image layer)
   grants full inference AND full deployment-registration authority until the
   secret is rotated everywhere.
4. **No expiry, no audience, no replay resistance.** The header is a bearer
   secret with none of the properties (short life, audience binding,
   caller identity) that limit the damage of a single capture.

This is tracked as gap `P0-AUTH-STATIC-TOKEN` in
`REDTEAM_GAP_LEDGER.json`.

## 2. Target posture

| Environment | Allowed model-plane auth |
|---|---|
| Local development | Static `INTERNAL_SERVICE_TOKEN` (unchanged). |
| Staging / Production | **One of**: (a) mesh **mTLS** with SPIFFE/SVID workload identity; (b) short-lived **signed service assertions** (JWT/PASETO, ≤5 min TTL, `aud=model-serving-svc`, `sub=<calling service identity>`, signed by a rotating key from the platform secret manager); (c) cloud **workload identity** (IRSA / GKE Workload Identity / equivalent) fronting the mesh. The static token is **refused** in production. |

Non-negotiables that already hold and must be preserved through the migration:

- The gateway **fails closed** when its production credential is unconfigured
  (it already returns 503 rather than serving open — keep that shape for the
  new verifier).
- The gateway remains the **only** application inference boundary; no new auth
  path may become a second entry point.
- Egress denylist/allowlist and the receipt gate are **orthogonal** to auth and
  stay in force regardless of which auth mode is active.

## 3. Migration plan (no production change in this prompt)

**Phase 0 — this prompt (done).** Document the finding; ledger it; add the
fail-closed production **configuration** validator
(`services/model-serving-svc/src/model_serving_svc/config_validator.py`) so an
unsafe *config* cannot boot in production. The validator deliberately does NOT
yet assert the auth mode (that assertion lands in Phase 3, once the verifier
exists) — this prompt makes no production traffic change.

**Phase 1 — dual-accept (additive, non-breaking).** Introduce
`AIVO_MODEL_AUTH_MODE` = `static` (default) | `assertion` | `mtls`. Add an
assertion verifier: parse a signed service assertion, check signature against
a JWKS from the secret manager, check `aud`, `exp` (≤5 min), and `sub` against
an allowed-caller list. In `static` mode behavior is byte-for-byte unchanged.
Callers begin sending BOTH a static token and an assertion; the gateway accepts
either. Ship behind a flag, off in production.

**Phase 2 — caller cutover.** ai-svc (and any other authorized caller) obtains
assertions from the platform identity broker / mints SVIDs; verify in staging
that every legitimate call presents a valid assertion while the static token is
still accepted. Measure: 100% of production-shaped calls carry a valid
assertion for a full soak window.

**Phase 3 — production enforcement (separate, gated change — NOT this prompt).**
Flip `AIVO_MODEL_AUTH_MODE=assertion` (or `mtls`) in production. Extend the
config validator with a `PROD-AUTH-STATIC` check: in production, `static` mode
(or an absent auth mode) is a fail-closed violation, so the service refuses to
run on the old posture. Rotate and scope the assertion signing key; retire the
shared secret from production secret stores. Rollback lever: `AIVO_MODEL_AUTH_MODE`
back to `static` re-accepts the token (kept working through Phase 3 for exactly
one rollback window, then removed).

**Phase 4 — decommission.** Remove static-token acceptance from staging and
production; keep it for local development only (guarded by `is_production()`).

## 4. Separation of duties (do in the same migration)

Split the single credential into two audiences so inference authority and
deployment-registration authority are no longer the same secret:

- `sub` / SVID for **inference** callers (ai-svc): may call `/invoke`,
  `/shadow-invoke`.
- `sub` / SVID for **release** callers (the promotion pipeline): may call
  `/internal/deployments`, `/internal/deployments/{id}/rollback`.

The gateway authorizes each route against the caller's identity, not a shared
bearer. A leaked inference credential then cannot register a production binding.

## 5. Acceptance criteria for the eventual production change (future prompt)

- Production refuses the static token (config validator `PROD-AUTH-STATIC`
  fails closed; a contract test proves it).
- Every accepted production call carries a verifiable, short-lived, audience-
  bound identity; assertions expire ≤5 min; replay outside the window is
  rejected.
- Registration and inference authority are distinct identities.
- A documented, tested rollback (`AIVO_MODEL_AUTH_MODE=static`) exists for one
  window, then the static path is removed.
- No learner/tenant payload, token, or assertion is written to logs.
