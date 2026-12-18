---
status: current
owner: engineering-platform
last_verified: 2026-11-27
---

# AIVO Learning — Canonical Documentation Index

This index lists the **single canonical document** for each major topic in the repository. When any historical report, phase log, or dated review conflicts with a document indexed here or with executable code, **current code and the machine-readable sources of truth win**.

## Machine-Readable Sources of Truth (Never Duplicate in Prose)

| Concern | Canonical Source |
| --- | --- |
| Deployable services, apps, and host routing | [`ci/components.json`](../ci/components.json) |
| Production feature flags & Helm values | [`infra/k8s/base/enterprise/feature-flags-configmap.yaml`](../infra/k8s/base/enterprise/feature-flags-configmap.yaml), [`infra/helm/aivo-service/values-production-learning-svc.yaml`](../infra/helm/aivo-service/values-production-learning-svc.yaml), [`infra/helm/aivo-service/values-production-ai-svc.yaml`](../infra/helm/aivo-service/values-production-ai-svc.yaml) |
| Subscription plans, prices, trials, & entitlements | [`packages/billing-entitlements/src/plans.ts`](../packages/billing-entitlements/src/plans.ts) |
| Public claims registry & launch coverage matrix | [`packages/public-claims-registry/src/records.json`](../packages/public-claims-registry/src/records.json), [`docs/release/launch-coverage-matrix.json`](./release/launch-coverage-matrix.json) |
| Subprocessor register | [`packages/subprocessor-registry/src/registry.json`](../packages/subprocessor-registry/src/registry.json) |
| Model-program execution & promotion truth | [`docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`](./aivo-model-program/MODEL_PROGRAM_TRUTH.json) |
| User journeys & web control inventory | [`docs/journey-inventory.json`](./journey-inventory.json) |
| Mobile store contract & release profiles | [`packages/mobile-store-contract/src/index.ts`](../packages/mobile-store-contract/src/index.ts) |
| Navigation & localization registries | [`packages/nav-registry`](../packages/nav-registry), [`packages/i18n-contract`](../packages/i18n-contract) |

## Canonical Docs by Topic

| Topic | Canonical Document | Owner |
| --- | --- | --- |
| Repository overview & quick start | [`README.md`](../README.md) | engineering-platform |
| Refocused rebuild: PRD, architecture, keep/port/drop, AI Studio build plan | [`docs/rebuild/README.md`](./rebuild/README.md) | product |
| Subscription package catalog | [`docs/subscription-package-catalog.md`](./subscription-package-catalog.md) | billing-team |
| Parent signup & plan selection | [`docs/parent-signup-plan-selection.md`](./parent-signup-plan-selection.md) | billing-team |
| Stripe trial & checkout integration | [`docs/payment-provider-trial-integration.md`](./payment-provider-trial-integration.md) | billing-team |
| Lesson planning model | [`docs/lesson-planning-model.md`](./lesson-planning-model.md) | learning-platform |
| Lesson script schema (`lesson-script/1`) | [`docs/lesson-script-schema.md`](./lesson-script-schema.md) | learning-platform |
| Adaptive lesson shell | [`docs/adaptive-lesson-shell.md`](./adaptive-lesson-shell.md) | learning-platform |
| Tutor model provider & fallback floor | [`docs/tutor-model-provider.md`](./tutor-model-provider.md) | ai-platform |
| K12-7 agentic enablement & fallback gates | [`docs/release/k12-7-agentic-enablement.md`](./release/k12-7-agentic-enablement.md) | ai-platform |
| Model-program lineage (open-weight ALI) | [`docs/aivo-model-program/MODEL_LINEAGE.md`](./aivo-model-program/MODEL_LINEAGE.md) | model-program |
| Model-plane ownership map | [`docs/aivo-model-program/ARCHITECTURE_OWNERSHIP_MAP.md`](./aivo-model-program/ARCHITECTURE_OWNERSHIP_MAP.md) | model-program |
| Anthropic fallback retirement & boot guard | [`docs/aivo-model-program/ANTHROPIC_FALLBACK_RETIREMENT.md`](./aivo-model-program/ANTHROPIC_FALLBACK_RETIREMENT.md) | model-program |
| RunPod GPU serving topology (ADR 0023) | [`docs/adr/0023-runpod-gpu-serving-topology.md`](./adr/0023-runpod-gpu-serving-topology.md) | model-program |
| Dual-model tutoring routing (ADR 0024) | [`docs/adr/0024-dual-model-tutoring-routing.md`](./adr/0024-dual-model-tutoring-routing.md) | model-program |
| Mobile super-app overview | [`apps/mobile/README.md`](../apps/mobile/README.md) | mobile-team |
| Mobile store review package | [`docs/mobile-app/21-store-review-package.md`](./mobile-app/21-store-review-package.md) | mobile-team |
| LMS & 1EdTech LTI 1.3 certification checklist | [`docs/integrations/lms-certification-checklist.md`](./integrations/lms-certification-checklist.md) | integrations-team |
| `learning-svc` runtime & degradation guardrails | [`services/learning-svc/README.md`](../services/learning-svc/README.md) | learning-platform |
| `speech-eval-svc` runtime & ASR routing | [`services/speech-eval-svc/README.md`](../services/speech-eval-svc/README.md) | ai-platform |
| Immutable approvals, compliance & release records | [`docs/records/README.md`](./records/README.md) | release-engineering |

## Documentation Governance & Front-Matter Contract

Canonical and governed documents carry YAML front-matter checked by `pnpm audit:doc-hygiene` ([`scripts/check-doc-hygiene.mjs`](../scripts/check-doc-hygiene.mjs)):

```yaml
---
status: current | record | archived
owner: <team-slug>
last_verified: YYYY-MM-DD
---
```

- **`current`** — Live reference documentation. Must have valid relative links, an `owner`, and `last_verified` within 120 days.
- **`record`** — Immutable point-in-time decision, approval, legal/consent record, or release certificate (see [`docs/records/README.md`](./records/README.md)). Never expires on age.
- **`archived`** — Superseded material. Must not be linked from `docs/README.md`.

## Reading Archived Documentation from Git History

Before documentation hygiene cleanups, the full repository documentation tree is preserved under an annotated Git tag (`docs-archive-2026-11-27`). To read any archived document from that snapshot:

```bash
git show docs-archive-2026-11-27:<repo-relative-path>
```
