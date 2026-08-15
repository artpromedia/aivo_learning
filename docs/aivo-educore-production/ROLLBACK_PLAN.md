# AIVO EduCore — Rollback Plan

- **Audited base:** `3feaa4928fec` (see [CURRENT_STATE_AUDIT.md](CURRENT_STATE_AUDIT.md))
- Companions: [ROLLOUT_PLAN.md](ROLLOUT_PLAN.md) (the stages these levers undo),
  [GAP_LEDGER.md](GAP_LEDGER.md) (EP-25/EP-26/EP-29/EP-30), subsystem audits
  [`model-serving.md`](subsystem-audits/model-serving.md),
  [`ai-svc.md`](subsystem-audits/ai-svc.md),
  [`tutor-stack.md`](subsystem-audits/tutor-stack.md); carries forward the
  no-silent-rollback list of
  [docs/tutor-agent-program/ROLLBACK_PLAN.md](../tutor-agent-program/ROLLBACK_PLAN.md).
- Honesty preamble: at the audited base there is nothing live to roll back —
  zero bindings, zero self-hosted traffic. The levers in §1 are executable and
  tested now; §2 additions and §5 automatic wiring are **planned (this
  program)** and are never described here as operating today.

## 1. Current mechanisms (executable, cited)

| Lever | What it does | Evidence |
|---|---|---|
| **One-call binding rollback** | `POST /internal/deployments/{id}/rollback` deactivates the active binding and re-activates its `rollback_deployment_id` in one transaction, `FOR UPDATE` row locks. Fails closed with 409 on: binding not active, no rollback target, target row missing, cross-model or cross-stage target. | `deployments.py:228-306`; tested `test_receipt_gate.py:155-212` |
| **Rollback pointer minted at registration** | Registering a new active binding deactivates the prior active (model, stage) row in the same transaction and returns it as the natural rollback pointer; canary/production bindings are *rejected* without a `rollbackDeploymentId`. | `deployments.py:172-223`; `contracts.py:113-118` |
| **Campaign demotion edges with reason** | `canary→staging` and `production→canary` are first-class transitions (`_DEMOTIONS`), exempt from the matching-binding requirement (so a demotion can be recorded even when the binding is already gone) and **refused without a written reason**. | `model_program.py:1118-1120,1159-1160,1199` |
| **Per-tutor `rollback_profile`** | Lifecycle action valid from any stage shadow…degraded; resets the tutor to registry state `trained` @ 0 % rollout — "the last stage that needs no persisted operator decision to justify". Step-up-guarded, reason required, hash-chained audit row. Deliberately does **not** clear `recertRequired` (`// NEVER touches recertRequired`). | `agentOps.ts:594-616,960-965,983-984` |
| **Per-model kill switch** | `AIVO_MODEL_KILL_SWITCH` comma list checked *before* the DB lookup; 503 `reasonCodes:["kill-switch"]`; surfaced in `/health`. Env-only: flipping it requires an env change + restart. | `invoke.py:50-52,92-93`; `main.py:39-43`; tested `test_gateway.py:194-198` |
| **Per-tutor pause/kill** | `pause`/`resume` role-gated soft stops; `kill`/`restore` step-up-guarded; effect within the 15 s controls-cache window at every new session open; other 13 tutors unaffected. | `agentOps.ts:549-577`; `tutor-controls.ts:103-175` |
| **Per-tool kill** | Domain-tool kill switches short-circuit orchestrator dispatch as an `{error}` payload identical to a tool failure — the tutor keeps every other capability. | `agentOps.ts:1074-1079`; `orchestrator.ts:907-910` |
| **Self-hosted plane withdrawal** | `AIVO_SELF_HOSTED_FIRST` unset / `AIVO_SELF_HOSTED_ROLLOUT_PERCENT` 0 → ai-svc routes everything hosted; malformed percent fails safe to 0. | `self_hosted_route.py:116-145,166-172` |
| **Hosted fallback** | Always-configured LiteLLM cascade; every fallback is a typed outcome in a routing receipt; AIVO-family ids never reach vendor SDKs. | `llm_gateway.py:55-62,310,485`; `self_hosted_route.py:105-113` |
| **Deterministic fallback** | `planSession` planner authority + `SessionMachine.proposeTransition` rejection with `deterministicNext` + sticky `AgentLadder` degradation — zero-LLM operation is always available and never stage-gated. | `tutor-runtime/src/index.ts:133`; `SessionMachine.ts:196-236`; `agent-ladder.ts` |
| **Automatic suppression (ai-svc)** | SLO canary halt (fallback-rate breach over sliding window → timed halt) and per-fallback availability breaker — temporary routing suppression, not a binding change; per-process state, resets on restart. | `self_hosted_route.py:292-325,379-398`; halt surface `:221-230` |

