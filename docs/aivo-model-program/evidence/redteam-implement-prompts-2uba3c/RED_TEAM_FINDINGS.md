# Red-Team Findings — `claude/implement-prompts-2uba3c` KT / Policy / Mastery / Brain work

**Audit type:** source-level red-team of an in-progress implementation branch against the
adaptive-model program's non-negotiable acceptance gates and the P1 target-side blockers.

**Verdict:** **HOLD is honestly maintained — do not promote to any traffic stage.** The *new*
model program the branch adds (the `ml/aivo_ml/kt` + `ml/aivo_ml/policy` pipelines, the
scorecard/receipt machinery, the shadow-estimate quarantine, the feature governance, the
inference-boundary controls, and the `MODEL_PROGRAM_TRUTH.json` truth gate) is **genuinely
strong and honest** on most gates. The residual risk concentrates almost entirely in the
**pre-existing online mastery store (`mastery-svc`)**, where the two P1 blockers the mission
required — **tenant scoping (P1a)** and **planner-ownership removal (P1d)** — remain
**un-remediated**, and where the new online DKT serving path **replays access-barrier and
supported observations as independent mastery evidence (G6/P1b)**. A repo-wide **IDOR** on the
mastery router makes the tenant gap trivially exploitable. Single-writer authority (G2) is a
tracked target, not yet achieved, and is enforced by a CI grep rather than the database.

No donor (`aivo-platform`) service, schema, or RED-listed component was transplanted by this
branch.

---

## 1. Scope, pins, and method

| Item | Value |
| --- | --- |
| Repository under review | `artpromedia/AIVO-LEARNING-ENTERPRISE-READY` |
| Branch under review | `claude/implement-prompts-2uba3c` |
| **Impl head pinned** | `e0803bb93e7351adee808c3a1db3a6d5076fd19a` |
| Diff baseline (merge-base of impl↔main) | `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` |
| Baseline tree read for "what changed" | `main` @ `f743e89873cb0541e1eae878b598283f56824d46` |
| Donor repo (transplant comparison) | `artpromedia/aivo-platform` @ `489ae832fc9c37114eea7ddad9ad03bf3b6ceeae` |
| Findings committed to | `claude/aivo-platform-red-team-l7lwfa` |

**Footprint.** The branch changes **2,461 files** (~635k insertions) — far larger than the
adaptive-model surface. This review scopes to the KT/policy/mastery/brain code that the
acceptance gates bear on. It does **not** attempt to audit the whole branch.

**Method.** A 13-dimension audit workflow (one auditor per gate cluster) followed by an
independent **adversarial verifier + completeness critic** per dimension that re-opened the
cited files and tried to refute each finding. 24 of 25 agents completed; the donor-transplant
dimension hit its schema-retry cap and was **performed by hand instead** (see §5). Every
BLOCKER/HIGH finding below was additionally **confirmed first-hand** by the reviewer against
the pinned tree. This is a **static, source-level** review: no code, tests, migrations, CI, or
RunPod/GPU workloads were executed. Line numbers are relative to the impl repo root at the
pinned head.

---

## 2. Gate scorecard

