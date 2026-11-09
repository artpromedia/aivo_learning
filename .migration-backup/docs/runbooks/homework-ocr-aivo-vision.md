# Runbook: the Aivo-hosted homework reading model (`aivo-vision`)

HW-1, owner decision HW-D1 (2026-11-06). Every step here is a human operator
step. Nothing in the repository deploys a model, provisions a GPU, flips a
flag or changes a secret.

## What it is

One job only: a homework photo in, the page's text out (math as LaTeX). The
tutor models never see the photo; they work on the text.

```
tutor-svc  POST /api/tutors/homework/upload
  └─ ai-svc  POST /api/ai/homework/ocr          (validate upload, require tenant)
       └─ model-serving-svc  POST /api/model-serving/v1/aivo-vision/invoke
            (workload auth, kill switch, admission bounds, active binding,
             scorecard authority, runtime egress check)
            └─ private OCR runtime (vLLM via ml/runtime adapter)
       └─ deterministic post-processing (ai-svc vision/ocr_postprocess.py):
          math normalisation, LaTeX, problem splitting, per-problem confidence
       └─ worksheet redaction (names/emails/phones/addresses in the header)
```

- No public URL and no third-party host. The only endpoint ai-svc calls is
  the Aivo gateway.
- The request carries the image, the reading instruction and bounds. No
  learner id, name or profile field is sent (tests:
  `services/ai-svc/tests/test_homework_ocr_aivo.py`).
- Images are not stored by the OCR path. (tutor-svc keeps the uploaded page as
  the B03 homework artifact, as before.)

## Until it is deployed

`AIVO_SELF_HOSTED_MODELS` does not list `aivo-vision`, so ai-svc answers every
photo with the typed `503 ocr_unavailable` ("We couldn't read this photo. Try
again or type it."). Typed homework and PDFs with a text layer keep working.
That is the honest state, not a regression: before HW-1 every photo silently
produced zero problems.

## Deploy (in order)

1. **Bake-off.** Run `ml/evals/homework_ocr` on synthetic worksheets for each
   candidate. The owner picks one and the confirmation threshold.
2. **Registry.** Add `ml/model-registry/aivo-vision.json` with the pinned
   revision, licence (verified at that revision) and checksum, plus its
   acquisition record and approval ladder, like `aivo-tutor.json`.
3. **Runtime.** Deploy the OCR runtime in-namespace behind a balancer (same
   topology as `aivo-runtime-balancer-tutor`). GPU class from the bake-off.
   The runtime must not write request images to disk.
4. **Binding.** Register a canary binding for `aivo-vision` in
   model-serving-svc with a REAL-data scorecard and a rollback target
   (`POST /api/model-serving/internal/deployments`). Without it the gateway
   answers 503 and ai-svc reports `ocr_unavailable`.
5. **Config.** Merge the blocks in
   `infra/helm/aivo-service/overlays/aivo-vision-ocr.disabled.yaml` into the
   environment's values: `AIVO_MODEL_RUNTIME_AIVO_VISION_URL` (+ token) on
   model-serving-svc; add `aivo-vision` to `AIVO_SELF_HOSTED_MODELS` and set
   `AIVO_OCR_CONFIRM_THRESHOLD` on ai-svc. Roll out with
   `AIVO_SELF_HOSTED_ROLLOUT_PERCENT_AIVO_VISION` or
   `AIVO_SELF_HOSTED_TENANTS_AIVO_VISION` for a canary.
6. **Verify.** Upload a synthetic worksheet in staging. Expect problems with
   `confidence`, `needs_confirmation` and the provenance
   `recognition.deploymentId` on the assignment version.

## Operate

- **Pause instantly:** `AIVO_MODEL_KILL_SWITCH=aivo-vision` on
  model-serving-svc. Photos then get `503 ocr_unavailable`; typing still works.
- **Errors the client sees** (`homework_ocr_failed` from tutor-svc):
  `ocr_unavailable` (retryable), `ocr_unreadable` (no text found),
  `ocr_unsupported_file` (e.g. a scanned PDF with no text layer — it is never
  sent to a hosted model), `ocr_refused` (gateway guardrail).
- **Low confidence:** problems below `AIVO_OCR_CONFIRM_THRESHOLD` carry
  `needs_confirmation: true`; the upload response counts them
  (`needsConfirmationCount`). The client asks the child or adult to confirm,
  fix, retake or type (HF-1). Confidence is `runtime` when the OCR runtime
  reports per-line scores, otherwise a deterministic `heuristic`.
- **Hosted engines are gone.** homework-svc's Google Vision and AWS Textract
  engines were deleted; AWS credentials in the shared env no longer register
  anything. Local Tesseract remains opt-in (`OCR_TESSERACT=on`) for printed
  text only, until the bake-off says whether it helps.
