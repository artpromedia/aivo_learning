# Compliance policy & form engine — architecture

- Audited starting SHA: `8d468f61836ed76ebf967c225015595e24aca939` (origin/main)
- Owner: `services/iep-svc` (canonical) · contracts in `@aivo/iep-contracts`
- Persistence: `sped_compliance_packs`, `sped_compliance_results` (@aivo/db)
- Status vocabulary: `draft → legal_review → approved → scheduled → active → rolled_back | retired`

## Principle

Legal requirements are **versioned data, not code**. No UI component, model
prompt, or service module hardcodes a legal rule. A screen or schema existing
is never represented as legal compliance: compliance readiness is the pair
(reviewed policy pack, conformance evidence), and the platform reports
findings — never a legal-compliance *verdict* (agent refusal `POL-IDEA-COMPLY`).

## Layering

Every rule carries a `ComplianceRuleLayer`:

| Layer | Meaning | Can a district change it? |
| --- | --- | --- |
| `federal_baseline` | IDEA-derived baseline shipped with the platform | No — only supersede by a newer reviewed baseline version |
| `state_required` | State overlay (rules, forms, timelines) | Only via a new reviewed state pack version |
| `district_policy` | District extensions (stricter only) | Yes, through the district pack editor + legal gate |
| `recommended_practice` | Advisory; never blocks | Yes |

Overlay resolution: `federal_baseline ∪ state_required ∪ district_policy`,
with the constraint that an overlay may **tighten** (add requirements, shorten
timelines) but never **loosen** a lower layer. The resolver rejects a pack
whose rule contradicts a lower layer with a looser bound; such conflicts are
surfaced at import time, not silently resolved.

## Pack model

A pack version is an immutable row in `sped_compliance_packs`:

- identity: `jurisdiction` (e.g. `US`, `US-OH`, district id), `layer`,
  `version` (semver), `state`;
- provenance: `source_authority`, `source_citation`, `effective_start/end`,
  `legal_review` (approver name + role + date + source documents + limitations);
- content (`rules` jsonb): required sections, required team roles, timeline
  rules, consent rules, signature rules, meeting-notice rules,
  parent-participation documentation, excusal rules, PWN requirements,
  progress-report requirements, transition age, age-of-majority rules,
  applicable age ranges, eligibility categories, validation rules;
- forms (`forms` jsonb): state-form schema + export template references +
  translation requirements.

### Rule shapes (encoded in `@aivo/iep-contracts` conventions)

```
RequiredSectionRule   { ruleId, layer, section, appliesWhen?, severity }
RequiredRoleRule      { ruleId, layer, meetingType, role, excusable, severity }
TimelineRule          { ruleId, layer, startEvent: IdeaEventType, dueEvent: IdeaEventType,
                        days, calendar: 'calendar'|'school', pauses?, severity }
ConsentRule           { ruleId, layer, consentKind, requiredBefore: IdeaEventType, severity }
SignatureRule         { ruleId, layer, role, requiredFor, severity }
PwnRequirementRule    { ruleId, layer, requiredFields[], deliveryDays, severity }
ProgressReportRule    { ruleId, layer, cadence, deliveryRequired, severity }
ValidationRule        { ruleId, layer, target, predicate, message, severity }
```

`severity ∈ { blocking, required, advisory }`. Blocking rules gate lifecycle
transitions (e.g. activation); required rules produce open findings; advisory
rules inform.

## Federal baseline coverage (shipped pack `US/federal_baseline`)

Modeled and validated: PLAAFP; measurable annual academic and functional
goals; benchmarks/short-term objectives where required (alternate-assessment
learners); measurement method + progress-report schedule; special education;
related services; supplementary aids and services; program modifications;
supports for school personnel; participation with nondisabled peers; LRE +
nonparticipation explanation; state/district assessment accommodations;
alternate-assessment rationale; projected service start date, frequency,
location, duration; transition assessment + measurable postsecondary goals +
transition services + courses of study (by transition age); age-of-majority
notice; and the five special factors (behavior, limited English proficiency,
Braille, communication, assistive technology).

The shipped baseline is marked `state: draft` until a named human reviewer
approves it through the legal gate. **The platform never ships a pack in
`approved` state.**

## Timeline engine

`sped_idea_events` is the discrete event log (`IdeaEventType` vocabulary).
The engine:

1. On every event insert, evaluates the active pack's `TimelineRule`s:
   an event matching `startEvent` opens a deadline
   (`startsDeadline: { timelineRuleId, dueDate }`); an event matching
   `dueEvent` closes it (`satisfiesDeadline`).
2. Day math honors the rule's calendar (`calendar` vs `school` days — school
   calendars come from the district calendar source) and pause conditions
   (e.g. parent-consent wait states) declared on the rule.
3. Open deadlines project into read models (district calendar, school queues,
   case-manager next actions) and publish `iep.timeline.deadline_at_risk`
   through the outbox as thresholds approach.
4. State overlays change timeline rules **by activating a new pack version**
   — no code deploy. Recomputation on activation is a batch job with a
   receipt; existing satisfied deadlines are never retroactively reopened
   without a finding.

## PWN builder

`sped_prior_written_notices` is typed (`IepPriorWrittenNotice`): action
proposed/refused, explanation, evidence relied upon, procedural-safeguards
statement, assistance resources, options considered + rejection reasons,
other factors, effective date, issuing agency, language, translation
evidence, linked version/recommendation, author, reviewer, delivery receipt.

- AI may draft the narrative **only** from completed typed fields
  (`pwn_drafting` mode reads the typed row; the model receives no free-form
  learner context in this mode).
- AI must not create missing facts: `validatePwnReadyForIssuance` blocks
  narrative release while any required field is empty, naming each field.
- Issuance requires an authorized human author **and** reviewer countersign;
  the issuing mutation rejects service accounts and agent actors.
- Machine translation of a PWN requires human review before delivery
  (`machine_translated` ≠ `human_reviewed` — distinct states, both stored).

## Conformance evidence

Every pack version ships with a conformance suite: golden IEPs that must
pass, deliberately defective IEPs that must fail with the exact expected
`ruleId`s, and timeline scenarios with expected due dates.
`sped_compliance_results` stores each evaluation bound to
`(compliancePackId, version, ruleId, planId, versionId)` so district
dashboards report findings against an identified pack version, never a bare
"compliant" flag.

## Legal review gate

Pack activation requires:

1. `legal_review.approver` — a typed human name + role (service accounts and
   AI actors are rejected at the API layer);
2. approval date, source documents, effective period, jurisdiction,
   limitations;
3. a passing conformance run recorded against the exact pack version;
4. an activation receipt (`compliancePack.activated` audit event + outbox
   event `iep.compliance_pack.activated`).

Activation schedules migration tasks for affected IEPs (findings, not
edits): **nothing in any learner's IEP is auto-edited by a pack change.**

## Rollback

Packs roll back by activating the prior version (state `rolled_back` on the
faulty one, with reason). Findings computed under the faulty version are
retained and marked with their pack version; recomputation under the restored
version produces a new receipt.
