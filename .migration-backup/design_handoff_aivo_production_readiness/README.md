# Handoff: AIVO Production Readiness — Design Pack D00–D08

## Overview
Nine design packages repairing the user-facing findings from the 2026-09-15 AIVO production-readiness audit (repo `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`, reviewed commit `f5f0ec0bfba2ea903fde3e5e00a40fd433883c89`). Each package is a self-describing design canvas: state-complete screens, audit-finding annotations (F01–F15), a typed view-model contract, and acceptance criteria that map 1:1 to the audit's Claude Code work packages (CC-00–CC-16).

## About the Design Files
The `.dc.html` files are **design references created in HTML** — open any of them directly in a browser (keep `support.js`, `_ds/` and `uploads/` beside them). They are prototypes showing intended look, states and behavior — **not production code to copy**. The task is to recreate these designs inside the existing codebase: Next.js app-router pages in `apps/web`, React Native screens in `apps/mobile`, using the established component kits (`@aivo/learner-ui`, `apps/web/src/components/home`, `components/states`, Tailwind tokens). Do not introduce a parallel styling system.

## Fidelity
**High-fidelity.** Colors, type, spacing, radii and copy are final intent, drawn from the AIVO Learning Design System (`_ds/…/colors_and_type.css`) and the shipped components. Recreate pixel-perfectly using the codebase's Tailwind tokens (`text-ink`, `bg-card`, `border-default`, `rounded-pill`, `font-heading`, etc.) rather than raw hex where a token exists.

## Observed vs proposed — read this first
Every canvas distinguishes:
- **Observed** — behavior verified in the shipped source (cited inline, e.g. "TeamView's revoke fires an English `window.confirm` today"). Preserve what works; replace only what's named.
- **Proposed** — the design's target behavior. Where a design shows data no read supplies yet, the annotation names the gap (teacher review queue G3a, class schedule G5c; therapist G2c/G3d–G3g/G5d; caregiver observation feed G2d). Those reads must be **created** (CC-04/05/06), never faked client-side. Unknown values render as unknown — never 0, 0%, "on_track", or "all caught up".

## Packages
| File | Repairs | Pairs with | Key repo files |
|---|---|---|---|
| D00 Interface State Matrix | inventory + 10-state vocabulary + shared components | CC-00 / CC-14 | all `page.tsx` trees (counts reconciled at `f5f0ec0b`: 324 web / 56 platform-admin / 14 help / 85 mobile) |
| D01 Parent Account Journeys | F13, F01/F02 UI, F04 UI | CC-03 / CC-07 / CC-10 | `components/parent/views/TeamView.tsx`, `app/onboarding/*`, `app/parent/privacy/*`, `app/parent/billing/*` |
| D02 Learner Today | F11 | CC-08 / CC-12 | `components/learner/today/{TodayGate,TodayScreen,TodayPlanCard}.tsx`, `LearnerHomeV2.tsx` |
| D03 Teacher Workspace | F08, F09 | CC-05 / CC-06 | `components/teacher/TeacherHomeV2.tsx`, `mobile/src/screens/TeacherHome.tsx`, `services/family-svc/src/routes/teacher.ts` |
| D04 Therapist Workspace | F05, F06, F08 | CC-04 / CC-05 / CC-06 | `components/therapist/TherapistHomeV2.tsx`, `TherapistNotes.tsx`, `services/family-svc/src/routes/therapist.ts` |
| D05 Caregiver Messaging | F07, F08, F10 | CC-05 / CC-07 | `components/caregiver/CaregiverHomeV2.tsx`, `mobile/src/screens/CaregiverHome.tsx`, `lib/api/useResult.ts` |
| D06 IEP Review | F12 | CC-09 | `components/iep-canonical/RecommendationReview.tsx` (`@aivo/iep-contracts` IepPatch) |
| D07 Admin Operations | scale/scope/bulk-job patterns | CC-06 / CC-10 / CC-15 | `app/admin/district/*`, `app/admin/school/*`, `platform-admin/src/app/platform/*` |
| D08 Focus Devices Trust | F15 | CC-13 / CC-14 / CC-03 | `mobile/src/screens/FocusDeviceSetup.tsx`, `app/parent/focus/`, `docs/release/focus-*.json` |

