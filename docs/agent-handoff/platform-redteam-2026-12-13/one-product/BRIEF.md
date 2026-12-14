# One product: shared brief (D15)

For Codex, Devin, Antigravity and the lead. Read this, then your own prompt in this folder. `../SHARED-BRIEF.md` still applies in full: its hard rules win wherever this file is silent.

## 1. What the owner asked

On 2026-12-14 the owner said the next interfaces to bring up to standard are:

- the authentication interface;
- the dashboards for parents, teachers, caregivers and therapists;
- the assessments those adults do;
- the IEP interface.

They must be built to the platform's current visual system. The marketing website must match it as well, so that Aivo looks like one product across every interface. All of it is implemented on the integration branch, with the lead working with Codex, Devin and Antigravity as in the earlier waves.

"The current visual system" means:

- `../DECISIONS.md` D1: cool white page, white cards, violet-tinted ink, ink adult actions, violet in at most one place per screen besides the brand, blue focus ring, Inter.
- The official logo rule in D11.
- The approved samples in `design/samples/2026-12-clean/`.
- The admin parts in `packages/admin-ui` (D14).

The review behind this brief is `../evidence/one-product.md`, with five detailed reviews in `../evidence/one-product/`. It has 131 findings in five sets:

- AU: sign-in, account entry and onboarding;
- FA: parent, caregiver and family;
- ED: teacher, therapist, school staff and facilitator;
- IA: assessments and the IEP;
- MT: the public site and the cross-surface theme.

## 2. What is wrong today, in eight lines

1. The colours mostly match already: the tokens resolve to D1, and the signed-in adult shells show ink actions and the official logo. Most of the work is structure, honesty and language, not recolouring.
2. **Parents and educators meet too many homes.** A parent meets at least five home designs in four kinds of chrome; a teacher meets up to seven homes in three styles. Five web IEP interfaces sit on two data planes, and three generations of sign-in still ship (FA-1, ED-3, IA-16, AU-4).
3. **Some staff cannot get in.** Counselors, paraprofessionals and case managers are refused, and the refusal's button loops back to the refusal. Interveners and school nurses can be created but cannot sign in (ED-1, ED-2).
4. **Some screens tell adults things that are not true.**
   - The "With support" figure includes independent work.
   - A failed read shows as "add a learner" or zero.
   - The legacy IEP claims to update itself in real time.
   - A staff IEP screen says a support is "Applied in lessons" when nothing applies it.

   (FA-4, FA-5, IA-1, IA-3)
5. **Plans and consent are not safe enough.** One tap turns off an accommodation in the plan in force. Parent consent hides changes after the sixth and does not say which ones came from AI. The legacy consent and signature are English only (IA-2, IA-5, IA-4).
6. **Translations are bypassed.** The catalogues are complete in ten locales, but the IEP planes, adult workspace, facilitator workspace, emails and PDFs skip them. The family report cannot print non-Latin text (IA-6, FA-12, ED-13, AU-14, FA-6).
7. **Some screens keep their own look.**
   - The public site shows English visitors the retired warm look, and still sells "14 tutors" and named tutor characters.
   - The adult workspace, the assessment invitation and the canonical IEP code keep their own palettes.
   - 696 violet focus utilities override the blue focus ring.
   - Mobile never loads Inter.

   (MT-1, MT-6, FA-3, MT-12, MT-9, MT-11)
8. **The checks that keep the product consistent skip these areas.** The claims gate, raw-colour check, i18n audit and logo gate miss the public site's main component folder, and no check covers the family, IEP or onboarding folders (MT-7, FA-14, IA-20).

## 3. The target

### 3.1 One visual system, six frames

| Frame | Used by | Built from |
| --- | --- | --- |
| **Access** | Sign-in, sign-up, consent, learner picker and PIN, invitations, recovery, two-factor, context chooser, status pages (session ended, not set up, handoff, LTI, not found), onboarding, platform admin sign-in | Today's `(auth)` frame and `account-access.css`, rebuilt on the CX2-2 primitives |
| **Family workspace** | Parent, caregiver, the family IEP and family action pages | `ParentShell`, one shell for all three, scoped by server permissions |
| **Educator workspace** | Teacher, therapist, case manager, counselor, paraprofessional, intervener, school nurse, facilitator, school staff routes | `RoleAppShell`, one shell, scoped by role |
| **Admin consoles** | District, school, sponsor, platform | D14, unchanged by this work |
| **Learner** | Learners | D11, unchanged by this work |
| **Public site** | Every marketing, trust, legal and campaign page, in every locale | One public shell built on the tokens and primitives, replacing the gate3 and approved-family modules |

