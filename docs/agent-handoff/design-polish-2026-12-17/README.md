# Design review across every role and journey (revised 2026-12-18)

Lead: Claude Code. Agents: Codex, Devin, Antigravity. Collaboration branch: `integration/design-polish-2026-12-17`, cut from `main` at `5acd13a7`.

Read `SHARED-BRIEF.md` before your prompt file. This file is the review and the target. The per-role detail is in `roles/`. Each agent's work is in `prompt-codex.md`, `prompt-devin.md` and `prompt-antigravity.md`; the lead's own work is in `LEAD.md`.

**What changed since the first version (2026-12-17).** The first review looked at the public site, sign-in and the component gallery, and found that buttons were drawn many ways. The owner then asked for more: every learner, parent, teacher, partner, district executive and platform admin should have a great experience, and every interface should be designed the same way across every journey. This version reviews every signed-in role on web and phone, adds a contract every screen must meet (section 4), adds the journeys the work is judged by (section 5), widens the owner's gate (section 8), and re-cuts the lanes by role (section 9). Findings DP-01 to DP-15 from the first version stand, in section 7.

## 1. What the owner asked

> "Ensure that every learner, parents, teachers, partners, district executives and platform admins have a great experience using Aivo. I need a deeper review of the design across all interfaces so that each interface is designed uniformly across all journeys."

Earlier the same day: the new design is good but rough at the edges, the buttons can be much better, and it must be market-ready and user-friendly.

## 2. How this review was done

- **Code, by role.** Six reviews at `5acd13a7`, one per group: learners (`roles/learner.md`), families (`roles/family.md`), teachers and school staff (`roles/educator.md`), district, school, special-education and partner admins (`roles/organisation.md`), platform admins with the help centre and shop (`roles/platform-admin.md`), and the building blocks across every app (`roles/system.md`). Each covers web and phone. The lead re-read the strongest claims in each and confirms them; corrections are noted in the files.
- **Screens, by role.** The web app was run locally with staging's design switches on (`infra/k8s/web/overlays/staging/kustomization.yaml:158-166`) and signed in as 13 roles with the development session cookie that `e2e/utils/session.ts` mints: learner, parent, caregiver, teacher, therapist, case manager, paraprofessional, community facilitator, district admin, school admin, special-education lead, partner (sponsor) admin and platform admin. Homes were captured at 390 and 1440 px, and 37 more journey pages at 1440 px, once with the switches off (what production shows) and once on (what staging shows). The new frames switch per organisation, so a session needs a tenant claim to see them. Selected captures are in `evidence/roles/`.
- **What the local run cannot show.** No back-end services ran, so most panels show their failure state. That is useful here, because failure states are part of the design and every role meets them, but it means the captures say nothing about how full screens look with real data. Not yet seen: staging itself, the platform-admin app running, and the phone app running. The lead captures those (`LEAD.md`, L2).

## 3. Verdict

Each piece of Aivo is close to good. The tokens already resolve to the approved D1 palette, the focus ring and type are chosen, the copy is honest about missing data, and several screens (the family plan, the special-education home, the new educator top bar) are well made. What stops it feeling like one finished product is that **every area was built with its own kit**, so a person moving through one task changes product on the way:

