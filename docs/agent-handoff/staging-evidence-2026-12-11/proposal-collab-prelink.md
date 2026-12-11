# Proposal: Honour Explicit Migration Pre-Links in Collaboration Invitation Acceptance (O-1)

Decision input for owner decision **O-1** (if approved, implemented by the lead as **L-4**). No product rules in `services/identity-svc` are changed by this document.

## The Case

Under account entry v2, a pre-Clerk adult whose account was imported into Clerk ahead of cutover holds a `clerk_migration_ledger` row binding their Clerk user id to their existing AIVO `user_id`, but does not yet have an `identity_links` row until their first sign-in.

- On ordinary sign-in (`/signin`), `AccessEntry` runs `/api/auth/clerk/session` (`resolveClerkIdentity` Gate 2), which reads `clerk_migration_ledger`, creates the `identity_links` row idempotently (`source: "migration"`), and opens the user's existing account.
- On a collaboration invitation (`/invite/<token>`), `AccessEntry` refreshes the invitation card instead of starting the session exchange (`AccessEntry.tsx:73`), and clicking Accept calls `POST /api/auth/clerk/accept-invite` first (`AccessInvitation.tsx:161`).
- Inside `bootstrapClerkCollaborationInvite` (`services/identity-svc/src/services/clerk-collaboration-invite.ts:107-126`), only an existing active `identity_links` row is accepted. When no link exists yet, the no-link branch queries `users`, `user_contact_methods`, and `clerk_migration_ledger` as collisions and unconditionally returns `409 identity_review`.

Result: a migrated adult whose first v2 sign-in comes through a collaboration invitation hits a permanent `409 identity_review` on every attempt (with AG-2, routed honestly to the `IdentityReview` screen instead of a misleading retry banner, but still blocked until they either sign in separately through `/signin` first or complete manual review).

## The Option

In the no-link branch of `bootstrapClerkCollaborationInvite`, honour an explicit pre-link from `clerk_migration_ledger` **only** (never email possession alone, and not Clerk `profile.externalId` without a ledger row):

1. Look up `clerk_migration_ledger` by `clerk_user_id = clerkToken.subject` with issuer check (`issuer IS NULL OR issuer = clerkToken.issuer`) and eligible migration status (`status IN ('created', 'linked')` — never `quarantined`, `collision`, `failed`, or `skipped`).
2. Load and lock the referenced `users` row and require every invariant to hold: active (`deactivatedAt IS NULL`), `emailVerified === true`, non-platform family role equal to the invitation's role (`PARENT`, `CAREGIVER`, `THERAPIST`, or `TEACHER`), normalized email equal to the invitation's verified `invitedEmail` (which Clerk already verified on `profile.verifiedEmails`), and consistent with any already-recorded recipient on the locked invitation target(s).
3. Create the `identity_links` row inside the same transaction via the same idempotent `createLinkIdempotent` path (`source: "migration"`) that `resolveClerkIdentity` uses, throwing `LinkRace` to retry cleanly if a concurrent sign-in won the insert race.
4. Keep all downstream checks unchanged: `decideTenantSessionAccess` on both the inviting family tenant and the recipient's home tenant, MFA enforcement in `acceptCollaboration`, and `acceptedFor` idempotency on consumed invitations.

Email possession alone must still return `409 identity_review`. Scope note: the separate identity-invitation route (`services/identity-svc/src/routes/clerk-exchange.ts:768-785`) has a parallel `clerk_migration_ledger` collision check; keep it unchanged unless O-1 explicitly expands scope to identity invitations as well.

## Security Argument

**For approving (ledger row only):**