Emails and PDFs are rendered by services, so they get a seventh kind of output: a document layout fed by the same token values (section 3.9).

### 3.2 Rules for every adult and public screen

- **Colour and type.**
  - Page `#F9F8FE`, white cards with a 1 px border, ink `#28233F`, muted `#5D5671`, Inter.
  - Body text at least 16 px, metadata at least 14 px, nothing smaller for content.
  - Adult targets at least 44 px; learner targets at least 64 px wherever a learner touches the screen (picker, PIN).
- **Actions.** Primary actions are ink. Violet `#6331C8` appears in at most one place per screen besides the logo: the most important task or the selected item. The logo mark stays `#7C3AED`.
- **Focus.** `#1649AD` through `--focus-ring-color` on every control, on web, mobile and platform admin. No violet or ink focus utilities.
- **Logo.** The official logo once per screen, rendered by the frame, with alt text from the catalogue. Never typed, traced or redrawn.
- **Honest figures.** Every figure names its source and time. Every read has a distinct loading, unavailable (with retry), empty and ready state. A failed read is never zero, empty or "none". "Not measured" is a real state.
- **Support levels.** Evidence about a learner keeps its provenance:
  - support level: did it alone, with a prompt, shown how, not yet observed;
  - who observed;
  - when.

  Support levels are shown with pattern and text as well as colour, and every chart has a table.
- **AI content.**
  - AI-suggested content is marked with words ("AI proposal", "AI summary") in a style no status uses, names the adult who decides, and never takes effect without that adult's decision.
  - Agree, ask and decline have equal weight.
  - Nothing in force on a learner's plan changes from one tap: a change needs a confirmation that states what will change.
- **Claims.** No claim on screen that the data cannot support ("Live", "real time", "Applied in lessons"). No claim on the public site that is not a current record in `packages/public-claims-registry`.
- **Subjects.** Subjects, not tutors. The Cloud Coach is the only character (D10, D12).
- **Language and privacy.**
  - Every string comes from the catalogue in all ten locales, PDFs and emails included.
  - Dates, times, numbers and currency use the user's locale and time zone, with the zone named on schedules.
  - Logical CSS properties only, so right to left works.
  - No learner name in a URL, file name or home queue, except where the owner decides otherwise (section 8).
- **Status.** Shown with text and an icon from the tokens, never colour alone, and never hidden on a phone.
- **Accessibility.** Text 4.5:1, control edges and chart marks 3:1, full keyboard use, one `main` landmark per page, real tables for tabular data, reduced motion respected, forced colours supported, 200% zoom without loss.

### 3.3 Sign-in and onboarding

One frame for every entry door, on web and mobile:

1. Adult sign-in: email first, then password, code or organisation SSO.
2. Create a family account, then parent consent.
3. Learner picker and PIN, with the guardian PIN reset that returns to the learner.
4. Invitation accept: one template for family, staff and district invitations, including wrong account and expired link.
5. Recovery and two-factor.
6. Context chooser.
7. Account security, inside the role's shell.
8. One status card for session ended, not set up, role denied, platform handoff, LTI launch and refusal, and not found.
9. Platform admin sign-in, keeping its red internal band.
10. Onboarding: one frame, one stepper, one step model.

Legacy sign-in paths retire once the owner agrees (section 8). A failed sign-in always keeps its error and never sends staff to the learner picker (AU-2).

### 3.4 Family workspace (parent and caregiver)

One shell, four destinations, the same on web and phone:

