# Enrollment certification timing trace

**TEST, NOT LAUNCH EVIDENCE.** This is a simulated-clock boundary proof using
the certification and P11 consumers with synthetic fixtures. It is not an
approval, deployment, issuer, worker, or public-traffic observation.

## Protected ordering

Approval is granted to the candidate-bound `CERTIFICATION_ONLY <plan sha>`
plan **before P01 or P11 exists**. The plan binds the candidate, repository,
manifest, policy, catalog, configuration, requirements, matrix, fixtures,
scope, and services; it does not pin a future P01/P11 run ID or digest.

After approval, one protected issuer job resolves the latest candidate-matching
P01 and P11 Actions runs, verifies both artifacts, performs the read-only
post-rollout evaluator check, and emits both service permits. The permit files
use distinct web and billing keys.

## Protected run

| Order / elapsed time | Phase                                                                   | Result |
| -------------------: | ----------------------------------------------------------------------- | ------ |
|   Before source runs | Protected plan approved; P01/P11 IDs and digests unpinned               | Ready  |
|                 0:00 | P01 produces signed `PHASE_PASS`                                        | Fresh  |
|                 0:30 | P11 produces qualified full-coverage `HOLD`                             | Fresh  |
|                 0:40 | One protected issuer re-evaluates live evidence and issues both permits | Fresh  |
|                 1:40 | Mounted secrets synchronize to workers (~60 seconds)                    | Fresh  |
|                 1:40 | 12 allowed/denied requests; source age is measured from `issuedAt`      | Pass   |
|                 1:40 | Route receipts are collected and bound to both permits                  | Pass   |
|                 1:40 | Final P11 consumes the complete receipt set                             | HOLD   |
| 4:59.999 after issue | Permit request-time expiry check                                        | Fresh  |
| 5:00.000 after issue | First permit-expiry check                                               | HOLD   |

The exact maximum integer latency that passes is **299,999 ms**. At
**300,000 ms**, the first failing check is
`certification window expired, future or too long` (the permit's exclusive
expiry boundary). P01 and P11 age checks still allow an age of exactly five
minutes; the permit expiry check fails first.

The P11 fixture exercises the enrollment-runtime consumer's signed-permit
timestamp and route-receipt freshness branches, but intentionally omits the
canonical route report inventory. The realistic sequence fits inside the
five-minute permit window; the simulated result is still not a satisfied P11
condition or a certificate GO.

## Required failure boundaries

The negative timing cases remain exact and fail closed:

- request age **≥ 5 minutes from permit.issuedAt** → `certification window expired, future or too long`;
- P01/P11 older than the existing requirement-declared freshness at issuance → `latest P01/P11 source exceeds requirement-declared issuance freshness`;
- replayed nonce → `certification nonce already used`;
- tampered digest → `certification permit integrity invalid`;
- a plan that pins P01/P11 → `approved exact production fixture plan/candidate/protected source required`.

These are synthetic checks only and retain the **TEST, NOT LAUNCH EVIDENCE**
label above.

## Realistic timing and stale-source boundary

|                                                                 Timing case | Earliest observed boundary         | Result                                                                                     |
| --------------------------------------------------------------------------: | ---------------------------------- | ------------------------------------------------------------------------------------------ |
|              2 min approval, then P01 → P11 → one issuer; ~60 s secret sync | First request ~1:40 after issuance | Pass; full 12-request sequence and final P11 receipt evaluation fit inside permit validity |
| P01 or P11 older than `freshness.preMutationVerdictMaxAgeHours` at issuance | Issuer source-freshness check      | HOLD; no usable permit is issued                                                           |

Approval can happen before either producer run; waiting for approval no longer
ages the P01/P11 source evidence. Source freshness is still enforced at
issuance, and request-time permit expiry is still enforced against current
time. Neither boundary is hidden by extending the permit.
