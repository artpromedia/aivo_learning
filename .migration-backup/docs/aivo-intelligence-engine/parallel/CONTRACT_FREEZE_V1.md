# Contract Freeze V1 — AIVO Adaptive Intelligence Engine

- **Contract package:** `packages/aivo-intelligence-contracts` (`@aivo/aivo-intelligence-contracts`)
- **Contract version:** `1.1.0` (additive V1.1: `./codecs` skill-state converters, `POLICY_VERSION_REGISTRY`, pack `contractVersion` accepts any `1.x`)
- **Frozen at base:** `AUDITED_BASE_SHA=11b3d51327b69b6fe4c3c1f0c952a90ff97e8278`
- **Audit timestamp:** `2026-08-10T00:37:39Z`
- **Owning lane:** Claude core-intelligence lane (session branch
  `claude/prompt-implementation-q7mqt1`, serving as the charter's
  `claude/aivo-core-intelligence-plane`)

## What is frozen

Semantics, not implementation details: field names, enum vocabularies,
validation bounds, and cross-field invariants. Ids are opaque non-empty
strings so services keep their own id formats. Internal storage may differ
from wire shape as long as the wire shape validates.

The V1 contract set (each name is a Zod schema in `src/schema.ts`, a JSON
Schema artifact in `schemas/<Name>.schema.json`, and a TypeScript type in the
zero-dependency `index` entry):

| Contract | Module | Notes |
|---|---|---|
| `VersionPins` / `PartialVersionPins` | `refs` | The six A1 pins: `brainRevisionId` (composite `<brainStateId>@v<brainVersion>` via `composeBrainRevisionId`), `governedProfileRevisionId` (uuid of `learner_adaptive_profiles`), `observedStateVersion` (monotonic integer), `curriculumVersion`, `accessPlanVersion`, `policyVersion` |
| `BrainIdentity` | `refs` | The pin quad tutor-svc already emits (migrations 0178/0184); approval statuses mirror ADR 0042 (`pending_parent_review`, `approved`, `amended`, `declined`; teach gate = `approved`/`amended`) |
| `GovernedProfileRevisionRef` | `refs` | Status vocabulary = persisted `learner_adaptive_profiles.review_status`: `pending_review`, `approved`, `superseded` |
| `ObservedStateCheckpointRef` | `refs` | Immutable, append-only checkpoints; integer version per `learner_observed_state_checkpoints` |
| `CurriculumNodeRef` | `refs` | 14 node kinds; prerequisite/compatibility relations are edges, not nodes |
| `ContentArtifactRef` | `refs` | Exact SHA-256 content binding; source kinds; optional license ref |
| `CapabilityReadiness` | `refs` | Uses the shared readiness-state vocabulary |
| `AssessmentEvidence` | `assessment` | Immutable channel; barrier ⇒ `scoringEligible=false`; scored ⇒ reviewed-bank item pin; channel ⇔ attribution agreement |
| `AccessBarrierEvent` | `assessment` | No score/outcome fields by construction |
| `LearnerSkillState` | `learner-state` | Grounded in the persisted `learner_skill_mastery` row (BKT/DKT store): `pMastery`/`theta`/`nObs`/channel tallies/`accessBarrierCount`/dual mastery flags; barriers never move the posterior. Trend vocabulary: `rising`, `stable`, `declining`, `volatile`, `unknown` |
| `LearnerGoalProgressState` | `learner-state` | Closed measure vocabulary with no compliance proxies |
| `ActionCandidate` | `policy` | `eligible` ⇔ all hard constraints passed; tutor must own subject |
| `NextBestLearningActionDecision` | `policy` | Full candidate set persisted; selected candidate must be eligible; active learned ranker ⇒ propensity |
| `AdaptivePolicyOutcome` | `policy` | Closed reward vocabulary; `EXCLUDED_REWARD_PROXIES` provably disjoint |
| `AppliedDecisionReceipt` | `policy` | `confirmed: true` literal + durable-state reference required |
| `ModelScorecardRef` | `model-plane` | Carries evaluation data origin and dataset manifest ids |
| `ModelDeploymentBinding` | `model-plane` | canary/production ⇒ real-data scorecard + rollback target; gateway route, never a raw runtime |
| `TutorCapabilityPack` | `tutor-capability-pack` | Subjects must equal the canonical mapping; per-capability readiness |
| `ApiErrorEnvelope` | `envelopes` | Stable machine error codes; `retryable` flag |
| `UnavailableStateEnvelope` | `envelopes` | Honest non-ready states; `ready` unrepresentable |

Shared vocabularies (also frozen): 14 tutor keys, 16 subject ids, the
canonical tutor→subject mapping, grade bands/levels, tenancy kinds, surfaces,
response modes, evidence channels (`independent`/`supported`), readiness
states (`ready`, `degraded`, `insufficient-bank`, `unsupported-locale`,
`unvalidated-modality`, `pending-review`, `unavailable`), and the legacy
subject alias map (`LEGACY_SUBJECT_ALIASES` + `canonicalizeSubject`) that
reconciles the four subject vocabularies coexisting in main (contracts
kebab-case canon; skill-graphs snake_case seeds; @aivo/scoring
`canonicalSubjectKey`, which emits `life-skills` where the canon is `life`;
curriculum-svc free-text). New code writes canonical ids; converters go
through the map at every boundary.

## Consumption

- **TypeScript (platform-neutral, React Native safe):**
  `import { TUTOR_KEYS, type AssessmentEvidence } from "@aivo/aivo-intelligence-contracts"`
- **Runtime validation (services, BFFs):**
  `import { assessmentEvidenceSchema, CONTRACT_SCHEMAS } from "@aivo/aivo-intelligence-contracts/schema"`
- **Golden fixtures (integration tests — real shapes, honest non-success included):**
  `import { CONTRACT_FIXTURES } from "@aivo/aivo-intelligence-contracts/fixtures"`
- **Non-TypeScript consumers (Python services, pipelines, OpenAPI components):**
  the JSON Schema artifacts under `packages/aivo-intelligence-contracts/schemas/`.
  They are draft-07 (`jsonSchema7`) and embeddable in OpenAPI 3.1 components.

`pnpm --filter @aivo/aivo-intelligence-contracts run schemas:check` fails when
artifacts drift from the Zod source; `schemas:generate` regenerates them.

## Change rules after the freeze

1. The Claude core lane may make **additive V1.x changes only** (new optional
   fields, new enum values where consumers are forward-tolerant, new
   contracts). Every additive change bumps `CONTRACT_VERSION` minor and is
   noted in `claude-to-codex-impact.md`.
2. **Breaking changes require V2 contracts** and compatibility adapters; V1
   continues to validate until every consumer migrates.
3. The Codex product lane must **not edit this package**. Contract needs go in
   `docs/aivo-intelligence-engine/parallel/codex-to-claude-api-needs.md`.
4. Compatibility tests (`src/*.test.ts`, 68 tests) and the artifact sync check
   are the freeze's executable guarantee; a change that fails them is a
   breaking change by definition.
