# Clerk Auth UX — Design & Implementation Contract

Status: design source of truth for the adult-auth migration to Clerk.
Interactive spec: `AIVO Auth Prototype.dc.html` (this design project) — 19 screens, 60+ states, all interactions simulated.
Owner surfaces: `apps/web` (auth pages/components), `apps/mobile` (auth screens), shared auth UI primitives, i18n resources.
Fixed architecture (unchanged by this work): Clerk authenticates adults only; AIVO remains authoritative for UUID, tenant/learner context, relationships, roles, subscriptions, consent, learner access. Learners are never Clerk users.

---

## 1. Journey map

```
                    ┌─ Continue with Google/Apple/Microsoft ─ D. Provider hand-off ─┐
A. Unified start ───┼─ Continue with email ─ B1 Email entry ─ B2 Email code ────────┤
 (no role picker) ──┼─ Continue with phone ─ C1 Phone entry ─ C2 SMS code ──────────┼─→ X. Context exchange
                    ├─ Use a password instead ─ P. Password (migrated) ─────────────┤    (Clerk ✓ + AIVO ✓)
                    ├─ School/org sign-in ─ J. SSO discovery → IdP → callback ──────┤         │
                    └─ I'm a learner → H. Learner select → PIN  (separate world)    │         │
                                                                                    │         ├─ new parent → E. Bootstrap → /onboarding
MFA (when required): after any adult method → M. Confirm it's you ──────────────────┘         ├─ 0 roles → G. Access pending
Invitation link: F. Accept invitation → start(invite) → any method → F match/mismatch        ├─ 1 role → roleHome(role) direct
Recovery: R. menu → email/SMS/backup/change email/support                                    ├─ n roles → G. Role chooser
Lifecycle interrupts (any point): K. deactivated / locked / suspended / billing /            ├─ parent n learners → G. Learner chooser
  unlinked / collision / expired / maintenance / offline                                     └─ teacher n schools → G. School chooser
```

Success is shown ONLY after both Clerk verification AND AIVO context exchange succeed. The exchange screen (X) never claims success while pending.

## 2. Screen/state matrix

| # | Screen | Route (web) | States |
|---|--------|-------------|--------|
| A | Unified start | `/signin` | default, plan-context, invitation-context, provider-error |
| B1 | Email entry | `/signin/email` | default, invalid, rate-limited |
| B2 | Email code | `/signin/email/verify` | default, incorrect, expired, rate-limited, offline, service-unavailable |
| C1 | Phone entry | `/signin/phone` | default, invalid, unsupported-region, rate-limited |
| C2 | SMS code | `/signin/phone/verify` | default, delayed-help, incorrect, abuse-paused |
| D | Provider hand-off | `/signin/callback/:provider` | connecting, canceled, popup-blocked, provider-unavailable, callback-error, verify-email |
| P | Password | `/signin/password` | default, no-match, reset-sent |
| M | Adult MFA | `/signin/verify` | totp, sms, backup, incorrect |
| R | Recovery | `/signin/recovery` | menu, change-email, add-recovery-email |
| X | Context exchange | (interstitial) | loading, failed |
| E | Parent bootstrap | `/welcome` | default, plan-preserved, phone-only, consent-missing |
| G | Role & context | `/context` | multi-role, parent-learners, teacher-schools, access-pending |
| F | Invitation | `/invite/:token` | signed-out, match, mismatch, add-email, expired, revoked, accepted |
| I | Security center | `/account/security` | default, mfa-off, phone-only-guard |
| J | Enterprise SSO | `/signin/sso` | default, sso-required, domain-unknown, config-error, not-provisioned |
| H1 | Learner select | `/learner` | default, shared-device |
| H2 | Learner PIN | `/learner/pin` | default, wrong, locked, not-set, success |
| H3 | Adult release | `/learner/exit` | default |
| K | Lifecycle | (interstitials) | deactivated, clerk-locked, tenant-suspended, billing, unlinked, collision, session-expired, maintenance, offline |

Removed: pre-auth Parent/Caregiver/Teacher/Therapist picker (`RoleSelect` on signin/signup). Role claims come from AIVO **after** auth.

## 3. Route mapping (web)

