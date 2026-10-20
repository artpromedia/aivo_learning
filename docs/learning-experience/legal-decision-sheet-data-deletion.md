# Learner data deletion: decision needed from Legal

**For:** Dr. Patrick Ukata, Head of Legal and Regulatory Affairs
**Prepared:** 2026-10-20 by engineering (drafted by an AI coding agent from the published policy text; this is not legal advice, and Legal's decision governs)
**Asks for:** one approval and one number

## The problem

AIVO cannot yet finish deleting (or exporting) a typical learner's data. Our
published policy already promises deletion within 30 days (Delete-account
§4). Before deleting, the system checks every record type that holds the
learner's data. If any of them has no approved rule, it refuses the whole
request instead of deleting part of it.

For a typical learner, nine record types fail that check. They are listed
below. Many other record types also have no rule yet, but a typical learner
has nothing stored in them, so they don't block today. Learners who use other
features (for example AAC or IEP documents) could hit them.

## Proposed rule: apply the policy we already publish

1. **Who can ask.** On a family account, the parent's verified request. On a
   school or district account, only the school's instruction or the end of
   the District Agreement. The school controls those records (Delete-account
   §5; FERPA notice §1, §7, §11).
2. **Timing.** Deleted within 30 days. Backup copies are purged within 90
   days (Delete-account §4; Privacy §12).
3. **What we keep.** Invoices and payment references, audit logs (kept on
   their rolling schedule), de-identified totals, and anything under a legal
   hold (Delete-account §3).
4. **Legal holds.** A hold on the learner or the account pauses deletion
   until it is released. This uses the existing `legal_holds` record.

## The nine records

| # | Record | What it holds | Proposed deletion rule | In the family's data copy | Policy basis |
|---|---|---|---|---|---|
| 1 | `learner_profiles` | Placement results, subject estimates, pace and frustration measures | Delete | Yes | Privacy §12 (learner profile); Delete-account §3 |
| 2 | `brain_states` | The learner's Virtual Brain: mastery, disability signals, IEP profile, accommodations, parent notes | Delete, including cached copies | Yes | Privacy §12 (Virtual Brain); Delete-account §3 |
| 3 | `learner_teachers` | Link between the child and an invited teacher (teacher email, invitation) | Delete | Yes (who had access) | Delete-account §3 |
| 4 | `learner_caregivers` | Link between the child and an invited caregiver | Delete | Yes (who had access) | Delete-account §3 |
| 5 | `classroom_enrollments` | The child's place on a school class roster | School accounts: delete only on the school's instruction or at contract end. Family accounts: delete. | Yes | FERPA §1, §11; Delete-account §5 |
| 6 | `teacher_lesson_assignments` | A teacher's assignment, listing every child it was given to | Remove this child from the list. The assignment itself is the teacher's work and also covers other children, so it is kept. | The child's own assignments only, with no other children named | Delete-account §3 (the child's data only) |
| 7 | `learner_plan_assignments` | Which paid plan covers the child (internal plan mapping) | Delete. Invoices are stored per account and name no child, so they are unaffected. | Yes | Delete-account §3 (billing); Privacy §12 (payment) |
| 8 | `notification_tasks` | In-app notices to adults about the child (these can name the child) | Delete | Yes | Delete-account §3 (notifications) |
| 9 | `adaptive_event_outbox` | Internal queue of learning events about the child, waiting to be sent to other AIVO services | Cancel unsent events first, then delete every event for the child. An unsent event could otherwise recreate data after the deletion. | No (internal plumbing, no new information) | Delete-account §3, §4 |

## The one open number

**How long are an account's invoices and payment references kept after the
account is deleted?** The policy says "the period required by financial and
tax law" (Delete-account §3; Privacy §12) but gives no number. The system
will apply whatever period Legal sets. Until then it keeps them and purges
none.

## What happens on approval

Engineering records the decision in the compliance ledger
(`docs/compliance/external-blockers.md`). It then sets these nine rules in the
learner lifecycle inventory, with a test for each rule. After that, the
system's own pre-deletion check passes for a typical learner. No public
policy text changes, because the proposal applies existing commitments.

Engineering will apply the same four-point rule to the remaining record types
the same way. Any record type that doesn't fit the rule cleanly (for example,
one that also holds another person's data) comes back to Legal before it
changes.

## Decision

| | |
|---|---|
| Decision on the four-point rule and the nine records | ☐ Approve as proposed ☐ Approve with the changes noted below ☐ Do not approve |
| Invoice and payment-reference retention period after account deletion | ______ years |
| Changes or conditions | |
| Name and title | |
| Signature | |
| Date | |

### Ledger row (engineering adds this when the decision is signed)

```
| 12 | Learner-erasure dispositions for the nine pre-existing record types (learner_profiles, brain_states, learner_teachers, learner_caregivers, classroom_enrollments, teacher_lesson_assignments, learner_plan_assignments, notification_tasks, adaptive_event_outbox) and the post-deletion invoice retention period | **CLOSED <date>** — <approved as proposed | approved with changes: …> by <name, title>; invoice retention <N> years | Signed decision sheet recorded by an authorized operator | `docs/learning-experience/legal-decision-sheet-data-deletion.md` + `packages/db/src/learner-lifecycle-inventory.ts` |
```