| Gate | Requirement (abridged) | Status | Anchor |
| --- | --- | --- | --- |
| **G1** | Flags-off ⇒ existing behaviour unchanged | ⚠️ GAP | New shadow surfaces verified default-OFF & inert; but the CC-08 `brain_states` ownership refactor changes existing write paths **unconditionally** (deliberate G2 change, not flag-gated). F-14 |
| **G2** | No second source of truth / single writer | ⚠️ GAP | Authority enforced by CI grep + app code, **not** the DB; competing writers still exist (tracked HOLD ratchet); grep gate has no raw-SQL rule for `learner_skill_mastery`. F-15/16/17 |
| **G3** | No donor Prisma/Supabase schema | ✅ PASS | New tables are drizzle-native governed; no `prisma`/`supabase` in additions. §5 |
| **G4** | No per-learner/tenant model weights | ✅ PASS | Per-student adapter serving deleted (CC-06); config validator refuses; family-level binding only. |
| **G5** | No diagnosis/protected attrs in training | ✅ PASS (strong) | Fail-closed allowlist + denylist + sensitive-name regex run **before** the allowlist; import-time assert allowlist∩denylist=∅. Minor LOW: name-based. §4 |
| **G6** | Supported/barrier ≠ independent mastery | ❌ FAIL (serving path) | Runtime DKT replay includes access-barrier & supported obs as independent evidence. **F-4** |
| **G7** | Splits tenant-isolated, learner-disjoint, temporal | ⚠️ PARTIAL | Training/eval splits **enforced & re-verified** (strong); canonical online store fails tenant isolation (→P1a). |
| **G8** | Fixtures synthetic/deterministic/provenance | ✅ PASS | Seeded-only randomness, no wall-clock, provenance on source cards. LOW: KT synthetic shard bytes stamp `dataOrigin:"real"` (inert re HOLD). |
| **G9** | Unavailable model ⇒ explicit status, no fabricated 0.5 | ✅ PASS | KT returns explicit status; residual `0.5`s are AUC/base-rate conventions ("never 0.5 by decree"). |
| **G10** | Scorecard binds release+artifact+config+commit+suite | ⚠️ GAP | Primary `ModelScorecard` binds identity; secondary `RankerPromotionScorecard` omits code commit, artifact byte digest, eval-suite id, and trusts self-reported uplift/ECE. **F-13** |
| **G11** | KT/PFA output never silently stored as mastery | ✅ PASS (strong) | Shadow estimates **physically quarantined** by DB triggers rejecting `aivo-kt` versions on canonical tables. Note: owner DKT path writes predicted P(next) as `p_mastery` by design (LOW). |
| **G12** | Only `learning-svc` makes next-action decisions | ❌ FAIL | `mastery-svc` serves next-skill selection + difficulty band. **F-1, F-11** |
| **G13** | Only `model-serving-svc` serves models | ✅ PASS (strong) | Single door via `aiSvcClient`; no-hosted-SDK invariant enforced by source-scanning test + repo-wide gate; two-layer egress isolation with fail-closed Helm gate. |
| **G14** | No pickle-capable artifact loaded | ✅ PASS (strong) | Central loader verifies digest **before** open + `weights_only=True`; KT/policy artifacts avoid pickle entirely. LOW: DKT serving path is a second loader. F-note |
| **G15** | Production honestly HOLD | ✅ PASS (strong) | `MODEL_PROGRAM_TRUTH.json` = HOLD; "toy/fixture is NEVER PASS"; CI cross-check fails on contradiction. |
| **P1a** | Tenant scoping on canonical mastery | ❌ FAIL | Uniqueness excludes tenant; queries tenant-blind; porous guard; planted collision test absent. **F-2, F-3, F-7, F-8** |
| **P1b** | DKT evidence semantics | ❌ FAIL (serving) | Barrier/supported not excluded; no tenant predicate; chronology by wall-clock. **F-4, F-9, F-10** |
| **P1c** | Safe checkpoint deserialization | ✅ PASS | Strong central loader; LOW note on the DKT duplicate path. |
| **P1d** | Planner-ownership leak removed/quarantined | ❌ FAIL | `next_skill()` still live & route-exposed. **F-1** |

Legend: ✅ PASS · ⚠️ GAP/PARTIAL (contained, blocks promotion) · ❌ FAIL (gate broken in code).

---

## 3. Findings (ranked)

Severity: **BLOCKER** breaks an ownership/privacy/safety invariant or can corrupt canonical
state; **HIGH** real violation with a plausible exploit or integrity path; **MEDIUM** blocks
promotion but is contained; **LOW** hygiene.

### BLOCKER

#### F-1 — `mastery-svc` still owns and serves next-action selection (G12 / P1d)
`mastery_store.next_skill()` returns the lowest-`p_mastery` skill — *"the recommended thing to
work on next"* — and it is exposed as a live route.
- `services/mastery-svc/src/mastery_svc/services/mastery_store.py:212-222`
- `services/mastery-svc/src/mastery_svc/routes/mastery.py:74-87` → `GET /api/mastery/next-skill/{learner_id}/{subject}`, `rationale="Lowest demonstrated mastery in {subject}: p=… ({trend})."`
- `services/mastery-svc/src/mastery_svc/main.py:149` mounts the router at `/api/mastery`.
- Both regions are **byte-identical to `main`** — the branch did not touch them, so P1d was never attempted.