- **Home:** today, things to decide, the learner's week by support level with a table and "as of", goals with "not measured" where there is no data. No streaks, ranks or comparisons between learners.
- **Progress:** per subject, with support levels. No single overall level (D11 item 3B).
- **Plan:** the IEP in plain language, decisions as separate cards, consent and signature, a printable copy in the family's language, the case manager's contact. The family IEP renders inside this shell, never outside it.
- **Messages:** with notifications as a filter.

The account menu holds Settings, Accessibility, Billing and plan, Privacy, Care team and Sign out. A caregiver sees the destinations their permissions allow; a destination they cannot use is absent, not disabled. `/family/**` and, if the owner agrees, the adult workspace become redirects into this shell.

### 3.5 Educator workspace

One shell with at most five primary destinations per role, the same on web and phone. A starting proposal, to be confirmed against Devin's role map:

- **Teacher:**
  - Today: one queue of work due.
  - My class: roster as a real table, with search and filter.
  - Classwork: assignments, quizzes, gradebook and syllabus as tabs.
  - Review: AI proposals and student work, each with a confirm step.
  - Messages.
- **Therapist:**
  - Today.
  - Caseload: a table that opens the learner record.
  - Sessions: schedule, delivery, minutes against the prescription, note and make-up, in one system.
  - Goals and data: data entry by support level, and "Propose a change".
  - Messages.
- **Support roles** (case manager, counselor, paraprofessional, intervener, school nurse) get the teacher or therapist shell with a scoped destination list, or their own, as the owner decides (section 8). **Facilitators** get the same shell with Today, Learners, Check-ins and Messages.
- Reports, Calendar, Access and Settings sit in the account menu.

### 3.6 The learner record

One record, shared by every adult who may see the learner, with tabs in the URL: Overview, Progress, Plan, Assessments, Sessions, Team. Each tab shows what the viewer's permissions allow. The roster, the caseload, a notification and a queue row all open this record (ED-5).

### 3.7 IEP and assessments

- **One IEP interface per role per data plane.** The cutover flag chooses the plane at the route, and the other routes redirect (IA-16).
- **Staff case workspace:**
  - a header with learner, plan status, version and dates;
  - tabs in the URL: Overview, Goals and evidence, Supports, Services, Team and meetings, Notices, Versions;
  - a side rail for tasks and proposals.
- **Goal detail:** an evidence table with date, observer, setting, support level, source and status.
- **Authoring:**
  - Each row saves on its own, and a visible conflict state appears when two adults edit (IA-13).
  - Anything in force changes only through an amendment draft.
- **Proposal review** (AI or therapist): what changes, why, the evidence, who decides, and what happens on each choice.
- **Family IEP:** the reading view in section 3.4.
- **Assessment runner and adult intake:** run inside the access or workspace frame with the logo and a language switch, the same instrument on web and mobile (IA-23). "Not yet observed" and autosave stay.

### 3.8 Public site

- **One public shell** for every locale: no English-only header. It has the official logo, the D1 page and ink, Inter, ink calls to action with one violet brand moment, and the blue focus ring.
- **Subject-first content** from `messages`. Tutors stay, reworded as the subject help behind the Cloud Coach (owner, 2026-12-14, section 8 item 14). The Cloud Coach is the one character, no tutor appears as a character of its own, and D12's copy rules stand. The `/tutors` pages stay and are reworded the same way. Whether the robot tutor portraits stay is decided with the marketing samples.
- **The public demo** shows the lesson a signed-in learner gets now (D11, D12, the Cloud Coach, the five help actions) and carries a "Preview" label.
- **Claims** come only from the registry, rendered the way `/trust/security` renders them. The 12-week pilot figures stay through a registry record (item 15). The six parent quotes stay in the case-study data and appear only through `ParentAccounts`, once each is verified (item 16). Dead pages behind redirects are deleted.
- **Performance budget:** largest contentful paint under 2.5 s on a mid-range phone, measured.
- The rebuild starts only after the owner approves a new marketing sample set, because the Gate A samples predate D11 and D12 (MT-2).

### 3.9 Documents

