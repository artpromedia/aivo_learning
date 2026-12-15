# Authentication, account entry and onboarding: adult UX review

Head reviewed: `6749aab79` (integration branch, read-only checkout). Static reading only: no builds, no dev servers, no staging. Every `path:line` below was read on this head. Where a claim depends on computed styles, stylesheet order or a third-party service, it is marked as unverified.

## 1. Summary

Production web and the mobile app run one sign-in design today: the V2 access entry (`AccessEntry` on web, `AccountEntry` on mobile), switched on by `AIVO_AUTH_ENTRY_V2: "true"` with `AUTH_PROVIDER: "dual"` (`infra/k8s/web/base/feature-flags-configmap.yaml:217`, `infra/k8s/web/overlays/production/kustomization.yaml:49-50`, `apps/mobile/eas.json:45,50,61,68`). That design is close to D1 in layout and tokens (cool page `#F9F8FE`, white card, ink text, Inter on web, no raw hex in the auth CSS, complete catalogues in all ten locales, good focus, autocomplete, error and PIN behaviour). It misses D1 in one visible way on every screen: adult actions are violet, not ink, and a single screen carries five or more violet elements; on mobile every button is violet. Around that live core sit three older generations of sign-in code (two dormant, one live by direct URL at `/signin/district`), several screens that never joined the access system (district invitation, LTI launch, platform admin sign-in, role denied and platform handoff, the onboarding flow, and the auth emails), and a handful of behavioural gaps: a district sign-in failure loses its error and can drop staff on the learner picker, the parental consent checkbox fails non-text contrast, the web parent Security tab still drives the legacy password system for Clerk accounts, the learner picture can change with list order, and native Inter is not registered so mobile auth renders in the system font. No P0 issue was found by static reading. The rebuild should restyle only the V2 path, retire the rest, and give auth, invitation, status and onboarding screens one shared frame.

## 2. Inventory

"Live" means reachable in production with the current manifests. Theme column: `aivo-access` means the scoped override in `apps/web/src/app/account-access.css` on top of `theme-warm`, whose warm tokens CX2-1 remapped to access values.

