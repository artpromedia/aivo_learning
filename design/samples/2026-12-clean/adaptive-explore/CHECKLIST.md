# Adaptive exploration review checks

13 December 2026. Design sample only. Read the [scope and evidence rules](README.md) and [seven format mappings](FORMATS.md). See [the PDF](Aivo-Adaptive-Design.pdf) for actual browser captures. Pages 6 and 7 show the phone controls, check behavior, collapsed and expanded paths and the desktop comparison.

## Run again

From this directory use Python 3.10 or later with Playwright and its Chromium installation, plus Node with structuredClone. The reference run used Python 3.12.16, Playwright 1.62.0, Chromium 138.0.7204.0 and Node 24.24.0. Set CHROMIUM_PATH to an installed Chromium if needed. These tools are local verification prerequisites. The sample itself requires no installation. Browser checks load the local file offline.

```sh
python check.py
python check-tutors.py
python check-policy.py
python contrast.py
node check-contracts.mjs
node check-repository.mjs
python review.py
```

The repository check expects the existing package builds described in [FORMATS.md](FORMATS.md). The reference run used AIVO_REPO_ROOT pointing to a local build of the relevant packages. The source hashes for scene-spec, scene-client, scene-engine, types, generated-activity, generated-activity-contract, teaching/evidence, renderable-lesson-contract, workbench/domain-variant, tutor-tiles and the brand tutor catalogue matched the integration branch at `3e98f97b`. The other checks run without a package build. The review script prints a fresh PDF path in a temporary folder. Compare pages visually. PDF metadata and font rasterization can vary by browser.

| Command | Reference result | Failures |
| --- | --- | --- |
| [check.py](check.py) | [16 logo views, 8,520 layouts, 3,136 interaction states, 84 presentation mappings, seven activity samples, eight forced-color smoke views, 18 path cases and 184 phone control measurements](results.json) | 0. No off-page requests or page errors. |
| [check-tutors.py](check-tutors.py) | [14 internal identities, 16 subject-only labels and routes, 64 practice interactions, 5,376 grade and access combinations, 64 switch paths, 64 older-learner hints, 16 distinct cause tiles, 175 decoded clips and 15 speech examples](tutors.json) | 0 |
| [check-policy.py](check-policy.py) | [1,380 structured practice cases, 40 check cases, 284 held cases, nine visible phone controls](policy.json) | 0 |
| [contrast.py](contrast.py) | [2,556 views, 56 distinct pairs, 18 px minimum text, 6.39 to 1 minimum contrast](contrast.json) | 0 |
| [check-contracts.mjs](check-contracts.mjs) | [Seven matched samples, 299 expected rejections, one changed scene, 280 generated-activity checks and two groups of seven rejected inputs](contracts.json) | 0 |
| [check-repository.mjs](check-repository.mjs) | [16 verified routes, 672 planner configurations, seven rebuilt projections, 24 scene configurations, two fictional activity plans and 16 parsed steps](repository.json) | 0 |
| [review.py](review.py) | 24 PDF pages inspected with 84 browser captures, including 390 × 844, 834 × 1112, 1112 × 834 and 1440 × 900 | 0 |

**D12 names.** The previous version at `fa633eb8` passed the earlier roster check. It failed the revised subject-only check on the first selector. The new test still verifies all 14 internal identities and 16 routes. It now compares the subject selectors to the expected subject labels and checks rendered headings, accessible labels, presets and visible text for persona names. The same names are excluded from the review PDF captions.

**Earlier header baseline.** On the unchanged HTML from `0aff23d3`, the new header check failed with “official learner header image required” and the tutor check failed with “Missing 14-tutor roster”. Substituting text or changing the PNG bytes in memory also failed the finished header check. The official source is [aivo-logo-purple-sm.png](../../../../apps/web/public/assets/aivo-logo-purple-sm.png), 640 × 258, Git blob `1c1c13199ebf8c9240888e23f54384d86eda5a62`. The browser checks compare the pinned blob and the file itself in a checkout. The PDF generator pins the same bytes, and each of 24 rendered PDF pages contains the 640 × 258 logo image.

