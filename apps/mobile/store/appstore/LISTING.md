# Apple App Store listing (en-US)

Companion to `../playstore/LISTING.md` (same voice, Apple field limits and
Apple-specific compliance). Facts derived from the repo: 14 tutors
(`services/tutor-svc/src/content-packs/`), prices + optional non-renewing
30-day family trial (`packages/billing-entitlements/src/plans.ts` / `offers.ts` / `addons.ts`),
URLs (`docs/release/store-submission-checklist.md` §4 — bare-domain marketing
origin must serve the same documents as `app.aivolearning.com`).

Compliance guardrails baked into this copy (do not "improve" them away):

- Subscription section states name, per-learner price, auto-renew and cancel
  mechanics + Terms/Privacy links (guideline 3.1.2). Paid subscriptions charge
  at confirmation of purchase; the optional 30-day family trial is non-renewing
  and never requires a payment method.
- No references to other mobile platforms or stores (2.3.10); "web" is fine.
- AIVO Focus is NOT in this release (release-scope:post-v1) and must not
  appear in this listing at all — no feature bullet, no add-on price, no
  screenshot. The first release ships the "initial" scope
  (packages/mobile-store-contract MOBILE_RELEASE_PROFILES): the Focus product
  has no App Store Connect record, so naming it breaks guideline 2.3 (accurate
  metadata) and would advertise a purchase the binary cannot complete. When
  Focus does ship, the copy rule is: distraction-free learning for AIVO
  sessions — NEVER "parental control app", never "locks any device" (§5a).
- No medical/diagnostic claims: the app supports IEP goals and therapy
  coordination; it never diagnoses (mirrors the privacy stance).
- Family-managed framing, not "for kids" marketing — the app is
  mixed-audience and deliberately NOT in the Kids Category (§3.1).
- Every feature named ships in the current build (accurate metadata, 2.3).

## App Information

**Name (30 max):** AIVO Learning

**Subtitle (30 max):** Calm, adaptive learning

**Category:** Education (secondary: none)

**Copyright:** © 2026 Aivo AI Learning Technologies Inc.

**Support URL:** https://aivolearning.com
**Marketing URL:** https://aivolearning.com
**Privacy Policy URL:** https://aivolearning.com/privacy

**Keywords (100 max):**

```
iep,special education,adaptive,tutor,dyslexia,autism,adhd,math,reading,homeschool,sel
```

## Promotional text (170 max — editable without review)

```
New: homework help that reads photos and PDFs, sign-in with email code,
Apple, Google, or Microsoft, and faster, more reliable lessons.
```

## Description (4,000 max)

```
Learning support should adapt to the learner - not the other way around.

AIVO Learning brings personalized tutoring, accessible lessons, and clear
progress tools together in one connected experience for learners, families,
teachers, caregivers, and therapists.

PERSONALIZED LEARNING

- Learn with 14 subject tutors covering math, reading, writing, science,
  coding, life skills, and more.
- Get step-by-step explanations, hints, read-aloud support, and alternate
  approaches.
- Snap a photo or upload a PDF of homework and work through it together,
  with a digital scratch pad to show your thinking.
- Continue across phone, tablet, and web.

SUPPORT THAT FITS

- Lessons adjust pacing, reading demand, visual support, and challenge.
- Reduced-motion, audio-first, read-aloud, and adjustable support settings
  help create a calmer experience.
- Large touch targets and clear navigation support independent use.

CONNECTED PROGRESS

- Families can review learning activity, goals, achievements, and usage.
- Teachers, caregivers, and therapists can coordinate around authorized
  learners.
- IEP-aligned goals and evidence help make progress easier to understand.

FAMILY CONTROLS

- Children use simple profiles with a PIN their parent sets - no child
  email, phone number, or password.
- Parents manage consent, review and correct what AIVO knows, export
  learner records, and request account deletion anytime in Settings.

PRIVACY AND CONTROL

AIVO adapts lessons using observable learning signals: practice results,
chosen breaks, and supports your family approves. It never infers emotions
or diagnoses. Parents review and correct what AIVO knows, can export
learner records, and can request account deletion anytime in Settings or at
app.aivolearning.com/delete-account. AIVO does not sell learner data or use
personally identifiable learner data to train third-party foundation
models. Security and compliance status, including what is still in
progress, is published at aivolearning.com/trust.

SUBSCRIPTIONS

Some features require an eligible subscription or organization-provided
access; available features vary by role, plan, and region. Optional
per-learner plans: AIVO Pro (USD $119.00/learner/month) and AIVO Premium
(USD $149.99/learner/month). Eligible households may also start one
optional non-renewing 30-day family trial for one learner with no payment
method required; after 30 days the learner returns to Free unless you
choose a separate paid subscription. One paid subscription covers exactly
one learner. Payment is charged to your Apple Account at confirmation of
purchase. Subscriptions renew automatically unless cancelled at least 24
hours before the end of the current period; manage or cancel anytime in
your App Store account settings. Prices shown in USD and may vary by region.

Terms: https://aivolearning.com/terms
Privacy: https://aivolearning.com/privacy
```

## What's New (current resubmission)

Use only if App Store Connect already has an approved version of this app.
For a first version, leave What's New empty unless App Store Connect asks
for it.

```
- New ways to sign in: email code, or Apple, Google, and Microsoft -
  alongside email + password
- Homework help now reads photos, pictures, and PDFs - snap it, upload it,
  and work through it together
- Fixed a sign-in error some users saw; a problem on one screen no longer
  blocks the rest of the app
- Reliability improvements + anonymous crash diagnostics (never linked to
  your identity)
```

## Screenshots

See `APPSTORE-SPEC.md` (8 iPhone 6.7" + 6 iPad 12.9" panels; captions baked
in). Screenshot claims must keep matching the shipped build — the panels
lead with the adaptive tutor, progress, Virtual Brain, accessibility,
motivation, calm, care-team, IEP.