| Route or screen | Purpose | Theme / tokens | Logo | Primitives or ad hoc | States covered | i18n | Mobile equivalent |
|---|---|---|---|---|---|---|---|
| `/signin` V2 branch, `AccessEntry` (live) | Adult sign-in, family sign-up, recovery | `theme-warm aivo-access`, Inter, actions violet (`account-access.css:26,146-156`) | Layout header `AivoLogo` (`(auth)/layout.tsx:22`); in-card logos hidden by CSS (`account-access.css:77-80`) | Primitives `Button`, `Input`, `Label` plus ad hoc `aivo-access-*` classes and Tailwind links | identifier, password, code, reset, register with CAPTCHA, busy, error banner, resend countdown, providers by capability | `messages/access/*` and `auth.*`: 0 missing keys in 10 locales | `apps/mobile/src/screens/AccountEntry.tsx` (live) |
| `/signin` legacy branch, `SigninForm` (dormant: needs `AUTH_PROVIDER` legacy) | identity-svc password sign-in with pre-auth role picker | `AuthShell`, Tailwind palette | In-card logo `signin/page.tsx:66` | Mostly ad hoc | error, role select | Catalogue | `screens/Login.tsx` legacy card |
| `/signin` Clerk without V2, `UnifiedStart` (dormant) | Earlier Clerk sign-in | `AuthScreenShell`, `BrandHeader` | `BrandHeader` 58px | Mixed | Per step screens | Catalogue | `screens/ClerkAuth.tsx` |
| `/signin/learner` (live) | Learner picture picker and PIN keypad | `aivo-access`, learner 64px keys (`account-access.css:177-182`) | Layout header | Ad hoc (`LearnerProfileForm.tsx`) | pick, bad PIN, locked, unavailable, help after five tries, speech | Catalogue | `Login.tsx` learner mode plus `PinGate.tsx` |
| `/signin/legacy` (live fallback in dual mode) | Legacy door after `clerk_required` / legacy-only accounts | `InnerAuthShell` | In-card | Mixed | Legacy notice | Catalogue | `aivo://signin?method=legacy` |
| `/signin/district` (live by direct URL, no flag gate) | District and sponsor staff password sign-in | `InnerAuthShell` with aside | Two logos (layout plus `DistrictSigninForm.tsx:58`) | Mixed | Error via redirect only | Catalogue | None |
| `/signin/email`, `/password`, `/phone`, `/sso` | Older per-method screens | Redirect to `/signin?adult=1` under V2 | n/a | n/a | n/a | n/a | n/a |
| `/signin/recovery`, `/signin/verify`, `/signin/review`, `/signin/callback/[provider]` | Help, MFA, review, OAuth return | `AuthScreenShell` | `BrandHeader` (hidden by CSS rule) | Mixed | Not exhaustively checked | Catalogue | Recovery step in `AccountEntry`; Help opens web recovery in a browser |
| `/signup`, `/forgot-password`, `/reset-password` | Older entry points | Redirect into V2 (`signup/page.tsx:20-27`, `forgot-password/page.tsx:12`, `reset-password/page.tsx:16`) | n/a | n/a | n/a | n/a | Clerk hosted sign-up via `startHostedAuth` |
| `/verify-email` (no V2 gate) | Legacy email link verifier | `AuthShell` | In-card | Mixed | Not checked in detail | Catalogue | None |
| `/welcome` | Parent consent after sign-up | `aivo-access` | Layout | `ConsentCheck`, ad hoc | missing consent error | Catalogue | Not verified |
| `/context` | Choose a workspace when one account has several roles | `aivo-access` | Layout | Ad hoc `ContextChooser` with per-role tints | n/a | Catalogue | Not verified |
| `/invite/[token]` (V2: `AccessInvitation`) | Accept family or staff invitation | `aivo-access` plus `auth-stage` gradient on non-V2 path (`invite/[token]/page.tsx:59`) | Own header (`AccessInvitation.tsx`) | Mixed | Several invite states | Catalogue | Invite flows inside `AccountEntry`; CAPTCHA falls back to browser |
| `/accept-invite`, `/welcome/[token]` route, `/redeem` | Older invite and voucher entry | `aivo-access` | Own logos | `WelcomeAcceptForm` ad hoc | wrong-account card | Catalogue, plus English 400 text (`welcome/[token]/route.ts:6`) | n/a |
| `/district-access`, district invitation (`DistrictInvitationEntry`, `DistrictSetup` InvitePanel) | District administrator invitation | Own `launch.css` palette, teal focus | Frame logo `h-9` | Ad hoc | expired, wrong account, accept | Hard-coded English | None |
| `/account/security` | Clerk security centre | Access header with plain `LanguageSwitcher`, `AuthCard` | Own header | Mixed | n/a | Catalogue | `Settings.tsx` `AccountSecurity` |
| Parent Settings, Security tab (web) | Password and two-factor for parents | Parent shell | n/a | Ad hoc | password errors | Mostly catalogue; one English string | Mobile switches by provider (`Settings.tsx:387,395`) |
| `/platform-handoff`, `RoleDenied` (used by `/onboarding` layout), `not-found` | Status and refusal screens | `auth-stage` violet and amber gradient (`globals.css:187-192`) | None | Ad hoc | n/a | Catalogue | n/a |
| `/lti/launch`, `/lti/deep-link` | LMS launch for teachers | `shadow-auth`, violet CTA, amber/slate palette | None | Ad hoc | session missing, refusals | Hard-coded English | None |
| `/onboarding/*` (setup, learner/new, learner/school, assessment, brain-build, brain-review, create-pin) | Family setup after sign-up | Three systems: `theme-cool` journey, `theme-warm` with gradient, raw warm hex | Each page renders its own, heights 28 to 30px | Primitives only in learner/new and learner/school | Varies | Catalogue plus hard-coded English | `screens/Onboarding.tsx` (not reviewed in depth) |
| Platform admin `/login` default (production: control-plane flag unset) | Internal staff sign-in | Slate `bg-plane-100`, red internal band | Square icon `/brand/aivo-icon.png` 36px | Ad hoc | SSO unconfigured, error with reference | Catalogue plus hard-coded alt text | None |
| Platform admin `/login` control-plane variant (flag off everywhere) | Same, newer design | Dark brand panel | White logo | Ad hoc | Same | Same | None |
| Marketing header (gate3 English, `HeaderCtas` other locales) | Entry to sign-in and sign-up | Warm cream, forest ink, Manrope / DM Sans (gate3) | Official asset | n/a | n/a | gate3 English hard-coded | n/a |
| Auth emails (comms-svc) and Clerk code emails | Verify, reset, invite; one-time codes | Fredoka / Nunito, violet gradient | Hosted official logo | n/a | n/a | English only (comms-svc); Clerk not in repo | Same emails |

## 3. Findings

Severity: P0 harm or blocked, P1 broken or clearly inconsistent, P2 polish. No P0 was found.

### AU-1. Adult actions on every auth screen are violet, not ink, and violet appears many times per screen (P1)

- What is wrong: D1 sets adult primary actions to ink `#28233F` and limits violet to the learner Start and at most one other place per screen (`docs/agent-handoff/platform-redteam-2026-12-13/DECISIONS.md:44-47`). The auth override maps the action colour and the generic primary colour to the violet accent, so primaries, secondary outlines and text links all turn violet. On the V2 identifier step a parent sees a violet icon tile, a violet Continue button, a violet outlined "Create a family account" link and three violet text links ("Learner sign-in", "Need help getting back in?", "Read how Aivo uses your information.").
- Evidence: `apps/web/src/app/account-access.css:26` (`--action-bg: var(--access-accent)`), `:30` (`--aivo-primary: var(--access-accent)`), `:146-150` (primary uses `--action-bg`), `:152-156` (secondary violet text and border); `apps/web/src/components/auth/clerk/AccessEntry.tsx:30-31` (`actionClass` uses `text-primary`), `:319` (icon tile `bg-primary/10 text-primary`), `:418` (submit carries `aivo-access-primary`), `:436` and `:482` (`aivo-access-secondary`), `:488-497` (three more violet links). Mobile: `apps/mobile/src/components/mobile-foundation/index.tsx:103` (`action = account ? ACCESS.accent`) and `:110` (fill and border use it), so every `MobileButton` on an access surface is violet. The CX2-2 primitive is already ink (`apps/web/src/components/primitives/Primitives.module.css:5,79-82`); the auth button carries both the primitive and `aivo-access-primary`, both selectors have equal specificity, so which wins depends on stylesheet order. Unverified without a build. Note that the V2 redlines specify violet `#6331C8` accent and Nunito (`design_handoff_aivo_studio_v15/Reference/Access/access-redlines.md:33-34`); D1 supersedes both.
- Who: every adult on every sign-in, sign-up, recovery, invitation and consent screen, on web and mobile.
- Fix direction: remove the accent remap of `--action-bg` and `--aivo-primary` from `.aivo-access` (keep `--focus-ring-color`); let primaries use `--access-adult-action`; make secondaries white with ink text and the `--access-control` border; make links ink and underlined; keep violet for the learner path and at most one brand moment. Mobile: `MobileButton` on `AccessSurface` uses ink for primary and outline.
- Lane: Codex (web), Antigravity (mobile).

