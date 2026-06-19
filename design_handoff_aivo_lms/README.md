# Handoff: AIVO Learning — Full Frontend Implementation

## Overview
This package contains the complete redesigned frontend for **AIVO Learning** — a neurodiverse-first, AI-tutoring LMS — covering every role and surface:

- **Learner** experience (Cloud Coach tutor across 14 domain tutors, Homework Helper, Calm Space, Rewards)
- **Parent** dashboard + all sub-pages (Learners, Progress, Sessions, Calendar, Messages, Reports, Resources, Privacy, Notifications/Recommendations, Settings incl. Billing)
- **Caregiver**, **Teacher**, **Therapist** apps
- **Admin** consoles (Platform, District, School)
- **Onboarding flow**: Parent Assessment → Baseline (Discovery) → Build Virtual Brain → Parent Review (with deny / add-context) → Consent → Create PIN → Learner Stage
- **Team invitation workflow** (parent⇄teacher⇄therapist⇄caregiver, send + accept/decline)
- **Auth** (role-based login: learner/parent/teacher/caregiver/therapist) + **Marketing site** (landing, sub-pages, blog, help, legal/compliance, contact)
- **Mobile super-app** (phone + tablet, one role-gated app per ADR 0020)

The goal: **recreate these designs inside the existing `apps/web-v2` (Next.js) and `apps/mobile` codebases**, wiring the real data layer (already mapped — see `BACKEND-WIRING.md`).

---

## About the Design Files
The files in `designs/` are **design references, not production code.** They are HTML prototypes ("Design Components" — `.dc.html`) that render via a small runtime (`support.js`). Each file is:
- a **`<template>`** of inline-styled markup (the visual design), plus
- a **logic class** (`renderVals()` + `state`) that supplies mock data and interaction behavior.

**Do not copy the HTML or `support.js` into the app.** Instead, **recreate each screen in the codebase's existing environment** — React/Next.js (`apps/web-v2`) with its established patterns (server components, server actions, `next-intl`, the existing component library and styling system), and React Native / the existing mobile stack for `apps/mobile`. Treat the `.dc.html` files as the single source of truth for **layout, spacing, color, typography, copy, and interaction** — not for implementation.

### How to read a `.dc.html` file
- Markup between `<x-dc>…</x-dc>` = the JSX you need to reproduce (convert inline `style="…"` → your styling system; `{{ x }}` holes = bound data).
- `<sc-if value="{{ flag }}">` = conditional render; `<sc-for list="{{ arr }}" as="item">` = `.map()`.
- The `class Component extends DCLogic` block = the component's state + derived data. `renderVals()`'s return object is the set of props/values the template binds. Mock arrays there → replace with real repo calls.
- `onClick="{{ handler }}"` = event handlers (many in the prototype are placeholder toasts — see "Placeholder behaviors" below).

---

## Fidelity
**High-fidelity (hifi).** These are pixel-level mockups with final colors, typography, spacing, radii, shadows, and interactions. Recreate the UI faithfully using the codebase's existing libraries/tokens. Where the app already has a design system, map these values onto it; where it doesn't, use the tokens listed below.

---

## Target Codebase Mapping (the most important section)
Every screen maps to an existing route/component in `apps/web-v2`. Build data first (wire the repo call), then apply the visual layer.

### Learner
| Design file | Route / component | Key data sources |
|---|---|---|
| `LearnerApp.dc.html` | `app/learner/home` + tutor stage | `surface-selection.ts` (tutor→surface), `getMasteryMap`, lesson runs, `getLearnerEngagement` (streak/stars) |
| `HomeworkHelper.dc.html` | learner homework flow | OCR/scan job + tutor session; reuse tutor surface model |
| `LearnerProfile.dc.html` | `app/parent/learners/[id]/{iep,progress,brain-profile,gradebook,homework,team}` | `getIEPForLearner`, `getMasteryMap`, `brain-profile/page.tsx`, team-invites |

