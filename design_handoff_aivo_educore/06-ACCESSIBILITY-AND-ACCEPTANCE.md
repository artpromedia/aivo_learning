# Accessibility Annotations & Claude Code Acceptance Checklist

## Accessibility (WCAG 2.2 AA)
- One h1 per screen (Fredoka 28); section headers follow order; tables carry real <th> scope.
- Status = dot/icon + word chip everywhere (never color alone); route-mix and stage bars carry role="img" + aria-label with the percentages/verdicts in words.
- Focus visible: 2px purple outline offset 2 (repo :focus-visible tokens); dialogs are role=alertdialog aria-modal with focus trap, Esc closes, focus returns to invoker.
- Confirm buttons stay disabled until armed; disabled state announced via aria-disabled + reason in accessible description.
- Live updates: aria-live=polite for stat refresh; assertive only for kill/incident banners. Reduced motion: all pulses/transitions off under prefers-reduced-motion (already in stylesheet).
- Tables support keyboard row activation (tabindex=0 rows, Enter opens drawer); drawers/dialogs ≥ 44px touch targets on controls; zoom to 200% reflows (rail/drawer nav below 1280/1024 per repo doc 11).
- Lineage is rendered twice: visual chain AND a real table — the diagram is aria-hidden duplicate content.
- Charts/bars always pair with numeric text; diffs (before → after) are text, monospace, order stated.

## Localization
Control plane is English-only by documented policy (copy decision 04.3) — all strings centralized (copy.ts pattern) so the decision stays reversible. Dates UTC, explicit "UTC" suffix; numbers tabular-nums en-US.

## Claude Code acceptance checklist
1. Nav group renders only consoles the role may see (server-filtered); auditor sees ReadOnlyPill and zero mutation controls.
2. Every metric shows source + read time; a failed read renders "Unavailable — It is not zero." with Retry; unknown wire shape → unavailable, never empty table.
3. not_run / insufficient_evidence block promotion actions server-side AND render BLOCKING chips.
4. DISQUALIFIED candidates show no aggregate score anywhere (grep for aggregate on disqualified id must fail).
5. Promotion confirm shows all 12 contract fields; confirm disabled until reason ≥8 + typed phrase + distinct second approver; server re-validates.
6. Every mutation writes an audit event with actor, role, before/after, reason, correlationId; receipt renders from response only.
7. Kill/rollback reachable in ≤2 clicks from Overview and Deployments; never behind a promotion-gated path.
8. Routing schema rejects sensitive-attribute predicates; no client-supplied model override parameter exists in any API.
9. IEP-class task routes refuse artifacts lacking current IEP certification regardless of canary percent.
10. Aggregate "N tutors ready" claims computed from exact per-tutor states; 12/14 must render as 12 of 14.
11. Learner/parent surfaces never receive provider names, digests, GPU or ranking data (response allowlist test).
12. Failed audit delivery blocks further high-risk operations until acknowledged (COPY.audit.failed flow).
