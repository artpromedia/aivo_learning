# Design polish review of the new design (2026-12-17)

Lead: Claude Code. Agents: Codex, Devin, Antigravity. Collaboration branch: `integration/design-polish-2026-12-17`, cut from `main` at `5acd13a7`.

Read `SHARED-BRIEF.md` before your prompt file. Each agent's work is in `prompt-codex.md`, `prompt-devin.md` and `prompt-antigravity.md`. The lead's own work and the assembly process are in `LEAD.md`.

## 1. What the owner asked

The owner looked at the new design in staging (every new-design switch on, staging only, `d009ce02`) and said it is good but rough at the edges: the buttons can be much better and more can be done to make it market-ready and user-friendly. This review finds the gaps and splits the fixes between four agents so the result is one finished product.

## 2. How this review was done

- Code read at `5acd13a7` across `apps/web`, `apps/mobile`, `packages/design-tokens` and the earlier handoffs (D1, D6, D11, D14, D15, D23 in `platform-redteam-2026-12-13/DECISIONS.md`).
- The web app was run locally with `AIVO_FEATURE_ONE_PRODUCT_PUBLIC_SITE`, `AIVO_FEATURE_ONE_PRODUCT_ACCESS` and `AIVO_AUTH_ENTRY_V2` on, and the public home, the families page, sign-in and the component gallery (`/design-system`) were captured at 1440 and 390 px (`evidence/`).
- **Not yet seen:** staging itself and every signed-in screen (family, educator, IEP, admin homes). The local sign-in rendered without the access-frame wrapper, because no identity provider is configured locally. The lead captures staging once a browser is connected and fixture accounts exist (`LEAD.md`, L2), and adds findings under section 4.

## 3. Verdict

The new design has the right bones: a calm page, white cards, honest states, a clear focus ring, 48 px adult targets, and strong parent and IEP content. It reads as unfinished for three reasons, all fixable without a redesign:

1. **There is no single button.** The same "primary action" is drawn at least eight different ways on the web, and the phone app has five separate components named `Button`, with different colours, heights, corner shapes and hover behaviour. This is most of the "rough edges" feeling.
2. **Interaction states are missing or odd.** Hover underlines a filled button, nothing happens on press, disabled and loading buttons get a dashed border, and the loading spinner does not spin.
3. **The public site does not sell yet.** The home page invites a visitor into a fractions lesson but never says what Aivo is, who it is for, or how to sign up; the header offers only "Log in".

## 4. Findings

Severity: **P0** blocks "market-ready"; **P1** visible polish or usability gap; **P2** clean-up. Line numbers are at `5acd13a7`.

### Buttons and controls

**DP-01 (P0) Eight button systems on the web, five on the phone.** 583 web TSX files draw a raw `<button>`; 135 use the shared `primitives/Button`. The same primary action appears as:

| Where | How it looks | Source |
| --- | --- | --- |
| Shared primitive (sign-in, parent, states) | Ink `#28233F`, pill or 16 px, 48 px | `components/primitives/Button.tsx`, `Primitives.module.css:64-106` |
| Staff IEP | `bg-action`: ink inside a `.theme-workspace` shell, violet `#6331C8` anywhere else; 44 px; `rounded-action` (quiet: 36 px) | `components/staff-iep/ui/StaffPage.tsx:18-24`, `design-tokens/src/generated/tokens.css:97,2021` |
| Marketing inner pages, lesson demo shell | `--action-bg` forced to the old warm violet `#6836aa` | `components/marketing/inner-pages/MarketingSurface.module.css:297`, `components/gate3/Shell.module.css:264` |
| Customer admin | Violet gradient with purple shadow, lifts on hover | `components/admin/ui/AdminButton.tsx:22-32` |
| Public site | Ink, 14 px radius, 54 px in the hero | `components/public-site/PublicSite.module.css:65-71,104` |
| Cookie banner | 12 px text, pill, outline | `components/marketing/ConsentBanner.tsx:76-91` |
| Learner stage | Own `--stage-color-*` tokens, pill | `components/learner/stage/LearnerStageFrame.module.css:122-145` |
| Marketing lesson demo | Unstyled `<button>` in CSS modules | `components/gate3/LessonButton.tsx`, `Lesson.module.css` |
| Gallery "Review suggestion" | Violet filled | `/design-system` (`evidence/gallery-buttons-1440.png`) |