**Why it matters.** Next-action/lesson selection must live only in `learning-svc`. A live
selection endpoint in the mastery owner is exactly the ownership leak P1d required to be
removed or quarantined. **Remediation:** delete `next_skill()` + the route (and `NextSkill`
schema), or quarantine it behind an internal-only seam with a test proving no learner-facing
route reaches it.

### HIGH

#### F-5 / F-6 — Repo-wide IDOR on the mastery router (P1d / P1a security amplifier)
`require_auth` validates the JWT (or a shared `x-service-token`) and extracts `sub`/`role` but
performs **no check that the caller owns the path `learner_id`**, and does not gate by role.
- `services/mastery-svc/src/mastery_svc/auth.py:53-81` — success for any valid RS256 user JWT; role recorded passively, never checked.
- Every read route takes `learner_id` from the path under `require_auth` only: `next-skill` (`mastery.py:74-81`), `difficulty-target` (`90-97`), `theta-reconciliation` (`109-113`), `/{learner_id}/{skill_id}` (`122-127`), `/{learner_id}` (`135-140`).

**Why it matters.** Any authenticated learner can read **any** other learner's mastery,
next-skill, and difficulty state by supplying an arbitrary id. Combined with F-2/F-3 (no
tenant predicate) this is **cross-learner and cross-tenant** read exposure of the canonical
store. Pre-existing (auth + router unchanged by this branch), but the new KT/mastery work
builds on it. **Remediation:** bind `learner_id` to the authenticated subject/tenant (or gate
to an internal service role); remove `next-skill` per F-1.

#### F-2 — `LearnerSkillMastery` uniqueness still excludes `tenant_id` (P1a / G7)
- `services/mastery-svc/src/mastery_svc/models/tables.py:68` → `UniqueConstraint("learner_id","skill_id", name="uq_learner_skill_mastery")`
- `packages/db/drizzle/0123_learner_skill_mastery.sql:37` — same unique index; `tenant_id` nullable (`tables.py:39`, `0123:7`); no later migration amends the index.

**Why it matters.** Two tenants that reuse the same learner-local id for the same skill
collide on one canonical row — the second tenant's write overwrites the first tenant's mastery.
Safe **only** if `learner_id` is a global UUID everywhere, which is the implicit assumption
P1a was meant to remove. **Remediation:** unique key on `(tenant_id, learner_id, skill_id)`
with a matching migration + backfill; make `tenant_id` NOT NULL (or a sentinel).

#### F-3 — Canonical reads and DKT history queries carry no tenant predicate (P1a / G7)
`get_skill`/`list_skills`/`next_skill`/`aggregate.subject_mean`/`theta_reconciliation` and the
DKT history read all filter by `learner_id` only.
- `mastery_store.py:38-44,48,214-222,186`; `aggregate.py:48`; `theta_reconciliation.py:50`; routes call these directly (`mastery.py:55,98,129,142`) with no tenant guard, though `ObserveRequest.tenant_id` exists (`schemas.py:11`).

**Remediation:** thread `tenant_id` through every read and add `…tenant_id == tenant`
predicates; require tenant on `/observe` and the read routes.

#### F-4 — Runtime DKT replay treats access-barrier & supported answers as independent evidence (G6 / P1b)
The online DKT serving path builds its replay sequence from **all** of a learner's
observations, keeping only `(skill_id, correct)`:
- `services/mastery-svc/src/mastery_svc/services/mastery_store.py:183-189` — no `access_barrier.is_(False)` filter, no `supported`-based handling.
- Barrier/supported columns **exist** and are persisted (`tables.py:86-91` — `supported`, `access_barrier`, migration 0176; written at `mastery_store.py:137-157`), so the data is present and ignored.
- The runtime encoder has no support dimension (`dkt.py:76-81` one-hots `idx` vs `num_skills+idx` on correctness only), and the served prediction overwrites `p_mastery` (`mastery_store.py:199`).

