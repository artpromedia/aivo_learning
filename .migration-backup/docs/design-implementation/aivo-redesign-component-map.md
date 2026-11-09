# Aivo Redesign — Component Map (W6 §13 → production)

Disposition: **existing** (use as-is) · **extend** (visual/behavior delta on the existing component) · **new** (no production equivalent).

| W6 §13 family | Component | Disposition | Production home |
|---|---|---|---|
| Identity | Tutor avatar chip (26/46/60/72/96) | extend | new `TutorAvatar` in `@aivo/learner-ui` reading `@aivo/brand` tutors.ts assets (today ad-hoc `<img>`s per screen) |
| Identity | Learner avatar / role avatar | existing | profile tiles in web `components/learner`, mobile `AccessScope` |
| Identity | Logo lockups (purple/white) | existing | `@aivo/brand` `assets.ts` (`resolveLogo`) — one wordmark per lockup enforced in review |
| Cards | Mission card | extend | `LearnerHomeV2` hero → redesigned mission card w/ 6-stage ladder chip |
| Cards | Rec card (compact/full) | new | learner home recommendations (renders only server-provided reasons) |
| Cards | Tutor card (discovery/recent/locked/unavailable/skeleton) | extend | `StagesClient` tutor cards → variant set |
| Cards | Queue card (staff) | new | `/staff/*` role homes |
| Cards | Goal card / plan-section card / doc row | extend | `components/iep-canonical/*` (goal measurement, sections) |
| Progress | Stage roadmap (side/top/dots) | extend | lesson shell stage header → responsive roadmap component |
| Progress | Journey stepper (4-step family / 6-phase staff) | new | shared `JourneyStepper` (family + staff variants) |
| Progress | Trend bars / phase pills | extend | existing progress components + `StatePill` |
| Actions | Primary violet CTA (48–64px by profile) | extend | tailwind `pc-*`/token classes + `learnerHomeDensity.hitTarget` |
| Actions | Secondary outline / support FAB | extend | lesson shell support control |
| Actions | AAC strip (Yes/No/Help/Break) | extend | `@aivo/aac-bridge` + shell integration |
| Actions | Effort/feeling radios | existing | Harmony check-in, Vigor effort self-report (`StepActivity`) |
| Feedback | Toast | existing | web toast util; mobile equivalent |
| Feedback | State banner (8 variants) | new | shared `StateBanner` (saved/saving/offline/reconnecting/resumed/complete/unavailable/readonly) web+native |
| Feedback | Session chip | new | shared `SessionChip` fed by lesson session state |
| Feedback | Confidence pill | new | W4 import review (≥90/≥70/else tiers) |
| Feedback | Honest-empty set ("Awaiting evidence", …) | extend | `UnavailableCard` (learner-ui) + staff/family variants; never renders zero |
| Feedback | Hint card (4-rung lesson / 7-rung homework) | extend/new | lesson: existing hint surface restyled; homework: new 7-rung ladder card |
| Overlays | Support tray (rail/sheet) | extend | lesson shell support panel → profile-filtered tray/sheet |
| Overlays | Agent panel (rail ≥1100 / sheet) | extend | `AgentWorkspace` (iep-canonical) re-housed responsive |
| Overlays | Source sheet (homework) | new | W3 workspace "See my worksheet" |
| Overlays | Status-details expander | new | staff shell (plain-language detailed state; no internal vocabulary) |
| Overlays | Contextual chat | extend | tutor-svc chat client → problem-context header (problem #, hints, attempts, return-to-work) |
| Forms | Evidence-beside-field editor | extend | iep-canonical authoring components |
| Forms | Affirmation checklist (3-gate) | new | W5 signature flow (gate enables CTA) |
| Forms | Guided request stepper | new | W5 request-a-change wizard |
| Forms | Consent block / signature line (own-line) | extend | iep-canonical consent/signature components (server-enforced own-line stays) |

Shared-contract rules applied:
- Density/profile deltas come from `learnerHomeDensity` + `@aivo/accessibility-contract` CSS vars — one contract for web and mobile, never per-screen forks.
- Session/business state machines stay in `lesson-shell` / shared contracts; web and mobile consume the same machine.
- New primitives are extracted only when ≥2 real screens share the semantics (StateBanner, SessionChip, JourneyStepper, TutorAvatar meet this bar).
