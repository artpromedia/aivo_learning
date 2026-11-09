# Parent ↔ Learner Care-Team Flow

_Last updated: 2026-07-02_

The end-to-end care-team experience behind the learner profile **Team** tab —
the surface reported as _"We couldn't load the care team"_. This documents
the implemented flow, its backend, its states, and its guarantees.

## Root cause of the reported failure (historical)

The Team tab's care-team reads originally hard-failed when learner-scoped
family-svc data was missing or a read errored, throwing the tab into the
generic retry card, and several access-read failures were swallowed
(remind/revoke could claim success without a server confirmation). The fix
chain on this branch (`fix(parent-team)`, `fix(access-model)`,
`fix(sub-apps)` commits): access reads surface real failures; remind/revoke
confirm server-side before claiming success; care-team invitations are
acceptable end-to-end and grant holders can actually read learner data;
learner-scoped reads degrade uniformly to **setup/empty states** instead of
error cards (`degradeSetupToEmpty`); and invite emails became durable +
fail-loud (`email_outbox`, F-20). An empty care team now renders the
invite-first empty state — never a 5XX card.

## Surfaces

| Surface | Route | Files |
|---|---|---|
| Per-learner **Team** tab | `/parent/learners/[learnerId]/team` | `apps/web/src/app/parent/learners/[learnerId]/team/page.tsx` (`TeamHubPage`); tab registered in `components/parent/learner-profile/LearnerTabs.tsx` |
| Top-level **Team & access** | `/parent/team` | `components/parent/views/TeamView.tsx` (grants + invitations + permissions editing) |
| Invite acceptance | `/accept-invite`, `/invite/[token]` | `components/invite/AcceptInviteClient.tsx` |
| Seat usage | shared | `components/parent/TeamSeatUsage.tsx` (server-authoritative) |

## Backend (family-svc)

Canonical care-team surface: `services/family-svc/src/routes/learner-team.ts`
(entitlements, members, per-role invites, resend, cancel, suspend,
reactivate, remove, upgrade-request, downgrade-impact) plus
`collaboration.ts` (members list, accept/decline, pending invites, resend,
member removal) and `access-grants.ts` (grant listing, permission updates,
suspend/restore/revoke). Web client mappings live in
`apps/web/src/lib/api/index.ts` (`getTeamEntitlements`, `listTeamMembers`,
`sendInvite`, `remindTeamMember`, `revokeTeamMember`) and
`lib/api/wire/access.ts`.

Every learner-scoped route authorizes via `requireParentOwner` →
`verifyParentOwnership` (`services/family-svc/src/auth.ts`) — non-parents and
non-owners get 403, cross-parent IDOR is test-covered.

## The flow, step by step

1. **Team tab loads** — members + entitlements fetched; loading state, then:
2. **Empty state** (no members yet): illustrated "no care team members yet —
   invite a teacher, caregiver, or therapist" card with the invite form.
   Empty ≠ error.
3. **Invite**: parent picks a role (teacher / caregiver / therapist — parent
   co-invites exist backend-side), enters an email (validated client-side
   AND server-side, lowercased/trimmed).
4. **Seat enforcement**: the invite button is gated by a server-authoritative
   seat snapshot; a denial returns 402/409/422 and records a durable upgrade
   request — never a silent no-op.
5. **Invitation created** (transactional): scoped to the learner tenant and
   the recipient email, with an expiring token.
6. **Email event**: `sendTeamInviteEmail` writes a durable `email_outbox` row
   for every attempt (pending/sent/failed); production without a configured
   comms channel **fails loud** (`TeamInviteEmailError`) and the UI reflects
   the real delivery status instead of faking success.
7. **Pending list**: the invitation appears with resend + revoke controls.
   Resend/revoke only claim success after server confirmation.
8. **Acceptance**: recipient opens the token link → `AcceptInviteClient` →
   `POST /api/family/collaboration/accept-invite` (token-scoped — accepting
   one invite accepts only that invite). Decline is equally supported,
   including deep-link decline.
9. **Member appears** with their role; role/scope-limited access begins
   (progress viewing, home-practice/homework support, IEP view/contribute,
   session notes — per the grant's permission set, editable from
   `/parent/team`).
10. **Suspend / reactivate / remove**: suspend keeps history; reactivate
    re-checks seat capacity; remove soft-deletes to REVOKED (history
    preserved). Relationship fan-out events (`publishRelationshipEvent`)
    drop live channels in other services on suspend/revoke.
11. **Audit**: every mutation emits a family audit event —
    `RELATIONSHIP_INVITE_CREATED`, `TEAM_INVITE_RESENT`,
    `TEAM_INVITE_REVOKED`, `RELATIONSHIP_SUSPENDED`/`_REACTIVATED`,
    `TEAM_MEMBER_REMOVED`, `RELATIONSHIP_INVITE_DENIED_LIMIT`.

## States the tab renders

Loading · empty (invite-first) · populated (members + pending) · seat-limit
reached (upgrade path) · invite-email delivery warning (real status) ·
error (shared retryable `ErrorState` — only for genuine transport/server
failures, with retry).

## Guarantees

- Empty care team **never** renders an error card.
- No fake success anywhere in the flow (send/resend/revoke/accept all
  confirm server-side; email delivery status is real).
- RBAC + tenant isolation server-side on every route; grant holders' access
  is scoped by role and revocable.
- Invitations are rate-limited and hygiene-checked
  (`invite-rate-limit.test.ts`, `invite-hygiene.test.ts`).

## Test coverage

family-svc (real Postgres): `learner-team-seats.test.ts` (full lifecycle
invite → limit → upgrade → suspend → reactivate),
`team-invite-comms-fail-loud.test.ts`, `collaboration.test.ts`,
`full-chain-invite-flows.test.ts` (invite→accept→read chain),
`caregiver-invite-idor.test.ts`, `teacher-parent-invite.test.ts`,
`invite-rate-limit.test.ts`, `invite-hygiene.test.ts`. Cross-service: e2e
`team-seats.spec.ts` (BFF→family-svc entitlement contract, non-parent denial,
cross-learner isolation).

## Known softness (documented, not broken)

`TeamView`'s Activity tab renders current grant statuses rather than a full
audit-event feed (the richer activity log is noted in-code as a separate
iteration); the audit events themselves are fully written server-side.
