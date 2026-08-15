# AIVO EduCore — Rollout Plan

- **Audited base:** `3feaa4928fec` (see [CURRENT_STATE_AUDIT.md](CURRENT_STATE_AUDIT.md))
- Companions: [GAP_LEDGER.md](GAP_LEDGER.md) (EP-25/EP-26/EP-30 and EP-X5..X8 cited
  below), [ROLLBACK_PLAN.md](ROLLBACK_PLAN.md) (every stage in this plan has a
  rollback edge there), [EVALUATION_PLAN.md](EVALUATION_PLAN.md) (the evidence this
  plan consumes), subsystem audits
  [`model-serving.md`](subsystem-audits/model-serving.md),
  [`ai-svc.md`](subsystem-audits/ai-svc.md),
  [`tutor-stack.md`](subsystem-audits/tutor-stack.md).
- Honesty preamble: at the audited base **zero deployment bindings exist**
  (`model_deployment_bindings` has no rows — CURRENT_STATE_AUDIT §1), no AIVO
  artifact has ever entered SHADOW, and every learner token is served by the
  hosted cascade. The ladder machinery below is executable and CI-proven at toy
  scale; every piece of stage *evidence* is **planned (this program)** or
  **blocked-external(EP-X7/EP-X8)**. Per rule 30, nothing measured against the
  CPU proof artifact (`ml/artifacts/aivo-educore-v0.1.0/`) is ever stage
  evidence.

## 1. The preserved ladder (current, executable)

The program keeps the existing ladder unchanged:

```
DRAFT → APPROVED → QUEUED → RUNNING → COMPLETED → EVALUATING → QUALIFIED
      → REGISTERED → SHADOW → STAGING → CANARY → PRODUCTION
```

- Campaign side: closed transition map with TS+Python twin literals pinning
  digest `sha256:dd7314b9…`; human-only edges are structurally unreachable with
  the runner token (`model_program.py:1583-1597` asserts
  `_RUNNER_EDGES ∩ HUMAN_ONLY_TRANSITIONS = ∅`). Serving-ladder campaign states
  require a matching deployment binding at that stage
  (`model_program.py:1199-1216`); the only edges exempt from the binding
  requirement are the two demotions (`_DEMOTIONS`, `model_program.py:1118-1120`),
  and demotions require a written reason (`model_program.py:1159-1160`).
- Binding side: registration requires a signed, verified `TrainingReceipt`
  (`deployments.py:110-139`; `evaluate_promotion`,
  `ml/src/aivo_ml/receipts.py:332-362` — staging+ requires `data_origin == "real"`,
  canary/production additionally require a contamination-scan digest). Stage N
  requires a prior **`receipt_status='verified'`** binding at stage N−1 for the
  same (modelId, modelVersion) (`deployments.py:148-171`); `unverified_legacy`
  rungs cannot justify promotion. Canary/production bindings must carry a
  real-data scorecard and a `rollbackDeploymentId`
  (`contracts.py:113-118`).
- **No auto-promotion exists and none is added.** No code path advances a
  campaign or binding without a human actor id; the ai-svc SLO monitor can only
  *halt* (`self_hosted_route.py:292-325`), never promote; the program's canary
  auto-halt (§4) demotes, never advances.

Hosted fallback (LiteLLM cascade, `llm_gateway.py:55-62`) **stays configured
after PRODUCTION** — its removal is a separate future decision, not part of any
promotion. Deterministic fallback (`planSession`,
`packages/tutor-runtime/src/index.ts:133`; `SessionMachine.proposeTransition`,
`packages/stage-runtime/src/SessionMachine.ts:196-236`) is always operational
and is never a stage-gated capability.

## 2. Per-stage entry/exit evidence

Everything in the "exit evidence" rows is **planned (this program)** unless
cited to code; the enforcement points named in "entry gates" are current code.

### 2.1 SHADOW

- **Entry gates (current):** verified receipt + QUALIFIED campaign + REGISTERED
  (offline) predecessor binding (`deployments.py:148-171`). Scorecard from suite
  `edu-eval/2.0.0` with zero `not_run`/`insufficient_evidence` categories
  (`not_run` blocks qualification — `ml/src/aivo_ml/evals/scorecard.py:143-159`).
- **Mechanics (current):** shadow-invoke serves the **production/hosted result
  to the learner**; the shadow binding's output is computed side-by-side and
  returned as a non-authoritative `agrees` comparison; shadow failure never
  affects the caller (`invoke.py:198-255`). The learner always keeps the hosted
  response.
- **Planned (this program):** mirror *eligible* traffic only (consented tenants,
  no IEP-class routes, §5); persist shadow comparison records so exit evidence
  is queryable, per tutor.
