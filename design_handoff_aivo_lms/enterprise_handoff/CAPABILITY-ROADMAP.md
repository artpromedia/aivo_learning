# AIVO — Enterprise Capability Roadmap (Backend)

Frontend surfaces for the six enterprise gaps are now designed in the AIVO system. This is the
phased backend plan to make them real, ordered by deal-impact. Each phase lists the new surfaces it
powers, the core services/data, and the external specs to certify against.

---

## Phase A — Special-Education depth (the moat) · 8–10 wks
**Powers:** `IEPLifecycle.dc.html`, `StandardsProgress.dc.html` (progress tab)
- **Living IEP service** — IEP document model (PLAAFP, goals, objectives, accommodations,
  modifications, services, eligibility) with a versioned, append-only edit history.
- **Dynamic update engine** — subscribes to learning-evidence events; recomputes present levels +
  goal progress; emits *proposals* that require team **agreement** (N-of-M sign-off) before applying.
- **Goal bank** — 2,400+ standards-aligned goal templates, searchable by domain/standard.
- **Progress monitoring** — CBM probe store, aim-line + least-squares trend, decision rules
  (4-point), goal projection. Instrument metadata (reliability, norms).
- **E-signature + PWN** — timestamped, legally-binding signatures; Prior Written Notice generator.
- **Therapy docs** — SOAP/session notes with CPT codes + service logs (Medicaid-billable export).
- Backs: service-minute tracking, compliance timeline, meeting scheduler.

## Phase B — Interoperability & identity (clears procurement) · 6–8 wks
**Powers:** `Integrations.dc.html` (integrations tab)
- **Rostering** — OneRoster 1.2 (REST + CSV), Clever Secure Sync, ClassLink, Google Classroom.
- **SSO** — SAML 2.0 + OIDC (Azure AD, Google), Clever/ClassLink SSO; SCIM provisioning.
- **LTI 1.3** — launch + Assignment & Grade Services (grade passback) for Canvas/Schoology.
- **SIS write-back** — PowerSchool, Infinite Campus connectors (grades, attendance, IEP minutes).
- Sync health monitoring, records counts, last-sync, error queues.

## Phase C — Standards, content & curriculum (credibility) · 6–8 wks
**Powers:** `StandardsProgress.dc.html` (alignment tab), content authoring (future surface)
- **Standards graph** — CCSS, TEKS, state SPED frameworks, WIDA; every lesson tagged to
  standard(s) + IEP goal(s). Coverage/mastery/gap queries.
- **Content CMS + authoring** — lesson model, scope-&-sequence import, QTI 3.0 assessment items,
  review/publish workflow. (New surface to design next.)
- **Alignment reporting** — exportable coverage reports per district scope & sequence.

## Phase D — Analytics, reporting & data egress (district checklist) · 5–7 wks
**Powers:** `Integrations.dc.html` (analytics tab)
- **Analytics warehouse** — cohort/subgroup outcomes (IEP, EL, FRL, 504), growth models,
  service-compliance %.
- **Reporting** — IDEA Part B, Title I, equity reports; scheduled report delivery.
- **Egress** — Caliper 1.2 + xAPI event streaming, REST + GraphQL APIs with scoped keys,
  CSV/XLSX/PDF exports, FERPA-scoped full-data export.

## Phase E — Trust, safety & AI governance (2026 must-have) · 6–8 wks
**Powers:** `TrustSafety.dc.html`
- **Child-facing AI guardrails** — pre-generation content filter, groundedness/citation,
  PII redaction, tone policy, human-in-the-loop review queue.
- **Safety escalation** — crisis-language detection → human handoff + guardian/counselor alert.
- **AI transparency** — model disclosure to learner+parent, training-data attestations
  (no child PII), FTC + state AI-in-education alignment.
- **Audit log** — immutable, tamper-evident, 7-yr retention; every child-record access logged.
- **Compliance** — SOC 2 Type II, COPPA verifiable consent, FERPA, GDPR/state privacy,
  HECVAT; Trust Center (NDA-gated docs).

## Phase F — Accessibility engine + commercial ops · 6–8 wks
**Powers:** `TrustSafety.dc.html` (a11y tab), admin provisioning, Tutor Store (future)
- **Functioning-level engine** — 5-level UI morphing driven by Brain Clone; AAC/switch/eye-gaze/
  partner-assisted/screen-reader access methods; PCS/SymbolStix/ARASAAC symbol libs
  (license), dwell/scan tuning. Publish VPAT per release.
- **Commercial** — district procurement (quotes/PO/contract/DPA/MSA), seat management at scale,
  renewals/expansion, Tutor Store entitlements, org onboarding (bulk import + PD resources).

---

## Sequencing logic
A first (defends the SPED moat + it's what the living-IEP demo sells). B+C+D clear district
procurement and can run in parallel once the event bus from A exists. E is gating for any 2026
district deal and for child-safety liability — do not ship child-facing AI to scale without it.
F deepens differentiation and unlocks self-serve growth.

## Cross-cutting (every phase)
Event bus (learning-evidence stream is the spine of A/C/D/E) · multi-tenant isolation ·
RBAC + impersonation audit · i18n (next-intl namespaces already keyed) · the `{status,data}`
state contract behind every surface (see STATE-COVERAGE.md).
