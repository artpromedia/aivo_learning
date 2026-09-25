# 02 — Invitations: identity (new account) vs collaboration (existing account)

Boards: 3e (web), 3f (Android). Journeys: `identity-invitation-acceptance` (web debt), `collaboration-invitation-acceptance` (web + android debt).

## 1. The two acceptances stay distinct

| | Identity invitation | Collaboration invitation |
|---|---|---|
| Who | staff or school/NGO-provisioned guardian with **no account** | caregiver / teacher / therapist / co-parent with an **existing account** |
| Issuer | identity-svc (`district_admin_invites`, `/api/auth/invite/*`) | family-svc collaboration invitations (pending invites by verified email) |
| Web surface | `/accept-invite?token` → `WelcomeAcceptForm` (set password; no prior sign-in) | `/accept-invite?token` → sign-in bounce (`/signin?returnTo=/accept-invite?token=…`) → `AcceptInviteClient`; Clerk-era `/invite/[token]` → `AcceptInviteView` (`team.accept`) |
| Android surface | `InviteGate` (probe ok) → `WelcomeAccept` (`auth-invite-welcome`) | `InviteGate` (reason `collaboration` → `signin`, token held) → `Login` → `AcceptInvite` (`auth-invite-accept`) |
| Effect | account created/activated, `invitation.accepted` audit | relationship row `PENDING → ACCEPTED`, granted role/scope, `invitation.accepted` audit |
| Fixture alias | `invite.identity_new_account` | `invite.collaboration_existing_account` |

**Manifest fix (07 §8):** `collaboration-invitation-acceptance.mobileScreen` says `WelcomeAccept`. `WelcomeAccept.tsx` is the new-account password form. The existing-account path is `InviteGate → Login → AcceptInvite`. Record `AcceptInvite` (with `InviteGate` as the gate) and fix the C5 wording.

## 2. Web flow (board 3e)

### Gate decision — `apps/web/src/app/accept-invite/page.tsx` (server)

