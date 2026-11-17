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
| Agentic tutor surface (tutor-svc / ai-svc) | Config & pre-deploy verification landed in Round 2 (`749fd856`): `AIVO_FEATURE_TUTOR_AGENTIC_MODE: "true"` in `aivo-enterprise-flags`, `TUTOR_AGENTIC_ENABLED: "1"` and all 14 `AGENT_ENABLED_TUTORS` in Helm values, plus pre-deploy scorecard verification. Pods and session open still fail closed until `main` builds seal a scorecard for the deployed image digests (`docs/release/k12-7-agentic-enablement.md`) | **Once promoted with a valid image-bound scorecard.** Grades 1–12 pack loops become reachable via `/api/tutor/agent/*`; learners lacking `third_party_ai` consent use owned/deterministic fallbacks per enablement runbook |
| Kindergarten lesson route (tutor-svc) | Rotates objective across kindergarten-labelled packs, skipping skills the learner has completed; accepts `objectiveSkillIds` from trusted server/service assignments (including teacher-assigned K sessions in `learning-svc`, `8b04a92e`) while learner/parent request bodies never select the objective; deterministic seeded choice/bin shuffle and per-choice/per-bin `hearLabel` (`8b04a92e`); independent `draw` steps no longer force reteach | **Yes, for kindergarten learners.** Later lessons rotate cleanly and step order/scoring/audio labels reflect Round 2 fixes |
| Lesson shell (learning-svc & `@aivo/lesson-shell`) | Evidence rows credit served skill (`D-1`); hub parity (`D-3`, `D-4`); cells concept evidence key (`D-2`); Round 2 fixes (`8896f292`, `3d00dca4`): prerequisite teach items enact (`D-5`), reveal writes exposure ledger (`D-6`), teacher assignments steer planner (`D-7`), inserted fresh items get own root ID (`D-8`), `/answer` and `/complete` fail closed on withdrawn consent (`D-9`), hub projects `support_not_ready` & prerequisite bridges (`D-11`, `D-12`), unbound cards drop bridge warm-up (`D-13`), resume includes `assignmentVersion` (`D-14`), and six placement statuses (`C5`) propagate | **Yes.** New sessions/answers reflect enforced authority on open sessions, steered assignments, and clean evidence attribution; old sessions keep historical snapshots |
| Placement bank & Pre-K observation (assessment-svc) | Coverage-monotonic bank default (`coverage-monotonic/1`), C6 TTL cache + semver tiebreak (`76d7ba05`), `AIVO_BASELINE_BANK_ACCEPT_NARROWER=<bankId>@<version>;approval=<ref>` governance & audit events (`39cb0310`), typed `503 bank_unavailable`, C5 six placement statuses (`3d00dca4`), and Pre-K observation guardian consent & provenance enforcement (`11705bda`) | **Yes.** Narrower defaults refuse without approval ref; C5 placement statuses refine UI/contract state; Pre-K observation records require effective guardian consent |
| Content packs (code) | Eight new sealed packs (`1.0.0`) and two re-versioned packs (`math-1`, `math-2` `2.1.0`), updated in Round 2 (`d02a77a5`) for `unclaimedLevels`, decodable grade-1 ELA vocabulary (`'The Stop'`), full 6-vowel-team/section-D tasks, inline-SVG writing kits, and 2.0.0 math defect fixes; independent AI red-team reviewed (`review/*.md`) | **K route immediately; Grades 1–12 once agentic surface certifies on `main`** |
| Superseded pack versions (code) | `math-1-fall-2026@2.0.0` and `math-2-fall-2026@2.0.0` are retained byte for byte and resolved only by exact pin | No (section 3) |
| Draft supplements (code) | The two agent drafts on `math-1` and `math-2` were promoted into `2.1.0` and removed; staging now explicitly denies draft concept/tutor content (`AIVO_DRAFT_*_CONTENT=deny`, `LEARNING_SVC_FAIL_OPEN=false`, `9c395fe8a`) | **Staging matches production** (`deny`) |
| v3 bank import path (importer and workflow) | Governed opt-in `--v3-handoff` / `v3-handoff` workflow input + provisional synthetic calibration (`18,810` items, `76d7ba05`); `0` items accepted (`0` imported) | No |
| Web and mobile baseline/K screens | Typed bank refusal UI, C5 six placement statuses across 10 locales, seeded K step shuffle + `hearLabel` + `adultSaysSounds` | Visible when those states/surfaces are reached |
| Database schema | **Migration `0415`** (`11705bda`) adds `guardian_consent_id`, `consent_granted_at`, `protocol_revision`, `recording_role` to `prek_observation_evidence` (with reviewed down migration) | **Required before serving new `assessment-svc` writes to `prek_observation_evidence`** |
| Flags | `AIVO_FEATURE_TUTOR_AGENTIC_MODE`, `TUTOR_AGENTIC_ENABLED`, `AGENT_ENABLED_TUTORS` enabled for certified builds (`749fd856`); `values-{staging,production}-assessment-svc.yaml` pin `AIVO_BASELINE_ITEM_MODE=reviewed_bank` (`9c395fe8a`); `values-staging.yaml` denies drafts & fail-open (`9c395fe8a`); `AIVO_BASELINE_BANK_ACCEPT_NARROWER=<bankId>@<version>;approval=<ref>` unset everywhere (`39cb0310`) | See `docs/release/adaptive-runtime-policy.json` |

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

