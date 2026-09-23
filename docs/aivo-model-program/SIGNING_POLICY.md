# Signing Policy — current authority vs historical verification (C10)

- **Policy file:** `ml/approvals/signing-policy.json` (`aivo.signing-policy/1`, names,
  versions and dates only — never key material; the loader refuses a document that carries any).
- **Code:** `ml/src/aivo_ml/signing_policy.py` (`SigningPolicy`, `policy_keyring`,
  `signing_identity_report`), `ml/src/aivo_ml/receipts.py` (`SigningKeyring.verify_only_versions`,
  `retired_versions`, `not_after`; `sign_receipt` / `sign_document` refuse a verify-only or retired
  version), `ml/scripts/check_signing_identity.py` (the workflow preflight).
- **Tests:** `ml/tests/test_signing_policy.py`, `ml/tests/test_receipts.py` (C10 section).
- **Status:** implemented and proven repository-locally. Whether the V4 secret is actually present
  in GitHub / RunPod / the operator host is `BLOCKED_REAL_ENV` until the preflight runs there.

## 1. What the policy says today

| Keyring | Env prefix | Active | Verify-only | Retired | Principal (who may hold it) | Projected into |
|---|---|---|---|---|---|---|
| `training-receipt` | `AIVO_TRAINING_RECEIPT_KEY_V` | **4** (2026-09-20) | 3 (compromised), 2 | 1 | `aivo-receipt-signing` | training Pods, operator host, `model-intake-gpu-qualification` |
| `serving-receipt` | `AIVO_SERVING_RECEIPT_KEY_V` | **1** | — | — | `aivo-model-inference-ro` | inference replicas, the ONE cache synchronizer (delivered under the env NAME `AIVO_TRAINING_RECEIPT_KEY_V1`, §1a of `RUNPOD_IDENTITIES_AND_STORAGE.md`) |
| `service-assertion` | `AIVO_SERVICE_ASSERTION_KEY_V` | **1** | — | — | `aivo-model-inference-ro` | inference replicas, gateway |
| `evaluation-suite` | `AIVO_EVALUATION_SUITE_KEY_V` | **1** | — | — | evaluation-registry custodian | operator host, evaluator |

The training-receipt history the numbers come from: V1 exposed in the 2026-09-06/07 sessions →
V2 active 2026-09-06 (`RUNPOD_IDENTITIES_AND_STORAGE.md` §5a); V3 active 2026-09-18 (the
`conftest.py` docstring still says so — it is superseded); the V3 value was found committed to the
repository root and V4 was minted 2026-09-20, with the four serving-scorecard verdicts and the
egress-posture record re-signed under V4 by their own reviewers at `504c1466f`
(`REDTEAM_REMEDIATION_LEDGER.md`, `MODEL_PROGRAM_TRUTH.json`). **No serving-key, assertion-key or
suite-key rotation is recorded anywhere in the repository**, so those stay at V1 — that is a fact
about the record, not a decision that they need none.

## 2. Authority is not verification

- **Current signing authority** is exactly one `activeVersion` per keyring. `policy_keyring`
  builds a `SigningKeyring` whose `active_version` is the policy's — never `max(keys)`. A missing
  active key in `real` / `ci` context is `SigningPolicyViolation("active-key-absent:<NAME>")`,
  never a fallback to an older key.
- **Historical verification** covers `verifyOnlyVersions` and, under
  `historicalVerification.allowRetiredForVerification`, `retiredVersions`. Records signed while a
  version was active remain verifiable; the version never signs again (`sign_receipt` /
  `sign_document` raise `active-version-verify-only:<n>` / `active-version-retired:<n>`), and a
  signature dated after the version's `verifyOnlySince` is reported as
  `verify-only-key-signed-after-cutoff:<n>`. That cutoff is a check on the signer-chosen
  `signedAt`: it catches an honest workload still signing with a rotated key, not a forger who
  backdates — see §3.
- **Never re-sign a human decision automatically.** `ml/scripts/resign_governance.py` refreshes
  only the HMAC block of tool-signed documents with a byte-identical payload proof and refuses a
  human rung without a written re-confirmation; the 2026-09-20 verdict re-signing was four
  reviewers re-affirming in fresh flows. Nothing in this policy re-signs anything.
