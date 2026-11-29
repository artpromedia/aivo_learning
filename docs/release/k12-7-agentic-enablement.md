---
status: current
owner: ai-platform
last_verified: 2026-11-27
---

# K12-7 · Agentic Tutor Surface Enablement

This document records the enablement of the agentic tutor surface across `staging`
and `production`, traces every runtime, certification, consent, model-routing, and
client gate in the path, and states what remains owner-controlled.

## 1. Certification basis

- **Automated pipeline:** `Build & Publish Artifacts` →
  `.github/workflows/agent-certification.yml` certifies every push to `main`
  against the exact built image digests (`post-image-http`). This branch receives
  its own sealed scorecard automatically when merged to `main` and built.
- **Latest `main` evidence:** Run `43884430886` (job `133387331754`, commit
  `d4c36e9e`) sealed a `post-image-http` scorecard under serving mode `auto` on
  the disclosed interim Anthropic model because owned GPU serving was
  unavailable. All 14 tutors passed over seven live scenarios each (threshold `0.75`,
  zero hard fails; `pixel` and `atlas` scored `0.857`, six of seven, the remaining twelve `1.0`).

## 2. What is enabled where

| Control | Where set | Value | Scope |
|---|---|---|---|
| `AIVO_FEATURE_TUTOR_AGENTIC_MODE` | `infra/k8s/base/enterprise/feature-flags-configmap.yaml` (`aivo-enterprise-flags`) | `"true"` | Mounted non-optionally (`optional: false`) by `tutor-svc` and `ai-svc` in staging & production |
| `TUTOR_AGENTIC_ENABLED` | `infra/helm/aivo-service/values-{staging,production}-{tutor,ai}-svc.yaml` | `"1"` | Staging & production pods for `tutor-svc` and `ai-svc` |
| `AGENT_ENABLED_TUTORS` | `infra/helm/aivo-service/values-{staging,production}-{tutor,ai}-svc.yaml` | `nova,sage,spark,chrono,pixel,echo,harmony,atlas,cadence,vigor,lingua,forge,compass,muse` | All 14 canonical tutors in staging & production |
| `agentScorecard.enabled` | `infra/helm/aivo-service/values-{staging,production}-{tutor,ai}-svc.yaml` | `true` (`agent-eval-scorecard`) | Mounts `AGENT_SCORECARD_PATH` + injects `AGENT_IMAGE_DIGEST` |

### Fail-closed verification layers (unchanged)

1. **Pre-deploy (`verify-certification` in `deploy-staging.yml` and
   `deploy-production.yml`):**
   - `scripts/ci/verify-release-manifest.mjs` and
     `scripts/ci/verify-agent-scorecard.mjs` verify commit SHA, post-image HTTP
     execution mode, digest bindings, and S3 evidence manifest integrity.
   - `scripts/ci/check-agent-enabled-tutors-scorecard.mjs` verifies `tutor-svc`
     and `ai-svc` `AGENT_ENABLED_TUTORS` / `TUTOR_AGENTIC_ENABLED` parity and
     refuses deployment before rollout if any enabled tutor is absent,
     not `passed`, or has `hardFail: true`.
2. **CI drift guard:** `scripts/ci/check-guardrail-flags-render.mjs` and
   `scripts/ci/check-agent-enabled-tutors-scorecard.mjs --config-only` (in
   `ci.yml`) fail PRs where `tutor-svc` and `ai-svc` drift apart or list
   non-canonical/empty tutor sets.
3. **Pod boot:** `services/tutor-svc/src/certification/verify-scorecard.ts` and
   `services/ai-svc/src/ai_svc/certification/verify.py` refuse to start in
   staging/production on any missing scorecard, non-`certified` status,
   non-`post-image-http` mode, SHA/digest mismatch, or non-`passed` enabled tutor.
4. **Session availability & open (`services/tutor-svc/src/agent/agentic-availability.ts`,
   `eval-gate.ts`, `tutor-controls.ts`):** Requires `tutorAgenticMode` ON **and**
   `TUTOR_AGENTIC_ENABLED="1"` with a valid sha/digest-bound v3 live-model
   scorecard **and** tutor membership in `AGENT_ENABLED_TUTORS`. Without the
   evidence gate, `/api/tutor/agent/session/open` returns HTTP 403 `AGENTIC_DISABLED`.

