# Account access redlines

These are design dimensions in CSS pixels for the unscaled content frame. They come from `access/access.css`, `adult/base.css` and the markup in `access/app.js`. Exclude the design review bar and its sample controls. Heights grow with the content, language and user font setting. A scrollbar can narrow the usable width. The calculations below assume a 16 px root font, no scrollbar and a viewport taller than 710 px.

## Adult layout by viewport

| Detail | Narrow phone 320 | Phone 390 | Tablet portrait 820 | Tablet landscape 1024 | Desktop 1280 |
| --- | --- | --- | --- | --- | --- |
| Header padding, block × inline | 10 × 8 | 12 × 16 | 15 × 45.1 | 15 × 56.32 | 15 × 70.4 |
| Logo width | 82 | 93 | 116 | 116 | 116 |
| Language control | 111 max | 135 max | Intrinsic | Intrinsic | Intrinsic |
| Help | Named icon | Named icon | Icon and text | Icon and text | Icon and text |
| Main padding, block × inline | 12 × 8 | 22 × 14 | 32 × 20 | 32 × 20 | 32 × 20 |
| Regular card width | 304 | 362 | 482 | 482 | 482 |
| Consent card width | 304 | 362 | 540 | 540 | 540 |
| Card padding, top / sides / bottom | 16 / 13 / 16 | 20 / 18 / 20 | 30 / 36 / 26 | 30 / 36 / 26 | 30 / 36 / 26 |
| Regular card inner width | 276 | 324 | 408 | 408 | 408 |
| Card gap / form gap | 17 / 14 | 17 / 14 | 20 / 16 | 20 / 16 | 20 / 16 |
| Heading size | 26.88 | 26.88 | 30.4 | 30.4 | 30.4 |
| Icon tile | 56 × 56 | 56 × 56 | 66 × 66 | 66 × 66 | 66 × 66 |
| Legal links, row / column gap | 4 / 16 | 4 / 16 | 8 / 28 | 8 / 28 | 8 / 28 |

- The page uses three rows. The main task centers in the available middle row. Keep natural vertical scrolling for longer text, additional keyboard space and zoom. Never crop the consent controls or footer.
- Up to 355 px, use the smallest header and code spacing. From 356 to 425 px, use a compact card with 18 px side padding. At 426 to 600 px, use 23 px on all four sides. The heading and field stack remain centered within the card.
- Above 600 px, header inline padding is 5.5% of the viewport, bounded by 20 and 90 px. The regular card caps at 482 px and the wide consent card at 540 px. Center both in the main region. No second column opens at desktop width.
- For heights of 710 px or less and widths above 600 px, header block padding drops to 10 px. Main padding becomes 18 px, card padding 22 × 30 px, card gap 14 px and footer block padding 4 px. The regular card has 420 px of usable width at its cap.
- Cold launch uses a single centered column on #FBFAFE with 24 px page padding, an 85 px emblem, a 22 px gap and 1.22 rem status text. Slow copy represents the 1.5 second launch state. Keep native readiness and recovery timing authoritative.

## Reused values and access-only treatments

| Part | Specification |
| --- | --- |
| Type | Nunito, 16 px, weight 600, line height 1.45. Headings use weight 850. Access title line height 1.16, tracking −0.035 em. Body copy in the card uses 1 rem and 1.47 line height. |
| Surfaces | Adult page #F9F8FE, white panel, #E4E0EC divider, #28233F text, #5D5671 secondary text. Accent #6331C8, tint #F5F3FF, positive text #076748. |
| Card | 1 px border and 20 px radius. Two shadow layers at 0 3px 0 #31215409 and 0 6px 16px #32215408. The access card reuses adult tokens. These local treatments do not change the learner system. |
| Field | 54 px minimum height, 14 px radius, 12 × 14 px padding, 1.04 rem text. Leave 7 px between label and control. A leading icon sits 15 px from the start, with 46 px input clearance. The password toggle sits 6 px from the end with 60 px clearance. |
| Code | One text input, numeric input mode, six digits and one-time-code autofill. Center tabular numerals at 1.5 rem, weight 770, tracking 0.42 em or 0.24 em at ≤355 px. Keep paste available. Backup and invitation codes use their own allowed formats. |
| Actions | Adults have a 44 px minimum target. Primary and method buttons fill the card and have a 53 px minimum height. Account choices have a 68 px minimum. When both invitation actions exist, give them equal size, contrast and prominence. |
| Notices | 14 px radius and padding, 10 px gap. Input error border 2 px #926317. Error text #624206 on #FFF9E9. Status text #12533E on #EFFAF5. Pair each color with text and an icon. |
| Focus and overlays | 4 px #1649AD outline with a 3 px offset and a white separation ring. Help dialog has 24 px padding and radius, a maximum width of 540 px or 95 vw and maximum height 92 dvh. Keep keyboard focus inside the open dialog and return it to the trigger on close. |
| Confirmation | Each consent label has 13 px padding, 12 px gap, 14 px radius and a 20 px checkbox. The full label is a target. Keep terms and privacy links individually operable. |
| Direction | Arabic mirrors layout, direction arrows and field adornments. Its title uses 1.45 line height and normal tracking. Keep email, telephone and verification values in their natural left-to-right order with directional isolation. Allow mixed-script names and translated labels to wrap. |

