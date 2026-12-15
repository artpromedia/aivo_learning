# Sources and precedence

The [published Studio](https://aivo-studio-design-review.iamofem1.chatgpt.site/) was captured from version 15, revision `14957665d541e25b8c341c872bed9d390ac7127e`. The full published tree of 316 files is under `../Prototype/`. HTML, styles, scripts, JSON, artwork, fonts and nested downloads remain byte-identical to the source. The official 1200 × 750 preview is included separately as Studio-home.jpg. Platform-specific hosting metadata is excluded.

Use the Studio home as the visual reference. For learner behavior follow the [master brief](../Prototype/gate3b/Aivo-Learner-Master-Brief.txt). Use the Gate 3 responsive frames for geometry and the Gate 3B examples for proposed subject, age and access variations. Treat historical approval questions as open until the product owner confirms their disposition. In a conflict with a live service, keep its access, content, assessment and safety rules and log a decision. Reviewers, example selectors and simulated role switches stay outside learner and adult builds.

## Embedded originals

| Original | Contents |
| --- | --- |
| [Gate 1](../Prototype/gate1/Aivo-Gate-1.zip) | Proposed schemas, response formats, support settings, asset briefs and decisions |
| [Gate 2](../Prototype/gate2/Aivo-Gate-2.zip) | Lesson, help, homework, text and slot examples |
| [Gate 3](../Prototype/gate3/Aivo-Gate-3.zip) | Design tokens, components, world comparisons, responsive dimensions and contracts |
| [Gate 3B](../Prototype/gate3b/Aivo-K12-review.zip) | Illustrative K–12 activities, register variants, placement notes and simulations |
| [Account access](../Prototype/access/Aivo-account-access.zip) | Account, recovery, learner PIN, school and invitation flows |
| [Adult Gate A](../Prototype/adult/Aivo-Adult-Gate-A.zip) | Proposed permissions, role principles and visual components |
| [Family Gate B](../Prototype/family/Gate-B-review.zip) | Parent journeys, Discovery and service dependencies |
| [Full adult design](../Prototype/circle/Aivo-adult-design.zip) | Four roles, eight cross-role journeys, responsive rules and service notes |

## Extracts for implementation

- Visual contains Gate 3 Design files. The clickable diagrams are in [redlines.html](../Prototype/gate3/redlines.html). Paths inside original notes refer to their original archive layout.
- Activities contains the Gate 3B Design files, register rules and the earlier Gate 3 band proposals. Proposed-schemas contains each template's embedded JSON schema extracted from the Gate 3B registry and named by ID and version. These are proposed model-input schemas. They may describe private targets. Never expose the raw records to learners.
- Adults and Access contain selected unmodified documents and tables from the corresponding archives. They refer to earlier repository snapshots. Reconcile each against the current branch before committing.
- The maps and build instructions under Integration were created for this handoff. They do not confer approval to extend the backend, publish a new release or activate flags.
- Check the rights and required attribution for fonts, art, speech and licensed symbols before shipping. An asset brief describes an illustration request. It does not supply the finished illustration.