- **Never revive compromised authority.** V3's value is readable in git history forever; the
  policy marks it `compromised` and verify-only. A future policy version may retire it entirely,
  never re-activate it. The 12 CC-02 measurement receipts signed under V3 on 2026-09-18/19 stay as
  historical evidence corroborated by git history and CI logs, never as forward-gating authority.

## 3. Honesty about HMAC (why "verify-only" is a policy fact)

An HMAC-SHA256 verification key **is** a signing key: any process that can verify a receipt can
mint one. "Verify-only" therefore cannot be a cryptographic property of the distributed secret. The
policy makes it real in two ways only:

1. **Refusal in code** — a keyring built under policy refuses to sign with a verify-only / retired
   version, and reports signatures dated after the cutoff.
2. **Exposure scoping** — each keyring is projected only into the workloads its principal is
   granted to (`PRINCIPALS` in `infra/runpod/aivo_runpod/config.py`, enforced by
   `DeploymentConfig.validate` / `validate_deployment_set`: `secret-not-held-by-principal`,
   `shared-signing-key-across-workloads`). Training holds training keys; serving holds serving
   keys; the serving replica can never hold `AIVO_TRAINING_RECEIPT_KEY_V<N>` bytes.

For **verifier-only consumers** — the gateway verifying training receipts, evaluators verifying
suites — the right design is asymmetric: ES256 detached signatures verified with the stdlib
verifier already in `services/model-serving-svc/src/model_serving_svc/jws_verify.py` (RS256/ES256,
public-key-only, no signing path). The policy records that as
`verifierOnlyDesign.status: "not-implemented"`; adopting it is the next step, and until then no
document may describe the symmetric keyrings as verify-only in the cryptographic sense.

## 4. Real-execution refusals (`policy_keyring`, contexts `real` and `ci`)

| Code | Meaning | Where |
|---|---|---|
| `active-key-absent:<NAME>` | the policy's active version is not in the environment | `real` raises; `ci` → CLI exit 2 `BLOCKED_REAL_ENV` + `gh secret set <NAME>` |
| `test-key-in-real-execution:<NAME>` | the value matches a `testKeyPatterns` entry (`^test-`, `^ci-`, `-not-a-secret$`, `^synthetic-`, …) | CLI exit 1 |
| `short-key-in-real-execution:<NAME>` | shorter than `minimumKeyLength` (32) — a placeholder | CLI exit 1 |
| `unknown-key-version-present:<NAME>` | a `<prefix><N>` the policy does not know (a rotation nobody recorded, or a stray secret) | CLI exit 1 |
| `active-version-verify-only:<n>` / `active-version-retired:<n>` | the ring is asked to sign with a rotated-out version | `SigningUnavailable` / `SigningRequired` |

Context `test` allows synthetic keys (the report still names them) and yields no keyring when the
active version is absent. **Every message carries the env NAME only** —
`test_signing_policy.py` runs the CLI in a subprocess and asserts that no key value, nor a prefix
of one, appears in stdout, stderr, the JSON report or the markdown summary.

## 5. The preflight the workflows run

```bash
python3 ml/scripts/check_signing_identity.py \
  --policy ml/approvals/signing-policy.json --context ci --keyring training-receipt \
  --out "$RUNNER_TEMP/signing-identity.json" --summary "$GITHUB_STEP_SUMMARY"
# 0 PASS · 1 FAIL (prohibited key) · 2 BLOCKED_REAL_ENV (active secret absent) · 4 refused
```

`model-intake-gpu-qualification.yml` projects every policy-known version into the preflight step
so the names-only report shows presence per version, then projects only V4 (active) and V3/V2
(verify-only) into the GPU job; the retired V1 is not a CI default. The three image lanes
(`model-serving-image-supply-chain.yml`, `model-runtime-proxy-supply-chain.yml`, the
training-image job) sign with cosign keyless and project **no** HMAC key at all — the serving
receipt keyring belongs to the serving replicas, not to a build lane.

