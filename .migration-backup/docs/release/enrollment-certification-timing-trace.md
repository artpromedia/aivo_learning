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
|            1:40–1:51 | 12 synthetic allowed/denied requests, one per second                    | Pass   |
|            1:40–1:51 | P11 timestamp checks run alongside each synthetic request               | HOLD   |
|        Not simulated | Complete route-receipt collection and final P11 over that receipt set   | —      |
| 4:59.999 after issue | Permit request-time expiry check                                        | Fresh  |
| 5:00.000 after issue | First permit-expiry check                                               | HOLD   |

The exact maximum integer latency that passes is **299,999 ms**. At
**300,000 ms**, the first failing check is
`certification window expired, future or too long` (the permit's exclusive
expiry boundary). P01 and P11 source freshness is checked separately against
`freshness.preMutationVerdictMaxAgeHours`, measured at permit `issuedAt`; it
does not define the five-minute request-time boundary.

The P11 fixture exercises the enrollment-runtime consumer's signed-permit
timestamp and route-receipt freshness branches, but intentionally omits the
canonical route report inventory. It does not simulate complete receipt
collection or a final P11 over a receipt set. The simulated requests fit
inside the five-minute permit window; the result is still not a satisfied P11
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
