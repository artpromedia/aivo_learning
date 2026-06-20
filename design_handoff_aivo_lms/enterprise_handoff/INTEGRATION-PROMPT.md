# AIVO Enterprise Surfaces — Integration Prompt (for Claude Code)

Five net-new enterprise surfaces in the **AIVO Learning Design System** are in `designs/`. They close
the competitive gaps that win district/special-ed deals. Integrate them into the AIVO app as the
**source of truth** for these capabilities. `CAPABILITY-ROADMAP.md` is the phased backend plan they sit on.

## The five surfaces
| File | Module | Route (suggested) | Backend phase |
|---|---|---|---|
| `IEPLifecycle.dc.html` | **Living IEP** — PLAAFP w/ evidence, goal bank, accommodations/mods, services + Medicaid, meetings/PWN, e-sign. AIVO updates it from engagement; team **agrees**. | `app/(staff)/learners/[id]/iep` | A |
| `StandardsProgress.dc.html` | **Progress monitoring** (CBM probes, aim/trend, decision rules), **standards alignment**, **AI decision trace**. | `app/(staff)/learners/[id]/progress` | A + C |
| `Integrations.dc.html` | **Roster/SSO** (OneRoster, Clever, SAML/OIDC), **SIS/LMS write-back** (LTI 1.3), **analytics & exports** (Caliper/xAPI). | `app/admin/integrations` | B + D |
| `TrustSafety.dc.html` | **AI guardrails** + human-in-loop + escalation, **accessibility/functioning-level engine** (AAC/switch/eye-gaze, VPAT), **audit log**, **compliance**. | `app/admin/trust` | E + F |
| `ContentStudio.dc.html` | **Curriculum CMS** — author lessons, tag standards + IEP domains, assign tutor/surface, QTI items, review/publish. | `app/admin/content` | C |

## How to read each `.dc.html`
Same convention as the main handoff: markup between `<x-dc>…</x-dc>` = the JSX to reproduce
(convert inline styles to the app's Tailwind/token system — tokens in the design-system
`colors_and_type.css`); `<sc-if>` = a route/conditional screen; `<sc-for>` = `.map()`; `{{ x }}` =
bound data; the `renderVals()` block is **mock data to replace with real services**;
`onClick="{{ act }}"`/`{{ ack }}` = where a real mutation belongs. Do NOT ship `support.js` or copy HTML.

## Integration rules
1. **Wire data first** per `CAPABILITY-ROADMAP.md`, then match layout, then interactions, then all
   states (loading/empty/error/permission — see the main handoff's STATE-COVERAGE.md), then key
   strings to `next-intl` (new namespaces: `iep.*`, `progress.*`, `integrations.*`, `trust.*`, `content.*`).
2. **Role-gate hard**: IEP/progress = staff (teacher/therapist/case-manager) + parent (read-scoped);
   Integrations/Trust/Content = admin only. Every child-record read hits the **audit log**.
3. **The living IEP is the headline**: the dynamic-update engine emits *proposals* that need
   **N-of-M team agreement** before applying. Build that agreement state machine; log every change.
4. **AI transparency is non-negotiable**: the decision trace + guardrails must reflect real engine
   signals, not a mock — this is 2026 compliance, not polish.
5. **Accessibility engine** drives the learner UI's 5 functioning levels; Content Studio lessons
   declare which levels they render for. Keep those contracts aligned.

## Definition of done (per surface)
- [ ] Matches the `.dc.html` visually (AIVO tokens, Fredoka/Nunito, purple)
- [ ] Real services per roadmap (no mock data) · all states handled
- [ ] Role-gated + every sensitive read audit-logged
- [ ] Strings keyed to next-intl · WCAG 2.2 AA · reduce-motion
- [ ] Specs certified where claimed (OneRoster, LTI, QTI, Caliper, VPAT)

Start with `IEPLifecycle.dc.html` — list its 6 tabs + the living-IEP agreement flow, propose the
data model + event subscriptions, then build. Stop for review after each surface.
