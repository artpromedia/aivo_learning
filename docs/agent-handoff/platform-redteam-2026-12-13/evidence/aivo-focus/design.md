# Aivo Focus design audit (FD-)

Integration branch at f0d3a7ffc. Between f0d3a7ffc and the later head d43c8baff no Focus component, service, mobile or module file changed. Only the message catalogues changed, so en.json line numbers at d43c8baff are higher by 5 to 17. Line numbers below are at f0d3a7ffc.

I compared code with D1, D10 to D13 and D15 in docs/agent-handoff/platform-redteam-2026-12-13/DECISIONS.md and with the approved samples. I did not run any app. Where I say "not confirmed on device", that is why.

Production state: Focus is off. The web flag is false in infra/k8s/web/base/feature-flags-configmap.yaml:78 and on only in staging (infra/k8s/web/overlays/staging/kustomization.yaml:139). The billing flag is false in infra/helm/aivo-service/values-production-billing-svc.yaml:32. Mobile production builds set EXPO_PUBLIC_FOCUS_ENABLED false (apps/mobile/eas.json, mobile-release.yml:408-409). The parent nav hides Focus when rollout is off (apps/web/src/components/parent/nav-config.tsx:91-99). Focus is out of scope for this release (docs/release/focus-scope-decision.json).

## 1. Map