1. Run standard database migration (`0415` on `prek_observation_evidence`) before rolling out `assessment-svc`. Deploy through the existing pipeline (`deploy-staging.yml` / `deploy-production.yml`), which runs `verify-certification` (`scripts/ci/check-agent-enabled-tutors-scorecard.mjs`) against the build's sealed scorecard before applying Helm manifests. Do **not** dispatch `Import — Assessment bank` with `bank: v3-handoff`: all 18,810 items are unreviewed (`0` accepted).
2. Paused sessions on a re-versioned pack. A pin on `math-1-fall-2026@2.0.0` or `math-2-fall-2026@2.0.0` resolves
   the retained version by id, version and review digest (`getSupersededSeededPack`), and only that way. In
   practice no production plan held such a pin because the 2.0.0 packs lacked full loops. New plans compose from `2.1.0`.
3. Kindergarten lessons in flight keep their stored plan; rotation and shuffled steps apply when the next lesson/step is loaded.
4. Lesson-shell sessions pin lesson-shell templates. In-flight sessions keep their stored lesson; consent withdrawal checks on `/answer` and `/complete` (`D-9`) take effect immediately on service rollout.

## 4. Rollback

Code rollback is a redeploy of the previous release (revert `AIVO_FEATURE_TUTOR_AGENTIC_MODE` in the flag ConfigMap to disable the agentic tutor surface immediately without image rebuild); migration `0415` has a reviewed down migration (`pnpm db:check:down`).

| What | Reversible? | Effect of rolling back |
|---|---|---|
| Agentic tutor enablement | Yes — ConfigMap flag or redeploy | Removing `AIVO_FEATURE_TUTOR_AGENTIC_MODE` disables `/api/tutor/agent/session/open` immediately (403 `AGENTIC_DISABLED`) |
| Kindergarten objective rotation & step shuffle | Yes — code | The previous release plans the lead pack's first skill again. Lessons completed under rotation keep their evidence |
| Lesson-shell runtime & C5/A4 hardening | Yes — code | New answers/assignments revert to previous handling; historical rows remain unchanged |
| Pre-K observation migration `0415` | Yes — down migration | Reviewed `down` SQL drops added consent/revision columns on rollback if required |
| New packs (`1.0.0`) & `math-1`/`math-2` `2.1.0` | Yes — code | In-flight plans referencing new packs fall back through explicit recovery (`pinned_content_unavailable`); `2.0.0` pins still resolve |
| Placement bank selection | Yes — code | Frozen banks in the database are untouched by rollout and rollback; `audit_events` keeps narrower-bank refusal/acceptance audit entries |
| v3 import path | Yes — code | Nothing was imported |
| Evidence already written by learners | Not affected | Skill IDs do not change |

Run the query in section 2 before deciding: the count of plans at the new versions is the number of sessions a
rollback sends through recovery.

## 5. Monitors

Existing signals to watch; this candidate adds audit events (`BASELINE_NARROWER_BANK_ACCEPTED`, `BASELINE_NARROWER_BANK_REFUSED`):

| Signal | Where it comes from | What a regression looks like |
|---|---|---|
| Agentic scorecard pre-deploy & boot | `verify-certification` CI job; tutor-svc / ai-svc pod readiness | CrashLoopBackOff or pre-deploy refusal if scorecard digest mismatches or an enabled tutor fails |
| Lesson-shell prepare & authority outcomes | learning-svc prepare / answer events | A rise in `empty_curriculum`, `objective_unverified`, `content_variant_unavailable`, or unexpected `409 authority_withdrawn` |
| Measured prepare matrix | `pnpm --filter @aivo/learning-svc coverage:matrix --check` | Any cell moving down the ladder S > P > E > O > U |
| Baseline start refusals & narrower bank audits | assessment-svc `/api/baseline/:id/start`; `audit_events` | Unexpected `bank_unavailable`, or `BASELINE_NARROWER_BANK_REFUSED` from malformed env |
| Bank version served | `DATABASE_URL=<environment> pnpm assessment:bank:inventory --json --require-servable` | Unexpected default version or missing subject pool |
| Kindergarten lesson route | tutor-svc `TUTOR_K_LESSON_OPENED` and `TUTOR_LEARNING_PLAN_CREATED` audit events (`objectiveSource`) | Rise in `CONTENT_UNAVAILABLE`, `not_plannable`, `no_usable_content`, or stagnant skill rotation |
| Hub and prepare agreement | learning-svc hub (`GET …/lesson-shell/tutors`) against prepare outcomes | Tutor shown `ready` whose prepare answers `missing_brain` or `support_unavailable` |

## 6. What this candidate does not establish

Recorded per row in `docs/release/adaptive-learning-scope-matrix.md`, with owners. In short: no learner journey
was executed against a deployed environment, a simulator or a device; no assistive technology was exercised;
`0` of `18,810` v3 items are accepted for import (human specialist review owed); no GitHub Actions run has executed on this branch (`helm` unavailable locally); no claim about learning gains, measurement stability or equity can be made from this evidence — those need a separately designed, supervised pilot.