**Why it matters.** A scaffolded/supported correct answer, or an observation taken under an
access barrier, is replayed to DKT as if it were independent mastery evidence, then shapes the
served canonical mastery — the exact conflation G6/P1b forbid. The **offline/shadow** KT path
handles this correctly; the **online** path does not. **Remediation:** filter
`access_barrier == False` and either drop supported rows or carry `supported` into the
encoding; add negative tests mirroring the shadow-side coverage.

### MEDIUM

- **F-7 — Cross-tenant guard is porous; required planted collision test absent (P1a).** The only
  canonical-path tenant check (`observation_intake.py:470-481`) fires only when the batch
  `tenantId` is set *and* a prior row has a non-null tenant; the direct `/observe` route
  (`mastery.py:48-55`) never invokes intake. The "cross-tenant" test
  (`test_observation_intake.py:254-263`) exercises only that soft guard, not a
  same-`(learner,skill)`-in-two-tenants DB collision.
- **F-8 — `observe()` sets `tenant_id` only on row creation, never on update (P1a).** A row minted
  with NULL tenant (legacy, or any `/observe` with unset tenant) stays resolvable and writable
  by any tenant (`mastery_store.py:75-88` create vs `90-135` update); ownership is never
  correctable and the soft guard never trips on NULL.
- **F-9 — DKT runtime history query has no tenant predicate (P1a/P1b)** — `mastery_store.py:185-188`.
- **F-10 — DKT serving tests do not cover barrier/supported exclusion (G6/P1b).** `test_dkt.py`
  serving tests use `correct=True` only; `test_support_and_barriers.py` exercises only BKT, never `_maybe_apply_dkt`.
- **F-11 — `mastery-svc` also emits delivery-band / target-difficulty (G12).**
  `GET /difficulty-target` (`mastery.py:90-106`) returns `delivery_level` + `target_difficulty`
  under the same auth-only guard — a delivery decision surfaced by the mastery owner.
- **F-13 — Secondary `RankerPromotionScorecard` omits identity binding and trusts self-reported
  metrics (G10).** `ml/src/aivo_ml/policy/promotion.py:108-131` binds only kind, `artifact_version`
  (a string), `dataset_digest`, thresholds, checks, verdict, agreement — **no** code SHA, artifact
  byte digest, or eval-suite id; `snips_uplift`/`calibration_ece` are read from
  `artifact.metrics.get(...)` (`:268,:276`) rather than recomputed, yet the verdict can reach
  `promote_to_canary` (`:312`). (The primary `ModelScorecard` path binds identity correctly.)
- **F-14 — CC-08 `brain_states` ownership refactor changes existing write paths unconditionally
  (G1/G2).** `recommendation-svc/src/services/apply-persistence.ts` moves the direct `brain_states`
  UPDATE to an enqueued `brain.recommendation_effect.apply` delta; `learning-svc/src/services/
  brain-command-emitter.ts` moves scaffold/completion folds to outbox commands — **not** behind a
  migration flag. This is a deliberate G2 change; call out that it is out-of-scope for the G1
  "flags-off = unchanged" guarantee and sequence brain-svc's inbox ahead of producers on deploy.
- **F-15 — Single-writer authority is CI-grep + app-code, not DB-enforced (G2).** Migration 0252
  adds a `state_seq` column + inbox/ledger tables but **no** writer-identity column, trigger, or
  per-service role on `brain_states`/`learner_skill_mastery` (`0252_mastery_write_authority.sql:21-90`).
  The only DB guard is the shadow-version trigger (0257). Enforcement rests on
  `scripts/check-mastery-write-authority.mjs`.
- **F-16 — Multiple competing mastery writers still exist (G2, tracked HOLD).** Direct
  `update(brainStates)` in `family-svc/src/routes/recommendation-effects.ts` (8 sites),
  `brain-approval.ts:137`, `assessment-svc/.../curriculum-alignment.ts:199`; direct
  `insert(learnerSkillMastery)` in `assessment-svc/.../baseline-finalizer.ts:490`; plus apps/web
  absolute `brain_states.mastery_levels` writes. All enumerated as `KNOWN_VIOLATIONS` HOLDs; G2 is
  a target, not achieved.