Emails (auth, invitation, report ready) and PDFs (progress report, the family's IEP copy) share a document layout: the official logo, the D1 values from a small constants module generated from the token package, and Inter with an open-licence pair for scripts Inter does not cover. They are rendered on the server, localised, and never say "AIVO". The brand name follows the owner's answer in section 8.

### 3.10 Shared patterns

Built once, used by every adult frame:

- **From D14:** Queue, Status card and the `packages/admin-ui` states, with the owner's agreement in section 8.
- **New:** Record (tabs), Data entry (fast entry by support level, with undo), Proposal (AI or professional, naming who decides, with equal choices and a confirm step), Form section (autosave, unsaved changes, conflict, error summary that links to fields), Decision group, Support-level bar (pattern and text, with its table), AI marker, Stepper, Learner identity (picture or initials, chosen and stored, never by list position, AU-10), Notice.

## 4. Rules for this work

1. **Gates.** Phase 0 fixes may use existing tokens before any gate, because they are behaviour, accessibility and copy fixes (SHARED-BRIEF rule 10). Every visual change waits for the owner's approval of the samples. A contract, schema or role-admission change waits for Gate B or the owner's answer in section 8.
2. **Additive behind flags.** The lead adds one server-only flag per area: access, family workspace, educator workspace, IEP and assessments, public site. Each flag is off by default and on in staging first. Rebuilt shells and pages are new files beside the current ones. With a flag off, nothing an adult or visitor sees changes. The current files are removed in the removal step, not rewritten in place.
3. **Who can open what does not change silently.** Admitting a role to a layout, changing a role map or a route guard, or redirecting a route that people use today needs the owner's answer and its own tests.
4. **Legal and clinical items wait for counsel.** Consent wording, accommodation changes, notices, the family's IEP copy and the support-level vocabulary follow the owner's answers in section 8, given with counsel. Until then, build nothing that assumes an answer, and fix only what Phase 0 lists.
5. **Honesty first.** A rebuilt screen that drops an honest state from today's screen is rejected.
6. **No new runtime dependency** (SHARED-BRIEF rule 9). Font files for the PDF and email layout are assets, and their licence needs the owner's answer.
7. **D11 and D13 hold** wherever a learner touches the screen (picker, PIN, consent with a learner present).
8. **Ten locales and right to left**, at 390, 834, 1112 and 1440 px.

## 5. Who does what

| Agent | Owns in this work |
| --- | --- |
| Codex | The design: samples in `design/samples/2026-12-one-product/**`. After the gate: structure, CSS and page composition under `apps/web/src/app/(auth)/**`, `apps/web/src/components/auth/**`, `apps/web/src/app/account-access.css`, `apps/web/src/app/onboarding/**` and `components/onboarding/**`. The same layers for the parent, caregiver, family, teacher, therapist, `(staff)`, `(iep-workspace)`, facilitator, assessment, assessment-request, profile-review and adult-workspace app folders and their component folders, plus `components/gate3/**` and the marketing folders already in Codex's lane, and the platform admin login frame. Tokens and primitives as before. Phase 0 items S2, S4, S6 and S8, and the screen half of S3 and S5 |
| Devin | The data and the rules: `services/**` for identity, IEP, assessment, comms (email layout) and reports (PDF). Web server logic for these surfaces under `apps/web/src/lib/**` and `apps/web/src/server/**`: role map and role homes after the owner's answer, read hooks and their failure states, time and date formatting. Contracts, Gate B proposals, and fixtures for the adult browser lanes. Phase 0 items S1, S3, S5 and S7 |
| Antigravity | Mobile and behaviour: everything in `apps/mobile` for sign-in, family, educator, IEP and assessment screens. On web: state, focus, keyboard and touch in the access frame and the two workspace shells, form and dialog behaviour, and tables at 390 px. Interaction hooks in new files, `e2e/tests/ui/adult-input-*.ui.spec.ts`, and the Maestro flows that touch changed screens. Phase 0 item S9 |
| Lead | Flags, manifests, workflows, CI checks and their coverage, visual baselines, the claims registry with the owner, any change to `packages/admin-ui`'s charter or a new workspace package, Clerk configuration (with the owner's approval), pull requests, staging, release, the owner gate |

Shared files: in shell and frame files Codex owns structure and CSS, and Antigravity owns state, focus, keyboard and touch. Read hooks are Devin's. Message catalogues follow SHARED-BRIEF rule 7. Any file outside these lanes goes under "Requests for the lead".

