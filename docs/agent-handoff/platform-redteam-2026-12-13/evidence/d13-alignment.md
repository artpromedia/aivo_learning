# Alignment check: every functioning level, every grade, any generated lesson (D13)

**Numbering (2026-12-13).** This check was written on the lead's authoring branch as `evidence/d11-alignment.md`, where the direction was numbered D11 and the gaps G1 to G9. On the integration branch D11 is the adaptive exploratory learner experience and `d11-coverage.md` has its own gaps G1 to G8, so this file is D13 and its gaps are A1 to A9. Nothing else changed in the renaming.

**Status on the integration branch (2026-12-13).** A1 is fixed: Devin's DV1-1 (`8f680887`) removed the two level-keyed refusals. The findings below cite `main` at `8771b9f1`; the integration branch has moved since, so re-read the code before acting on a line number (shared rule 8). D11's acceptance gates apply to every item here.

On 2026-12-13 the owner gave Codex this direction: the design must work for learners at every functioning level and every grade, and must adapt to the lessons the Aivo models generate. This note checks whether the platform's functions and the other agents' instructions line up with it. Base: `main` at `8771b9f1`.

## What already lines up

1. **The server has the right model of a learner's needs.** The support profile (`packages/aivo-intelligence-contracts/src/learner-support.ts`) is turned into a `LearnerPresentation` by `presentationFor`, with ten dimensions and, by design, no subject, tutor or grade key (`LEARNER_PRESENTATION_KEYS`, line 521):
   - `choiceLoad`: 2, 3, 4 or 6 options at once (6 means no reduction); early communication stages set 2, 3 or 4
   - `readingLoad`: `none`, `symbols`, `short` or `grade`
   - `responseModes`: typing, speech, touch, switch, eye gaze, AAC, partner-assisted
   - `speechRequired`, `pacing` (standard or extended), `stimulation` (standard or low), `cviPresentation`, `captionsRequired`, `audioRequired`, `confirmBeforeSubmit`

   The access section adds `minTargetPx`, `oneHanded`, `scanDelayMs` and `dwellMs`. The legacy functioning level (STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL, PRE_SYMBOLIC) is read only for old rows (`packages/pedagogy/src/adaptive/support-presentation.ts`).
2. **Generation enforces two of the dimensions.** ai-svc caps a step's options at the learner's choice load and gates on it (`services/ai-svc/src/ai_svc/routes/generate.py:490-496`, `scaffold_enforcer.py:59-79`), and limits prompt length by reading load (`BASELINE_STEM_LIMITS`, `prompt_builder.py:223`).
3. **Generated lessons use a closed, renderable contract.** `packages/lesson-shell/src/generated-activity.ts` defines 11 versioned templates, each with the grade bands it is written for (`k5`, `6-8`, `9-12`), mapped onto 8 carriers (choose, guided, check-in, reflect, order, manipulate, draw, speak). Each carrier is drawn by one dispatcher per platform: `apps/web/src/components/learner/lesson-shell/StepActivity.tsx` and `apps/mobile/src/components/lessonShell.tsx`. Three access classes (`standard`, `reduced_choices`, `aac_first`) and per-template alternates replace a control the learner cannot use. A design built per carrier therefore fits every lesson the models generate.
4. **Grade registers exist in the tokens:** `prek2`, `g35`, `g68`, `g912`, with target floors of 72, 64, 48 and 44 px (`packages/design-tokens/src/register-tokens.test.ts`).
5. **Devin's handoff already targets the server side of several gaps:** the safety check that refuses lessons for low-verbal, non-verbal and pre-symbolic learners (DV1-1), presentation by need instead of lowered demand (DV2-3), carried support fields (DV2-4) and a pre-symbolic path (DV3-5).

## What does not line up