- With every switch on, signed-in people meet **seven frames**: the family top bar, the educator top bar (a different, floating design), the old sidebar (case managers, counselors, paraprofessionals, every IEP and `/staff` page, and parents' plan sub-pages), the organisation console (which falls back to an older console when a read fails), the guided-launch rail inside it, the black-and-grey platform console, and the learner shell (whose phone tab bar stretches across a 1440 px screen). There are twelve account menus and nine notification bells.
- **Eight button systems** on the web, **five `Button` components** on the phone, and 2,360 raw `<button>` elements; the primary colour depends on the wrapper a button lands in.
- **Seven designs for "this failed"** seen in one local session, and only one error boundary in the whole web app, so a failure inside the IEP workspace removes the frame and the way back.
- **Thirteen-plus kits** for loading, empty and error states; **190** badge or chip definitions; **336** card, panel or tile components; tables that almost never sort or paginate.
- **Only two of the four type weights in use actually ship**, so 4,244 headings and labels set in semibold or extrabold all render bold.
- **On the phone, learners in grades 6 to 8 get a dark purple and amber product** while every other learner, and the web, are light.

None of this needs a new visual direction. D1 is right. The work is to finish one kit, put every role's journeys on it, and stop the drift with a guard.

## 4. The one-product contract

Every screen for every role meets these rules. Codex brings samples of each to the owner at Gate P (section 8); after the gate they are the specification. Where a rule repeats an owner decision, the decision is named.

**UC-1 Two frames, one anatomy.**
- *Workspace frame* for learners, parents, caregivers, teachers, therapists, case managers, counselors, paraprofessionals and facilitators: one full-width top bar, logo left, at most five destinations from `packages/nav-registry` (D15 choices 2 and 3), and on the right the learner switcher where it applies, notifications, help, language and account. Phones show the same five destinations as a bottom bar. The learner variant keeps the same anatomy with 64 px targets and no notifications.
- *Console frame* for district, school, special-education, partner and platform admins: a grouped sidebar of 256 px that collapses to a 72 px rail, and a top bar with organisation, search, notifications, help and account (D14). Phones use a drawer.
- Both frames share one account menu, one bell, one avatar, one language picker and one current-page style: ink text on a light violet tint with a 3 px violet marker, never underlined.
- Every route in an area renders that area's frame, including loading, error and denied states. No area falls back to an older frame when a read fails.

**UC-2 Page anatomy.** Breadcrumbs (console only), then one `PageHeader` (optional eyebrow, one `h1`, one line of lede, at most one primary and two secondary actions), then one notice slot, then content. Nothing renders above the `h1` except breadcrumbs. Requests, invitations and "next steps" belong in the home's attention list, not above the title.

**UC-3 Actions.** One button family (Gate P questions P1 and P2). One primary per view. Primary first in reading order. Destructive actions use the danger variant and the confirm dialog (UC-9).

**UC-4 Selection.** Violet means selected or current, and nothing else (D1: violet in at most one place besides the brand).

**UC-5 States.** One kit for loading, empty, error, denied and offline. A loading skeleton matches the layout and never shows beside an error for the same panel. An error says what failed and what still works, offers "Try again" as the primary and "Get help" as the secondary, and shows a reference code in small text; it never shows a raw status code or "Unavailable" as its only body. A failed read never shows zero or an empty list. An empty state has a title, one sentence and one action.

**UC-6 Figures and tables.** One `KpiCard` (value, change against the previous period, source and time). One period control in the page header, carried in the URL. Times in the organisation's time zone, labelled. One `DataTable` with sorting, filter chips, search, pagination, a sticky first column on phones, a row-action menu, and bulk selection where bulk actions exist.

**UC-7 Forms.** One field kit (label, hint, error) around input, select, textarea, checkbox, radio, switch and date. Errors sit under the field and are summarised at the top on submit. Two save models only: settings save with a Save button and an unsaved-changes guard; long documents such as an IEP save automatically and show a save-status chip.

**UC-8 Feedback.** One `Notice` (info, success, warning, danger) and one `Toast`; an undo toast for reversible actions.

**UC-9 Dialogs.** `Modal`, one `ConfirmDialog` with a destructive variant (type the name to confirm an organisation-wide action), `Drawer`, and menus, all trapping focus, closing on Escape and returning focus.

**UC-10 Status.** One `Badge` with the status tones from the tokens, in sentence case, with an icon and translated text.

**UC-11 Tokens.** D1 colours; ink adult actions; focus `#1649AD`; Inter at 400, 600 and 700 (Gate P question P8); one type scale with 16 px body text (D15 choice 4) and 12 px as the floor; four radii (12 px controls, 20 px cards, 24 px sheets, pills only for chips, badges and filters, as P2 recommends); two shadows; the spacing scale. Adult targets 48 px with a 44 px floor; learner targets 64 px (D11). No hex literals or Tailwind palette colours in product code.

**UC-12 Words.** One glossary (P10): one word for each concept across roles, one greeting rule ("Good morning, {display name}", no emoji, never a first-word split), translated in all ten locales, no internal codes or designer notes on screen.

**UC-13 Learners.** The same tokens for every grade band and both platforms. Age changes type size, target size, density and reading load, never the palette. One Help button with D12's closed set. No scores, percentages, traffic-light colours or XP (D11).

**UC-14 Phone.** A native twin for each part in `apps/mobile/src/components/mobile-foundation`, the same destinations as the web from the registry, the same words.

### The check every screen passes

1. The area's frame, with the current item marked.
2. The title comes first; one `h1`.
3. One primary action from the button family.
4. Violet only for the selected or current item.
5. States from the kit; no failure shown as empty or zero.
6. Tables, forms, dialogs and chips from the kit.
7. Tokens only: no hex, no palette classes, three weights, four radii.
8. Visible `#1649AD` focus; 48 px targets (44 floor), 64 for learners.
9. Words from the glossary, translated, no internal codes.
10. Works at 320 px, at 200 % zoom and in Arabic.

## 5. The journeys the work is judged by

The owner asked for uniform design across journeys, so the work is accepted journey by journey, not page by page. Each journey is walked end to end at 390, 834 and 1440 px on the web, and on the phone where the role has the app, and every screen in it passes the check above. Devin's fixtures (D3) supply the accounts; the lead walks them on staging.

| Role | Journeys |
| --- | --- |
| Learner | Sign in with a PIN → Today → start a subject → ask for help → finish → My work → leave through the grown-ups screen |
| Parent | Sign up → add a child → consent → first lesson; daily check of progress; read and answer a plan change; message the teacher; invite a co-parent or caregiver; change plan or billing |
| Caregiver | Accept an invitation → home → progress → messages |
| Teacher | Today → my class → one learner's record → assign work → review submissions → write an IEP progress note → message a parent; show a screen to the class |
| Therapist | Today → caseload → log a session → goal data → answer an IEP input request |
| Case manager, counselor | Caseload → open a learner's IEP → prepare a meeting → send a notice |
| Paraprofessional | Sign in → read-only learner list |
| District executive | Accept the invitation → set up (SSO, roster) → home → an attention item → a school → board report export |
| School admin | Home → staff and learners → classes → a support case |
| Special-education lead | Home → plan review queue → one learner's plan |
| Partner | Home → seats and vouchers → impact report → renewal |
| Platform admin | Sign in with MFA → home → find an organisation → suspend it with step-up → see the audit trail → support session |

## 6. Findings across roles

These are the problems that cut across roles; each role file has the detail. Severity: **P0** blocks "great and market-ready"; **P1** a visible polish or usability gap; **P2** clean-up. Evidence is at `5acd13a7`; captures are in `evidence/roles/`.

**XR-01 (P0) One person's journey crosses several frames.** The seven frames listed in section 3 differ in height, width, nav position and current-page style: the family top bar is flat and full width; the educator top bar is a floating rounded card; the old sidebar marks the current item with a filled pill; the console with a tint; the platform console with a black pill; the learner shell with a brand wash; and inside the family and old shells the current label is also underlined (`approved-frontend.css` underlines `nav [aria-current]`). A teacher who opens an IEP moves from the top bar to a 13-item sidebar and back (EDU-01); a parent who uploads a plan document lands in the old sidebar (FAM-04); a partner who presses "Manage" lands in the old console (ORG-06); a case manager never leaves the old sidebar and sees therapist navigation (EDU-02). Captures: `homes-parent-caregiver-therapist-casemanager.png`, `teacher-home-1440.png`, `district-home-1440.png`, `sponsor-home-1440.png`, `platform-handoff-1440.png`. Fix: UC-1.

**XR-02 (P0) Every home opens with something other than the page.** On the parent, caregiver, teacher and therapist homes, three kinds of block render above the title: `PreparationInvites` (an `h2` "Request activity", `components/prelearner/PreparationInvites.tsx:17-59`), one or two `AdultWorkspaceEntry` links into the retired workspace, and on the teacher home `LaunchEntry` (`app/parent/home/page.tsx:58-60`, `app/caregiver/page.tsx:16-20`, `app/therapist/page.tsx:16-20`, `app/teacher/page.tsx:19-27`). When the notifications read fails, an `h2` and a full error card come before the `h1`; on a phone that error card is the whole first screen for the learner, the parent and the teacher (`phones-learner-parent-teacher-district-390.png`). The parent home has no `h1` at all, and the third-party AI consent card sits above the Messages title (`parent-messages-1440.png`). Fix: UC-2.

**XR-03 (P0) "This failed" is drawn seven ways, and some failures remove the frame.** In one local session: a centred card with an ink "Try again" pill and an outline "Get help" pill (`components/states/ErrorState`); the teacher's "We couldn't load your classes", left-aligned, with the two buttons reversed, touching and of different sizes; the case manager's red-bordered card with a small "Retry"; the roster's "We couldn't load your roster" whose only body is "Unavailable"; the district console's yellow banners, dashed boxes and a red banner stacked on one page; the partner home's red "Unable to load sponsor dashboard (503)"; and a page with no frame at all. The last happens because the web app has one error boundary, `apps/web/src/app/error.tsx`, so an error thrown in a layout replaces everything: a teacher opening a learner's IEP got a lone card with no navigation when the IEP selection failed (`CutoverUnavailableError`; the parent's IEP route returned HTTP 500), `teacher-iep-record-1440.png`. On the parent home the error card and the loading skeletons for the same page show together. Fix: UC-5, and an error boundary in each area's layout that keeps the frame.

**XR-04 (P0) The tokens choose the colour by wrapper, and half the type weights do not exist.** `--action-bg` is violet at the root and ink inside `.theme-workspace` and `.theme-warm`, but violet inside `.theme-cool`; the console's `ADMIN_*` classes, `AdminButton`, the phone's `MobileButton`, the help centre and the shop draw violet regardless (`roles/system.md`). Web ships Inter at 400 and 700 only (`packages/design-tokens/src/fonts/faces.css`, the phone likewise), so `font-semibold` (1,674 uses) and `font-extrabold` (2,570) both render at 700 and headings lose their hierarchy. Fix: UC-11 and Gate P question P8.

**XR-05 (P1) People are addressed differently on every home.** "Hi, Liam"; "Hi, Jordan Lee 💛"; "Good morning, Ms. Alvarez"; "Good morning, Dr." (the therapist greeting takes the first word of "Dr. Reyes"); no greeting and no title for parents; "Your workspace" for districts; "Special education overview"; "Sponsor Program"; "Case-manager command center". Top bars name the area as "Teacher", "Caregiver", "Therapist" or "case manager" in lower case. Avatars are green, violet gradient, violet, ink or plain depending on the shell. Fix: UC-12 and one `Avatar`.

**XR-06 (P1) Sign out, language, help and notifications move between roles.** Sign out sits in the top bar for case managers, in the account menu elsewhere, behind a grown-ups screen for learners on the web and one tap on the phone; the language picker is a chip, a link in the family plan frame, or an icon; help appears in the partner console's top bar only; notifications appear for parents with the switch off and for admins, not in the educator top bar. Fix: UC-1.

**XR-07 (P1) On phones, adult homes spend the first screen on chrome.** The district home at 390 px shows a title, two chips, a status pill, period chips clipped at the edge ("Sch"), two buttons and a long banner before any content; the parent header holds five round controls; the learner's tab bar keeps five equal cells across a 1440 px desktop. Fix: UC-1 phone header, the period control as a select on phones.

**XR-08 (P1) One concept, many words.** Learner, student, client and child; Plan, IEP, Living IEP; Virtual Brain, Main Brain, Brain Clone and learning profile; partner, sponsor and funder; Today and Home; Caseload and Clients; "Add a learner" opening "Provision a learner"; "licences" and "licenses". Six component-local string files sit beside the catalogues. Fix: UC-12 and Gate P question P10.

**XR-09 (P1) Figures and times follow no single rule.** The special-education home prints UTC ("Dec 18, 2026, 12:58 AM UTC") while other homes print local time; 0 of 21 stat strips pass a source; reporting periods differ by page and do not carry between pages; about 20 platform pages show figures without source or time (ORG-10, ORG-11, OPS-09). Fix: UC-6.

**XR-10 (P1) Production users see the old frames.** Each new frame is behind a switch that is off in production and resolves per organisation. With it off, the parent sidebar shows eight entries and the teacher's eight (`parent-home-switch-off-1440.png`, `teacher-home-switch-off-1440.png`). Polish applied only inside the new frames reaches production users only when the owner switches them on (D23); polish applied to shared primitives reaches everyone at the next deploy (Gate P question P3).

**XR-11 (P1) Destructive and high-stakes actions are confirmed in at least five ways, or not at all.** No confirmation for deleting an assignment, removing an accommodation from an IEP draft, ending a live class, revoking a facilitator's scope, or requesting a partner renewal; elsewhere a dialog, a second tap, a changed label, a review panel, a three-character reason for suspending a whole organisation, or a typed keyword (EDU-09, ORG-04, ORG-05, OPS-04). Platform step-up is not a dialog at all (OPS-03). Fix: UC-9.

**XR-12 (P1) Lists and tables do not behave the same.** One of 78 console tables sorts and three paginate; staff tables never sort; the same job is a table for teachers and a card list for therapists and case managers; two `AdminDataGrid` copies exist (web and platform-admin). Fix: UC-6.

### Per role

| Role | P0 | What most needs fixing | File |
| --- | --- | --- | --- |
| Learner | LRN-01 to LRN-05 | Grade 6 to 8 phone product is dark purple and amber; scores and XP on learner screens; the design swaps old and new mid-lesson because the switch is read in the browser; tutors instead of subjects (D12); kindergarten on an older design | `roles/learner.md` |
| Parent, caregiver | FAM-01 to FAM-04 | Inviting a co-parent only works through the retired workspace; that workspace is still the first thing on both homes; the four destinations hide 13 tabs and 12 menu items; plan sub-pages switch to the old sidebar | `roles/family.md` |
| Teacher and staff | EDU-01 to EDU-03 | The frame changes when an IEP opens; case managers and counselors are refused on their main task; no page for one learner's record | `roles/educator.md` |
| District, school, special education, partner | ORG-01 to ORG-04 | Only the special-education home is rebuilt; the district first screen does not answer "how are we doing"; the v2 home loses its colours under the new frame; the partner console is one English-only page | `roles/organisation.md` |
| Platform admin | OPS-01 to OPS-03 | The new console is black and grey, not D1; three shells and two nav structures; step-up is not a dialog | `roles/platform-admin.md` |
| Help centre, shop | none | Own headers, violet pills and focus, shop English-only | `roles/platform-admin.md` |
| All apps | | Building blocks, counts and the canonical choice for each | `roles/system.md` |

## 7. Findings from the first version (2026-12-17)

These stand. Line numbers are at `5acd13a7`.

### Buttons and controls

**DP-01 (P0) Eight button systems on the web, five on the phone.** The same primary action appears as the shared primitive (ink, pill or 16 px, 48 px; `components/primitives/Button.tsx`, `Primitives.module.css:64-106`); staff IEP `bg-action` (ink inside `.theme-workspace`, violet elsewhere; `components/staff-iep/ui/StaffPage.tsx:18-24`); marketing inner pages and the lesson demo forcing the old violet `#6836aa` (`MarketingSurface.module.css:297`, `gate3/Shell.module.css:264`); `AdminButton`'s violet gradient (`components/admin/ui/AdminButton.tsx:22-32`); the public site's 14 px radius at 54 px (`PublicSite.module.css:65-71,104`); the cookie banner's 12 px pill (`ConsentBanner.tsx:76-91`); the learner stage's own tokens (`LearnerStageFrame.module.css:122-145`); and unstyled buttons in `gate3`. Heights in use: 36, 40, 44, 48, 52, 54, 56 and 64 px. On the phone five components are each called `Button` (`apps/mobile/src/preparation/Parts.tsx:199`, `components/lessonShellWholeLearnerShared.tsx:62`, `components/learning-experience/ui.tsx:29`, `components/mobile-learner-auth-b/lx.tsx:34`, `components/stage/band/p7NativeUi.tsx:48`).

**DP-02 (P0) The shared button has no finished states.** Hover only underlines the label, on filled buttons too (`Primitives.module.css:102-106`; `auth/AccessFrame.module.css:49-52`); no pressed state or transition; disabled keeps the fill and adds a dashed border (`:96-101`); the loading icon does not turn (`Button.tsx:67`), loading turns the border dashed, and a link button ignores `loading` (`Button.tsx:73-82`); `secondary`, `outline` and `ghost` look the same, as do `primary` and `dark` for adults; `sm` and `md` are the same height; `danger` has no states (`Button.tsx:50`). `evidence/gallery-buttons-1440.png`.

**DP-03 (P1) Selected states are drawn four ways** (filled violet segment, tinted chip with a check, white chip with underlined violet text, violet outline, violet underline tabs), and a dashed border means both "disabled" and "AI proposal" (`evidence/gallery-adult-workspace.png`).

**DP-04 (P1) Neighbouring icon buttons do not match** in the public header (`PublicSite.module.css:119`).

**DP-05 (P1) Controls below 44 px:** `STAFF_QUIET_BUTTON` 36 px (`StaffPage.tsx:22`) and 36 or 40 px controls in `iep-canonical` (7 files), `admin` (9), `learner/lesson-shell` (4), `staff-iep` (4), `home` (3), `learner/stage` (2), `family-iep/engage` (2). The role files add more (LRN-10, EDU-13, OPS-12, HLP-03, SHP-03).

### Sign-in

**DP-06 (P0)** Violet appears in six places on sign-in while the sign-in button is ink; the eye lands on "Adult" (`evidence/signin-1440.png`).

**DP-07 (P0)** The school sign-in button stays disabled at 50 % opacity until an email is typed, with nothing saying why (`auth/SigninForm.tsx:167-175`), and a second link for school staff goes elsewhere (`:186-190`).

**DP-08 (P1)** At 390 × 844 the sign-in button starts below the fold, after the four-role list (`evidence/signin-390.png`).

### Public site

**DP-09 (P0)** The home page never says what Aivo is or who it is for, and shows no proof (`public-site/Home.messages.json:6`; `evidence/public-home-1440.png`).

**DP-10 (P0)** No sign-up action in the header or on the home page; on phones "Log in" is a full-width dark bar above the hero (`PublicSite.tsx:56-59`; `PublicSite.module.css:143-145`).

**DP-11 (P1)** The footer is eighteen ungrouped links with no logo or copyright line.

**DP-12 (P1)** The cookie banner has 12 px text and its own button styles, and covers content on phones (`ConsentBanner.tsx:66-67`).

### System and gallery

**DP-13 (P1)** 1,572 hex literals in 169 web files; the old forest `#143f35` and violet `#6836aa` remain in the adult workspace, marketing inner pages and the lesson demo.

**DP-14 (P1)** The gallery (`/design-system`) teaches the old system: Fredoka and Nunito labelled as the type, cyan and amber as brand colours, a developer note in its header, and an invisible session-timeout card (`components/states/Banners.tsx:84-90`). It also omits the kits production actually uses (`roles/system.md`).

**DP-15 (P2)** `overflow-wrap: anywhere` (`PublicSite.module.css:9`, `AccessFrame.module.css:14`) can break labels mid-word at 320 px, at 200 % zoom or in long translations; Antigravity checks.

## 8. Decisions for the owner (Gate P)

Codex brings samples for these before any change to the look. Work that only brings a screen to an already-approved value (D1 colours, the blue focus ring, Inter, ink adult actions, no old palettes) and behaviour, accessibility, honesty and copy fixes do not wait (`SHARED-BRIEF.md` rule 6).

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| P1 | Colour of an adult primary action | a) ink, as D1; b) violet | **a.** Give ink real hover, pressed, disabled and loading states; violet then means "selected". |
| P2 | Shape of actions | a) 12 px rounded rectangle for actions, pills only for chips, badges and filters; b) pills everywhere | **a.** Learner screens keep 64 px targets on the same shape. |
| P3 | Shared-primitive fixes change screens with the switches off, so production on its next deploy | a) yes, everywhere; b) only behind the switches | **a.** They fix defects, and they are the only polish that reaches production users before switch-on (XR-10). |
| P4 | What the home page says | three options from Codex, every claim through the public-claims registry | The owner picks one. |
| P5 | Two frames: a workspace top bar for learners, families and educators, and a console sidebar for organisation and platform admins (UC-1) | a) yes; b) one frame for all | **a.** Sidebars suit forty-page consoles; top bars suit five destinations. Both share one header anatomy. |
| P6 | The platform console's black-and-grey palette (on in staging only, with `AIVO_PLATFORM_CONTROL_PLANE_V2`) | a) replace it with D1; b) keep it for operators | **a.** Operators are Aivo staff, and one product means one palette (OPS-01). |
| P7 | The phone's grade-band colour themes for learners | a) retire them, one D1 palette, age changes size and density only; b) keep them | **a.** Today grades 6 to 8 get a dark purple and amber product and switch between dark and light inside one journey (LRN-01). |
| P8 | Type weights | a) ship Inter 600 as a third weight, as font files (D15 choice 28); b) remove semibold and extrabold from the code | **a.** Headings need three steps; files are assets, not a runtime dependency. |
| P9 | Where the shared parts live | a) a new internal workspace package, `packages/ui`, used by web, platform-admin, help centre and shop, with native twins in the phone app; b) keep the web primitives and copy them | **a.** It is the only way the four apps stay the same. It is internal code, not a third-party dependency. |
| P10 | Glossary | Codex drafts it: one word per concept (for example learner for every adult screen; Plan for families and IEP for staff; learning profile for Virtual Brain, Main Brain and Brain Clone), and one name for the partner area | The owner approves the list. The partner area needs a name: "Partner" (the owner's word) or "Sponsor" (D14's). |
| P11 | Access changes this review found | EDU-02: let case managers and counselors open the IEP record they manage, in the educator frame | **Yes,** with a test that sessions issued today still work (D15 rule on admission). |

