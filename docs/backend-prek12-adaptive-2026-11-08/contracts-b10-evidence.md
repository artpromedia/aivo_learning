# B10 — assessed evidence contracts: Pixel code receipts, Lingua speaking capture, Speech Discovery probes

Contract version: `prek12-adaptive-backend/1` (B10 addendum). Companion to
[contracts.md](./contracts.md); the same conventions apply (error bodies are
`{ error, code?, ...detail }` with stable snake_case codes; `Idempotency-Key`
semantics where named).

Three rules hold across every route below:

1. **Keys stay server-side.** A PIXEL-CODE item's declared test cases, a speak step's
   expected utterance tolerance and the probe catalog's scoring vocabulary live in the
   server; `domainItemForClient` still strips `answerKey`; no learner-facing payload
   carries an expected output.
2. **Every response binds task / item / version / session.** An assessed-code receipt is
   bound to `(tenantId, learnerId, sessionId, stepId, itemKey, itemVersion)`; a speech
   receipt to `(learnerId, sessionId, stepId, attemptKey)`; a probe to
   `(tenantId, learnerId, idempotencyKey)` with its catalog key + version.
3. **Assistance is recorded separately from independent mastery.** A typed fallback on a
   speak step is `assistanceLevel: "typed_fallback"` and never acoustic evidence; a probe
   records `assistanceLevel` next to, not inside, its outcome; an assessed-code
   `inconclusive` never moves mastery.

---

## 1. Pixel — assessed-code receipt path (PIXEL-CODE@v1)

Execution output alone is never correctness. The learner submits a program; learning-svc
runs the item's **server-side declared test cases** through tutor-svc's real sandboxed
runner, receives a **versioned receipt**, verifies it, and scores from the recorded
outputs. The client never calls the runner and never supplies a receipt that is scored.

### 1.1 tutor-svc — `POST /api/tutor/internal/code-runs`

Authorization: **internal service callers only** (`x-service-token` → role `service`,
the standard `@aivo/security` `internalServiceHeaders`). A human bearer token → `403`.

