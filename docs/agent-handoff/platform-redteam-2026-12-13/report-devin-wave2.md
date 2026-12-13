# Wave 2 report: Devin lane

Date: 2026-12-13
Branch: `integration/platform-redteam-2026-12-13`

Order (lead, 2026-12-13): lesson explainer length, then D11-R6 and D11-R7, then DV2-9 (proposal first). DV2-7, DV2-8 and the band proposal stay written proposals; Gate B is closed.

## 1. Lesson explainer length (`15e8841ef`)

**Failure.** Staging logged `lesson_explainer.compose_failed reason=schema_invalid`: the composer put a lesson string longer than 220 characters into one narration cue (`explainerCueSchema.text` max 220), so the lesson was served without its preview.

**Fix, at the composer. The cap is unchanged** (220 for cue text, 400 for accessibility descriptions); `EXPLAINER_COMPOSER_VERSION` and `expanded.ts` are unchanged.

- Narration longer than 220 characters is split into cues at sentence ends, then at commas and semicolons, then at word boundaries. Nothing is cut mid-word, truncated or dropped: the cues joined with single spaces reproduce the whitespace-normalised text. Text of 220 characters or fewer is one cue, as before.
- A scene with more than six cues continues as `<id>-2`, `<id>-3`, … with the same kind, label, visual, motion level, description and fact refs; `narratedStepId` stays on the first part, so C03 practice classification is unchanged.
- Accessibility descriptions built from lesson text keep whole sentences up to 400 characters (a single over-long first sentence ends at the last whole word, with `…`).
- `schema_invalid` now names the first failing path (for example `scenes.3.cues.0.text`), never the value.
- Optional-cue trimming still indexes the draft texts, before splitting.

**Tests.** `@aivo/lesson-media`: 79 passed (9 files), typecheck and build pass. learning-svc explainer tests: 48 passed, 0 failed, 117 skipped (DB-backed; no `DATABASE_URL` here). The long-field fixture measures 288 (teach prompt), 222 (by-end), 235 (worked prompt), 249 (feedback) and 245 (first hint) characters and composes in 106.74 s.

**Not covered.** A lesson whose split narration needs more than ten scenes still fails the schema (`scenes` max 10); none of the fixtures reach it. The expanded explainer (`expanded.ts` `clauses`) still slices clauses at 200 characters; it was out of scope and is unchanged.

## 2. D11-R6 and D11-R7

In progress; this section is filled in when they land.

## 3. DV2-9: proposed change to `packages/lesson-shell/src/types.ts` (awaiting the lead's agreement; not applied)

**Why.** `evidence/d13-alignment.md` A2 and A4: the clients get `RenderProfile` on-off switches, not the presentation the server computes (`presentationFor` in `packages/aivo-intelligence-contracts/src/learner-support.ts`). The choice-load number, reading-load level, access sizes and timings and the age register never reach the screen.

**The change: additive only.** One new optional field on `PrepareLessonResponse`. Nothing existing is renamed, removed or re-typed. `lesson-shell` already depends on `@aivo/aivo-intelligence-contracts`, so no new dependency is needed.

```ts
import {
  ACCESS_INPUTS, CHOICE_LOADS, READING_LOADS, SUPPORT_RESPONSE_MODES,
} from "@aivo/aivo-intelligence-contracts";

/** Age register for presentation (type scale, density, imagery). From enrolled grade or age, never from placement. */
export const PRESENTATION_REGISTERS = ["prek2", "g35", "g68", "g912"] as const;
export type PresentationRegister = (typeof PRESENTATION_REGISTERS)[number];

/**
 * DV2-9 (D13): the learner's presentation as the server computes it with
 * `presentationFor`, plus the access fields the screen needs. Additive:
 * `RenderProfile` stays and old clients ignore this field.
 */
export const clientPresentationSchema = z.object({
  version: z.literal(1),
  choiceLoad: z.union(CHOICE_LOADS.map((n) => z.literal(n)) as [z.ZodLiteral<2>, z.ZodLiteral<3>, z.ZodLiteral<4>, z.ZodLiteral<6>]),
  readingLoad: z.enum(READING_LOADS),
  responseModes: z.array(z.enum(SUPPORT_RESPONSE_MODES)).min(1),
  speechRequired: z.boolean(),
  pacing: z.enum(["standard", "extended"]),
  stimulation: z.enum(["standard", "low"]),
  cviPresentation: z.boolean(),
  captionsRequired: z.boolean(),
  audioRequired: z.boolean(),
  confirmBeforeSubmit: z.boolean(),
  access: z.object({
    primaryInput: z.enum(ACCESS_INPUTS),
    minTargetPx: z.number().int().positive().nullable(),
    oneHanded: z.boolean(),
    scanDelayMs: z.number().int().positive().nullable(),
    dwellMs: z.number().int().positive().nullable(),
  }).strict(),
  /** Null when neither an enrolled grade nor a date of birth is readable; the client keeps its current default. */
  register: z.enum(PRESENTATION_REGISTERS).nullable(),
}).strict();
export type ClientPresentation = z.infer<typeof clientPresentationSchema>;

export interface PrepareLessonResponse {
  // …existing fields unchanged…
  /** DV2-9: absent from servers that predate it; clients fall back to `renderProfile`. */
  presentation?: ClientPresentation;
}
```

**How the server fills it (learning-svc, not in this file).**

- **Presentation fields:** `presentationFor(supportProfile, subject, adultChoices)` for the lesson's subject, using the support profile prepare already reads (`readStoredSupportProfile`).
- **`access`:** copied from `profile.access` (`primary`, `minTargetPx`, `oneHanded`, `scanDelayMs`, `dwellMs`).
- **No valid support profile:** the field is omitted. It is never filled with defaults.
- **`register`:** from the enrolled grade, using the `activityGradeNumber` rules:

  | Enrolled grade | Register |
  | --- | --- |
  | PK–2 | `prek2` |
  | 3–5 | `g35` |
  | 6–8 | `g68` |
  | 9–12 | `g912` |

  When the grade is unreadable, age on the serve date is used instead:

  | Age | Register |
  | --- | --- |
  | 7 or under | `prek2` |
  | 8–10 | `g35` |
  | 11–13 | `g68` |
  | 14 or over | `g912` |

  When neither is readable, `register` is `null`. It is never derived from placement, reading load or choice load, so a 15-year-old on early content gets `g912`.
- **Today:** `today-resume` is typed in learning-svc, not in this file. It would carry the same `ClientPresentation` type, imported from `@aivo/lesson-shell`.

**`RenderProfile` compatibility.** `renderProfileSchema` and its derivation (`standardRenderProfile` plus `enforceRequiredRenderFlags`) are not changed by this proposal, so old clients behave exactly as today.

- A consistency test asserts that the overlapping fields agree for every fixture profile, for example `reducedChoices` ⇔ `choiceLoad < 6` and `switchScan` ⇔ a switch primary input.
- If a fixture disagrees today, I report it rather than change the derivation, because changing what old clients see is out of scope.

**Tests.** One projection per fixture profile, each asserting every field and the register:

- standard;
- switch;
- eye gaze;
- AAC;
- pre-symbolic;
- low vision with CVI;
- a 15-year-old on early content.

Other tests:

- **Contract:** a schema round-trip, plus a test that a `PrepareLessonResponse` without `presentation` still parses.
- **Privacy:** `presentation` holds no diagnosis label, category or free text.

**Out of scope for this change.** The other DV2-9 bullets are separate:

- scanned equivalents beyond `aac_first`;
- the single functioning-level type;
- client adoption of the field (Codex and Antigravity).

I will not edit `types.ts` until the lead agrees.
