# Handoff: District-to-classroom IEP journey redesign (AIVO)

## Overview
Target-state design closing the 14 verified gaps (P0-01 → P1-14) from the 2026-09-03 red-team audit of `artpromedia/AIVO-LEARNING-ENTERPRISE-READY` (`main @ f743e89873cb0541e1eae878b598283f56824d46`). It redesigns only the district-to-classroom IEP workflow: one canonical writer (`services/iep-svc`), least-privilege action-level authority, complete first-version authoring, a real classroom implementation loop, and honest system states. AIVO supports a human IEP team — it never decides eligibility, authors the legal plan autonomously, or certifies compliance.

Implement against `IMPLEMENTATION_PLAN.md` (Waves 1–5, slices S1–S16, security-first). The audit that defines the acceptance bar — including the full "Copy/paste prompt for Claude Code" — is bundled at `source_audit/AIVO_IEP_E2E_Red_Team_2026-09-03.md`. Read it first.

## About the design files
The `.dc.html` files in this bundle are **design references created in HTML** — annotated mockups showing intended layout, copy, and behavior. They are NOT production code. Recreate them in the target codebase's existing environment: `apps/web` (Next.js App Router + Tailwind, `next-intl` for copy, the shipped state components) and `services/iep-svc` for server behavior. Open any `.dc.html` directly in a browser (keep `_ds/`, `assets/`, and `support.js` beside them).

Reuse the repo's existing components wherever named below — do not rebuild them. New UI follows the same file conventions as `apps/web/src/components/staff-iep/*` and `components/iep-canonical/*`.

## Fidelity
- **High-fidelity**: `Surface D` (case-manager caseload + authoring), `Surface E` (meeting/readiness/activation), `Surface F` (teacher implementation, desktop 1440 + mobile 390). Recreate pixel-close using the codebase's Tailwind tokens.
- **Low-fidelity wireframes**: `Surfaces ABC` (district command center, school SPED workspace, referral→eligibility). Follow structure, hierarchy, states, and exact microcopy; style with the existing admin-console patterns.
- `IEP Redesign Spec.dc.html` is the master spec: service blueprint, IA/route map, authority matrix, 5 end-to-end flows, component inventory, 17 shared states, exact microcopy, audit-event map, QA checklist, gap traceability, and the slice plan. Treat its microcopy table as final strings (move into `i18n/messages/en.json`).

## Screens / views
Numbered violet dots in each file are annotations; the list under each frame gives the requirement and its server-dependency label (EXISTING API / API EXTENSION / NEW API).

| File | Screen | Route | Persona |
|---|---|---|---|
| Surface D | D1 Caseload home | `/staff/me/caseload` | Case-manager teacher |
| Surface D | D2 Complete authoring (Author tab) | `/learners/[learnerId]/iep` | Case-manager teacher |
| Surface E | E1 Meeting & consent tab | `/learners/[learnerId]/iep` | Case-manager teacher |
| Surface E | E2 Readiness gate + activation review (2 states) | `/learners/[learnerId]/iep` | Case-manager teacher |
| Surface F | F1 Priority inbox | `/teacher/implementation` | Classroom teacher |
| Surface F | F2 Learner class-context view + mobile probe entry | `/teacher/implementation/[learnerId]` | Classroom teacher |
| Surfaces ABC | A District IEP command center | `/admin/district/sped` | District admin |
| Surfaces ABC | B Canonical school SPED workspace | `/admin/school/[schoolId]/sped` | School admin / SPED lead |
| Surfaces ABC | C Referral → evaluation → eligibility | `/staff/referrals/[referralId]` | Case manager + SPED lead |

Key structural rules (invariants, not suggestions):
- Exactly ONE school SPED route (`/admin/school/[schoolId]/sped`); `/admin/school/sped/*` becomes a 308 redirect preserving schoolId/filters/deep links.
- Exactly ONE authoring path (`/learners/[learnerId]/iep` with tabs Overview · Author · Team · Meeting & consent · Readiness & activation · Progress · History).
- Navigation renders from server-resolved capabilities. No `SPED_TEACHER` global role; a case manager is TEACHER + active plan-specific `case_manager` relationship.
- Classroom teacher UI contains ZERO authoring/transition/sign/activate affordances — the actions are absent, not disabled.
- When a legal gate fails, the action control does not render; the GateChecklist lists server blockers with deep links to the owning section.

