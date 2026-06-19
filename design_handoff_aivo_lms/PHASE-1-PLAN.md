# Phase 1 — Stand Up the Real Frontend (mock-backed)

**Goal:** Build a production-grade Next.js frontend that faithfully reproduces every design,
backed by a **typed mock data layer**. The mock layer's TypeScript types become the API
contract you port the backend to in Phase 3. No real backend in Phase 1.

**Definition of done for Phase 1:** every screen in `designs/` renders in the real app from
typed mock data, with all five+ states (loading/empty/error/permission/validation), i18n keys,
role-gated routing, and the design system applied — clickable end-to-end against mocks.

---

## 0. Foundations (week 1)
1. **Scaffold** a fresh Next.js 14+ app (App Router, TypeScript, server components).
2. **Design tokens**: import `colors_and_type.css` (the 85 `--*` vars) as the Tailwind theme / CSS layer. Load Fredoka + Nunito + JetBrains Mono. Nothing hardcoded — every color/space/radius resolves to a token.
3. **i18n**: install `next-intl`, drop in `i18n/en.json`, set up the provider + `t()` helper. English-only; structure ready for more locales.
4. **Primitive component library** (from the design-system UI kits + StateKit): `Button`, `Card`, `Input`, `Badge`, `Eyebrow`, `Avatar`, `Toast`, `Modal`, `Tabs`, plus the **state primitives** `Loading`/`Skeleton`, `EmptyState`, `ErrorState`, `PermissionDenied`, `FieldError`, `ConfirmDialog` (lift visuals from `StateKit.dc.html`).
5. **App shells**: the role layouts (sidebar + topbar for parent/teacher/therapist/caregiver/admin; full-screen for learner/onboarding/marketing).

## 1. Mock data layer (week 1–2) — the contract
- Create `lib/contracts/` with a **TypeScript interface per domain entity**: `Learner`, `MasteryMap`, `IEPGoal`, `Recommendation`, `TeamMember`, `Invite`, `Session`, `Report`, `Message`, `Conversation`, `Tenant`, `User`, `BillingPlan`, `Invoice`, `AssessmentSection`, `BrainProfile`, etc. (derive shapes from each prototype's `renderVals()`).
- Create `lib/api/` with a **typed function per data need** named after the real repo call in `BACKEND-WIRING.md` (e.g. `listLearnersForParent()`, `getMasteryMap()`, `getIEPForLearner()`, `listConversations()`, `remindTeamMember()`). Each returns `{ status, data }` and reads from fixtures.
- **MSW (Mock Service Worker)** handlers so the same calls work as real HTTP later — swapping to the real backend in Phase 3 means changing the base URL, not the components.
- Fixtures include **empty, populated, and error variants** per entity so every state is exercisable.

## 2. Role auth + routing (week 2)
- Implement `Auth.dc.html` (role-based sign-in) → route to each role app.
- `requireRole()` guard per route group; `PermissionDenied` state for wrong-role.
- Parent-scoped access pattern (`canAccessLearner`) enforced in the mock layer.

## 3. Build screens — order by leverage (weeks 2–8)
Per screen: **(a)** wire the mock call → **(b)** match layout to the `.dc.html` → **(c)** wire interactions to mock mutations → **(d)** add all states → **(e)** key strings to i18n → **(f)** check against the design side-by-side.

1. **Parent Home** (`ParentApp` home) — flagship; proves the shell + data + state pattern.
2. **Onboarding** (AddLearner → Assessment → Baseline → BrainReview → CreatePin) — mostly existing actions; sequential.
3. **LearnerProfile** deep pages (IEP, Progress, Gradebook, Homework, Brain Clone, Team).
4. **Learner app** — Stage Select + the 14 tutor surfaces + Calm + Rewards + Homework Helper.
5. **Parent** remaining pages (Reports, Messages, Calendar, Resources, Privacy, Notifications, Settings + billing).
6. **Team invite** loop (TeamHub send + AcceptInvite).
7. **Teacher / Therapist / Caregiver** apps.
8. **Admin** consoles (Platform → District → School).
9. **Marketing** site + footer/legal pages.
10. **Mobile** (phone + tablet) — shares the same contract + mock layer.

## 4. Net-new feature UIs (parallel, per BACKEND-WIRING)
Build the UI + mock for: live-updates feed (poll→SSE-ready), recommendations inbox, IEP/report PDF trigger, AI suggestion affordance, brain-clone regenerate/review. Mark each mock with a `// PHASE-3: real endpoint` tag.

## 5. Hardening for "enterprise-ready" (ongoing)
- **Accessibility**: focus rings, `motion-reduce`, functioning-level hit targets, keyboard + SR pass (WCAG 2.2 AA).
- **Responsive**: every screen at mobile/tablet/desktop breakpoints.
- **All states wired** per `STATE-COVERAGE.md`.
- **Storybook** (optional) for the primitive + state components.
- **Visual check** vs each `.dc.html`.

---

## Deliverable at end of Phase 1
A clickable, design-faithful, fully-stated frontend running on mocks — **and** `lib/contracts/` +
`lib/api/` as the typed API surface. That contract is the input to **Phase 2** (freeze it as
OpenAPI/tRPC/Zod) and **Phase 3** (build the backend to satisfy it in the new repo).

## Suggested team / sequencing
- 1 dev can follow the screen order linearly (~6–8 wks); parallelize by role (parent, learner, admin, marketing) across devs.
- Foundations + mock layer (sections 0–1) must land first — everything else depends on them.
- Hand each screen's `.dc.html` + its BACKEND-WIRING row + its i18n namespace to the implementer (or Claude Code) as a self-contained task.
