# Gate B Proposal (B6.7): Regulation Supports Delivery (`visual_timer` and `first_then`)

**Status:** Approved by the owner and built by the lead (17 Dec 2026), branch `claude/b67-regulation-supports`, both halves. Joint proposal by Devin & Antigravity.

**As built, where it differs from or adds to the text below:**
- `first_then` moved up beside `visual_timer` in the contract's `SUPPORT_TOKENS` so pedagogy's keys stay a prefix of it. Order only.
- For these two supports only, an undeclared capability counts as missing (`undeclaredCapabilityIsMissing`). Every other support still records an undeclared capability without blocking.
- No adult-provided equivalent: an adult attestation does not stand in, as the proposal names none. Recovery actions are `retry` and `save_and_exit`.
- The refusal is the existing `support_unavailable` state. An app built before this change shows the copy it already ships ("A tool that helps you learn ... isn't working here right now ... A grown-up can help, then try again"). It cannot show new "update the app" wording, because that copy would have to be in the old build.
- Rollout safety: a new client that meets a learning-svc built before this change drops only `first_then` and `visual_timer`, once, when that service rejects them by name, on prepare and on reconcile. That service has no such supports, so it cannot have required them.
**Authors:** Devin (catalogue, `brain-svc`, `lesson-shell`, `learning-svc`) & Antigravity (web/mobile renderers, client capability declaration, older-app compatibility, and served-session-to-widget tests)
**Date:** 2026-12-16
**Related:** Close-out **A3** point 2 (`closeout/prompt-devin.md`), Close-out **G1** (`closeout/prompt-antigravity.md`), Owner Gate **B6.7** (`switch-on/owner-gates.md`), R2 / D22 clinical lead rule (required confirmed supports must be delivered or the session must be refused with a clear adult-facing explanation)

---

## 1. Problem

`visual_timer` and `first_then` are stored by upstream IEP and assessment producers (`services/assessment-svc/src/services/support-profile.ts:76-78`, `services/iep-svc/src/lib/accommodation-token-seed.ts:34-35`, migrations `0491` / `0495`, `LearnerSupportProfile.schema.json:388-389,650,656`), and both web (`packages/learner-ui/src/RegulationSupports.tsx`, `LessonShellClient.tsx:1571`) and mobile (`apps/mobile/src/components/RegulationSupportsNative.tsx`, `TutorStage.tsx:1314`) already have widgets to render them.

However, four middle layers drop them today:
1. `packages/pedagogy/src/adaptive/support-requirements.ts` (`SUPPORT_KEYS` / `SUPPORT_CATALOG`) has no entries for `visual_timer` or `first_then`, so confirmed supports land in `supports.unmappedRequired` instead of `supports.required` (commit `b81c2e68` preserved them in `unmappedRequired` on `none_on_file` contracts so contracts are not dropped, but does not register them in the catalogue or deliver widgets).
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
- Carries no raw accommodation tokens or clinical terms to the learner client (`packages/lesson-shell/src/support-wire.ts:5-10`); only learner-safe booleans travel on the wire.
- Both `packages/learner-ui/src/regulationSupportsModel.ts:19-22` (`source.firstThen === true`, `source.visualTimer === true`) and `LessonShellClient.tsx:1571` / `TutorStage.tsx:1314` already read these exact two boolean properties.

### 2.4 Delivery Enforcement (`services/learning-svc/src/services/support-delivery.ts`)
- When `first_then` or `visual_timer` is a confirmed required support (`iep` / `parent`) and `clientCapabilities` advertises `first_then: true` / `visual_timer: true`, `support-delivery.ts` sets `renderProfile.firstThen = true` / `renderProfile.visualTimer = true` and serves the session.
- When `first_then` or `visual_timer` is a confirmed required support (`iep` / `parent`) and `clientCapabilities` omits the corresponding capability (older app), `support-delivery.ts` **refuses the session** (`support_undeliverable`) with a clear adult-facing explanation telling the adult to update the app or open on web — never silently omitting a required support.

