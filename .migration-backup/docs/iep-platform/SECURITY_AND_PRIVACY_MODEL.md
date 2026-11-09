# Security & privacy model — canonical IEP platform

- Audited starting SHA: `8d468f61836ed76ebf967c225015595e24aca939` (origin/main)
- Scope: `services/iep-svc`, `@aivo/db` `sped_*` tables, the IEP Agent, and
  every client projection (web, mobile, exports).

## Authorization model

Authority is **relationship-derived, not role-name-derived**. A role grants a
capability *class*; an ACTIVE relationship on a specific learner grants the
capability *instance*. Revoking the relationship deactivates access without
touching the role. Every child-level request is evaluated against ALL of:

1. **Tenant scope** — hard boundary; cross-tenant is unreachable, not merely
   denied (queries are tenant-keyed at the storage layer).
2. **District / school scope** — staff resolve through a DURABLE,
   DB-backed assignment (`school_admin_assignments` via
   `requireDurableSchoolScope`), never the role name and never free
   selection; aggregate queues are scoped the same way as identified rows.
   District/platform administrators reading identified rows must carry an
   audited `x-support-reason`.
3. **Learner relationship** — guardianship, ACCEPTED teacher/therapist
   links, named case manager, ACTIVE team membership
   (`sped_team_memberships.relationshipBasis`), service assignment
   (`sped_service_prescriptions.providerId`), or learner-self.
4. **Caseload** — provider/therapist access requires a prescription joined
   to the ACTIVE version whose effective window contains today
   (`activePrescriptionIds`); draft-only, superseded, future and expired
   prescriptions grant nothing; **tenant-wide therapist access is removed**.
5. **Purpose** — requests carry a purpose binding (agent mode, read-model
   route); a provider reading family communication history fails purpose
   check even with a valid relationship.
6. **Field/section sensitivity** — projections exclude by classification
   (below), enforced server-side; nothing is "hidden with CSS".
7. **Temporal access** — invited specialists hold time-boxed memberships
   (`expiresAt`); expiry deactivates without human cleanup.
8. **Parent / eligible-student rights** — guardian-only consent; rights
   transfer at the age of majority moves consent/record authority to the
   student per the active compliance pack; non-guardian caregivers hold
   `advisory` relationships (view family projection + submit input, never
   consent).

**Action policy (design handoff 2026-09, S1).** Every legal mutation names
one action from the versioned enum in
`services/iep-svc/src/lib/iep-actions.ts` (`IEP_ACTION_POLICY_VERSION`) and
passes `authorizeIepAction`. The matrix is the law: a case manager authors,
coordinates and activates; a SPED lead / school admin bootstraps the first
case manager and manages the team but never authors or activates; classroom
teachers, therapists and team members read the implementation projection,
acknowledge responsibilities, record assigned observations/services and
raise blockers — nothing legal. Approval-class actions (`notice.issue`,
`progress.release`, `recommendation.decide`) require a plan-specific
`canApprove` capability, never a role. Every denial answers the same stable
code (`IEP_CAPABILITY_REQUIRED`) and message whether or not the record
exists, and writes `IEP_ACCESS_DENIED` to the audit log.

Platform administrators receive **operational aggregates by default**.
Child-record drilldown requires the explicit `iep:drilldown` permission,
fails closed, and writes an audit event *before* render.

**Break-glass**: where district policy requires it, a controlled break-glass
grant exists — time-limited, reason-required, dual-logged (grant + every
read), and reported to the district audit export. There is no silent
override path.

## Data classification & projections

Every canonical row carries `data_classification`:

| Classification | Examples | Who can read |
| --- | --- | --- |
| `iep_legal_record` | plans, versions, goals, services, meetings, notices | team-scoped staff; parent/student projections |
| `evaluation_material` | assessments, evaluation evidence | evaluator + team roles with purpose |
| `family_communication` | parent input, participation attempts | case manager, SPED lead, parent |
| `clinical_note` | provider session notes | authoring provider + clinical supervisor ONLY — never the IEP record, never parent/teacher views |
| `operational_aggregate` | counts, rates, queue depths | role-scoped dashboards; suppression below cohort floor |