## 6. Phases and gates

| Phase | Codex | Devin | Antigravity | Lead |
| --- | --- | --- | --- | --- |
| **0 · Stop the harm** (now, existing tokens) | S2, S4, S6, S8; the screens for S3 and S5 | S1, S3, S5, S7 | S9; the same fixes on mobile where the same screen exists | Apply the owner's claims answers (section 8 items 14 to 17); schedule Phase 0 after the release blockers in `../lead-status.md` |
| **A · Design, maps, specification** (no product code) | Samples for every frame, pattern and document | Role and route map; data inventory; IEP plane map; documents proposal; Gate B proposals; fixture plan | Interaction specification; mobile parity map; test plan; review of Codex's samples | Record D15; extend the checks; prepare the gate page; send the legal items to the owner |
| **Gate (owner)** | | | | One page: the samples at four widths and in Arabic, and the choices in section 8 with a recommendation for each. A contract or schema change also needs Gate B |
| **B · Build** (behind the area flags, in this order) | 1 shared patterns, 2 access, 3 family, 4 educator and the learner record, 5 IEP and assessments, 6 public site, 7 document designs | Data and contracts for each step, ahead of Codex | Mobile parity and web behaviour for each step, after Codex lands its structure | Flags, baselines, integration after each step |
| **C · Verify and release** | Fixes from review | Fixes from review | Device and assistive technology pass | Staging evidence, pull request, production with the owner's approval; removal of duplicates after one release without rollback |

### Phase 0 items

| Item | Finding | Owner | What |
| --- | --- | --- | --- |
| S1 | ED-1, ED-2 | Devin | The refusal page never links back into the area that refused the person. It names the area, explains in the catalogue's words that the workspace is not set up for their role, and offers sign out and a help contact. Interveners and school nurses get the same translated page instead of a thrown English error. Who is admitted does not change until the owner answers section 8 item 7. For this item Devin's lane includes the behaviour of `components/shell/RoleDenied.tsx` |
| S2 | FA-4 | Codex | "With support" shows only the share mastered with support, or the label says plainly that it includes independent work. A test pins the arithmetic |
| S3 | FA-5, ED-19 | Devin, then Codex | Family and educator reads report failure separately from empty, including where `degradeSetupToEmpty` turns an unreachable service into an empty list. The screens render the unavailable state with retry. Never zero, never "add a learner" on a failure |
| S4 | IA-1, IA-3 | Codex | Remove "Live", "real time" and "Applied in lessons" until a data path proves them (DV2-1 and DV2-2), in all ten locales |
| S5 | IA-2 | Devin and Codex | Switching off an accommodation in the plan in force needs a confirmation that names the accommodation and the learner, a reason, and a record of who and when in the plan's history. If storing the reason needs a migration, Devin stops and proposes it (rule 9); the confirmation ships regardless. Whether it also needs an amendment and notice is section 8 item 19 |
| S6 | IA-5, IA-4, AU-8 | Codex | The consent card lists every change (with "Show all"), marks AI-proposed changes, and gives Decline the same weight as Approve. The legacy parent IEP's strings move into the catalogue with the English source; other locales wait for the owner's answer on consent wording (item 18). The consent checkbox border reaches 3:1, and links say they open a new tab |
| S7 | AU-2, AU-9 | Devin | A failed district sign-in keeps its error and never lands on the learner picker. The parent Security tab uses the Clerk security panel for Clerk accounts, as mobile already does |
| S8 | MT-3 | Codex | The public lesson demo carries a "Preview" label in every locale |
| S9 | IA-9, IA-10 | Antigravity | Mobile IEP create keeps on the device every entry the server did not save, and says which ones still need entering on the web (`apps/mobile/src/screens/IepCreate.tsx:146-172`). On a tenant still on the legacy plane, the mobile IEP screens explain in plain words that the plan opens on the web, with a link, instead of the "Canonical IEP records are not enabled" message |

## 7. Done means

