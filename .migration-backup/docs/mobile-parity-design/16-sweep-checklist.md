# 16 · Deep-sweep checklist — every mission requirement → where designed

## Verified gaps 1–16 (design inputs)
All mapped on board 1a and doc 00: P-01 RouteIntent (1a) · P-02 params/query/fragment/subview/mode (1a, doc 01) · P-03 /quiz/[id] global (1e) · P-04 subview collapse (1c) · P-05 learner edit (1c) · P-06 assignment homework (1d) · P-07 resource slug (1i) · P-08 assignments/grades (1g) · P-09 quiz workspace (1f) · P-10 curriculum editing (1h) · P-11 report actions (1j) · P-12 onboarding steps (1k) · P-13 app-link coverage (doc 05) · P-14 admin roles (1l) · P-15 PIN learner loss (1d) · P-16 gradebook (1c).

## Route-intent fields (Principle A)
canonical path ✓ role ✓ screen ✓ dynamic params ✓ query ✓ fragment ✓ subview ✓ mode ✓ learner context ✓ parent destination ✓ source (all 6 kinds) ✓ received timestamp ✓ — board 1a; visible to destination + restored by Back ✓ (NavEntry carriage, doc 01); consumed-intent rule ✓.

## Mobile experience requirements (1–7 of the mission preamble)
correct record ✓ · correct tab/mode/subview ✓ (1c contract) · params/query/fragment preserved ✓ · same read+write capability ✓ (doc 02 matrix) · same permissions/server truth ✓ (doc 08) · equivalent loading/empty/error/offline/pending/success/revoked/expired/permission states ✓ (1b + per-board states) · context through cold start / auth / role switch / backgrounding / notification tap / back ✓ (doc 05).

## Required designs
1 Recovery & wrong-account: resolving ✓ auth ✓ wrong role ✓ wrong account ✓ revoked ✓ not found ✓ expired ✓ unsupported version ✓ native unavailable ✓ open-on-web ✓ retry ✓ return home ✓ (1b, 12 cards incl. a11y contract).
2 Learner subviews: Overview/Goals/Progress/Curriculum/Learning Brain/Team/Homework/Gradebook/Edit — all 9 with deterministic entry ✓ (1c); no hidden tab defaults ✓ (invariant 3).
3 Homework: identity ✓ instructions ✓ attachments ✓ due ✓ status ✓ resume ✓ text/photo/voice/stylus ✓ tutor handoff ✓ save&exit ✓ submission ✓ PIN with exact learner ✓ offline queue ✓ (1d).
4 Quiz: deep-link load ✓ details ✓ availability window ✓ instructions ✓ start ✓ resume ✓ question surfaces ✓ submission ✓ server-confirmed result ✓ expired/not-assigned/already-completed ✓ back preserves progress ✓ (1e).
5 Teacher quiz: list ✓ create ✓ open by id ✓ add/edit/delete/reorder ✓ answer key ✓ points ✓ publish/unpublish ✓ share ✓ submission list ✓ results ✓ duplicate/archive ✓ unsaved guard ✓ (1f).
6 Assignments & grades: list ✓ (1g side card + route contract) categories/weights ✓ CRUD ✓ due/max ✓ score entry ✓ bulk save ✓ validation ✓ preview ✓ offline conflict ✓ tablet grid ✓ phone cards ✓ (1g).
7 Curriculum editor: version metadata ✓ units ✓ terms ✓ objectives ✓ standards ✓ reorder ✓ save draft ✓ validation ✓ publish targets ✓ approval ✓ archive ✓ unsaved ✓ parsing conflicts ✓ (1h).
8 Resource detail: slug ✓ save/unsave ✓ progress ✓ related ✓ share ✓ back-to-filtered ✓ not-found/offline ✓ parent/caregiver differences ✓ (1i).
9 Reports (4 roles): filters ✓ search ✓ date range ✓ detail ✓ custom request ✓ server PDF ✓ preview ✓ download ✓ share sheet ✓ caregiver gating ✓ offline/error/expired ✓ (1j).
10 Onboarding: all 9 stations ✓ native Billing/CareTeam reuse ✓ Free/StoreKit/external payment ✓ restart persistence ✓ web-matched skippability ✓ contributors-optional default ✓ sync/readiness preserved ✓ (1k).
11 Admin decision: Option A ✓ Option B ✓ per-role recommendation ✓ handoff copy/session continuity/exception metadata ✓ (1l).

## Deliverables 1–16
1 gap map (00) · 2 route-intent model (01, 1a) · 3 capability matrix (02) · 4 exception matrix (03, 1l) · 5 onboarding journey (04, 1k) · 6 dynamic-link journey (05) · 7 screen designs (boards 1b–1l) · 8 device adaptations (15) · 9 state diagrams (06) · 10 components (07) · 11 truth conditions (08) · 12 a11y (09) · 13 copy/l10n (10) · 14 analytics (11) · 15 migration (13) · 16 handoff at docs/product/web-mobile-semantic-parity-design.md ✓. (12-api-data-needs and 14-phasing exceed the required list.)

## Acceptance criteria
Every dynamic route → intent ✓ · every param → consumer ✓ (doc 01 list) · query/fragment behavior ✓ · /quiz/[id] ✓ · requested record/subview opens ✓ · no first-record substitution ✓ (invariant 2) · teacher writes native ✓ · reports actionable ✓ · onboarding sequence shared ✓ · platform differences documented+enforced ✓ (PE-01…06 in nav-registry) · every state server-backed ✓ (doc 08).
