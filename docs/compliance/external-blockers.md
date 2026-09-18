# External-blocker ledger

Work that code can NEVER mark complete. Each row is closed only by an
authorized operator recording the real external artifact (report, signed
approval, executed contract) in the referenced register. Until then, public
surfaces must state the honest in-progress or not-yet state, and the
public-claims gate (`pnpm audit:public-claims`) enforces the wording.

Last reviewed: 2026-09-18 (owner legal-alignment review; baseline main
6de8de57b720880ffa7756e3a0de11fdbc2c5cb2).

Closed rows 1, 7, and 8 were closed on 2026-08-15 on the strength of an
operator attestation recorded in the working session, naming Dr. Patrick
Ukata, Head of Legal and Regulatory Affairs, as the approver. No signed
artifact was attached; if counsel's written records contradict the
attestation, the affected row reopens. Rows 2-6 and 9-11 remain open:
each requires a third-party artifact, a measured external state, or a
technical readiness condition that an attestation cannot substitute for.

2026-09-18 addendum (owner confirmation, recorded with its actual
provenance): the repository owner (artpromedia), via the in-session review
document "AIVO_Legal_Documents_Alignment_and_Claude_Prompts_2026-09-18",
confirmed that legal review of the public documents is complete and directed
that stale legal-editorial notices be removed and the published documents be
finished. On that direction the nine documents were revised (privacy, terms,
COPPA, FERPA to v2.2 and trust to v3.1, dated 2026-09-18): drafting
instructions and bracketed placeholders were replaced with finalized,
supportable content, and the shared learner-confidentiality commitment was
adopted across Privacy, Terms, COPPA, FERPA and the Trust Center. This
confirmation is an owner attestation, not a new counsel signature; row 1's
2026-08-15 closure and its reopen condition stand unchanged. The same review
directed the public engine rename to "Aivo Adaptive Learning Engine"
(row 8 note below).

| # | Blocker | Current honest state | What closes it | Where it is recorded |
|---|---|---|---|---|
| 1 | Legal approval of the rewritten public legal documents (privacy, terms, cookie, COPPA, FERPA, security, trust, accessibility, delete-account) | **CLOSED 2026-08-15** — approved by Dr. Patrick Ukata, Head of Legal and Regulatory Affairs (operator attestation recorded in-session; no separate signed artifact was provided, so this row reopens if counsel's written record contradicts it) | Counsel review recorded by an authorized operator | `publication.ts` (this ledger row) |
| 2 | SOC 2 Type II report | Examination in progress; observation window underway; report expected Q4 2026; no report exists | The issued report, recorded as `external_report` evidence on claim `soc2-status` | `packages/public-claims-registry/src/records.json` (claim expires 2027-01-15 without re-review) |
| 3 | Independent penetration test | Planned; no independent test has occurred; no summary exists | The test's summary artifact recorded on claim `penetration-testing` | `packages/public-claims-registry/src/records.json` |
| 4 | Independent accessibility assessment | Not performed; internal AT testing only | The external audit report recorded on claim `wcag-target` | `packages/public-claims-registry/src/records.json` |
| 5 | Final ACR/VPAT approval | No ACR exists; drafts may be generated internally from the accessibility evidence store but must not publish | An authorized approval record accompanying the externally-audited ACR (claim `acr-vpat`) | `packages/public-claims-registry/src/records.json` |
| 6 | Vendor-contract verification for the subprocessor register | **PARTIALLY CLOSED 2026-08-26** — AWS and Anthropic rows recorded `verified` on an operator attestation captured in-session (repository owner, artpromedia): AWS DPA auto-incorporated into the Service Terms (SOC/ISO via AWS Artifact); Anthropic commercial terms with zero-retention + no-training. This row reopens for either vendor if written records contradict the attestation. STILL OPEN for the remaining rows, incl. the transactional-email provider. 2026-09-18 update: the code discrepancy narrowed — `services/comms-svc/src/lib/email-dispatch.ts` now integrates BOTH Postmark (`src/lib/postmark.ts`, the default primary) and SendGrid (`src/providers/sendgrid.ts`, the automatic fallback), selected by `EMAIL_PROVIDER_PRIMARY`. What remains open is external evidence, which code cannot supply: which provider is configured in the production deployment, and the executed DPA for that vendor. Until an authorized operator records both, the register's email row stays `active:false`/`contractStatus:pending` and the Trust Center shows the honest reconciling state. | Executed contracts / DPAs verified per vendor by an authorized operator, plus the production provider configuration | `packages/subprocessor-registry/src/registry.json` |
| 7 | DPA / NDPA legal approval | **CLOSED 2026-08-15** — DPA/NDPA templates approved by Dr. Patrick Ukata, Head of Legal and Regulatory Affairs (operator attestation recorded in-session). Per-district executed DPAs continue to be recorded individually in the data-governance-svc DPA store as they are signed | Counsel-approved DPA/NDPA templates recorded | data-governance-svc DPA store + this ledger |
| 8 | Trademark approval for product terminology ("Virtual Brain", "AIVO Adaptive Intelligence Engine", "AIVO Tutor Network", retirement of "Brain Clone") | **CLOSED 2026-08-15** — terminology set cleared by Dr. Patrick Ukata, Head of Legal and Regulatory Affairs (operator attestation recorded in-session). 2026-09-18: the owner's legal-alignment review renamed the public engine term to "Aivo Adaptive Learning Engine" (the 2026-08-15 clearance covered the prior name; trademark clearance of the successor name is an operator action recorded here when it exists — it is not claimed by this rename) | Trademark counsel approval | this ledger |
| 9 | Search-engine removal / reindexing of stale URLs | Redirects verified live (see `docs/compliance/stale-indexed-urls.md`); Search Console removal and reindex requests are operator actions outside the repo | Operator confirmation that stale URLs are deindexed | `docs/compliance/stale-indexed-urls.md` |
| 10 | COPPA safe-harbor certification | Not pursued/completed; public copy states non-participation | Certification artifact recorded on claim `coppa-practices` | `packages/public-claims-registry/src/records.json` |
| 11 | AIVO EduCore production readiness | Offline CPU-scale demonstration artifact; 0/14 eval categories run; rollout 0%; no deployment binding; must never be presented as serving | All of: evaluation against the exact artifact, passing scorecard, approved deployment binding, production certification, nonzero controlled rollout, monitored canary, rollback path, approved updated public claim | `services/tutor-svc/src/agent/profiles.ts`, `ml/artifacts/aivo-educore-v0.1.0/`, claim `model-disclosure` |