So the colour of one class of button depends on which wrapper it lands in. Heights in use: 36, 40, 44, 48, 52, 54, 56 and 64 px. The web CSS modules hold 80 different `border-radius` values. On the phone, five components are each called `Button` (`apps/mobile/src/preparation/Parts.tsx:199`, `components/lessonShellWholeLearnerShared.tsx:62`, `components/learning-experience/ui.tsx:29`, `components/mobile-learner-auth-b/lx.tsx:34`, `components/stage/band/p7NativeUi.tsx:48`) beside nine more specialised ones.

**DP-02 (P0) The shared button has no finished states.** In `Primitives.module.css`:
- Hover only underlines the label, on filled buttons too (`:102-106`); sign-in repeats it (`auth/AccessFrame.module.css:49-52`). A filled button that underlines reads as a link.
- There is no pressed (`:active`) state and no transition anywhere in the primitive.
- Disabled keeps the full fill and adds a dashed border (`:96-101`). A disabled primary still looks pressable, and the dashed edge looks like a selection outline.
- `loading` swaps in `Loader2` without any animation (`Button.tsx:67`), and because loading also disables the button, it turns dashed. A link button (`href`) ignores `loading` entirely (`Button.tsx:73-82`).
- `secondary`, `outline` and `ghost` render the same, because ghost keeps the border (`:87-95`). `primary` and `dark` render the same for adults, because `--access-adult-action` is ink (`packages/design-tokens/src/generated/tokens.css:24`).
- `sm` and `md` are the same height, because the 48 px floor overrides the padding (`:43-46,69-71`). There is no real size scale.
- `danger` is a Tailwind class bolted on (`Button.tsx:50`) with no hover, pressed or disabled treatment.

`evidence/gallery-buttons-1440.png` shows all of this in one card.

**DP-03 (P1) Selected states are drawn four ways.** Sign-in uses a filled violet segment (Adult/Learner) and, in the same card, a tinted violet chip with a check (role). The gallery tabs use a white chip with violet underlined text; the Chart/Table toggle uses a violet outline; adult workspace tabs use a violet underline. A dashed border means "disabled" on buttons and "AI proposal" on badges (`evidence/gallery-adult-workspace.png`).

**DP-04 (P1) Icon buttons that sit together do not match.** In the public header the language button is a soft round chip and the menu button a grey-bordered 14 px square (`PublicSite.module.css:119`).

**DP-05 (P1) Controls below the 44 px floor.** `STAFF_QUIET_BUTTON` is 36 px (`StaffPage.tsx:22`); `min-h-[40px]`, `min-h-10` or 36 px controls remain in `iep-canonical` (7 files), `admin` (9), `learner/lesson-shell` (4), `staff-iep` (4), `home` (3), `learner/stage` (2), `family-iep/engage` (2) and others. Learner controls under 64 px break D11.

### Sign-in

**DP-06 (P0) The page's strongest element is not the action.** Violet appears in six places on sign-in (the Adult segment, the selected role, three links and the SSO button) while the sign-in button is ink. D1 allows violet in one place besides the brand. The eye lands on "Adult", not on "Sign in" (`evidence/signin-1440.png`).

**DP-07 (P0) The school sign-in button looks broken.** "Continue with your school or district SSO" is disabled until an email is typed and shows at 50% opacity in light violet, with nothing saying why (`auth/SigninForm.tsx:167-175`). A second link, "District or school staff? Sign in here", goes somewhere else (`:186-190`). School staff see two routes, one of which appears dead.

**DP-08 (P1) On a phone the sign-in button is below the fold.** The four-role list comes first, so at 390 × 844 "Sign in as Parent" starts at about 870 px (`evidence/signin-390.png`). A returning parent scrolls past a question their account already answers.

### Public site

**DP-09 (P0) The home page never says what Aivo is.** The hero is "Math · Fractions / Try a lesson with your child." (`public-site/Home.messages.json:6`). There is no line on who Aivo serves or what it does, and no proof (pilot results, quotes, trust marks), no "how it works", no price signal and no FAQ before the footer. The page ends after three tiles (`evidence/public-home-1440.png`). The families page does this better and has a "Start free" button, but only at the bottom (`evidence/families-390.png`).

