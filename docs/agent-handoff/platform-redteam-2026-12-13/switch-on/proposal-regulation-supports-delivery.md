# Proposal: delivering confirmed regulation supports (`first_then` and `visual_timer`) to web and mobile renderers (Gate B line B6.7)

From Antigravity (renderer, compatibility, and E2E verification half; Devin's service/catalogue/projection half noted explicitly below for co-sign), for the owner, 2026-12-16. Written against `integration/platform-redteam-2026-12-13` at `2ff256ca`. **Nothing here is built.** This adds fields to `RenderProfile` and updates `SUPPORT_CATALOG` / client capability readiness, so it requires the owner's approval of line **B6.7** first.

## What is broken

1. **Both regulation widgets stay hidden in every served session.** `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:1570` (`<LessonRegulationSupports>`) and `apps/mobile/src/screens/TutorStage.tsx:1313` (`<LessonRegulationSupportsNative>`) render the first-then strip and non-pressuring visual timer (commit `e72e80e4`), driven by `resolveRegulationSupports(source)` in `packages/learner-ui/src/regulationSupportsModel.ts`. Both pass the session's `renderProfile`, whose current producers send neither boolean regulation flags nor `first_then` / `visual_timer` tokens:
   - Upstream stores `"first_then"` and `"visual_timer"` in `LearnerSupportProfile.regulation.supports` (`services/assessment-svc/src/services/support-profile.ts:76-78`, `packages/aivo-intelligence-contracts/schemas/LearnerSupportProfile.schema.json:388-389,650,656`) and IEP/parent confirmations (`services/iep-svc/src/lib/accommodation-token-seed.ts:34-35`, migrations `0491`/`0495`).
   - `services/brain-svc/src/brain_svc/services/adaptation_profile.py:175-186` (`support_profile_accommodations`) and `packages/lesson-shell/src/adaptation.ts:121-131` read `profile.regulation.supports` and project only `"movement_breaks"`, dropping `"first_then"` and `"visual_timer"`.
   - `packages/pedagogy/src/adaptive/support-requirements.ts` (`SUPPORT_KEYS` / `SUPPORT_CATALOG`) has no entries for `"first_then"` or `"visual_timer"`. Devin's R2 fix (`b81c2e68`) keeps confirmed unmapped tokens in `unmappedRequired` on `none_on_file` contracts so the teaching contract is not dropped, but **does not add catalogue entries, does not deliver the widgets, and does not refuse sessions when a client cannot render them**.
   - `packages/lesson-shell/src/types.ts:800-851` (`renderProfileSchema`) and `services/learning-svc/src/services/support-delivery.ts` (`enforceRequiredRenderFlags`, `projectSessionSupportsForClient`) have no field for first-then or visual timer.
2. **Clinical lead's rule (D22 item 8, 2026-12-15):** *"a confirmed support is given or the session must be refused if that support cannot be provided."* Silently dropping `first_then` or `visual_timer` in served sessions violates that rule and holds the learner switches.

## One agreed field shape (resolving the earlier ambiguity)

Previous notes in `report-antigravity-wave2.md` mentioned both `regulationSupports?: string[]` and `firstThen?: boolean` / `visualTimer?: boolean`. **This proposal picks ONE shape:**

- Add two optional booleans to `renderProfileSchema` (`packages/lesson-shell/src/types.ts:800-851`):
  - `firstThen: z.boolean().optional()`
  - `visualTimer: z.boolean().optional()`
- **Why optional booleans (not a string array):**
  - Matches every recent accommodation flag on `renderProfileSchema`: `lowStimulation`, `dyslexiaFont`, `hapticsEnabled`, and `extraHints` (`packages/lesson-shell/src/types.ts:831-845`), where absent = not requested, `true` = on, `false` = explicitly declined.
  - Fits `SUPPORT_CATALOG[key].renderFlag` and `enforceRequiredRenderFlags` (`services/learning-svc/src/services/support-delivery.ts:167-200`) with zero special-case array merging.
  - Carries no raw accommodation tokens or clinical terms to the learner client (`packages/lesson-shell/src/support-wire.ts:5-10`).
  - Once approved, `regulationSupports?: string[]` in `RegulationSupportSource` (`packages/learner-ui/src/regulationSupportsModel.ts`) can be retired or kept strictly as an internal test-only alias; production renderers read `renderProfile.firstThen` and `renderProfile.visualTimer`.

## Proposed changes — split by lane

### Devin's half (services, catalogue, and readiness — for Devin to verify and co-sign)

1. **`packages/pedagogy/src/adaptive/support-requirements.ts` (`SUPPORT_KEYS`, `SUPPORT_CATALOG`):**
   - Register `first_then` (`renderFlag: "firstThen"`, channel `"presentation"`, learner-safe label `"First, then strip"`, required capability `"regulation_supports"` — or per-support capabilities `"first_then"` and `"visual_timer"` if Devin prefers finer granularity) and `visual_timer` (`renderFlag: "visualTimer"`, channel `"presentation"`, learner-safe label `"Visual timer"`, required capability `"regulation_supports"`).
   - Map synonyms (`"first_then"`, `"first-then"`, `"first then"`, `"first/then"`, `"first-then board"` → `first_then`; `"visual_timer"`, `"visual-timer"`, `"visual timer"`, `"time timer"`, `"countdown warnings"` → `visual_timer`), moving both tokens out of `unmappedRequired` for both approved plans and `none_on_file` confirmed IEP/parent supports.
2. **`services/brain-svc/src/brain_svc/services/adaptation_profile.py:175-186` and `packages/lesson-shell/src/adaptation.ts:121-181`:**
   - Project `"first_then"` and `"visual_timer"` from `profile.regulation.supports` alongside `"movement_breaks"`, map them to `renderProfile.firstThen` and `renderProfile.visualTimer`, and add learner-safe Made-for-you chips (`firstThen: "First, then"`, `visualTimer: "Visual timer"`) to `SUPPORT_CHIP`.
3. **`packages/lesson-shell/src/types.ts:800-851` (`renderProfileSchema`) and `packages/lesson-shell/src/support-wire.ts:48`:**
   - Add `firstThen: z.boolean().optional()` and `visualTimer: z.boolean().optional()` to `renderProfileSchema`.
   - Add `"regulation_supports"` to `CLIENT_CAPABILITIES` (or `CLIENT_RENDERER_CAPABILITIES`, whichever Devin's support-readiness engine evaluates for refusal) so `services/learning-svc/src/services/support-delivery.ts` enforces delivery vs refusal identically to `switch_access` / `read_aloud`.
4. **`services/learning-svc/src/services/support-delivery.ts`:**
   - When `first_then` or `visual_timer` is `required` (confirmed by IEP or parent) and the client declares `regulation_supports: true`, set `renderProfile.firstThen = true` / `renderProfile.visualTimer = true` and serve the session.
   - When `first_then` or `visual_timer` is `required` and the client does **not** declare `regulation_supports: true` (e.g., an older mobile binary), evaluate readiness as `unavailable` and refuse the session with `support_unavailable` (honest update/support notice), satisfying the clinical lead's rule.

### Antigravity's half (web and mobile renderers, compatibility, and tests)

1. **Which renderers read the fields:**
   - **Web:** `apps/web/src/components/learner/lesson-shell/LessonShellClient.tsx:1570` passes `source={rp}` into `<LessonRegulationSupports>` (`packages/learner-ui/src/RegulationSupports.tsx`), which calls `resolveRegulationSupports(source)` (`packages/learner-ui/src/regulationSupportsModel.ts:63-92`). That function already activates `showFirstThen` on `source.firstThen === true` and `showVisualTimer` on `source.visualTimer === true`, and honours explicit `false` opt-out.
   - **Mobile:** `apps/mobile/src/screens/TutorStage.tsx:1313` passes `source={session.renderProfile}` into `<LessonRegulationSupportsNative>` (`apps/mobile/src/components/RegulationSupportsNative.tsx`), using the exact same `resolveRegulationSupports` model.
   - **Client capability declaration:** Web (`apps/web/src/lib/lesson-shell/useLessonSession.ts`) and mobile (`apps/mobile/src/hooks/useLessonSession.ts` / `prepareLesson` request builder) declare `regulation_supports: true` in `clientCapabilities` on prepare/reconcile once B6.7 is approved and built.
2. **What an older app version does when it meets the fields:**
   - **Wire parsing safety:** `renderProfileSchema` in older mobile builds (pre-`e72e80e4`) is a non-strict Zod object schema (`z.object({...})`), and mobile JSON deserialization ignores unknown object properties — so an older binary will **not crash** if it receives `firstThen` or `visualTimer`.
   - **Silent-drop hazard without capability gating:** An older binary pre-`e72e80e4` does **not** mount `<LessonRegulationSupportsNative>`, so if the server blindly served a session with `firstThen: true` or `visualTimer: true` to an older app, the learner would receive the lesson **without** their confirmed regulation support — violating the clinical lead's rule.
   - **Compatibility guarantee:** Because older binaries do not send `regulation_supports: true` in `clientCapabilities`:
     - Learners **without** a confirmed `first_then` or `visual_timer` continue to run on older builds with zero disruption.
     - Learners **with** a confirmed `first_then` or `visual_timer` on an older binary receive `support_unavailable` instead of a silently unaccommodated lesson, prompting them (or their adult) to update the app or use web.
     - Builds containing `e72e80e4`+ plus the capability declaration receive `firstThen: true` / `visualTimer: true` and render both widgets visibly.
   - **Native config impact:** None. No `app.json`, `eas.json`, or native module change is needed.

## Verification plan (end-to-end from served session to visible widget)

Every test is written failing-first before implementation:

1. **Producer + contract tests (Devin):**
   - `packages/pedagogy`: confirmed `first_then` and `visual_timer` resolve via `SUPPORT_CATALOG` (no longer in `unmappedRequired`) for both approved plans and `none_on_file` learners.
   - `services/brain-svc` & `packages/lesson-shell`: `support_profile_accommodations` and `adaptation.ts` project `first_then` and `visual_timer` into `renderProfile.firstThen` and `renderProfile.visualTimer`; learner with neither gets both absent/`undefined`.
   - `services/learning-svc`: `prepare` with `clientCapabilities: { regulation_supports: true }` serves `renderProfile.firstThen === true` / `renderProfile.visualTimer === true`; `prepare` with `regulation_supports` omitted (older client) refuses with `support_unavailable` when either support is required.
2. **Served-session-to-renderer tests (Antigravity):**
   - **Web (`apps/web`):** Integration test constructing a real `PrepareLessonResponse` through `packages/lesson-shell` (`adaptation.ts` + `renderProfileSchema.parse(...)`) with a learner whose profile requests `first_then` and `visual_timer`, feeding that exact response into `<LessonShellClient>` and asserting both `[data-testid="lesson-first-then-strip"]` and `[data-testid="lesson-visual-timer"]` render visibly with live stage labels and non-pressuring elapsed readout — and stay absent (`null`) when both flags are omitted or `false`.
   - **Mobile (`apps/mobile`):** RNTL test feeding the same parsed `PrepareLessonResponse` (`renderProfile.firstThen: true, visualTimer: true`) through `useLessonSession` / `TutorStage` and asserting `lesson-first-then-strip` and `lesson-visual-timer` render visibly, stay absent when omitted/`false`, and respect pause on break.

## Cost and risk

- **Zero DB migrations, zero new routes, zero native binary changes.**
- **Risk of refusing older mobile installs** for learners with confirmed `first_then` / `visual_timer`: intentional and required by the clinical lead's rule; mitigated by shipping the mobile capability declaration in the D19 store release (and OTA update for fingerprint-compatible builds) before turning learner switches on in production.
- **No learner-facing clinical exposure:** only booleans (`firstThen`, `visualTimer`) and plain learner labels travel on the wire.

## The line to approve (Gate B6.7)

Register `first_then` and `visual_timer` in `SUPPORT_CATALOG`, project them in `brain-svc` and `@aivo/lesson-shell`, add optional booleans `firstThen` and `visualTimer` to `renderProfileSchema` plus client capability gating (`regulation_supports`) in `learning-svc`, and wire web + mobile capability declarations and served-session-to-renderer tests. Built by Devin (catalogue, `brain-svc`, `lesson-shell`, `learning-svc`) and Antigravity (web/mobile capability declaration and session-to-renderer tests) on the integration branch.