### Parent (see `BACKEND-WIRING.md` for the full per-tile table)
| Design file | Route / component |
|---|---|
| `ParentApp.dc.html` (Home) | `app/parent/home-v2` → `ParentHomeView` |
| `ParentApp.dc.html` (Reports/Messages/Calendar/Resources/Privacy/Notifications/Settings) | `app/parent/{reports,messages,calendar,resources,privacy,settings}` |
| `ParentAssessment.dc.html` | `app/parent/learners/[id]/assessment` (+ `lib/validators/parent-assessment`) |
| `BaselineAssessment.dc.html` | kid-facing baseline/discovery (post-assessment) |
| `BrainReview.dc.html` | `app/parent/learners/[id]/brain-profile` review/approve |
| `CreatePin.dc.html` | child-PIN setup (`PinGate` / `setpin`) |
| `AddLearner.dc.html` | `app/onboarding/learner/new` (`createOnboardingLearnerAction`) |
| `TeamHub.dc.html` | `app/parent/learners/[id]/team` (`team/actions.ts`) |
| `AcceptInvite.dc.html` | invite accept route (`lib/db/team-invites`) |

### Other roles & admin
| Design file | Route group |
|---|---|
| `CaregiverApp.dc.html` | `app/caregiver` (parent-derived, scoped by grants, no billing) |
| `TeacherApp.dc.html` | `app/teacher` (caseload, IEP builder, syllabus upload, no billing — district-funded) |
| `TherapistApp.dc.html` | `app/therapist` (dual provisioning: district vs parent-invited; billing only for private) |
| `PlatformAdmin.dc.html` | `apps/web-admin/app/platform` (grouped nav: Identity, AI Governance, Billing, Compliance, Ops) |
| `DistrictAdmin.dc.html` | `apps/web-admin/app/district` (schools, SIS, SSO, branding, compliance) |
| `SchoolAdmin.dc.html` | `apps/web-admin/app/school` (classes, rostering, teachers, learners) |
| `Auth.dc.html` | `app/(auth)` — role-based sign-in routes to the correct role app |
| `MarketingSite/MarketingPages/FooterPages` | `apps/marketing` |
| `MobileApp / MobileAppTablet` | `apps/mobile` (one role-gated super-app — ADR 0020) |

`BACKEND-WIRING.md` (included) has the **per-tile repo-call table**, the **i18n keying plan**, and a list of the few **net-new backend** pieces the design assumes (see below).

---

## Net-new backend to build (design goes beyond current code)
These features exist in the design but need backend work — details in `BACKEND-WIRING.md`:
1. **Live-updates feed** (parent/caregiver home) — start with `GET /api/parent/activity?learnerId=` (cursor-paged events), then upgrade `lib/use-live-refresh.ts` to the SSE/WebSocket fan-out. Envelope: `{ id, kind, text, occurredAt, learnerId }`.
2. **AIVO Recommendations inbox** (parent Notifications) — accept / add-context / deny per recommendation, feeding the learner profile. Mirrors `pending-recommendations-panel.tsx`.
3. **IEP / report PDF render** — "Download PDF" needs a report-render job.
4. **AI suggestion endpoint** — the ✨ affordance in the assessment (`lib/ai/suggestions`).
5. **Brain Clone regenerate + parent review** state machine (deny/add-context before approval).

---

## Screens / Views
Rather than re-document every pixel here (the `.dc.html` files are authoritative and exact), implement screen-by-screen from the files. Notes per cluster:

### Onboarding flow (sequence)
`AddLearner` → `ParentAssessment` (6 calm steps: focus areas, interests, sensory profile, focus/energy, comfort levels, goals; autosave chip; Cloud Coach speech bubble; segmented progress) → `BaselineAssessment` (kid-facing "Reading Forest": question bubble, big answer cards with correct/incorrect feedback, live Stars, progress dots → celebration) → `BrainReview` (setup stepper; "Pre-Clone Review" of Superpowers/Support areas/Sensory/Pacing/Guide; **parent can remove any inferred tag, Add context, or Request changes**; gated Parental Consent) → `CreatePin` (4-digit PIN create+confirm with mismatch handling) → Learner Stage.

