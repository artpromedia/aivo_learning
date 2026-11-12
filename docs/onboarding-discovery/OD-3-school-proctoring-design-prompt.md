# OD-3: design prompt for school-proctored Discovery (certification path WEB-09)

Status: designed and built on `feat/discovery-school-proctoring`, which is
merged. The design chose the per-learner control. The staff side is certified
by a browser journey (path WEB-09). The district control screen is built and
unit-tested but not yet driven in a browser (path WEB-11), because the browser
lane does not run identity-svc. The prompt is kept as the record of what was
asked.

This is a prompt for the designer or design agent who will decide how school
proctoring appears in the web app. The backend rule is built and certified
(ledger path API-07). Nothing here needs a backend change to ship the first
version. Paste everything below the line into the design tool.

---

## Task

Design two things in the AIVO web app, using the existing admin and staff
design language (the district "Baseline policies" screens and the teacher
workspace). Do not invent a new visual system.

1. **A district control that permits or withdraws school proctoring** for a
   learner's Discovery run.
2. **A staff entry to the Discovery runner** for a learner whose policy
   permits proctoring, and the proctored run itself.

## What school proctoring is

Normally only the learner, or a parent or guardian sitting with them, can run
a learner's Discovery. A district can decide that school staff may sit with
the learner instead. That decision belongs to the organisation: a parent
cannot grant it, and a teacher cannot grant it to themselves.

When it is permitted, these people may start, continue and finish the run:

- a teacher who has a live teacher link to that learner;
- a school admin or SPED lead whose campus scope covers that learner.

Everything they enter is recorded as **adult-mediated**, never as the
learner's own verified performance. A district admin sets the policy and does
not run the Discovery.

## Decisions I need from the design

1. **Where the district control lives.** The existing home is the policy
   editor at `/admin/district/baseline-policies/[templateId]` (list at
   `/admin/district/baseline-policies`). Today the setting is stored per
   learner, not on a template. Choose one:
   - a per-learner control on a district learner detail screen (works with the
     backend as it is); or
   - a toggle on the policy template (needs a backend follow-up: a
     `schoolProctoring` field on the template that is applied to each learner
     the template covers).
   Say which, and show the control in its on, off and read-only states.
2. **What the district admin is told** before permitting: who will be able to
   run the Discovery, that results are recorded as adult-mediated, and that the
   family's consent is still required. Keep it to two or three plain sentences.
3. **Where staff start from.** A teacher's learner row or learner page, a
   school admin's roster, or both. Show the entry in three states: proctoring
   permitted (action available), not permitted (no action, one line saying the
   district has not enabled it), and a run already in progress (Resume).
4. **How the runner shows who is acting.** The run must show, the whole time,
   that a staff member is facilitating and that the learner is answering. Show
   the header or banner for "facilitated by {staff name}, answered by
   {learner name}".
5. **What staff see when the policy is withdrawn mid-run.** The next action is
   refused. The run and every answer are kept, and the family can carry on
   later. Design this as a calm stop, not an error.
6. **What staff see at the end.** They must not see the profile, levels or
   scores. Design a plain "saved, the family will review it" ending.

## States to cover

| Surface | States |
| --- | --- |
| District control | off (default), on, saving, save failed, read-only for a school admin without edit rights, refused (the learner is not enrolled at a campus in this district) |
| Staff entry | permitted and not started, permitted and in progress, not permitted, consent missing (waiting on the family, no reason shown beyond that), learner not in this staff member's scope (no entry at all) |
| Proctored run | item, break offered, finished, policy withdrawn mid-run, consent withdrawn mid-run, connection lost |

## Rules the design must respect

- A parent never sees a control for this. If a parent's requirement screen
  mentions it at all, it is read-only text.
- A learner never sees why a run is waiting. The neutral waiting screen
  already exists; reuse it.
- Staff never see the family's consent details, other adults' names, the
  learner's levels or the finalized profile.
- Guardian consent is still required for every write. School permission does
  not replace it.
- Use existing translated strings where they exist. List every new string so it
  can be translated into the ten supported locales.
- Meet the accessibility bar of the existing journeys (no serious or critical
  axe violations, visible focus, 44 px targets).

## Backend contract the design builds on

All of this exists and is tested. Full detail is in
`docs/discovery-handoff/BD-2-backend-contract-ledger.md`, sections 1.1 and 2.4.

- Read and set the policy: `GET` and `PUT /api/assessments/baseline/:learnerId/requirements`
  carry `schoolProctoring: "not_permitted" | "permitted"`. Only a district or
  school actor with campus scope over the learner can change it. A parent who
  tries gets `403 school_proctoring_owned_by_org_policy`.
- The `PUT` replaces the caller's own slice of the requirement list with the
  `requirements` it sends and keeps every other source's rows. A control that
  only flips proctoring must send the district's current rows with the new
  value, or its own rows are removed.
- Start a run: `POST /api/baseline/:learnerId/start`. A permitted staff member
  gets `authority: { capability: "school_proctor", performance: "adult_mediated" }`.
- Not permitted: `403 assessment_capability_denied` with
  `reason: "input_only_contributor"` (a linked teacher) or
  `"school_proctoring_not_permitted"` (campus staff). The body says what the
  person may do instead: `permitted: ["adult_instrument"]`.
- Withdrawn mid-run: the next answer is refused with the same 403. The run
  keeps every answer and the guardian resumes the same run.
- One read tells a screen where the run stands:
  `GET /api/baseline/:learnerId/state` (section 6.4).

## Deliverables

1. Screens for each state in the table, desktop and tablet widths.
2. The decision for item 1 (per learner or per template), with the reason.
3. The list of new strings.
4. A short note on anything the backend must add. Expected: nothing for the
   per-learner option; a template field for the template option.

## What happens after the design

The implementer wires the control to the two routes above, adds the staff
entry and the runner banner, and adds one browser journey to
`e2e/tests/discovery-ui/`: a district admin permits proctoring, a linked
teacher starts and answers, the district withdraws it mid-run, the teacher's
next answer is refused calmly, and the parent resumes the same run. When that
journey passes, path WEB-09 in
`docs/release/onboarding-discovery-certification.json` can be certified.
