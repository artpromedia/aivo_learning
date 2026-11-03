# Adaptive-Learning Correction Initiative — Documentation

The platform promise: a Grade-4-enrolled learner who reads at Grade-2 level
is taught Grade-4 curriculum objectives, presented at Grade-2 access level,
with support that fades until Grade-4 material is demonstrated at Grade-4
expectations. Access adapts HOW; it never lowers WHAT.

Standing constraint for all of it: **adaptation must be represented in data,
resolved by backend policy, consumed by the tutor, rendered in the
interface, measured through response evidence, and reflected in future
lessons.** "The LLM will adapt it" is not an implementation.

| Doc | Contents |
|---|---|
| [adaptive-learning-audit.md](./adaptive-learning-audit.md) | Phase-1 audit of all 20 requirements, graded from code inspection |
| [gap-matrix.json](./gap-matrix.json) | Machine-readable status per requirement (at audit HEAD vs current) |
| [adaptive-profile-schema.md](./adaptive-profile-schema.md) | Canonical versioned profile + DomainPlacement semantics |
| [curriculum-target-resolution.md](./curriculum-target-resolution.md) | The never-lowered target and its four guarantee layers |
| [access-level-resolution.md](./access-level-resolution.md) | Evidence → 13-field AccessPlan; two-axis leveling |
| [adaptive-lesson-planner.md](./adaptive-lesson-planner.md) | The deterministic planner stages + persisted explainability |
| [scaffold-fade-model.md](./scaffold-fade-model.md) | Rungs 0–3, fade slow / restore fast, required accommodations |
| [mastery-model.md](./mastery-model.md) | The six honest states, support-level evidence, aggregation |
| [tutor-agent-contract.md](./tutor-agent-contract.md) | What every tutor receives; what the LLM can never decide |
| [e2e-certification.md](./e2e-certification.md) | What was executed, on what, with what verified results |
| [promise-traceability-matrix.md](./promise-traceability-matrix.md) | Oct 2026 Workstream 0: tutor → curriculum → content → scoring → qualification inventory, entry routes, runtime flags |
| [lesson-instruction-contract.md](./lesson-instruction-contract.md) | Workstream 1: the ONE versioned LessonInstructionContract every serve proves conformity to; target vs bridge |
| [redteam-oct-2026-reproductions.md](./redteam-oct-2026-reproductions.md) | R02–R07 reproductions (before/after), classification, DB effects |
| [operator-handoff-pr1.md](./operator-handoff-pr1.md) | What is implemented / integration-tested / serving-qualified / production-authorized / outcome-measured — kept separate |
| [ws8-design-implementation.md](./ws8-design-implementation.md) | Workstream 8: design handoff → route → component → stored read model map (web, mobile, admin), deferred items, verification run |
| [child-profile-teaching-report-oct-2026.md](./child-profile-teaching-report-oct-2026.md) | Child-profile adaptive teaching pack (A01–A08, J1–J12): source-to-route inventory, versioned schemas, implementation and verification report |
| [b0/b0-report.md](./b0/b0-report.md) | Nov 2026 adaptive-loop B0: verdicts on the loop review, defects D1–D17, gap matrix, loop contract, thresholds for sign-off, B1–B6 plan |
| [b0/fix-status-2026-11-03.md](./b0/fix-status-2026-11-03.md) | Which B0 defects and review findings the first fix batch closed, with commit subjects, and what is left open |
| [child-profile-teaching-wire-contract.md](./child-profile-teaching-wire-contract.md) | Frontend handoff: concept intake, prepare states, `/adapt`, entry checks, adult read models, agent plan/replan/outcome rendering rules |
| [platform-promise-followup-oct-2026.md](./platform-promise-followup-oct-2026.md) | PF01–PF08 closure matrix, invariant owners, tutor plan/replan/outcome contracts and typed errors, migration 0321, historical-impact dry run, qualification statuses |
| [tutor-objective-coverage-ledger.md](./tutor-objective-coverage-ledger.md) | Generated 14-tutor × pack × functioning-level objective-coverage ledger |
| [child-profile-frontend-inventory.md](./child-profile-frontend-inventory.md) | F1 frontend-only inventory of the learner lesson shell, adult views, entry checks, launch routes, and tests |
| [child-profile-frontend-consumer-contract.md](./child-profile-frontend-consumer-contract.md) | Frontend consumer contract for the child-profile adaptive teaching changes |
| [profile-visibility-recap-frontend-handoff.md](./profile-visibility-recap-frontend-handoff.md) | Profile Visibility & Recap (Oct 22 2026): FROZEN backend contract for the frontend — supports, delivery claims, reconcile, explanations/media, adult oversight, safety route; server-produced fixtures in `fixtures/profile-visibility-recap/` |
| [profile-visibility-recap-backend-report.md](./profile-visibility-recap-backend-report.md) | Profile Visibility & Recap backend report: P01–P30 status, migrations 0332–0336 + rollback and merge-order hazard, worker image, test results, remaining qualification by owner |
| [pf-followup-frontend-closure.md](./pf-followup-frontend-closure.md) | Frontend closure matrix for the Platform Promise follow-up (PF01–PF08 and Prompt F2) |

- [Next-stage N1–N6 backend contracts, evidence and Devin handoff](next-stage-implementation-oct-2026.md)
