# Runbook — model failure / AI degradation

Scope: ai-svc outage, elevated invalid-output rate, provider incident, or a
district exercising its no-external-provider policy.

## Automatic behavior (verify, don't improvise)

- iep-svc's agent orchestrator degrades to **deterministic mode** on any
  `ModelUnavailableError` or tenant policy block: reads, progress review,
  and evidence review keep working from structured records, labeled
  "template from structured data, no AI generation"; drafting modes refuse
  honestly. No agent path fabricates.
- Invalid model output (citation failures, dispositive language) never
  renders: the turn degrades to deterministic output with the failure in
  `policyVerdicts` — this is by construction, not operator action.
- ai-svc's own fallback chain and routing receipts record what was tried.

## Operator actions

1. **Confirm scope** — ai-svc health, provider status, invalid-output rate
   on the iep-agent turn route, per-tenant budget 429s.
2. **Kill switch** (per tenant or global): disable model turns for the IEP
   agent via the tenant AI policy. Effect is immediate; deterministic mode
   takes over. Use when output quality is suspect, not just availability.
3. **Communicate**: status page entry; district admins see the honest
   degraded state in-product — do not suppress the banners.
4. **Recovery**: re-enable; run the agent evaluation smoke subset (refusals,
   citation gate, abstention) before announcing full service; check the
   turn-record stream for any turn that rendered during the incident window
   and verify its policy verdicts.

## Never

- Never bypass output validation to "restore service".
- Never replay failed model turns automatically — users re-ask; turn
  request keys keep replays idempotent.
- Never present cached AI answers as fresh (data-freshness stamps are part
  of the envelope).
