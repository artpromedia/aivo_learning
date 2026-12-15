# Prompt for Codex: district integrations in the one-product design (D20)

Hand this whole file to Codex.

---

You are Codex, the design lead, on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. Push only to that branch. Never open a pull request or start a workflow; the lead does both.

**What the owner wants.** Districts connect Aivo to Clever, Google Classroom and Canvas. When a teacher posts work there, it appears in Aivo and steers what Aivo teaches, like uploaded coursework.

**Your part.** You design every screen a person meets on that path, in the current visual system (D1, D15):

- the district admin's integrations page;
- the teacher's review of imported work;
- the learner's cue that a lesson is for class work;
- the family notice;
- the provider sign-in buttons;
- Canva, if the owner chooses it.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md`
2. `integrations/BRIEF.md`, above all sections 3, 4 and 8
3. `evidence/integrations.md`
4. `DECISIONS.md` D1, D12, D13, D15, D16 and D20; `classroom-sync/BRIEF.md` (the syllabus review these screens join)
5. **Approved samples:** `design/samples/2026-12-clean/`, and the D15 and D16 samples on the branch for the teacher workspace and syllabus review
6. **The current screens:**
   - **District console:** `apps/web/src/app/admin/district/integrations/page.tsx`, `CanvasConnectDialog.tsx`, `SchoolIntegrationsClient.tsx`;
   - **Teacher:** `ClassSyncOverview.tsx`, `OptionalMatchCorrection.tsx`;
   - **Learner:** `WorkFeedClient.tsx`.

If the `integrations` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

## Phase A: samples (no product code)

In `design/samples/2026-12-integrations/`, draw these in the D1 style:

- **Colour:** page `#F9F8FE`, white cards, ink `#28233F`; adult actions in ink, focus `#1649AD`.
- **Type:** Inter.

1. **The district integrations page.**
   - **One card per provider:** Clever, Google Classroom, Canvas, and ClassLink as a secondary row. Each card shows:
     - its state: not available yet (credentials not configured by Aivo), not connected, connected, syncing, needs attention;
     - what data flows in each direction, in plain words: for example, "Reads classes, teachers and students. Sends nothing back.", or for Canvas grade write-back, what is sent;
     - when it last synced, and what changed;
     - Connect, Test, Sync now, and Disconnect with its consequence ("Imported class lists and assignments are deleted after N days").
   - **The Canvas dialog** shows the exact redirect URI to copy.
   - **Before connecting:** the district's authorization basis step.
2. **The teacher's imported work** inside the D16 syllabus review.
   - **What each item shows:** its source ("From Google Classroom", "From Canvas") and the matched objective with the reason.
   - **Actions:** confirm, change the objective, ignore, or keep as extra practice.
   - **Items that match nothing** each need a clear next step.
   - **The class page** shows which course it is connected to, or who connects it.
3. **The learner's cue** that a lesson is for their class work, at each functioning level (D13):
   - a calm chip or line, never a deadline or pressure the teacher did not set;
   - the Cloud Coach stays the one character (D12).
4. **The family notice:** which school system feeds the child's work to Aivo, since when, and how to ask the school to stop.
5. **Sign-in.** The Clever and Google sign-in buttons on the learner and adult sign-in screens, using each provider's official button and logo under its brand rules (check the current rules and cite them). Never redraw them. Include the youngest learners' sign-in, which may use a badge.
6. **Canva, only if the owner's choice 1 asks for it:**
   - how a Canva link inside an assignment is shown to the teacher and learner;
   - or an "Import from Canva" entry in the teacher's upload.

   Use Canva's official assets only.
7. **Arabic:** one mirrored version of the integrations page and of the teacher's review.

Write the copy for every state, error and confirmation in plain language. Then commit, push, and tell the owner the SHA. The owner's approval of these samples is part of the D20 gate.

## Phase B (after the gate)

Restyle the integration screens to the approved samples, after Devin's routes and Antigravity's behaviour land:

- the district page;
- the Canvas dialog;
- the school admin view;
- the teacher's review;
- the learner cue;
- the family notice;
- the sign-in buttons.

Use the shared parts from D15. Remove every raw colour the current screens use.

## Rules

- **No hidden steps.** Plain words for what data flows, and never a hidden step. Disconnect always says what is deleted and when.
- **Provider assets.** Provider logos and buttons only from each provider's official assets.
- **No pressure.** No pressure, streaks or deadlines added to imported work.

## Report

Write `report-codex-integrations.md` (sections as in SHARED-BRIEF) with the samples' SHA and the brand rules you followed, with links. Push, and tell the owner the SHA.

## Not yours

- **Devin:** services and data.
- **Antigravity:** behaviour and tests.
- **Lead:** deploys, credentials and runs.

## You are done when

- The owner has approved the samples.
- Every integration screen a district admin, teacher, learner or family meets is built to them, on web and mobile, in English and Arabic.