The diagnostics report (`aivo.signing-identity-report/1`) per keyring: `activeVersion`,
`activeEnv`, `present`, `missing`, `verifyOnlyPresent`, `retiredPresent`, `unknownPresent`,
`testKeyNames`, `shortKeyNames`, `status` (`ok` · `active-absent` · `retired-only` · `test-key` ·
`short-key` · `unknown-version` · `empty`), `issues`, `operatorCommand`.

## 6. Rotation procedure (policy-driven; the value never touches argv, logs or the repo)

1. Mint the next version in the secret system (`openssl rand -hex 64`, never displayed):
   GitHub secret `AIVO_TRAINING_RECEIPT_KEY_V<N+1>`, the RunPod secret store, the operator env
   file. Add the same NAME to the training deployment templates' `secretRefs`.
2. Edit `ml/approvals/signing-policy.json`: bump `policyVersion`, set `activeVersion` to N+1, move
   N into `verifyOnlyVersions` with a `history` entry carrying `verifyOnlySince` (the rotation
   instant), record `rotatedAt`. Retire versions past the retention window into `retiredVersions`.
   Commit the policy — it holds no material.
   - Vault copy (`ops/vault/vault-model-plane-keys.sh`, P10 2026-09-23): the helper reads THIS
     policy and is policy-first for the two keyrings it holds (`training-receipt`,
     `evaluation-suite`). The default origin of a new version is step 1 (the secret system,
     outside Vault): after the bump, `import-key <keyring>` (`import-receipt` for the receipt ring)
     stores that value (hidden prompt; refuses short/test-pattern values and an existing field).
     Vault mints a version ONLY when the reviewed bump's new `history` entry records
     `"mintedIn": "vault"`; then `rotate-key <keyring>` mints exactly the new active version and
     `get` distributes it. Any other or unrecorded origin is refused — training-receipt V4
     (minted 2026-09-20 outside Vault) and evaluation-suite V1 (signing the registered edu-eval
     suites since 2026-08-29) are therefore imported, never minted: a second value under one version
     forks every signature made under it. It never mints a verify-only or retired version (the
     pre-P10 `ensure` minted `…_V1` into an empty KV path; the P10 revision still minted a fresh V4
     over a stored V1–V3 and a fresh evaluation-suite V1 — both refused since); `ensure` mints only
     `AIVO_EVALUATION_FINGERPRINT_KEY_V1`, which this policy lists as `notCovered` and no record has
     used, and refuses once the policy covers it. Values travel on stdin, never in argv. Proven by
     `node --test scripts/ci/__tests__/vault-model-plane-keys.test.mjs`.
3. Run the preflight in every projected environment (`--context real` on the operator host and the
   Pod, `--context ci` in the workflow). `BLOCKED_REAL_ENV` names the missing secret; `FAIL` names a
   prohibited one.
4. Prove: `pytest ml/tests/test_signing_policy.py` (current-only, legacy-only, mismatched, rotation,
   test-key and unknown-version cases) and a signed receipt from the new version verifying while a
   receipt dated after the cutoff under the old version is refused.
5. Revoke the old material at the provider after the retention window. **Do not** re-sign human
   decisions; if a tool-signed document must be refreshed, use `resign_governance.py` with its
   payload-identity proof and archive the superseded block outside the repository.
6. On compromise: step 1–3 the same day; mark the compromised version `compromised` in `history`
   (verify-only, never re-activated); re-confirmation of human decisions by their humans; record the
   incident (`REDTEAM_REMEDIATION_LEDGER.md` pattern).

## 7. Known stale references (out of this policy's file scope; listed for the integrator)

- `ml/tests/conftest.py` docstring: "V3 active since 2026-09-18" — superseded by V4 (2026-09-20).
- `infra/runpod/deployments/dual-model/aivo-ali-training-reasoner-a100.json` and
  `infra/runpod/deployments/aivo-ali-training-a100.json` `secretRefs` still name
  `AIVO_TRAINING_RECEIPT_KEY_V3`; the RunPod secret store holds V4 (ledger).
- `.github/actionlint.yaml` comment still describes the V1-only preflight.
- `ml/scripts/review_serving_scorecards.py` usage text still says `export AIVO_TRAINING_RECEIPT_KEY_V3=...`.