Body
```json
{ "language": "python|javascript",
  "source": "<program, ≤ 8192 chars>",
  "binding": { "tenantId": "uuid", "learnerId": "uuid", "sessionId": "uuid", "stepId": "s3", "itemKey": "pixel.sum.v1", "itemVersion": 1 },
  "cases": [ { "caseId": "a", "stdin": "2 3\n", "expectedStdout": "5\n" },
             { "caseId": "b", "stdin": "10 32\n", "expectedTokens": ["42"] } ],
  "timeLimitMs": 2000 }
```
1–20 cases, unique `caseId` (≤ 64 chars), `stdin` ≤ 2048 chars, exactly one of
`expectedStdout` (≤ 8192 chars) / `expectedTokens` (1–256 tokens). `timeLimitMs` is per
case, default 2000, cap 4000 (the runner's own 5000 ms hard cap still applies).

200 — the receipt (`@aivo/security` `CodeRunReceipt`, `receiptVersion: "code-run-receipt@v1"`)
```json
{ "receiptId": "uuid", "receiptVersion": "code-run-receipt@v1", "runnerVersion": "subprocess-runner@v1",
  "language": "python", "sourceDigest": "<sha256 of source>",
  "binding": { "tenantId": "…", "learnerId": "…", "sessionId": "…", "stepId": "…", "itemKey": "…", "itemVersion": 1 },
  "cases": [ { "caseId": "a", "stdin": "2 3\n", "expected": { "kind": "stdout", "value": "5\n" },
               "actual": "5\n", "stderr": "", "passed": true, "timedOut": false, "exitCode": 0 },
             { "caseId": "b", "stdin": "10 32\n", "expected": { "kind": "tokens", "value": ["42"] },
               "actual": "42\n", "stderr": "", "passed": true, "timedOut": false, "exitCode": 0 } ],
  "digest": "<sha256>" }
```
`digest` = SHA-256 over `[receiptVersion, receiptId, runnerVersion, language, sourceDigest,
[binding…], cases.map([caseId, stdin, expected.kind, expected.value, actual, stderr, passed,
timedOut, exitCode])]` — a fixed field order, never object-key order; `parseCodeRunReceipt`
recomputes it. `passed` is computed by the ONE shared output rule
(`outputMatches`: CRLF→LF, trailing whitespace per line and trailing blank lines dropped for
`stdout`; whitespace-split exact token sequence for `tokens`); a timed-out case is never
`passed`. `stderr` is the first 512 chars (feedback only).

Non-success
- `403 internal_only` — not a service principal.
- `422 validation` with `field: language|source|binding|cases` — shape/bounds.
- `503 code_runner_unavailable` — **fail-closed**: `CODE_RUNNER_MODE` is unset, `disabled`
  or anything other than `subprocess`, or the interpreter is missing / the child could not
  start (`retryable` true only for the latter). **No case runs** when the mode gate fails;
  nothing is ever simulated.

Idempotency: none at this layer (a run is cheap and side-effect free); the learner's attempt
key owns replay at the bank layer, so a replayed answer never re-runs code.

### 1.2 learning-svc — scoring (`scoreBankedDomainResponse`, `PIXEL-CODE@v1` scorer)

Item (server-side) `answerKey`
```json
{ "language": "python", "tests": [ { "caseId": "a", "stdin": "2 3\n", "expectedStdout": "5\n" }, { "caseId": "b", "expectedTokens": ["42"] } ] }
```
Submission (`answer.domainResponse = { schema: "PIXEL-CODE@v1", value }`)
```json
{ "language": "python", "program": "a, b = map(int, input().split())\nprint(a + b)\n" }
```
Any `execution`/`receipt` field the client sends is ignored for scoring.

Pipeline (inside the answer transaction, after the existing replay / approval / schema
checks): the bank layer calls the runner client (`TUTOR_SVC_URL` + service token) with the
key's `tests` and the task binding, verifies the receipt (`parseCodeRunReceipt` digest,
`binding` equals the attempt's, `sourceDigest` equals sha256(program), `language` equals),
then the scorer judges the **recorded outputs** against the declared cases
(`judgeCodeRunReceipt`; a runner `passed` flag that disagrees with the recomputed
comparison is `malformed`, never trusted).

| Condition | `result` | feeds mastery | `evidence.kind` / `status` |
|---|---|---|---|
| every declared case recorded, none timed out, every output matches | `correct` | yes | `code_run_receipt` |
| a recorded output does not match (a definite miss outranks a timeout elsewhere) | `incorrect` | yes | `code_run_receipt` |
| a declared case timed out, no definite miss | `inconclusive` | no | `code_run_receipt` (cases `timedOut: true`) |
| runner unavailable / unreachable / rejected, or no runner configured | `inconclusive` | no | `code_run` / `runner_unavailable` (`reason`: `code_runner_unavailable|code_runner_unreachable|code_runner_rejected|no_runner_configured|key_tests_invalid`) |
| no `program` string | `malformed` | no | `code_run` / `no_program` |
| no runner language on submission or key | `malformed` | no | `code_run` / `language_undeclared` |
| receipt fails digest/shape, is bound to another task/item/version/session, or ran another program/language | `malformed` | no | `code_run` / `receipt_unverifiable|binding_mismatch|source_mismatch` |
| key has no valid `tests` | `invalid` | no | `code_run` / `runner_unavailable` (`key_tests_invalid`), nothing is run |
| envelope/step schema ≠ item schema | `malformed` | no | (existing rule, nothing is run) |

Persistence: `domain_item_responses.evidence` =
```json
{ "kind": "code_run_receipt", "evidenceVersion": "assessed-code-evidence@v1", "itemId": "uuid", "itemKey": "…", "itemVersion": 1,
  "runnerVersion": "subprocess-runner@v1", "receiptId": "uuid", "receiptDigest": "<sha256>", "sourceDigest": "<sha256>",
  "binding": { … }, "receipt": { …the full verified receipt… } }
```
(or `{ "kind": "code_run", "status": …, "reason"?, "detail"? }`). `scorer_version` is
`domain-scorer@v3`. The persisted `response` keeps the submitted envelope; the key's tests
never land on it. **Replay** by the attempt key returns the stored result and evidence and
never re-runs the program. Flags: none beyond the runner's own fail-closed
`CODE_RUNNER_MODE`.

Answer-route projection: unchanged — `correct`/`incorrect` ride the existing banked
outcome (`validity: "valid"`, `countsTowardMastery: true`); `inconclusive`/`malformed`/
`invalid` are `validity: "unscored"` with `reasonCode` = the result.

---

## 2. Lingua — speaking capture (speech response mode)

### 2.1 speech-eval-svc — `POST /api/speech-eval/attempts` (additive)

Unchanged request and rules (consent fail-closed, idempotent on `attemptKey`, participation
/ semantic / articulation kept separate). The 200 body now also carries:
```json
{ "attemptId": "uuid", "status": "accepted|uncertain|unavailable", "evidence": { … }, "transcript": "¡Hola, Lingua!",
  "confidence": 1, "quality": { "flags": [] },
  "provider": "ai-svc", "modelVersion": "…",
  "binding": { "learnerId": "uuid", "sessionId": "…", "stepId": "l6", "attemptKey": "k-…", "targetLang": "es-ES" },
  "receipt": { "version": "speech-attempt-receipt@v1", "receiptId": "uuid", "attemptId": "uuid", "digest": "<sha256>" } }
```
- `confidence` = the recorded semantic-match confidence (null when none).
- `quality.flags` ⊂ `no_audio | audio_unusable | low_confidence | evaluation_unavailable |
  language_unsupported`, derived from the RECORDED attempt only.
- `receipt.digest` = SHA-256 over `[version, attemptId, learnerId, sessionId, stepId,
  attemptKey, targetLang, status, transcript, participation, semantic, articulation]` of the
  persisted row; it changes when any bound field changes. A real ASR-reported `confidence`
  from ai-svc is now forwarded (below `SPEECH_EVAL_MIN_ASR_CONFIDENCE`, default 0.4, the
  attempt is `uncertain`); an absent confidence stays absent — never invented.

### 2.2 speech-eval-svc — `GET /api/speech-eval/internal/attempts/:attemptId`

Authorization: **service principals only** (`x-service-token`) with their delegated
tenant scope (`x-tenant-id`) covering the attempt's tenant.
200: the same wire shape as §2.1 for the stored attempt.
Non-success: `401`, `403 internal_only` (bearer caller), `403 tenant_scope_missing`,
`403 tenant_scope_mismatch`, `404 attempt_not_found` (unknown or non-uuid id),
`503 attempts_unavailable` (no store bound).

### 2.3 lesson-shell answer contract — `POST /api/learning/lesson-shell/:sessionId/answer` (additive)

New optional body field (only meaningful on a `speak` step):
```json
{ "stepId": "l6", "response": { … }, "inputMode": "voice", "clientEventId": "…",
  "speech": { "attemptId": "uuid", "digest": "<64 hex>", "transcript?": "…", "confidence?": 0.9, "qualityFlags?": ["…"] } }
```
The echoed `transcript`/`confidence`/`qualityFlags` are diagnostics only; the RECORDED
attempt is what scores. Step authoring: `speechTolerance` (0..1, default 0.6) declares the
minimum ordered-token coverage; the expected utterance is the LING-S payload's
`targetUtterance`, else `micSeed`.

Verification (before any write, inside the attempt transaction): learning-svc reads the
attempt over §2.2 (`SPEECH_EVAL_SVC_URL`, service token, the learner's tenant) and requires
`attemptId`, `binding.learnerId`, `binding.sessionId`, `binding.stepId` and
`receipt.digest` to match the submission. The receipt is part of the attempt's input digest:
a replay with the same key returns the committed verdict verbatim (no re-verification); the
same key with another receipt is `409 idempotency_key_reused`.

Scoring (`speech-interpretation/v2` on `responseInterpretation`; `speechEvidence` on the
verdict and on every replay):

| Recorded attempt | `result` | mastery | `validity` / `reasonCode` | `speechEvidence` |
|---|---|---|---|---|
| `accepted`, no quality flags, transcript coverage ≥ tolerance | `correct` | step `masteryDelta`, +1 star | `valid` / null | `status: scored`, `reason: utterance_matched`, `coverage`, `tolerance`, `acousticEvidence: true`, `assistanceLevel: independent` |
| `accepted`, coverage < tolerance | `incorrect` (hint 1 revealed; learner may advance) | 0 | `valid` / null | `status: scored`, `reason: utterance_not_matched` |
| `uncertain` or flag `low_confidence` | `accepted` | 0 | `inconclusive` / `low_confidence` | `status: inconclusive` (never incorrect, never correct) |
| flag `no_audio` / `audio_unusable` / empty transcript / other flag | `accepted` | 0 | `inconclusive` / `poor_audio` | `status: inconclusive` |
| `unavailable` or flag `evaluation_unavailable` / `language_unsupported` | `accepted` | 0 | `inconclusive` / `evaluation_unavailable` | `status: inconclusive` |
| step has no expected utterance | `accepted` | 0 | `inconclusive` / `no_expected_utterance` | `status: inconclusive` |
| speak step answered WITHOUT `speech` (any `inputMode`) — graded shells | `recorded` | 0, 0 stars | `unscored` / `typed_fallback` | `responseMode: typed_fallback`, `acousticEvidence: false`, `assistanceLevel: typed_fallback`, `status: recorded` |
| same, gentle shells (Echo, Vigor, Harmony) | unchanged participation outcome | unchanged | unchanged | `responseMode: typed_fallback`, `acousticEvidence: false` |

Coverage = ordered-token coverage of the expected utterance (lowercased, diacritics folded,
punctuation incl. `¡¿` dropped; each transcript token used once), rounded to 3 places.

`speechEvidence` shape
```json
{ "responseMode": "speech|typed_fallback", "acousticEvidence": true, "assistanceLevel": "independent|typed_fallback",
  "status": "scored|inconclusive|recorded", "reason": "utterance_matched|…|typed_fallback|null",
  "attemptId": "uuid|null", "receiptDigest": "<sha256>|null", "coverage": 1, "tolerance": 0.6 }
```
The attempt event payload records `responseMode`, `speechAttemptId`, `acousticEvidence`.

New non-success (nothing is written):
- `409 speech_not_accepted_for_step { stepId, kind }` — `speech` on a non-speak step.
- `409 speech_receipt_mismatch { detail: "…learner|session|step|digest|attempt id…", retryable: false }`.
- `409 speech_receipt_not_found { retryable: false }` — no recorded attempt has this id.
- `503 speech_verification_unavailable { retryable: true }` — speech-eval-svc unreachable /
  unconfigured; the client retries with the same attempt key.

---

## 3. Speech Discovery — educational communication probes (assessment-svc)

Six catalogued tasks (`catalogVersion: 1`): `receptive.follow_direction.one_step`,
`receptive.follow_direction.two_step`, `expressive.label.common_objects`,
`expressive.describe.picture_scene`, `pragmatics.turn_taking.conversation`,
`pragmatics.greeting_response`. Outcomes are DESCRIPTIVE (`observed | partial |
not_observed | not_attempted`); `assistanceLevel` (`independent | prompted | modelled`) is
recorded separately. Every row is `source: educational_probe`, `evidenceClass:
educational`, `clinicalClaim: false` — enforced by CHECK constraints (migration 0397), by
the `clinical_relabel_forbidden` guard on every write, and stated on every response. Probes
never satisfy the Speech external-evidence requirement and never change Discovery coverage;
no diagnostic or clinical claim is ever derived from them.

Authorization (canonical learner-policy engine via `lib/learner-access.ts`; a lookup that
cannot decide → `503 authorization_unavailable`):
- **record / list / provenance**: an adult with learner access (owner or guardian seat,
  teacher link, therapist/caregiver progress read, school-scoped admin, PLATFORM_ADMIN,
  SERVICE). A learner session may read its own provenance but gets
  `403 adult_administration_required` on record.
- **review queue / review**: specialist roles only — `THERAPIST` or `SPEECH_LANGUAGE` with
  learner access (caseload / progress grant), `SPED_LEAD` (school scope), `PLATFORM_ADMIN`,
  `SERVICE`; others → `403 specialist_review_required { role }`.
- Unknown learner and denied caller answer alike (`403 learner_access_denied`).

### `GET /api/assessments/speech-probes/catalog`
Any authenticated caller. 200
`{ catalogVersion: 1, source: "educational_probe", evidenceClass: "educational", clinicalClaim: false, probes: [{ key, version, domain, taskKind, title, adultScript, responseFields, outcomeGuide }] }`.

### `POST /api/assessments/learner/:learnerId/speech-probes`
Body
```json
{ "probeKey": "receptive.follow_direction.one_step", "probeVersion": 1, "outcome": "observed", "assistanceLevel": "independent",
  "response": { "actionTaken": "touched the blue circle", "repeatsNeeded": 0, "note?": "≤ 500 chars" }, "sessionRef?": "…", "idempotencyKey": "k-…" }
```
`idempotencyKey` matches `^[A-Za-z0-9._:-]{1,128}$`; `response` ≤ 2048 bytes and may not
carry clinical fields. Idempotency: scoped to (tenant, learner, key) with a content digest —
replay → `200 deduped: true`; same key, other content → `409 idempotency_key_conflict`.

201 (200 on replay)
```json
{ "probe": { "probeId": "uuid", "learnerId": "uuid", "probeKey": "…", "probeVersion": 1, "domain": "receptive", "taskKind": "follow_direction",
             "outcome": "observed", "assistanceLevel": "independent", "response": { … }, "administeredRole": "PARENT", "sessionRef": null,
             "source": "educational_probe", "evidenceClass": "educational", "clinicalClaim": false, "reviewStatus": "pending", "review": null, "createdAt": "…" },
  "reviewQueued": true, "deduped": false }
```
Non-success: `400 clinical_relabel_forbidden { keys }` (body carries `source`, `evidenceClass`,
`provenance`, `diagnosis`, `clinical*`, `*diagnos*`, `severity`, `percentile`, …; audited
`SPEECH_PROBE_RELABEL_REFUSED`), `400 probe_unknown | probe_version_mismatch | outcome_invalid |
assistance_level_invalid | response_invalid | idempotency_key_invalid | session_ref_invalid`,
`401`, `403 adult_administration_required | learner_access_denied`, `404 learner_not_found`
(non-uuid), `409 idempotency_key_conflict`, `503 authorization_unavailable`.
Audit: `SPEECH_PROBE_RECORDED` (ids, probe key/version, domain, outcome, assistance level).

### `GET /api/assessments/learner/:learnerId/speech-probes`
200 `{ learnerId, source: "educational_probe", evidenceClass: "educational", clinicalClaim: false, probes: [ …probe with `review` when decided… ] }`.

### `GET /api/assessments/learner/:learnerId/speech-probes/review-queue`
Specialists only. 200 `{ learnerId, pending: [ …probes with reviewStatus pending… ], provenance: "educational_probe", clinicalClaim: false }`.

### `POST /api/assessments/speech-probes/:probeId/review`
Specialists only. Body `{ "decision": "acknowledged|needs_followup|not_interpretable", "note?": "≤ 2000 chars" }`.
One decision per probe (pending → reviewed compare-and-set in one transaction; exactly one
winner). A review NEVER writes `source` / `evidenceClass`; the review row's `provenance` is
`educational_probe` (CHECK).
200 `{ probe: { …, reviewStatus: "reviewed", source: "educational_probe", review: { reviewId, decision, note, reviewerRole, provenance: "educational_probe", reviewedAt } }, provenance: "educational_probe", clinicalClaim: false }`.
Non-success: `400 clinical_relabel_forbidden { keys }`, `400 decision_invalid | note_invalid`,
`401`, `403 specialist_review_required | learner_access_denied`, `404 probe_not_found`,
`409 probe_already_reviewed`, `503 authorization_unavailable`. Audit: `SPEECH_PROBE_REVIEWED`.

### `GET /api/assessments/learner/:learnerId/speech-evidence` (provenance for the learning profile)
`cache-control: private, no-store`. 200
```json
{ "learnerId": "uuid",
  "educationalProbe": { "source": "educational_probe", "evidenceClass": "educational", "clinicalClaim": false, "count": 4, "pendingReviewCount": 3, "reviewedCount": 1,
                        "byDomain": { "receptive": { "count": 2, "observedIndependent": 1, "observedWithSupport": 1, "notObserved": 0 }, "expressive": { … }, "pragmatics": { … } },
                        "latestAt": "…" },
  "clinicalEvidence": { "source": "therapist_assessment", "evidenceClass": "clinical", "present": false, "sufficiency": "sufficient|provisional|null", "completedAt": null },
  "statement": "Educational probes describe how the learner handled classroom communication tasks; they are not a clinical or diagnostic finding, do not satisfy the Speech external-evidence requirement, and are reported separately from any speech-language professional's assessment." }
```
`clinicalEvidence` comes only from the governed SLP source (`therapist_assessments`,
discipline `speech`, read through the existing Speech producer); probes never make it
`present`, and a completed SLP assessment never changes the `educationalProbe` section.
The four-area Discovery `communicationProfile` / coverage evaluator are untouched.

---

## 4. Migration

`0397_speech_educational_probes` (journal idx 397, `when` 1794585602000): creates
`speech_educational_probes` (unique `(tenant_id, learner_id, idempotency_key)`, CHECKs on
domain / outcome / assistance_level / source / evidence_class / review_status, privacy
erasure fence) and `speech_probe_reviews` (unique `probe_id`, CHECKs on decision /
provenance). Reviewed down file drops both (rows exported first via
`destructive-exports.json`). `pnpm --filter @aivo/db run db:check:down` → OK (407/407).