### AU-2. A failed district sign-in loses its error and can land staff on the learner picker (P1)

- What is wrong: the district form posts to the shared `signInAction` without a `door` field, so a failure redirects to `/signin?error=...&role=district_admin`. The V2 branch of `/signin` never reads `error`, and when the device has learner cookies and the URL has no `adult`, `returnTo`, `recovery` or `plan`, it redirects to `/signin/learner`. A district administrator who mistypes a password sees either a fresh email screen with no message, or the children's picture picker.
- Evidence: `apps/web/src/components/auth/DistrictSigninForm.tsx:67-68` (no `door`); `apps/web/src/lib/auth/actions.ts:161-166` (`door` is `/signin` unless `door=legacy`); `apps/web/src/app/(auth)/signin/page.tsx:30` (`error` is declared in the props type), `:44-50` (V2 branch ignores it and may redirect to the learner picker).
- Who: district, school and sponsor administrators, especially on shared school devices.
- Fix direction: give the district form its own failure destination (`/signin/district?error=`) and render the error there; independently, the V2 branch should treat any `error` or `role` parameter as adult intent and never redirect such a request to the learner picker. Better still, retire the page (AU-3).
- Lane: Devin.

### AU-3. `/signin/district` is a live legacy page with two logos and a forgot-password link into the other password system (P1)

- What is wrong: the page has no V2 or provider gate, so it is reachable by URL and bookmark in production, although its only in-app link is in the dormant legacy form. It renders the layout logo plus its own logo and badge; the CSS rule that hides duplicate in-card logos only matches a `div` whose only child is the logo image, so this one stays. Its "Forgot password" goes to `/forgot-password`, which under V2 redirects to Clerk recovery, while the form itself checks an identity-svc password. Whether those are the same credential for district accounts I could not verify.
- Evidence: `apps/web/src/app/(auth)/signin/district/page.tsx:22-30` (no gate); `apps/web/src/components/auth/DistrictSigninForm.tsx:57-63` (logo plus badge), `:90` (`/forgot-password`); `apps/web/src/app/account-access.css:77-80` (`:only-child` rule); `apps/web/src/app/(auth)/forgot-password/page.tsx:12`; only link `apps/web/src/components/auth/SigninForm.tsx:184`.
- Who: district and sponsor administrators.
- Fix direction: owner decides whether district staff use the V2 entry (with organisation SSO discovery) or keep a dedicated door. If kept, put it behind the same frame and flag, one logo, and a recovery link that matches its credential.
- Lane: lead (route and flag), Devin (credential path), Codex (frame).

### AU-4. Three generations of web sign-in and three of mobile sign-in still ship; only one is live (P1)

- What is wrong: `/signin` chooses between V2 `AccessEntry`, legacy `SigninForm` and Clerk `UnifiedStart`; mobile chooses between `AccountEntry`, `ClerkAdultAuth` and the legacy card, and the legacy card still renders in learner mode under V2. Two live links still send users to the legacy door. Every D1 restyle would otherwise have to be done three times, and the legacy paths carry the patterns D1 retires (pre-auth role pickers, gradient toggles, mascot aside).
- Evidence: `apps/web/src/app/(auth)/signin/page.tsx:44-79`; `apps/web/src/components/auth/clerk/ExchangeRunner.tsx:425` and `apps/web/src/components/auth/clerk/UnifiedStart.tsx:340` (links to `/signin/legacy`); `apps/mobile/src/screens/Login.tsx:318-320` (V2 adult path), `:334-348` (legacy card with gradient toggle). Manifests: section 1.
- Who: everyone indirectly; the rebuild teams directly.
- Fix direction: restyle only the V2 path. Keep `/signin/legacy` only as long as dual mode needs it, inside the same frame. Plan removal of `SigninForm`, `UnifiedStart`, the per-method screens, `ClerkAuth` and the mobile legacy card once dual mode ends.
- Lane: lead and owner (decision and flags), then Codex and Antigravity.

### AU-5. District administrator invitation is English-only, says "AIVO", shows a raw ISO date and uses its own palette (P1)

