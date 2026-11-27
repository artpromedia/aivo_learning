# Aivo Trust Center

**Version:** 3.2 · **Last updated:** November 2, 2026

One page, every assurance claim, each with its real status. We never show a completion badge before completion, and we say what is still underway instead of implying it is done.

<a id="labels"></a>
## How we label claims

- **Independently verified.** An external party examined it and issued a report.
- **Internally tested.** We test it ourselves and publish results and limitations.
- **Contractual.** A binding agreement requires it.
- **Self-assessed.** Our own assessment, not yet examined by anyone else.
- **In progress.** Underway, not complete.
- **Planned.** Committed, not started.

<a id="assurance"></a>
## Assurance status

| Program | Status | What that means today |
|---|---|---|
| SOC 2 Type II | In progress | The observation window is underway and the report is expected in Q4 2026. No completed SOC 2 report exists today, and we do not claim one. |
| Independent penetration test | Planned | A summary will be available to schools and districts under NDA after the test completes. We do not claim independent security testing today. |
| WCAG 2.2 AA | Internally tested | Our target standard. We publish tested assistive-technology combinations and known limitations on the [Accessibility](/accessibility) page. |
| Accessibility Conformance Report (ACR) | Planned | An ACR will be published after an external accessibility audit. No ACR is available today. |
| COPPA practices | Contractual + self-assessed | Consent-first accounts for children under 13. Details in the [COPPA notice](/coppa). We do not claim safe-harbor certification. |
| FERPA practices | Contractual + self-assessed | District data stays district-controlled under district agreements. Details in the [FERPA notice](/ferpa). |

<a id="subprocessors"></a>
## Subprocessor register

These are the vendors that process service data on our behalf. We give schools and districts 30 days' notice before adding a subprocessor or materially changing what one processes. To receive change notices, email **compliance@aivolearning.com** with the subject "Subscribe to subprocessor changes".

| Provider | Service | Data processed | Data subjects | Region | Retention | AI training |
|---|---|---|---|---|---|---|
| Amazon Web Services, Inc. | Cloud hosting and storage | All service data (encrypted) | Learners, parents, staff | United States (us-east-1, us-west-2) | Life of contract plus 30-day deletion | Not used for AI |
| Anthropic, PBC | Tutor dialogue and Homework Helper (consent-gated; not used for lesson generation) | Pseudonymized lesson context, no learner names | Learners (pseudonymized) | United States | Zero-retention API terms | Training prohibited by contract |
| Stripe, Inc. | Payment processing | Payment details, billing contact | Parents, districts | United States | Per financial regulation | Not used for AI |
| Twilio Inc. (SendGrid) | Transactional email (pending activation) | Email address, message content | Parents, staff | United States | 30 days of logs | Not used for AI |
| Functional Software, Inc. (Sentry) | Error monitoring | Diagnostics with personal information scrubbed before send | None (pseudonymous) | United States | 90 days | Not used for AI |
| Expo (650 Industries, Inc.) | Mobile push notification delivery | Device push tokens | Parents, staff, learners | United States | Until the device unregisters | Not used for AI |

<a id="ai-governance"></a>
## AI and data governance

- The Aivo Adaptive Learning Engine decides what to teach, how to adapt it, and which approved supports to use. The Aivo tutors turn that decision into a clear, encouraging learning experience.
- Aivo does not operate a proprietary foundation model in production.
- Model providers are contractually barred from training on learner data.
- Private learner records and content derived from them are never used to train shared systems or to personalize another learner's experience; removing names does not lift this rule.
- Aivo never infers emotions and never makes diagnoses. It works from observable learning signals: practice results, response patterns, chosen breaks, and supports adults approve.
- Solo work and helped work are never blended into one score.

<a id="your-controls"></a>
## Your controls

The Virtual Brain is a governed learner profile your family reviews, corrects, exports, and can delete. Every profile entry shows its source, its contributor, and its freshness, and parent corrections are reviewed rather than silently applied. Export and deletion are available from the parent privacy settings, and institutional data rights are governed by district agreements.

<a id="reliability"></a>
## System status

Live service status, incidents, and maintenance windows are published on the [status page](https://help.aivolearning.com/status). Incidents that affect lessons are also disclosed inside the learning experience, honestly, when they happen.

<a id="research"></a>
## Research grounding

Aivo's methodology draws on published, peer-reviewed learning-science research. We do not claim institutional partnerships or endorsements, and we will name a research relationship only when a formal agreement exists.

<a id="dpa"></a>
## Data processing agreements

Schools and districts can request our Data Processing Agreement and state-specific student-privacy addenda at **compliance@aivolearning.com**. For institutional data, executed district agreements control over our general terms.

<a id="contact"></a>
## Questions

**compliance@aivolearning.com** for compliance and procurement, **security@aivolearning.com** for security, **privacy@aivolearning.com** for privacy rights.
