# Education contexts — inclusive setup (A–H)
Prototype: `Education Contexts.dc.html` (rail = sections A–H). Every downstream surface reads the learner's server-driven context.

## Anchors — extend, never duplicate
The context choice ALREADY EXISTS in the repo. This layer extends those surfaces; building any of it as a new parallel flow is a hard failure:
- **A anchors to onboarding step 3 "School & curriculum"** — `apps/web/src/app/onboarding/learner/school/page.tsx` + `SchoolAffiliationForm` (skippable; re-entered from the Curriculum tab's "connect a school later"). Extend the form's mode set to the 5 options; keep skip semantics ("I am not sure yet" ≈ skip → flexible independent default). Mobile twin: `apps/mobile/src/components/onboarding/SchoolStep.tsx`.
- **B/C/D render as progressive disclosure of that same step** (and of the same form when reopened from the Curriculum tab) — not new routes under /setup/*. Homeschool/hybrid/independent details may defer to a "finish setup" card on the Curriculum tab so onboarding stays short.
- **Server state** joins the existing learner-context/affiliation model used by SchoolAffiliationForm + `services/assessment-svc` (learner profile / curriculum-context) — one context resource, read by builder + planner. Help-center articles ("choosing-school-homeschool-hybrid", "homeschool-learning-paths") already describe this model — copy stays consistent with them.
- **E–F adapt the EXISTING builder (Slices 1–2) and planner (Slice 3)** by role/context — same components, no forked builders or planners.

## A · Context entry (= onboarding step 3, extended)
"How is this learner learning right now?" → Attends a school · Homeschool · A mix of school and home learning · Not currently enrolled / independent · I am not sure yet. Per-learner (never copied to a sibling without explicit confirmation). District/school asked ONLY when the context or a subject-level program requires it; street address never collected. "Not sure" → flexible independent start, changeable anytime.

## B · Homeschool setup
Collects: program director (parent/co-op/virtual program/private instructor/multiple), curriculum approach (packaged/standards-based/eclectic/custom parent-authored/project-based/interest-led), grade target or multi-age band, subjects + per-subject curriculum source, framework/jurisdiction, learning rhythm (traditional/year-round/semesters/quarters/custom/rolling), family learning days, planned breaks, documents (curricula, TOCs, co-op schedules), parent goals, optional next-grade prep. Entry: "Build my home curriculum with AIVO" → Home Educator Curriculum Builder (upload purchased curriculum, multiple subject plans, photograph/paste TOC, start from jurisdictional standards, describe conversationally, combine sources, custom curriculum, per-subject providers, review+approve, pace against family calendar). NO teacher/classroom/district/LMS screens.

## C · Hybrid setup
Subject-mapping workspace: per subject — program source, curriculum authority, version, calendar, primary/supplemental, effective dates, confirmation status. Completion gate: "Hybrid program complete" stays disabled until every required subject is resolved by the parent. Conflict state: two primary sources claiming one subject (e.g. school + co-op Science) → pick primary / make other supplemental / remove. Calendars stay separate; planners reconcile without double-booking.

## D · Independent / not enrolled
Never an error state. Options: jurisdictional grade-level objectives · custom program · baseline placement + parent goals · rolling plan · future school-return target · projects/life-skills goals · custom calendar. Plans labeled "from [learner]'s learning goals" — NEVER "school-aligned"; no school synchronization claimed.

## E · Universal Curriculum Builder
One shared component system (stages 1–8); terminology + permissions adapt: Teacher → publish to classroom under school policy · Home educator → approve & activate for own learner · Co-op instructor → propose to assigned learners/group (families approve) · Private tutor → contribute to authorized subjects · District admin → publish organization curriculum. Ownership strip pinned on every builder screen: owned by · proposed by · approval required from · applies to · effective when.

## F · Universal Learning Period Planner
Q1 "What are you planning?": school break · family-defined break · next homeschool term · year-round cycle · travel period · weekly home-learning routine · summer preparation · custom date range · full rest period. Q2 "What should this period accomplish?": rest only · maintain routine · review · catch up · prepare next unit · prepare next grade · complete required work · balanced · project/enrichment · custom. "Rest only" yields a zero-activity plan as a first-class outcome. Context behavior: IN-SCHOOL published class curriculum + due work + school calendar + upcoming units; HOMESCHOOL parent-approved curriculum + family calendar + home pacing + goals, no summer break assumed, next-grade only with opt-in; HYBRID per-subject resolution, school work preserved, calendars reconciled without double-booking; INDEPENDENT jurisdictional objectives + parent goals + placement + mastery evidence + custom calendar, never labeled school-aligned.

## G · Context-specific empty states (each with a real next action)
Homeschool curriculum not configured → Build my home curriculum · Family calendar not configured → Set up calendar · Hybrid subject source missing → Map subject · No current school assignment → Choose a new context (history intact) · Independent framework not selected → Choose objectives · Co-op invitation pending → Review invitation · Contributor lacks approval rights → Review proposal (parent approves) · No structured learning requested → Change period goal (rest is complete, not empty).

## H · Learner experience
"Why this lesson/activity?" first line by context — In school: "Your class is working on…" · Homeschool: "This is part of your home learning plan…" · Hybrid school subject: "This comes from your school program…" · Hybrid home subject: "This comes from your home learning plan…" · Independent: "This was selected from your current learning goals…". Always followed by: "AIVO changed the way it is presented to fit how you learn. The learning goal stayed the same." Governance complexity (authority, versions, approval chains, calendars) never reaches the learner UI.
