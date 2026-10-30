# Warm-capacity cost worksheet (SG-0)

Computed by `aivo_runpod.capacity_policy.cost_worksheet` from a
`aivo.capacity-cost-worksheet-input/1` document. Every quote must carry a
`verification` marker:

- **verified** — a current account quote, read at a named `observedAtUtc`;
- **estimated** — everything else: ADR 0023's historical table, a catalog
  read, a projection.

One estimated input marks the whole worksheet an estimate
(`totalIsEstimate: true`). **No rate in this repository is currently
verified**, so every output today is an estimate.

## Formula

```
monthly = Σ warm:     replicas × quoted USD/h × billing hours × duty cycle
        + Σ overflow: expected active hours × quoted USD/h × (1 + startup/drain overhead)
        + Σ storage/other verified monthly charges
```

Prefill/decode behavior, KV limits, bursts and tail latency make the
sizing side (`replicas ≈ ⌈peak admitted req/s × mean service s / safe
concurrent work per replica / target utilization⌉`) an estimate until the
SG-4 load measurements exist. N−1 requires enough **measured** capacity
after one replica is lost.

## Worked example (all inputs estimated)

Input: `cost-worksheet-input.example.json`. Output highlights:

| Line item | Formula | USD/month |
| --- | --- | ---: |
| Warm, default-tutoring | 2 replicas × $1.39/h × 730 h | 2,029.40 |
| Overflow, default-tutoring | 40 active h × $2.72/h × 1.15 | 125.12 |
| Weights network volume (300 GB) | fixed | 21.00 |
| **Total (estimate)** | | **2,175.52** |

The $1.39/h pod rate is ADR 0023's **historical** table (2026-08-27,
written for the 7B–8B era); the $2.72/h serverless rate is a 2026-10-30
catalog read (US-MO-1, low availability, **not** the target data center
and not an account quote). Neither authorizes anything; both exist only so
the shape of the bill is visible. Add the reasoner warm baseline as its
own lines only when that pool is approved and enabled.

## Boundaries that this worksheet cannot move

- The **$100 / four-hour qualification envelope**
  (`serverless_control.py`) is evaluation shutdown control only. Its
  accounting is conservative, not a provider-guaranteed cap or a final
  invoice (`providerCapGuaranteed: false`), and it never funds warm
  service. `cost_worksheet` reports it under a separate
  `evaluationEnvelope` key and refuses to mix it into warm line items.
- A monthly warm budget exists only when
  `capacity-policy.v1.json → classes.production.budgets.approved` is true
  with a number in `monthlyWarmUsd`; today it is not
  (`blocker:warm-budget-not-approved`).
- Reconcile estimated and reserved cost against the provider's own usage
  records before and after any paid run; billing delay and shutdown grace
  must be margined, never assumed away.