- `/signin` → unified start. Query params preserved end-to-end: `returnTo` (signed, same-site only), `plan`, `invite` (token), `org` (tenant hint), `locale`, `deeplink`.
- `/signin/email`, `/signin/email/verify`, `/signin/phone`, `/signin/phone/verify`, `/signin/password`, `/signin/verify` (MFA), `/signin/recovery`, `/signin/sso`.
- `/signin/callback/:provider` — social + SSO return; re-hydrates preserved context from signed state param, never from raw URL.
- `/welcome` — parent bootstrap (server assigns PARENT; no role UI).
- `/context` — role/learner/school chooser (server-authorized contexts only).
- `/invite/:token` — invitation acceptance; token survives OTP, social callback, MFA via signed session state.
- `/account/security` — security center.
- `/learner`, `/learner/pin`, `/learner/exit` — learner world; no Clerk UI, no adult identifiers rendered.
- Legacy `/signup`, `/forgot-password`, `/reset-password` → 301 to `/signin` flows.
  AMENDMENT (post-handoff, product): `/signup` redirects to
  `/signin?intent=signup` — screen A gains a signup-INTENT framing (same
  flow, same methods; only heading/subtitle swap to
  `auth.start.titleSignup`/`subtitleSignup`) plus an always-visible toggle
  link (`auth.start.createAccount` ⇄ `auth.start.haveAccount`) so "create
  account" is an explicit affordance. Mobile mirrors the toggle with local
  state on the start door.

Mobile (Expo): same screen graph under `auth/` navigator; deep links `aivo://signin`, `aivo://invite/:token`, `aivo://learner`. Keyboard-avoiding: primary CTA pinned above keyboard.

## 4. Component inventory (shared auth primitives)

| Component | Props (typed) | Notes |
|---|---|---|
| `AuthCard` | `children` | 28px radius, purple-tinted shadow, 440px max |
| — | — | AMENDMENT (post-handoff, product): **passkeys + Device Trust**. Screen A gains a WebAuthn-gated "Sign in with a passkey" entry (`auth.start.passkey`, discoverable flow) and B1's email input arms passkey AUTOFILL (conditional UI, silent on dismiss). Screen I (Security Center) lists passkeys with add/remove (`auth.security.passkey*`). Screen M accepts the `email_code` second factor and the `needs_client_trust` status, so Clerk's Device Trust new-device challenge resolves through the existing verify screen (`auth.mfa.emailSent`/`useEmail`); every sign-in surface routes `needs_client_trust` to `/signin/verify`. Mobile mirrors the M-screen factor + status (passkey UI is web-only until the Expo passkeys module ships). |
| `AuthScreenShell` | `children` | Brand lockup over the card; ≥lg adds the cloud-coach `AuthAside` (mascot + `auth.adultPanel` copy + trust chip — same panel as the legacy flow). AMENDMENT (post-handoff, product): the original handoff was single-card only; the mascot is part of the auth zone's brand identity and stays through the rollout. Mobile mirrors it on the start door only (`ClerkAuth` `s.cloud`, 110px, matching legacy `Login`); step screens stay focused. |
| `BrandHeader` | `variant: purple\|white` | `aivo-logo-*.png` lockup, 58px |
| `ProviderButton` | `provider, onPress, loading` | Google/Apple/Microsoft marks, 52px min height |
| `OtpInput` | `length=6, value, onChange, onComplete, disabled, error` | ONE real input (`autocomplete="one-time-code"`, `inputmode="numeric"`), 6 visual cells `aria-hidden`; paste + OS autofill |
| `PhoneField` | `country, onCountryChange, value(E.164 digits), onChange` | searchable country list; display formatting never mutates canonical digits |
| `CountrySelect` | `value, onChange, query` | names + calling codes, keyboard navigable |
| `Banner` | `tone: error\|warn\|info\|success, children` | `role="alert"` for error/warn |
| `ResendButton` | `seconds, onResend` | countdown; announces readiness via live region |
| `ConsentCheck` | `checked, onChange, children` | 22px box, purple accent |
| `ContextOption` | `initial, name, sub, tint, onPress` | role/learner/school chooser rows, 72px min |
| `PinPad` / `PinDots` | existing components, restyled only | logic untouched (fixed architecture) |
| `MethodRow` | `icon, name, value, badges, actions[]` | security center rows |
| `StatusCard` | `icon, title, body, primary, secondary?` | all K lifecycle states |