- Evidence: `apps/web/src/components/district-launch/DistrictInvitationEntry.tsx:29` ("Accept district access"); `apps/web/src/components/district-launch/DistrictSetup.tsx:219` ("District administrator invitation"), `:323` (`<time>{invite.expiresAt}</time>` prints the ISO string), `:335` ("Accept invitation"); `apps/web/src/components/district-launch/launch.css:9` (`--launch-action: #5d36a7`), `:52`, `:55` (teal focus `#187387` instead of `#1649AD`). The catalogues are complete, so these strings bypass them.
- Who: district administrators, first contact with the product; any non-English district.
- Fix direction: move strings into the catalogue, format the date with the locale, write "Aivo", render the invitation in the shared invitation template on access tokens and primitives, and use the standard focus ring.
- Lane: Codex.

### AU-6. LTI launch and deep-link pages are English-only, carry no logo, say "AIVO" and use a violet CTA (P1)

- Evidence: `apps/web/src/app/lti/launch/page.tsx:20,44,72` (`shadow-auth` card), `:25` ("LMS launch session required"), `:85` (`bg-primary` violet CTA), `:87` ("Open AIVO Workspace"); deep-link refusal panels use slate and amber with English titles (`apps/web/src/app/lti/deep-link/page.tsx:82-147`, read earlier).
- Who: teachers arriving from an LMS, often their first Aivo screen.
- Fix direction: use the shared status-card template (logo, ink action, catalogue strings).
- Lane: Codex.

### AU-7. Platform admin sign-in: the production design uses the square icon, hard-coded alt text, a weak focus ring and 12px text; the flagged design is different again (P1)

- What is wrong: D14 keeps `AIVO_PLATFORM_CONTROL_PLANE_V2` unset (`DECISIONS.md:190`), so production shows the default frame: slate page, red internal band, a 36px icon instead of the official logo, `alt="Aivo"` hard-coded. Inputs remove the outline and show a 20 percent violet ring rather than the `#1649AD` focus ring. Legal and SSO hints are 12px. The control-plane variant (dark brand panel) is a second design for the same screen that the lead noted is switched by the same flag (`DECISIONS.md:191`).
- Evidence: `apps/platform-admin/src/app/login/AuthScreenFrame.tsx:42-56` (default frame), `:45` (band), `:51` (icon and alt); `apps/platform-admin/src/app/login/ControlBrand.tsx:58` (hard-coded alt); `apps/platform-admin/src/app/login/SignInForm.tsx:91` (`outline-none ... focus:ring-aivo-primary/20`), `:111`, `:118`, `:163` (`text-xs`); `infra/k8s/web/platform-admin/base/web-platform-admin.yaml:69` (flag comment).
- Who: internal staff; keyboard users in particular.
- Fix direction: one platform sign-in built from `packages/admin-ui` on the shared auth card: official logo, catalogue alt, ink primary, standard focus ring, 16px body; keep the red internal band. Retire the other variant or decouple it from the control-plane flag.
- Lane: Codex (design, `packages/admin-ui`), lead (flag).

### AU-8. Parental consent checkbox fails non-text contrast; consent links open new tabs without warning (P1)

- What is wrong: the checkbox border is `border-default`, which resolves to `--access-line` `#E4E0EC` (`packages/design-tokens/src/generated/tokens.css:10,117`). On white that is about 1.3:1 by calculation, below the 3:1 required for control boundaries (WCAG 1.4.11). The Terms and Privacy links open in a new tab with no notice and no `rel`. Not measured in a browser.
- Evidence: `apps/web/src/components/auth/clerk/ConsentCheck.tsx:43`; `apps/web/src/components/auth/clerk/WelcomeScreen.tsx:145,150`.
- Who: parents giving legal consent, low-vision users, screen reader users.
- Fix direction: use `--access-control` (`#817D94`, `tokens.css:23`) for the box border; open legal pages in the same tab or in a dialog, or announce "opens in a new tab".
- Lane: Codex.

### AU-9. The web parent Security tab drives the legacy password and two-factor system for Clerk accounts; `/account/security` is orphaned (P1)

- What is wrong: under V2 every new parent account is a Clerk account, but Settings, Security on web still calls the identity-svc change-password and TOTP setup, with no provider check. The Clerk security centre exists at `/account/security` but is linked only from invitation and exchange edge paths and offers no way back to the parent's home. The mobile app already switches correctly. What the legacy calls do for a Clerk-only account I did not verify; at best they fail, at worst they change a password the user never uses.
- Evidence: `apps/web/src/components/parent/views/SettingsView.tsx:50-51` (tab), `:1338-1345` (Security tab), `:1381` (also a hard-coded English "Passwords don’t match."); `apps/web/src/app/account/security/page.tsx:40-54` (own header with plain `LanguageSwitcher`, `AuthCard`); mobile `apps/mobile/src/screens/Settings.tsx:387` (hides change password under V2 and Clerk), `:395` (`AccountSecurity`).
- Who: parents (and any adult with a Clerk account) managing their password or two-factor.
- Fix direction: mirror mobile: under V2 with Clerk, the Security tab renders the Clerk security panel inside the parent shell; `/account/security` gets a back link to the role home or is removed.
- Lane: Devin (behaviour), Codex (frame).

### AU-10. A learner's picture is chosen by list position, so it can change between visits (P1)

