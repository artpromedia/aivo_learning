# Runbook — state compliance-pack rollout

Scope: importing, testing, legally reviewing, and activating a state (or
district) compliance pack. Authority: `compliance:manage`; legal approval by
the district/state-authorized reviewer — a typed human name; AI actors and
service accounts are rejected by the API.

## Procedure

1. **Import** the pack version (`draft`). The resolver validates layering:
   an overlay may tighten a lower layer, never loosen it; violations are
   listed at import, not auto-resolved.
2. **Conformance run** — execute the pack's suite: golden IEPs must pass,
   defective fixtures must fail with the exact expected ruleIds, timeline
   scenarios must produce the expected due dates. A failing suite blocks the
   legal-review transition.
3. **Legal review** — the authorized reviewer approves with name, role,
   date, source documents, effective period, jurisdiction, limitations.
   Store the review artifacts on the pack. The platform never marks a pack
   `approved` on its own.
4. **Schedule** activation with an effective date. Activation:
   - recomputes timelines and section requirements as FINDINGS on affected
     IEPs (nothing is auto-edited);
   - creates migration tasks for case managers where new requirements are
     unmet;
   - emits `iep.compliance_pack.activated` + audit events.
5. **Monitor** the findings burn-down on the district dashboard.

## Rollback

Activate the prior pack version (`rolled_back` state + reason on the faulty
one). Findings computed under the faulty version stay, labeled with their
pack version; recomputation issues a new receipt. Timeline deadlines already
satisfied are never reopened silently — reopened obligations appear as
findings with the pack-change reason.
