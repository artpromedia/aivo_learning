# For the clinical or safety lead: three questions (D23, Group C)

From the lead, through the owner, 2026-12-15. The owner names who answers and sends this page. The lead does not answer these questions, and nothing is built that assumes an answer.

**Answered, 2026-12-15,** by the clinical lead, Ebere Ofem, through the owner. The answers are kept whole in `switch-on/answer-clinical-lead-2026-12-15.md` and recorded in `DECISIONS.md`. The questions stay below as the record of what was asked.

**How to answer.** One line per question is enough: the answer, who gave it and the date. The lead records it in `DECISIONS.md` under the decision named in each heading. What each question holds back is in its last line.

Line references are to the integration branch at `f51ff16e7`.

## 1. The emergency exit from a native lesson lock (D17, choice 10)

- **Today.** Aivo Focus locks a lesson to the screen. On the web it works, and the learner can leave. On iOS and Android the native lock has never been run on a device. In the code, the emergency release has one caller, a cover the app shows when it is relaunched (`apps/mobile/App.tsx:1062`), and a pinned or locked task does not show that cover. The adult unlock and the recovery code have no screen. With the server down, only the session's deadline, up to 120 minutes, ends a managed lock (`evidence/aivo-focus/function.md`, FF-05). The public FAQ says the emergency exit "needs no adult approval", and no learner screen can trigger it (FD-05). Focus is out of scope for the current release and every Focus switch is off.
- **The question.** What must a learner always be able to do, alone, to leave a native lock and reach help? Is the recommendation below acceptable, and under what conditions (for example, what the adult is told and when the lock may return)?
- **The recommendation on file** (`aivo-focus/BRIEF.md`, section 8, choice 10): a learner can always end a native lock to reach help, with no adult approval. The parent is told at once, and the lock does not come back until the next lesson.
- **What it would change.** A native lock gets an exit on the device that works without an adult and without the server. No claim about the exit is made in the product or on the public site before your sign-off.
- **Held back.** The native safety work of Focus Phase B, and any statement to families about an emergency exit.

## 2. A confirmed support in a tutor session when the learner has no approved profile (D22, item 8)

- **Today.** A tutor session is built from a teaching contract. When the learner has an approved profile, the supports that the profile requires (for example switch access) are required in the session, and a session that cannot offer one is refused. When no profile is approved ("none on file"), the contract lists no required support, so a support that an adult has confirmed for that learner cannot refuse a session (`services/tutor-svc/src/lib/teaching-contract.ts`, the plan status near lines 562 to 570 and the required list near line 458). An automated review reported the same behaviour as a defect (R2): for such a learner the refusal for an unsupported way of answering does not fire. The lead has read the two places in the code and has not traced a session end to end.
- **The question.** For a learner with no approved profile, must a support that an adult has confirmed be required in a tutor session, so that the session is refused when it cannot be offered? Or is it right that only an approved profile can require a support?
- **The recommendation on file.** None for the clinical answer. The owner decided on 2026-12-15 that the code stays as it is and that this question goes to you (`DECISIONS.md` D22, item 8).
- **What an answer would change.** "Required": the contract carries confirmed supports for these learners and a session without them is refused; fewer sessions start, and none starts without the support. "Not required": the code stays, and R2 is closed as intended behaviour.
- **Held back.** Any change to the tutor teaching contract, and with it the fix for R2, which is listed among the defects to settle before the new learner lesson is switched on in production.

## 3. Crisis resources by locale: the clinical sign-off (D4)

- **Today.** The list of crisis resources is empty (`packages/aivo-intelligence-contracts/src/learner-safety.ts:302`, `CRISIS_RESOURCES = []`). A learner who discloses distress is shown no help line in any of the ten languages (`evidence/special-ed.md`, SE-15). The sign-off of the safety wording is recorded as not started.
- **The question.** The owner provides an approved list for each supported locale. Do you sign that list off, and what review date should it carry? Is there a locale where no resource should be shown until a suitable one is found, and what should the learner see there?
- **The recommendation on file.** From the review: verify and add at least the United States (988) and the launch locales first, with a clinician's sign-off. No agent proposes a number.
- **What it would change.** A learner who discloses distress is shown a help line for their locale.
- **Held back.** Devin's wiring of the list (DV2-5).
