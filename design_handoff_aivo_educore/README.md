# Handoff: AIVO EduCore Model Operations & Production Control Center

## Overview
Internal Platform Admin section ("Model Operations") that governs the full EduCore lifecycle: foundation-candidate governance → bake-off selection → training-data governance → training campaigns → evaluation/certification → artifact registry → deployment ladder → tutor readiness → routing → GPU capacity/cost → incidents → audit. Target codebase: `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`, app `apps/platform-admin` (Next.js app router + Tailwind + `@aivo/design-tokens`).

## About the Design Files
Files in `prototypes/` are **design references created in HTML** — interactive prototypes showing intended look and behavior, NOT production code. The task is to **recreate them in `apps/platform-admin`** using its established patterns: `PlatformShell/PlatformSidebar/PlatformTopbar`, `components/primitives` (Card, Button, Badge, PageHeader), `components/ui` (StatStrip, FreshnessBadge, AdminDataGrid, Drawer, ConfirmDialog, OperationReceipt), `components/intel` chrome (IntelBadge, HealthCard, PostureTile, StagePills, RightsPills, MonoCode), `components/tutor-ops` (ReadinessChip, NotInstrumented, TutorControlConfirm), `copy.ts`, `lib/rbac/roles.ts`. Do not fork a parallel component set. Open `prototypes/Model Operations.dc.html` in a browser to click through (host-runtime features like the Tweaks role switcher won't run standalone; screenshots cover key states).

## Fidelity
**High-fidelity.** Colors, type, spacing, radii, chip anatomy and copy are final and match the repo's token system. Recreate pixel-perfectly with existing Tailwind tokens (`aivo-primary`, `plane-*`, `font-heading`, `shadow-purple`) — values below are their resolved literals.

## Screens
Numbered to `screens/*.png` (1440px captures; 17 = mobile read-only, 18 = state gallery). Per-screen field lists, columns, actions and states: see specs 01–12 in this folder — they are the normative reference. Shared frame: red internal band (#7F1D1D bg, #FECACA text, 11px/700) → 264px white sidebar (single "Model Operations" group, 13 items, active = linear-gradient(90deg #7C3AED→#5B21B6) white pill, radius 12px, purple shadow) → topbar (breadcrumb 12.5px/600 #94A3B8, ⌘K field 248×36, env chip, step-up chip emerald when granted, avatar 36px role-gradient) → content scroll (padding 22px 28px, bg #F1F5F9). 1024–1279px: sidebar becomes a 76px icon rail with tooltips.

## Interactions & Behavior
- Row click → detail drawer (600px right panel) or selection (campaigns/artifacts detail cards below tables).
- Guarded actions (two variants shipped): danger confirm "Raise canary traffic" (unmet gates listed first; blast-radius mini-cards with live count or em-dash "not a zero"; percent input; reason ≥8 chars; second distinct approver; typed phrase `RAISE EDUCORE CANARY`; step-up honesty line; confirm swaps to Operation receipt rendered from response) and neutral confirm "Request rerun" (pins + reason only). Full language: 04-CONFIRMATION-LANGUAGE.md.
- Campaign builder: 10-step modal wizard (1020×700, free step navigation, live blockers at Review, submit → `awaiting human approval — 0 of 2`, requester cannot self-approve). Spec: 07.
- Read-only roles: ReadOnlyPill in headers, all mutation buttons absent (server-filtered), wizard browsable but not submittable.
- Motion: pulse animation only on running/canary dots (2s ease-in-out); all animation disabled under prefers-reduced-motion.

## State Management
Per-console server reads return `{data|null, state, source, readAt, reasonCode}` (see `lib/platform-api/model-readiness.ts` adapter pattern — throw on unrecognized wire shape). UI state: selected row ids, drawer/dialog open, wizard draft (all pins), confirm form fields. Real-time: campaign SSE progress, 15s deployment metric polls, incident event stream. All 17 required screen states + vocabulary: 03-STATE-VOCABULARY.md and screens/18-state-gallery.png.

## Design Tokens
- Purple #7C3AED (dark #5B21B6, light #A78BFA, wash #F5F3FF, ring #DDD6FE) · Teal/secondary #0891B2/#06B6D4 · Navy/ink #0F172A
- Semantic chips: ok #047857/#ECFDF5/#A7F3D0/dot #10B981 · warn #B45309/#FFFBEB/#FDE68A/#F59E0B · danger #B91C1C/#FEF2F2/#FECACA/#EF4444 · info #0369A1/#F0F9FF/#BAE6FD/#0EA5E9 · neutral #475569/#F1F5F9/#E2E8F0/#94A3B8
- Slate scale per `colors_and_type.css`; page bg #F1F5F9; card border #E2E8F0; hairline #F8FAFC/#F1F5F9
- Type: Fredoka (h1 28/600, card titles 16–18/600, stat values 23/600 tabular-nums), Nunito body (13.5/600–700, table 11–12.5, labels 10.5/800 uppercase tracking .06–.08em), JetBrains Mono (ids/digests/versions 10–11.5/700)
- Radii: cards 20, inner cards 14–16, buttons/inputs 12, chips 999 · Shadows: 0 1px 2px rgba(15,23,42,.05); purple CTA hover 0 12px 24px -10px rgba(124,58,237,.45)
- Internal band red family #7F1D1D/#FECACA/#FCA5A5; tutor colors per `colors_and_type.css` `--tutor-*`

## Assets
No raster assets. Icons: inline stroke SVGs (24×24, stroke-width 2, round caps — Heroicons/lucide style, matching repo). Tutor signifiers: emoji per design system (🔢 Nova … 🎨 Muse). AIVO icon: use `public/brand/aivo-icon.png` from the repo (prototype uses a gradient "A" placeholder).

## Files
- `prototypes/Model Operations.dc.html` — 13-screen console + wizard + both guarded dialogs (primary reference)
- `prototypes/Model Ops Mobile.dc.html` — on-call read-only phone view
- `prototypes/State Gallery.dc.html` — every chip/state rendered
- `screens/01…18.png` — hi-res captures (stakeholder-deck ready)
- Specs: 01-IA-AND-ROUTES · 02-ROLES-AND-PERMISSIONS · 03-STATE-VOCABULARY · 04-CONFIRMATION-LANGUAGE · 05-DATA-CONTRACTS (incl. event map) · 06-ACCESSIBILITY-AND-ACCEPTANCE (incl. Claude Code checklist) · 07-CAMPAIGN-BUILDER-SPEC · 08-DEPLOYMENT-LADDER-SPEC · 09-TUTOR-READINESS-SPEC · 10-ROUTING-POLICY-SPEC · 11-GPU-CAPACITY-SPEC · 12-INCIDENT-AUDIT-SPEC
- `CONTEXT.md` — distilled repo design-context notes the design was grounded in

## Non-negotiable product principles (verify against 06's checklist)
A failed read is never zero · not-run blocks traffic · no aggregate hides a hard-gate failure · DISQUALIFIED candidates get no score · every production decision names a human approver · no AI self-approval · no client model override · no sensitive-attribute routing · learner surfaces never see provider names, digests, GPUs or rankings.
