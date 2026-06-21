# AIVO Security

**Version:** 2.0 · **Last updated:** [Date]

Security is central to earning the trust of the families, schools, and districts who rely on AIVO. Aivo AI Learning Technologies Inc. ("**AIVO**," "**we**," "**us**") maintains a security program designed to protect the personal information of learners and the integrity of our Services. This page summarizes our safeguards in detail. It is provided for transparency and does not modify commitments in a District Agreement, DPA, or the **[Privacy Policy](/privacy-policy)**.

> **A note on terminology.** AIVO protects data with strong encryption **in transit and at rest**. Because the Services must process learner inputs to provide adaptive, AI‑driven learning, we describe our encryption accurately as in‑transit and at‑rest encryption rather than "end‑to‑end" encryption. *(We recommend conforming all marketing copy to this language to avoid overstatement.)*

**Contents:** [1. Program & governance](#1) · [2. Encryption](#2) · [3. Access control](#3) · [4. Infrastructure](#4) · [5. Secure development](#5) · [6. Vulnerability management](#6) · [7. Logging & monitoring](#7) · [8. Incident response](#8) · [9. Breach notification](#9) · [10. Business continuity](#10) · [11. Vendor management](#11) · [12. Personnel security](#12) · [13. AI security](#13) · [14. Data segregation & residency](#14) · [15. Responsible disclosure](#15) · [16. Compliance & certifications](#16) · [17. Your role](#17) · [18. Contact](#18)

---

<a id="1"></a>
## 1. Security Program and Governance

AIVO maintains a written information‑security program with defined ownership, policies, and periodic review. Our controls are organized to align with widely recognized frameworks (for example, the SOC 2 Trust Services Criteria and the NIST Cybersecurity Framework), spanning governance, access control, data protection, secure development, operations, incident response, resilience, and vendor management. We review and update policies on a regular cadence and after significant changes.

---

<a id="2"></a>
## 2. Data Protection and Encryption

- **Encryption in transit.** Traffic between your device and AIVO is encrypted using current industry‑standard protocols (**TLS 1.2 or higher**), with secure cipher suites and HTTPS enforced.
- **Encryption at rest.** Sensitive data stores are encrypted at rest using strong, industry‑standard algorithms (for example, **AES‑256**).
- **Key management.** Encryption keys are managed using reputable cloud key‑management services, with access restricted to authorized systems and personnel and periodic rotation.
- **Secrets management.** Application secrets and credentials are stored in a managed secrets vault, not in source code.
- **Password handling.** User passwords are stored using strong, salted one‑way hashing; AIVO does not store plaintext passwords.

---

<a id="3"></a>
## 3. Access Controls

- **Least privilege.** Personnel receive the minimum access necessary for their role.
- **Role‑based access control (RBAC).** Access to systems and data is governed by role and need‑to‑know.
- **Multi‑factor authentication (MFA).** MFA is required for administrative and privileged access to production systems and key tools.
- **Single sign‑on (SSO).** We support secure sign‑in, including SSO via Google, Clever, and ClassLink for school use.
- **Just‑in‑time / approval‑based access.** Elevated access is granted on a limited, logged basis where applicable.
- **Access reviews and deprovisioning.** Access rights are reviewed periodically and revoked promptly on role change or departure.

---

<a id="4"></a>
## 4. Infrastructure and Network Security

- **Reputable cloud infrastructure.** The Services run on established cloud infrastructure that maintains its own robust physical, environmental, and operational security and industry certifications. *(Confirm and, if helpful, name the provider(s).)*
- **Network protections.** We use network segmentation, firewalls/security groups, and protections against common web and application attacks (including OWASP Top 10 categories).
- **Hardening and configuration management.** Systems are configured to a hardened baseline and managed through controlled processes.
- **DDoS and edge protections.** We use edge and provider‑level protections to improve availability and resilience.

---

<a id="5"></a>
## 5. Secure Software Development (SDLC)

- **Security in the SDLC.** Security is integrated into design, development, and release, including peer **code review** before merge.
- **Automated testing.** We use automated security checks such as **static analysis (SAST)**, **dependency/software‑composition analysis**, and, where applicable, **dynamic analysis (DAST)**.
- **Change management.** Production changes follow controlled, reviewed, and logged processes, with the ability to roll back.
- **Separation of environments.** Development, staging, and production environments are separated, and production data is not used in non‑production environments except under controlled, protected conditions.

---

<a id="6"></a>
## 6. Vulnerability and Patch Management

- **Security testing.** We conduct regular security testing of the Services.
- **Penetration testing.** We engage in **periodic third‑party penetration testing** and remediate findings on a risk‑prioritized basis. Summaries are available to institutional customers under NDA.
- **Remediation targets by severity.** We triage and remediate vulnerabilities on target timelines. *(Confirm/adjust SLAs.)*

| Severity | Target remediation |
|---|---|
| **Critical** | As soon as practicable (e.g., within **[7] days**), with interim mitigations |
| **High** | Within **[30] days** |
| **Medium** | Within **[60–90] days** |
| **Low** | Next applicable maintenance cycle |

- **Patching.** Security patches to systems and dependencies are applied on a timely, risk‑based schedule.

---

<a id="7"></a>
## 7. Logging, Monitoring, and Detection

We log relevant system and security events, retain security logs for a period appropriate to security and reliability needs, and monitor for anomalies. Where applicable, we use centralized log aggregation and alerting to support detection and investigation, and we restrict and protect access to logs.

---

<a id="8"></a>
## 8. Incident Response

We maintain a documented **incident‑response plan** with defined roles, escalation paths, and phases:

1. **Preparation** — policies, tooling, and training.
2. **Detection & analysis** — identify and assess potential incidents.
3. **Containment** — limit impact and prevent spread.
4. **Eradication & recovery** — remove the cause and restore normal operations.
5. **Post‑incident review** — document lessons learned and improve controls.

We test and update the plan periodically.

---

<a id="9"></a>
## 9. Breach Notification

In the event of a security incident affecting personal information, we will notify affected customers, parents, and/or schools, and any regulators, **without undue delay and as required by applicable law** and the District Agreement. This includes coordinating school notifications consistent with **FERPA**, applicable **state data‑breach‑notification laws**, and the DPA, and providing schools the information they need to meet their own obligations (and, where the GDPR applies and the breach is reportable, supporting notification within the applicable timeframe).

To report a suspected vulnerability or security issue, see Section 15.

---

<a id="10"></a>
## 10. Business Continuity and Resilience

- **Backups.** We maintain backups of critical data and test restoration procedures.
- **Recovery objectives.** We maintain target **Recovery Point Objective (RPO)** and **Recovery Time Objective (RTO)** appropriate to the Services. *(State your committed RPO/RTO targets, e.g., RPO [24h] / RTO [24h].)*
- **Availability.** We design for resilience and aim to minimize downtime, including for offline‑capable learning where supported.
- **Disaster recovery.** We maintain DR procedures and periodically validate them.

---

<a id="11"></a>
## 11. Vendor and Sub‑Processor Management

We perform security due diligence on vendors and sub‑processors that may process personal information, and we require them by contract to maintain appropriate confidentiality, use‑limitation, and security safeguards. We periodically review material vendors. A current sub‑processor list is available through the **[Trust Center](/trust)**.

---

<a id="12"></a>
## 12. People and Organizational Security

- **Background checks** for personnel where appropriate and permitted by law.
- **Security and privacy training**, including child‑data handling, at onboarding and periodically thereafter.
- **Confidentiality obligations** for employees and contractors.
- **Acceptable‑use, device, and endpoint‑protection policies** for AIVO systems (including disk encryption and screen‑lock requirements on company devices).

---

<a id="13"></a>
## 13. AI Security and Safeguards

Because AIVO uses AI‑Enabled Features (including Brain‑Clone and AI tutors), we apply additional safeguards:

- **Model‑provider contracts** that prohibit using learner inputs/outputs to train or improve third‑party foundation models;
- **Prompt scoping and data minimization** so unnecessary personally identifiable information is not sent to model providers;
- **Content filtering and abuse detection** on child‑directed surfaces;
- **Input/output safeguards** designed to reduce harmful, off‑topic, or unsafe content for learners; and
- **Human oversight** so AI adjustments support, rather than replace, the judgment of parents and educators.

See the **[Trust Center](/trust)** for more on AI governance.

---

<a id="14"></a>
## 14. Data Segregation and Residency

Customer and account data are logically separated, and we apply controls to prevent unauthorized cross‑account access. The Services are operated primarily from the United States; data‑residency options or commitments for institutional customers, if any, are addressed in the District Agreement.

---

<a id="15"></a>
## 15. Responsible Disclosure / Vulnerability Reporting

We welcome reports from security researchers and users. If you believe you have found a vulnerability in the Services, report it to **security@aivolearning.com** with enough detail to reproduce the issue. Please act in good faith: avoid accessing or modifying other users' data, avoid privacy violations and service disruption, do not run automated scanning that degrades the Services, and give us a reasonable opportunity to remediate before public disclosure. We will acknowledge legitimate reports, work to validate and address issues promptly, and **will not pursue legal action against researchers acting in good faith** in accordance with this policy.

---

<a id="16"></a>
## 16. Compliance and Certifications

AIVO's security and privacy practices are designed to support our obligations under **COPPA, FERPA, IDEA, SOPIPA and other state student‑privacy laws, the GDPR/UK GDPR, and the CCPA/CPRA**.

We are committed to independent validation of our controls. **[SOC 2 status — confirm before publishing: state accurately whether a SOC 2 Type I/Type II report has been completed, or whether SOC 2 is "in progress." Do not claim a completed audit until the report is issued.]** Institutional customers may request available security documentation — such as a SOC 2 report under NDA, penetration‑test summaries, and our DPA — by contacting **security@aivolearning.com**.

---

<a id="17"></a>
## 17. Your Role in Security

Security is a shared responsibility. Please use a strong, unique password, enable available account protections, keep your devices and software updated, supervise learner accounts, and notify us promptly of any suspected unauthorized access at **security@aivolearning.com**.

---

<a id="18"></a>
## 18. Contact

**Security reports and questions:** **security@aivolearning.com**
**Aivo AI Learning Technologies Inc.**, 1400 Van Buren Street NE, Suite 200, Minneapolis, MN 55413, USA

*This page describes our security program at a high level and may evolve as we improve our practices. It does not create warranties beyond those in a signed agreement.*

---

# Annexes

<a id="annex-a"></a>
## Annex A — Control Catalog (Mapped to SOC 2 Trust Services Criteria)

*Representative mapping of AIVO controls to the SOC 2 Common Criteria (CC1–CC9) plus Availability (A1) and Confidentiality (C1). This describes our control design; independent attestation status is in Section 16 — confirm before publishing.*

| Criterion | Objective | Representative AIVO control(s) |
|---|---|---|
| **CC1 — Control Environment** | Integrity, governance, accountability | Security policies; defined ownership; background checks where permitted; security/privacy training incl. child‑data handling; confidentiality agreements |
| **CC2 — Communication & Information** | Internal/external security communication | Documented policies available to staff; this Security page and Trust Center; customer security contact |
| **CC3 — Risk Assessment** | Identify and analyze risk | Periodic risk assessments; threat modeling for new features; vendor risk reviews |
| **CC4 — Monitoring Activities** | Evaluate control effectiveness | Logging/monitoring; periodic control reviews; penetration testing; remediation tracking |
| **CC5 — Control Activities** | Policies/procedures that mitigate risk | Change management; code review; segregation of duties; secure baselines |
| **CC6 — Logical & Physical Access** | Restrict access to authorized users | RBAC; least privilege; MFA for privileged access; access reviews and prompt deprovisioning; encryption in transit/at rest; cloud‑provider physical security |
| **CC7 — System Operations** | Detect and respond to issues | Monitoring/alerting; vulnerability management with severity SLAs; documented incident response and breach notification |
| **CC8 — Change Management** | Authorize, test, approve changes | Controlled, reviewed, logged deployments; environment separation; rollback capability; SAST/DAST/SCA in pipeline |
| **CC9 — Risk Mitigation** | Mitigate business disruption / vendor risk | Backups and tested restoration; BC/DR; vendor contracts with security obligations; insurance [confirm] |
| **A1 — Availability** | Meet availability commitments | Resilient architecture; backups; RPO/RTO targets; DR testing; edge/DDoS protections |
| **C1 — Confidentiality** | Protect confidential information | Data classification; encryption; access controls; confidentiality terms; secure disposal |

<a id="annex-b"></a>
## Annex B — Data Classification and Handling

| Class | Examples | Handling requirements |
|---|---|---|
| **Highly sensitive** | Children's learning data; special‑education/IEP indicators; credentials; payment tokens | Encryption in transit/at rest; strict least‑privilege; MFA; no use in non‑production; logging of access; deletion on request/contract end |
| **Sensitive** | Account contact info; support content; roster data | Encryption in transit; role‑based access; retention limits |
| **Internal** | Operational logs; internal docs | Access limited to staff; standard protections |
| **Public** | Marketing pages; published policies | Integrity controls; no confidentiality restriction |

Production data is not used in development/testing except under controlled, protected conditions. Media and storage are securely disposed of or cryptographically erased at end of life.

<a id="annex-c"></a>
## Annex C — Encryption and Key Management Specifics

| Area | Standard / approach |
|---|---|
| Transport encryption | **TLS 1.2+** with secure cipher suites; HTTPS enforced; HSTS [confirm] |
| Storage encryption | **AES‑256** (or equivalent) for sensitive data stores and backups |
| Key management | Managed cloud KMS; access restricted to authorized systems; periodic rotation; separation from data |
| Secrets | Stored in a managed secrets vault; not embedded in source; rotated on a schedule and on suspected exposure |
| Passwords | Salted, strong one‑way hashing (e.g., a memory‑hard algorithm); never stored in plaintext |
| Certificates | Managed issuance/renewal; monitored for expiry |

<a id="annex-d"></a>
## Annex D — Sub‑Processor Security Requirements

Each sub‑processor that may process personal information is contractually required to: maintain a written security program; encrypt data in transit and at rest as appropriate; restrict access on a least‑privilege basis; notify AIVO of security incidents without undue delay; permit reasonable security assessment or provide independent attestations (e.g., SOC 2/ISO 27001); use data only to provide services to AIVO; and securely delete or return data at the end of the engagement. AI model providers are additionally barred from training or improving public models on AIVO learner data.

<a id="annex-e"></a>
## Annex E — Logging & Retention (Security)

| Log type | Captured | Retention (target) |
|---|---|---|
| Authentication/access | Sign‑in events, privileged access | [12–24] months |
| Application/audit | Security‑relevant actions | [12–24] months |
| Infrastructure | System/network security events | [12–24] months |
| Incident records | Investigation and response details | [As required for legal/operational needs] |

Log access is restricted, monitored, and protected from tampering.
