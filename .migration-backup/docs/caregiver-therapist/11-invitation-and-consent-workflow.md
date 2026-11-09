# 11. Invitation and consent workflows

## Caregiver invitation (happy path)

```
Parent picks learner               Parent selects permission preset           Caregiver receives email
        │                                       │                                     │
        ▼                                       ▼                                     ▼
[parent web UI]            POST /api/access/learner/:id/invite/caregiver       (token in link)
                                                │
                                                ▼
                              access_invitations row created
                                  status=PENDING, token_hash set
                                                │
                                                ▼
                                      Caregiver clicks accept link
                                                │
                                                ▼
                                POST /api/access/invitations/:id/accept (token)
                                                │
                                ┌───────────────┼─────────────────┐
                                ▼               ▼                 ▼
                  expires_at < now?      token mismatch?     identity mismatch?
                       │                       │                   │
                     410                     400 token         403
                                                │
                                                ▼
                                     learner_access_grants row created
                                         status=ACCEPTED
                                  access_grant_permissions seeded from
                                       invitation.permissions
                                  invitation.token_hash cleared (single-use)
                                                │
                                                ▼
                                  Caregiver is now in scope; the resolver
                                  evaluates permissions for every read/write
```

## Therapist invitation (parent-invited)

Same as caregiver but with `relationship='parent_invited_therapist'`. The
parent must own the learner — district invitations require a district-admin
role and go through the same endpoint with `source='district'`.

## District therapist provisioning

District/school admin POSTs `/api/access/caseload` with the therapist
user id, learner id, and organization id. The therapist sees the learner
appear in their caseload immediately. No parent action is required — but
the policy resolver still requires that the caller's tenant matches.

## Consent

When a permission carries a `sensitive_category` (e.g.
`therapist.support_plan.view`), the inviting parent's consent action is
recorded as a `consent_records` row and referenced from the grant
(`learner_access_grants.consent_record_id`). Withdrawing consent flips
the grant to `SUSPENDED` and writes a `relationship_status_history` row.

## Token lifecycle

1. Token is generated at invitation create time
   (`crypto.randomBytes(32).toString("base64url")`).
2. Only the SHA-256 hash is persisted in `access_invitations.token_hash`.
3. The raw token is emailed.
4. On accept, the hash is matched and then cleared — replays return
   `400 policy.denied_invalid_token`.
5. `expires_at` is 72 hours by default. Resend regenerates the token AND
   extends the expiry. Cancel sets the hash to NULL so the existing
   email's token is unusable.

## Auto-accept (existing user)

If the recipient's email matches an existing AIVO user at invite time,
`recipient_user_id` is pinned. The accept endpoint then requires the
accepter to be that user (no email-only acceptance possible). The token is
still required for cryptographic single-use enforcement.