## 3. Trace of remaining runtime gates

### 3.1 Agent-turn model routing (`ai-svc`)

- **Tier mapping (`services/ai-svc/src/ai_svc/agent/tiering.py`):** Defaults map
  `decision` → `aivo-educore`, `teach` → `aivo-tutor`, `plan` → `aivo-reasoner`.
  Both `values-staging-ai-svc.yaml` and `values-production-ai-svc.yaml` override
  all tiers to owned pool IDs:
  - `AIVO_AGENT_MODELS_DECISION: "aivo-tutor"`
  - `AIVO_AGENT_MODELS_TEACH: "aivo-tutor"`
  - `AIVO_AGENT_MODELS_PLAN: "aivo-reasoner"`
- **Hosted ID boot guard:** `assert_agent_tiers_self_hosted()` refuses to boot in
  `staging` or `production` if any `AIVO_AGENT_MODELS_{DECISION,TEACH,PLAN}` env
  var names a vendor model rather than an owned `aivo-*` model.
- **Self-hosted routing (`services/ai-svc/src/ai_svc/services/self_hosted_route.py`):**
  - `AIVO_MODEL_GATEWAY_URL` points at the namespace `model-serving-svc`,
    authenticated by projected service-account token
    (`AIVO_WORKLOAD_TOKEN_FILE=/var/run/secrets/aivo/workload-identity/model-serving-invoke`).
  - `AIVO_SELF_HOSTED_MODELS="aivo-tutor,aivo-reasoner"`,
    `AIVO_SELF_HOSTED_DEFAULT_MODEL="aivo-tutor"`.
  - Dual-model rollout is pinned to `AIVO_FEATURE_DUAL_MODEL_ROUTING="true"`,
    `AIVO_DUAL_MODEL_ROLLOUT_STAGE="internal_eval"`, `AIVO_DUAL_MODEL_ROLLOUT_PERCENT="0"`,
    and deterministic FNV-1a learner-hash percentage/tenant allowlists
    (`AIVO_SELF_HOSTED_ROLLOUT_PERCENT`, `AIVO_SELF_HOSTED_TENANTS`).

### 3.2 Owned serving-binding ceilings (`model-serving-svc`)

- `services/model-serving-svc/src/model_serving_svc/serving_ceiling.py` enforces
  signed payload ceilings regardless of Helm flags:
  - `aivo-tutor` is capped at `internal_eval` (synthetic traffic only; live
    learner traffic is refused until signed traffic-stage approvals advance).
  - `aivo-reasoner` is capped at `adaptation_only` / `internal_eval`.
- When the owned gateway is unconfigured, times out, or refuses a traffic stage,
  the owned call fails over in `llm_gateway.py` with `skipped_self_hosted_unconfigured`,
  `self_hosted_fell_back`, `dual_model_unavailable`, or `dual_model_deadline`.

### 3.3 Anthropic fallback & per-learner `third_party_ai` consent

