# Account access review

[Verification output](verification.md) · [Draft PR #571](https://github.com/artpromedia/aivo_learning/pull/571)

Start at launch. Check email entry, school access or an invitation, then follow the role-specific handoff. On a paired device, check the learner picker and PIN gate. For a forgotten PIN, select the second of two learners, authenticate as the parent, set and confirm the PIN, then sign out to return to the locked gate. Confirm cancellation and revoked access cannot change a PIN.

The reset uses the existing parent role check, authorized roster and PIN endpoint. A short-lived, tab-local salted digest matches the selected learner. It confers no access. A failed match must never default to another child. The URL carries only the reset intent.

## Visual comparison

Each row links to full-resolution before and after captures. The baseline is `968c65146efb`. These Chromium renders use the source components, local catalogs and synthetic inputs in isolation. They do not exercise live authentication. Viewports are 390 × 844 for English and Arabic phones and 1280 × 900 for English desktop. Full-page captures may extend below the fold.

## 1. Shared access system

Shared AuthCard, heading and verification code control in an isolated fixture. The same example code is shown in each revision.

| View | Before | After |
| --- | --- | --- |
| Phone | ![Shared access system, Phone, before](images/1-before-phone.png) | ![Shared access system, Phone, after](images/1-after-phone.png) |
| Desktop | ![Shared access system, Desktop, before](images/1-before-desktop.png) | ![Shared access system, Desktop, after](images/1-after-desktop.png) |
| Arabic RTL | ![Shared access system, Arabic RTL, before](images/1-before-rtl.png) | ![Shared access system, Arabic RTL, after](images/1-after-rtl.png) |

## 2. Adult entry

Email-first AccessEntry with signed-out provider hooks and the default capability set. No email was sent.

| View | Before | After |
| --- | --- | --- |
| Phone | ![Adult entry, Phone, before](images/2-before-phone.png) | ![Adult entry, Phone, after](images/2-after-phone.png) |
| Desktop | ![Adult entry, Desktop, before](images/2-before-desktop.png) | ![Adult entry, Desktop, after](images/2-after-desktop.png) |
| Arabic RTL | ![Adult entry, Arabic RTL, before](images/2-before-rtl.png) | ![Adult entry, Arabic RTL, after](images/2-after-rtl.png) |

## 3. Recovery and security

RecoveryScreen with the email-only policy. The links stayed in the same order.

| View | Before | After |
| --- | --- | --- |
| Phone | ![Recovery and security, Phone, before](images/3-before-phone.png) | ![Recovery and security, Phone, after](images/3-after-phone.png) |
| Desktop | ![Recovery and security, Desktop, before](images/3-before-desktop.png) | ![Recovery and security, Desktop, after](images/3-after-desktop.png) |
| Arabic RTL | ![Recovery and security, Arabic RTL, before](images/3-before-rtl.png) | ![Recovery and security, Arabic RTL, after](images/3-after-rtl.png) |

## 4. Invitations and codes

WelcomeAcceptForm for a school guardian. The invitation and account details are fictional. Submission was disconnected. Both password fields rendered and the first visibility button was checked in each updated frame.

| View | Before | After |
| --- | --- | --- |
| Phone | ![Invitations and codes, Phone, before](images/4-before-phone.png) | ![Invitations and codes, Phone, after](images/4-after-phone.png) |
| Desktop | ![Invitations and codes, Desktop, before](images/4-before-desktop.png) | ![Invitations and codes, Desktop, after](images/4-after-desktop.png) |
| Arabic RTL | ![Invitations and codes, Arabic RTL, before](images/4-before-rtl.png) | ![Invitations and codes, Arabic RTL, after](images/4-after-rtl.png) |

## 5. Learner entry

LearnerProfileForm on a paired device with sample profiles. A separate keypad check found a minimum height of 64 px and no horizontal overflow in all three updated views.

| View | Before | After |
| --- | --- | --- |
| Phone | ![Learner entry, Phone, before](images/5-before-phone.png) | ![Learner entry, Phone, after](images/5-after-phone.png) |
| Desktop | ![Learner entry, Desktop, before](images/5-before-desktop.png) | ![Learner entry, Desktop, after](images/5-after-desktop.png) |
| Arabic RTL | ![Learner entry, Arabic RTL, before](images/5-before-rtl.png) | ![Learner entry, Arabic RTL, after](images/5-after-rtl.png) |

## 6. Mobile

React Native PinGate rendered through React Native Web in Chromium. The wide frame checks layout only. OS services were disconnected. These are browser captures, not iOS or Android screenshots.

| View | Before | After |
| --- | --- | --- |
| Phone | ![Mobile, Phone, before](images/6-before-phone.png) | ![Mobile, Phone, after](images/6-after-phone.png) |
| Desktop | ![Mobile, Desktop, before](images/6-before-desktop.png) | ![Mobile, Desktop, after](images/6-after-desktop.png) |
| Arabic RTL | ![Mobile, Arabic RTL, before](images/6-before-rtl.png) | ![Mobile, Arabic RTL, after](images/6-after-rtl.png) |

## Release checks still needed

Run the full workspace type checks and browser journeys with the backend available. Exercise recovery links, school SSO, invitation acceptance, a rejected account, guardian reset and return to the selected learner on a shared device. Verify VoiceOver, TalkBack, switch operation and hardware keyboards on device. The patch adds no native modules, entitlements or platform configuration. Use iOS and Android test builds for native confirmation. No app release was attempted.

The next journey after entry continues through family or school setup, adult assessments with optional IEP upload, adaptive Discovery, adult review of the learning profile, the first personalized lesson and saved work on return. Those downstream steps are outside this access PR.
