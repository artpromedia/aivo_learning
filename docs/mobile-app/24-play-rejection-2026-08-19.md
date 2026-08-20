# Play rejection 2026-08-19 — analysis + remediation playbook

Play Console → Policy status shows two "Update rejected" rows (Aug 19, 2026):

1. **Not adhering to Google Play Developer Program policies** (generic banner
   — the row's arrow / the Policy status email names the exact policy).
2. **Data safety section in Google Play User Data policy: Invalid Data
   safety form.**

## 1. What changed in the rejected binary (repo forensics)

The submission was the first binary carrying the **Clerk adult-auth
migration** (ADR 0022) and the **first-party crash telemetry**
(`23-app-review-2026-08-12.md` §3a). Verified deltas vs. the previously
approved build:

- **Phone-number collection is live.** Adult sign-in offers SMS OTP;
  production builds ship `EXPO_PUBLIC_CLERK_SMS_ENABLED=true`
  (`apps/mobile/eas.json`) against the live instance `clerk.aivolearning.com`.
  Google's reviewer SEES a phone-number entry field at sign-in.
- **All adult auth flows through Clerk** — a third-party **service
  provider** processing email/phone/name/password digests on AIVO's behalf;
  AIVO mirrors verified email/phone into `user_contact_methods`. Learners
  (children) never touch Clerk — PIN flow unchanged, no contact data.
- **Crash logs are now collected** (first-party `/api/client-errors`).
- **No new permissions**: `@clerk/expo` is JS-only (autolinking-excluded,
  empty Android manifest — `clerk-native-exclusion.test.ts`); `app.json`
  `android.permissions` is still `[]`; no `AD_ID`, no SMS permissions
  (the OTP is typed by the user, never read from the inbox).

The live Data safety form predates all of this — and the two most recent
data-type deltas (phone number, crash logs) are exactly the classes Google's
review detects (a visible phone field; a declared-vs-observed diff). That is
the textbook trigger for "Invalid Data safety form".

## 2. Remediation — Play Console, in order

### 2a. Read the exact citations first (2 minutes)

Open both rejection rows (the → arrows) and the Policy status email. Row 1
is a generic banner; its detail page names the concrete policy section and
often includes a screenshot. Everything below covers the near-certain
causes, but confirm nothing else is cited (e.g. a listing/metadata item)
before resubmitting.

### 2b. Fix the Data safety form (App content → Data safety)

**Confirmed citation (issue detail page, version code 214): "Data safety
(Email address not declared)"** — Google's traffic analysis observed email
transmitted off-device (the Clerk sign-in) while the live form does not
declare even email. ROOT CAUSE CONFIRMED in the console (2026-08-20): the
form's master toggle — "Does your app collect or share any of the required
user data types?" — was answered **No**; the live form declared zero
collection for an app that collects eleven data types. Re-enter the COMPLETE
form from
the derived matrix (`21-store-review-package.md` §2.3) in one pass — fixing
only the named type invites rejection ping-pong (the next automated pass
cites the next undeclared type, "User IDs" being the classic follow-up for
account-based apps; the matrix now carries that row too). Scroll the issue
page's evidence table fully — it says "may also be found in other
locations" and can list more rows than the first.

What the form must declare (the citation proves the live form is far more
minimal than assumed — treat every row below as a delta):

| Section | Change |
|---|---|
| Personal info → **Phone number** | **Collected = YES** (new). Optional (email/password sign-in remains available). Purposes: Account management, App functionality. Not shared. Encrypted in transit. User can request deletion. |
| App info and performance → **Crash logs** | **Collected = YES** (new). Purpose: App functionality (diagnostics). Not shared. Anonymous/not linked to identity. Ephemeral = No. |
| Personal info → **Email address, Name** | **Collected = YES — this is the CONFIRMED citation: the live form declared neither.** Required (account-based). Purposes: Account management, App functionality. Not shared. Encrypted in transit. Deletable. |
| Personal info → **User IDs** | **Collected = YES** (account identifiers: AIVO UUID, Clerk user id). Same answers as email. Declare proactively — the classic follow-up citation. |
| "Is data shared with third parties?" | **Still NO.** Clerk (and its SMS carrier) processes auth data strictly on the developer's behalf under contract — Play's User Data policy treats service-provider transfers as *collection*, not *sharing*. Keep every "shared" answer as-is. |
| Data deletion | Unchanged: in-app request flow + `https://app.aivolearning.com/delete-account`. |

Submit the form — Play re-reviews it with the next release submission.

### 2b.1 Wizard answer key (exact clicks, recorded as entered 2026-08-20)

**Step 2 — Data collection and security**: master toggle **Yes** (the
rejected form said No — the root cause); Families-commitment badge **Yes**
(optional, truthful, good trust signal); encrypted in transit **Yes**;
deletion request **Yes** + `https://app.aivolearning.com/delete-account`.
Account-creation methods: **Username and password** (email+password,
invite-accept), **Username and other authentication** (email/SMS OTP;
learner PIN), **Username, password, and other authentication** (password +
TOTP/email MFA), **OAuth** (Google/Apple/Microsoft via Clerk). Account
deletion URL: same delete-account URL; partial-data deletion **Yes**
(Privacy center consent revocation + per-learner erasure requests).

**Step 3 — Data types (13 boxes, by console section)**:

| Console section | Check |
|---|---|
| Personal info | Name · Email address · User IDs · Phone number |
| Financial info | Purchase history (only — payments ride Play Billing) |
| Health and fitness | Health info |
| Photos and videos | Photos |
| Files and docs | Files and docs (IEP document import) |
| Messages | Other in-app messages (care-team messaging) |
| App activity | App interactions · Other user-generated content (tutor/homework conversations, assessment responses) |
| App info and performance | Crash logs |
| Device or other IDs | Device or other IDs |

Deliberately UNCHECKED, with rationale: **Address / Location** — the
teacher-entered school ZIP/region (learner provisioning, curriculum
resolution) is institutional metadata about the school, not a user mailing
address or device location; no location API or permission exists in the
manifest. **Installed apps** — never read (Focus manages only AIVO itself).
Race/ethnicity, political/religious beliefs, sexual orientation, audio,
contacts, calendar, browsing history, SMS/call logs: no source exists.

**Step 4 — handling**: every type Collected, NOT shared, not ephemeral.
Required: Name, Email, User IDs, App interactions, Other user-generated
content, Crash logs. Optional: Phone, Photos, Files and docs, Health info,
Messages, Purchase history, Device/other IDs. Purposes: Account management
+ App functionality for the identity types; App functionality (+
Personalization for App interactions / UGC) for the rest.

### 2c. Candidates for rejection row 1 (check each against the citation)

- **User Data policy (most likely — same-day pair with the form row).** If
  the citation is the User Data / prominent-disclosure section, fixing the
  form (2b) IS the remediation; no app change is required because the data
  practices themselves are compliant (adult-only phone collection, consented
  child data, no sharing).
- **Families policy re-answer.** New personal-data type in a mixed-audience
  app can require re-answering App content → Target audience and content.
  Truthful answers: phone numbers are collected from ADULTS only (the child
  flow is the PIN picker — no text entry of contact data); no ads; no AAID
  (permission absent from the manifest).
- **Child safety standards (CSAE) declaration** — checklist §3 row is
  PENDING-OPERATOR. If it was never completed in App content → Child safety
  standards, complete it now (published standards URL + child-safety
  contact); an incomplete declaration blocks/rejects updates on its own.
- **App access.** Auth moved to Clerk: verify the review credentials in App
  content → App access still sign in on the NEW build
  (`testparent@aivolearning.com` + password — the password lane is still
  first-class and the migration imported argon2id digests, but verify the
  review tenant's adults were actually migrated: `pnpm auth:migrate:clerk`
  run log). A reviewer who cannot sign in gets generic policy rejections.

### 2d. Resubmit

Data safety form changes take effect on review of the next submission:
create a new release with the SAME AAB (no code change is required for the
near-certain causes) — or the next scheduled build — and submit. If row 1's
citation turns out to be something the fixes above don't cover, use the
"appeal" link on its detail page only if you believe the citation is
factually wrong; otherwise fix what it names first.

## 3. Repo state (kept in lockstep by this playbook's change set)

- `21-store-review-package.md` §1/§2.1/§2.2/§2.3/§5 now describe the Clerk
  reality (dependency list, Clerk service-provider bullet, phone-number rows
  in BOTH store matrices, reviewer-notes password-lane note).
- `store-submission-checklist.md` §2 rows carry the phone/crash deltas and
  point here; §3's age-rating row explains why `expo-web-browser` (Clerk
  SSO tabs) is still not "unrestricted web access".
- **Apple heads-up**: the SAME phone-number delta applies to the next App
  Store submission — App Privacy must add Contact Info → Phone Number
  (matrix already updated in §2.2) BEFORE the next Apple review, or the
  2.3.6-style accurate-metadata risk simply moves to Apple.
