# For counsel: three questions (D23, Group C)

From the lead, through the owner, 2026-12-15. The owner names who answers and sends this page. The lead does not answer these questions, and nothing is built that assumes an answer.

**Answered, 2026-12-15,** by counsel, Patrick Ukata, Legal Lead, through the owner. The answers are kept whole in `switch-on/answer-counsel-2026-12-15.md` and recorded in `DECISIONS.md`. The questions stay below as the record of what was asked.

**How to answer.** One line per question is enough: the answer, who gave it and the date. The lead records it in `DECISIONS.md` under the decision named in each heading. What each question holds back is in its last line.

Not in this packet: choices 18 to 27 of D15 (`one-product/questions-for-counsel.md`). The owner answered all ten "Keep as is" on 2026-12-14, and none goes to counsel from this work.

## 1. The licence for AAC symbols (D3)

- **Today.** Learners who communicate with symbols get no symbol images. No symbol set is installed in any environment (`AAC_SYMBOL_BASE_URL` is unset; `services/family-svc/src/lib/aac-board.ts:24-26` returns nothing), and the lesson Studio shows emoji in their place (`evidence/special-ed.md`, SE-07). The board's vocabulary exists: 32 slots, among them hurt, bathroom, sick, scared, break and too loud.
- **The question.** Which symbol set may Aivo ship in a paid product, and on what terms? The candidates on record (`DECISIONS.md` D3):
  - Mulberry Symbols, published under CC BY-SA, which allows commercial use with attribution and share-alike. Does share-alike reach anything of Aivo's that shows or adapts a symbol?
  - ARASAAC, under CC BY-NC-SA. It is non-commercial, so may it be used at all in a paid product?
  - A commercial licence such as SymbolStix or PCS.
- **The recommendation on file.** None. The record says the licence terms must be confirmed by counsel before any symbol ships.
- **What an answer would change.** A set is licensed and installed, and symbol-dependent learners get a usable board. A speech and language professional's sign-off of the set is asked separately.
- **Held back.** Every symbol (D11-R10), and the pre-symbolic and AAC work that depends on one.

## 2. How the integration providers are described (D20, choice 12)

- **Today.** Districts will connect Aivo to Clever, Google Classroom and Canvas. The owner approved the build on 2026-12-14 and approved no production change. The privacy policy and the public claims say more than production does today; correcting them is in the D20 work.
- **The question.** Are Clever, Google, Instructure, PowerSchool and ClassLink listed as sub-processors, or described as systems the district directs?
- **The recommendation on file.** None; the choice is recorded as counsel's (`integrations/BRIEF.md`, section 8, choice 12).
- **Held back.** The wording of the subprocessor disclosures and of the family notice that names a source.

## 3. The deletion schedule after a district disconnects (D20)

- **Today.** A district can disconnect a provider. The scheduled deletion that follows is switched off (`INTEGRATION_DISCONNECT_PURGE_ENABLED` is unset). The sample shows 30 days; that figure is an illustration, not a decision. Two of the new tables (`roster_guardian_contacts`, `integration_family_notices`) have no export or erase handler yet, and a guardian's contact outlives the child's record: the link to the learner is cleared and the provider's student id stays on the row.
- **The question.** After a disconnect, how long may roster data, guardian contacts and family notices be kept, and what must be deleted at once? What is the rule for a guardian's contact when the learner's record is erased?
- **The recommendation on file.** None; the schedule is recorded as counsel's (`DECISIONS.md` D20, "Not approved by this").
- **Held back.** Switching the purge on, and the erase handlers' rule for the two tables (Devin builds the handlers once the rule is set).