**Original baseline.** The integration base `6b14a94b` lacked this directory. Running the six scripts against that absence failed all six for missing inputs. For a behavioral comparison, the original owner-supplied HTML (SHA-256 `4f6e33cafbf59d1254a0492a23044d06d6d78be5547979979470d19e36bc5b83`) passed the original layout and interaction matrices. Two new regressions failed on that file. The path test reported a missing phone toggle and the policy test reported a missing structured practice control. The original contrast audit deferred 336 chart observations over artwork. Solid chart surfaces make those pairs measurable in this revision.

The reviewed HTML has SHA-256 `39d52f3de368a583462761a5703b70e8b382530b2531b45a1433003dff7ea09f`. The four original matrix widths each cover 71 tasks (64 activities and seven data examples), four representative grades and six modes. The 320 and 640 px stress widths each cover two grades and six modes with larger text and extra supports. Interaction states are 448 scripted observations at each of seven widths. These counts describe repeated browser configurations, not unique lessons, learners or end-to-end journeys.

The separate roster pass covers 64 activities × 14 grades × six access settings. This includes 896 held views in cause-and-effect mode. One tile per subject replaces the academic objective in those views. The other 4,480 renders retain the chosen activity. Automated switch traversal verifies that each activity control is reachable. It cannot establish device usability. All 24 Help, Break and Get my adult targets on the eight priority opening views fit the 390 × 844 grade 3 standard viewport.

## Acceptance notes

- **Phone path and help.** The step appears immediately at 390 × 844. The path button reveals Get Ready, Learn, Try Together, Practice, Show What You Know and Reflect. Enter closes it. All six appear on both tablet orientations. The regular counting scene starts at 216 px and occupies about 321 px vertically in the phone sample. The support row ends at 813 px. The standard counting view, structured story and independent weather check each fit all three support buttons without scrolling. Larger settings and opening the path can extend the page. The 184 measurements include repeated modal and footer controls across the six modes. Minimum width and height were both 64 CSS px. The 34 px finding concerns the existing product host and remains open.
- **Access.** The adult selectors and action buttons use at least 44 px targets. Learner buttons start at 64 px, increase to 72 px for early or short-direction settings, 88 px for pointing and 96 px for the cause-and-effect view. Quiet scenes, high contrast, larger text and Atkinson Hyperlegible can be selected separately. Icons have labels. Check marks, explicit button labels, line styles, shapes and visible text distinguish state. No action requires hover. The contrast check verifies no animation on entry. Forced colors use visible borders. The smoke check confirms rendering only.
- **Keyboard.** Within the learner region, Tab moves through the collapsed phone path, Listen, activity controls in reading order, response choices, any alternate slider buttons, Hint or Use this answer, optional communication choices and Help, Break and Get my adult. Standard arrow keys adjust sliders. Enter or Space activates a focused button outside switch scanning. Dialogs use native modal focus. Escape dismisses a dialog.
- **Switch.** Scanning starts with Listen in ordinary practice, proceeds through action buttons, optional input alternatives, communication and support, then the scan control and phone path. Space activates, Escape pauses or resumes. The cause-and-effect tile comes first when the activity is on hold. The slider has separate adjustment buttons while scanning. A focused text field pauses scanning. Hardware switches, text entry with an external keyboard, eye gaze, assistive speech and screen readers still need device testing.
- **Data and evidence.** Adult controls simulate the plan. The two check tasks use an explicit fixture role. A detached mark task without that context is refused. Drafts, hints, exposure, adult requests, pauses and exploratory taps cannot create a result. A deliberate confirmation is local and reversible. The data tests reject unsupported and private fields. They do not certify upstream content or live generation.
- **Scope.** English interface with Spanish practice phrases. No right-to-left Home, math keypad, native host or unrelated surface was modified or re-certified here. No third-party AAC set is included. D11 is recorded. D3 and D7 remain separate decisions. The synthesized clips have not had a specialist pronunciation review. No learner data, real names or customer claims are required.

## Contrast

The computed foreground and background pairs below cover visible learner text and current-color symbols in the sampled states. For translucent panels, the checker takes the worst contrast across the full black-to-white backdrop range. It does not evaluate every decorative drawing or native forced-color palette. Values are rounded after checking.

