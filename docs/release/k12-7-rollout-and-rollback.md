# K12-7 adaptive learning candidate — rollout, rollback and monitors

This runbook covers only what the K12-7 candidate adds on top of `main` at
`d4c36e9e94054ec3c614f195da79e800829a0281`. It changes no deploy mechanism: the candidate ships through the
existing pipeline (Build & Publish → `deploy-staging.yml` → `deploy-production.yml`) and its production GO is
decided only by the P11 production certificate (`docs/release/production-certificate-runbook.md`). Nothing here
is a GO. No step below has been executed against staging or production.

## 1. What changes at runtime

"Learner-visible" is judged against the committed production configuration
(`docs/release/adaptive-runtime-policy.json`), not against any live environment.

| Area | Change | Learner-visible in the committed production configuration? |
|---|---|---|
| Kindergarten lesson route (tutor-svc) | The route now rotates its objective across the kindergarten-labelled packs, skipping skills the learner has completed; before, every lesson planned the lead pack's first skill. A **service** caller may assign `objectiveSkillIds`; a learner's or parent's request body still never selects the objective | **Yes, for kindergarten learners.** The first lesson is unchanged; later lessons differ. The service assignment has no committed caller, so it changes nothing for a learner today |
| Lesson shell (learning-svc) | Evidence rows are credited to the skill the served lesson taught (a practice or bridge serve no longer stamps the plan target's standard); the hub uses the same governed placement as prepare; the hub shows a learner whose consent was withdrawn as locked, as prepare already refused them; the cells concept template keys its evidence by graph skill (draft content, denied in production) | **Yes.** New evidence rows only: rows written before rollout keep their stamping. A learner the hub previously showed as ready but prepare refused is now shown locked |
| Placement bank selection (assessment-svc) | A new approved bank version becomes the default only if it preserves every subject pool of the version it replaces (`coverage-monotonic/1`); a start with no servable bank is a typed `503 bank_unavailable`. See `docs/assessment/k12-7-placement-bank-selection.md` | **Only when a narrower version is approved**: with the committed banks the default is unchanged (`v2.0.0`) |
| Content packs (code) | Eight new sealed packs at version 1.0.0 — `coding-1-depth`, `coding-2-depth`, `social-studies-1`, `social-studies-2`, `writing-1`, `writing-2`, `ela-1-foundations`, `ela-2-foundations` (all `-fall-2026`) — and two re-versioned packs (`math-1-fall-2026`, `math-2-fall-2026`: 2.0.0 → 2.1.0, additions only) | **No.** They are labelled for grade 1 or grade 2. The agentic tutor surface that plans them is off, and the kindergarten route reaches them only through a service-assigned objective that no committed caller supplies. They become reachable when agent certification enables that surface or a caller is added |
| Superseded pack versions (code) | `math-1-fall-2026@2.0.0` and `math-2-fall-2026@2.0.0` are retained byte for byte and resolved only by an exact pin | No (section 3) |
| Draft supplements (code) | The two agent drafts on `math-1` and `math-2` were promoted into the sealed 2.1.0 packs and removed; the other supplements are unchanged | No (drafts are denied in production) |
| v3 bank import path (importer and workflow) | A governed, opt-in path (`--v3-handoff`, workflow input `bank: v3-handoff`). With the committed handoff it accepts 0 items and writes nothing | No |
| Web and mobile baseline screens | The typed bank refusal is shown as an unavailable assessment rather than a generic error | Only when that refusal occurs |
| Database schema | No migration is added | — |
| Flags | None changed. No Helm value and no ConfigMap entry is edited. One new variable is read and is unset everywhere: `AIVO_BASELINE_BANK_ACCEPT_NARROWER` (names one `baseline-core` version allowed to become the default although it covers fewer scopes; who may set it is an open governance decision, `docs/curriculum/k12-7/open-items.md` A4) | — |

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
2. Paused sessions on a re-versioned pack. A pin on `math-1-fall-2026@2.0.0` or `math-2-fall-2026@2.0.0` resolves
   the retained version by id, version and review digest (`getSupersededSeededPack`), and only that way. In
   practice no production plan can hold such a pin: the planner refused every skill of both 2.0.0 packs at every
   level (the gap 2.1.0 closes), so the only plans that pinned them were composed with the draft supplement, which
   exists only where drafts are allowed. That supplement was promoted and removed, so those plans take the
   existing explicit recovery path (a new plan version is composed). Both facts are asserted in
   `services/tutor-svc/tests/k12-7-pack-loops.test.ts`. New plans compose from `2.1.0`.
3. Kindergarten lessons in flight keep their stored plan: the rotation applies when the next lesson is opened.
4. Lesson-shell sessions pin lesson-shell templates. The one template changed is the draft cells concept
   (its computed digest changes); it is denied in production, and an in-flight session elsewhere keeps its
   stored lesson and its previous evidence key.

## 4. Rollback

Rollback is a redeploy of the previous release; there is no data to restore.

| What | Reversible? | Effect of rolling back |
|---|---|---|
| Kindergarten objective rotation | Yes — code | The previous release plans the lead pack's first skill again. Lessons completed under rotation keep their evidence; a plan stored for a rotated objective resolves, because the packs themselves are unchanged |
| Lesson-shell evidence stamping and hub parity | Yes — code | New rows are stamped the previous way again. Rows written while the candidate ran stay as written and are the more accurate ones; no backfill is needed in either direction |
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
| Kindergarten lesson route | tutor-svc `TUTOR_K_LESSON_OPENED` and `TUTOR_LEARNING_PLAN_CREATED` audit events (`objectiveSource`) and the `k-lessons` 409 / 422 codes | A rise in `CONTENT_UNAVAILABLE`, `not_plannable` or `no_usable_content`; the same skill opened repeatedly for one learner after completion (rotation not advancing); any `objectiveSource: service_assigned` before a caller is deliberately added |
| Hub and prepare agreement | learning-svc hub (`GET …/lesson-shell/tutors`) against prepare outcomes | A tutor shown `ready` whose prepare answers `missing_brain`, or the reverse |

## 6. What this candidate does not establish

Recorded per row in `docs/release/adaptive-learning-scope-matrix.md`, with owners. In short: no learner journey
was executed against a deployed environment, a simulator or a device; no assistive technology was exercised;
no v3 item is accepted for import; the agentic tutor surface that serves these packs is off pending
certification; no claim about learning gains, measurement stability or equity can be made from this evidence —
those need a separately designed, supervised pilot.