- **Fallback config (`services/ai-svc/src/ai_svc/services/anthropic_fallback.py`,
  `services/ai-svc/src/ai_svc/services/llm_gateway.py`):**
  - Both `values-staging-ai-svc.yaml` and `values-production-ai-svc.yaml` enable
    `AIVO_ANTHROPIC_FALLBACK_ENABLED: "true"`,
    `AIVO_OWNED_FIRST_TIMEOUT_SECONDS` (one value per surface), and
    `AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS: "30"` (`anthropic/claude-opus-5`
    in staging, `anthropic/claude-sonnet-4-6` in production).
  - High-impact IEP tasks and lesson-script generation never enter the Anthropic fallback.
  - Boot-time viability guard (`assert_anthropic_fallback_boot_viable()` in
    `services/ai-svc/src/ai_svc/services/anthropic_fallback.py`, wired into
    `services/ai-svc/src/ai_svc/main.py`): in production/staging, if the owned
    model plane has zero live learner traffic bindings and
    `AIVO_ANTHROPIC_FALLBACK_ENABLED=true` while `AIVO_ANTHROPIC_FALLBACK_TENANTS`
    is unset/empty, `ai-svc` refuses to boot so tutoring is never deployed without
    any serving model.
  - Eligible text requests wait up to the 5 s owned timeout, then check:
    1. `AIVO_AI_KILL_SWITCH` (`services/ai-svc/src/ai_svc/services/ai_kill_switch.py`) —
       if engaged, every model call is aborted (`ai_kill_switch_engaged`).
    2. Tenant allowlist (`AIVO_ANTHROPIC_FALLBACK_TENANTS` — **fails closed when
       unset**, denying every tenant until explicitly allowlisted; additionally
       blocked for cutover tenants and past the serving-ceiling preflight).
    3. **Per-learner third-party AI consent** (`has_third_party_ai_permission(tenant_id,
       learner_ref)` in `services/ai-svc/src/ai_svc/services/third_party_ai_permission.py`),
       which queries `consents` (`status = 'active' AND revoked_at IS NULL` with
       scope `"third_party_ai"`; DB outages fail closed to `False`).
- **What a learner receives:**
  - **With `third_party_ai` consent:** when the owned model plane cannot serve the
    turn, the turn uses the disclosed Anthropic fallback, validates output against
    the structured surface schema + responsible-AI guardrails (one bounded retry on
    schema/safety rejection, never on provider refusal), and returns a live model
    agent turn.
  - **Without `third_party_ai` consent (when owned plane is unavailable):**
    `llm_gateway.py` refuses third-party egress with
    `SelfHostedUnavailable(..., attempted=[..., {"outcome": "third_party_ai_permission_missing"}])`.
    `ai_svc/agent/loop.py` converts `SelfHostedUnavailable` into
    `TurnResult(kind="fallback", fallback_reason="third_party_ai_permission_missing")`.
    `tutor-svc` `AgentOrchestrator` steps cleanly into its deterministic rung-degraded
    fallback progression (`kind: "deterministic"`): the learner keeps progressing through
    the authored pack steps without third-party model egress or an error wall.
  - Independently, `tutor_sessions.agent_state.consent.aiPersonalization` gates
    episodic memory reads and writes during the session.

### 3.4 Per-tutor lifecycle, kill switches & tenant switches

- `resolveTutorAgentGate()` (`services/tutor-svc/src/agent/tutor-controls.ts`) checks:
  1. Active, contract-valid `TutorAgentProfile`.
  2. Membership in `AGENT_ENABLED_TUTORS` (fail-closed in prod/staging when unset).
  3. DB table `tutor_agent_controls`: live `kill_switch` (`tutor_kill_switch`) and
     `paused` (`tutor_paused`), cached 15 s with a 150 s stale fail-closed ceiling
     (503 `tutor_authority_unavailable` if unreadable).
  4. DB table `tutor_agent_lifecycle` (`tutor-lifecycle.ts`): admits `canary`,
     `production`, and `degraded` (or `no_lifecycle_row` default); withholds `shadow`
     and retired stages; applies deterministic FNV-1a hash rollout (`rolloutPercent`).
- Tenant scoping controls exist on `AIVO_ANTHROPIC_FALLBACK_TENANTS`,
  `AIVO_SELF_HOSTED_TENANTS`, and `rollout` tenant overrides.

### 3.5 Web and mobile `/api/tutor/agent/*` entry points

- **Lesson prepare discovery (`apps/web/src/server/services/lesson-shell/store.ts` →
  `agentic.ts`):** calls `tutor-svc GET /api/tutor/agent/availability?tutorKey=...` and
  attaches `PrepareLessonResponse.agentic = { available, sessionRoute: "/api/tutor/agent/session" }`.