| Foreground | Background | Ratio |
| --- | --- | --- |
| `#14101d` | `#ffffff` | 18.72:1 |
| `#1c1734` | `#ffe7ad` | 14.15:1 |
| `#1c1734` | `#ffffff` | 17.19:1 |
| `#211932` | `#f9f8fe` | 15.91:1 |
| `#211932` | `#ffffff` | 16.80:1 |
| `#28233f` | `#efeaff` | 12.75:1 |
| `#28233f` | `#f3f1fc` | 13.40:1 |
| `#28233f` | `#ffffff` | 14.97:1 |
| `#292440` | `#f4f0fc` | 13.17:1 |
| `#322650` | `#ffffff` | 13.74:1 |
| `#342b50` | `#ffffff` | 13.06:1 |
| `#352758` | `#ffffff` | 13.27:1 |
| `#372450` | `#eadfff` | 10.78:1 |
| `#3e202d` | `#ffcc9f` | 9.93:1 |
| `#3f365c` | `#ffffff` | 11.09:1 |
| `#442191` | `#ebe6ff` | 9.24:1 |
| `#442294` | `#ffffff` | 11.04:1 |
| `#492083` | `#f0eaff` | 9.86:1 |
| `#492083` | `#ffffff` | 11.55:1 |
| `#492393` | `#eeeaff` | 9.18:1 |
| `#49308f` | `#ffffff` | 9.99:1 |
| `#4c2595` | `#eee8ff` | 8.79:1 |
| `#4c308f` | `#ffffff` | 9.87:1 |
| `#514b64` | `#f9f8fe` | 7.83:1 |
| `#514b64` | `#ffffff` | 8.27:1 |
| `#5225a8` | `#f2edff` | 8.38:1 |
| `#532292` | `#ffffff` | 10.44:1 |
| `#5425a9` | `#ffffff` | 9.48:1 |
| `#55486b` | `#f0eaff` | 7.09:1 |
| `#573192` | `#f1ecff` | 8.05:1 |
| `#5825af` | `#ffffff` | 9.14:1 |
| `#5830a7` | `#eee8ff` | 7.36:1 |
| `#583193` | `#ffffff` | 9.23:1 |
| `#6031b5` | `#f4f0fc` | 7.19:1 |
| `#6331c8` | `#f0eaff` | 6.39:1 |
| `#6331c8` | `#ffffff` | 7.49:1 |
| `#a5f4e8` | `#0c203e` | 12.93:1 |
| `#b6f9f5` | `#102340` | 13.36:1 |
| `#ffe5a8` | `#141734@0.95` | 12.46:1 |
| `#ffe5a8` | `#171732` | 14.13:1 |
| `#fff9fb` | `#2d233e` | 14.21:1 |
| `#ffffff` | `#0c203e` | 16.26:1 |
| `#ffffff` | `#102340` | 15.71:1 |
| `#ffffff` | `#141734@0.95` | 15.37:1 |
| `#ffffff` | `#171732` | 17.43:1 |
| `#ffffff` | `#171837` | 17.18:1 |
| `#ffffff` | `#171938` | 17.04:1 |
| `#ffffff` | `#18233f` | 15.54:1 |
| `#ffffff` | `#182445` | 15.25:1 |
| `#ffffff` | `#1d2045` | 15.62:1 |
| `#ffffff` | `#201d3d` | 16.10:1 |
| `#ffffff` | `#261b43` | 15.91:1 |
| `#ffffff` | `#262541` | 14.75:1 |
| `#ffffff` | `#352b50` | 13.02:1 |
| `#ffffff` | `#492083` | 11.55:1 |
| `#ffffff` | `#6331c8` | 7.49:1 |

### Selected focus and non-text boundaries

| Use | Foreground | Background | Ratio |
| --- | --- | --- | --- |
| Focus | `#1649AD` | White and page | 8.11:1 and 7.68:1 |
| Card edge | `#827891` | White and page | 4.16:1 and 3.94:1 |
| Answer control | `#807492` | White | 4.35:1 |
| Listen outline | `#8068AA` | `#F0EAFF` | 4.00:1 |
| Current step | `#78639F` | `#F2EDFF` | 4.49:1 |
| Confirmation at rest | `#796C91` | `#F0EAFF` | 4.10:1 |
| Graph axes | `#DBD9EF` | `#171837` | 12.42:1 |
| Graph series | `#71F2D8` and `#FFE1A5` | `#171837` | 12.60:1 and 13.55:1 |
