# D23: the owner gates, in one place (2026-12-15)

From the lead, for the owner. Written at about 22:00 UTC on 15 Dec from the record on the integration branch and from GitHub as it stood then. Nothing was run on staging or production to write it.

**How to answer.** Each question has an id (A1, B1.3, D4 and so on). "As recommended" for a whole group is a complete answer wherever every question in it has a recommendation. A question marked **no recommendation on file** needs your own answer; the lead does not fill it in. The lead records each answer in your words in `DECISIONS.md` under its decision and in `lead-status.md`, "Owner decisions", with the date.

**What an answer does not do.** No answer here approves a production run, a switch line in staging or production, a setting, a secret, a migration run or the removal of an old screen. Each of those comes to you as its own line when it is ready (D21, rule 11).

**The order matters.** Group A and Group B open building. Group C goes to other people through you. Group D is the release path. Answering A and B alone already lets the agents start.

---

## Answered by the owner, 2026-12-15

After the lead's review of the release path, the owner wrote **"all approved"**, and in the next message **"follow all your recommendations"**. Read together as "as recommended" for every question below that had a recommendation on file. The groups below are kept as they were asked.

| Id | Outcome |
| --- | --- |
| A1 | As recommended: surfaces 1 to 5 are the cutover; 6 and 7 keep their own gates |
| B1.1 to B1.12, B1.14, B1.17, B1.28, B1.29, B1.30 | As recommended, each the option listed |
| B1.6a | Taken as confirmed: "approved as built" |
| B1.B1, B1.B2 | Approved as recommended, and as the Gate B line for each change |
| **B1.13** | **Open.** No recommendation was on file. Areas 2, 6 and 7 of D15 wait on it |
| B2.1 | As recommended, with the three conditions. The query on sponsor vouchers (D4.3) comes with its exact text before it runs |
| B2.2, B2.3, B2.5 | Confirmed; the first of Devin's options; the four choices stand |
| **B2.4** | **Open.** No recommendation; nothing is built for it |
| B2.6 | Falls away: B2.1 is answered as recommended, so no separate sponsor switch |
| B3.1 | Option 1: D14 choice 4 is kept; the control plane stays unset |
| B4 | Nothing to answer until Devin's DV2-7 proposal exists |
| **B5.1** | **Not given.** It is your own answer read back, not a recommendation; the record stands as it was |
| B5.2 | As recommended: guardian phone values are omitted |
| B5.3 | The rule is recorded as restated. **Not given:** that nobody has been asked to seed the Clever values in production |
| B6.1, B6.4 | **Approved** ("all approved", to the lead's question naming both lines). **Note on B6.4, later the same evening:** the rule stands, but the commit that carries it has two defects the lead's reading missed (`lead-status.md`, "Corrected after a review of #607"); it goes back to Devin before it can merge |
| B6.2 | Nothing yet; it comes with Devin's proposal |
| B6.5 | The written proposal is wanted, and is now `switch-on/proposal-fixture-register-route.md` (recommendation: approve). The route is not approved until you answer that proposal **Answered 16 Dec: approved as written** (owner: "all approved, use Aivo Learning"). |
| **C2** | **Open:** the crisis resources list, for the clinical lead's review |
| **D1.1, D1.3** | **Open.** Each is your own act or had no recommendation: the Cloudflare Access check, run 472 |
| D1.2 | **Answered 16 Dec:** "keep media-worker held, record it as expected". Nothing is provisioned. The verdict still reports the hold until the owner answers B4a in `owner-decisions-2026-12-16.md` |
| D2 | As recommended: required reviewers on the `production` environment. Yours to set |
| **D3.1** | **Open.** No recommendation was on file |
| D3.2 | The lease fix goes in its own narrow pull request from `main`, when you say the fixes are in |
| D4.1 | Approved. Not run: no path from this session without a workflow run, and with B6.1 the count no longer decides anything |
| **D4.2, D4.3** | **Not run.** Each comes to you with its exact query before it runs |
| D5.2 to D5.6 | As recommended |
| **D5.7** | **Not settled:** a second maintainer's review, or your bypass once the required checks pass. The lead never bypasses |
| D6.1 | Yes, required on `main` as well. The ruleset change comes as its own line once the job is green |

What these answers open is in `lead-status.md`, "Groups A, B and D answered". They approve no production run, switch line, setting, secret, migration run or removal of an old screen.

---

## Group A: what "every switch on" covers

**A1. Which surfaces are in this cutover?**

| Surface | Switches | State today |
| --- | --- | --- |
| 1. Learner lesson and Studio | `AIVO_FEATURE_LEARNER_STAGE_V1`, `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`, the two `*_AIVO_UNIFIED_LEARNING_STUDIO` | Built. The stage needs the default mobile flows rewritten; the learner experience waits for D7; the Studio is on in staging for web |
| 2. District, school and sponsor consoles | `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` | Frame built; homes and the plan reviews queue page not built (D14 step 6) |
| 3. Platform console | `AIVO_PLATFORM_HOME_V3`, `AIVO_PLATFORM_CONTROL_PLANE_V2` | Home not built or wired; the control plane is held by your D14 choice 4 |
| 4. Sign-in, family, educator, IEP, public site | the five `AIVO_FEATURE_ONE_PRODUCT_*` | Not built (the D15 gate, B1 below) |
| 5. Parent home entry card | `AIVO_FEATURE_ADULT_EXPERIENCE_V2` | Built; one card |
| 6. Aivo Focus | D17 | Its gate is with you (`aivo-focus/gate/index.html`); Focus is out of scope for the release by the decision of 11 Dec |
| 7. Classroom sync (D16), staff console (D18), store release (D19), integrations (D20) | their own packs | D16 not opened; D18, D19 and D20 have choices open |

- **Recommendation** (the lead's, D23 choice 1): rows 1 to 5 are this cutover. Rows 6 and 7 keep their own gates and do not hold it back. The phone apps change only with a store release (D19).
- **Unlocks:** the scope of everything below. With rows 6 and 7 out, the Focus gate (15 choices and 14a) does not have to be answered for the cutover.
- **Who:** the lead records it; nothing is built on this answer alone.

---

## Group B: answers that unlock building now

### B1. The D15 gate (one product)

The page with the samples is `one-product/gate/index.html`. It lists each choice with its options and has a "Copy my answers" button; pasting that text to the lead is a complete answer to B1. The recommendation for each choice is the option the page lists first, from `one-product/BRIEF.md` section 8 or, where the brief gave none, from the lead's review (the page says which).

Already answered and not asked again: choices 14 to 16, the photographs in 17, and 18 to 27 ("Keep as is", 14 Dec). The rebuilt screens draw today's behaviour for 18 to 27 and need nothing from counsel.

| Id | Choice | Recommendation on file |
| --- | --- | --- |
| B1.1 | 1. Sign-in main button colour | Ink, logo as the brand moment, violet for the selected learner (BRIEF 8.1) |
| B1.2 | 2. Family workspace destinations | Four: Home, Progress, Plan, Messages (BRIEF 8.2) |
| B1.3 | 3. Educator workspace destinations | At most five per role, the same five on a phone (BRIEF 8.3) |
| B1.4 | 4. Body text size | 16 px, 14 px only for metadata and secondary table columns (BRIEF 8.4) |
| B1.5 | 5. Shared parts | From the admin console's shared package; KPI cards stay admin-only (BRIEF 8.5) |
| B1.6 | 6. Public site samples | Approve them as the basis for the rebuild (BRIEF 8.6: required before the public site is rebuilt) |
| B1.6a | 6a. Invitation journeys | Codex recorded your approval at `8d8a270d`; the lead was not present. Confirm "approved as built" (gate page) |
| B1.7 | 7. Where the five support roles work | Case managers and counselors land on the case workspace they can already open; paraprofessionals get a read-only list in the teacher shell; interveners and school nurses wait for their screens (the lead's recommendation on the gate page, after checking the role map against the code; it differs from the brief's starting point) |
| B1.7b | 7b. Pause provisioning of interveners and school nurses until their screens exist | Yes, pause (gate page) |
| B1.8 | 8. Learner names on teacher and therapist homes | Yes, never on a screen meant for projection (BRIEF 8.8) |
| B1.9 | 9. The separate adult workspace for families | Retire it for families; fold its jobs into the learner record and the family Plan (BRIEF 8.9) |
| B1.10 | 10. Earlier sign-in screens | Retire after one release on the new frame; the district door folds into it (BRIEF 8.10) |
| B1.11 | 11. Streaks and one overall figure on adult screens | They leave; progress per subject (BRIEF 8.11) |
| B1.12 | 12. The therapy session record that counts | Family-service sessions stay the record; minutes against the prescription only where the plan is on the new IEP service (the lead's recommendation on the gate page; the brief gives none; no data change) |
| B1.13 | 13. The name in text: "Aivo Learning" or "Aivo" | **No recommendation on file.** The samples use "Aivo Learning" **Answered 16 Dec: "Aivo Learning".** |
| B1.14 | 14. The two reworded claims (homework help; subjects), wording on the gate page | Approve both (gate page) |
| B1.17 | 17. Robot tutor portraits on the public site | Remove; subject symbols instead (BRIEF 8.17) |
| B1.28 | 28. Fonts for server-made PDFs and emails | Inter plus an open-licence family for Arabic and other scripts, shipped as files (BRIEF 8.28) |
| B1.29 | 29. Translate sign-in and invitation emails now | Yes, Aivo's own emails in all ten languages; the sign-in provider's code emails stay as sent for now (the lead's recommendation on the gate page; the brief gives none) |
| B1.30 | 30. The human check on family sign-up | One that needs no action, with an emailed code as fallback; never a picture or puzzle (the lead's recommendation on the gate page; the brief gives none) |
| B1.B1 | B1 on the page: refuse a second save of an IEP section that changed meanwhile | Yes, with the version the save started from; no new table (gate page; `proposal-d15-iep-section-version.md`). A contract change, so it is also a Gate B line |
| B1.B2 | B2 on the page: store each learner's sign-in picture | Yes, in a field that already exists (gate page; `proposal-d15-learner-picture.md`). Also a Gate B line |

**What each area needs before it opens.** Phase B opens one area at a time, so a partial answer still opens work. Checked against the gate page on 15 Dec; the page has six items the earlier list left out (6a, 7b, the two wordings of 14, B1 and B2), placed below.

| Area, in build order | Choices it needs | Who builds |
| --- | --- | --- |
| 1. Shared patterns | 4, 5 | Codex |
| 2. Access (sign-in, account entry, onboarding) | 1, 6a, 7, 7b, 10, 13, 29, 30, B2 | Devin (roles, reads), then Codex (screens), Antigravity (tests, phone) |
| 3. Family | 2, 9, 11, and 6a for "invite an adult" | Devin, Codex, Antigravity |
| 4. Educator and the learner record | 3, 7, 8, 12 | Devin, Codex, Antigravity |
| 5. IEP and assessments | 12, B1 | Devin, Codex, Antigravity |
| 6. Public site | 6, 13, 14, 17 | Codex |
| 7. Documents | 13, 28, 29 | Devin |

Choice 13, the name, touches every area's text and the logo's alternative text. It is one word, and three areas wait on it.

- **Unlocks:** D15 Phase B, area by area, each behind its own switch. No switch line is added before that area's screens pass the checks.
- **A stop the lead will keep:** choices 7 and 7b change who can open a page. They are built only with a test showing that sessions issued today still work.

### B2. The D14 questions left open (consoles)

Source for all of them: `lead-status.md`, "D14", "Open with the owner".

| Id | Question | Recommendation on file |
| --- | --- | --- |
| B2.1 | **Sponsor roles and admission.** Devin proposes one new web role for both sponsor roles, and admission for sponsor roles on their own sponsor tenant only, with operators through audited impersonation and the district role removed (`admin-dashboards/data-inventory.md` 7.3 and 7.4). Today a sponsor's administrator signs in to the district console, and the administrator of an ordinary district can open the sponsor page | The lead recommends both, with three conditions: sessions already issued keep working and a test shows it; the web guard and the service check change in one release; the district role is removed only after a read-only query shows no district tenant holds sponsor vouchers. That query reads production and is run only with your approval (D4.3 below) |
| B2.2 | **Learner names: the timing.** The names leave a school or special education home when its organisation is switched to the rebuilt home and queue page, not before | Confirm that timing (the lead built it that way). The alternative is a separate, smaller change that takes the names off today's homes sooner |
| B2.3 | **Reading twice** (finding 7e). A sponsor who changes a cohort by one learner and reads again can subtract and get that learner's figure | The first of Devin's options: a row's figures cover only the time since its membership last changed, the card says the period is short, and the report accepts only 7, 30, 90 or 365 days. No migration. Its cost: a sponsor that enrols every few days mostly sees short periods |
| B2.4 | **What the sponsor privacy rule costs a sponsor.** The rule is safe and strict: with 9 learners in 10 active, cohort usage showed in none of 2,000 simulated reads. More could be shown as a band ("more than 80% active") | **No recommendation on file.** The lead accepted the strict rule and asks only whether a band should be proposed. Nothing is built for it |
| B2.5 | **Choices 2, 3, 5 and 6** were taken as recommended on your one approval at the sample gate: white KPI cards with a tinted icon tile, hand-built charts, no admin dashboard in the mobile app, no dark mode | Say if any should differ. Otherwise they stand |
| B2.6 | **The sponsor console's switch.** It shares `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` with the district and school consoles, and D14 keeps the sponsor console off in production until admission is answered. Either answer B2.1 now, or approve a separate sponsor switch so that district and school can go first | **No recommendation on file** (D23 choice 2). If you answer B2.1 as recommended, no separate switch is needed. A new switch is a flag change the lead makes only on your approval |

- **Unlocks:** the sponsor home and its frame (Codex, with Devin's builders), and the order in which the three consoles can go to staging and production.

### B3. The platform console

Your D14 choice 4 (13 Dec) gave the rebuilt platform home its own switch and left `AIVO_PLATFORM_CONTROL_PLANE_V2` unset. "Every switch on" would reverse that.

- **B3.1, option 1, recommended on the record** (D23 choice 3): keep choice 4. The rebuilt home is built, wired into today's shell and switched on with `AIVO_PLATFORM_HOME_V3`. The control plane stays off until its service work, B1 to B10 in `apps/platform-admin/CONTROL_PLANE.md` (13 draft pull requests, #578 to #590, from 11 Dec), is reviewed and the D18 gate is answered.
- **Option 2:** reverse choice 4. The control plane goes on only after B1 to B10 are merged and verified as `CONTROL_PLANE.md` asks ("Do not enable the rollout on the strength of unit tests alone"). Turned on today it would disable the notifications and learners pages.
- **Unlocks:** the platform home (Devin's builder, Codex's screen). Under option 2, also the review of the 13 drafts, which nobody has started.

### B4. D7, the learner experience switch

**Nothing to answer yet.** `DECISIONS.md` D7 says V2 "needs server changes before it can be switched on for any learner", in a proposal Devin writes (DV2-7). That proposal, `proposal-v2-eligibility.md`, is not on the branch. Until it is written and you have answered it, `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` stays off. It is in Devin's prompt (`switch-on/prompt-devin.md`, section 6); the lead brings it to you when it is complete.

### B5. D20, district integrations

Your gate answer is already recorded in `DECISIONS.md` D20 ("Answers (owner)", recorded 15 Dec): proposals 1 to 7 and choices 2 to 10 approved, the pilot deferred. It reached the lead through Codex's report, not first hand, so:

- **B5.1. Confirm in one line** that the record is right: "Yes, record proposals 1–7 and the recommended choices 2–10" and "Defer the pilot selection to the lead's plan". No recommendation is needed; this is your own answer read back.
- **B5.2. Guardian phone numbers.** Migration `0518` and the import service store guardians' phone numbers. Proposal 5 and the approval name guardian names, emails and learner links, not phones. Recommendation on file (D20, "Outside the approval"): Devin omits phone values and tests that they stay absent, unless you extend the scope.
- **B5.3. The R1 rule, restated, because the record's wording cannot be kept as written.** The rule was: no Clever or Google student client id or secret goes into any environment until R1 is fixed and deployed (R1 is in #607). Checked today in the values files and the routes:
  - Google student sign-in has no key of its own. It reads the same `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as the adults' Google sign-in, and both environments' secrets lists already ask for them. What gates it is the tenant setting `googleStudentSsoEnabled`, which nothing in the repository writes.
  - Production's secrets list already delivers `CLEVER_CLIENT_ID` and `CLEVER_CLIENT_SECRET` to identity-svc from the integration path of the store, where the integrations review records them as empty. One write there, made for the roster connector, would also turn Clever sign-in on, with no deploy.
  - **The rule as the lead proposes to record it** (same intent; this wording is new today): until the R1 fix is on `main` and deployed, no tenant gets `googleStudentSsoEnabled`, and the two Clever properties stay empty wherever identity-svc's secret reads them. Please confirm, and confirm that nobody has been asked to seed the Clever values in production.
  - Not checked: whether any tenant has that setting, and what the store holds. The lead reads no secret and no production table without your approval.

### B6. Gate B lines the build needs (rule 11)

Each migration, new route or contract change needs its own approval. Known today:

| Id | Item | State | Recommendation on file |
| --- | --- | --- | --- |
| B6.1 | **S9, migration `0513`.** Its backfill updates every support ticket; one ticket whose user is under an erasure fence refuses the write and every pending migration rolls back. Production is at `0511`, so the next production deploy of `main` applies it | **Proposed by Devin and tested by the lead on 15 Dec; not committed.** The line to approve: edit `0513` in place so its backfill skips a ticket whose user is under an erasure fence (same tenant, or a ticket with no tenant). Such a ticket keeps no case number and shows its ticket id instead. Staging applied the old file on 15 Dec (run 488); the edit does nothing there except one note line in the migration gate's output from then on | **Approve the edit in place** (Devin's proposal; the lead's test in `lead-status.md`, "S9: the lead's review"). On a database with a fenced user's tickets, today's file fails and rolls back all nine pending migrations; the edited file passes and numbers every other ticket. A new migration cannot fix it: `0513` runs first. No production deploy of `main` before this is approved, committed with its test and on `main` |
| B6.2 | **The badge revocation store** (Note 1 on #603). A revoked learner badge is kept in one pod's memory, so a restart or another replica accepts it again until it expires (30 days by default) | Devin writes the proposal with its migration and cost; not written yet | None yet; it comes with the proposal |
| B6.3 | The two data changes on the D15 gate page | Asked as B1.B1 and B1.B2 above | As there |
| B6.4 | **R2, a rule of the teaching contract** (added 15 Dec). Both validators refused any required support on a contract with no approved plan. Devin's fix `88d3d2af` lets such a contract carry a support an adult confirmed (authority `iep` or `parent`), so the session is refused when that support cannot be given. No field, value or version of the contract changes | Committed on the integration branch, not on `main`. The clinical lead's answer of 15 Dec requires the behaviour. The lead read the diff and did not run its suites | **Approve** (the lead's reading). One deploy rule comes with it: ai-svc deploys before or with tutor-svc |
| B6.5 | **A bare-parent fixture route in identity-svc, test mode only** (added 15 Dec). Since PR 579 the public register is closed, so the `pr` fixture family cannot be created and `seed-preflight` fails on every pull request. The two existing test routes are not safe for it: one renames every learner of an existing parent, the other puts the teacher in a different tenant | Not proposed in detail and not built. Neither failing check is required for a merge | None yet; it comes with a written proposal, if you want one **Answered 16 Dec: approved as written** (owner: "all approved, use Aivo Learning"). |

**Added on 2026-12-16** (the lead's close-out review at `bd2f8999`; the lists are in `closeout/`). Lines marked "can be answered now" concern code already on the integration branch, none of it on `main`.

| Id | Item | State | Recommendation on file |
| --- | --- | --- | --- |
| B6.6 | **R2, a further rule.** Devin's follow-up `b81c2e68` changed both validators again: a contract with no approved plan may now carry a confirmed support that has no catalogue entry (a visual timer, first-then). Before, such a contract failed validation and the turn ran with no contract at all. Now the support is carried in the contract, and nothing shows it to the learner and nothing refuses the session. The clinical lead's answer of 15 Dec says the session "must be refused if that support cannot be provided" | On the branch without a line; Devin was told to bring one first. Tests pass (11, 28, 85, run by the lead). **Can be answered now** | The lead's: **approve the rule as a step,** because keeping the contract is better than losing it, **on the condition that no learner switch is turned on until B6.7 delivers these supports.** One question in it is the clinical lead's, and has no recommendation on file: until B6.7 ships, must a session be refused for a learner whose confirmed support is a visual timer or first-then? Today's production neither shows them nor refuses **Answered 16 Dec: approved as a step, on the condition that no learner switch is on until B6.7 delivers the supports.** The clinical lead's question in the row stays open. |
| B6.7 | **The field that makes a confirmed visual timer or first-then reach the screen** (catalogue entries, the projection in ai-svc and lesson-shell, a render-profile field web and mobile read). The review of #607 found the widgets hidden in every served session | Not proposed. Devin and Antigravity write one proposal, `switch-on/proposal-regulation-supports-delivery.md`; they have asked for two different shapes so far | None yet; it comes with the proposal |
| B6.8 | **`numericGrammar` in what a client is sent** for count and range scenes (Antigravity, `99a81a16`). It tells the keypad whether fractions, units or percent are accepted. The lead read the type: format only, no answer value; optional, so an older app ignores it | On the branch without a line. It fixes a review finding (fraction keys offered where a fraction cannot be the answer). **Can be answered now** | The lead's: **approve,** with the three loose ends in Antigravity's close-out list (G3) **Answered 16 Dec: approved.** |
| B6.9 | **The 4.MD.B.4 lesson fix and the prompt pin to `lesson-shell/2.7.0`** (`switch-on/proposal-4-md-b-4-objective-coverage.md`, revised by Devin on 16 Dec, `d218d501`). Four parts: (1) one rule in the lesson prompt, so that a generated 4.MD.B.4 lesson has the learner place measurements in halves, quarters and eighths on the plot in a scored step, and subtract from the plot in another; (2) the teaching segment for 4.MD.B.4 gets eighths and a grade-4 question, "the difference between the longest and shortest measurement", printed in fractions, with no "range", "IQR" or "median"; (3) the pin moves once to `2.7.0`, which re-keys every cached and reserved generated lesson on deploy and needs a new sealed scorecard; (4) two diagnostic lines for the next staging run: the reviewer's quoted reason for a rejected fixture lesson (fixture learners only), and a refused draft reported as `owned_model_refused` instead of `ai_unreachable` | **Ready for your answer (16 Dec).** The lead checked the revision against the code: the reviewer is never shown the teaching segment, so part 1 is what changes the verdict; no web or phone screen reads the new focus value and neither app validates it, so an older app is unaffected; nothing is built yet. Not checkable before a staging run: whether the reviewer then approves | The lead's: **approve all four parts.** The floor, the math check and the review are untouched. One staging run on `main`, on your word, is the proof **Answered 16 Dec: approved, all four parts.** |
| B6.10 | **A public route that tells the phone app its minimum supported version.** You approved building a gate (D5.5); the route and its contract are new | Inline in Antigravity's report, not a proposal file. It ships with enforcement off; turning it on is a separate line | None yet; it comes with the proposal |
| B6.11 | **How the phone app learns a D15 switch at run time** (today the access screens read a build-time setting) | Inline in Antigravity's report; Devin has not said whether `/api/users/me/flags` must change | None yet; it comes with the proposal |
| B6.12 | **`unappliedDiscount` in the checkout response** (Devin, `84faa83b`): when a code cannot be applied, the answer says which code and why, so the family can be told. The rule is yours (D22 O5); the response field is new | On the branch without a line for the field. Its reason is any text today, and the published API description does not carry it. Nothing on screen reads it yet. **Can be answered now** | The lead's: **approve the field,** with the reason as a closed list and the API description regenerated (Devin's A5) **Answered 16 Dec: approved,** with `reason` a closed list. |
| B6.13 | **The support hand-off team rule.** "A team that does not own a hand-off cannot resolve it" does not hold for four of five teams, because of what every staff role may read. The fix changes the capability policy | Not proposed. Devin writes `switch-on/proposal-support-handoff-team-rule.md` | None yet; it comes with the proposal |

Three production reads join D4. Each comes to you with its exact query before anything runs:

| Id | Read | Why |
| --- | --- | --- |
| D4.4 | Studio rung-1 evidence stored as independent mastery after a hint, before `25d7664d` | To know whether any row needs correcting. A correction is a data change and its own line |
| D4.5 | Discount codes with no per-customer limit, and customers who used one more than once | `84faa83b` makes the limit 1 where a campaign sets none (your rule, O6). What that does to codes in use is not written up |
| D4.6 | Discount codes with no campaign | `cutover/pr-604-devin.md`, section 2 |

---

## Group C: for counsel and the clinical lead

**Answered, 2026-12-15.** The owner relayed the answers of counsel (Patrick Ukata, Legal Lead) and of the clinical lead (Ebere Ofem) the same day: `switch-on/answer-counsel-2026-12-15.md` and `switch-on/answer-clinical-lead-2026-12-15.md`, recorded under D3, D4, D17, D20 and D22. C1 is answered. **C2 is open:** the clinical lead signs off only after reviewing the list. The dependency noted below is settled: the answer to D22 item 8 is "required", so R2 is a defect to fix. What follows is the group as it was asked.

**C1. Who answers?** Please name the clinical or safety lead and counsel, and send each their packet. The lead does not answer these and builds nothing that assumes an answer.

| Packet | Items | File |
| --- | --- | --- |
| Clinical or safety lead | D17 choice 10 (the native emergency exit); D22 item 8 (supports in a tutor session with no approved profile); the clinical sign-off of D4 (crisis resources) | `switch-on/packet-clinical-lead.md` |
| Counsel | D3 (the AAC symbol licence); and the two D20 items already recorded as counsel's: how providers are described in the subprocessor disclosures (choice 12) and the deletion schedule after a district disconnects | `switch-on/packet-counsel.md` |

**C2. D4 needs something from you as well:** the approved list of crisis resources for each of the ten locales and a review date. No agent invents a number. No recommendation on file beyond the review's: at least the United States (988) and the launch locales first.

**One thing the clinical answer holds up.** D22 item 8 and defect R2 read as the same behaviour (a confirmed support is not required when the learner has no approved profile), and D22 does not approve a change to the tutor teaching contract before the clinical lead answers. R2 is listed among the defects to fix before the learner switches go to production. So that answer is on the path of the learner switches. The lead has not traced R2 end to end; Devin checks it against the code first.

---

## Group D: the release path

### D1. Production run 126's gaps

Run 126 rolled `7eaba0228` out on 15 Dec and then failed at the host-routing smoke. Production serves that commit.

| Id | Gap | What is known | Your options |
| --- | --- | --- | --- |
| D1.1 | **Cloudflare Access for the admin host.** The smoke's request to `admin.aivolearning.com` with the service token was answered in front of the app, with no redirect | The lead's reading, an inference: Access refused the token with a 403. The script that hid the status is fixed on `main` (#605), so the next run names it | Check in Cloudflare Zero Trust: the service token exists and is not expired or revoked; the secrets `PLATFORM_GATE_CF_ACCESS_CLIENT_ID` and `PLATFORM_GATE_CF_ACCESS_CLIENT_SECRET` hold the bare values, not the header lines; a policy with the action Service Auth on the application for `admin.aivolearning.com` includes the token. The lead does not change Access. No recommendation beyond that check |
| D1.2 | **`media-worker` is HELD** in production | The secret `aivo-media-worker-auth` and the configmap `aivo-media-worker-bundle` are not provisioned. The post-rollout verdict is HOLD while it is held | Provision the two, or decide that it stays held and say so for the verdict. **No recommendation on file** |
| D1.3 | **Database Migrations run 472**, queued since 7 Dec with no job | The post-rollout verdict counts it as a pending production change. You approved cancelling and then deleting it on 15 Dec; GitHub refused both (409 and 403). It was still queued at 21:40 UTC on 15 Dec | (a) Try Cancel or Delete on the run's page; (b) ask GitHub Support to clear run 47899971604; (c) wait: GitHub ends it at its 35-day limit, about 11 Jan 2027; (d) a single-run exception in the verdict policy. On file: the lead does not propose (d) first, because it changes a gate. The lead does not cancel run 472 again or touch the policy without your word |

### D2. Approval on the `production` environment

Run 125 did not pause for approval, so starting the workflow is the approval.

- **Recommendation** (D23 choice 5): add required reviewers to the `production` environment, so that a production run waits for an approval. It is a repository setting, so it is yours to change; the lead could not read the environment's rules from its session.

### D3. Fixture leases

- **D3.1. May a staging run take over a lease whose holding run has ended?** D23 choice 6 has no recommendation on file. The proposal on file is the lead's own (`lead-status.md`, "The remaining overlap risks", item 1): on a refusal the converge asks GitHub for the holder's run attempt and, only if that attempt has completed, takes the lease over by the path the expiry already uses, naming the earlier holder in the summary. It fails closed (no run id, another repository, or an unreadable answer leaves the refusal as it is), changes no wait, and needs `actions: read` on the jobs that converge. It would have let run 1300's first attempt pass. Without it, a dead holder can refuse a certification for up to 135 minutes.
- **Not waiting on this answer:** the fix for the cause seen in run 1300 (a cancelled device job must not take a lease after its release step) and the `pr` fixture family on staging. Both are the lead's and are being built on a branch from `main`. They reach `main` only through a pull request.
- **D3.2. That pull request:** a separate, narrow one from `main` (the lead's proposal, as for #605), or added to #607. Adding it to #607 restarts #607's checks and widens a sign-in fix with workflow changes.
  - **State, 15 Dec 22:20 UTC:** the lease fix is built and reviewed, on `claude/zealous-newton-g1q392` as `89461cec`, one commit on `main`. The `pr` fixture family is not built (B6.5). No pull request is open: #607 is closed at your instruction until all fixes are in. When you say they are in, the lead's proposal is one run of checks on each of two pull requests (#607 reopened, and the lease fix alone), or one if you prefer the lease fix inside #607.

### D4. Production reads the lead needs your word for

Read-only, each run once, with the result recorded by count only:

- **D4.1.** S9: how many support tickets belong to a user under an erasure fence, in staging and in production. Above zero, `0513` fails as written. The query is in `cutover/pr-604-devin.md`, "Three deploy risks in your lane", item 1.
- **D4.2.** B5.3: how many tenants have `googleStudentSsoEnabled`, in each environment.
- **D4.3.** B2.1: whether any district tenant holds sponsor vouchers (only if you answer B2.1 as recommended).

### D5. D21 choices 2 to 7 (the cutover)

Recommendations are the ones in `DECISIONS.md` D21.

| Id | Choice | Recommendation on file |
| --- | --- | --- |
| D5.2 | How the old frontend retires | Two steps: switch the new design on, wait out a soak, then delete the old code. A switch turned back restores the old design only while the old code exists |
| D5.3 | The soak before deletion, per audience | At least the first full school week after the switch, with no rollback and no open P0. Late December has few school days |
| D5.4 | All audiences at once, or one at a time | One at a time (learners, families, educators, district and school admins, the public site, platform staff), each when its new version is accepted |
| D5.5 | The old design on phones | Build a minimum-version gate and turn it on once the D19 store release is live. Without one, the old design stays on every phone that does not update |
| D5.6 | The help center and the shop, if they have no new-design version | Leave them out of the cutover with a redesign scheduled. It departs from "all existing frontend", so it is your call |
| D5.7 | The approving review on the integration pull request | A second maintainer reviews, or you use the admin bypass once the required checks pass. The lead never bypasses on its own |

### D6. The switch-on check

The lead adds a CI job that runs the web, platform-admin and learning-svc suites and the UI specs with every new-design switch on, beside today's jobs, and makes it required on the integration branch once it is green.

- **D6.1. Required on `main` as well?** Recommended (D23 choice 4): yes, until the old design is removed.

---

## Open with you, and not holding any switch

Listed so that the whole set is in one place. None is needed for Groups A to D.

- D15: confirm that the six parent quotes in the repository are the parents' own words in your records (they publish on that confirmation); and which caveats you meant by "Remove caveats", since the pilot page's stay.
- D14, D15, D17: a device lane (iOS Safari with VoiceOver, Android Chrome with TalkBack, a tablet with a hardware keyboard, and the Focus certification targets). Without one, each staging evidence file says what was not checked on a device.
- D17: the 15 choices and 14a on `aivo-focus/gate/index.html`, if you keep Focus out of this cutover (A1).
- D2 (the serving model for 2027) and D8 (branch and pull request clean-up), both open.
- D16, D18, D19: their own gates and packs.
- Whether `integration/handwritten-math-2026-12-13` joins the cutover or ships apart.

## Not checked

- No environment, secret, tenant row or Cloudflare setting was read.
- The gate pages were read as files, not opened in a browser; whether the D15 page's samples still match `main` after #604 is not checked.
- R2 and D22 item 8 were compared by reading two places in `teaching-contract.ts`, not traced through a session.
- External Secrets' behaviour on a missing property (B5.3, and the rollback order in `lead-status.md`) is taken from its documented behaviour, not tried on a cluster.
- Whether the 13 control-plane drafts still apply to `main`.
