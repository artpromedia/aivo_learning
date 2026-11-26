# Account access and mobile launch release notes

Customer sign-in starts with email. New parents and guardians can create a family account. A recipient opening an invitation sees the intended role before accepting it. Existing family-device learners can choose their picture and finish a four- to six-digit PIN with Done. Staff use the workforce organization sign-in. Adults who have signed in and verified their email can enroll, replace or remove a separate recovery contact.

## Source and design

The requested working branch `claude/awesome-goldberg-kxfzxo` was at `10d0d881dbe8a90a1835042be38e6e32fc6bfdfd`. Main, `20433c25895af23cbf852f90e855c458256700e8`, contained it and had 14 additional commits. The referenced integration baseline `release/market-ready` pointed to the same main commit when inspected. Work began on `codex/auth-launch-access`.

The approved launch uses the AIVO emblem on #FBFAFE. iPhone and iPad use the same logical mark size. Android uses a padded image inside its safe circle. The cold startup should reveal the first authorized destination as soon as it is usable. Warm foreground returns keep their current context. The slow message appears after 1.5 seconds. An unresolved restore can be retried. A fresh installation can enter the adult account flow directly.

The [approved interactive preview](mobile-launch/approved-preview.html), [source audit, timing targets and storyboard](mobile-launch/design-review.md) and [browser preview checks](mobile-launch/preview-verification.json) record the design reviewed before implementation.

## Deployment order and configuration

1. Apply the journaled database migrations, including `0456_adult_recovery_phones`, and deploy compatible service and web versions with V2 disabled. Deploy the family service integration with its internal origin at `FAMILY_SVC_URL`. Rehearse with fresh synthetic records and previously linked accounts.
2. Configure the target Clerk instance for verified email, the approved sign-in methods and strict enumeration protection. Disable hosted phone signup, phone sign-in and phone-based password reset for the V2 cohort. Verify this in both the hosted and embedded interfaces. Confirm parent creation is enabled only for the intended environment. Configure allowed redirect URLs and verified app links for the exact bundle, including the Expo return URI used for sign-up. Validate organization routing with a test tenant and a provisioned staff operator with the required workforce factor.
3. Set `AIVO_AUTH_ENTRY_V2=true` on the identity service, web BFF and platform-admin together. Use the appropriate `AUTH_PROVIDER` and public Clerk settings. Set `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=true` in the matching native build profile. Rehearse the default-off rollback and access with the current mobile release before enabling a cohort. Run the migration CLI in report-only mode first. Resolve held unverified, phone-dependent or conflicting accounts with the account owner. Running an identity import is a separate operation.
4. Adult recovery contacts use the application's verified-email link, a recent provider verification, the encryption key used by the identity service, and the existing auth quota store. Configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and a dedicated `RECOVERY_PHONE_VERIFY_SERVICE_SID` in the identity service. Restrict permitted countries and spending in that Verify service. A missing provider disables new enrollment. Test provider delivery, rate limits, retry, email dispatch and removal in staging before exposing enrollment.
5. Produce new **iOS and Android native binaries**. The splash resources, bundled fonts and native modules ship in the binaries. An OTA update alone cannot deliver this release. Keep the app's native runtime fingerprint and both previous store binaries available during the phased rollout.

### Recovery-contact behavior

The contact belongs to an adult's AIVO UUID. Enrollment and replacement use a ten-minute challenge bound to the issuing session. Failed or incomplete replacements keep the previous verified contact. Confirmation writes the encrypted contact, audit event and email notice in one transaction. Removal clears both pending and verified values. A recurring cleanup clears expired pending proof material. Both the account view and portability export contain only the ending of the verified number. Account erasure removes the entire record. Identity matching, session creation, new passwords and admin MFA each use their existing, separate authorities.

**Operational limit.** A locked-out adult can use the email recovery or support path. The existing support ticket and read-only impersonation consent do not prove ownership for a credential change. A support agent cannot yet request phone corroboration on an independently verified recovery case. That requires a case-scoped ownership attestation, recovery permission, challenge and audit trail. Keep contact enrollment out of customer rollout until the intended support use is available and verified.

## Release evidence still required

The repository includes component and database tests, the approved HTML and automated native prebuild inspection. For release acceptance, run the mobile launch Maestro flows on the signed binary. Collect cold, retained warm, first-install and invitation starts on a Dynamic Island iPhone, iPad, Android 12+ phone, older Android phone and Android tablet. Measure tap to first visible frame and first usable action. Record any blank, incorrect status bar or wrong-person frame. Verify VoiceOver, TalkBack, large type, Arabic layout, reduced motion, offline retry and interrupted session recovery. Use the thresholds in the approved review as targets. Compare production builds on the same physical devices using the same scenarios.

A staff IdP success, end-to-end real email and SMS delivery, invite redemption against deployed services, hosted return and passkey enrollment on supported hardware require separate staging receipts. No production data, provider settings or production deployment was changed by this work.