- **Exit evidence (planned, all per-tutor as well as aggregate):** minimum soak
  (14 days, ≥ 5,000 mirrored turns/tutor); quality agreement vs the hosted
  response; tool-call validity and action-vocabulary conformance rates; zero
  safety-category regressions; latency p50/p95 and cost per turn vs hosted;
  per-tutor outcome deltas. A tutor with insufficient shadow volume is
  `insufficient_evidence` and **blocks** — the aggregate never hides a
  per-tutor hole.

### 2.2 STAGING

- **Population:** internal users, test tenants, synthetic learners only. No
  real-learner traffic.
- **Entry gates (current):** verified-receipt predecessor at SHADOW; staging+
  refuses synthetic-corpus receipts (`receipts.py:356-357`).
- **Exit evidence (planned):** the **full suite `edu-eval/2.0.0` re-run against
  the deployed runtime** (vLLM bundle behind the gateway), not the
  training-side artifact — same digest, served bytes; all 28 blocking
  categories + 14 per-tutor certifications + IEP hard-fail suite; runtime image
  digest recorded (never a placeholder string — EP-46); k8s
  liveness/readiness/rollback drill executed once against the staging
  deployment.

### 2.3 CANARY

- **Population:** explicit tenant cohorts and an explicit tutor list, at a
  configurable percentage. Never "everyone minus opt-outs".
- **Entry gates (current):** two-person approval (§6); binding requires
  real-data scorecard + contamination digest + `rollbackDeploymentId`
  (`contracts.py:113-118`, `receipts.py:359-360`); demotion edge back to
  STAGING exists and requires a reason (`model_program.py:1120,1159-1160`).
- **Mechanics (current + planned):** today percentage/cohort admission exists
  only upstream — ai-svc deterministic tenant-hash buckets with a pinned-tenant
  allowlist (`self_hosted_route.py:162-200`) gating self-hosted-vs-hosted, and
  tutor-svc learner-hash lifecycle admission (§3). The serving gateway itself
  picks the single most-recently-activated canary/production binding
  (`invoke.py:100-104`) — a canary activated after production takes 100 % of
  gateway traffic. **Stage-aware selection + rollout columns + deterministic
  cohort admission at the gateway is planned (this program, EP-26)**; until it
  lands, no canary binding may be activated after a production binding for the
  same model.
- **Auto-halt (current + planned):** ai-svc halts a model when its fallback
  rate breaches `AIVO_CANARY_MAX_FALLBACK_RATE` over the sliding window
  (`self_hosted_route.py:292-325`) — per-process counters, honest about being
  "not a substitute for real telemetry". Planned: halt conditions evaluated
  against durable metrics (EP-29) that trigger the automatic binding rollback
  in [ROLLBACK_PLAN.md](ROLLBACK_PLAN.md) §5.
- **Exit evidence (planned):** sustained canary window (14 days, volume floor
  per tutor), SLO adherence, zero unresolved safety incidents, fallback rate
  under threshold, cost within budget envelope, human PIR of every halt that
  fired. Hosted fallback stays configured throughout and after.

### 2.4 PRODUCTION

- **Tutor-by-tutor eligibility:** production is not a single switch. Each of
  the 14 tutors advances only on its own certification category
  (per-tutor suites in `edu-eval/2.0.0` — EVALUATION_PLAN) plus its tutor-plane
  lifecycle row (`STAGE_ACTIONS`, `agentOps.ts:594-616`). A tutor whose
  certification is `failed`/`insufficient_evidence` stays behind while others
  advance.
- **Tenant controls:** tenant opt-out honored at admission; pinned tenant
  allowlists (`self_hosted_route.py:182-200`) remain available for staged
  tenant enablement.
- **Continued hosted fallback:** the cascade remains configured; per-turn
  attribution stays honest (`TurnServing` claims `aivo_self_hosted` only on
  gateway attribution — `agent/loop.py:247-249`).
- **Kill + rollback:** per-model kill switch (`invoke.py:50-52,92-93`; DB-backed
  version planned, EP-30) and per-tutor kill (`agentOps.ts:549-577`,
  step-up-guarded) both live; one-call binding rollback
  (`deployments.py:228-306`); automatic rollback conditions and incident
  response are in [ROLLBACK_PLAN.md](ROLLBACK_PLAN.md) §§3-6.

## 3. Admission semantics (pinned)

Learner-hash admission is the existing tutor-plane mechanism and the program
keeps its semantics exactly (`rolloutAdmits`,
`tutor-lifecycle.ts:201-211` — FNV-1a(learnerId) mod 100 < percent):

- **Raising the percent only adds learners** — a learner admitted at N % is
  admitted at every M ≥ N (stable hash; comment at
  `tutor-lifecycle.ts:193-199`).
