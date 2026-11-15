# B07 — PreK observation evidence contract

Contract version: `prek-observation/1`. Owner: assessment-svc (store, routes, derivation);
tutor-svc produces first-lesson probe observations through the internal intake only
(`services/tutor-svc/src/lib/prek-probe-observations.ts`). The learning-svc lesson-shell producer
was removed on 2026-11-15 (O5, owner accepted the recommended default): nothing wrote its binding.

This replaces the "scaffold relabel" state recorded in [README.md §5](./README.md): PreK
evidence can now be recorded, read and consumed, on the K12-5 observation ladder
(`PREK_OBSERVATION_LEVELS` in `@aivo/skill-graphs`). Nothing here is a θ, a percentile, a grade
equivalent or a clinical finding, and nothing here flips the PRE_K serving gate (see §6).

Conventions follow [contracts.md](./contracts.md): error bodies are `{ error: string, ...detail }`
with a stable snake_case `error`; `Idempotency-Key` is `^[A-Za-z0-9._:-]{1,200}$`.

---

## 1. Vocabulary

| Term | Values | Meaning |
|---|---|---|
| ladder level | `independent` · `prompted` · `partner_assisted` · `not_observed` | The shared four-state observation ladder. Only `independent` is a demonstrated skill. `prompted` (one permitted cue) and `partner_assisted` (hand-under-hand / partner carries part of the action) are instructional facts. `not_observed` is a STATE — no opportunity, no engagement, declined — never a score and never read as inability. |
| protocol / skill | `aivo.<subject>.prek.<slug>` | One skill of a `k12w5-prek-<subject>` graph (16 graphs, 206 skills; `reviewed` 1.0.0 since the owner-approved merge `0812fdb9`). Every evidence statement names the independent criterion and the permitted cue. Skill ids are validated against `@aivo/skill-graphs`; nothing else is accepted. |
| subject | PreK universe token: `math`, `reading`, `writing`, `science`, `social-studies`, `social`, `coding`, `speech`, `geography`, `music`, `physical-education`, `world-languages`, `engineering`, `executive-function`, `life`, `art` | The graph id suffix. (`social` = SEL; `life` = life skills.) |
| source | `adult_observation` · `play_discovery` · `first_lesson_probe` | Adult-REPORTED evidence (the first two) is kept distinct from the learner's OWN graded performance in a lesson (`first_lesson_probe`). Consumers never relabel adult-reported evidence as independent performance. |
| observer | role `PARENT` / `TEACHER` / `THERAPIST` / `PLATFORM_ADMIN` + user id, or `system_probe` (no user id) | Who recorded it. |
| subject status | `not_measured` · `emerging` · `observed_independent` | Derived per subject (§5). |

Storage: `prek_observation_evidence` (migration 0396; learner-keyed, privacy erasure fence; unique
`(tenant_id, idempotency_key)`; `note` is the only free text, ≤ 280 chars; `cue` ≤ 200 chars).

---

## 2. POST `/api/assessment/prek/observations` — adult-assisted recording

Headers: `Authorization: Bearer <jwt>` (or `x-service-token` from a trusted relay), optional
`Idempotency-Key`.

Body
```json
{ "learnerId": "uuid",
  "source?": "adult_observation" | "play_discovery",          // default adult_observation
  "sessionRef?": "^[A-Za-z0-9._:-]{1,128}$",                  // occasion reference applied to every item
  "observations": [ { "skillId": "aivo.math.prek.subitize-to-three",
                      "level": "independent" | "prompted" | "partner_assisted" | "not_observed",
                      "cue?": "≤200 chars", "note?": "≤280 chars",
                      "activityRef?": "^[A-Za-z0-9._:-]{1,128}$", "sessionRef?": "…",
                      "observedAt?": "ISO-8601 (≤ now + 5 min)" } ] }   // 1..50 items
```

