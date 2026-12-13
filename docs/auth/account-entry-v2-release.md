# Account access and mobile launch release notes

Customer sign-in starts with email. New parents and guardians can create a family account. A recipient opening an invitation sees the intended role before accepting it. Existing family-device learners can choose their picture and finish a four- to six-digit PIN with Done. Platform staff sign in to the staff console with email, password and MFA behind Cloudflare Access (see docs/security/platform-admin-access-policy.md). Adults who have signed in and verified their email can enroll, replace or remove a separate recovery contact.

## Source and design

The requested working branch `claude/awesome-goldberg-kxfzxo` was at `10d0d881dbe8a90a1835042be38e6e32fc6bfdfd`. Main, `20433c25895af23cbf852f90e855c458256700e8`, contained it and had 14 additional commits. The referenced integration baseline `release/market-ready` pointed to the same main commit when inspected. Work began on `codex/auth-launch-access`.

The approved launch uses the AIVO emblem on #FBFAFE. iPhone and iPad use the same logical mark size. Android uses a padded image inside its safe circle. The cold startup should reveal the first authorized destination as soon as it is usable. Warm foreground returns keep their current context. The slow message appears after 1.5 seconds. An unresolved restore can be retried. A fresh installation can enter the adult account flow directly.

The [login design comparison and actual React screenshots](sign-in-design-verification.md) records the measured colors, targets and typography on both baselines. The [approved interactive preview](mobile-launch/approved-preview.html), [source audit, timing targets and storyboard](mobile-launch/design-review.md) and [browser preview checks](mobile-launch/preview-verification.json) record the design reviewed before implementation.

## Deployment order and configuration

1. Apply the journaled database migrations, including `0456_adult_recovery_phones`, and deploy compatible service and web versions with V2 disabled. Deploy the family service integration with its internal origin at `FAMILY_SVC_URL`. Rehearse with fresh synthetic records and previously linked accounts.
2. Configure the target Clerk instance for verified email, the approved sign-in methods and strict enumeration protection. Disable hosted phone signup, phone sign-in and phone-based password reset for the V2 cohort. Verify this in both the hosted and embedded interfaces. Confirm parent creation is enabled only for the intended environment. Enable **Authenticator application** (TOTP) multi-factor authentication on the Clerk instance — checked by an operator in the Clerk Dashboard under **Configure → User & Authentication → Multi-factor → Authenticator application**. Under account entry V2, `identity-svc` refuses district and school staff sessions that lack a fresh second factor (`mfa_required`), and staff with no enrolled factor must be able to enroll an authenticator app on "Confirm it's you"; if TOTP is disabled on the instance, enrollment fails as unavailable. Enable authenticator-app (TOTP) multi-factor on the staging Clerk instance first, and verify the production Clerk instance has the identical setting enabled before shipping `AIVO_AUTH_ENTRY_V2=true` to production. Configure allowed redirect URLs and verified app links for the exact bundle, including the Expo return URI used for sign-up. Validate organization routing with a test tenant and a provisioned staff operator who completes the required authenticator-app workforce factor.
3. Set `AIVO_AUTH_ENTRY_V2=true` on the identity service, web BFF and platform-admin together. The flag does not decide how platform staff sign in: platform-admin code no longer reads it, and identity-svc closes the staff password door only when `PLATFORM_STAFF_SSO_REQUIRED=true` (off today; see `docs/security/platform-admin-access-policy.md`). Use the appropriate `AUTH_PROVIDER` and public Clerk settings. Set `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=true` in the matching native build profile. Rehearse the default-off rollback and access with the current mobile release before enabling a cohort. Run the migration CLI in report-only mode first. Resolve held unverified, phone-dependent or conflicting accounts with the account owner. Running an identity import is a separate operation.
4. Adult recovery contacts use the application's verified-email link, a recent provider verification, the encryption key used by the identity service, and the existing auth quota store. Configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and a dedicated `RECOVERY_PHONE_VERIFY_SERVICE_SID` in the identity service. Restrict permitted countries and spending in that Verify service. A missing provider disables new enrollment. Test provider delivery, rate limits, retry, email dispatch and removal in staging before exposing enrollment.
5. Produce new **iOS and Android native binaries**. The splash resources, bundled fonts and native modules ship in the binaries. An OTA update alone cannot deliver this release. Keep the app's native runtime fingerprint and both previous store binaries available during the phased rollout.

### Recovery-contact behavior