- What is wrong: the picker assigns pictures by index. The list comes from the device cookie and is filtered server-side, so adding, removing or filtering a learner moves everyone's picture. For pre-readers the picture is their name.
- Evidence: `apps/web/src/components/auth/LearnerProfileForm.tsx:329` (`PICTURE_CHOICES[i % PICTURE_CHOICES.length]`); filtering in `apps/web/src/server/auth/device-learner-profiles.ts:81-82` (read earlier).
- Who: young and non-reading learners, and the adults helping them.
- Fix direction: store a picture per learner (chosen at Create PIN or by the parent) or derive it from a stable learner id; never from position.
- Lane: Devin (stored field), Codex (picker).

### AU-11. Native Inter is not registered, so mobile auth renders in the system font (P1, known open)

- Evidence: tokens name `Inter_400Regular` and `Inter_700Bold` for both classic and warm fonts (`packages/design-tokens/src/generated/tokens.ts:719-729`, `:731-737`); auth styles use them (`apps/mobile/src/components/auth/accessStyles.ts:31-41`); `apps/mobile/App.tsx:1183-1196` loads Fredoka, Quicksand, Manrope, DM Sans, Nunito, the family-editorial faces and Atkinson, but no Inter; `apps/mobile/app.json:168-174` embeds no Inter file; no Inter asset exists under `apps/mobile/assets`. Already in Antigravity's order (`docs/agent-handoff/platform-redteam-2026-12-13/lead-status.md:169`).
- Who: every mobile user on every adult and access screen.
- Fix direction: register Inter before first paint, as the lead's item says.
- Lane: Antigravity.

### AU-12. Onboarding has no shared frame and mixes three visual systems and two step models (P1)

- What is wrong: each onboarding page builds its own header and background. `setup` uses the cool journey theme, `learner/new` uses `theme-warm` with a radial brand-wash gradient and a warm shadow, other pages render logos at 28px or 30px. The stepper counts five steps on some pages and six on others, so a parent's position jumps. "Maybe later" is 14px with no minimum target. Raw warm hex remains.
- Evidence: `apps/web/src/app/onboarding/setup/page.tsx:139-141` (`theme-cool bg-journey-canvas text-journey-ink`); `apps/web/src/app/onboarding/learner/new/page.tsx:167-173` (five steps), `:177-182` (theme-warm and gradient), `:184` (logo 30px), `:185` ("Maybe later" `text-sm`, no min height); `apps/web/src/app/onboarding/brain-build/page.tsx:55-62` (six steps), `:69` (logo `h-7`); `apps/web/src/app/onboarding/brain-review/page.tsx:158-165`, `:172`, raw hex `:358,390,409,477`; `apps/web/src/app/onboarding/create-pin/page.tsx:107`; `apps/web/src/components/onboarding/PlanStep.tsx:222-226` (five steps), `:234` (cream `#FBF8F2` gradient). Regex counts: about 26 raw hex values in `app/onboarding`, about 7 in `components/onboarding`, and 121 and 51 stock Tailwind palette classes respectively (approximate).
- Who: every new family, at the moment they decide whether to continue.
- Fix direction: one onboarding frame (logo, language, exit link at 44px, one stepper with one step model), D1 tokens only, primitives for every control, no gradients.
- Lane: Codex.

### AU-13. Onboarding contains hard-coded English (P1)

- Evidence: `apps/web/src/app/onboarding/brain-review/page.tsx:494` ("Choose a learner to open their assessment results."); `apps/web/src/app/onboarding/assessment/page.tsx:141` ("Choose a learner"); `AdaptiveBaselineRunner` English labels and strings at lines 1584, 1960, 2340, 2349, 2439 (read earlier). The onboarding catalogue itself has 0 missing keys in 10 locales.
- Who: non-English families during setup and the first assessment.
- Fix direction: move to catalogue keys; add a lint or test that flags literal JSX text in these folders.
- Lane: Codex.

### AU-14. Auth emails are off D1, English-only and family-worded for everyone (P1)

- What is wrong: the comms-svc layout uses Fredoka and Nunito, a violet gradient hero, a violet pill button with a violet shadow, and the name "AIVO Learning". Templates take no locale, format dates and money as `en-US`, and the verify-email text tells every recipient, including teachers, it will send updates "about your child's learning". The approved D1 email sample exists (`design/samples/2026-12-clean/email.html`). V2 one-time code emails come from Clerk; their templates are not in the repository, so their look is unverified.
- Evidence: `services/comms-svc/src/lib/email-layout.ts:13-15` (violet constants and "AIVO Learning"), `:24-25` (fonts), `:103` (gradient), `:134` (violet shadow); `services/comms-svc/src/lib/templates.ts:581-584` (verify email copy), `:922`, `:936` (`en-US`).
- Who: every adult who receives a verification, reset or invitation email; non-English families.
- Fix direction: restyle the layout to the D1 email sample; pass the recipient locale and use catalogue copy; role-neutral verify copy; write "Aivo". Owner to confirm Clerk email branding (Q6).
- Lane: Devin (comms-svc), Codex (design).

### AU-15. Logo duplication is hidden with a CSS selector instead of one frame owning the logo; the logo is not a link and there is no skip link (P2)

