# All-Tutors Agentic Program — Rollback Plan

> Scope: everything on `claude/all-tutors-agentic-adaptive-engine`.
> Design premise: the agentic surface is OFF at rest (dual global gates) and
> per-tutor fail-closed in production, so most rollbacks are configuration,
> not deployments.

## Runtime rollback ladder (fastest first)

1. **One tutor misbehaving** → `POST /api/tutor/agent/ops/:tutorKey/pause`
   (resumable) or `/kill` (hard). Takes effect within the controls-cache
   window (≤15 s) on every new session open. Other 13 tutors unaffected.
2. **Fleet-wide withdrawal** → unset `AIVO_FEATURE_TUTOR_AGENTIC_MODE`
   (operator rollout flag). Deterministic tutoring is unaffected — agentic
   is never load-bearing (ladder guarantees).
3. **Certification doubt** → the evidence gate already fails closed on any
   scorecard mismatch/age; deleting the mounted scorecard withdraws the
   surface without a deploy.
4. **Client wiring trouble** → the `agentic` field on prepare defaults to
   unavailable; setting tutor-svc unreachable (or removing `TUTOR_SVC_URL`
   from the web server env) reverts clients to the pre-program behavior with
   no client deploy. All agent calls in the shared hook are best-effort:
   their failure never breaks a lesson.
5. **Code-runner concern** → unset `CODE_RUNNER_MODE` (default disabled):
   `run_code` returns its honest unavailable error; pixel keeps every other
   capability.
6. **Serving-receipt concern** → the receipt fields are additive and
   nullable; ai-svc TurnServing defaults to `deterministic_fallback` and
   cannot claim self-hosted without gateway attribution. No rollback lever
   needed beyond normal service rollback.

## Schema rollback

Migration `0216_tutor_agent_program` has a committed down migration
(`packages/db/drizzle/down/0216_tutor_agent_program.down.sql`):
drops `tutor_agent_outcomes`, `tutor_agent_controls`, and the nine
nullable columns added to `tutor_decision_traces`. All additions are
nullable/additive — rolling the code back WITHOUT the schema rollback is
safe (old code ignores the columns/tables).

## Contract rollback

V1.2 is additive over V1.1 (new module + new registry entries; no existing
contract changed). Consumers pinned to existing contracts are unaffected.
Reverting means removing the `tutor-agent` module and regenerating the
schema artifacts; no data migration is implied.

## Dataset/manifest rollback

The 15 manifests are draft data files with zero examples; deleting them has
no runtime effect. The coverage gate lives in `ml/` and only runs inside
training tooling.

## Git rollback

Every phase landed as a separate commit on this branch. A full revert is
`git revert` of the branch commits in reverse order; no commit rewrites
history or touches unrelated paths. The audited base is
`60e9c405a7046e6c1d6d7eccf02ad8b45a1ac5c3`.

## What must NOT be rolled back silently

- The service-token fix on the three HTTP domain-tool adapters
  (`agent/tools.ts`): reverting it re-introduces guaranteed 401s that were
  previously masked by the off-by-default gates.
- The per-tutor fail-closed rule in production (`AGENT_ENABLED_TUTORS`
  unset ⇒ nobody serves): reverting restores the pre-program behavior where
  any tutor could open an agent session once the global gates passed,
  without its certification boundary.
