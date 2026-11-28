# LJ WS3 — Discovery Design Handoff Corrections (C-A15)

This specification records the two binding corrections to the baseline discovery design handoff (`design-BaselineAssessment-1280.png`) required before Codex implements WS3 UI updates:

## 1. Remove All Stars and Accuracy Rewards (No-Reward Discovery Rule)

- **Defect (`C-A15`):** The original discovery design handoff displays star icons / reward counters during discovery items.
- **Rule:** Discovery measures current working level with **zero accuracy rewards, zero star counters, zero streaks, and zero correctness reveals** (correct/incorrect feedback is never shown during baseline).
- **Replacement:**
  - Use a finite, section-scoped progress path (`sectionIndex` of `sectionCount` + `itemsRemainingEstimate`).
  - At each section boundary, show a short **effort-only** encouragement moment (e.g., "Nice steady work — ready for the next part?") with no stars, scores, or trophies.
  - Keep the tutor character (`packages/stage-ui`) supportive and neutral regardless of answer choice.

## 2. Fix 390 px Mobile Viewport Overflow (`C-A10`, `C-A15`)

- **Defect (`C-A10`, `C-A15`):** On 390 px phone viewports, the multi-control header overflows horizontally and pushes the primary answer button below the fold.
- **Required 390 px Layout Contract:**
  - Fold secondary controls (language indicator, access/support menu, "Not sure yet", "Can't access", save-and-exit) into a single compact top menu button (`<= 48 px` header height).
  - Never render engineering provenance chips (`reviewed_bank`, `frozen item N`) on any learner or parent surface (`C-A4`).
  - Pin a sticky bottom answer bar (`position: sticky; bottom: 0`) so the primary submit action is always visible at 390 px without scrolling.
  - For K–2 (`C-A1`): default read-aloud ON, render choice `iconKey`/`imageRef` with `altText`, and give every choice tile its own speaker button bound to `audioRef`/`audioScript`.