Authorization (tenant / actor / learner)
- `PARENT`: the learner's owner (`learners.parent_id`) or a guardian seat (`resolveGuardianSeat`).
- `TEACHER`: same tenant AND a live teacher relationship (`resolveTeacherLink`: ACCEPTED canonical grant or legacy ACCEPTED link not overridden by a revoked/expired grant).
- `THERAPIST`: same tenant AND the progress read (`authorizeLearnerRead` PROGRESS_READ: a grant with a progress key, or an active caseload).
- `PLATFORM_ADMIN`: allowed; recorded with their user id.
- SERVICE principal (`x-service-token` = `INTERNAL_SERVICE_TOKEN`): a trusted relay that enforced the adult's relationship on its side; recorded as observer role `PLATFORM_ADMIN` with no user id.
- `LEARNER`: refused — a child never reports their own ladder level.
- Every other role: refused.
- A relationship lookup that cannot DECIDE → the service's `503 authorization_unavailable` (never an allow, never a 403).

Idempotency: the batch key is `Idempotency-Key`; each row's key is `<Idempotency-Key>:<index>`.
A replay inserts nothing and answers 200 with `deduped: true`. The same key with a different
learner, skill or level → `409 idempotency_key_conflict` (nothing written). Without the header
every call records new rows (fresh uuid key).

Side effect: after the write the learner's statuses are re-derived from ALL their rows and, for a
PreK learner (enrolled PreK or `measured_band_extended = "PRE_K"`), published on
`learners.curriculum_alignment` under the additive keys `prek_observation_status`,
`prek_observation_evidence_count`, `prek_observation_status_source = "prek_observation_evidence_v1"`,
`prek_observation_status_updated_at`. `delivery_levels*`, `grade_band` and every θ-derived key
are untouched (`alignmentUpdated: false` for a non-PreK learner). Audit:
`PREK_OBSERVATIONS_RECORDED`.

201 (first recording) / 200 (replay)
```json
{ "learnerId": "uuid", "source": "adult_observation", "recorded": 3, "deduped": false, "dedupedCount": 0,
  "statuses": { "math": "emerging" },          // every subject this batch touched, AFTER the write
  "alignmentUpdated": true }
```

Non-success
| Status | `error` | When |
|---|---|---|
| 400 | `idempotency_key_invalid` | header fails the regex |
| 400 | `observations_invalid` + `details: [{ index, code, skillId? }]` with `code` ∈ `unknown_skill` · `invalid_level` · `cue_too_long` · `note_too_long` · `invalid_observed_at` · `invalid_ref` · `invalid_idempotency_key` | any item fails validation — nothing is written |
| 400 | Fastify schema message | body shape (missing fields, >50 items, unknown enum) |
| 401 | `Authentication required` / `Invalid token` | |
| 403 | `adult_observer_required` | LEARNER token |
| 403 | `observer_role_not_allowed` | a role outside PARENT/TEACHER/THERAPIST/PLATFORM_ADMIN/service |
| 403 | `observer_relationship_required` | adult without a live relationship (or staff in another tenant) |
| 404 | `learner_not_found` | |
| 409 | `idempotency_key_conflict` + `idempotencyKey` | key reused with a different body |
| 503 | `authorization_unavailable` | policy engine could not decide |

---

## 3. GET `/api/assessment/prek/observations?learnerId=<uuid>` — summary

Authorization: as §2 (the same observer set may read).