- Evidence: `apps/web/src/app/account-access.css:77-80` (hides `.aivo-access-brand` and any card `div` whose only child is a logo); logos also rendered by `apps/web/src/app/(auth)/layout.tsx:22`, `apps/web/src/app/(auth)/signin/page.tsx:66`, `apps/web/src/components/auth/DistrictSigninForm.tsx:58`, `apps/web/src/components/auth/InnerAuthShell.tsx` (brand logo, read earlier), `BrandHeader` (58px), `AccessInvitation` and `/account/security` (own headers). The layout header (`(auth)/layout.tsx:20-26`) has no skip link and the logo is a plain image.
- Who: everyone (risk of double or missing logos as markup changes); keyboard users.
- Fix direction: one auth frame renders the logo once; delete in-card logos and the CSS rule. Owner decides whether the logo links to the marketing site (Q11).
- Lane: Codex.

### AU-16. Notices and helper text are 14px in stock Tailwind colours rather than the access notice style (P2)

- Evidence: `apps/web/src/components/auth/clerk/Banner.tsx:7-12` (red, amber, sky and teal Tailwind tones), `:49` (`text-sm font-bold`); V2 notice spec `access-redlines.md:39` (error text `#624206` on `#FFF9E9`, status `#12533E` on `#EFFAF5`). The banner's `role="alert"` and `role="status"` behaviour is correct and should stay.
- Who: every adult who hits an error; low-vision users.
- Fix direction: notice tokens in the shared token source, 16px text, icon plus text.
- Lane: Codex.

### AU-17. Mobile account entry stacks seven or more equal outline buttons; family sign-up and Help leave the app (P2)

- Evidence: `apps/mobile/src/screens/AccountEntry.tsx:276-280` (Create family, learner mode, Help and Privacy rendered as full-width outline buttons after the providers), `:291-292` (Show/Hide and Forgot as outline buttons); Help and Privacy open the web pages in a browser (`:279-280`); family sign-up goes through Clerk hosted pages (`startHostedAuth`, whose look is outside the repo).
- Who: parents on phones; screen reader users who must swipe through every button.
- Fix direction: one ink primary, providers as a group, the rest as text links as on web; keep recovery in-app.
- Lane: Antigravity.

### AU-18. Web and mobile learner sign-in look and behave differently (P2)

- What is wrong: web shows pictures in a two-column grid; mobile shows initials on a five-colour palette with a gradient toggle. The forgot-PIN path differs: web returns the guardian to that learner's PIN entry after reset (the approved V2 correction, `access-redlines.md:55-57`), mobile sends the adult to Settings, Security. The mobile PIN screen's logo has no accessible label and its learner-facing text is 14 to 16px, below the 18px learner floor.
- Evidence: `apps/mobile/src/screens/Login.tsx:62-63` (`KID_PALETTE`), `:240` (forgot-PIN deep link to settings), `:346` (`LinearGradient` toggle); `apps/web/src/components/auth/LearnerProfileForm.tsx:242` (web reset route); `apps/mobile/src/screens/PinGate.tsx:36` (logo without label), `:75-76` (16px and 14px text).
- Who: learners who use both web and the app; guardians resetting PINs.
- Fix direction: one learner picker model (Q9), ink or neutral tiles with the learner's chosen picture, return to the learner after reset on both, 18px learner text.
- Lane: Antigravity (mobile), Codex (web picture model).

### AU-19. Web learner picker: 12px "Clear" key and a likely double focus indicator (P2)

- Evidence: `apps/web/src/components/auth/LearnerProfileForm.tsx:481` (`text-xs` on the Clear key); `:58-59` (`FOCUS_RING` violet ring with offset) on top of the access outline `apps/web/src/app/account-access.css:184-189`. Whether both render at once is unverified without a browser.
- Who: learners.
- Fix direction: learner text at 18px or more; one focus style (the access outline).
- Lane: Codex.

### AU-20. The marketing to sign-in transition changes system, wording and intent (P2)

- What is wrong: the English marketing header is warm (cream, forest ink, Manrope and DM Sans) with hard-coded "Sign in" and "Start free"; other locales say "Log in". The auth screen is cool Inter with "Sign in to Aivo". Neither link carries adult intent, so on a family device "Sign in" lands a parent on the learner picker (`signin/page.tsx:47-50`). "Start free" goes to `/signup`, which is family creation, for teachers too.
- Evidence: `apps/web/src/components/gate3/Shell.tsx:18`, `:51-52`; `apps/web/src/components/gate3/Shell.module.css:2,9,18-20`; `apps/web/src/components/marketing/nav/HeaderCtas.tsx:20-25` ("Log in"), `:30-33` ("Start free" to `/signup`).
- Who: first-time and returning adults; teachers.
- Fix direction: marketing follows D1 (separate review); one verb ("Sign in"); the header link passes `adult=1` (Q5); a teacher-facing path for "Start free" or clearer copy.
- Lane: Codex (copy and visual), lead (marketing release).

### AU-21. An ended session has no message and loses the page the user was on (P2)