### Parent app (tabbed via left sidebar)
Home (hero, learner snapshot w/ streak + 7-day dots, learner switcher, "Today at a glance" metrics, IEP reports card, **live-updates feed**, Next session / Recent activity / Quick actions). Reports, Messages (thread list + conversation + composer), Calendar (month grid, color-coded events), Resources, Privacy, Notifications (**recommendations inbox**: accept/add-context/deny), Settings (Account sub-nav: Profile/Family/Communication/Connected accounts/Data export/Delete; Accessibility; Notifications matrix; Privacy; **Billing** w/ Manage-plan tiers + invoices + cancel-subscription workflow; Team; Security). Top-bar: learner-switcher dropdown, notifications bell, sensory-mode + language popovers, user menu.

### Learner app
Stage Select (14 domain tutors — Nova/Sage/Quill/Spark/Atlas/Pixel/Muse/Cadence/Echo/Lingua/Sol/Pace/Globe/Logic, with expansion tutors locked per entitlement) → Tutor stage (Sprint step progress, Cloud Coach bubble with Read-aloud/Hear-again, inline **surface** per tutor — number line for Nova, choice/word-match/diagram/emotion for others — supportive answer chips that return coach replies, voice-first composer, "Need a break?" → Calm). Plus Homework Helper, Calm Space (breathing + "My Workspace": Mood/Spacing/Font/Sound), Rewards (Stars/Streak/Badges grid w/ locked states).

### Teacher / Therapist / Caregiver
Same shell pattern as Parent, role-scoped nav. Teacher: Class roster, **Develop IEP** builder (goal areas + accommodations + AIVO suggestions + team sign-off), **Syllabus upload** (aligns to tutors), Messages, Reports, Settings (district-billing note). Therapist: caseload w/ **dual provisioning** badges, therapy Goals → IEP, Sessions, Notes (SOAP), billing only for private clients. Caregiver: parent-derived, **scoped to what the parent grants**, billing/privacy locked.

### Admin (Platform / District / School)
Sidebar consoles with KPI cards (value + delta + trend), charts (active learners area chart w/ range selector, subject distribution, tenant mix, lesson completion, trial→pilot→won), data tables with View/Manage detail modals + create forms, system health. District: schools provisioning (+ school-admin email + seat count), SIS/SSO/branding/compliance. School: classes, rostering, **add teacher**, learners.

### Marketing
Landing (hero, features, 14 tutors, ecosystem, testimonials, newsletter, CTA), MarketingPages (How it works, AI Tutors, For Parents/Families, For Schools/Districts, Special Education, IEP Integration, Pricing), FooterPages (Blog w/ articles, Help Center, About, Careers, **Contact**, and Legal: Privacy, Terms, **Cookie, COPPA, FERPA, Accessibility, Security, Trust Center**). Footer = 4 columns (Platform/Solutions/Company/Legal), all links wired.

---

## Interactions & Behavior
- **Navigation**: sidebar/tab state per app; onboarding is a linear sequence; learner stage select → tutor stage → back.
- **Answer feedback** (learner/baseline): on select, reveal correct (green) / incorrect (red), award a Star on correct, auto-advance ~1.3s.
- **Autosave** (assessment): per-step patch; "All changes saved" chip.
- **Invitation**: send (TeamHub/Teacher) → recipient AcceptInvite (role badge, scoped permissions, Accept → role dashboard or account setup; Decline → notify).
- **Billing cancel**: Cancel → reason picker → confirm → "cancelled, access until period end" → Reactivate.
- **Recommendations**: Accept (applies) / Add context (textarea → "context sent") / Deny (reason → "won't apply"); Undo.
- **Animations**: gentle Cloud Coach bob (`@keyframes`), pop-in on bubbles, breathing prompt, segmented progress transitions. Keep motion calm (neurodiverse-first); honor reduce-motion.