200
```json
{ "learnerId": "uuid", "evidenceCount": 4,
  "statuses": { "math": "emerging", "reading": "not_measured", … },           // all 16 subjects
  "subjects": [ { "subject": "math", "status": "emerging",
                  "independentSkillCount": 1, "independentOccasions": 1,
                  "observedSkillCount": 3, "unobservedSkillCount": 10, "protocolCount": 13,
                  "skills": [ { "skillId": "aivo.math.prek.subitize-to-three", "title": "…",
                                "counts": { "independent": 1, "prompted": 0, "partner_assisted": 0, "not_observed": 0 },
                                "latest": { "level": "independent", "observedAt": "ISO", "source": "adult_observation",
                                            "observerRole": "PARENT", "cue": null } } ] } ],   // subjects with rows only
  "nextSteps": [ { "subject": "math", "skillId": "aivo.math.prek.follow-position-words", "title": "…",
                   "evidenceStatement": "…independent criterion and permitted cue…", "entryPoint": true } ],
  "unobservedCount": { "math": 10, "reading": 15, … },
  "ladder": ["independent", "prompted", "partner_assisted", "not_observed"],
  "thresholds": { "minSkills": 3, "minOccasions": 2 } }
```
`nextSteps` lists UNOBSERVED protocols (no performance evidence yet — a `not_observed` record
keeps a skill unobserved), entry points first then graph order, capped at 3 per subject;
`unobservedCount` carries the full number.

Non-success: `400` (query shape), `401`, `403` (as §2), `404 learner_not_found`, `503 authorization_unavailable`.

---

## 4. POST `/api/assessment/internal/prek-observations` — first-lesson probe intake

Auth: `x-service-token` equal to `INTERNAL_SERVICE_TOKEN` ONLY (no JWT path; `401 service token
required` otherwise). Producer: tutor-svc's outbox drain (§4.1). learning-svc's drain
(`deliverLearningOutboxRow`) still routes audience `assessment-svc` → `ASSESSMENT_SVC_URL`
(production fails closed when unset), though learning-svc no longer enqueues probe rows.

Body (one row per `(lesson session, skill)`)
```json
{ "tenantId": "uuid", "learnerId": "uuid", "source": "first_lesson_probe",
  "sessionRef": "<lessonSessionId>", "contentPackId?": "math-prek-fall-2026", "contentPackVersion?": "1.0.0",
  "observations": [ { "skillId": "aivo.math.prek.subitize-to-three", "level": "independent",
                      "activityRef": "<stepId>", "observedAt": "ISO",
                      "idempotencyKey": "<sessionId>:step:<stepId>:<skillId>" } ] }
```
Observer is recorded as `system_probe` (no user id). Idempotency is per ITEM key (unique per
tenant): a replayed delivery inserts nothing (`200 { recorded: 0, deduped: true }`); the same key with
another level → `409 idempotency_key_conflict`. Alignment side effect as §2.

200 `{ "learnerId", "recorded", "deduped", "dedupedCount", "statuses": { "<subject>": "<status>" } }`
Non-success: `400 observations_invalid{details}`, `400` schema, `401`, `404 learner_not_found`
(unknown learner, or `tenantId` not the learner's), `409 idempotency_key_conflict`.

### 4.1 Producer (tutor-svc)
The probe producer is tutor-svc's agent-outcome producer (`services/tutor-svc/src/lib/prek-probe-observations.ts`,
tests in `services/tutor-svc/tests/prek-probe-observations.test.ts`): PRE_K packs are served through
tutor-svc's plan resolver, not the lesson shell. It derives the ladder level from server facts only
(partner_assisted / prompted / independent / not_observed; an incorrect attempt yields no record) and
enqueues one outbox row per observed skill, keyed `prek-probe:<sessionId>:<skillId>`.

learning-svc had a second, lesson-shell producer (`prek-observation-probe.ts`: a
`lessonShell.prekObservationProbes` binding read at completion stage `prek_observations`). Its binding
builder `prekProbeBindingFromPack` had no caller outside tests, so no session ever carried a binding
and the producer never ran. It was removed with its tests on 2026-11-15 (O5, owner accepted the
recommended default).