- Evidence: `apps/web/src/lib/auth/session.ts:371` (`redirect("/signin")` with no `returnTo`); the catalogue strings `common.states.sessionTimeoutTitle/Body` are used only in the design-system gallery (read earlier). No session-ended banner on the sign-in screen was found.
- Who: adults whose session expires mid-task (IEP drafting, assessment review).
- Fix direction: pass a safe `returnTo` and a `reason=expired` that the sign-in screen announces with a status notice.
- Lane: Devin (redirect), Codex (notice).

### AU-22. The retired violet and amber auth gradient still frames refusal and status screens (P2)

- Evidence: `apps/web/src/app/globals.css:187-192` (`.auth-stage` radial gradients); used by `apps/web/src/components/shell/RoleDenied.tsx:14` (which the onboarding layout shows to non-parents), `apps/web/src/app/platform-handoff/page.tsx:49`, `apps/web/src/app/not-found.tsx:9`, `apps/web/src/app/invite/[token]/page.tsx:59`. The platform handoff sign-out button is 14px with no minimum height (read earlier, lines 60-67). These screens have no logo.
- Who: staff sent to the wrong surface; anyone on a 404.
- Fix direction: one status-card template on the auth frame (logo, ink action, 44px targets); delete `.auth-stage`.
- Lane: Codex.

### AU-23. The context chooser colours each role differently (P2)

- Evidence: `apps/web/src/components/auth/clerk/ContextChooser.tsx:37-42` (parent and caregiver violet, teacher teal, therapist sky; others amber).
- Who: adults with more than one role.
- Fix direction: white choice cards with a neutral icon tile; violet only for the selected item.
- Lane: Codex.

### AU-24. Family-only trust copy is shown to staff, and the V2 screen has two privacy links (P2)

- Evidence: `auth.adultPanel.trust` ("How we protect your family's data", read earlier) is kept on adult auth screens by `apps/web/src/app/account-access.css:81-82`; V2 also renders its own privacy link (`apps/web/src/components/auth/clerk/AccessEntry.tsx:495-497`).
- Who: teachers, therapists, administrators.
- Fix direction: one role-neutral privacy link per screen.
- Lane: Codex (copy).

### AU-25. Hard-coded English on edge and fallback paths (P2)

- Evidence: `apps/web/src/components/auth/PasswordInput.tsx:8` (default "Show password" / "Hide password"); `apps/web/src/lib/auth/identity.ts:37-39` (role error thrown in English); `apps/web/src/app/welcome/[token]/route.ts:6` ("Invalid invitation link."); `apps/platform-admin/src/app/login/AuthScreenFrame.tsx:51` and `ControlBrand.tsx:58` (alt text); `apps/web/src/components/parent/views/SettingsView.tsx:1381`.
- Who: non-English users at exactly the moments something goes wrong.
- Fix direction: catalogue keys; remove English defaults from shared components so a missing label fails a test instead.
- Lane: Codex (components), Devin (server messages).

### AU-26. The invitation account form gives password managers no username, and "Go back" leaves to the marketing home (P2)

- Evidence: `apps/web/src/components/invite/WelcomeAcceptForm.tsx:81-84` (email shown as text only), `:100,122` (`new-password` fields with no username field), `:143-149` ("Go back" to `/`).
- Who: invited adults saving a new password.
- Fix direction: add a read-only or hidden `autocomplete="username"` field with the email, as V2 already does on its password step (`AccessEntry.tsx:373`, read earlier); "Go back" returns to the invitation.
- Lane: Codex.

### AU-27. Clerk integration details to confirm: the `legacy` hooks entry point and CAPTCHA (P2)

- Evidence: `apps/web/src/components/auth/clerk/AccessEntry.tsx:7` (`useSignIn`, `useSignUp` from `@clerk/nextjs/legacy`; seven other components import it too, found by grep earlier); `:413` (`clerk-captcha` mount during registration). Whether the `legacy` entry point is slated for removal in the installed Clerk version, and whether the CAPTCHA can present an interactive challenge that blocks assistive tech users, I did not verify. Mobile falls back to a browser when CAPTCHA is required.
- Who: parents creating accounts; screen reader and switch users.
- Fix direction: confirm the supported hooks for the installed version; confirm the CAPTCHA mode and an accessible fallback.
- Lane: Devin.

### AU-28. Legacy screens still carry pre-auth role pickers and an infant icon for learners (P2, only if the legacy door stays)

- Evidence: `apps/web/src/components/auth/AuthAdultLearnerToggle.tsx:28` (`Baby` icon for "Learner"); `apps/web/src/components/auth/SigninForm.tsx` role picker (read earlier, lines 92-123); `apps/mobile/src/screens/Login.tsx:56-61` (adult role grid).
- Who: older learners and teens (infant icon); adults asked their role before sign-in.
- Fix direction: retire with AU-4; if kept, neutral learner icon and no pre-auth role choice.
- Lane: Codex, Antigravity.

### AU-29. Sponsor administrators sign in to the district console (P2, owner decision open)

- Evidence: `apps/web/src/lib/auth/identity.ts:25-26` (`NONPROFIT_ADMIN` and `FOUNDATION_ADMIN` map to `district_admin`); D14 decided sponsors get their own console (`DECISIONS.md:187`), and how the web app tells them apart is still with the owner (`DECISIONS.md:201`).
- Who: foundation and non-profit administrators.
- Fix direction: per the owner's answer to D14; until then sign-in copy and landing should not call them district staff.
- Lane: Devin.

