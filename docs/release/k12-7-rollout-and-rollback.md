# K12-7 adaptive learning candidate — rollout, rollback and monitors

This runbook covers only what the K12-7 candidate adds on top of `main` at
`d4c36e9e94054ec3c614f195da79e800829a0281`. It changes no deploy mechanism: the candidate ships through the
existing pipeline (Build & Publish → `deploy-staging.yml` → `deploy-production.yml`) and its production GO is
decided only by the P11 production certificate (`docs/release/production-certificate-runbook.md`). Nothing here
is a GO. No step below has been executed against staging or production.

## 1. What changes at runtime

| Area | Change | Learner-visible in the committed production configuration? |
|---|---|---|
| Content packs (code) | Eight new sealed packs (`coding-1-depth`, `coding-2-depth`, `social-studies-1`, `social-studies-2`, `ela-1-foundations`, `ela-2-foundations`, `writing-1`, `writing-2`, all `-fall-2026`, version 1.0.0) and two re-versioned packs (`math-1-fall-2026`, `math-2-fall-2026`: 2.0.0 → 2.1.0, additions only) | **No.** Content packs for grades 1–12 are served only by the agentic tutor surface, which is off (`docs/release/adaptive-runtime-policy.json`: `AIVO_FEATURE_TUTOR_AGENTIC_MODE` and `TUTOR_AGENTIC_ENABLED` are not set). The kindergarten lesson route serves the K planning band from kindergarten-labelled packs only. The packs become reachable when agent certification enables that surface, or when a route is given a trusted assigned objective |
| Superseded pack versions (code) | `math-1-fall-2026@2.0.0` and `math-2-fall-2026@2.0.0` are retained byte-for-byte for pinned-plan resolution only | Only to a plan that already pinned them |
| Draft supplements (code) | The two agent drafts on `math-1` and `math-2` were promoted into the sealed 2.1.0 packs and removed; 20 other supplements are unchanged | No (drafts are denied in production) |
| Placement bank selection (assessment-svc) | See `docs/assessment/k12-7-placement-bank-selection.md` | See that document |
| v3 bank import path (importer + workflow) | A governed, opt-in path (`--v3-handoff`, workflow input `bank: v3-handoff`). With the committed handoff it accepts 0 items and writes nothing | No |
| Lesson shell / tutor service changes | See `docs/adaptive-learning/k12-7-decision-path-trace.md` | See that document |
| Database schema | No migration is added | — |
| Flags | None changed. No Helm value and no ConfigMap entry is edited | — |

## 2. Before rollout

Run from the candidate checkout with the workspace packages built and `DATABASE_URL` pointing at a disposable,
migrated PostgreSQL:

```bash
pnpm release:adaptive-gates --out <dir>
```

```bash
pnpm release:adaptive-packet --out <dir> --gates <dir>/gate-results.json
```

The packet records the candidate SHA, what ran and where, and every blocker with its owner. A packet built from
a dirty tree, or with gates that ran for another commit, says so and is not final.

Count the learning plans that pin a re-versioned pack (read-only; run by an operator against the target
database through the usual relay — it returns counts only):

```sql
SELECT ref->>'packId' AS pack_id, ref->>'version' AS version, p.status, count(*) AS plans
FROM tutor_learning_plans p,
     jsonb_array_elements(p.document->'provenance'->'contentPackRefs') AS ref
WHERE ref->>'packId' IN ('math-1-fall-2026', 'math-2-fall-2026')
GROUP BY 1, 2, 3
ORDER BY 1, 2, 3;
```

Plans at `2.0.0` keep resolving after rollout (section 3). The number is recorded so that the rollback
decision in section 4 is made knowing how many plans at `2.1.0` exist afterwards.

## 3. Rollout

1. Deploy through the existing pipeline. There is no data step, no flag flip and no bank import in this
   candidate. Do **not** dispatch `Import — Assessment bank` with `bank: v3-handoff` as part of this rollout:
   the committed handoff accepts nothing, and the default (`v1-v2`) behaviour is unchanged.
2. Paused sessions: a tutor plan that pinned `math-1-fall-2026@2.0.0` or `math-2-fall-2026@2.0.0` resolves the
   retained version by id, version and review digest (`getSupersededSeededPack`), so it resumes on the content
   it was composed from. New plans compose from `2.1.0`. A plan that pinned a draft supplement on either pack
   (non-production only) takes the existing explicit recovery path, because that draft no longer exists.
3. Nothing else is version-pinned by this candidate: lesson-shell sessions pin lesson-shell templates, which
   are not changed.

## 4. Rollback

Rollback is a redeploy of the previous release; there is no data to restore.

| What | Reversible? | Effect of rolling back |
|---|---|---|
| New packs (1.0.0) | Yes — code | A plan composed from one of them (possible only where the agentic surface is on) no longer finds its pinned pack and takes the explicit recovery path: a new plan version is composed from what the previous release serves, or the typed `content_unavailable` state. No plan is silently re-pointed |
| `math-1` / `math-2` 2.1.0 | Yes — code | Plans pinned at `2.1.0` take the same recovery path; plans pinned at `2.0.0` resolve the previous release's current pack exactly as before |
| Placement bank selection | Yes — code | See `docs/assessment/k12-7-placement-bank-selection.md`. No bank version is written or modified by this candidate, so the frozen banks in the database are untouched by rollout and by rollback |
| v3 import path | Yes — code | Nothing was imported |
| Evidence already written by learners | Not affected | Answers, completions, outcome records and mastery evidence written while the candidate ran stay as they are; they reference skill ids, which do not change |

Run the query in section 2 before deciding: the count of plans at the new versions is the number of sessions a
rollback sends through recovery.

## 5. Monitors

Existing signals to watch; this candidate adds none of its own and no dashboard was changed.

| Signal | Where it comes from | What a regression looks like |
|---|---|---|
| Lesson-shell prepare outcomes by typed state | learning-svc prepare / readiness events | A rise in `empty_curriculum`, `objective_unverified` or `content_variant_unavailable` for a tutor × grade that served before |
| Measured prepare matrix | `pnpm --filter @aivo/learning-svc coverage:matrix --check` against the deployed build's database | Any cell moving down the ladder S > P > E > O > U |
| Baseline start refusals | assessment-svc `/api/baseline/:id/start` | A rise in fail-closed starts ("no frozen assessment bank") for a subject or grade that started before |
| Bank version served | `DATABASE_URL=<environment> pnpm assessment:bank:inventory --json --require-servable` | A default version other than the one expected, or a scope that lost its pool |
| Plan recovery after resume | tutor-svc plan resolution audit events | Resumed sessions reporting an unavailable pinned pack |
| Kindergarten lesson route | tutor-svc `TUTOR_K_LESSON_OPENED` audit events and the `k-lessons` 409 codes | A rise in `CONTENT_UNAVAILABLE` or `not_plannable` |

## 6. What this candidate does not establish

Recorded per row in `docs/release/adaptive-learning-scope-matrix.md`, with owners. In short: no learner journey
was executed against a deployed environment, a simulator or a device; no assistive technology was exercised;
no v3 item is accepted for import; the agentic tutor surface that serves these packs is off pending
certification; no claim about learning gains, measurement stability or equity can be made from this evidence —
those need a separately designed, supervised pilot.
