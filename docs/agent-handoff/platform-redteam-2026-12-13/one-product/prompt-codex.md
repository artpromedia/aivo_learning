# Prompt for Codex: one product across sign-in, adult workspaces, IEP and the public site (D15)

Hand this whole file to Codex.

---

You are Codex, design lead on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. The owner wants the sign-in interface, the parent, caregiver, teacher and therapist workspaces, the assessments those adults do, the IEP interface and the public website brought to the current visual system, so that Aivo looks like one product everywhere. You own the design and the visual layer. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `one-product/BRIEF.md` in the same folder (the target, the rules, who owns what, Phase 0)
3. `evidence/one-product.md`, then in `evidence/one-product/`:
   - `marketing-theme.md`, all of it: the theme matrix is your map;
   - the findings headings and sections 4 and 5 of `auth.md`, `family.md`, `educators.md` and `iep-assessment.md`.
4. `DECISIONS.md` D1, D10, D11, D12, D14 and D15
5. Your approved samples in `design/samples/2026-12-clean/` (`ADULTS.md`, `parent*.html`, `teacher*.html`, `therapist*.html`, `email.html`, `progress-report.pdf`, `MARKETING.md`, `marketing.html`, `families.html`, `pricing.html`) and the D14 samples in `design/samples/2026-12-admin/`
6. The V2 adult prototype `design_handoff_aivo_studio_v15/Prototype/adult/` and the access design `design_handoff_aivo_studio_v15/Reference/Access/`

If the `one-product` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

Anything `lead-status.md` lists as blocking a pull request, and the D14 steps open for you there, come first. Start this work when the lead opens it in that file.

## What the owner is asking for

Open the parent home, then a teacher's roster, then the legacy IEP, then the public home page in English. The colours are mostly right, but they are four different products.

- The parent home has two bars that do not mean what they say.
- The roster is not a table.
- The IEP says it updates itself in real time.
- The public site is cream and forest green and sells fourteen tutors.

Make them one product in the approved system, without giving up what Aivo does better: honest states, evidence with its provenance, and adults deciding what AI proposes.

## Phase 0: stop the harm (existing tokens, no gate needed)

These are behaviour, accessibility and copy fixes (SHARED-BRIEF rule 10). Each needs a test that fails on the base.

- **S2 (FA-4).** On the parent home, "With support" shows only the share mastered with support (`components/parent/ParentHomeV2.tsx:763`), or its label says plainly that it includes independent work. Pin the arithmetic in a test.
- **S3, screen half (FA-5, ED-19).** Once Devin's reads report failure separately from empty, render the unavailable state with retry on `/parent/progress`, the learner overview, caregiver goals and reports, and the educator screens Devin lists. Never zero, never "add a learner" on a failure.
- **S4 (IA-1, IA-3).** Remove "Live", "updates in real time" and "Applied in lessons" from the IEP screens and the catalogue, in all ten locales, until a data path proves them.
- **S5, screen half (IA-2).** Switching off an accommodation in the plan in force opens a confirmation, using the existing Modal primitive, that names the accommodation and the learner, asks for a reason and states what will change. The switch reaches 44 px. Devin supplies the server side.
- **S6 (IA-5, IA-4, AU-8).**
  - The parent consent card lists every change, with "Show all" instead of `slice(0, 6)`, marks AI-proposed changes in words, and gives Decline the same weight as Approve.
  - Move the legacy parent IEP's strings into the catalogue with the English source only. Other locales wait for the owner's answer on consent wording.
  - The consent checkbox border reaches 3:1, and links that open a new tab say so.
- **S8 (MT-3).** The public lesson demo carries a "Preview" label in every locale.

## Phase A: samples (no product code)

Work in `design/samples/2026-12-one-product/`. Use static HTML and CSS, with no build step and no external requests, following the conventions of your CX1-2 and D14 samples. Embed the official logo from the repository's asset files: never type, trace or redraw it. Use real field names and states from the code, and fictional, plausible sample data marked "Sample data", including bad news: a failed source, an overdue review, a goal with no data.

