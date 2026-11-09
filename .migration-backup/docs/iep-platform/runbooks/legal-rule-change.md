# Runbook — legal rule change (no code deploy)

Scope: a state changes a timeline, required section, consent rule, form, or
transition age mid-year.

## Procedure

1. Author a new pack VERSION in the affected jurisdiction's layer (packs are
   immutable; there is no in-place edit). Timeline day counts, section
   requirements, roles, consent/signature/PWN/report rules, and form schemas
   are all pack data — none require a deploy.
2. Record the source authority + citation + effective dates on the version.
3. Run the conformance suite; extend it with fixtures for the changed rules
   (a rule change without a conformance fixture is not done).
4. Legal review by the authorized reviewer (typed human name — see
   state-pack-rollout.md).
5. Schedule activation for the regulatory effective date. Early activation
   is allowed only with the reviewer's recorded direction.
6. On activation: recomputation runs as findings + tasks; nothing auto-edits
   any IEP. Satisfied deadlines are not retroactively reopened; newly
   applicable obligations appear as findings with the pack-change reason.
7. Communicate to district SPED admin: the dashboard's findings view filtered
   by the new pack version IS the change-impact report.

## If the change cannot be expressed as pack data

That is a platform gap: file it, and do NOT approximate legal behavior with
a workaround in prompts or UI copy. The interim state is: the pack carries
the rule as `advisory` with the citation, the dashboard shows it as a
manual-tracking obligation, and engineering ships the engine extension with
its own conformance fixtures before the rule is promoted to `blocking`.