1. `previewIdentityInvite(token)` → ok → identity path: `WelcomeAcceptForm` (guardian → onboarding; staff → role home).
2. Reason `collaboration` **or `invalid`** (identity-svc answers 400 for any token it doesn't own — 07 §10) → collaboration path: signed out → `redirect('/signin?returnTo=' + here)`; signed in → `AcceptInviteClient`.
3. Every other reason → `InviteUnavailable` (`data-testid="invite-unavailable-{reason}"`).

Preview is a GET and never consumes. Only **Accept** and **Decline** mutate, each scoped to the token on screen (`api.acceptInvite(token)` for a signed-in invitee; `respondToInvite(token, …)` otherwise). Cancel / Back / "Not now" leave the token unconsumed inside its TTL.

### Screens

- **Preview (landing)** — existing `AcceptInviteView` landing: role pill, heading "{inviter} invited you to support {learner}", "What you'll see" list (`invite.permissions`), addressed-email box with sent/expiry, `Accept invitation` (primary), `Decline` (text), trust line. Add `data-testid`: `invite-preview`, `invite-accept-cta`, `invite-decline`.
- **Sign-in required** (collaboration, signed out) — new small card *before* the redirect is not needed on web (the server redirects). The sign-in page shows the existing returnTo banner; after sign-in the gate renders the preview. Board shows the concept card for parity with Android.
- **Wrong account** — existing `PermissionDenied` branch when `currentEmail ≠ inviteeEmail`: "This invitation is for a different account. It was sent to {invited}. You're signed in as {current}." CTA "Switch account" → `/signin?returnTo=/invite/{token}` (or `/accept-invite?token=`). Never silently merge; never switch families. `invite-wrong-account`.
- **Decline confirm** — existing: "Decline this invitation?" body names the inviter; `Decline` (danger) / `Go back`. Go back sends nothing.
- **Accepted** — existing: check, "You're on {learner}'s team", role-aware next step (assessment for teacher/therapist/caregiver with `learnerId`; dashboard otherwise). Add "The invitation is now used." so the one-time effect is stated.
- **Declined** — existing.
- **Expired / Used** — existing `ErrorState` branches in `AcceptInviteView` (`expiredTitle/Body`, `usedTitle/Body`); on `/accept-invite`, `InviteUnavailable` reasons `expired` / `consumed`.
- **Malformed** — `InviteUnavailable` `invalid` / `unknown` (until 07 §10 lands, a malformed token reaches the collaboration preview, which answers not-found → `AcceptInviteView` error state with retry + help; that is the state to assert).
- **Interrupted sign-in** — closing the tab mid-sign-in consumes nothing; reopening the email link restarts at the gate. Copy on the sign-in page when `returnTo` targets an invitation: `interruptedTitle` "Pick up where you left off" · `interruptedBody` "Your invitation is still waiting. Sign in to accept it."
- **Preview failure (offline / server / rate-limited)** — `InviteUnavailable` `offline` / `server_error` / `rate_limited` with Try again (re-probe). Not consumed.
- **Concurrent / replayed accept** — second accept returns 409 → `consumed` state; no second grant.
- **Lost success response** — accept succeeded server-side but the client got no response: the retry answers 409 → render **Accepted** (not an error) when the pending-invites read confirms the grant; otherwise `consumed`.

### Copy keys (en)

`team.accept.*` additions: `usedNote` "The invitation is now used." · `wrongAccountCta` "Switch account" (exists) · `notNow` "Not now" · `notNowNote` "Your invitation stays open until {date}."
`auth.signin.*`: `interruptedTitle`, `interruptedBody` (above).
`mobile.pages.inviteGate.*` (shared taxonomy, used by web `InviteUnavailable`): existing `expiredTitle/Body`, `consumedTitle/Body`, `revokedBody`, `invalidBody`, `unknownBody`, `rateLimitedTitle/Body`, `offlineTitle/Body`, `serverErrorTitle/Body`, `requestNew`, `requesting`, `requestSent`, `requestFailed`, `tryAgain`, `returnToSignIn`. Suggested en text where the board changed tone: expired body "Invitations last 7 days. Ask for a new one and we'll let the sender know."; consumed body "If that was you, just sign in. If not, ask the sender for a fresh one."

## 3. Android flow (board 3f)

`linking.parseDeepLink` → `{kind:"accept-invite", token}` → `pendingInviteToken` (persisted) → `InviteGate`:

| Gate state | testID | Then |
|---|---|---|
| probing | `auth-invite-gate-probing` | spinner + universal `auth-invite-back-to-sign-in` |
| identity | (bridge) → `auth-invite-welcome` | `WelcomeAccept`: password ×2, policy errors, `createAndStart` |
| signin (collaboration) | `auth-invite-gate-signin`, `-signin-cta` | Login; token held through sign-in and process death; after sign-in → `AcceptInvite` |
| unavailable | `auth-invite-unavailable-{reason}` | transient → `auth-invite-gate-retry`; terminal → `auth-invite-gate-request-new`; always back + help |

`AcceptInvite` (`auth-invite-accept`): preview from `listPendingInvites()` (scoped to the signed-in verified email); `auth-invite-guardian-scope` for parent role; **mismatch** banner `auth-invite-mismatch` only from family-svc's addressed email; "Switch account" logs out and re-holds the token; Accept (`api.acceptInvite(token, {role, learnerId})`) → `auth-invite-accepted` + `-accepted-continue` (one forward action); 409 → `auth-invite-unavailable-consumed`; nothing pending → `auth-invite-empty`; failure → `acceptFailed` text, Try again.

Additions: disable Accept while a mismatch banner is shown (currently only informative); "Not now" label for the universal back on the signin branch (`notNow`) with the note that the invitation stays open; on `WelcomeAccept` keep the existing back.

## 4. Secrecy and isolation (design constraints the UI honours)

- Raw tokens never appear in text, `data-*` attributes, testIDs, analytics or screenshots; masked email only (`maskEmail`).
- The web token travels only in `returnTo` and the request body; never persisted client-side beyond the URL.
- Previews are cache-busted GETs; a preview retry never consumes.
- Test isolation: each attempt uses a fresh token minted immediately before the consuming step; web, Android and iOS never share or revoke each other's tokens (C4).

## 5. Action table

| Action | Route | Auth | Persistence | Error state | Acceptance |
|---|---|---|---|---|---|
| Preview identity invite | identity-svc preview via `previewIdentityInvite` / `previewInvite` | none (token) | none | reason-mapped unavailable | preview twice → still valid |
| Preview collaboration invite | `api.getInvite(token)` / `listPendingInvites()` | signed-in verified email | none | error state w/ retry + help | not consumed |
| Accept identity | `POST /api/auth/register` (welcome path) | token + password policy | account created/activated; `invitation.accepted` | policy message; server error | account exists once; no merge with a signed-in account |
| Accept collaboration | `api.acceptInvite(token)` (web) · `api.acceptInvite(token,{role,learnerId})` (native) | signed-in invitee = addressed email | row ACCEPTED, grant created; `invitation.accepted` | 409 consumed · recipient mismatch · generic failure | authoritative read shows exact learner/role; second accept = 409, no second grant |
| Decline | `respondToInvite(token,false)` · `api.declineInvite` | same | row DECLINED, inviter notified | failure text + retry | one row changed |
| Request new | `POST /api/bff/identity/api/auth/invite/request-new` · `requestNewInvite` | token | server rotates token, notifies inviter | `requestFailed` | old token unusable |
| Cancel / Not now / Back | — | — | none | — | token unconsumed inside TTL |

## 6. Acceptance tests (C4 / C5)

Web identity: open real URL → preview (unconsumed) → set password → accepted → persisted account/membership + audit; signed-in unrelated account → sign-out-and-accept offer, no merge.
Web collaboration: signed out → sign-in → preview → accept as intended recipient → authoritative learner/family role read; wrong recipient → wrong-account, Accept unavailable.
Negatives (both): malformed, expired, revoked, consumed, wrong recipient, Cancel/Back, preview failure (offline/server), interrupted sign-in, concurrent/replayed accept, lost success response — none creates a duplicate account, grant or acceptance effect; preview failures consume nothing.
Android: same through `InviteGate → Login → AcceptInvite`; `auth-invite-accepted` asserted; pending-invites no longer lists the token afterwards.