The contact belongs to an adult's AIVO UUID. Enrollment and replacement use a ten-minute challenge bound to the issuing session. Failed or incomplete replacements keep the previous verified contact. Confirmation writes the encrypted contact, audit event and email notice in one transaction. Removal clears both pending and verified values. A recurring cleanup clears expired pending proof material. Both the account view and portability export contain only the ending of the verified number. Account erasure removes the entire record. Identity matching, session creation, new passwords and admin MFA each use their existing, separate authorities.

**Operational limit.** A locked-out adult can use the email recovery or support path. The existing support ticket and read-only impersonation consent do not prove ownership for a credential change. A support agent cannot yet request phone corroboration on an independently verified recovery case. That requires a case-scoped ownership attestation, recovery permission, challenge and audit trail. Keep contact enrollment out of customer rollout until the intended support use is available and verified.

### Direct invitation accept and the tenant door

The family service's direct accept, `POST /api/access/invitations/:id/accept`, follows the sign-in door of the invitation's tenant. On a `legacy` or `dual` tenant it accepts any valid session, as before. On a `clerk` tenant it answers 403 `verified_invitation_required` unless the session came through the verified sign-in (`amr` contains `clerk`). An invitation that is already accepted, cancelled or expired answers 409 or 410 before this check, for every session.

Before moving a tenant's door to `clerk`, confirm each of these for that tenant:

1. Every client that accepts invitations for the tenant's users signs in through the verified sign-in. The callers of the direct accept are the web accept screen, the shared API client, the adult journeys transport and the mobile apps.
2. Those clients handle `verified_invitation_required` by sending the recipient to the verified sign-in and back to the invitation. No client handles this code yet.
3. A token minted after a session refresh on that tenant still carries `clerk` in `amr`.

The other acceptance routes in the family service (the collaboration accept and the adult journeys accept) do not read the tenant door.

## Release evidence still required

The repository includes component and database tests, the approved HTML and automated native prebuild inspection. For release acceptance, run the mobile launch Maestro flows on the signed binary. Collect cold, retained warm, first-install and invitation starts on a Dynamic Island iPhone, iPad, Android 12+ phone, older Android phone and Android tablet. Measure tap to first visible frame and first usable action. Record any blank, incorrect status bar or wrong-person frame. Verify VoiceOver, TalkBack, large type, Arabic layout, reduced motion, offline retry and interrupted session recovery. Use the thresholds in the approved review as targets. Compare production builds on the same physical devices using the same scenarios.

A staff IdP success, end-to-end real email and SMS delivery, invite redemption against deployed services, hosted return and passkey enrollment on supported hardware require separate staging receipts. No production data, provider settings or production deployment was changed by this work.

### Local verification on this branch

| Area | Evidence |
|---|---|
| Identity, invitation, migration and session authority | 209 tests across eleven files passed. PostgreSQL cases covered invitations, concurrent learner-PIN lockout, credential and membership checks, expiry outside UTC and revocation. Focused strict TypeScript checks passed for the changed identity, recovery-contact and governance files. |
| Optional recovery phone | A local Clerk-signed fixture, Fastify and PostgreSQL exercised enrollment, replacement, wrong code, wrong session, replay, removal, owner notifications and audit. A separate run included the actual cookieless Next gateway over HTTP. The SMS provider was simulated. The exact SQL migration passed an isolated down/up/repeat-up check with the erasure fence present. |
| Workforce | The targeted console suite passed 104 checks. Browser checks exercised the English and Arabic staff entry and refused password requests. Real workforce IdP and staff factor ceremonies need staging. |
| Customer React | 145 tests passed across 14 suites covering routing, account access components, device pairing and consent in PostgreSQL-compatible PGlite, and localization. The customer web catalogs have 61 access messages in each of ten languages. The combined full-program TypeScript check exceeded the local memory limit. |
| Native launch | Expo SDK 54 generated both native projects. The verification script checked the centered storyboard, status icon appearance, background, five embedded font aliases and generated image densities. The launch work passed 119 Node checks and 40 Jest checks. All ten native account-entry catalogs have 86 translated keys with matching interpolation parameters. The full mobile TypeScript run exceeded the local memory limit. |
| Design preview | A browser rendered 960 combinations and 2,610 frames with zero JavaScript errors. All measurements from these runs concern the HTML preview. |

Native passkey availability depends on the installed platform and registered domain. The native entry presents a supported explicit passkey action. Conditional passkey autofill is unavailable in the pinned native SDK. Existing users of unsigned browser learner-profile cookies need an authenticated guardian to pair the device for V2. The current role registry has no distinct community facilitator grant. Keep those invitations in the existing review process until that authorization contract is defined.