## Implementation order (audit wave plan)
Wave 0: D00 → CC-00. Wave 1 (backend blockers, no design needed): CC-01/02/03. Wave 2: D03/D04/D05 → CC-04/05/06/07. Wave 3: D01/D02/D06/D07 → CC-08/09/10. Wave 4+: D08 → CC-13/14. Do not build a polished progress chart over fixed zeros, a message composer over first-thread selection, or a deletion-success screen over incomplete fan-out — data contracts land first.

## Typed contracts
Each canvas's dark panel is the view-model contract for its CC package: `TherapySessionVM` / `GoalMeasurementVM` / `SessionNote` / `TaskFeedItem` (D04), `TeacherTaskVM` / `RosterRowVM` / `RosterPage` (D03), `MessageIntent` / `SendState` / `CaregiverHomeVM` (D05), `LearnerPresentation` / `TodayPlanVM` / `TaskVM` (D02), `ProposedChangeVM` / `ReviewSession` (D06), `AdminScope` / `KpiCardVM` / `BulkJobVM` / `PrivilegedAction` (D07), `FocusCapability` / `FocusSession` (D08). Conventions: `null` = unknown (never 0); idempotency keys on every mutation; server-issued outcomes; cache keys include tenant/learner/role/grant context.

## Interactions & behavior (cross-cutting)
- Ten canonical states per route family (D00): loading, confirmed-empty, partial, stale, retryable error, permission-denied (dashed, non-enumerating), pending, offline/reconnect, server-confirmed success, unknown value.
- Drafts are keyed by sessionId+learnerId and never follow a learner switch; guards are dialogs, not silent transfers.
- Destinations (messages) are named before and after send; retries are idempotent.
- Focus visible with 3px ring + 2px offset (`focus-visible:ring-[3px] ring-offset-2`); hover lift `-translate-y-0.5`, `motion-reduce:transform-none`.
- Learner surfaces: hit targets scale 44→96px by support level; motion budget 8→0; no streaks or shame language; "preparing" cards render no CTA.

## Design Tokens
- Primary violet `#7C3AED` (gradient CTAs `#7C3AED → #9333EA`, dark `#5B21B6`); secondary cyan `#06B6D4`; accent amber `#F59E0B`; success emerald `#10B981`; error `#EF4444`.
- Slate neutrals 50–900 (`#F8FAFC … #0F172A`); borders `#F1F5F9`/`#E2E8F0`; tint cards: 50-level pastels with 100-level borders (violet `#F5F3FF`/`#EDE9FE`, amber `#FFFBEB`/`#FDE68A`, red `#FEF2F2`/`#FECACA`, emerald `#ECFDF5`/`#A7F3D0`, pink `#FCE7F3`/`#FBCFE8`).
- Type: Fredoka 400–700 (headings/CTAs), Nunito 400–800 (body/UI), JetBrains Mono (contracts/IDs). Google Fonts CDN.
- Radii: cards 16–24px, CTAs/pills fully rounded, inputs 10–14px. Shadows: `shadow-sm` cards; purple-tinted CTA shadow `0 25px 50px -12px rgba(88,28,135,0.4)`.
- Spacing: 4px base scale.

## Assets
- `uploads/aivo-logo-horizontal-purple.png` / `-white.png` (official lockups), `uploads/aivo-icon-purple.png` (app icon / favicon) — supplied by AIVO.
- Tutor emoji signifiers (🔢 Nova, 📚 Sage, 🗣️ Echo …) per the design system; production uses `/images/tutors/{id}.png` via `TutorAvatar`.
- Design system bundle under `_ds/` (tokens CSS + preview cards).

## Files
- `D00…D08 *.dc.html` — the nine design canvases (open in a browser; annotations toggle via the Tweaks "showAnnotations" prop; D02/D03/D04 also expose live/empty/error state switches).
- `support.js`, `_ds/`, `uploads/` — runtime + tokens + brand assets the canvases load.
- `github.md` — source-repo association, sync record and screen→repo-file map.
- The full audit document (findings F01–F18, CC-00–CC-16 prompts, Global Implementation Contract) lives with the project owner — paste the Global Implementation Contract plus one CC package per Claude Code session, with the matching D canvas as the design spec.