- [ ] Every Phase 0 item has a test that fails on the base and passes after the fix.
- [ ] Every provisionable role signs in and lands on a page it may use. A test per role proves it.
- [ ] Each adult role meets one home, one shell and at most five primary destinations, the same on web and phone.
- [ ] Sign-in, onboarding, family, educator, IEP, assessment and public screens use the official logo, ink primary actions, the blue focus ring and Inter, with violet in at most one place per screen. Each converted folder is in the raw-colour check and the logo gate.
- [ ] No failed read shows as zero, empty or "none". Every figure names its source and time. Every chart has a table.
- [ ] Evidence shows its support level, observer and date. AI content is marked and decided by a named adult. Nothing in force changes from one tap.
- [ ] No adult or public screen shows a tutor as a character of its own: tutors appear only as the subject help behind the Cloud Coach. The claims gate covers every public folder.
- [ ] Every string, including PDFs and emails, comes from the catalogue in ten locales. Arabic renders correctly on screen and in PDFs.
- [ ] Mobile renders Inter, ink adult actions and the same destinations as web.
- [ ] Visual baselines exist for each frame at 390, 834, 1112 and 1440 px and in Arabic, refreshed from the approved build only.
- [ ] Duplicates are removed or have a removal date recorded by the lead: legacy sign-in, orphan staff homes, extra IEP screens, the adult workspace for families if the owner agrees, dead marketing pages (the six parent quotes stay in the case-study data, item 16).
- [ ] No gate was weakened.

## 8. Open choices for the owner

The lead asks these at the gate, with the recommendation first, and records each answer in `../DECISIONS.md` D15. Items 18 to 27 need counsel or a clinical lead, so the lead sends them as soon as Phase A opens. The owner answered items 14 to 16 and the photo part of item 17 on 2026-12-14; the answers replace the recommendations below.

**Design (decided with the samples)**

1. Sign-in primary action: ink, as D1 says for adult actions, with the logo as the brand moment and violet kept for the selected learner (recommended). The alternative is violet as the one brand moment, as the V2 access redlines specified.
2. Family workspace: one shell for parent, caregiver and family with four destinations: Home, Progress, Plan, Messages (recommended). The alternative is five, adding Care team or Reports.
3. Educator workspace: at most five destinations per role, as in section 3.5 (recommended).
4. Text: 16 px body everywhere, with 14 px only for metadata and secondary table columns (recommended). The alternative is 14 px body in dense professional tables.
5. Shared parts: let the adult workspaces use `packages/admin-ui`'s states, source line, chart frame, count tiles, table header, status pill and tabs, with KPI cards staying admin-only (recommended). The alternative is copying the patterns into the workspace primitives.
6. Public site: approve a new marketing sample set (official logo, subjects, Cloud Coach, ink calls to action) before the rebuild. This is required, not optional (MT-2).

**Product and access**