| # | Gap | Evidence | Effect on D13 |
| --- | --- | --- | --- |
| A1 | Lessons are refused for three of the five functioning levels | `services/responsible-ai-svc/src/services/profile-adherence-evaluator.ts:20-39` (SE-01) | No design can serve learners who receive no lesson |
| A2 | The screen is not told enough. Clients receive `RenderProfile` (`packages/lesson-shell/src/types.ts:800-850`: 16 switches plus `extraHints`, `supports`, `brainLine`), not the `LearnerPresentation`. Missing: response modes beyond switch scanning, eye-gaze dwell, `minTargetPx`, `oneHanded`, the reading-load level (only `simplifiedCopy` on or off), the choice-load number (only `reducedChoices` on or off), captions and audio required. CVI is folded into low stimulation and reduced motion | Web and mobile never read `choiceLoad` or `readingLoad`; `minTargetPx` appears in one web file and no mobile file; `oneHanded` in none | The design can specify every level, but the apps cannot apply it |
| A3 | The functioning-level type is defined six times | `packages/brand`, `tutor-sdk`, `aivo-intelligence-contracts`, `tutor-surface-protocol`, `level-transforms`, `stage-ui` | Drift between what the design, the generator and the clients assume |
| A4 | Three band systems disagree | Activity bands `k5`, `6-8`, `9-12` (no pre-K band; an unreadable grade falls to `k5`); token registers `prek2`, `g35`, `g68`, `g912`; V2 sets a 64 px floor for every learner | The same learner can get one band for content and another for presentation |
| A5 | Scanned versions of four carriers reach web only, and only some plans | In the v1 table (`ACTIVITY_CARRIER_CAPABILITIES`) order, manipulate, draw and speak have `scanReachable: false`. A newer path gives them scanned, non-pointer equivalents (`capabilityFor`, `packages/lesson-shell/src/generated-activity.ts:454-465`) when the client declares the `generated_actions` renderer capability (`packages/lesson-shell/src/support-wire.ts:44-48`; `services/learning-svc/src/routes/lesson-shell.ts:3088-3089`). The web app declares it (`apps/web/src/lib/lesson-shell/clientCapabilities.ts:34`) and renders the controls (`GeneratedAccessControls.tsx`, registered with the switch and dwell target). No file under `apps/mobile/src` mentions `generated_actions`, although mobile renders `accessibleEquivalent` when a plan carries it. The planner also sets the flag only for the `aac_first` access class or a guided ordering step (`generated-activity.ts:574-581`) | On phones and tablets, and for switch or eye-gaze learners outside `aac_first`, these steps still depend on the server choosing an alternate |
| A6 | Registers reach only part of the UI | `--register-*` tokens are used in the web stage kit and band activities only, not in the lesson shell or on mobile | Grade-appropriate sizing is inconsistent between surfaces |
| A7 | V2 does not cover the lower functioning levels or pre-K | No mention of pre-symbolic, non-verbal, choice load, reading load or pre-K in the V2 handoff's markdown, JSON and CSV files | Codex must design those states from scratch |
| A8 | No early-learning band or curriculum for generated activities | Pre-symbolic learners have no curriculum (SE-06); AAC symbols await a licence (D3) | The lowest functioning level has nothing to render yet |
| A9 | The other agents' handoffs did not tie their work to D13 | Before this update Codex's handoff never named the support profile, the presentation dimensions or the carrier contract; Antigravity's and the lead's barely did | Work could pass review while failing D13 |

## Design rules that follow

- Design for the presentation dimensions and the access settings, not the five labels. The five labels are combinations of them (for example, non-verbal usually means speech not required, AAC or switch response, and reduced choices).
- The register follows the learner's age or enrolled grade, so a 15-year-old working on early content still gets the teen register; the content level follows the placement. Target size is the larger of the register floor and the learner's `minTargetPx`.
- Design components per carrier and per Studio task, never a screen that depends on one lesson's wording. Test them with generated-content stress cases: the longest passage a grade 9-12 `find-the-evidence` step can carry, six options on a 390 px phone, two options at 72 px, missing media, right-to-left, and all ten locales.
- Every carrier has a state for each response mode, including switch scanning and eye gaze, or names the alternate the server swaps in.
- The Cloud Coach has a CVI form (one simple, high-contrast figure on a plain ground) and steps back when the screen is at its simplest (two choices, no reading).

## Where each gap is assigned

- A1: Devin DV1-1 (done, `8f680887`).
- A2, A3, A4 (contract side): Devin DV2-9.
- A2, A5, A6 (mobile and web input): Antigravity AG2-8. Whether switch and eye-gaze learners outside `aac_first` should get the scanned equivalents is a planner question for Devin DV2-9.
- A4 (design side), A7, Cloud Coach forms: Codex CX1-4 and item 14.
- A8: Devin DV3-5 and owner decision D3.
- A check that keeps it true: lead L2-6, a render matrix in CI.
