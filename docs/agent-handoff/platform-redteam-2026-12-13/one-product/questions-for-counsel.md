# One product (D15): ten questions that need counsel or a clinical lead

From the lead to the owner, 2026-12-14. These are choices 18 to 27 of `BRIEF.md` section 8. They are sent now, at the opening of Phase A, because their answers take longer than the design choices and the IEP build cannot start without them. The design choices (1 to 13 and 28 to 30) come later, on the gate page, with Codex's samples.

**Answered, 2026-12-14.** The owner's answer to all ten: "Keep as is." Today's behaviour, described under "Today" in each question, stays, and what each "Held back" line names is not built. The questions are kept below as the record of what was asked. Recorded in `DECISIONS.md` D15.

**How to answer.** One line per question is enough: the answer, who gave it (counsel, the clinical lead, or you) and the date. The lead records each answer in `DECISIONS.md` D15. Until an answer is recorded, nothing is built that assumes it. What each question holds back is in its last line.

**What is being fixed now, without waiting.** Phase 0 (BRIEF section 6) fixes the harm that does not depend on these answers: switching off an accommodation asks for a confirmation and a reason and is recorded (S5); the parent consent card lists every change, marks the ones that came from AI and gives Decline the same weight as Approve (S6); the claims "Live", "real time" and "Applied in lessons" are removed (S4).

Line references are to the integration branch at `6749aab79`, from the review in `evidence/one-product/iep-assessment.md`.

## For counsel

### 18. Consent wording, and its languages

- **Today.** On the IEP that production tenants use, the parent's consent statement, the "I consent" control and the signature page exist in English only (`apps/web/src/components/iep/parent/ParentIepReview.tsx:1636-1640`, IA-4). The text reads: "Consent is your legal permission for the services in this version … Declining keeps {name}'s current services in place while the team follows up." A parent who reads another language is asked for legal consent in a language they may not read. The product has ten locales.
- **The questions.** Is this wording approved? In which languages must the consent statement exist before a family can sign in that language? May a translation be made by Aivo's translators, or must each be reviewed by counsel? If a family's language has no approved text, should signing be blocked, or offered in English with an interpreter note?
- **Held back.** Translating the consent and signature text into the other nine locales. Phase 0 moves the English strings into the catalogue so that approved translations can be added without code changes.

### 19. Switching off an accommodation in the plan in force

- **Today.** On the legacy IEP, one tap on a switch turns an accommodation off in the plan that is in force. It writes a revision and an audit line. There is no amendment, no prior written notice and no step for the parent (`components/iep/LivingIEP.tsx:712-745`, IA-2). Teachers and therapists both have the switch.
- **The questions.** Must removing or suspending an accommodation in the plan in force go through an amendment? Does it need prior written notice? Must the parent be informed, or agree, before it takes effect? Is there any case (for example a correction of an entry made in error) where a staff member may change it directly?
- **Held back.** The amendment flow for accommodations, and whether the switch stays at all. Phase 0 adds the confirmation, the reason and the record; it does not decide this.

### 20. The family's copy of the IEP

- **Today.** A family cannot get a readable copy. On the newer IEP the family download is a data file (JSON). On the legacy IEP the button says "Export IEP (PDF)" and downloads an English web page file with the learner's name in the file name (IA-7).
- **The questions.** Must Aivo give families a readable copy (print or PDF) of the IEP? Must it be in the family's language? Is a plain-language reading view enough, or must the copy be the full document?
- **Held back.** The printable family copy and its translation (BRIEF sections 3.4 and 3.9).

### 21. Prior written notices: who translates, and may one be sent untranslated

- **Today.** The notice builder takes the notice's language as free text and defaults to English. Nothing ties it to the family's language or checks that a translation exists (`components/iep-canonical/PwnBuilder.tsx:119`, IA-24).
- **The questions.** Who is responsible for translating a prior written notice: the district, or Aivo? Should Aivo refuse to send a notice when the family's language is known and no translation exists, or warn and allow it?
- **Held back.** The notice step of the rebuilt staff IEP workspace.

### 22. Caregivers and the IEP

- **Today.** The approved design (V2) says caregivers never see the plan. Today's caregiver page says "You can share observations, read the plan, and acknowledge it" (`components/iep/caregiver/CaregiverIepAdvisory.tsx:31-33`, IA-15).
- **The questions.** May a caregiver who is not the parent or guardian read the IEP? May they acknowledge it, and does that acknowledgement mean anything legally? Does the answer depend on what the parent has granted?
- **Held back.** Whether the family workspace shows "Plan" to a caregiver at all.

### 23. Platform administrators approving a learner's profile

- **Today.** Aivo's own platform administrators are among the roles that can approve a revision of a learner's profile (`app/profile-review/[learnerId]/page.tsx:26,32`, IA-26).
- **The question.** Should an Aivo employee be able to approve a learner's profile revision at all, or only the learner's own team?
- **Held back.** The reviewer list of the rebuilt profile review. Removing a role changes who can do what, so it also needs your answer under BRIEF rule 3.

### 24. Does an AI suggestion keep its origin in the record

- **Today.** When a staff member saves a measurement plan that began as an AI suggestion, the record says "human entry". The screen says so honestly, but the record no longer shows where the text came from (`components/iep-canonical/GoalMeasurementPlanBuilder.tsx:14-20`, IA-12).
- **The questions.** Must an IEP item that began as an AI suggestion keep that origin permanently, even after a team member accepts or edits it? Should families be able to see it?
- **Held back.** The stored origin field. If the answer is yes it is a change to the IEP contract, which also needs Gate B.

### 27. When production tenants move to the newer IEP

- **Today.** Production tenants use the legacy IEP. Staging uses the newer one (`AIVO_FEATURE_IEP_CANONICAL_CUTOVER` is false in production and true in staging). Several of the problems above exist only on the legacy screens.
- **The question.** When do production tenants move? This is partly a legal question (records, signatures and notices made on the legacy IEP must carry over) and partly a product one.
- **Held back.** Whether IA-1, IA-2, IA-4 and IA-10 get more than their Phase 0 fix on the legacy screens, or are retired with them. Until this is answered both IEPs are kept working, and the rebuilt interface is drawn for both.

## For a clinical lead

### 25. The words for how much support a learner had

- **Today.** The code has at least three vocabularies. Staff observations allow only "independent" or "supported". The role assessment uses "on their own", reminders, steps and physical help. The parent intake has one option, "Independent with prompts", that merges two levels. The staff form defaults to "independent", so a staff member who changes nothing records prompted work as independent (IA-11).
- **The questions.** Is this the right single set: did it alone, with a prompt, shown how, not yet observed? Is "with reminders" the same as "with a prompt"? Is physical assistance its own level? Should the form have no default, so that a level is always chosen?
- **Held back.** The support-level bar, the data-entry pattern and the evidence table, which every adult workspace uses. This is the question the most screens wait on.

### 26. Who changes the plan

- **Today.** The approved design gives therapists "Propose a support change" and leaves changes to the case manager. On the legacy IEP therapists have full edit controls, and no "propose a change" action exists anywhere (IA-15).
- **The question.** Do therapists propose and only the case manager changes the plan, on both IEPs? Are there changes a therapist makes directly, for example to their own service minutes or session notes?
- **Held back.** The therapist's Goals and data destination, and the proposal pattern. Taking the edit controls away from therapists changes who can do what, so it also needs your answer under BRIEF rule 3.