No component hardcodes English — all strings via i18n keys below.

## 5. Copy & i18n keys (en-US)

Namespace `auth.*`. Full copy is in the prototype verbatim; key excerpts:

- `auth.start.title` — "Sign in to Aivo Learning"
- `auth.start.subtitle` — "New here? The same steps create your parent, teacher or caregiver account."
- `auth.start.google/apple/microsoft` — "Continue with {provider}"
- `auth.start.email` / `.phone` — "Continue with email" / "Continue with phone"
- `auth.start.password` — "Use a password instead" · `auth.start.sso` — "School or organization sign-in"
- `auth.start.learner` — "I'm a learner" · `.learnerHint` — "Learners pick their picture and use their PIN — no email needed."
- `auth.start.planBanner` — "{plan} plan selected — we'll save it for after you sign in."
- `auth.email.title` — "What's your email?" · `.help` — "If this address is new to us, we'll set up your parent or guardian account after you verify." (enumeration-safe)
- `auth.code.sentEmail` — "We sent a 6-digit code to {maskedEmail}." · `.expiresIn` — "Codes work for 10 minutes."
- `auth.code.incorrect` — "That code didn't match. Check the newest email — older codes stop working."
- `auth.code.expired` — "That code has expired. Tap "Resend code" and we'll send a fresh one."
- `auth.code.rate` — "Too many tries. For your security, wait about 15 minutes — or use another method below."
- `auth.code.offline` — "You're offline. Reconnect and try again — your code still works."
- `auth.code.service` — "We're having trouble checking codes right now. Your account is safe — please try again in a few minutes."
- `auth.phone.rates` — "We'll text you a one-time code. Message and data rates may apply."
- `auth.phone.unsupported` — "We can't text this region yet. Continue with email or a Google, Apple, or Microsoft account instead."
- `auth.sms.delayed` — "Still waiting? Codes can take a minute or two on some networks. You can resend, or switch to email."
- `auth.sms.abuse` — "We've paused codes to this number for now to keep accounts safe. Use email instead, or contact support."
- `auth.social.connecting` — "Connecting to {provider}…" · `.privacy` — "We never see your {provider} password."
- `auth.social.blocked` — "Allow pop-ups for aivolearning.com to use {provider} — or continue with email or phone."
- `auth.social.verify` — "{provider} shared {maskedEmail}, but it isn't verified yet. We'll send a code to make sure it's really yours."
- `auth.password.noMatch` — "That email and password didn't match our records. Try again, or email yourself a code instead." (enumeration-safe)
- `auth.mfa.title` — "Confirm it's you" · `.totp` — "Enter the 6-digit code from your authenticator app." · `.sms` — "We texted an adult verification code to {maskedPhone}."
- `auth.exchange.loading` — "Signing you in… Identity confirmed. Now loading your family and school access."
- `auth.exchange.failed` — "Your identity is verified and nothing was lost — we just couldn't reach your family and school info. Try again in a moment."
- `auth.bootstrap.title` — "Welcome to Aivo Learning" · `.guardianAttest` — "I'm a parent or legal guardian, 18 or older, setting up Aivo for my family."
- `auth.bootstrap.childDataNote` — "We'll ask about your learner next — their details stay safely in Aivo, never in your sign-in profile."
- `auth.context.multiTitle` — "How are you signing in today?" · `.pendingTitle` — "Your access is pending"
- `auth.invite.*` — full set per state (see prototype), incl. `.readOnly` — "The role and school are set by the sender and can't be changed here."
- `auth.security.*` — methods, badges, `lastMethodGuard` — "You need at least one way to sign in. Add an email or connect Google, Apple, or Microsoft before removing your phone."
- `auth.learner.who` — "Who's learning today?" · `.pinPrompt` — "Enter your PIN to start." · `.wrong` — "That PIN didn't match. Try again — you've got this." · `.locked` — "Let's take a little break. Too many tries for now…" · `.adultOnly` — "Grown-ups only"
- Vocabulary rule: adults get "adult verification code"; learners get "PIN". Never mixed. "Parent or guardian" everywhere child custody is implied. No JWT/IdP/token/webhook words anywhere.

