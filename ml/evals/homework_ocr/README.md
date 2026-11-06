# Homework OCR bake-off and accuracy eval (HW-1)

Owner decision HW-D1: homework photos are read by a model Aivo hosts, served
as the reserved `aivo-vision` family member through model-serving-svc. No
hosted vendor model, no hosted fallback.

**Nothing in this folder is a result.** Results are recorded only from real
runs of `run_eval.py` against a deployed candidate, on synthetic worksheets.

## Candidates (start list from the HW-1 prompt; NOT yet verified)

| Candidate | Licence claimed in the prompt | Verified at a pinned revision? |
|---|---|---|
| GLM-OCR | MIT | no |
| DeepSeek-OCR | MIT | no |
| PaddleOCR / PaddleOCR-VL | Apache-2.0 | no |
| dots.ocr | MIT | no |

Before a candidate is scored: pin its revision, record its acquisition record
in `ml/acquisition-candidates/`, and check the licence text at that revision.
Exclude any with non-commercial or revenue-capped terms (including model-card
"acceptable use" addenda that cap revenue or users).

## Synthetic worksheet set

Create synthetic images only (generated or hand-made by staff; no real child
work). Cover each category with at least 20 items:

- `printed` — typed worksheets
- `math` — fractions, exponents, long division layout
- `handwriting_k2`, `handwriting_35`, `handwriting_612` — synthetic handwriting
  at each band
- `angle_light` — photos taken at an angle or in poor light

Add each image under `worksheets/` (git-ignored if large) and an entry in a
manifest shaped like `manifest.example.json`.

## Run

```bash
INTERNAL_AI_TOKEN=... python -I ml/evals/homework_ocr/run_eval.py \
  --manifest ml/evals/homework_ocr/manifest.json \
  --endpoint http://ai-svc.<ns>.svc.cluster.local:3004 \
  --tenant <synthetic-eval-tenant> \
  --out ml/evals/homework_ocr/results/<candidate>-<date>.json
```

Record per candidate: accuracy (CER, problem-count accuracy) per category,
latency, and GPU/CPU needs (from the runtime's own metrics). The flagged vs
flagged-and-wrong counts calibrate `AIVO_OCR_CONFIRM_THRESHOLD`.

## After the owner picks

1. Add `ml/model-registry/aivo-vision.json` (pinned revision, licence,
   checksum), like `aivo-tutor.json`.
2. Follow `docs/runbooks/homework-ocr-aivo-vision.md` to deploy and bind.
3. If diagram questions (number lines, shapes, graphs) fail in the bake-off,
   open the HW-1 g follow-up (describe diagrams with Aivo's own
   vision-capable pools); it is not in HW-1.
