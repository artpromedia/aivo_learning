# Runbook: the owned handwriting reader (`AIVO_HANDWRITING_PROVIDER`)

INK-04, decision LJ-D6 (text in
`docs/redteam-learner-journeys-2026-11-28/README.md` section 5.1; approved by
the owner on 2026-12-13). Every step here is a human step. Nothing in the repository deploys a
model, flips the flag or changes a secret.

## What it is

A slot in math-recognizer-svc where a qualified, owned handwriting/ink model
can propose a reading of a learner's turned-in strokes. It is **off in every
environment** (`AIVO_HANDWRITING_PROVIDER: "none"` in
`infra/helm/aivo-service/values-{staging,production}-math-recognizer-svc.yaml`).

```
caller (learning-svc turn-in, later)
  └─ math-recognizer-svc  POST /api/math-recognizer/handwriting/read   (service token)
       └─ AIVO_HANDWRITING_MODEL_URL   in-cluster only (model-serving-svc gateway
                                       or an in-namespace runtime Service)
```

What the code guarantees (`services/math-recognizer-svc/src/services/handwriting-provider.ts`,
tests in `src/__tests__/handwriting-provider.test.ts`):

- **Never a hosted model.** The model URL must name an in-cluster Service: a
  single-label name (`model-serving-svc`), `*.svc` or `*.svc.cluster.local`.
  Public hosts, IP literals, credentials in the URL and (in staging and
  production) `localhost` are refused at boot and per request. Redirects are
  not followed.
- **Strokes only.** The model receives `{ schema, subject, locale?, strokes }`.
  No learner id, tenant, prompt or expected answer is sent.
- **A proposal, never a score.** Every result has `needsConfirmation: true`
  and `usableForScoring: false`, and carries no correctness. Under LJ-D6 the
  learner confirms their answer through the step's normal input, and that
  confirmed answer is what is scored. The reading only pre-fills the
  confirmation.
- **Honest when off.** Off, half-configured, unreachable, slow or invalid
  answers all return `status: "not_available"` with a reason. The capability
  endpoint (`GET /api/math-recognizer/capabilities`, field `handwriting`)
  reports the same state.
- **A half turn-on fails the rollout.** `owned` without a valid in-cluster
  URL and a qualification id makes the pod refuse to boot in staging and
  production.

## Who may turn it on

All four, recorded in the release ticket before the values change merges:

1. **Product owner for learner journeys** (owner of decision LJ-D6): confirms
   LJ-D6 is recorded and that proposals only pre-fill the learner's
   confirmation.
2. **Privacy / DPO**: confirms the model runtime keeps no request strokes
   (no disk writes, no request logging of payloads), that the model is owned
   and served in-cluster, and that the data processing record covers it.
3. **ML evaluation owner** (the lane that owns `ml/evals`): confirms the
   qualification bar below was met by the exact model revision being bound,
   and supplies the qualification id.
4. **Platform/SRE on call** makes the change, staging first.

Nobody turns it on in production because staging looks good. Production needs
its own sign-off from all four.

## Qualification bar

The model must pass the synthetic handwriting and math-ink evaluation set that
the ML evaluation lane builds in `ml/evals` (digits, expressions, fractions,
short words, labelled diagrams, child-like strokes, Spanish; every case
synthetic, no real learner work). Until that set and its scorer exist, the bar
cannot be met and the flag stays off.

The ML evaluation owner sets the pass thresholds in that set's scorer. This
runbook adds three fixed conditions on top:

- the run is on the **exact** model revision and runtime image that will be
  bound (registry entry with pinned revision, licence and checksum, like
  `ml/model-registry/aivo-tutor.json`);
- results are reported per slice (age band, script/language, item type), and
  no slice is below threshold, so a strong average cannot hide a weak group
  (for example young writers or Spanish);
- the run produces an id (`AIVO_HANDWRITING_QUALIFICATION_ID`) that resolves
  to a stored, reviewable scorecard. The service shows this id in its
  capability response and in every proposal.

For handwritten math the set is version 2 of `ml/evals/handwriting_ink`
(`generate_dataset_v2.py`, `score_handwriting_ink_v2.py`; scorecard ids
`hw-ink-eval-v2-*`). Its floor is 0.90 exact match, 0.08 mean character error
rate and 0.80 exact match in every slice (grade band, locale, item type, writer
profile, canvas class). It also reports equivalence by `compareTypedMath`
semantics, the no-reading rate, latency and false-credit risk. Two further
thresholds are proposals for the owner at Gate H2 and are not in force until
the owner approves them: a false-credit upper bound below 1 in 1,000, and
analysis precision of at least 0.95 per misconception code. Version 1 stays
reproducible for its earlier scorecards; a new qualification uses version 2.
Synthetic strokes do not measure accuracy on real children's handwriting, and
every scorecard says so.

## Turn on (staging first)

1. Deploy the owned runtime in-cluster (or bind it behind the model-serving
   gateway). It must accept `POST` with
   `{ "schema": "aivo.handwriting-read/1", "subject", "locale"?, "strokes": [{ "tool"?, "points": [{ "x", "y", "t"? }] }] }`
   and answer `{ "text", "latex"?, "confidence" (0..1), "model": { "id", "version" } }`.
   It receives the caller's `INTERNAL_SERVICE_TOKEN` as a bearer token.
2. In `values-staging-math-recognizer-svc.yaml` set:
   ```yaml
   env:
     AIVO_HANDWRITING_PROVIDER: "owned"
     AIVO_HANDWRITING_MODEL_URL: "http://<service>.<namespace>.svc.cluster.local:<port>/<path>"
     AIVO_HANDWRITING_QUALIFICATION_ID: "<id from the ML evaluation owner>"
     # optional, milliseconds, capped at 10000 (default 5000)
     AIVO_HANDWRITING_TIMEOUT_MS: "5000"
   ```
3. Deploy. Check `GET /api/math-recognizer/capabilities` shows
   `handwriting.state: "configured"` with the expected host and id.
4. Run the turn-in journey (`e2e/tests/lj/scratchpad-turnin.spec.ts` with
   `AIVO_LJ_ACCEPTANCE=1`) and confirm the learner still confirms every
   answer, and that a wrong proposal can be corrected.

## Turn off (any time, no sign-off needed)

Set `AIVO_HANDWRITING_PROVIDER: "none"` (or remove the three variables) and
deploy. The read route answers `not_available` / `provider_off`, and turn-in
keeps working through the learner's typed, number pad, choice or spoken
answer.
