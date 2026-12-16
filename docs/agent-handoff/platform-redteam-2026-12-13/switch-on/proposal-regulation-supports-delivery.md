# Gate B Proposal (B6.7): Regulation Supports Delivery (`visual_timer` and `first_then`)

**Status:** Proposed (not built; awaiting owner Gate B approval; aligned with Antigravity's `report-antigravity-wave2.md` §8.1)
**Authors:** Devin & Antigravity
**Date:** 2026-12-16
**Related:** Close-out **A3** point 2 (`closeout/prompt-devin.md`), Owner Gate **B6.7** (`switch-on/owner-gates.md`), R2 clinical lead rule (required confirmed supports must be delivered or the session must be refused with a clear adult-facing explanation)

---

## 1. Problem

`visual_timer` and `first_then` are stored by upstream IEP and assessment producers (`services/assessment-svc/src/services/support-profile.ts:76-78`, `services/iep-svc/src/lib/accommodation-token-seed.ts:34-35`, migrations `0491` / `0495`, `LearnerSupportProfile.schema.json:388-389,650,656`), and both web (`packages/learner-ui/src/RegulationSupports.tsx`, `LessonShellClient.tsx:1571`) and mobile (`apps/mobile/src/components/RegulationSupportsNative.tsx`, `TutorStage.tsx:1314`) already have widgets to render them.

However, four middle layers drop them today:
1. `packages/pedagogy/src/adaptive/support-requirements.ts` (`SUPPORT_KEYS` / `SUPPORT_CATALOG`) has no entries for `visual_timer` or `first_then`, so confirmed supports land in `supports.unmappedRequired` instead of `supports.required`.
2. `services/brain-svc/src/brain_svc/services/adaptation_profile.py:175-186` (`support_profile_accommodations`) reads `profile.regulation.supports` and projects only `movement_breaks`.
3. `packages/lesson-shell/src/adaptation.ts:121-131` (`supportProfileAccommodations`) likewise projects only `movement_breaks`.
4. `packages/lesson-shell/src/types.ts:800-851` (`renderProfileSchema`) and `services/learning-svc/src/services/support-delivery.ts` emit no regulation-support flags and enforce no delivery refusal when a client cannot render them.

---

## 2. Agreed Single Design (Resolves the Two-Shape Split)

### 2.1 Support Catalogue Entries (`packages/pedagogy/src/adaptive/support-requirements.ts`)
Add two canonical entries to `SUPPORT_KEYS` and `SUPPORT_CATALOG`:
- **`first_then`**:
  - Synonyms: `"first_then"`, `"first-then"`, `"first then"`, `"first/then"`, `"firstthen"`, `"first-then board"`, `"first-then strip"` (matching `packages/learner-ui/src/regulationSupportsModel.ts:32-43`).
  - `renderFlag: "firstThen"`.
  - `deliveryCapability: "first_then"` (required client capability when authority is confirmed `iep` or `parent`).
  - `compatibleModes`: not a response-mode restriction (does not constrain `responseModes`).
- **`visual_timer`**:
  - Synonyms: `"visual_timer"`, `"visual-timer"`, `"visual timer"`, `"visualtimer"`, `"time timer"`, `"a visual timer"` (matching `regulationSupportsModel.ts:45-52`).
  - `renderFlag: "visualTimer"`.
  - `deliveryCapability: "visual_timer"` (required client capability when authority is confirmed `iep` or `parent`).
  - `compatibleModes`: not a response-mode restriction (non-pressuring visual countdown only; never fails or locks a step on expiry).

With both tokens in `SUPPORT_CATALOG`, confirmed `first_then` and `visual_timer` move out of `supports.unmappedRequired` and into `supports.required` on both `approved` and `none_on_file` teaching contracts.

### 2.2 Profile Projection Parity (`adaptation_profile.py` & `adaptation.ts`)
- `services/brain-svc/src/brain_svc/services/adaptation_profile.py:175-186` (`support_profile_accommodations`):
  - Add `("first_then", "first_then" in regulation)` and `("visual_timer", "visual_timer" in regulation)`.
- `packages/lesson-shell/src/adaptation.ts:121-131` (`supportProfileAccommodations`):
  - Add `["first_then", regulation.includes("first_then")]` and `["visual_timer", regulation.includes("visual_timer")]`.
  - `renderFlagForToken` automatically resolves `"first_then" → "firstThen"` and `"visual_timer" → "visualTimer"` via the shared `@aivo/pedagogy` catalogue.

### 2.3 One Agreed Field Shape on `RenderProfile` (`packages/lesson-shell/src/types.ts:800-851`)
**Use optional booleans only — matching `lowStimulation`, `dyslexiaFont`, `hapticsEnabled`, and `extraHints`:**
```ts
firstThen: z.boolean().optional(),
visualTimer: z.boolean().optional(),
```
- **Do not** add a second parallel `regulationSupports: string[]` field on `RenderProfile` (eliminates the two-shape split).
- Both `packages/learner-ui/src/regulationSupportsModel.ts:19-22` (`source.firstThen === true`, `source.visualTimer === true`) and `LessonShellClient.tsx:1571` / `TutorStage.tsx:1314` already read these exact two boolean properties.

### 2.4 Delivery Enforcement & Older-App Behavior (`services/learning-svc/src/services/support-delivery.ts`)
- **Which clients read the fields:**
  - Web: `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:1571` (`LessonRegulationSupports`) and `clientCapabilities.ts` (advertises `first_then: true, visual_timer: true`).
  - Mobile: `apps/mobile/src/screens/TutorStage.tsx:1314` (`RegulationSupportsNative`) and mobile `clientCapabilities` (advertises `first_then: true, visual_timer: true`).
- **What an older app does with it:**
  - **When `first_then` or `visual_timer` is a confirmed required support (`iep` / `parent`):** an older app does not advertise `first_then` / `visual_timer` in `clientCapabilities`. Per the clinical lead's rule, `support-delivery.ts` **refuses the session** (`support_undeliverable`) with a clear adult-facing message telling the adult to update the app or open on web — never silently omitting a required support.
  - **When `first_then` or `visual_timer` is optional / preference-only:** older apps safely ignore unknown optional JSON booleans (`firstThen`, `visualTimer`) with zero crash or schema failure; `renderProfileSchema` keeps both fields `.optional()` so persisted profiles without them still parse.

---

## 3. End-to-End Test Plan (Served Session → Renderer)

1. **Catalogue & teaching contract (`packages/pedagogy` + `packages/aivo-intelligence-contracts` + `services/ai-svc`):** Confirm `visual_timer` and `first_then` land in `supports.required` (with `unmappedRequired: []`) for both `approved` and `none_on_file` contracts; regenerate `teaching-contract.cases.json`.
2. **Projection parity (`services/brain-svc` + `packages/lesson-shell`):** Fixture with `regulation.supports: ["first_then", "visual_timer"]` produces identical accommodation tokens in Python and TS and sets `renderProfile.firstThen === true` and `renderProfile.visualTimer === true`.
3. **Delivery enforcement (`services/learning-svc`):** `POST /api/lessons/prepare` refuses with `support_undeliverable` when a learner has confirmed `first_then`/`visual_timer` and `clientCapabilities` omits them (older app simulation), and succeeds with `renderProfile.firstThen: true, renderProfile.visualTimer: true` when advertised.
4. **Web & mobile renderers (`apps/web` + `apps/mobile`):** Served `PrepareLessonResponse.renderProfile` containing `{ firstThen: true, visualTimer: true }` renders both the first-then strip and the non-pressuring visual timer in `LessonShellClient` and `TutorStage` without any extra prop wiring.