Audience projections are computed server-side per the design handoff
(`02-roles-and-permissions.md`): the parent projection excludes internal team
notes, unreleased drafts, clinical documentation, staff performance data, and
model internals; the general-ed teacher projection includes only the current
version identity, their responsibilities, linked goals,
accommodations/modifications/aids, assessment supports, communication
supports, contacts, and change alerts; district aggregates contain no learner
identifiers in charts, tooltips, or exports until an authorized, audited
drilldown; sensitive aggregates apply cohort suppression (floor: n<10
renders the suppression reason, never the count).

## Data controls

- **Encryption**: at rest (storage layer) and in transit; source documents in
  encrypted object storage with signed, expiring access URLs; key rotation on
  the platform schedule.
- **No PII in logs**: log scrubbing conventions apply; learner identifiers in
  service logs are ids only, never names; agent turn logs store digests of
  tool inputs, not raw child data.
- **Export controls**: every export (records, reporting, transfer packet)
  is permission-checked, receipted, and watermarked with requester + time;
  parent record copies are free of charge and logged.
- **Legal hold / retention / correction / erasure**: rows carry
  `retention_class`; legal records follow `legal_record_retention` (state
  retention schedules via compliance pack); corrections append with lineage
  (never overwrite); erasure only where legally permissible and never for
  the legal record within its retention period.
- **Access logs**: parent and eligible-student **access logs are themselves
  accessible** to the family (who saw my child's record); district audit
  export covers all child-level reads.

## AI governance

- **Purpose-scoped context, minimum necessary**: the agent session executes
  typed read tools under the requesting user's authority; the model receives
  purpose-scoped extracts only — never database access, never full-record
  dumps, never another learner's data.
- **No training on IEP data by default**: raw IEPs, evaluations, diagnoses,
  parent communications, and learner identifiers are excluded from model
  training. Nothing in the runtime request path lands in a training corpus.
  A dataset may only be authorized through a separately approved legal,
  consent, de-identification, and data-governance process — and no such
  dataset exists in this repository.
- **No hidden chain-of-thought**: `sped_agent_turns` structurally has no
  scratchpad column; the stored record is reason codes, evidence refs, tool
  receipts, policy verdicts, and the concise user-facing explanation.
- **Versioning**: every response binds model, model version, deployment,
  hosting mode, prompt version, agent profile version, compliance-pack
  version, contracts version (see `AgentResponseEnvelope`).
- **Safety gates**: output validation (`validateAgentTurnResponse`) enforces
  the citation gate and refusal consistency; the dispositive-language gate
  rejects eligibility/diagnosis/placement/entitlement determinations;
  prompt-injection defense treats all evidence extracts as data (delimited,
  never instructions) and the action/tool vocabulary is closed.
- **Routing**: per-tenant AI policy selects hosted vs self-hosted routing;
  a district policy prohibiting external providers is enforced at the
  routing layer with receipts; `ai-svc` unavailability degrades to the
  deterministic fallback (labeled, non-AI), never to silence.
- **Kill switch**: per-tenant agent disable flag stops model turns
  immediately; read paths and deterministic summaries remain.
- **Incident reporting**: agent policy violations (a blocked dispositive
  output, a citation failure, an attempted out-of-scope tool call) raise
  operator alerts and are queryable per tenant; per-function scorecards bind
  to git SHA + model + prompt + corpus hashes (Phase 12).

## Signatures & consent integrity

- Signatures bind to the exact immutable `versionId` + `versionHash`;
  content changes void open signatures (records preserved, re-request
  issued). A signature is never treated as consent unless the signed
  language itself establishes consent (`consentEstablishing`).
- Consent is guardian-only (eligible student after rights transfer);
  grant/decline carry equal UX weight; decline triggers the PWN path;
  revocation is always available and recorded.
- Step-up authentication applies to signing and consent capture; IP and
  user-agent are stored as hashes.

## Threat notes

- **Cross-tenant**: enforced at query construction; E2E proves cross-tenant
  reads fail (Phase 12 scenario 26).
- **Unassigned provider**: proven denied (scenario 27).
- **Prompt injection via evidence**: evidence extracts are fenced as data;
  citation validation rejects ids not returned by tools, so injected
  "citations" cannot fabricate provenance.
- **Model output as decision**: no agent path mutates the legal record; the
  apply saga runs only from a human decision row with authority checks.