- **F-17 — Grep gate has no raw-SQL rule for `learner_skill_mastery` (G2/G11/G12).** In
  `scripts/check-mastery-write-authority.mjs` the `learner_skill_mastery` rule is drizzle-only
  (`.update|insert|delete(learnerSkillMastery)`, line 75); there is a raw-SQL rule for
  `brain_states` but none for `learner_skill_mastery`, so a raw `INSERT/UPDATE learner_skill_mastery`
  via `db.execute(text(...))` from any non-`mastery-svc` service evades both the gate and the DB.

### LOW / notes

- **DKT serving path is a second checkpoint loader** — `dkt.py:180-211` hashes-for-identity then
  `weights_only=True`-loads without routing through the central `checkpoints.load_payload`
  verify-then-open. Mitigated by `weights_only=True` **and** the scorecard gate requiring a
  VERIFIED, `data_origin='real'`, PASSED scorecard matching `(version, digest)` before serving
  (`dkt.py:145-178`); prefer routing through the one hardened loader for uniformity. (G14/P1c)
- **G5 enforcement is name-based** — a sensitive attribute laundered under a benign allowlisted
  name would not be caught by the denylist/regex.
- **G8 provenance wart** — KT synthetic shard bytes stamp `dataOrigin:"real"`; inert for HOLD
  honesty because the scorecard origin is synthetic, but the persisted shard label is misleading.
- **DKT replay orders by wall-clock `created_at`** (non-unique), not a monotonic sequence index —
  a chronology tie-break weakness (P1b).
- **DKT runtime path pins the artifact digest but not the skill-graph / observation-contract
  versions** (P1b version pinning).

---

## 4. Verified strong controls (do not regress these)

These were re-checked adversarially and by hand and are genuinely good:

- **G5 feature governance** — `ml/src/aivo_ml/kt/features.py`: closed **allowlist**
  (`skillId, correct, supported, latency*, hints*, difficulty*, tRelDay`) + **denylist by name,
  prefix, and regex** (`iep`, `disab`, `diagnos`, `accommod`, `sped`, `sensory`, `guardian`,
  `access_barrier`, `modality`, `readability`, free text) refused **before** the allowlist, with
  the patterns pinned into the feature digest; policy features add an import-time assert that
  allowlist∩denylist=∅. Donor diagnosis-driven personalization did **not** leak into any KT/policy
  feature path.
- **G11 shadow quarantine** — the `shadow_model_estimates` ledger is append-only provenance; DB
  triggers (`0257`) **refuse** an `aivo-kt` model version on `learner_skill_mastery`/`brain_states`,
  and no ledger column feeds canonical state. A PFA-style logistic baseline with a structural
  non-positive supported-success constraint exists as an offline interpretability baseline.
- **G7 split integrity** — `ml/src/aivo_ml/kt/splits.py`:
  `tenant-isolated-learner-disjoint-temporal/1`, enforced **and re-verified** with `SplitRefused`
  on violation, tenant-diversity limits, small-tenant exclusion.
- **G14/P1c checkpoint safety** — `ml/src/aivo_ml/checkpoints.py`: digest verified **before**
  `torch.load`, `weights_only=True`, refuses when no digest source exists, honest threat-model
  docstring; deployable KT/policy artifacts avoid pickle entirely.
- **G13 single inference boundary** — web Brain reaches a model only through `aiSvcClient`; the
  no-hosted-SDK invariant is enforced by a source-scanning test **and** a repo-wide CI gate;
  `model-serving-svc` egress is default-deny + denylist with a fail-closed Helm render gate.
- **G4 no per-learner/tenant weights** — per-student adapter serving path deleted at CC-06; the
  production config validator refuses per-learner/per-tenant adapter registration.
- **G15 honest HOLD** — `MODEL_PROGRAM_TRUTH.json` = `overallProductionDecision: HOLD`, explicit
  "a toy CPU run / synthetic fixture is NEVER PASS", multiple honest `BLOCKED_REAL_ENV`, enforced
  by `scripts/ci/check-model-program-truth.mjs`.
- **Intake fail-closed** — `observation_intake.py` rejects `CROSS_TENANT_ID`,
  `DUPLICATE_OBSERVATION`, `EVIDENCE_HASH_MISMATCH` (tamper), `IMPOSSIBLE_TIMING`, with batch
  idempotency; `recommendation-svc` writes mastery only as bounded deltas through the owner inbox.

