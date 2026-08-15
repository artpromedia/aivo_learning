# Role & Permission Matrix

Brief roles map onto existing platform-admin RBAC (lib/rbac/roles.ts — 9 families). No parallel vocabulary invented; finer per-area capabilities follow the lib/rbac/intel.ts pattern in a new lib/rbac/model-ops.ts.

| Brief role | Repo mapping | model-ops access |
|---|---|---|
| Platform Administrator | super (PLATFORM_ADMIN) | manage all 13 consoles |
| ML Platform Engineer | devops (PLATFORM_SRE) | manage campaigns/capacity; read rest |
| Data Steward | capability dataset.approve on super/security grant | manage datasets |
| Legal & Compliance Reviewer | security (PLATFORM_SECOPS) | manage candidates (license decisions), audit |
| Responsible AI Reviewer | security + capability eval.signoff | manage evaluations |
| Curriculum / SpEd / Tutor Domain Reviewer | capability cert.review.<scope> | review queues, no deploy |
| Release Approver | capability release.approve (super seat + second-approver rule) | promote/rollback/kill |
| Security Reviewer | security | manage candidate security tab, incidents |
| FinOps Reviewer | finance | manage cost guardrails; read capacity |
| Read-Only Auditor | engineering (PLATFORM_ENG) | read everything, mutate nothing |
| Support Operator | support/care | read overview, tutors, incidents |

Rules carried from the repo: nav filtered server-side before render; read grant renders ReadOnlyPill + hides mutations; every mutation separately authorized server-side; step-up (5-min single-use token) on: approve base, revoke, launch/cancel campaign, delete checkpoint, promote, traffic changes, kill, rollback, routing-policy apply, fallback disable. Second distinct approver required on: promotion to production, traffic raise with unmet-gate exception, clear recert hold, IEP certification signoff. No AI process may approve/select/promote itself — approver identity must be a human operator, enforced server-side.
