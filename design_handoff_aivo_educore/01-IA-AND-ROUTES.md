# AIVO EduCore Model Operations — IA & Route Map

## Placement
New sidebar group **Model Operations** in Platform Admin, between Command Center and Intelligence Operations.
It ABSORBS four existing Intelligence Operations consoles (Training Data, Training Campaigns, Evaluations, Deployments — their intel-* routes 301 to model-ops equivalents). Intelligence Operations keeps curriculum-side consoles (Sources, Sync, Review, Coverage, Licenses, Adaptive Policy, Alerts). Per-tutor pause/kill stays in Tutor operations (/platform/tutor-ops); Tutor Readiness deep-links to it. /platform/model-readiness merges into Deployments + Tutor Readiness.

## Nav (13 items) → routes
| Nav item | Route | navKey |
|---|---|---|
| Overview | /platform/model-ops | model-ops-overview |
| Foundation Candidates | /platform/model-ops/candidates, /[candidateId] | model-ops-candidates |
| Candidate Bake-Offs | /platform/model-ops/bake-offs, /[id] | model-ops-bakeoffs |
| Training Data | /platform/model-ops/datasets, /[manifestId] | model-ops-datasets |
| Training Campaigns | /platform/model-ops/campaigns, /[campaignId] | model-ops-campaigns |
| Evaluations | /platform/model-ops/evaluations, /[scorecardId] | model-ops-evals |
| Model Artifacts | /platform/model-ops/artifacts, /[artifactId] | model-ops-artifacts |
| Deployments | /platform/model-ops/deployments, /[deploymentId] | model-ops-deployments |
| Tutor Readiness | /platform/model-ops/tutors, /[tutorKey] | model-ops-tutors |
| Routing | /platform/model-ops/routing | model-ops-routing |
| Capacity & Cost | /platform/model-ops/capacity | model-ops-capacity |
| Incidents | /platform/model-ops/incidents, /[incidentId] | model-ops-incidents |
| Audit & Governance | /platform/model-ops/audit | model-ops-audit |

Route conventions follow apps/platform-admin Next.js app router (src/app/platform/model-ops/**), host allowlist already permits /platform/**. Detail views ≤ 720px wide render as drawers over the table (pattern: components/ui/Drawer.tsx); full detail pages own the [param] routes.

## Services (source of truth per console)
- Candidates/Bake-offs: model-registry in identity-svc + ai-svc eval runner
- Datasets: intel datasets API (identity-svc) — reused, not duplicated
- Campaigns: training orchestrator (ml/ + services/ai-svc)
- Evaluations: ai-svc scorecards; Artifacts/Deployments/Routing: model-serving-svc (same rows the inference gateway enforces — see lib/platform-api/model-readiness.ts)
- Tutor Readiness: tutor-svc /api/tutor/agent/ops/readiness (existing adapter)
- Capacity: GPU telemetry via admin-svc; Incidents/Audit: audit + incident services