## 9. Who does what

Lanes are cut by role, so each agent owns whole journeys and the people in them see one hand at work.

| Lane | Agent | Roles and surfaces | Prompt |
| --- | --- | --- | --- |
| System, families, educators, public | Codex | Gate P samples; the shared kit and tokens; the workspace frame; every parent, caregiver, teacher, therapist, case-manager, counselor, paraprofessional and facilitator screen on the web; sign-in; the public site, help centre and shop | `prompt-codex.md` |
| Learners, phone, access QA | Antigravity | Every learner screen on web and phone; the phone app for every role; native twins of the kit; keyboard, focus, target size, zoom, right-to-left and the journey checks | `prompt-antigravity.md` |
| Consoles, data and guards | Devin | The console frame; district, school, special-education and partner consoles; the platform-admin app; figures, periods and provenance; fixtures for every role; proof for the public site; school sign-in lookup; the drift ratchet | `prompt-devin.md` |
| Lead | Claude Code | Switches, access changes, staging captures and walkthroughs, Gate P, baselines, workflows, assembly, the pull request | `LEAD.md` |

## 10. Order

1. **Phase 0, now, no gate.** Harm, honesty and conformance to approved decisions: scores and XP off learner screens (LRN-02), the learner switch decided on the server (LRN-03), streaks and overall figures off adult screens (FAM-05), the step-up dialog and the "Enterprise" fallback (OPS-03, OPS-05), the console colour variables (ORG-03), confirmations for destructive actions (XR-11), area error boundaries that keep the frame (XR-03), the home blocks moved below the title (XR-02), the blue focus ring and D1 palette in every area, controls raised to the floor, and the first version's no-gate items. Fixtures and the ratchet. Journey checks written against today's behaviour.
2. **Gate P.** Codex's samples of the contract go to the owner through the lead with questions P1 to P11.
3. **Phase 1, after Gate P.** The kit in its agreed home; the two frames (workspace by Codex, console by Devin); native twins (Antigravity).
4. **Phase 2.** Journeys moved onto the kit and frames, one journey per commit series, in this order: frames, families, learners, educators, organisation consoles, platform console, public site, help centre and shop.
5. **Phase 3.** Every journey in section 5 walked at 390, 834 and 1440 px and on the phone; the ratchet at zero for each converted folder; the lead captures staging and opens one pull request; the owner looks on staging before production.
