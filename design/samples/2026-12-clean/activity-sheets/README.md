# CX1-4 · Activity designs for individual access needs

Open [Aivo-Activity-Sheets.html](Aivo-Activity-Sheets.html) locally. It works on its own, without a build, sign-in or network connection. The [16-page review](Aivo-Activity-Review.pdf) shows 61 browser captures. The [variant matrix](activity-matrix.csv) has one link per row. Keep it next to the HTML when using relative links. The [Cloud Coach sheet](../cloud-coach/character-sheet.html#cvi) uses the SVG files in its own folder.

**Start with the learner.** Change the activity beside the official logo. Open **Preview** to change the enrolled grade, placement example, language or accommodations separately. Try **Two · 72 px**, **Six · phone**, **Sage · long passage**, **Audio and number keys** and **CVI · one focus**. The controls above the activity and the mapping below it belong to the reviewer. They stay in English. The learner sees no grade, profile label, placement reason, score or answer key in the activity.

## What the eight sheets demonstrate

The coast is a common setting so a reviewer can compare activity types without switching subjects. The same presentation rules apply to the [fourteen tutor examples](../adaptive-explore/README.md). SEL starts with optional check-in and reflection. Speech starts with a communication choice. A teacher can require guided instruction. Exploration remains the preferred practice path when the plan permits it.

| Review page | Activity | Existing carrier | Learner action and distinct result |
| --- | --- | --- | --- |
| 2 | [Choose](Aivo-Activity-Sheets.html?type=choose&grade=8&load=6) | mcq | Inspect an object. Try another before reviewing the choice. |
| 3 | [Guided](Aivo-Activity-Sheets.html?type=guided&grade=4&total=3) | guided | Follow one cue and compare two water levels. A visible description also names the change. |
| 4 | [Check-in](Aivo-Activity-Sheets.html?type=check-in&grade=1&total=2&load=2) | checkin | Choose a preferred setting or skip. No inference about emotion or ability. |
| 5 | [Reflect](Aivo-Activity-Sheets.html?type=reflect&grade=9&route=partner_assisted) | reflect | Select what helped, offer a personal response or skip. A partner waits for learner confirmation. |
| 6 | [Order](Aivo-Activity-Sheets.html?type=order&grade=7&route=switch) | order | Add or remove stops. The order survives paging. Undo restores the last sequence. |
| 7 | [Manipulate](Aivo-Activity-Sheets.html?type=manipulate&grade=5&route=eye_gaze) | manipulate | Move objects to a tray without dragging. Preview by gaze, select deliberately and change the collection. |
| 8 | [Draw](Aivo-Activity-Sheets.html?type=draw&grade=10&load=6) | ink | Draw a route or place points. Clear is reversible. The preview does not interpret handwriting. |
| 9 | [Speak](Aivo-Activity-Sheets.html?type=speak&grade=6&route=aac) | speak | Rehearse an invitation, point, type or use text AAC. A required spoken sample waits for an authorized input path. |

These are component examples. An alternative response is valid only when the approved task allows it. For example, choosing a phrase can express an invitation. It cannot establish articulation. Requiring a spoken response in this preview pauses the task because there is no audio capture.

## How to read a matrix row

The key is `activity/register/c{choiceLoad}/readingLoad/firstResponseMode`. For example, [order/g912/c2/short/switch](Aivo-Activity-Sheets.html?type=order&grade=11&load=2&reading=short&route=switch) gives an older learner a two-choice scan path, short directions and age-respectful artwork. Pick a stop, advance to the next pair and undo. The sequence stays available.

The 3,584 keys cover 8 activities × 4 registers × 4 choice loads × 4 reading loads × 7 primary response modes. Every cell has a mapping. The final columns describe independent adjustments that compose with a key. They avoid a level hierarchy or a separate drawing per permutation. `visible_now` describes the six-item English fixture at first paint. Zero means a required resource is unavailable. The full option list stays intact when paging. The review field opens that specific combination.

| Enrolled age or grade | Register | Register floor | At most on this sheet | Treatment |
| --- | --- | ---: | ---: | --- |
| Pre-K to grade 2 | prek2 | 72 px | 4 | Concrete objects, larger type, prominent listening and broad spacing |
| Grades 3–5 | g35 | 64 px | 6 | Concrete objects and short labels, compact teaching cue |
| Grades 6–8 | g68 | 48 px | 6 | More structured layout, reduced decoration |
| Grades 9–12 | g912 | 44 px | 6 | Smaller coach, restrained geometry and an older visual register |

The register follows age or enrolled grade. Use the approved placement for the particular subject, concept and skill. The preview lets the reviewer hold one fixed while changing the other. The access minimum is `max(register floor, learner minimum)`. Controls can be larger. This review retains the lead’s additional 64 px minimum for rendered learner controls, including when testing a lower access minimum for an older learner. The numeric input exercises values through 240 px. Never shrink a control to fit a row.

| Need | Behavior |
| --- | --- |
| Choice load | Group into 2, 3, 4 or 6 at most. Respect the register cap. Show one in CVI mode. Previous and More preserve selections. The supplied count can differ from the visible load. No unchosen item is silently removed. |
| None | Listen names the prompt and the choices in order, with a visible outline tracking each spoken choice. Use number keys for keyboard entry, including across pages. A selection plays back. Review can repeat it. This fixture needs English audio. |
| Symbols | The learner receives a waiting state with help. Expand **View design mapping** to see space for each symbol, label and access name. D3 is open. No symbol set is licensed by this prototype. The shore illustrations are lesson content. |
| Short or grade | Short directions reduce the wording. Grade uses placement text. Retain a required passage in full. The reading objective stays intact when the interface changes language. |
| Typing, touch or speech | Type and revise, use labelled tap targets, or rehearse and select a phrase. Where allowed, a new choice replaces the typed draft. Recording and speech recognition are absent. |
| Switch | Manual advance with Right or Down, activation with Space. Optional scan intervals are 3 or 5 seconds. Pause and resume with Escape outside a dialog or the on-screen control. The scanner stops behind dialogs and while the document is hidden. |
| Eye gaze | A pointer simulates a 1 or 2 second dwell, or an explicit activation previews the item. Selection and confirmation are separate. Dwell cannot submit. No camera access. |
| AAC or partner | Text AAC offers Yes, No and More time separately from the task response. A partner relays the learner’s choice, then presents it for the learner to change or confirm. |
| Pacing | No deadline or automatic progression. Extended mode states that time is unrestricted. Break keeps the local draft. No persistence across reloads. |
| Stimulation and CVI | Low stimulation removes decorative scenes or simplifies necessary artwork. No entrance animation. CVI isolates one option on a plain ground. The coach steps aside in CVI, two-choice, nonreading, symbol and independent views. CVI help replaces the task until the learner returns. |
| Captions and audio | Captions follow the active clip. Embedded audio is English only. Missing required audio pauses response. The prototype does not assume every nonreader can use sound. A plan requiring another representation needs an approved equivalent before use. |
| Confirmation and reach | Review precedes confirmation when requested, always for partner, gaze and independent checks. A reversible draft always precedes completion. Left or right reach brings the primary action toward that hand. RTL preserves logical reading order and isolates numbers. |
| Media | Loading, empty, offline, missing picture, missing sound and error are reviewable. Missing decorative art leaves the text choices available. Required pictures pause guided and drawing work. Try again demonstrates recovery with a local fixture. |

**Focus path.** Prompt playback → response field when present → visible options → previous or next group → explicit gaze selection when present → edit actions → skip where allowed → review → help, break and adult support → AAC phrases when present. Scanning follows enabled controls in document order. Dialog focus stays with the current decision. Change or Escape returns to the draft. Pressing a key, requesting help, listening and exploring are never mastery events.

## Generated content and safeguards

- The [passage audit](PASSAGE.md) measures 244 outputs from 61 Sage reading topics in grades 9–12. The longest body has 468 characters and 77 words. A separate synthetic stress case reaches 20 sentences of 280 characters each plus separators, 5,619 characters. Both reflow without an internal scroll trap. The independent layout uses another fictional passage, *The unwritten name*, from the same source file, lines 88–93. Neither fixture includes the generator’s answer fields.
- The register, presentation and renderer checks use `packages/learner-ui/src/presentation/safeUnknown.ts`, `packages/aivo-intelligence-contracts/src/learner-support.ts`, and `packages/lesson-shell/src/generated-activity.ts`. The current planner limited six requested options to four in all 42 such calls. The six-item layout tests resilience to supplied content. It changes no planner, template or scoring rule.
- Generated work needs an already validated objective, permitted carrier, projected stimulus, response binding and confirmed access plan. Use a supported equivalent with the same objective or hold for help. The preview demonstrates one primary mode at a time. Production must preserve the full ordered list of accepted modes. Keep an unknown profile highly supported until an adult confirms it. No identity, learner data or device permission is needed here.
- Keep exposure, exploration, participation, guided practice, supported practice, independent checks and confirmed responses distinct. This prototype sends no events. It never writes to the Virtual Brain. Independent reading uses a different stimulus, no teaching cue, a fresh draft and explicit confirmation. Required audio on that independent example pauses for an approved accessible form. The fixed example cannot certify production item freshness.
- The HTML embeds the unchanged full `apps/web/public/assets/aivo-logo-purple-sm.png`, Git blob `1c1c13199ebf8c9240888e23f54384d86eda5a62`. The PDF uses the same source. Inter and Arabic font notices are embedded. Hindi, Chinese, Japanese and Korean use locally installed fonts. The coastal scenes were drawn as SVG paths for these sheets. English playback uses locally synthesized FFmpeg Flite samples with the SLT voice. These are review recordings without learner voices.

## Reproduce the evidence

Run in this folder after the existing package build. Set `CHROMIUM_PATH` to the local Chromium binary if needed. The optional `AIVO_REPO_ROOT` points to a built checkout when testing a detached sample. Python checks need Playwright. No additional product dependency is required.

| Command | What is measured |
| --- | --- |
| `node verify-contract.mjs` | [14 grades, 42 age and content combinations, 98 target calculations and 168 plans](contract-results.json) |
| `node verify-passage.mjs` | [Source pool and generated maximum](passage-counts.json) checked against [the fixture](passage.json) |
| `python matrix.py` | [All 3,584 links and 7,168 rendered states](matrix-results.json), 12,544 grade mappings and 161,280 individual modifier checks. Use `--write` only to regenerate the CSV after intentional changes. |
| `python verify.py` | [Browser evidence](results.json) across 320 × 686, 390 × 844, 834 × 1112, 1112 × 834 and 1440 × 900. Includes layout, keyboard, audio, mixed direction, missing resources, forced colours and interactions. |
| `python review.py` | Rebuilds the PDF in a temporary folder and prints its location. Requires the adjacent Cloud Coach folder. |
| `CHROMIUM="$CHROMIUM_PATH" python ../cloud-coach/verify.py` | 208 checks of the character sheet and single-object interaction |

Browser checks cover the ten catalogue locales, Arabic, German, English, Spanish, French, Hindi, Japanese, Korean, Portuguese and Simplified Chinese. Language review by native speakers, real assistive devices, individual CVI fit, native mobile layouts and authorized service integration remain separate checks. The matrix measures design coverage. Production availability depends on the approved contracts, permissions and device evidence.
