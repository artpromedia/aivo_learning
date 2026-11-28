# LJ Wave WS3 Handoff — Antigravity

- **Branch:** `wip/antigravity-lj-ws3` (branched from `release/completeness` at `88f31024`)
- **Lane:** Content, instruments, lesson schema, evaluation data (`packages/item-bank`, `docs/curriculum`)
- **Findings addressed:** `C-A1` (K–2 choice audio/icons/altText), `C-A9` (Spanish translation status per item), `C-A15` (design handoff corrections: no stars + 390px overflow)

## Deliverables

1. **K–2 Choice Media & Spanish Translation Status (`packages/item-bank/src/k2-choice-media.ts`):**
   - Enriches all 217 K–2 serving items (`PRE_K`, `K`, `1`, `2`) in `packages/item-bank/src/production.ts` with per-choice `{ choiceText, audioScript, audioRef, iconKey, imageRef, altText }` plus `stemAudioScript` / `stemAudioRef`.
   - Records `spanishTranslationStatus` (`"translated" | "pending_translation" | "not_applicable"`) on every serving item (`authoringMeta` + K–2 variant body).
   - Exported `validateK2ChoiceMedia()` enforces zero missing choice audio/icon/altText across the K–2 bank.
2. **Server-Scored `number_line` & `ordering` Schema Proposal (`packages/item-bank/src/interactive-item-schema.ts`):**
   - Defines `NumberLineItemSpec`, `OrderingItemSpec`, validators, and deterministic server-side scorers.
   - **Discovery Studio player flag is NOT enabled** (zero flag changes).
3. **Design Handoff Corrections (`docs/curriculum/lj-ws3-discovery-design-handoff-fixes.md`):**
   - Removes stars/accuracy rewards (no-reward discovery rule) and specifies the 390 px non-overflowing mobile layout contract.

## Files Touched (all within Antigravity lane)

- `packages/item-bank/src/index.ts`
- `packages/item-bank/src/production.ts`
- `packages/item-bank/src/k2-choice-media.ts`
- `packages/item-bank/src/interactive-item-schema.ts`
- `packages/item-bank/src/__tests__/k2-choice-media.test.ts`
- `docs/curriculum/lj-ws3-discovery-design-handoff-fixes.md`
- `docs/redteam-learner-journeys-2026-11-28/handoffs/ws3-antigravity.md`

## Verification

- `pnpm --filter @aivo/item-bank exec tsc --noEmit`: PASS (0 errors)
- `pnpm --filter @aivo/item-bank test`: PASS (`103/103` tests across 11 files, including `k2-choice-media.test.ts`)
- Live TTS rendering / Playwright / Maestro: **not run** (owned by Claude Code & Codex WS3).

## Requests for Other Lanes

- **Devin (`wip/devin-lj-ws3`):** Map `variant.body.choiceMedia` onto `RenderChoice.{audioRef, imageRef, iconKey, altText}` in `assessment-svc`.
- **Codex (`wip/codex-lj-ws3`):** Follow `docs/curriculum/lj-ws3-discovery-design-handoff-fixes.md` (zero stars, sticky 390 px answer bar, K–2 choice speaker buttons).