7. Where support roles belong: case managers and counselors in the therapist shell, paraprofessionals and interveners in the teacher shell, school nurses in the therapist shell, each with a scoped destination list (recommended starting point, confirmed against Devin's role map). Until then, should provisioning of interveners and school nurses be paused?
8. Learner names on teacher and therapist homes: allowed, since these adults are the learner's own team, but never on a screen meant for projection (recommended). The alternative is the D14 rule: no names on any home.
9. The adult workspace: retire it for families and fold its jobs into the learner record and the family Plan (recommended). The alternative is restyling and keeping it.
10. Legacy sign-in: retire `SigninForm`, `UnifiedStart`, the per-method screens and the mobile legacy screens after one release on the access frame, and end dual mode then. Fold `/signin/district` into the access frame with organisation SSO discovery (recommended). The alternative is keeping a separate district door.
11. Streaks leave adult screens, and families see progress per subject with no single overall figure (recommended, follows D11 item 3B).
12. The therapy session record: one system for sessions, notes and minutes. Which one is canonical, the family-service sessions or the IEP service deliveries?
13. The brand name in text and alt text: "Aivo Learning", as D11's "official Aivo Learning branding" suggests, or "Aivo". It is never "AIVO".

**Public claims (owner answers, 2026-12-14)**

14. **Tutors stay, reworded.** Owner: "Tutors remain but they are scoped behind the Aivo Cloud Coach so we just need to reword them." The tutor claims are reworded, not withdrawn, and `/tutors` is not redirected. On the public site the Cloud Coach is the one character, and the tutors are described as the subject help behind it that learners meet in homework help (D12 items 3 and 8). No tutor appears as a character of its own, and D12's copy rules stand, so "14 subject tutors plus a Cloud Coach" does not return. Codex drafts the wording in the marketing samples, the owner approves it at the gate, and the lead rewrites `tutor-count` and `subject-count` to match. `subject-count` must also agree with the launch matrix, which withdrew "16 subjects" (MT-5).
15. **The pilot figures stay.** The lead adds a `pilot-summary` record to `packages/public-claims-registry` in the same change that brings `components/gate3` under the claims gate. The record has an owner, the wording with today's caveats (families chose to take part, the measures are Aivo's own, there was no comparison group), the source of the figures and a review date. The pages render the figures through it. The source must be named exactly: the page says the averages were measured in the pilot, while the case-study data package describes its numbers as digital-twin telemetry calibrated to pilot aggregates. The lead asks the owner which report the averages come from. The modeled examples and the learning-area chart keep their "modeled" and "simulated" labels, and `efficacy-metrics` stays withdrawn.
16. **The six parent quotes stay, and their consent record stays off the system.** Owner: "we have the record but we dont want to put it on the system." The quotes are records PT-01 to PT-06 in `packages/case-study-kit/data/public_case_study_payload.json`, and they stay there when the dead pages go, so nothing needs to move. The existing `ParentAccounts` path already fits the owner's answer: it publishes a parent account only when its status is `VERIFIED_GUARDIAN_CONSENT` or `DEIDENTIFIED_GUARDIAN_RELEASE_ON_FILE` and it carries a real hash of the consent record, never the record itself. Today all six are marked `COMPOSITE_PILOT_FEEDBACK_PREVIEW` with placeholder hashes, and the code says a composite is not a parent's account. So before a quote is shown, the owner confirms that it is a real parent's own words and supplies the hash of its consent record, computed off the system. The lead then changes that record's status and hash. A quote the owner cannot confirm stays unpublished.
17. **The photos stay; the robot portraits are decided at the gate.** Owner: "We own the rights to the photos." The photographs of children in `public/gate3` may be used in the rebuild. Whether the robot tutor portraits stay is still open. Item 14 says no tutor appears as a character of its own, which points to removing them (recommended). Codex's marketing samples show the Cloud Coach leading, and the owner decides on the portraits there.

**Legal and clinical (the owner with counsel; nothing is built that assumes an answer)**

18. The consent wording, and the languages it must exist in before a family can sign.
19. Turning off an accommodation in the plan in force: must it go through an amendment and prior written notice, with the parent informed or agreeing?
20. Must families get a readable copy of the IEP in their language?
21. Who translates prior written notices, and should sending be blocked when no translation exists?
22. Caregivers and the IEP: V2 says caregivers never see the plan, but today's caregiver page lets them read and acknowledge it. Keep, change or remove?
23. Should platform administrators be able to approve a learner profile revision?
24. Does an IEP item that began as an AI suggestion keep that origin permanently?
25. The support-level vocabulary: did it alone, with a prompt, shown how, not yet observed. Is "with reminders" the same as "with a prompt"? Is physical assistance its own level?
26. Do therapists propose while only the case manager changes the plan, on both planes?
27. When do production tenants move to the canonical IEP plane? This decides whether IA-1, IA-2, IA-4 and IA-10 are fixed in the legacy screens or retired with them.

**Documents**

28. The font for server-made PDFs and emails in ten locales: Inter plus an open-licence family for Arabic and other scripts, shipped as asset files (recommended).
29. Should auth and invitation emails be localised now, and in which locales first? Who owns the look of Clerk's code emails and hosted pages?
30. Which CAPTCHA mode is acceptable for family sign-up, given switch and screen reader users?

## 9. Reports

Each agent appends to its own report at the end of each phase: `report-codex-one-product.md`, `report-devin-one-product.md`, `report-antigravity-one-product.md` in the handoff folder. Use the headings in `../SHARED-BRIEF.md`. State what was checked and what was not, with the command or screenshot that shows it.
