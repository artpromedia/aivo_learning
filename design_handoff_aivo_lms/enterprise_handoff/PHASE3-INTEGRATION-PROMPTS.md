# AIVO Phase 3 — Integration & Hardening Prompts

**Goal of Phase 3:** turn the wired system (Phase 1 frontend + Phase 2 backend) into a
**production-real, district-deployable, audited platform** — not just feature-complete. Same golden
rule as Phase 2: *discover before you build; extend the existing harness; no stub, no skipped test,
no `TODO` reaches a PR.* The repo already has `e2e/`, `tests/`, `ops/`, `infra/`, and packages
`observability`, `otel-bootstrap`, `security`, `feature-flags`, `enterprise-core` — use them.

> Run **PROMPT 0** first; let its READINESS-MAP.md correct any assumption below before writing code.

---

## PROMPT 0 — Readiness audit (run first, no code)
```
You are hardening the AIVO platform (pnpm/turbo monorepo). Before writing tests or infra, produce
docs/phase3/READINESS-MAP.md. For each domain — E2E coverage, contract tests, security, compliance
(COPPA/FERPA/SOC 2), accessibility, performance, observability, data/migrations, release — do:
1. Inventory what exists: read e2e/, tests/, ops/, infra/, packages/observability, otel-bootstrap,
   security. List current test suites, CI workflows, dashboards, and runbooks with file evidence.
2. Classify each Phase-1 surface × Phase-2 service path as TESTED / PARTIAL / UNTESTED end-to-end.
3. List the compliance artifacts that exist vs. missing (VPAT, DPA template, SOC 2 evidence map,
   COPPA consent audit, data-retention policy).
4. Output a prioritized hardening backlog. No feature/test code in this step.
```

---

## PROMPT 1 — End-to-end & contract tests
```
Extend the existing e2e/ harness (do not start a new framework). 
1. **E2E flows** for every critical journey across frontend ↔ services: onboarding
   (parent assessment → baseline → brain clone → consent → PIN → learner stage), living-IEP proposal
   → team agreement → applied, tutor session with safety screening, roster sync → SSO login,
   billing past-due, invite → accept. Cover empty/error/permission states, not just happy path.
2. **Contract tests**: for each frontend data hook, assert the service response matches the shared
   types (lib/contracts/types.ts). Freeze the contract — a breaking change must fail CI.
3. Wire all suites into the existing CI (turbo + the repo's workflow). Target the coverage bar set in
   READINESS-MAP.md. Ship tests that run green, no skips/only.
```

---

## PROMPT 2 — Security hardening & pen-test remediation
```
Using packages/security + the existing auth (packages/admin-auth, sso):
1. Threat-model each service boundary; enforce authZ on every route (deny by default), rate limits,
   input validation, output encoding, secrets hygiene (gitleaks config exists — keep it green).
2. Multi-tenant isolation: add tests that prove cross-tenant reads are impossible on every list/get.
3. Run dependency + SAST scans in CI; remediate findings. Add security headers/CSP (csp-report
   service exists), session/timeout, MFA + SSO enforcement for staff/admin.
4. Produce a pen-test checklist + remediation log in docs/phase3/SECURITY.md. No finding left "wontfix"
   without written rationale.
```

---

## PROMPT 3 — Compliance: COPPA, FERPA, SOC 2
```
1. **COPPA**: implement/verify the verifiable-parental-consent flow end-to-end (consent recorded,
   auditable, revocable); no child data collected pre-consent. Prove with a test.
2. **FERPA**: assert every child-record access writes an audit entry (services/audit-svc); implement
   data-rights flows (export, correction, deletion) and directory-info controls; sign-able DPA template.
3. **SOC 2**: map controls to evidence (access reviews, change management, monitoring, incident
   response); generate the evidence index. Define data-retention + deletion jobs and run them.
4. Output docs/phase3/COMPLIANCE.md with the control→evidence matrix. Ground every claim in real code.
```

---

## PROMPT 4 — Accessibility certification (the moat)
```
Complete and certify the accessibility engine (packages/accessibility-contract, aac-bridge,
level-transforms, learner-surfaces):
1. Automated a11y checks (axe) in CI on every learner-facing surface; zero criticals.
2. Manual assistive-tech test matrix across the 5 functioning levels: screen readers (VoiceOver/
   TalkBack/NVDA), switch access, eye-gaze/dwell, partner-assisted, symbol sets (PCS/SymbolStix/
   ARASAAC). Record pass/fail per level.
3. Verify motion budget per level + motion-reduce everywhere; hit-target sizes; contrast.
4. Generate the published **VPAT** (WCAG 2.2 AA) artifact per release. Output docs/phase3/A11Y.md.
```

---

## PROMPT 5 — Performance & scale
```
Load-test the event-driven spine (packages/events) and the live-IEP + analytics paths at
district-scale concurrency.
1. Define SLOs (p95 latency, error rate, event lag) per critical path; add load tests (k6 or the
   repo's tool) to CI/nightly.
2. Profile + fix hotspots: DB indexes (review packages/db), N+1s, cache hot reads, backpressure on
   the event consumers (engagement-svc), SSE/WebSocket fan-out for live updates.
3. Verify graceful degradation + the frontend loading/error states under real latency/failure.
4. Output docs/phase3/PERF.md with SLOs, results, and remediations.
```

---

## PROMPT 6 — Observability & ops readiness
```
Using packages/observability + otel-bootstrap + ops/ + ops-alerts:
1. Tracing/metrics/logs across all services with correlation IDs; dashboards for the critical
   journeys and the safety/escalation path.
2. Alerting on SLO breaches, IEP-parse failure (admin-svc watchdog exists — extend it), safety
   escalations, sync failures, billing dunning. On-call runbooks per alert in ops/.
3. Synthetic monitors for login, tutor session, roster sync. Status page (status-page-svc) wired to
   real health. Output docs/phase3/OBSERVABILITY.md (dashboards, alerts, runbooks index).
```

---

## PROMPT 7 — Data, migrations & release readiness
```
1. **Seed/migrate**: load real content packs, the goal bank, and standards graphs; write idempotent
   seeders. Provide a migration path for any legacy data. All via packages/db migrations.
2. **Release**: blue/green or canary via infra/; feature-flag risky paths (packages/feature-flags);
   rollback runbook; DB migration safety (expand/contract). Smoke-test suite gates promotion.
3. **Backups/DR**: backup + restore drill documented with RPO/RTO. Output docs/phase3/RELEASE.md.
```

---

## Cross-cutting (assert in every Phase-3 PR)
- Every change ships with tests; CI green is the bar (turbo). No skipped/only tests.
- No production path behind a mock or flag-off without an owner + date.
- Every doc in docs/phase3/ is evidence-backed (file/line refs), not aspirational.
- Multi-tenant isolation + audit logging are re-verified, never assumed.

## Suggested order
0 (readiness) → 1 (E2E/contract — the safety net for everything else) → 2 (security) → 3 (compliance)
→ 4 (accessibility) → 5 (performance) → 6 (observability) → 7 (release/DR). Exit criterion for Phase 3:
a green pilot environment that passes the full E2E + a11y + security gates and has live dashboards,
runbooks, and a tested rollback. That environment is the entry point to Phase 4 (district pilot & launch).
