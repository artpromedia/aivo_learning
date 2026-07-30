# 00 · Route & capability gap map
Grounded read (main, 2026-07-30): nav-registry types/registry, routeParity.ts, linking.ts, destinations.ts, navState.ts, nav.ts, LearnerDetail.tsx, quiz/[id]/page.tsx, homework/[assignmentId]/page.tsx, docs/mobile-deep-linking.md (+ prior missions' reads of onboarding, syllabus, reports, team screens).

What already works (build on, don't rebuild):
- nav-registry is the single source; tabs/More/destinations are DERIVED (no drift); `platform`/`exception` fields exist for the exception matrix.
- navState is a real per-destination stack with per-entry context restored on Back — the RouteIntent payload rides this existing mechanism.
- linking.ts parses scheme/universal/bare paths incl. query; legacy dialect normalization exists.
- pruneForRole validates restored/role-switched history; deep links never mis-scope roles (they currently DROP instead — the fix is recovery states, not looser scoping).

| # | Gap | Where fixed |
|---|---|---|
| P-01 | ResolvedDeepRoute = screen+learnerId+stageTutor only | RouteIntent (board 1a, doc 01) |
| P-02 | assignment/quiz ids, slugs, query, fragment, tab, mode, plan lost | intent params/query/fragment/subview/mode |
| P-03 | /quiz/[id] global route unmapped (role tables only) | global-route table, role-checked (1e) |
| P-04 | curriculum/brain-profile/gradebook/homework/edit → Overview | subview entry into LearnerDetail (1c) |
| P-05 | no native learner-edit form | Edit sheet (1c) |
| P-06 | homework/[assignmentId] → generic intake | assignment session (1d) |
| P-07 | resources/[slug] → library root | article detail (1i) |
| P-08 | teacher assignment CRUD/scoring/categories web-only | grade workspace (1g) |
| P-09 | teacher quiz create/edit/publish/results/share web-only | quiz workspace (1f) |
| P-10 | curriculum unit/metadata editing web-only | native editor (1h) |
| P-11 | reports lack actions (PDF, share, custom request) | reports parity (1j) |
| P-12 | native onboarding omits school/plan/contributors | 8-step sequence (1k) |
| P-13 | Android app links verify /accept-invite only | assetlinks covers all canonical path prefixes (doc 05) |
| P-14 | admin roles out of scope | Option A/B decision + exceptions (1l) |
| P-15 | homework PIN gate can lose learner identity | intent.learnerContext pinned through gate (1d) |
| P-16 | parent Gradebook shows lesson history, not grades | real gradebook read (1c) |