## Interactions & behavior
- **Autosave (authoring)**: per-section saving/saved/error + revision number (reuse `saveState` chrome). Optimistic concurrency via ETag/revision; conflict shows compare-and-merge; user text is never lost.
- **Acknowledgment (F)**: one tap, idempotent, per assignment. Copy verbatim: "This confirms you've received and read these responsibilities. It isn't a signature, consent, or a promise of compliance." Success: "Received {date} · Receipt {id}".
- **Observation entry (F, mobile-first)**: date/setting prefilled, value keypad-first, notes optional, ≤3 taps to save; explicit local-draft/"not sent · retrying" state; corrections are append-only with a visible trail.
- **Blocker escalation (F)**: reason, urgency, affected class, temporary mitigation → notifies case manager, returns receipt; never pauses the plan.
- **Activation (E)**: review shows exact version, content hash, effective dates, responsibility delivery count, distribution; confirm re-runs the server gate (stale gate fails closed with fresh blockers); atomic pin + delivery + receipt; retry cannot double-activate.
- **Support drilldown (A)**: reason category + reference required → time-boxed read-only access with persistent banner and expiry; all audited.
- **Freshness**: reuse `Freshness` chip; stale at 15 min; Retry re-runs the exact failed read (`PartialReadBanner`).
- All 17 shared states are specified in the master spec (loading skeletons, empty, no-assignment, denied without existence leak, needs-configuration, superseded, revoked, migration mismatch, …). Never fabricate metrics, learners, or deadlines.
- Motion: 200–300ms ease-out lifts/fades only; honor `motion-reduce`.

## State management
- Server is authoritative for every gate, capability, and readiness computation; the client renders payloads (`assertIepAction` denials carry stable codes).
- Mutations carry client idempotency keys; receipts (actor, authority basis, timestamp, id) render from server responses.
- Teacher projection is keyed on active classroom membership + active version; superseding a version or ending a relationship must immediately drop the projection (show superseded/revoked states).
- Audit/analytics events per the spec's event map — payloads are ids/enums/timestamps only, no narrative.

## Design tokens (AIVO design system — `_ds/.../colors_and_type.css`)
- Primary violet `#7C3AED` (dark `#5B21B6`, light `#A78BFA`) · cyan `#06B6D4` · amber `#F59E0B` · emerald `#10B981` · error `#EF4444` · slate 50–900 neutrals (body `#1E293B`, secondary `#64748B`, borders `#E2E8F0`/`#F1F5F9`).
- Tints: violet `#F5F3FF`/`#DDD6FE`, amber `#FFFBEB`/`#FDE68A`, red `#FEF2F2`/`#FECACA`, emerald `#ECFDF5`/`#A7F3D0`, cyan `#ECFEFF`/`#A5F3FC`.
- Type: Fredoka 600–700 for headings/numbers; Nunito 400–800 body/UI; JetBrains Mono for ids/hashes/routes. UI sizes: 10.5–13.5px labels/body in consoles, 16–22px Fredoka headings.
- Radii: cards 16–24px, pills/buttons 9999px, inputs 10–14px. Shadows: `shadow-sm` cards; purple-tinted `--shadow-purple` on primary CTAs; dark modal `#0F172A` with blurred violet/cyan blobs.
- Hit targets: 36–40px desktop buttons, ≥44–48px mobile. Focus: 3px ring + 2px offset in the component accent.

## Assets
- `assets/aivo-logo-purple.png`, `assets/aivo-logo-white.png` — official AIVO wordmarks (from the brand package). In the codebase use the existing `packages/brand` logo exports instead of these copies.
- No other imagery; avatars are initials chips colored from the slate/brand palette.

## Files
- `IEP Redesign Spec.dc.html` — master spec (deliverables 1–9 + slices)
- `Surface D - Case Manager Workspace.dc.html` · `Surface E - Meeting Readiness Activation.dc.html` · `Surface F - Teacher Implementation.dc.html` · `Surfaces ABC - Wireframes.dc.html`
- `IMPLEMENTATION_PLAN.md` — waves/slices, action enum, authority matrix, traceability, definition of done
- `source_audit/AIVO_IEP_E2E_Red_Team_2026-09-03.md` — audit + original Claude Code prompt (acceptance bar)
- `_ds/`, `assets/`, `support.js` — needed only to open the `.dc.html` references in a browser