## Additional module dimensions

| Pattern | Dimensions and behavior |
| --- | --- |
| School sign-in | In `school.css`, the role group uses a 145 px minimum column, shrinking to available width if narrower. Adjacent columns have an 8 px gap. Each label is at least 48 px high with 10 px padding and a 19 px radio control. A focused label has a 3 px outline and 2 px offset. The learner launch button is at least 64 px tall. |
| Invitation | In `invite.css`, the 14 px summary radius encloses 3 × 16 px padding. Rows have 11 px vertical padding, wrap with 3 × 12 px gaps and separate with 1 px dividers. Paired actions use equal columns, a 12 px gap and 8 px inline padding. They stack at widths of 375 px or less. |
| Recovery | In `recover.css`, options use a 10 px gap. Each row is at least 60 px high with 13 × 15 px padding, a 14 px radius and 12 px between the 22 px icon, flexible text and 18 px arrow. Primary buttons have a 54 px minimum. The phone picker has a 108 px minimum country column and 12 px gap. It stacks at 410 px and below. |
| Learner shell | In `kid.css`, the panel has an 850 px maximum width. Inline padding scales from 16 to 44 px at 4 vw. At 580 px or below, use 12 px. At 360 px or below, use 8 px. Main card padding scales from 18 to 34 px at 3.2 vw, then drops to 14 and 10 px at those phone breakpoints. |
| Learner keypad | The PIN field and three-column keypad share a 406 px maximum width. Key gaps are 9 px or 7 px at 580 px and below. Keys have 16 px corners, 8 px padding and 1.58 rem tabular digits. Keep buttons at least 64 × 64 px. The four-column communication board becomes two columns on phones. |
| Learner presentation | Profile buttons use two columns with 16 px gaps or 8 px on phones. Teen profiles use initials and stack on phones. Teen headings use 1.65 rem Nunito. Calm mode removes the card shadow and tutor art. Reduced motion disables transitions, animation and smooth scrolling. |

## Approved web PIN recovery

The learner selects “I forgot my PIN” and hands the device to a guardian. Keep the reset intent through adult sign-in. Verify permission for that learner before revealing the reset form. A verified guardian goes directly to PIN reset. Use an opaque, single-use return reference. On web, the adult enters four to six digits twice. A mismatch clears both entries and leaves the old PIN in place. Native reset uses one entry. An unrelated account sees no learner details. After saving, return to learner entry. Clear the temporary reset context after cancellation or completion. This change is approved for the design. Production implementation awaits Gate 2 sign-off.

## Learner and native acceptance checks

Treat the following as design requirements pending device verification. The adult panel measurements above apply only to adult tasks.

- Learner entry uses an isolated stage with a minimum 64 × 64 px interaction target on phone, tablet and desktop. Retain reachable back, adult help, correction and completion controls. One through nine, zero and correction controls must fit without horizontal scrolling at 320 px. Use the approved early, middle and teen presentation without displaying a content level.
- Verify the masked PIN, feedback, hidden and visible states where available, keyboard focus and the scan order with a physical switch. Keep the existing fixed or variable submission rule for the current client. A wrong attempt must leave the user able to try again or get adult help as permitted.
- In a native build, respect the actual top and bottom safe areas and software keyboard. Keep the focused field and next action reachable with large text, RTL, split-screen and landscape. Native input hints use iOS oneTimeCode and Android sms-otp where supported. Verify password manager, provider return, device passkey, deep-link resumption and guardian handoff on physical devices.
- Check each length and state independently at 200% zoom. Include narrow localized text, consent links, resend wording, role and organization names, invitation disclosure and session lists. The examples and dimensions above are not a screen-reader or native-device certification.