---|---|
  | no `StepOutcome` for the step | `not_observed` |
  | a `response_submitted` event for the step with `inputMode: "partner"` | `partner_assisted` |
  | outcome `result: "support"` or `practice: "guided"` | `prompted` |
  | outcome `result: "correct"` with neither | `independent` |
  | outcome `result: "incorrect"` | no ladder record (an incorrect attempt is neither demonstrated nor "not observed"; the ordinary mastery path records the miss) |
  | unscored kinds (`accepted` / `recorded`) | no record |
- One outbox row per observed skill: event `learning.prek_probe_observations`, audience
  `assessment-svc`, key `prek-probe:<sessionId>:<skillId>`; replays of the completion or the
  reconciler conflict away on it. Mastery movement is unchanged — ladder levels never enter the
  brain fold, BKT observations or mastery signals.

---

## 5. Derivation rules (pure; `derivePrekSubjectStatus`)

Constants (named, with rationale beside them in `prek-observation-evidence.ts`):
`PREK_OBSERVED_INDEPENDENT_MIN_SKILLS = 3` (the smallest set a single lucky routine cannot
explain; mirrors the K-12 "≥ 3 distinct skills" floor), `PREK_OBSERVED_INDEPENDENT_MIN_OCCASIONS = 2`
(recurrence; an occasion is a lesson session, else a UTC calendar day).

| status | rule |
|---|---|
| `not_measured` | no performance evidence for the subject: no rows, or only `not_observed` rows |
| `emerging` | some `prompted` / `partner_assisted` / `independent` evidence, but fewer than 3 distinct skills `independent`, or those independent observations fall on fewer than 2 occasions |
| `observed_independent` | ≥ 3 distinct skills with an `independent` observation, across ≥ 2 occasions |

A skill's level is its BEST observed level; a later `prompted` record never demotes an
`independent` one and never adds an independent occasion. Evidence in one subject never counts
for another. `not_observed` never moves a status in either direction.

### 5.1 Observational baseline (`POST /api/baseline/:learnerId/start` for a PreK learner)
`completePrekObservationalBaseline` keeps the honest interim placement — `placement:
{ gradeBand: "K", measuredBand: "PRE_K", status: "not_measured" }`, zero items, delivery at K,
every academic `delivery_levels_status` = `not_measured` — and ADDS
```json
"prekObservation": { "statuses": { "<16 subjects>": "<status>" }, "evidenceCount": 3,
                     "subjectsWithEvidence": ["math"], "nextSteps": [ …§3 shape… ],
                     "unobservedCount": { … }, "thresholds": { "minSkills": 3, "minOccasions": 2 } }
```
re-derived on every start (first or replayed). The alignment patch carries the same statuses under
the `prek_observation_*` keys. With no evidence every status is `not_measured`.

---

## 6. PRE_K serving gate (state at B07 time, and after the owner-approved merge)

At B07 time the PRE_K Nova pack `math-prek-fall-2026` was served through tutor-svc's per-band resolver
(PRE_K first, then the K-2 fallback; K learners never receive it as K content —
`tests/k12-5-prek-binding.test.ts`) while `coverageMatrix.PRE_K` stayed `scaffold` for every tutor,
because every `k12w5-prek-*` graph was `status: "draft"`, so production planning of PRE_K content was
env-gated (`band_not_authored` unless scaffold was allowed). Recording and reading observation evidence
never depended on that gate and this contract did not relabel it.

The gate was closed upstream, not here: the owner-approved PreK program (`claude/new-session-ftvl6b`
`7a0775b7`, merged as `0812fdb9`) records the owner's approval as an attestation, promotes all 16 graphs
to `status: "reviewed"` 1.0.0 and flips PRE_K to `authored` for all 14 tutors after `curriculum:coverage`
proved each cell. Production therefore plans PRE_K packs, and the tutor-svc probe producer (agent outcomes)
runs on real PreK sessions (the dormant learning-svc shell producer was removed, §4.1). The skill validation in this
contract is unchanged: `aivo.<subject>.prek.<slug>` must be a skill of a `k12w5-prek-*` graph.