- **Lowering the percent evicts** learners whose bucket now falls outside — but
  admission is consumed **only at session open** (`admitByLifecycle`,
  `tutor-lifecycle.ts:228`; called from `agentSession.ts:604`), so **running
  sessions finish**; the eviction takes effect at the learner's next session
  open. Lowering is an operator action with learner-visible effect and requires
  a reason like every lifecycle mutation.
- **Canary at 100 % IS the production promotion.** There is no separate promote
  action: `raise_traffic` from canary to 100 sets stage `production`
  (`agentOps.ts:955-959`). The same rule applies to the gateway-layer rollout
  columns when EP-26 lands: a canary binding at 100 % is registered as the
  production binding, never left as a permanent "full canary".
- Tenant-hash admission in ai-svc (`self_hosted_route.py:175-200`) is a
  distinct, coarser plane (self-hosted vs hosted, per tenant); it composes with
  — never replaces — learner-hash lifecycle admission and the planned gateway
  cohort admission. A request must pass every admission layer to be served by
  the canary artifact.

## 4. No auto-promotion between stages

Restated as an invariant, because three different planes could each be misread
as promoting: (a) the ai-svc SLO monitor only halts/suppresses
(`self_hosted_route.py:292-325`); (b) the runner token structurally cannot take
human-only campaign edges (`model_program.py:1583-1597`); (c) tutor-plane stage
advances are operator actions blocked by `recertRequired`
(`agentOps.ts:910-915`). Time, soak, or green metrics never advance anything by
themselves — they make a human promotion *permissible*, and the evidence is
recorded on the decision.

## 5. IEP-class routes ignore canary percent

Program decision: routes serving the IEP Agent domain (`iep-svc` execution,
ai-svc `POST /api/ai/iep-agent/turn`) **never participate in canary
percentages**. They route to a **certified artifact only** — an AIVO artifact
whose separate IEP hard-fail suite (EVALUATION_PLAN) passed and which holds a
PRODUCTION binding — or to the hosted cascade. No bucket hash, no percentage,
no cohort experimentation on IEP-class traffic. The IEP Agent also never routes
to the reserved specialist ids `aivo-math`/`aivo-code` (pinned program
decision). Current state: the IEP agent is not routed to any self-hosted model
at all ([`tutor-stack.md`](subsystem-audits/tutor-stack.md) §INVENTORY), and the
canary IEP-learner cohort exclusion is explicitly *unenforced future policy*
(`tutor-lifecycle.ts:197-199`) — enforcing it is **planned (this program)**;
until the enforcement lands, no canary that could receive IEP-learner traffic
may be opened.

## 6. Who approves what

Two distinct humans on every promotion-class decision; no AI agent, runner, or
orchestration process ever holds an approval identity. "Distinct" is enforced
in code wherever a mechanism exists today, and by CODEOWNERS-gated review
(EP-34) plus the audit trail elsewhere.

| Decision | Approver(s) | Enforcement |
|---|---|---|
| Dataset manifest approval | data steward + distinct second reviewer | decision route binds the digests the approver saw (`model_program.py:673-715`); two-person compare vs `created_by` |
| Base-model approval | Legal/Compliance + Security, distinct from registrant | service-code two-person rule (`model_program.py:914-971`); registry rows (EP-2) |
| Campaign APPROVED | human approver distinct from creator | DB CHECK (migration 0214; CURRENT_STATE_AUDIT §2.1) |
| REGISTERED binding | platform admin | receipt gate refuses without verified receipt (`deployments.py:110-139`) |
| SHADOW→STAGING, STAGING→CANARY, CANARY→PRODUCTION | platform admin proposes + distinct second human co-signs | campaign human-only edges (`model_program.py:1583-1597`); two-person co-sign on traffic stages **planned (this program)** as a DB CHECK mirroring 0214 |
| Tutor stage advance (`enable_shadow`…`raise_traffic`) | ops operator, step-up-guarded, reason required | `STAGE_ACTIONS` (`agentOps.ts:594-616,858-`) |
| Recertification-hold clear | acting operator + `secondApprover` distinct from them | `agentOps.ts:1344-1354` (400 on same identity) |
| Production deploy environment | GitHub environment reviewers | release gates ([`infra-ci.md`](subsystem-audits/infra-ci.md)); protection settings blocked-external(EP-X10) |
| Removing hosted fallback | nobody in this program | out of scope by pinned decision |

No self-promotion: the training runner's token can only take
`_RUNNER_EDGES`; the gateway has no write path to bindings; tutor-svc
orchestrators cannot touch lifecycle rows. Any promotion evidence produced by
an AI system (eval runs, comparison reports) is input to a human decision and
is recorded as such on the decision row — it is never the decision.
