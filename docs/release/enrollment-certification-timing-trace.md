# Enrollment certification timing trace

**TEST, NOT LAUNCH EVIDENCE.** This is a simulated-clock boundary proof using
the certification and P11 consumers with synthetic fixtures. It is not an
approval, deployment, issuer, worker, or public-traffic observation.

## Zero-latency run

| Timestamp from P01 `generatedAt` | Phase                                                  | Result |
| -------------------------------: | ------------------------------------------------------ | ------ |
|                             0:00 | P01 generated; P11 HOLD assessment recorded            | Fresh  |
|                             0:00 | Protected plan variables pin P01/P11 IDs and digests   | Fresh  |
|                             0:00 | Web issuer queued, approved, and issued                | Fresh  |
|                             0:00 | Serialized billing issuer queued, approved, and issued | Fresh  |
|                             0:00 | Permit installed on every worker                       | Fresh  |
|                             0:00 | Runtime observation begins                             | Fresh  |
|                             0:00 | 12 allowed/denied requests; each checks P01/P11 age    | Pass   |
|                         4:59.999 | P11 permit and route-timestamp freshness checks        | Fresh  |
|                         5:00.000 | First permit-expiry check                              | HOLD   |

The exact maximum integer latency that passes is **299,999 ms**. At
**300,000 ms**, the first failing check is
`certification window expired, future or too long` (the permit's exclusive
expiry boundary). P01 and P11 age checks still allow an age of exactly five
minutes; the permit expiry check fails first.

The P11 fixture exercises the enrollment-runtime consumer's signed-permit
timestamp and route-receipt freshness branches, but intentionally omits the
canonical route report inventory. The simulated freshness result is not a
satisfied P11 condition or a certificate GO.

## Realistic latency runs

|             Approval latency | Pod rollout / installation | Earliest observed boundary                                                                                      | Result                                 |
| ---------------------------: | -------------------------: | --------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 2 min per issuer, serialized |                      3 min | First runtime request at 7:45 (after 20 s plan update, 5 s web queue, 5 s issue, 10 s billing queue, 5 s issue) | HOLD: expired permit and stale P01/P11 |
|          10 min web approval |                     3+ min | Web issuer check at 10:25, before issuance                                                                      | HOLD: stale P01/P11; no usable permit  |

The realistic rows model web issuance followed by serialized billing issuance,
installation on every worker, runtime observation, and the same 12-request
sequence. The 5-minute freshness rule is intentionally fail-closed; neither
approval latency nor rollout latency is hidden by extending the permit.