- **Authority parity with Gate 2.** A `clerk_migration_ledger` row is written solely by AIVO's controlled migration importer inside AIVO's database and binds `(user_id, clerk_user_id, issuer)`. Honouring it during invitation acceptance trusts the exact same server-owned record that ordinary sign-in already trusts.
- **Strictly narrower than ordinary sign-in.** Beyond matching `clerk_user_id` and `issuer`, this path additionally requires possession of a live, unrevoked invitation token, Clerk-verified ownership of the exact `invitedEmail`, matching AIVO `emailVerified`, and an exact match on the invited family role. It cannot escalate privileges, adopt a staff/platform account, or cross-link a different adult's mailbox.
- **Database authority over provider metadata.** Restricting pre-links to `clerk_migration_ledger` (excluding `profile.externalId` alone) keeps the link decision inside AIVO's transactional database rather than trusting a mutable provider attribute.
- **Removes a real user dead end.** Migrated caregivers and co-parents opening their first v2 email invite are not stranded in manual identity review or forced to discover an undocumented workaround of signing in at `/signin` first.

**Against approving:**

- **Second link-minting entry point.** Minting `identity_links` from `/api/auth/clerk/accept-invite` in addition to `/api/auth/clerk/exchange` creates two call sites that must stay aligned on ledger status filtering (`quarantined`/`collision`), issuer pinning, and audit conventions.
- **Earlier activation of a bad import row.** If a migration batch mis-mapped a `clerk_user_id` to the wrong `user_id`, an invite click could materialize the link without the user visiting `/signin` first — though the extra invited-email and role equality checks make a mis-mapped row less likely to link here than on `/signin`.
- **Workaround exists.** Requiring migrated adults to complete one ordinary sign-in before accepting a collaboration invite keeps all pre-link adoption inside `resolveClerkIdentity`, at the cost of friction and support tickets for invite-first users.

## Exact Files and Functions That Would Change (L-4)

- `services/identity-svc/src/services/clerk-account-resolution.ts`: extract and export a narrow transactional helper (for example `linkMigratedCollaborationRecipient` beside `linkNewCollaborationRecipient` at lines 233–260) that reuses `createLinkIdempotent` (lines 180–230) with `source: "migration"` and enforces the active-user, `emailVerified`, family-role, and verified-email preconditions.
- `services/identity-svc/src/services/clerk-collaboration-invite.ts`: in `bootstrapClerkCollaborationInvite` (no-link branch, lines 117–140), resolve an eligible `clerk_migration_ledger` pre-link via the shared helper before falling through to the existing-email collision refusal and new-user provisioning path, preserving `pg_advisory_xact_lock`, `LinkRace` retry, `decideTenantSessionAccess`, and `acceptedFor`.
- `services/identity-svc/tests/clerk-collaboration-invite.test.ts`: add PostgreSQL-backed integration tests for the positive and negative cases below.

## Tests That Would Prove It

1. **Positive — valid ledger pre-link:** pre-Clerk `CAREGIVER` (and `PARENT`) with a `clerk_migration_ledger` row matching `clerk_user_id` and `issuer`, verified email matching the invite, and matching role accepts the collaboration invitation; returns `ok: true` with the existing `user.id`, creates one `identity_links` row (`migrationSource: "migration"`), creates no second user or personal tenant, and stays idempotent under concurrent calls and retries.
2. **Negative — email match without a ledger row:** existing AIVO user holds the invited verified email and role with no `clerk_migration_ledger` row; returns `409 identity_review`, creates zero `identity_links` rows, and creates no shadow user.
3. **Negative — ledger row for a different user:** `clerk_migration_ledger` row for `clerkToken.subject` points to user B whose email does not match the invited email (or whose `user_id` conflicts with a locked target's `recipient`); returns `409 identity_review` and creates zero links.
4. **Negative — role mismatch:** `clerk_migration_ledger` row points to the user holding the invited email, but that user has a different role (e.g. `PARENT` receiving a `CAREGIVER` invite, or a `DISTRICT_ADMIN` / `PLATFORM_ADMIN` account); returns `409 account_role_mismatch` (or `409 identity_review` for non-family/privileged roles) and creates zero links.
5. **Negative — disallowed ledger or account state:** issuer mismatch, `quarantined` / `collision` / `failed` ledger status, `deactivatedAt` set, `emailVerified = false`, or `profile.externalId` set without a ledger row; each returns `409 identity_review` and creates zero links.