Known caveat, stated not fixed here: tutor controls **fail open** on a controls
read failure (stale cache or empty map, `tutor-controls.ts:88-93`) — a kill can
be invisible for up to 15 s per replica plus the outage window. And
`rollback_profile` targets `trained` @ 0 % because the registry is frozen at
`trained` today; if the compiled registry state ever advances, the action would
silently under-rollback ([`tutor-stack.md`](subsystem-audits/tutor-stack.md)
§RISKS) — re-pinning that target is part of this program's tutor-plane work.

## 2. Target additions — planned (this program)

- **DB-backed kill switch (EP-30):** a kill flag on
  `model_deployment_bindings` plus an admin route, checked on every invoke, so
  a halt no longer requires an env change + restart. The env var is retained as
  an override (belt and suspenders); the env path is never removed.
- **Gateway digest verification (EP-25):** invoke cross-checks the runtime's
  self-reported `output.artifactDigest` (`ml/src/aivo_ml/runtime.py:102-109`)
  against the binding's `artifact_digest`, 502 on mismatch. Today attribution
  is stamped from the DB row and *not* verified against the runtime
  (`invoke.py:143-151`; [`model-serving.md`](subsystem-audits/model-serving.md)
  §RISKS) — a mis-pointed `AIVO_MODEL_RUNTIME_<ID>_URL` would mis-attribute.
  This check is also what makes a rollback *verifiable*: after re-activating
  the old binding, the served digest must match it or serving stops.
- **Stage-aware rollout columns at the gateway (EP-26):** gives canary rollback
  a lever finer than "deactivate the binding" — set percent to 0 without
  destroying the binding row.
- **Durable serving metrics (EP-29):** moves the automatic-halt inputs off
  per-process counters (which a crash-looping pod resets before they can trip —
  [`ai-svc.md`](subsystem-audits/ai-svc.md) §RISKS).

## 3. The rollback ladder (ordered by blast radius, fastest/narrowest first)

1. **One tool of one tutor** → per-tool kill (`agentOps.ts:1074-1079`).
   Seconds; one capability of one tutor.
2. **One tutor** → pause (soft, resumable) or kill (step-up)
   (`agentOps.ts:549-577`). ≤ 15 s cache window; 13 tutors unaffected.
3. **One tutor's rollout** → `lower_traffic` (evicts learners at next session
   open; running sessions finish — ROLLOUT_PLAN §3) or `rollback_profile` to
   `trained` @ 0 % (`agentOps.ts:960-965`).
4. **One model version** → one-call binding rollback
   (`deployments.py:228-306`): the previous verified binding serves again.
   This is the canonical "bad artifact" move.
5. **One model entirely** → kill switch (`invoke.py:92-93`; DB-backed once
   EP-30 lands). Gateway refuses; ai-svc counts the fallback and serves
   hosted.
6. **Whole self-hosted plane** → `AIVO_SELF_HOSTED_FIRST` unset or rollout
   percent 0 (`self_hosted_route.py:116-145`). Byte-identical hosted-cascade
   behavior; the fleet notices nothing but attribution.
7. **Whole agentic surface** → unset `AIVO_FEATURE_TUTOR_AGENTIC_MODE`
   (dual-gated OFF at rest; deterministic tutoring is never load-bearing on
   agentic — [`tutor-stack.md`](subsystem-audits/tutor-stack.md) §BEHAVIOR).
8. **Governance record** → campaign demotion `production→canary` /
   `canary→staging` with reason (`model_program.py:1120,1159-1160`). Not an
   emergency lever — it is the *record* that must follow every use of 4-6
   (§6).
9. **Service/image rollback** → digest-pinned redeploy of
   gateway/ai-svc/tutor-svc via the existing release path (digest-only deploy
   surfaces — [`infra-ci.md`](subsystem-audits/infra-ci.md)). Slowest, widest;
   for code defects, not model defects.

Levers compose: a safety incident typically fires 2 (or 5) immediately, then 4
deliberately, then 8 as the record.

## 4. What each rollback does — and does NOT — roll back

| Rollback | Rolls back | Does NOT roll back |
|---|---|---|
| Binding rollback | which artifact serves | the campaign row (demotion must be recorded separately, §6); the new binding row (deactivated, retained); any bytes in object storage (content-addressed, immutable) |
| Campaign demotion | governance stage | bindings (independent; deactivate/rollback separately); receipts, scorecards, event log (append-only, `model_program.py:129-146`) |
| `rollback_profile` | tutor stage + rollout | `recertRequired` (`agentOps.ts:983-984`); controls (pause/kill are separate); audit rows |
| Kill switch | traffic | binding rows (still active, still true records); receipts |
| Plane withdrawal | routing preference | routing receipts already written; budget ledger entries |
| Service rollback | code | schema (down migrations are separate, deliberate acts); data |