### Placeholder behaviors (replace with real logic)
For zero dead-ends, many secondary actions in the prototype currently fire a **toast** (e.g. "Preparing your download…", "Updated ✓", "Opening…") or set a local reply string. These mark where a **real mutation/navigation belongs** — wire them to the corresponding server action / route / file download per `BACKEND-WIRING.md`. They are intentional placeholders, not final behavior.

---

## State Management
- Per-app page/tab state → route segments (Next.js app router) rather than local state where possible.
- Onboarding wizard step → URL or server-persisted assessment progress (`getOrCreateParentAssessment`).
- Learner stage/tutor selection → route params.
- All learner reads **parent-scoped** via `listLearnersForParent` / `parentCanAccessLearner`; role-gate every page with `requirePageRole([...])`.
- Tenant white-label + support link from `getTenantBranding`.

## Design Tokens
**Brand color**: primary purple `#7C3AED` (gradient pair `#8B5CF6 → #7C3AED` / deep `#6D28D9`). Accents: teal `#0D9488`/`#14B8A6`, sky `#0EA5E9`, green `#10B981`, amber `#F59E0B`/`#D97706`, pink `#EC4899`/`#BE185D`, red `#EF4444`/`#DC2626`.
**Neutrals (web app, warm)**: bg `#FBF8F2`, card `#FFFFFF`, border `#EBE4D8`/`#F0EAE0`, ink `#2A2723`/`#1F1B16`, muted `#8A8378`/`#A8A092`.
**Neutrals (learner/mobile, cool)**: bg `#F4F1FA`/`#FBFAFE`, ink `#1C1733`, muted `#5B5470`/`#8A82A0`, border `#ECEAF5`/`#E4DDF4`.
**Typography**: headings/display **Fredoka** (600/700); body **Nunito** (web app) and **Quicksand** (onboarding/learner/marketing), 400–800. App base ≥14px; learner display 30–52px.
**Radii**: chips/pills `9999px`; cards `16–24px`; inputs `12–16px`. **Shadows**: soft, low-opacity purple-tinted (`0 8px 22px rgba(60,40,110,0.06)` cool; `0 4px 14px rgba(42,39,35,0.03)` warm).
**Spacing**: 4px base; common gaps 8/10/12/14/16/18/22/24/28/32.

## Assets
In `designs/assets/`:
- `aivo-logo-purple.png` — wordmark logo
- `cloud-coach.png` — the Cloud Coach mascot (headset cloud), **background already removed (transparent)**; use this everywhere the coach appears
- `mascot-*.png` (wave/sit/kid/help) — secondary mascot poses
- `avatar-noah.png`, `avatar-maya.png` — sample learner avatars (replace with real)
- design-system token files copied alongside
Icons are inline SVGs (Lucide-style paths) — swap for the codebase's icon library. Replace sample avatars/learner data with real records.

## Files
All under `design_handoff_aivo_lms/`:
- `designs/*.dc.html` — the 24 design screens (+ `support.js` runtime, **reference only — do not ship**)
- `designs/assets/` — logo, mascot, avatars, tokens
- `BACKEND-WIRING.md` — **per-tile repo-call mapping, i18n plan, net-new backend list** (read this second, after this README)

### Suggested implementation order
1. **Auth + role routing** (`Auth.dc.html`) — establishes the 5-role shell.
2. **Parent Home** (`ParentApp` home) — highest-traffic; wire `ParentHomeView` data first, then style.
3. **Onboarding sequence** (AddLearner → Assessment → Baseline → BrainReview → CreatePin) — net-new-light, mostly existing actions.
4. **LearnerProfile** deep pages + **Learner app** tutor surfaces.
5. **Team invite** loop, then **Teacher/Therapist/Caregiver**.
6. **Admin** consoles, then **Marketing**.
7. **Mobile** super-app last (shares the same data layer).