- **Shared client hook (`apps/web/src/lib/lesson-shell/useLessonSession.ts`):**
  used by both the web lesson player and mobile (`apps/mobile/src/screens/TutorStage.tsx`
  via `@/lib/lesson-shell/useLessonSession`). Calls `apps/web/src/lib/api/lesson-shell.ts`
  through the web BFF allowlist (`apps/web/src/lib/services/bff-allowlist.ts`, permitting
  `/api/tutor/agent/session/open`, `.../turn`, `.../close`, and
  `/api/tutor/agent/sessions/:param/{actions,evidence}`) only when
  `data.agentic?.available && data.agentic.sessionRoute` is true.
- **Embedded brain governance (`apps/web/src/server/brain/agentGovernance.ts`):**
  probes `GET /api/tutor/agent/availability?tutorKey=...` on a 15 s cache and drops
  embedded chat to deterministic fallback if `reasonCode` is `tutor_kill_switch` or
  `tutor_paused`.

## 4. K12-7 packs made reachable

Per `docs/curriculum/k12-7/README.md` §2 and §4, the agentic tutor session/plan route is
the route that serves objective-bound pack loops for every grade band:

- **Grade 1–2 K12-7 packs:** `coding-1-depth-fall-2026`, `coding-2-depth-fall-2026`,
  `social-studies-1-fall-2026`, `social-studies-2-fall-2026`, `math-1-fall-2026` (2.1.0),
  `math-2-fall-2026` (2.1.0), `writing-1-fall-2026`, `writing-2-fall-2026`,
  `ela-1-foundations-fall-2026`, and `ela-2-foundations-fall-2026`, alongside existing
  reviewed packs once the running image digest carries a valid sealed scorecard.
- **Honest scope caveat:** Enabling the route advances route availability; it does **not**
  by itself promote any sequence row in `docs/release/adaptive-learning-scope-matrix.md`
  to `qualified` (qualification still requires accepted v3 measurement items, cleared
  rights where partial, and executed candidate journeys).

## 5. Rollback

- **Immediate global withdrawal:** Remove `AIVO_FEATURE_TUTOR_AGENTIC_MODE` from
  `infra/k8s/base/enterprise/feature-flags-configmap.yaml` (or set it to `"false"`),
  apply the ConfigMap, and restart/roll `tutor-svc` and `ai-svc`. `/api/tutor/agent/session/open`
  immediately answers `403 AGENTIC_DISABLED`, and web/mobile fall back cleanly to the
  deterministic lesson shell.
- **Per-tutor withdrawal (no redeploy):** Set `kill_switch = true` or `paused = true`
  in `tutor_agent_controls` via ops endpoints (`tutorOpsStatus` / agent ops routes).
- **Emergency AI model stop:** Set `AIVO_AI_KILL_SWITCH=1` on `ai-svc`.

## 6. Owner-only steps outside this commit

1. **Merge & automated certification:** Merge this branch to `main` so `Build & Publish
   Artifacts` → `agent-certification.yml` seals a fresh `post-image-http` scorecard
   bound to the exact new `ai-svc` and `tutor-svc` image digests.
2. **GitHub Actions repository variables & secrets:** Maintain
   `AIVO_CERTIFICATION_SERVING`, `AGENT_EVAL_PROVIDER` / `AGENT_EVAL_MODEL` (optional
   override), `AIVO_MODEL_GATEWAY_URL`, `AIVO_SELF_HOSTED_MODELS`,
   `AIVO_SELF_HOSTED_DEFAULT_MODEL`, `RESPONSIBLE_AI_SVC_URL`, `ANTHROPIC_API_KEY`,
   `GHCR_PAT`, and evidence-store credentials.
3. **Vault secrets (`aivo-common-env` / `ai-common-secrets`):** Ensure `ANTHROPIC_API_KEY`
   is provisioned and funded in Vault for staging and production while interim Anthropic
   fallback remains active.
4. **Production promotion gate:** Approve the `production` GitHub Environment reviewer
   gate in `deploy-production.yml` (`publish-scorecard-secret` and deployment jobs).
5. **Serving policy decision:** Decide whether to keep certifying on
   `AIVO_CERTIFICATION_SERVING=auto` (disclosed interim Anthropic fallback) or restore
   owned GPU serving (`AIVO_CERTIFICATION_SERVING=owned` and signed gateway traffic-stage
   approvals) and retire the temporary Anthropic bridge.