### AU-30. Provider buttons use single-colour marks (P2, unverified)

- Evidence: `apps/web/src/components/auth/clerk/ProviderButton.tsx:169-191` (Google, Apple and Microsoft marks drawn in `currentColor`). I did not check these against each provider's current brand rules.
- Who: adults choosing a provider.
- Fix direction: confirm with each provider's guidelines; if full-colour marks are required, they are the one allowed colour exception on the card.
- Lane: Codex.

## 4. What is right today and must stay

- One web auth layout with a language control that preserves the current URL and its parameters (`(auth)/layout.tsx:20-26`).
- Access tokens, Inter on web, and zero raw hex in `(auth)`, `components/auth`, `account-access.css` and the mobile auth screens.
- Official logo assets used everywhere; the marketing copy at `/gate3/logo.png` is byte-identical to `assets/aivo-logo-purple-sm.png`. Mobile uses `AivoWordmark` and `MobileHeader brand` with an accessible label.
- Custom screens over Clerk's headless hooks, with no Clerk prebuilt widgets, so Aivo controls the whole look.
- `FocusHeading` moves focus to the new step heading; banners use `role="alert"` or `role="status"`; mobile messages use `accessibilityRole="alert"`.
- Correct autocomplete: `username webauthn` on email, a hidden username on the password step, `current-password` and `new-password`, and a single `one-time-code` input that normalises Arabic and Devanagari digits.
- Enumeration-safe copy and capability-gated methods (providers, passkeys, SMS appear only when configured).
- The V2 learner PIN gate: radiogroup with roving focus, calm and distinct wrong-PIN, locked and unavailable states, adult help after five tries, 64px keys, and the guardian PIN reset that returns to that learner (`GuardianPinReset`).
- Reduced-motion and forced-colours rules in `account-access.css:194-205`; the 4px `#1649AD` focus outline (`:184-189`).
- Complete catalogues: `auth`, `language`, `brand`, `onboarding`, `team` and `access` have 0 missing keys in all ten locales on web; the mobile account-entry catalogues are complete too.
- The red internal band on the platform admin sign-in.
- Mobile Settings already switches to the Clerk security panel under V2.
- No second column at desktop on the V2 entry.

## 5. The target under D1

Screens (one frame each on web and mobile):

1. Adult sign-in: email first, then password, code or organisation SSO; forgot password and email-code as links.
2. Create family account, then parent consent.
3. Learner picker and PIN; guardian PIN reset that returns to the learner.
4. Invitation accept: one template for family, staff and district invitations, including wrong account and expired.
5. Recovery and help; two-factor.
6. Context chooser.
7. Account security, inside the role's shell, not a separate dead-end page.
8. Status card: session ended, role denied, platform handoff, LTI launch and refusals, not found.
9. Platform admin sign-in: the same card from `packages/admin-ui`, with the red internal band.
10. Onboarding frame with one stepper and one step model.
11. Auth emails following `design/samples/2026-12-clean/email.html`.

Rules:

- Page `#F9F8FE`, one white card (482px; consent 540px), 1px border, no gradients, no mascot aside, no second column.
- The official logo once per screen, rendered by the frame, alt text from the catalogue; never typed "aivo" or "AIVO".
- Inter on web and native; adult body 16px or more (notices included), learner text 18px or more.
- One ink `#28233F` primary per card; secondary actions white with ink text and the `--access-control` border; links ink and underlined.
- Violet `#6331C8` only for the learner Start or selected learner, plus at most one brand moment; the mark stays `#7C3AED`.
- One focus style: `#1649AD` outline with offset on every control, on web, native and platform admin.
- Adult targets 44px or more, learner targets 64px or more.
- Notices use the access notice tokens with icon and text, not stock palette colours.
- Every string from the catalogue; dates and numbers formatted with the user's locale; one verb, "Sign in".
- Primitives for every control; no page-local palettes (`launch.css`, onboarding hex).

## 6. Open questions for the owner

1. May the legacy `SigninForm`, `UnifiedStart`, the per-method screens, mobile `ClerkAuth` and the mobile legacy card be retired, and when does dual mode end?
2. Should district and sponsor staff use the V2 entry, or keep `/signin/district`? If kept, which password system owns its recovery?
3. Confirm that D1's ink primary applies to sign-in too, even though the V2 access redlines specified violet. If violet is wanted as the one brand moment, which element gets it?
4. Platform admin sign-in: one design for both control-plane states, or keep the dark control-plane variant for later?
5. Should the marketing "Sign in" always open adult sign-in, even on a family device with paired learners?
6. Who owns the look of Clerk's code emails and hosted sign-up pages, and must they match D1?
7. Which CAPTCHA mode is acceptable for family sign-up, given switch and screen reader users?
8. How should the web app tell sponsor administrators from district administrators (D14, still open)?
9. Learner identity on the picker: pictures (web) or initials (mobile), chosen by the parent or assigned?
10. Should auth and invitation emails be localised now, and in which locales first?
11. Should the auth logo link to the marketing site, or stay inert so learners cannot leave the sign-in?