### 2.5 Client Renderers, Capability Declarations, and Older-App Compatibility (Antigravity's half)
- **Web renderer:** `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:1570-1571` passes `source={rp}` directly into `<LessonRegulationSupports>` (`packages/learner-ui/src/RegulationSupports.tsx`), which calls `resolveRegulationSupports(source)` (`packages/learner-ui/src/regulationSupportsModel.ts:63-92`). That function already sets `showFirstThen` on `source.firstThen === true` and `showVisualTimer` on `source.visualTimer === true`, honours explicit `false` opt-out, and renders nothing when absent. Web's prepare/reconcile client (`clientCapabilities.ts` / `useLessonSession.ts`) advertises `first_then: true, visual_timer: true`.
- **Mobile renderer:** `apps/mobile/src/screens/TutorStage.tsx:1313-1314` passes `source={session.renderProfile}` into `<LessonRegulationSupportsNative>` (`apps/mobile/src/components/RegulationSupportsNative.tsx`), using the exact same `resolveRegulationSupports` model. Mobile's prepare/reconcile client advertises `first_then: true, visual_timer: true`.
- **What an older app version does when it meets the fields:**
  - **Wire parsing safety:** `renderProfileSchema` in older mobile builds (pre-`e72e80e4`) is a non-strict Zod object schema (`z.object({...})`), and mobile JSON deserialization ignores unknown object properties — so an older binary will **not crash** or fail schema parsing if it encounters `firstThen` or `visualTimer` on an optional/preference-only profile.
  - **Silent-drop prevention (clinical lead rule):** Older binaries (pre-`e72e80e4`) do **not** mount `<LessonRegulationSupportsNative>` and do **not** advertise `first_then: true` or `visual_timer: true` in `clientCapabilities`. Because `support-delivery.ts` gates required confirmed supports on those capability flags:
    - Learners **without** a confirmed `first_then` or `visual_timer` continue to run on older builds with zero disruption.
    - Learners **with** a confirmed `first_then` or `visual_timer` on an older binary receive `support_undeliverable` instead of a silently unaccommodated lesson, directing the adult to update the app or use web.
    - Updated builds (containing `e72e80e4`+ and the capability declarations) receive `firstThen: true` / `visualTimer: true` and visibly render both widgets.
- **Native configuration & release impact:** None. Zero `app.json`, `eas.json`, Podfile, Gradle, or native module changes are required; the mobile capability declaration can ship in the D19 store release (and via OTA update for fingerprint-compatible installs). Zero DB migrations and zero new routes.

---

## 3. End-to-End Test Plan (Served Session → Renderer)

Every test is written failing-first before implementation:

### 3.1 Service, Catalogue, and Projection Tests (Devin)
1. **Catalogue & teaching contract (`packages/pedagogy` + `packages/aivo-intelligence-contracts` + `services/ai-svc`):** Confirm `visual_timer` and `first_then` land in `supports.required` (with `unmappedRequired: []`) for both `approved` and `none_on_file` contracts; regenerate `teaching-contract.cases.json`.
2. **Projection parity (`services/brain-svc` + `packages/lesson-shell`):** Fixture with `regulation.supports: ["first_then", "visual_timer"]` produces identical accommodation tokens in Python and TS and sets `renderProfile.firstThen === true` and `renderProfile.visualTimer === true`; learner with neither gets both omitted/`undefined`.
3. **Delivery enforcement (`services/learning-svc`):** `POST /api/lessons/prepare` refuses with `support_undeliverable` when a learner has confirmed `first_then`/`visual_timer` and `clientCapabilities` omits them (older app simulation), and succeeds with `renderProfile.firstThen: true, renderProfile.visualTimer: true` when advertised.

### 3.2 Served-Session-to-Widget Renderer Tests (Antigravity)
4. **Web integration (`apps/web`):** Construct a real `PrepareLessonResponse` through `packages/lesson-shell` (`adaptation.ts` + `renderProfileSchema.parse(...)`) for a learner whose support profile requests `first_then` and `visual_timer`, feed that exact served response into `<LessonShellClient>`, and assert both `[data-testid="lesson-first-then-strip"]` and `[data-testid="lesson-visual-timer"]` render visibly with live stage labels and non-pressuring elapsed readout — and stay absent (`null`) when both flags are omitted or explicitly `false`.
5. **Mobile integration (`apps/mobile`):** RNTL test feeding the same parsed `PrepareLessonResponse` (`renderProfile.firstThen: true, visualTimer: true`) through `useLessonSession` / `TutorStage` and asserting `lesson-first-then-strip` and `lesson-visual-timer` render visibly, stay absent when omitted/`false`, and pause cleanly on break.
