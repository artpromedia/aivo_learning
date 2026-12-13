# Aivo Learning · Gate 3 design handoff

## How to read the files

The approved Studio determines the visual system. The working reference for the learner frame is the shared Studio stylesheet, followed by the shared scene styles and the responsive app, activity and surface rules. Reviewer menus sit outside that frame.

- Open **redlines.html** in a browser. It contains eight dimensioned diagrams, one Home and one lesson view at each of four widths. It works offline without a server.
- **redlines.json** records the formulas, frame assumptions and dimensions. The web example uses 1440 × 960 px to illustrate both maximum widths. Web remains fluid. The tablet and phone sizes are the maximum review frames. Browser bars, scrollbars and available height can reduce the visible area.
- **design-tokens.json** gives shared values, register overrides, tutor colors and separate access settings. Use the dark action color for white text. The bright brand color identifies a tutor.
- **components.json** defines the proposed inputs, states and behavior of the shared components. It also indexes the activity schemas and their accessible equivalents. **components.csv** is a compact worksheet for the shared components.
- **contrast.csv** records calculated action-color contrast against white and each tutor’s tint. It checks only those solid color pairs. Real scenes still require contrast, text reflow, focus, touch and assistive technology checks.

## What carries forward

| Existing Studio element | Need outside the original lesson | Shared rule |
| --- | --- | --- |
| Header and tutor identity | A learner must find work before opening a lesson. | Use Home, Plan, Tutors and My work with pictures and words. Withdraw that navigation inside Studio. Keep the logo, sound, settings and adult entry. |
| Tutor and speech bubble | Voices, communication languages and text lengths differ. | Keep live captions, replay and device speech. Highlight only reported word boundaries. The Talk board has its own language and speech output. |
| Activity stage | A check, assignment, investigation or longer project needs a different interaction. | Bind a registered template to a safe data projection. An origin label can identify teacher work. A short scene can omit the beat path. Never add quiz counters. |
| Next up and picture path | A single tutor can have several tasks. | The same picture path represents available activities and the same status words mark progress. A paused task uses the saved-work card. |
| Completion picture | Learners may save words, a drawing, a composition or a route. | Keep a record of the learner’s own actions. Build the shelf preview and download from that work. Recognition includes attempts and effort. |
| Settings dialog | A learner may need more symbols or fewer choices without losing difficulty. | Keep the centered dialog. Add a preview of each independent support. Show all objects across pages. Preserve the underlying task. |
| Break and stuck actions | A learner may need to communicate or find an adult in any state. | Keep Break and Stuck in the footer, with Calm, Get my adult and Talk board in the support row. Keep those routes available in dialogs. |
| Status panel | A service can be preparing, unavailable, offline or uncertain. | State what happened. Offer a safe next action. Never claim an adult received a request before acknowledgment. |
| Tutor scoring | Feelings, speech, physical movement and art need different feedback. | Keep support level separate from performance. Use Tried for gentle tutors. Record reflection for Muse. |

The additions include the PIN keypad and masked positions, editable Homework transcript, drawing and grid pad, communication board, switch focus, input paging, learner support preview, task origin, adult delivery state and hand-back. They use the shared target sizes, type, surface colors, cards and state cues.

### Resolving the layout rules

The original Studio reference documents its first rendering. The Gate 2 shell added a separate support row. The active identity row therefore starts at 82 px on wide screens and 74 px on small screens. The stage takes 340 px minimum on wide screens and grows with its content on stacked layouts. The applied stage padding is clamp(17px, 2.4cqi, 32px), then 16 px vertically and 10 px horizontally at 720 px or below. The original shell used a larger stage minimum.

Between 661 and 720 px the compact identity rule hid the tutor name before the promise row appeared. The shared header now shows that row through 720 px. The display rules preserve six short labels on narrow screens and use two lines of three beats at the smallest widths. Progress dots are informational. Every operable target still needs at least 64 × 64 px.

## Planner and feedback contract

A complete lesson uses the existing eight server slots. The tutor, target skill, grade, register, support preferences and interest guide the plan. The model fills the fields permitted by the chosen schema. It cannot supply layout or a new template. The learner sees six beats.

| Slot | Purpose | Visible beat | Contract |
| --- | --- | --- | --- |
| s1 | Welcome | Start | Explore the scene. No response required. |
| s2 | Warm-up | Start | Use the selected template. A prediction may begin the investigation. |
| s3 | Teach | Watch | Observe the method. Allow replay. |
| s4 | Guided practice | Together | Act with help available. |
| s5 | Core practice | My turn | Use the skill in the scene. |
| s6 | Challenge practice | Extra | Extend the same skill. |
| s7 | Independent check | Show | Use a fresh keyed action aligned to the skill. Record help separately. |
| s8 | Reflection | Show | Mark or describe work. Accept a pass. Keep reflection unscored. |

**At most two of the eight slots may be selection-type.** All other responses must involve doing. Welcome and Teach are structural presentations. A pick followed by a placement counts as one placement. Recheck the cap after every substitution, including completed activities. A change in communication, input method or visible choice count cannot change the skill, complexity, available objects or judgment.

1. Bind the versioned activity from the closed registry. Validate tutor, grade band, slot, register, content limits and catalogue references. Resolve world bindings by interest and register, and subject bindings by register. Keep instructional geometry stable.
2. Validate the answer against the content on the server. Store the private fields there. Project only learner-safe data. A client sends actions and support used. The server returns the outcome. Never treat local readiness as proof of correctness.
3. Protect speech, drawing, explanations, art and personal disclosure from scoring. A keyed technique action can be separate from open work. For Echo, Harmony and Vigor display Tried. For Muse the example uses an observable ordering action in s7. It carries no mastery credit in the design. Confirm that the existing scorer can preserve this distinction before any implementation. Stop if a scoring or mastery change would be required.
4. Ask for help in four stages. Wait without a timer, offer a visual cue, demonstrate a partial method, then a full method on a parallel example. Preserve the learner’s attempt. Describe the observed action first. Only explain why it worked when the service verifies that claim. Keep independent, prompted and modelled evidence separate from a score.
5. On delay or failed validation, use a checked reserve for the same skill, grade and access needs. Keep earlier reserve formats readable. If no suitable reserve exists, offer another available activity. Do not invent a completion. Returning to a model or removing repetition must preserve a fresh check and reflection.
6. Short checks and practice scenes reuse the same stage with a scoped sequence. These shorter activities use only the scenes needed for their purpose. The full lesson planner retains the eight-slot contract. Homework routes the confirmed problem to a subject tutor. Its model uses a related example and never supplies the learner’s final answer.

## Prototype boundaries

The examples use stored content, local work and simulated scenarios. A demo PIN demonstrates entry. It cannot authenticate a real learner or verify an adult. An adult alert state illustrates a service response. No real notification is sent. The photo example has a prepared transcription. A personal image needs typed or device-dictated words. The seven-day return illustrates recovery without establishing a durable storage guarantee.

The catalogue describes shared art bindings. The review uses reusable illustrations, diagrams and variations of the original tutor artwork. A catalogue entry does not establish that a separate finished illustration exists. Mulberry symbol frames identify where licensed symbols belong. Only a symbol set with appropriate rights may fill those slots.

The language lab demonstrates available text lengths, reading targets and right-to-left layout with sample copy. It does not establish that every production locale has been translated, reviewed, synthesized or tested. Device voices, speech boundaries, physical switches, gaze hardware, safe areas, screen readers and WCAG 2.2 AA conformance require independent checks.

This package documents a prototype only. Production code, backend changes, permissions, scoring, flags and releases require the later approval process.