## 6. Accessibility annotations (WCAG 2.2 AA)

- One `h1` per screen; focus moves to `h1` on step change; `Escape` closes country popover.
- OTP: single input model (never 6 tab stops); label "6-digit adult verification code"; cells `aria-hidden`.
- Live regions: `aria-live="polite"` announces code-sent, resend-ready ("You can resend the code now."), toast/router messages; errors use `role="alert"`.
- Masked identifiers read naturally (avoid bullet chars in SR strings — provide `aria-label` "email ending in @gmail.com").
- All targets ≥44px web / 48dp native (rail buttons, text links included). Focus ring: 3px `#7C3AED`, offset 2.
- Color never sole signal: every state pairs color + icon + text. Contrast checked ≥4.5:1 (error `#B91C1C` on `#FEF2F2`, etc.).
- `prefers-reduced-motion`: all animation/transition disabled globally; spinner replaced by static copy.
- Inputs keep user values after every recoverable error. Error summaries link to the offending control (single-field screens focus it directly).

## 7. Analytics events (privacy-safe)

`auth_method_selected {method}` · `auth_otp_requested {channel, resend:boolean}` · `auth_otp_verified {channel}` · `auth_otp_failed {channel, reason: incorrect|expired|rate|abuse}` · `auth_social_started {provider}` · `auth_social_completed {provider}` · `auth_social_failed {provider, reason}` · `auth_sso_started {domainHash}` · `auth_context_exchange_failed {retry_count}` · `auth_invitation_completed {roleType, outcome}` · `auth_role_context_selected {roleType}` · `auth_learner_context_selected {}` (no learner id) · `auth_recovery_method_selected {method}` · `auth_mfa_challenged {method}` · `auth_mfa_verified {method}`.
Payload ban: raw emails, phone numbers, OTPs, invitation tokens, child names, learner IDs. Identifiers are hashed tenant/role enums only.

## 8. Loading / error / retry / offline behavior

- Buttons enter pending state (spinner + label) — never silent. Timeouts: OTP verify 10s → service banner; exchange 15s → failed card with retry (exponential backoff 2×, max 3 auto-retries before manual).
- Offline detection: `navigator.onLine` + failed fetch → offline banner (code entry stays enabled; codes remain valid).
- Rate limits surface the wait window and always list alternate methods. Never disclose account existence.
- Context exchange failure keeps the Clerk session (no sign-out) and retries exchange only.
- Mobile: keyboard-open layouts keep the primary CTA visible (scroll-into-safe-area, never under keyboard).

## 9. Visual regression coverage

Storybook/Chromatic stories = one per matrix row above (19 screens × states = 60 stories), each at 390px, 768px, 1280px, plus large-text (200%) variants of start, email code, PIN. Learner PIN landscape story retained.

## 10. Changed-file list (target repo: artpromedia/AIVO-LEARNING-ENTERPRISE-READY)

Modify: `apps/web/src/app/(auth)/signin/page.tsx`, `(auth)/layout.tsx`, `components/auth/SigninForm.tsx` (→ unified start), `components/auth/AuthShell.tsx`, `components/auth/MfaChallenge.tsx`, `components/auth/LearnerProfileForm.tsx` (restyle only), `components/onboarding/PinPad.tsx` (restyle only), `lib/services/auth.ts` (client adapter boundary), i18n `messages/*.json`, `apps/mobile/src/auth.ts` UI layer + auth screens.
Add: `components/auth/{AuthCard,BrandHeader,ProviderButton,OtpInput,PhoneField,CountrySelect,Banner,ResendButton,ConsentCheck,ContextOption,MethodRow,StatusCard}.tsx`, `app/(auth)/signin/{email,phone,password,verify,recovery,sso}/`, `app/welcome/`, `app/context/`, `app/invite/[token]/`, `app/account/security/`, this doc.
Remove: `components/auth/RoleSelect.tsx` usage from signin/signup (component may remain for onboarding role-claim if server-driven), `components/auth/SignupForm.tsx` public role fields, `AuthAdultLearnerToggle` (replaced by "I'm a learner" path).
Do not touch: DB schema, backend identity routes, JWT logic, provisioning, learner PIN verification, authorization rules.