**DP-10 (P0) There is no way to sign up from the header or the home page.** Outside campaign pages, the header shows only "Log in" (`PublicSite.tsx:56-59`). On a phone, "Log in" becomes a full-width dark bar above the hero (`PublicSite.module.css:143-145`), so the first and largest thing a new visitor sees is a button for existing users (`evidence/public-home-390.png`).

**DP-11 (P1) The footer is a wall of links.** Eighteen semibold links in two unlabelled rows, no grouping, no logo or copyright line; on a phone it runs a full screen.

**DP-12 (P1) The cookie banner is the least finished part of the page.** 12 px text (`ConsentBanner.tsx:66-67`), pill buttons unlike every other button on the site, a third style for "Settings", and on a phone it covers the section heading below the hero.

### System and gallery

**DP-13 (P1) Colour drift from D1.** 1,572 hex literals remain in 169 non-test web TSX files. The old warm theme's forest ink `#143f35` and violet `#6836aa` still appear in the adult workspace (`components/adult-workspace/workspace.module.css`), the marketing inner pages and the lesson demo (`components/gate3/**`), instead of the D1 tokens.

**DP-14 (P1) The component gallery teaches the old system.** `/design-system` still labels Fredoka and Nunito as the type (`app/design-system/DesignSystemView.tsx:135-137`; the product uses Inter), shows cyan and amber as brand colours, prints a developer note in its header (`messages/en.json:1037`), and its session-timeout card draws white text on a light card, so its title, body and button are invisible (`components/states/Banners.tsx:84-90`). Agents build from this gallery, so it spreads drift.

**DP-15 (P2) `overflow-wrap: anywhere` on the public site and the access frame** (`PublicSite.module.css:9`, `AccessFrame.module.css:14`) lets a flex or grid child shrink to one character, so button labels and headings can break mid-word at 320 px, at 200% zoom or in long translations. Needs a check at those sizes before it is called a defect (Antigravity, A4).

## 5. Decisions for the owner (Gate P)

Codex brings samples for these before any change to the look lands. Behaviour, accessibility and copy fixes do not wait for Gate P.

| # | Question | Options | Recommendation |
| --- | --- | --- | --- |
| P1 | Colour of an adult primary action | a) ink, as D1 and today; b) violet | **a.** Keep ink and give it real hover, pressed, disabled and loading states. Violet then means one thing: "selected" or "you are here". |
| P2 | One shape for actions | a) 12 px rounded rectangle for adult actions, pills only for chips, badges and filters; b) pills everywhere | **a.** Sign-in and the public site already use rounded rectangles; learner screens keep their pills (V2). |
| P3 | Shared-primitive fixes also change screens with the switches off, including production on its next deploy | a) yes, ship them everywhere; b) only behind the new-design switches | **a.** They fix defects (a spinner that does not spin, a disabled button that looks enabled), and production moves to the new design anyway (D21). |
| P4 | What the home page says | Codex drafts three hero and proof options; every claim goes through the public-claims registry | The owner picks one. No figure is shown that the registry cannot source. |

## 6. Who does what

| Lane | Agent | Scope | Prompt |
| --- | --- | --- | --- |
| Design system and web screens | Codex | Button and selection spec and samples (Gate P), the shared web primitives, migrating web screens, sign-in, public site, gallery | `prompt-codex.md` |
| Phone app, interaction and access QA | Antigravity | One mobile button, touch and focus states, targets under 44 px, narrow width, zoom and right-to-left, the `*.ui.spec.ts` checks | `prompt-antigravity.md` |
| Data, proof, fixtures and guards | Devin | School sign-in lookup, sourced proof points for the public site, fixture accounts for signed-in captures, the button and colour ratchet script | `prompt-devin.md` |
| Lead | Claude Code | Branch, review of every push, staging captures, owner gates, baselines, flags, workflows, the pull request and staging | `LEAD.md` |

## 7. Order

1. **Now, no gate:** DP-02's spinner and link-loading bug, DP-05, DP-07's explanation and enablement, DP-08, DP-12's text size, DP-14's broken card and developer note; Devin's fixtures and ratchet; Antigravity's checks written against today's behaviour.
2. **Gate P:** Codex's samples (`design/samples/2026-12-polish/`) go to the owner through the lead.
3. **After Gate P:** the primitive rebuilt on web (Codex) and phone (Antigravity), then every screen migrated area by area, one commit per area, each with before and after captures.
4. **Assembly:** the lead reviews each push, captures staging, opens one pull request for the wave, and puts it on staging for the owner's look.
