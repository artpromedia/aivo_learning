# Granting a super admin seat (D18, choice 3)

Adopted by the owner on 2026-12-14. Written by the lead. **The script does not exist yet**; until it does, no new super admin seat is granted. Devin builds it under Gate B proposal 11.

## The rule

- A super admin seat is granted only by this process. No screen in the product grants it.
- Two existing super admins approve. Neither is the person receiving the seat.
- Both approvals, the person, the reason and the time are written to the activity log by the script, in the same transaction as the grant. If the log write fails, the grant fails.
- A seat is removed the same way, with one approver, and at once when a person leaves.

## Steps

1. **Request.** The requester writes who needs the seat, why, and for how long, in the access request record.
2. **First approval.** A super admin checks the person's identity in the company directory and that they pass Cloudflare Access with MFA, then approves.
3. **Second approval.** A different super admin approves within 7 days, or the request lapses.
4. **Grant.** DevOps runs the script with the request ID. The script refuses unless it finds two distinct approvals from current super admins, neither of them the grantee.
5. **Confirm.** The script prints the activity log entry's ID. The requester adds it to the request.
6. **Review.** Every quarter, Security lists the super admin seats and each one's last use, and removes any not used in 90 days.

## Break-glass

- One sealed account exists for the case where no two super admins can be reached. Its credentials are held by the owner, offline.
- Any sign-in by it raises an alert to the owner and Security at once and is reviewed within one working day. Its password and passkey are replaced after each use.

## What Devin builds

- The script (`scripts/ops/`), with tests for: one approval refused, the same approver twice refused, the grantee as approver refused, a lapsed approval refused, and the log write failing rolls the grant back.
- The alert on the break-glass account's sign-in.
- A read for the quarterly review: seats, grant date, approvers, last use.

## Not decided

- Who the two first approvers are when only one super admin exists. Recommended: the owner acts as the second approver until there are three.
