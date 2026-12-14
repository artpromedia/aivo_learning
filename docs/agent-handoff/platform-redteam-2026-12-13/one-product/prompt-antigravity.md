# Prompt for Antigravity: mobile and behaviour for one product (D15)

Hand this whole file to Antigravity.

---

You are Antigravity on `artpromedia/aivo_learning`. Check out `integration/platform-redteam-2026-12-13`. The owner wants the sign-in interface, the parent, caregiver, teacher and therapist workspaces, the assessments those adults do, the IEP interface and the public website brought to the current visual system, so that Aivo looks like one product everywhere. Codex designs it and Devin supplies the rules and data. You own the mobile app's side of all of it, and how the web screens behave: by touch, by keyboard, with a screen reader, on a phone and on a tablet. Push only to the integration branch. Never open a pull request or start a workflow.

## Read first, in this order

1. `docs/agent-handoff/platform-redteam-2026-12-13/SHARED-BRIEF.md` (hard rules)
2. `one-product/BRIEF.md` in the same folder (the target, the rules, who owns what, Phase 0)
3. `evidence/one-product.md`, then in `evidence/one-product/` the findings that name mobile or behaviour:
   - `auth.md`: AU-1, AU-11, AU-17, AU-18, AU-19, AU-21, AU-26;
   - `family.md`: FA-10, FA-17, FA-19, FA-21;
   - `educators.md`: ED-10, ED-12, ED-14, ED-20, ED-24;
   - `iep-assessment.md`: IA-9, IA-10, IA-13, IA-21, IA-22, IA-23;
   - `marketing-theme.md`: MT-10, MT-11, MT-12.
4. `DECISIONS.md` D1, D11, D13 and D15
5. The D14 interaction specification `admin-dashboards/interaction-spec.md`, so the adult workspaces behave like the consoles where the parts are the same
6. The code: `apps/mobile/src/screens/AccountEntry.tsx`, `Login.tsx`, `PinGate.tsx`, `IepCreate.tsx`, `Assessment.tsx`, `Settings.tsx`, `apps/mobile/src/adultJourney/**`, `apps/mobile/src/components/mobile-foundation/` (`index.tsx`, `CanonicalIepRoute.tsx`), `apps/mobile/src/preparation/Respondent.tsx`, `apps/mobile/src/theme.ts`, `apps/mobile/App.tsx`; on web, `apps/web/src/components/shell/` (`RoleAppShell`, `ParentShell` and the topbar, sidebar and rail) and `apps/web/src/components/auth/`

If the `one-product` folder is missing on the integration branch, the lead has not merged it yet. Stop and tell the owner.

Anything `lead-status.md` lists as blocking a pull request, and the items open for you there, come first. Registering Inter on mobile is already in your queue (CX2-1). Finish it first, because every mobile screen in this work depends on it (AU-11, MT-11).

## Why this lane matters here

Many parents use Aivo only on a phone. On mobile today:

- **Sign-in and adult screens** use violet buttons and the system font. The account screen stacks seven equal outline buttons (AU-1, AU-11, AU-17).
- **The learner picker** shows initials on a coloured palette where web shows pictures, and its forgot-PIN link sends the adult somewhere else (AU-18).
- **Mobile IEP create** discards entries it did not save (IA-9).
- **On production-default tenants** every mobile IEP screen ends in jargon with no next step (IA-10).
- **An invited assessor** fills a different instrument on a phone than on the web (IA-23).

On the web, controls under 44 px, status hidden on phones and tables that are not tables shut out the adults who use a keyboard or a screen reader (ED-12, ED-14, ED-20).

## Phase 0: stop the harm (no gate needed; each item needs a test that fails on the base)

- **S9 (IA-9, IA-10).**
  - `apps/mobile/src/screens/IepCreate.tsx:146-172` clears the local draft after a partial save, then says some fields were "not saved from this screen". Keep every entry the server did not save on the device, and say which ones still need entering on the web.
  - On a tenant still on the legacy plane, replace "Canonical IEP records are not enabled for this organization." (`apps/mobile/src/components/mobile-foundation/CanonicalIepRoute.tsx:212`, `apps/mobile/src/messages/en.json:489`) with a plain message that the plan opens on the web, and a link to it, in all ten locales.
- **Phase 0 on mobile.** Where a screen fixed by S1 to S8 also exists on mobile, make the same fix there. Examples:
  - the not-set-up page for roles with no home;
  - failed reads never shown as empty;
  - no "Live" or "Applied in lessons" claims;
  - the consent card's full list of changes, with AI changes marked.

  List what you changed and what had no mobile counterpart.

## Phase A: specification and plan (no product code)