**Never rolled back, by anyone, for any reason:** learner data and outcomes
(`tutor_agent_outcomes`, `tutor_decision_traces`), training receipts, routing
receipts, scorecards, hash-chained ops audit rows (`agentOps.ts:453-484`),
campaign transition events, manifest/approval/revocation records. These are the
evidence that the rollback happened and why; deleting or rewriting any of them
converts a rollback into a cover-up. A wrong record gets a dated correction
record alongside it (the EP-41 pattern), never an edit.

## 5. Incident-triggered automatic rollback

Current: the only automatic actions are ai-svc's timed canary halt and
availability breaker (§1) — routing suppression that expires; **no monitor
touches `model_deployment_bindings`**
([`model-serving.md`](subsystem-audits/model-serving.md) §GAPS 3).

Planned (this program): an alert-driven executor that calls the existing
one-call rollback path (never a new privileged path) when, on durable metrics
(EP-29), any of the following hold for a canary or production binding:

- any safety hard-fail-class event attributed to the artifact (single event —
  no threshold);
- fallback rate over threshold for the sustained window (the SLO the ai-svc
  halt approximates today);
- invalid-action or schema-violation rate over threshold;
- latency p95 over budget for the sustained window;
- attribution mismatch (once EP-25 lands, any digest-mismatch 502);
- eligibility violation: any IEP-class request observed admitted by
  canary-percent logic (ROLLOUT_PLAN §5) — this one also fires the kill
  switch.

Automatic action = binding rollback + kill of the demoted binding + incident
row. Automatic action is **never** promotion, never a percent raise, and never
deletes anything.

## 6. Post-rollback obligations

1. **Incident row immediately** (`tutor_agent_incidents` exists —
   `packages/db/src/schema/learning.ts:323`; model-plane incident records are
   program work, EP-1 contracts).
2. **Campaign demotion recorded with reason** (`model_program.py:1159-1160`)
   within one business day of any binding rollback — the governance record may
   lag the emergency lever, never be skipped.
3. **Recertification hold set** on every affected tutor (recert `require`
   action); clearing it later needs a distinct second approver
   (`agentOps.ts:1344-1354`).
4. **PIR before traffic raises resume.** No `raise_traffic`, no re-promotion,
   no kill-switch removal until a written post-incident review is signed by two
   humans, one of whom did not operate the rollback. The PIR names: trigger,
   levers used with timestamps, learner impact, evidence links (receipts,
   scorecard, audit rows), and the gate change that would have caught it.
5. **Re-qualification, not re-activation, for quality/safety causes:** a rolled
   back artifact returns only through EVALUATING→QUALIFIED again; a REJECTED
   artifact never returns under a new version string
   ([TRAINING_AND_PROMOTION_RUNBOOK](../aivo-model-program/TRAINING_AND_PROMOTION_RUNBOOK.md) §6).

## 7. No silent rollback

Carried verbatim from
[docs/tutor-agent-program/ROLLBACK_PLAN.md](../tutor-agent-program/ROLLBACK_PLAN.md)
— reverting any of these re-opens a known hole and must be a reviewed,
announced decision, never a drive-by:

- the service-token fix on the three HTTP domain-tool adapters
  (`agent/tools.ts`) — reverting re-introduces guaranteed 401s previously
  masked by the off-by-default gates;
- the per-tutor fail-closed rule in production (`AGENT_ENABLED_TUTORS` unset ⇒
  nobody serves) — reverting lets any tutor open an agent session past the
  global gates without its certification boundary.

Extended by this program (same rule; CODEOWNERS on these paths — EP-34):

- the receipt gate on binding registration and the verified-receipt ladder
  predecessor (`deployments.py:110-171`), including the `unverified_legacy`
  quarantine (migration 0215 CHECKs);
- `evaluate_promotion`'s real-data and contamination requirements
  (`receipts.py:356-360`) and the traffic-stage
  real-scorecard/rollback-target checks (`contracts.py:113-118`);
- `not_run`/`insufficient_evidence` blocking qualification
  (`ml/src/aivo_ml/evals/scorecard.py:143-159`);
- the demotion-reason requirement (`model_program.py:1159-1160`) and the
  runner-token/human-edge disjointness assertion (`model_program.py:1595-1597`);
- the unconditional hosted-provider egress denylist (`egress.py:31-46`) and
  default-deny NetworkPolicy;
- the kill-switch check preceding the DB lookup (`invoke.py:92-93`) and, once
  landed, the DB kill flag (EP-30) and gateway digest cross-check (EP-25);
- two-person rules: campaign-approval DB CHECK (0214), recert second-approver
  check (`agentOps.ts:1344-1354`);
- digest-only deploy enforcement on every deploy surface
  ([`infra-ci.md`](subsystem-audits/infra-ci.md));
- hosted-fallback configuration and the deterministic-fallback planner
  authority — removing either is out of this program's scope by pinned
  decision.