---

## 5. Donor-transplant scan (performed by hand; workflow dimension auto-failed)

Comparing the branch's added code against `aivo-platform` @ `489ae832` and the RED
explicit-rejection list:

- **No RED component was transplanted by this branch.** Greps over the added lines
  (`services/**`, `ml/**`, `packages/**`, `apps/**`) for `VirtualBrain`, `LearnerBrainManager`,
  `BrainEngine`, `PersonalizedBrainCloner`, `federated`, `secure_aggregation`, `homomorphic`,
  `SentenceTransformer`/`MiniLM`, `supabase`, `PrismaClient` return **no production code
  additions**.
- The `episodic_memory` / `clone_pipeline` hits are **pre-existing `brain-svc`** (the governed
  profile owner per the ownership map) — `packages/db/drizzle/0105_tutor_memories.sql`
  ("consent-gated episodic tutor memory"), `packages/tutor-sdk/src/agent-policy.ts` (tutor
  memory-write gating). `clone_pipeline.py`, `master_brain.py`, `routes/brain.py` are
  **unchanged by this branch**; the only edit to `packages/db/src/schema/brain.ts` is a benign
  `state_seq` concurrency column. The `+` diff lines are **test additions** around pre-existing
  code.
- `_build_initial_episodic` does store parent-reported `diagnoses` into the **governed profile**
  (`clone_pipeline.py:455-466`), and `_build_iep_profile` explicitly refuses to convert them into
  IDEA disability categories (ADR 0009). This is profile state, **not** model training, and — per
  §4 (G5) — the KT/policy feature extractors read from released `kt_event_sequence` records, not
  from `brain_states`/`episodic_memory`/`diagnoses`, so diagnoses do **not** reach training.
- `apps/web/src/app/(marketing)/virtual-brain/page.tsx` is a **marketing page** (product
  branding), not the donor VirtualBrain service.

**Conclusion:** G2/G3 and the RED list are **not violated by this branch's additions.**

---

## 6. Path to promotion (priority order)

1. **F-1 (BLOCKER, P1d/G12):** remove or hard-quarantine `mastery-svc` next-skill selection.
2. **F-5/F-6 (HIGH, IDOR):** bind `learner_id` to the authenticated subject/tenant across the
   mastery router (or internal-role gate).
3. **F-2 + F-3 + F-7 + F-8 (HIGH/MED, P1a):** tenant in the uniqueness key + tenant predicate on
   every canonical read/write + tenant on `/observe` + set tenant on update; add the planted
   two-tenant collision test.
4. **F-4 + F-9 + F-10 (HIGH/MED, G6/P1b):** exclude access-barrier from the DKT replay, stop
   treating supported success as independent evidence, add a tenant predicate, add negative tests.
5. **F-15 + F-16 + F-17 (MED, G2):** move authority into the DB (per-service GRANT/REVOKE or
   writer-attribution trigger), add a raw-SQL `learner_skill_mastery` grep rule, and burn down the
   competing-writer HOLD ratchet.
6. **F-13 (MED, G10):** bind code SHA + artifact byte digest + eval-suite id onto
   `RankerPromotionScorecard` and recompute uplift/ECE from `(artifact, holdout)`.

Gates already green (G3, G4, G5, G8, G9, G11, G13, G14, G15, P1c) must not regress; the CI
truth gate and no-hosted-SDK gate should stay wired as promotion blockers.

---

## 7. Limitations

- **Source-level only.** No tests, migrations, CI, or GPU/RunPod workloads were executed; every
  "PASS/FAIL" is a claim about the code as written, not a runtime observation.
- **Impl-introduced vs pre-existing.** Several findings (F-1, F-5/6, and the mastery-router IDOR)
  are pre-existing on `main` and were *not* introduced by this branch; they are reported because
  the gates apply to the canonical store the new work depends on, and because the mission required
  them fixed. Each is labelled accordingly.
- **One audit dimension (donor-transplant) auto-failed** its structured-output retries and was
  performed by hand (§5).
- Machine-readable findings: `findings.json` beside this file.
