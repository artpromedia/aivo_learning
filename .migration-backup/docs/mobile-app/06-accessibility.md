# Accessibility

## Switch access — two pathways, deliberately

AIVO ships its own single-switch scanner: a highlight auto-advances through
registered targets and an on-screen bar activates whichever it has landed on.
The scan interval comes from the canonical `@aivo/accessibility-contract`
(learner-tunable, clamped, synced across devices), not a hardcoded constant.

That scanner used to be the **only** way in. `ScanTarget` wrapped its children
in a bare `View`, and the keyboard listener was `Platform.OS === "web"` only.
iOS Switch Control and Android Switch Access drive the **accessibility tree**,
not key events — so a learner who already had Switch Control configured, with
their own switch mapping and their own timings, could only navigate whatever
the child element happened to expose.

Every scan target is now a real accessibility element:

```
accessible                      // only when the control can actually be operated
accessibilityRole="button"
accessibilityLabel={label}
accessibilityState={{ selected }}
onAccessibilityTap                // Switch Control / Switch Access / VoiceOver
accessibilityActions={[{ name: "activate" }]}
onAccessibilityAction
```

Both pathways reach the same handler. A disabled target leaves **both** — a
switch user must never burn a scan pass, or a platform focus step, on a control
that would no-op.

| Technology | Covered by |
| --- | --- |
| iOS Switch Control | platform accessibility elements + activate action |
| Android Switch Access | same |
| VoiceOver / TalkBack | same, plus labels/roles/state throughout |
| Web / tablet-browser keyboard | on the scan surface, unmodified Space/Enter = select and → = next; Tab/Shift-Tab, text inputs, links, controls, IME and AT modifier chords retain ordinary keyboard behavior |
| Native external keyboard | **not covered** — RN does not deliver hardware key events to views without a native module. Switch users on native are served by the platform pathway above. |

Known limitation: **scan order follows mount order**, not visual order.
Correct for today's single-column learner screens; a reading-order pass is
needed before any multi-column learner layout ships.

## Learner accessibility profile

`learnerProfile` applies the approved profile to text size, reading demand,
choice count, response mode, motion, audio, visual supports, session duration,
break policy, prompt hierarchy, AAC and scanning. Support level 1–5 and
audio-first are learner-adjustable from the header sheet.

Response mode is never used to infer cognitive ability.

## Throughout the app

- Visible labels on every tab; `accessibilityRole="tab"` with
  `accessibilityState.selected`; 48dp minimum targets (56dp for learner tabs);
  nav labels never below 11sp.
- Badge counts live in the control's **accessible name** ("Messages, 3 new");
  the pip is hidden from assistive tech so it is not announced twice.
- State changes that swap content are announced (`AccessibilityInfo
  .announceForAccessibility`), and skeletons are hidden from assistive tech.
- Status is never carried by colour alone — every state in the kit pairs colour
  with an icon and text.
- The scan highlight is a 3px ring plus a background wash, not a colour shift.
- RTL: `I18nManager` mirroring, and directional icons (chevrons, send) mirror
about the viewBox centre. Symbolic icons deliberately do not.

## Candidate-bound launch observations (P08)

`@aivo/accessibility-evidence` exports `requiredLaunchCombos`,
`observationProblems`, `launchMatrixCoverage` and `produceLaunchLedger`.
They reuse the canonical AT roster, the five learner presentation profiles
(`standard`, `supported`, `low_verbal`, `non_verbal`, `pre_symbolic`) and all
six AAC input methods; `safe_unknown` is a fail-safe, not an approved profile.
They preserve the original 36 mandatory AT/surface cells and add explicit
desktop/web/phone/small-phone/tablet/AIVO Pad, LTR/RTL, onboarding, auth/PIN
recovery, switching, assessment, lesson/help, sensory/break/reward/Focus,
progress and parent/teacher/adult-approval coverage. No one standard-profile
lesson can stand in for this matrix. Unsupported public promises cannot be
removed by editing an observation subset; missing cells stay untested.

The environment registry describes device and OS **classes**, not an approved
version range. Current historical public evidence names Windows 11 with
Chrome 128/NVDA 2026.1 and Edge 128/JAWS 2026, iOS 19 Safari, Android 16
TalkBack, and iPadOS 19 switch scanning at old source
`3feaa4928fec75d38be25d75d99e91175a7c93a8`; these rows are NOT candidate
evidence. Accessibility QA/product must freeze the exact physical model,
geometry, OS build, browser, AT version and settings for every offered class
in an approved configuration manifest. Bind its bytes via
`configurationSha256`; do not interpret an OS-family regex as certification.
Any absent exact-device/version approval remains a release blocker.

Each observation includes the existing exact app version/SHA/signed build,
OS/device/browser/AT/version/journey/tester/date/result/issues/reference plus
environment/profile/direction/AAC method, frozen release `manifestSha256`,
configuration and evidence hashes, actual independent reviewer/review time,
and `execution` (`human_physical` for native, `human_desktop` for desktop/web).
Record `checks` for `focus_order`, `names_states`, `announcements`,
`target_reachability`, `rtl`, `contrast`, `error_recovery`, `offline_recovery`.
Every check must be actually passed; failures, partials, malformed or automated
observations cannot be hidden by another passing row. Axe/emulator/Linux
automation is supplemental and never human/physical qualification.

After real observations and human review exist, the authorized Actions producer
builds the canonical dependencies and package, then runs
`node packages/accessibility-evidence/scripts/produce-launch-matrix.mjs
<observations.json> <launch-ledger.json>`. Input has exact P01 `release`
(`gitSha`, `manifestSha256`, `images`, `opsImages`, `schemaJournals`), arrays
`observations`/`legacyRows`, actual GitHub `reviewer`/`reviewedAt` and a
substantive immutable `evidenceRef`. Run ID/attempt/path come from the real
Actions environment, never invented input. Exit 3 means incomplete coverage;
malformed/missing metadata cannot produce a qualifying block. The generated
`aivo.launch-ledger/v1` record retains all missing cells and human metadata.
P10/P01 must declare its workflow/path/numeric ID/ref/event/jobs/artifact and
verify latest-attempt provenance/bytes outside frozen candidate A. No producer
workflow has been dispatched or authorized by these instructions, and this
record alone is not P11 GO or P01 rollout permission.