| File | Shows |
| --- | --- |
| `access.html` | Adult sign-in (email first, then password, code or organisation SSO); create family account and parent consent; learner picker and PIN at 64 px; invitation accept (family, staff, district; wrong account; expired); recovery; two-factor; context chooser; the status card (session ended, not set up for your role, platform handoff, LTI launch, refusal, not found); platform admin sign-in with its red band. Phone and desktop |
| `onboarding.html` | The onboarding frame with one stepper and one step model, and the adult steps in it |
| `family.html`, `family-progress.html`, `family-plan.html`, `family-messages.html`, `family-account.html` | The one family shell and its four destinations (BRIEF 3.4): home with the to-decide list and the learner's week by support level, with a table and "as of"; progress per subject; the plan with decisions, consent, signature and the printable copy; messages; the account menu pages. One caregiver variant showing absent destinations |
| `teacher.html`, `teacher-class.html`, `classwork.html`, `review.html` | Teacher Today queue; My class as a real table with search and filter; classwork tabs; the review queue with the proposal pattern and a confirm step, with no raw JSON or IDs (ED-11) |
| `therapist.html`, `caseload.html`, `sessions.html`, `data-entry.html` | Therapist Today; caseload table; sessions with minutes against the prescription, note and make-up, in local time with the zone named; goal data entry by support level with undo, and "Propose a change" (ED-15) |
| `learner-record.html` | The shared learner record (BRIEF 3.6), its tabs, and how the view changes for a teacher, a therapist and a case manager |
| `iep-workspace.html`, `iep-goal.html`, `iep-authoring.html`, `iep-proposal.html` | The staff case workspace with tabs; goal detail with the evidence table (date, observer, setting, support level, source, status); authoring with per-row save, the conflict state when two adults edit, and an amendment draft for anything in force; proposal review (AI or therapist) with equal choices |
| `assessment.html` | The adult flow shell with logo and language switch; the assessment runner with "Not yet observed", autosave and attest; the invitation and the assessment request, without the prelearner palette or a typed brand (MT-12) |
| `marketing/` | A new public sample set for the owner, replacing `marketing.html`, `families.html` and `pricing.html`, which predate D11 and D12 (MT-2). It covers one public shell for every locale; home, families, schools and districts, special education, a subjects page, the tutor pages reworded so the tutors are the subject help behind the Cloud Coach (owner, 2026-12-14), pricing and trust; the tutor pages with and without the robot portraits, for the owner to choose; the owner's photographs of children, which Aivo has the rights to; the public demo with its "Preview" label; ink calls to action with one violet brand moment. Every claim names its registry record |
| `documents.html` | Email layout (sign-in code, invitation, report ready), the family progress report and the family's IEP copy as print pages, each also in Arabic |
| `parts.html` | Every new pattern on its own (BRIEF 3.10): Record tabs, Data entry, Proposal, Form section (autosave, unsaved, conflict, error summary), Decision group, Support-level bar (pattern and text, with its table), AI marker, Stepper, Learner identity, Notice, Status card. Show where a D14 part from `packages/admin-ui` is reused |
| `states.html` | One card, one table and one form section in each state: loading, unavailable with retry, empty, partial, stale, not measured, not enabled, permission limited |
| `index.html`, `README.md` | Links to everything; your decisions; tokens used; measured contrasts; which findings each page answers; where you departed from V2 or your earlier samples, and why |
| `shots/` | Each page at 390, 834, 1112 and 1440 px, and each frame's main page in Arabic |

Also correct `design/samples/2026-12-clean/ADULTS.md` and the adult samples that type the brand (ED-25), or mark them superseded in their README.

### Design rules for the samples

- BRIEF section 3.2 in full. In short:
  - ink primary actions;
  - violet in at most one place per screen besides the logo;
  - the `#1649AD` focus ring;
  - Inter;
  - body at least 16 px, metadata at least 14 px;
  - adult targets at least 44 px, learner targets at least 64 px.
