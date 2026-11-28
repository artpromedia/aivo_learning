# Data Processing Agreement (DPA) — Approved Form

This is the approved Data Processing Agreement form between **Aivo AI Learning Technologies Inc.**
("Processor") and the customer institution ("Controller"). It is completed with the Controller's
details and executed alongside the District Agreement; where a separately executed District Agreement,
state-required data-privacy agreement, or order form conflicts with this form, the executed agreement
controls. The blank fields below are completed at execution — this form does not itself constitute an
executed agreement.

**Effective date:** ____________  **Controller:** ____________  **Processor:** Aivo AI Learning Technologies Inc., 1400 Van Buren Street NE, Suite 200, Minneapolis, MN 55413, USA

## 1. Subject matter & duration
Processor provides the AIVO adaptive learning service — the Aivo Adaptive Learning Engine, AI tutors,
and IEP/progress tooling — to students the Controller designates. This DPA runs for the term of the
underlying service agreement and survives until all Controller data is returned or deleted under §8.

## 2. Nature & purpose of processing
Delivery of adaptive instruction, progress monitoring, and IEP support for students designated by the
Controller. Processing is limited to these purposes. Processor does not sell Controller data, does not
use it for advertising, and does not use student personal information — or content derived from it,
whether or not names or identifiers have been removed — to train, fine-tune, or evaluate shared models
or systems (Processor's or any third party's), or to personalize another learner's experience.

## 3. Categories of data subjects & data
Students (including students with disabilities), guardians, and staff. Data: roster/identity records;
IEP records (present levels, goals, services, accommodations) where the Controller provides them;
progress and curriculum-based measurement data; learning interactions; authorized syllabus and
weekly-plan materials; and audit metadata.

## 4. Controller instructions
Processor acts only on the Controller's documented instructions and, under FERPA, as a "school official"
under the Controller's direct control performing an institutional function. Access is governed by role
and relationship, denied by default, and every administrative or support access to a student record is
recorded in a tamper-evident audit log.

## 5. Confidentiality & security
Processor maintains administrative, technical, and physical safeguards appropriate to the sensitivity
of the data, including: role-based, least-privilege, multi-tenant-isolated access; encryption in transit
(TLS) and encryption at rest for uploaded documents; input validation and rate limiting; redaction of
personal information from logs; multi-factor authentication for administrative access; and a
tamper-evident, append-only audit log. The current assurance status of each control (including the
in-progress SOC 2 Type II examination) is published on the AIVO Trust Center and is not represented here
as complete before its evidence exists.

## 6. Sub-processors
Processor's current sub-processors are listed in Schedule A and in the public AIVO Trust Center
sub-processor register, each bound by written confidentiality, use-limitation, and security obligations
consistent with this DPA. Processor gives the Controller advance notice of a new or materially changed
sub-processor with a right to object, as set out in the District Agreement.

## 7. Data-subject & parental rights
- **COPPA:** verifiable consent for children's data is recorded, auditable, and revocable, and gates
  child-facing processing. In the school context the school authorization basis applies.
- **FERPA:** the Controller owns and controls the education record. Processor logs access to each
  student record and supports the Controller's inspection, correction, export, and erasure requests,
  scoped to the specific student's records and the requester's current authority.

## 8. Retention, return & deletion
Processor retains Controller data only as long as necessary to provide the service, and purges transient
telemetry on a rolling schedule. On termination, or on the Controller's instruction, Processor exports
and deletes Controller data within the period set by the District Agreement (target 30 days), except for
the narrow categories Processor is required by law to retain and for de-identified data maintained under
§2's restrictions. Residual copies in encrypted backups are purged on the backup rotation. Processor
provides written certification of deletion on request.

## 9. Breach notification
Processor notifies the Controller of a confirmed personal-data breach affecting Controller data without
undue delay and within the timeframe required by the District Agreement and applicable law. Some state
student-data-breach laws require notice on a shorter or specifically defined schedule; where they apply,
that schedule governs rather than any general default. The notice states the known scope, impact, and
remediation, and Processor provides the information the Controller needs to meet its own obligations.

## 10. Audits
On reasonable notice and subject to the District Agreement, the Controller may request Processor's
security documentation, the current sub-processor register, and responses to security/privacy
questionnaires, and may conduct an audit consistent with the District Agreement without compromising the
security or confidentiality of other customers' data.

---
**Controller signature:** ____________ Date: ______  **Processor signature:** ____________ Date: ______

### Schedule A — Sub-processors
The current, itemized register (provider, purpose, data categories, region, retention, training
restriction) is published in the AIVO Trust Center and is incorporated here by reference. As of the
form's revision date it comprises:

| Sub-processor | Purpose | Location | Safeguards |
|---|---|---|---|
| Amazon Web Services, Inc. | Cloud hosting and storage | United States | Encryption at rest; access controls; AWS DPA incorporated |
| Anthropic, PBC | Tutor dialogue and Homework Helper, consent-gated (pseudonymized); not used for lesson generation | United States | No training on learner data (contractual); zero-retention API terms |
| Transactional email provider | Account and service notices to adults | United States | No learner content; contract being reconciled — see the Trust Center register for the current status |
| Functional Software, Inc. (Sentry) | Error monitoring (personal information scrubbed) | United States | No learner content; short retention |
| Expo (650 Industries, Inc.) | Mobile push notification delivery | United States | Device push tokens only; no learner content |

The email-provider row reflects the honest reconciling state recorded in
`docs/compliance/external-blockers.md`; it is finalized to a single named vendor at execution once the
Controller-facing configuration and executed vendor agreement are recorded.