Sample column: "none" means no Focus screen in design/samples/2026-12-clean, design/samples/2026-12-admin or design_handoff_aivo_studio_v15. The admin sample has only a nav entry, "Focus Ops" (design/samples/2026-12-admin/destinations.js:586-588). The only Focus drawings are pre-D1: design_handoff_aivo_production_readiness/D08 Focus Devices Trust.dc.html (Fredoka, #0F172A, #047857) and the board 3g spec docs/design/journey-gap-closure/03-WEB-FOCUS.md. Neither is approved under D1.

"Flag" = renders only when Focus is on, so it is off in production. I took this from the page gate (apps/web/src/app/parent/focus/page.tsx, apps/mobile/src/lib/releaseScope.ts:29-47). I did not confirm the gate on every single screen.

### Learner

| # | Screen | Web | iOS / Android (shared RN unless noted) | Sample | Status |
|---|---|---|---|---|---|
| L1 | Focus starts (entry, permission) | none. The session starts silently when the lesson opens (apps/web/src/app/api/learn/focus/browser-session/route.ts:39) | none for the learner. Android shows the OS pin dialog. iOS asks the adult in FocusDeviceSetup.tsx | none | missing |
| L2 | Header chip | FocusStatusChip.tsx, mounted at lesson-shell/LessonHeader.tsx:117 | FocusSessionChrome.tsx chip, mounted at LearnerAppLayout.tsx:79 | none (lesson.html has no Focus indicator) | built, flag |
| L3 | Details sheet (state card, emergency help) | FocusStatusChip.tsx:214, FocusStateCard.tsx:299-337 | FocusSessionChrome.tsx:425-470 | none | built, flag |
| L4 | Leave-attempt card, ordinary | GuardInterceptCard.tsx, from LessonShellClient.tsx:1143-1149 and 2193-2199 | FocusBlockedCard, FocusSessionChrome.tsx:758-797 | none | partial, flag |
| L5 | Leave-attempt card, strict | GuardInterceptCard.tsx strict branch | n/a (strict is browser only) | none | partial, flag |
| L6 | Ask sent, waiting | one status line inside the card, GuardInterceptCard.tsx:167-176 | none. "Ask an adult" only shows a hint (FocusSessionChrome.tsx:758-797) | none | partial, flag |
| L7 | Waiting view mapping | useBrowserFocusSession.ts:91-121 maps to "release_requested". `view` (344) is never rendered | n/a | none | dead code |
| L8 | Released | the word "Released" in the state card (en.json:9637). No released moment | same keys | none | partial, flag |
| L9 | Not yet, refused | none | none | none | missing |
| L10 | Timed out, no adult on file | none. The no-adult case shows nothing (GuardInterceptCard.tsx:121-123) | none | none | missing |
| L11 | Offline, could not check, expiring | FocusStatusChip.tsx:85-110, FocusStateCard offlineExpiry | FocusSessionChrome.tsx equivalent | none | built, flag |
| L12 | Session ended | no Focus end card found. The chip just stops rendering. Not confirmed in a browser | same | none | missing |
| L13 | Emergency help | EmergencyAssist.tsx in the sheet. SupportTray.tsx:463-486 goes to /learner/calm (LessonShellClient.tsx:679-689) | EmergencyAssistNative, FocusSessionChrome.tsx:569-680. It notifies only. It never releases the native lock | none | partial, flag |
| L14 | iOS shield (blocked app) | n/a | modules/aivo-focus/ios/targets/AivoFocusShieldConfiguration/ShieldConfigurationExtension.swift | none | not compiled by any CI job (AIVO_FOCUS_IOS is set to "" in mobile-release.yml:409, and no workflow sets it to 1) |
| L15 | Android pin / lock task | n/a | modules/lesson-lock. It has no Aivo strings, only the OS dialog | none | not compiled by any CI job. The lead checked the build this audit first cited: Mobile E2E run 49207841560, job android-build (151382005649), logs "withLessonLock: skipped (AIVO_LESSON_LOCK_ANDROID is not 1)", so that APK has no Lesson Lock module |
| L16 | Pad Lesson Lock pill and passcode modal | n/a | apps/mobile/src/lessonLock/LessonLockProvider.tsx:303-393 | none | built (copy is false, FD-04) |

### Adult, admin, public

| # | Screen | Web | iOS / Android | Sample | Status |
|---|---|---|---|---|---|
| P1 | Focus Center page | /parent/focus: app/parent/focus/page.tsx and FocusCenterView.tsx inside ParentShell | screens/ParentFocus.tsx | none | partial, flag |
| P2 | Paused view (rollout off) | FocusPausedView.tsx | not confirmed | none | built |
| P3 | Entitlement, what each platform blocks | FocusEntitlementCard.tsx | ParentFocus.tsx:115 | none | partial, flag |
| P4 | Policy (strict, release roles) | FocusPolicyCard.tsx | missing | none | partial, flag |
| P5 | Pairing | FocusPairingPanel.tsx | ParentFocus.tsx:523 | none | built, flag |
| P6 | Set up the learner's device | n/a | screens/FocusDeviceSetup.tsx, .maestro/screen-certification/focus-device-setup.yaml | none | built, flag |
| P7 | Devices, remove | FocusDevicesCard.tsx | ParentFocus.tsx:458 | none | built, flag |
| P8 | Live browser sessions, unlock | FocusActiveSessionPanel.tsx:150-238 | missing | none | partial, flag |
| P9 | Live device session, release rail | FocusActiveSessionPanel.tsx device row, FocusReleaseRail.tsx | ParentFocus.tsx:343-450, first session only (360) | none | partial, flag |
| P10 | Release request inbox, alert | none. Alerts land in the IEP outbox, shown only in ParentIepReview.tsx UpdatesFeed 2330-2369 | none (no push for Focus) | none | missing |
| P11 | Refuse, not yet | none | none | none | missing |
| P12 | History | FocusSessionHistoryCard.tsx | missing | none | partial, flag |
| P13 | Privacy | FocusPrivacyCard.tsx | missing | none | partial, flag |
| P14 | Add-on on the plan and settings pages | FocusAddonCard.tsx in LearnerPlanManager.tsx:341 and SettingsView.tsx:725 | not found | none | partial, flag |
| P15 | Focus billing emails | services/comms-svc/src/lib/templates.ts:1241+ | n/a | 2026-12-clean/email.html | built, diverges |
| T1 | Teacher class Focus (start, release) | none (CurrentClassFocus is curricular, not Focus) | none | none | missing |
| T2 | Caregiver | none on web. The mobile roster includes caregivers (ParentFocus.tsx:58-60) | see FD-23 | none | missing |
| A1 | District device console, Focus fleet and policy | app/admin/district/devices/page.tsx, DistrictDeviceConsole.tsx | n/a | none | built, diverges |
| A2 | Platform Focus Ops | apps/platform-admin/src/app/platform/focus-ops/page.tsx, FocusOpsClient.tsx | n/a | nav entry only | partial (no browser sessions) |
| M1 | Marketing /focus | app/(marketing)/focus/page.tsx. Production shows a hardcoded English "unavailable" page (18-30) | n/a | none | built |
| M2 | Pricing add-on card | components/marketing/pricing/FocusAddOnCard.tsx (null when not approved) | n/a | none | flag |
| M3 | Help center | apps/help-center/src/content/articles/billing.ts:192-206 ("unavailable" only) | n/a | none | built. How-to articles missing |
| M4 | Marketing claims, FAQ | en.json:18429-18517 | n/a | none | built (false claims, FD-05) |

## 2. Findings

### P0

**FD-01 The parent's browser row says the learner "asked to unlock 0 ago" on every active session.** The row always renders the "asked" clause. `asked` falls back to 0 when there is no request (apps/web/src/components/parent/focus/FocusActiveSessionPanel.tsx:160, 168). The catalogue builds it into the row: "{learner} · Browser · this tab only · {mode} · {minutes} min left · asked to unlock {ago} ago" (apps/web/messages/en.json:5654). All nine other locales have the same structure. The unit is missing too ("0 ago"). Who: parents. Fix: split the row. Show "asked to unlock" only when releaseRequestedAt is set, as its own line with a plural minute unit. Lane: Codex (row layout), Antigravity (logic and test).

**FD-02 Learners and adults are told the adult is notified. The alert is not reliably delivered.** The learner is told "We let your grown-up know" and "your grown-up is told if you leave" (en.json:9615, 9613). The policy tells the parent strict "alerts you if they leave" (en.json:5553). Evidence:
- requestBrowserFocusRelease writes to the IEP outbox with an English subject, "Browser lesson unlock requested". `notified` means only "queued > 0", and only guardianIds get it (apps/web/src/server/services/focus/browserSessions.ts:773-830).
- In-app rows go into the IEP notifications table. Email stays "pending" unless EMAIL_WEBHOOK_URL is set (apps/web/src/server/services/iep/notify.ts:139-156). No infra manifest sets it. I could not check secrets, so this is not confirmed.
- The only UI that reads these rows is the IEP Updates card (ParentIepReview.tsx:309, 2330-2369, which marks them read automatically) and CaregiverIepAdvisory.tsx:108. The parent Notifications page reads comms-svc instead (NotificationsView.tsx:146, apps/web/src/lib/api/index.ts:3306-3307). There is no mobile push for Focus.
- The "left" alert is only checked when the learner page reconciles or a parent lists sessions (browserSessions.ts:652, 924). It is not checked on a timer. A closed tab alone may never alert anyone.
- Teachers are never notified, but they are in the release roles (FocusPolicyCard.tsx:230-237).

Who: learners waiting for an adult who never hears, and parents who trust the alert. Fix: pick one approved channel (owner question 4). Route Focus alerts there, plus the parent notification list and push. Until then, change the copy to what is true. Lane: Devin (delivery), Codex (copy and inbox), Lead (relay config).

**FD-03 Switch and gaze users cannot operate the leave-attempt card on web or mobile.** The privacy card promises that switch scanning is "never blocked by Focus" (en.json:5572).
- Web: GuardInterceptCard portals to document.body (GuardInterceptCard.tsx:73-74, 180). It never calls useLearnerAccessTarget. Other overlays do (IdleCheckInPrompt.tsx:141-143, ScratchpadOverlay.tsx:115-127, LearnerAccessInputProvider.tsx:314).
- Mobile: FocusBlockedCard is a Modal with no ScanTarget or ScanControlBar (FocusSessionChrome.tsx:777-797). The details sheet does have them (444-449, 654).

A scanning learner may be unable to press Keep going, Ask, or Save and exit. Not confirmed on device. Who: switch, gaze and AAC learners (D13). Fix: register every card action as an access target. Add the scan bar to the mobile card. Add Playwright and Maestro switch-only tests. Lane: Antigravity.

**FD-04 The Pad Lesson Lock says "locked" when it is not, and uses a shared passcode the product says does not exist.**
- lessonLockController.ts:104-105 sets phase "locked" whatever native engage returns ("lock_task", "screen_pinning" or "unavailable"). The pill then shows "Lesson Lock on" and the modal says "This device is locked to Aivo" (LessonLockProvider.tsx:303-311; en.json:9500, 9503).
- The teacher override checks the device-wide `config.kiosk.exitPasscode` (apps/web/src/server/services/devices/lock-sessions.ts:209-213). The adult-facing copy says "there is no shared master passcode" (en.json:5524, 5573).
- The passcode prompt opens from the learner's own screen (LessonLockProvider.tsx:360-393).
- Maestro asserts the false pill (apps/mobile/.maestro/flows/learner-lesson-lock.yaml:89-92).

Who: learners, teachers, parents. Fix: show the real mode, or "could not lock". Replace the shared passcode with an adult sign-in, or change the claims. Move the prompt behind an adult gesture. Lane: Antigravity (app), Devin (override), Codex (pill and modal design).

**FD-05 "The emergency exit is never blocked and needs no adult approval" is false on native.** Claims: en.json:18445, 18516-18517, and privacy en.json:5572. No learner UI calls emergencyRelease. The only call sites are the provider and the machine (apps/mobile/src/focus/FocusDeviceAgentProvider.tsx:894, focusSessionMachine.ts:1677, focusGuard.ts:10-21). EmergencyAssistNative only sends a help request (FocusSessionChrome.tsx:569-680). FocusBlockedCard has no emergency control at all. Under Android lock task a learner cannot leave Aivo without an adult. On web, emergency help goes to the Calm corner (LessonShellClient.tsx:679-689). This is behind the production-off flag, and the Android module is compiled by no CI job (L15), so no learner can reach it today. Who: learners in distress, parents who read the FAQ. Fix: define the native emergency exit (owner question 6). Wire it into the details sheet and the blocked card. Change the claims until it exists. Lane: Antigravity, Lead (claim sign-off).

### P1

**FD-06 No approved D1 sample exists for any Focus screen.** See the Sample column in section 1. Every Focus surface is built from code alone. The only drawings are pre-D1 (D08 uses Fredoka, #0F172A, #7C3AED, #047857). Who: everyone. Fix: Codex draws the set in section 2a before any rebuild. Lane: Codex, Lead (approve).

**FD-07 Learner targets and text are below the 64 px and 18 px floors.**
- Web: chip min-h-[40px] text-xs (FocusStatusChip.tsx:94, 158); card buttons min-h-[48px] (GuardInterceptCard.tsx:108, 131, 143, 161); sheet links 44 px (FocusStateCard.tsx:254, 264); body text-xs (212); emergency 56 px with text-xs hint (EmergencyAssist.tsx:201, 207); tray emergency 56 px (SupportTray.tsx:463-486).
- Mobile: chip minHeight 28 with 12 px text (FocusSessionChrome.tsx:805, 809); card body 13 px (822); blocked buttons 48 (845, 850) in FONT.adult (842); Pad pill 12.5 px with no minHeight (LessonLockProvider.tsx:399-409).

Who: all learners, especially motor and low vision. Fix: use learner tokens (64 px, 18 px, learner font). Lane: Codex.

**FD-08 The learner chip shows a countdown and announces it.** "{minutes} min left" (en.json:9600) renders and goes into the live label (FocusStatusChip.tsx:135-149) on a 30 s tick (66-71). It is hidden only when extraWaitTime is set (LessonHeader.tsx:117). On mobile it is hidden only when useLessonCountdownHidden is true, and the default is timed (FocusSessionChrome.tsx:278, 304, 322; apps/mobile/src/lib/studioSlices/lessonTiming.ts:18-19). This breaks the no-timers rule (D10 to D13). Who: learners, especially anxious ones. Fix: no minutes on learner surfaces. Show a calm "Focus is on" only. Lane: Codex, Antigravity.

**FD-09 The leave-attempt card lacks Calm corner, Get my adult and Talk board.** lesson.html puts Get my adult, Calm corner and Talk board in an always-visible help row and on state cards. GuardInterceptCard has only Keep going / Ask / Save and exit. Its own failure text says "use emergency help" (en.json:9616), but emergency help is not in the card. The web backdrop covers the tray. Mobile FocusBlockedCard is the same. No Focus surface has a Talk board control. An AAC board exists inside the mobile Calm corner (apps/mobile/src/screens/Calm.tsx:835). A lesson-level Talk board on web was not found (not confirmed). Who: learners who need an adult or a break. Fix: put the three aids on every Focus card and sheet, as in the sample. Lane: Codex, Antigravity.

**FD-10 Learner wording is not calm or plain.** Examples:
- System words: "Quarantined", "Adult needed", "Focus expiring", "Released", "Adult release" (en.json:9637-9643).
- The strict body explains how to escape and sounds like surveillance: "It can't stop the tab from closing... your grown-up is told if you leave" (9613).
- "end Focus from their own Aivo app" (9610).
- Emoji the screen reader reads aloud: "🎯" in 9599 and 9606; "🔒" in LessonLockProvider.tsx:303-311.
- "adult" and "grown-up" are mixed in one card (9607-9615).
- "Get help now" (9619) does not use D12's "Get my adult".

Who: learners at every grade. Fix: rewrite per grade register with one adult word. Drop the emoji or mark it decorative. The unreviewed machine translations of strict and presence strings must be redone (docs/agent-handoff/aivo-focus-2026-12-10/lead-status.md:90). Lane: Codex (copy), Lead (translation review).

**FD-11 Learner states are missing: waiting, no adult, refused, timed out, ended.**
- The header chip never shows waiting. The server wire maps only engaged and released (apps/web/src/app/api/learn/focus/session/route.ts:123-141). The waiting mapping is dead code (L7).
- If no adult is on file, `notified` and `throttled` are false. Neither status renders, so the learner sees nothing (GuardInterceptCard.tsx:121-123).
- No refused, timed out, released-moment or ended screens exist (L9, L10, L12).
- If wired as written, the dead mapping would tell the learner "A grown-up asked to end focus" (en.json:9642) about their own request. That would be false.

Who: learners. Fix: design and build each state (section 2a). Lane: Codex, Antigravity, Devin (wire states).

**FD-12 The design does not work at every functioning level (D13).** The card is three text buttons. It has no symbols, no read-aloud and no AAC path. The pre-symbolic branch shows the same text card (LessonShellClient.tsx:1143-1149). There is no Cloud Coach pose for "getting your adult". Who: pre-symbolic, emergent and AAC learners. Fix: a symbol-first, one-choice variant with audio and the Coach. Lane: Codex.

**FD-13 The leave-attempt card ignores low-stimulation, reduced motion and the reading font.** Those settings live on a wrapper div (StudioLearnerAccess.tsx:64-75). The card portals outside it (GuardInterceptCard.tsx:73-74). It uses backdrop-blur (80) and motion-safe pop-in (89). Who: low-stim and motion-sensitive learners. Fix: portal inside the access root, or read the settings from context. Lane: Antigravity.

**FD-14 Releasing a device session is one tap with no confirmation.** Web: `onClick={() => void requestRelease()}` (FocusActiveSessionPanel.tsx:377). Mobile: ParentFocus.tsx:432 (handler 381-391). The browser unlock does confirm (FocusActiveSessionPanel.tsx:229-238). D15 says no one-tap change to something in force. Who: parents. Fix: the same ConfirmDialog as the browser unlock, naming the learner and device. Lane: Codex, Antigravity.

**FD-15 Adults cannot say "not yet", and there is no request inbox.** The only adult answer is release. Release roles can include teachers and caregivers (FocusPolicyCard.tsx:230-237), but neither has a Focus screen (T1, T2). Who: parents, teachers, learners. Fix: inbox with approve (confirm) and not yet, plus learner feedback. Needs owner question 2. Lane: Devin, Codex.

**FD-16 Mobile Focus Center is missing most of the web screen.** LearnerFocusCards renders only Entitlement, Session, Devices and Pairing (ParentFocus.tsx:100-111). There are no browser sessions, policy, history or privacy cards. Only the first active session shows (360). The error text is 12 px (664-689). Who: parents on phones. Fix: match the web cards. Lane: Antigravity, Codex.

**FD-17 Some adult statuses are not honest.**
- "Left the lesson" (en.json:5665) fires on a heartbeat older than 90 s (browserSessions.ts:73-110). The learner may only have gone to the Calm corner (LessonShellClient.tsx:679-689). A hidden tab is not reconciled (useBrowserFocusSession.ts:245-258).
- "No browser lesson sessions." shows while loading (FocusActiveSessionPanel.tsx:156). The loading key at en.json:5660 is unused.
- The device row has no last-confirmed time. FocusSessionWire has no lastSeen (wire/focus.ts:97-123).
- Pinned devices: "an adult can exit with this device's unlock" (en.json:5338) contradicts the FAQ "your child can exit" (18497).

Who: parents. Fix: "Last seen" wording for a stale heartbeat, a loading state, last-confirmed time, one true pinning sentence. Lane: Codex, Devin.

**FD-18 Some strings are outside the catalogues or English only.**
- "Browser lessons" (FocusActiveSessionPanel.tsx:153).
- "iPhone / iPad:" and "Android:" (FocusEntitlementCard.tsx:186, 194).
- The production marketing page (app/(marketing)/focus/page.tsx:18-30).
- Notification subjects and bodies (browserSessions.ts:264-338, 773-830).
- comms-svc Focus emails (templates.ts:1241+).
- Help-center content in TypeScript (billing.ts:192-206).
- The iOS shield has only de, en, fr, ja and pt strings, and a typed "AIVO".
- mode "ordinary" and "strict" are left in English in all nine locales (en.json:5656).

The catalogue keys themselves are complete: 0 of 875 web Focus keys and 0 platform-admin focusOps keys are missing in any locale. Who: non-English adults and learners. Fix: move all of these into catalogues for ten locales. Lane: Codex, Devin (server strings).

**FD-19 Adult Focus screens diverge from D1.** Raw palette classes, hex values and violet focus rings, per file (palette / hex / violet ring): FocusEntitlementCard 33/6/2, FocusActiveSessionPanel 19/1/1, FocusPairingPanel 19/4/0, FocusReleaseRail 10/3/1, FocusSessionHistoryCard 8/0/0, FocusTierBadge 6/2/0, FocusDevicesCard 5/1/1, FocusAddonCard 4/1/1, FocusPolicyCard 2/0/8.
- Violet `bg-action` fills selected chips and selectors, more than once per screen (FocusPolicyCard.tsx:81-82, 326-327; FocusCenterView.tsx:123-124).
- Violet rings appear where D1 says #1649AD (FocusPolicyCard.tsx:140-357; GuardInterceptCard.tsx:108-161).
- Off-token colours: `text-[#92400E]` (FocusActiveSessionPanel.tsx:369), `accent-[#7C5CD6]` (FocusAddonCard.tsx:129).

`ring-focus` exists and is unused (platform-redteam lead-status). Who: adults. Fix: token pass after samples. Lane: Codex.

**FD-20 The iOS shield is off-brand and its button does nothing.** ShieldConfigurationExtension.swift:28-41 uses navy #1A1A2E, purple #7C3AED, a typed "AIVO" and no icon. The copy is "Focus Mode 🎯" with a secondary "Ask an adult nearby" that sends nothing. It is not compiled by CI (L14). Who: iOS learners. Fix: a sample for the shield. Use the logo asset and a real ask action, or remove the button. Lane: Codex, Antigravity.

**FD-21 The admin surfaces have no sample, and Focus Ops cannot see browser sessions.** FocusOpsClient shows device sessions, releases, devices and entitlements. admin-svc has no browser projection, so browser sessions are invisible. It has 16 palette classes and text-slate-500 (FocusOpsClient.tsx:38). The district console has 90 palette classes (DistrictDeviceConsole.tsx). Who: support, district admins. Fix: D14 admin patterns plus a browser-session view. Lane: Codex, Devin.

**FD-22 Focus emails diverge from the approved email.** templates.ts:1241+ puts the learner's name in the subject (ADULTS.md:15 keeps names out). It also uses uppercase "AIVO", Fredoka/Nunito, a #7C3AED link and English only. Who: parents. Fix: rebuild on the email.html pattern. Lane: Codex, Devin.

**FD-23 Caregivers can reach Focus on mobile, but Studio says they never see it.** The mobile roster includes caregivers (ParentFocus.tsx:58-60). The policy can name caregivers as releasers. Studio permissions.csv:52 says Caregiver "Never". Whether a caregiver session actually reaches the screen is not confirmed. Who: families. Fix: owner question 5, then align roster and roles. Lane: Lead, Antigravity.

**FD-24 Ordinary-mode "Ask an adult" only shows a hint, on web and native.** GuardInterceptCard's ordinary ask and FocusBlockedCard (FocusSessionChrome.tsx:758-797) show askAdultHint and send nothing. The iOS shield is the same. A learner who presses "Ask an adult" may think they have asked. Who: learners. Fix: make it send, or rename it "Find a grown-up nearby". Lane: Codex, Antigravity.

### P2

**FD-25 RTL: physical text alignment.** `text-left` in FocusStateCard.tsx:198, 321. Mobile RTL is not checked (not confirmed). Fix: logical alignment. Lane: Codex.

**FD-26 Mobile modals fade even with reduced motion on.** `animationType="fade"` (FocusSessionChrome.tsx:444, 777). Fix: honour reduced motion. Lane: Antigravity.

**FD-27 The screen reader reads an empty tier.** `t("chip.a11y", { tier: "", minutes })` gives "Focus is on, , 25 minutes left" (FocusSessionChrome.tsx:414; en.json:9601). Lane: Antigravity.

**FD-28 The done time uses the browser locale, not the app locale.** `new Date().toLocaleTimeString()` (FocusActiveSessionPanel.tsx:189). Lane: Codex.

**FD-29 Focus marketing claims are not in packages/public-claims-registry.** That includes FD-05's claims. Lane: Lead.

**FD-30 The add-on card hides itself when a read fails.** FocusAddonCard.tsx:43-44 hides it rather than showing "could not load". Lane: Codex.

## 2a. Screens missing, and samples Codex must draw before the rebuild

Learner. Draw for web, iOS and Android; ten locales with Arabic RTL; four grade registers; low-stim; symbol/AAC; switch; pre-symbolic:
1. Focus starts, including the Android pin dialog framing and iOS shield setup.
2. A calm header indicator with no countdown, plus the details sheet.
3. The leave-attempt card, ordinary and strict, with Get my adult, Calm corner, Talk board and Break, and a Cloud Coach pose.
4. Ask sent / waiting / no adult on file / could not send / already asked.
5. The adult's answer: yes / not yet / no answer yet.
6. Session ended: time up, lesson done, adult ended.
7. Offline, reconnecting, could not check.
8. The iOS shield.
9. Native: degraded, recovery, device can't run Focus.
10. The Pad lock indicator showing its real mode.

Adult. Draw for web and mobile:
1. Focus Center in ParentShell, with "what this blocks" per platform.
2. Policy, including strict.
3. Pairing and learner-device setup, with failures.
4. Live status with a last-confirmed time.
5. A request inbox and alerts (push, email, in-app), with approve (confirm), not yet and timed out.
6. Device release with confirm, failure and recovery code.
7. History.
8. A teacher class view.
9. The caregiver rule per permissions row 52.
10. Billing: add-on, purchase, store, pending, failure, cancel. Focus emails on the email.html pattern.
11. District fleet and policy, and platform Focus Ops with browser sessions (D14).
12. Marketing /focus, live and unavailable; the pricing card; help-center how-to articles.

## 3. What must stay

- The capability lock-claim gate. Only verified tiers may say "locked" (FocusActiveSessionPanel.tsx:34-44).
- The failed-read chip "We could not check focus" (FocusStatusChip.tsx:85-110) and its mobile twin.
- EmergencyAssist rules: never gated, never asks why, says "sent" only on a real notify response (EmergencyAssist.tsx:8-24; FocusSessionChrome.tsx:564-680).
- The release rail shows success only when verified, and has failure, recovery and lazy-expiry copy.
- Confirmation for browser unlock, device remove and pairing.
- "Applies to the next session" on policy (en.json:5549).
- Guard card keyboard behaviour: Escape means Keep going, focus goes to the heading and returns after.
- Every in-shell exit, including pre-symbolic, goes to one card (LessonShellClient.tsx:660-668, 1143-1149).
- The paused view keeps release and history.
- iOS privacy: counts only.
- Focus Ops: confirm, reason and step-up, and "Unavailable" is never shown as zero.
- Ten-locale key parity.
- Stable test ids (focus-guard-card, focus-browser-session-row, emergency-assist-*). The Maestro "Lesson Lock on" assertion must change together with the pill (FD-04).

## 4. Questions for the owner

1. In school, who answers a learner's request: the teacher, the parent, or both? Can teachers start and release, given Studio says "school session controls are separate" (permissions.csv:52)?
2. May an adult answer "not yet"? What should the learner see then?
3. Do you confirm there is no countdown on any learner Focus surface?
4. Which alert channels are approved for Focus: push, in-app, email? Who runs the email relay?
5. Do caregivers see Focus settings or release sessions? Studio says Never; the code allows it.
6. What is the native emergency exit? This needs a safety or clinical sign-off before any claim.
7. Pad override: keep the shared kiosk passcode, or move to adult sign-in?
8. Where does Focus Center sit in the five-destination parent shell (D15)?

## 5. Counts

Findings: 30. P0: 5 (FD-01 to FD-05). P1: 19 (FD-06 to FD-24). P2: 6 (FD-25 to FD-30).
Lanes (first named): Codex 19, Antigravity 7, Devin 2, Lead 2.

Map rows: 39. Built 13 (L2, L3, L11, L16, P2, P5, P6, P7, P15, A1, M1, M3, M4). Partial 14 (L4, L5, L6, L8, L13, P1, P3, P4, P8, P9, P12, P13, P14, A2). Missing 8 (L1, L9, L10, L12, P10, P11, T1, T2). Dead code 1 (L7). Not compiled by any CI job 2 (L14, L15). Flag only 1 (M2). Of the built and partial rows, 20 render only when the Focus flags are on, and those flags are off in production.