1. **Interaction specification.** Write `one-product/interaction-spec.md`. For each flow and part, state:
   - the keyboard model, including focus order and where focus returns;
   - the touch model;
   - what a screen reader announces, and when;
   - the layout at 390, 834, 1112 and 1440 px, at 200% zoom and at 320 CSS px wide;
   - right-to-left behaviour, reduced motion and forced colours.

   Name the established ARIA pattern you follow for each. Cover:
   - **Sign-in:** email first, the one-time-code input, organisation SSO, passkeys; the learner picker and PIN, including switch scanning and a learner who cannot read their name; consent and signature.
   - **Long forms:** sections, autosave, unsaved changes on leaving, the conflict state when two adults edit (IA-13), an error summary that links to fields.
   - **Record and workspace parts:** the learner record's tabs in the URL; queue tables and roster tables at 390 px; data entry by support level, fast and with undo; proposal decisions with equal choices and a confirm step.
   - **Shared parts:** dialogs and toasts; date and time inputs in the user's locale and time zone.
2. **Mobile parity map.** Write `one-product/mobile-parity.md`. List every mobile screen a parent, caregiver, teacher, therapist or invited assessor reaches, and for each:
   - its web counterpart;
   - the gaps against BRIEF section 3, with `file:line`: violet primary backgrounds (164 uses of `C.primary` or `C.actionBg` against 19 ink, MT-10), the typed heading in `Respondent.tsx:241` (MT-12), times built in English (ED-10), the forgot-PIN path, the instrument for invitees;
   - whether it should exist on mobile at all.

   Say which destinations the phone tab bar shows per role once BRIEF 3.4 and 3.5 apply.
3. **Test plan.** List the specs you will write:
   - `e2e/tests/ui/adult-input-*.ui.spec.ts` (the `.ui.` is required);
   - mobile unit tests;
   - the Maestro flows that touch sign-in, family, IEP and assessment screens and must change with them.

   For each, say what it proves, which config it runs under, and how you will show it fails on the base.
4. **Review Codex's samples before the gate.** Open `design/samples/2026-12-one-product/` when Codex pushes it. Check:
   - target sizes and focus visibility;
   - reading order and the 390 px layouts;
   - the phone tab bar;
   - whether any information is on hover only;
   - whether every flow in your specification has a state in the samples.

   Put your notes in your report under "Requests for the lead". Do not edit the samples.

Commit, write the Phase A section of `report-antigravity-one-product.md` (sections as in SHARED-BRIEF), push and stop. Tell the owner the SHA.

## Phase B: build (only after `lead-status.md` says the gate passed, behind the area flags, after Codex lands each step's structure)

For each BRIEF step (access, family, educator and the learner record, IEP and assessments):

1. **Mobile screens to the approved design.**
   - Ink adult actions from `WORKSPACE.actionBg` or `ACCESS.adultAction`, with violet only where the samples put it.
   - Inter.
   - The official logo with an accessible label (AU-18 `PinGate.tsx:36`).
   - 44 px adult targets and 64 px learner targets.
   - The same destinations as web, from `@aivo/nav-registry`.
   - The same learner identity as web, stored rather than assigned by position, once Devin's change lands.
   - Account entry with one primary and quiet secondary links, not a stack of equal buttons (AU-17).
2. **Web behaviour in the shells and frames.**
   - Focus moves to the new heading on each step.
   - Drawers and dialogs trap focus, close on Escape and return focus.
   - The current page is marked for assistive technology.
   - A skip link reaches the main content.
   - Status and data time stay visible on phones (ED-20).
   - Roster, gradebook and queue tables keep their information at 390 px without sideways scrolling of the primary columns (ED-12).
   - An ended session returns the adult to the page they were on after signing in again (AU-21).
3. **Forms.** Implement the autosave, unsaved-changes, conflict and error-summary behaviour from your specification as hooks in new files, used by the IEP authoring, assessment runner, consent and settings forms. Data entry by support level works by keyboard and touch, with undo.
4. **Invited assessors.** The mobile assessment screen loads the same role instrument as the web runner, once Devin's contract lands (IA-23).
5. **Tests.** Hermetic Playwright specs for each rebuilt frame at 390, 834 and 1440 px and in Arabic:
   - a keyboard walk that reaches every control in visual order with focus always visible;
   - dialogs and drawers open, close and return focus;
   - forms keep entries through autosave and show conflicts;
   - an automated accessibility scan with no new exclusions.

   On mobile, cover unit tests for each changed screen and the Maestro flows updated in the same commit with stable test ids. Each spec fails on the base for the reason you state.

In shell and frame files Codex owns structure and CSS, and you own state, focus, keyboard and touch. Keep commits small, pull before you push, and never fix a Codex or Devin commit yourself: report it.

## Phase C: device pass

On the device lane the lead provides, test each rebuilt frame and the sign-in, consent, IEP authoring and data entry flows with:

- iOS Safari and the iOS app with VoiceOver;
- Android Chrome and the Android app with TalkBack;
- a tablet with a hardware keyboard;
- a switch user on the learner picker and PIN.

If you have no device lane, say so and list exactly what was not checked. Do not run anything against staging yourself (SHARED-BRIEF rule 3).

Run the checks under "Verification" in `handoff-antigravity.md`, add each phase to your report with exact pass and fail counts, push and stop.

## You are done when

A parent who only has a phone can sign in, read their child's plan, decide on a proposal and download a report. A therapist using only a keyboard can enter a session's data. A screen reader user can do both. Your specs and the device pass prove it.