- One home, one shell and at most five primary destinations per role, the same on phone and desktop. Show the phone tab bar.
- Every figure names its source and time. Show the "no data" and "failed" versions as carefully as the full one: many cards will look like that on day one.
- Support levels use pattern and text as well as colour, in the ink, muted and grey fills from `ADULTS.md`.
- Subjects lead. Tutors appear only as the subject help behind the Cloud Coach, never as characters of their own. The Cloud Coach appears only where a learner is present or in homework help, never as decoration on adult screens.
- Right to left: mirror shells, tables, steppers and the support-level bar. State in the README how timelines and charts run in Arabic.
- **Not in the samples:** a chart library, a new font for the screens, a figure Aivo has no source for, a learner's name in a URL or file name, a streak, a typed brand, template assets.

### Before you hand Phase A over

- [ ] Every page opens from `index.html` with no network request.
- [ ] Text contrast 4.5:1 and control edges and chart marks 3:1, measured and listed in the README.
- [ ] Every page works at 390 px with no sideways scrolling of the page and no information lost.
- [ ] Keyboard focus is visible on every control and follows reading order.
- [ ] Each choice in BRIEF section 8 that concerns design has something the owner can look at, including both sign-in variants for item 1.
- [ ] Each page lists the findings it answers.

Commit, write the Phase A section of `report-codex-one-product.md` (sections as in SHARED-BRIEF), push and stop. Tell the owner the SHA. The owner approves the samples at a gate the lead runs. No product code changes the look before that.

## Phase B: build (only after `lead-status.md` says the gate passed, and behind the area flag the lead adds)

Build new files beside the current ones. With a flag off, nothing changes. Follow BRIEF order, starting each step after Devin's data for it has landed:

1. **Shared patterns.** Build them once, as primitives, or from `packages/admin-ui` if the owner agreed to share it (ask the lead; do not change its build configuration yourself). Each gets a unit test and an entry in `apps/web/src/app/design-system/`.
2. **Access.** Build the access frame and its screens on web, plus the platform admin login frame (AU-7). Use one primary per card, with the colour the owner chose for item 1. The frame renders the logo once (AU-15). Onboarding gets one frame and one stepper (AU-12).
3. **Family.** Build the one family shell for parent, caregiver and family, with four destinations. The family IEP and the `/family/**` pages render inside it (FA-2), with no tutor characters (FA-7), real support levels, chart tables and source lines (FA-11).
4. **Educator and the learner record.** Build one shell per role with the destination lists the owner approved; real tables for roster and gradebook (ED-12); the review queue with a confirm step (ED-11); data entry and "Propose a change" (ED-15). Retire the page kits that restyle shared components by class name (ED-8) as each screen moves.
5. **IEP and assessments.** Build one IEP interface per role per plane, the case workspace, goal detail, authoring with conflict and amendment states, proposal review, the family reading view, the adult flow shell for assessments. The parts that depend on the owner's legal answers wait for them.
6. **Public site.** Build one public shell for every locale from the approved marketing samples. Move subject-first copy, with the reworded tutor copy, into `messages`. Render claims through the registry pattern, the pilot figures included, and show parent quotes only through `ParentAccounts`. Keep within the performance budget. Delete the gate3 and approved-family palettes and fonts only when the lead says the redirects and claims are settled.
7. **Focus codemod.** Replace the violet and ink focus utilities with the focus token across the folders you convert, and lower the lead's ratchet in the same commit.
8. **Document designs.** Hand Devin the email and PDF layouts from your approved `documents.html`. Devin renders them in the services.

As each folder is converted, ask the lead to add it to the raw-colour check and the logo gate. Every changed screen keeps its test ids, or you update the Playwright and Maestro flows that use them in the same commit and tell the lead. Run the checks under "Verification" in `handoff-codex.md`, add the Phase B section to your report with exact pass and fail counts, push and stop.

## You are done when

BRIEF section 7 holds for everything in your lane, and a parent, a therapist and a first-time visitor would each say they are using the same product.
