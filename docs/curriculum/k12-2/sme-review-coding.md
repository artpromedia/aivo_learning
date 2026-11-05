# SME review sheet — coding, grades K-8 (K12-2 Wave 2)

**Everything on this sheet is DRAFT.** Provenance: `ai_drafted`. Reviewer:
`null`. An independent adversarial pass and its fixes are recorded below.
Human SME approval remains pending. No attestation is added.

Source: `packages/skill-graphs/data/k12-universe/coding.json`. Work order:
`docs/curriculum/k12-2/manifest-coding.json`. I followed
`docs/curriculum/k12-2/CONVENTIONS.md` and kept all existing semantic fields and
graph metadata unchanged from the supplied `b8dede46` base.

## Scope and accounting

The slice contains **62 universe entries**. I authored **50 new draft
skills** in `k12w2-coding-k-8` and added annotation-only completions to
**17 existing skills**. The new count includes 4 full replacements for
code/content mismatches and 5 explicit scope remainders. All 62 entry IDs
have an authored mapping; no in-scope entry is marked uncoverable. This is the
skill layer only. No assessment items or lessons are claimed complete.

The universe pins CSTA bands to grades K, 3, 6. Every row carries
`band_scope_sequence_pending`; a pinned grade is not a claim that every learner
should master the whole band at that grade. New skills retain the universe grade.
Existing grades remain unchanged and are identified by `existing_grade_placement`
where they differ. The table's grade column is **universe grade / skill grade**.
PreK entries are outside this slice and were not authored.

## Scope decisions

Exact code agreement is a work order, not a certification that the existing
wording teaches the entry. I left mismatched existing skills untouched and used
a descriptive suffix on each replacement ID. I did not invent a standard code.
For partial matches, both the existing skill and the remainder reference the same
entry; their evidence stays within the separate teaching scopes described below.

| entry code | draft skill | decision and reason |
|---|---|---|
| `1A-CS-01` | `csta.1A-CS-01.software` | The existing csta.1A.CS.1 only names computing devices. It does not teach choosing or operating software or accommodating user preferences; it remains untouched. |
| `1A-IC-18` | `csta.1A-IC-18.privacy` | Existing csta.1A.IC.18 discusses benefits of computers, not login privacy or signing out. It remains untouched. |
| `2-AP-13` | `csta.2-AP-13.decomposition` | Existing csta.2-AP-13 stores values in variables and lists. It does not teach problem decomposition and remains untouched. |
| `2-AP-16` | `csta.2-AP-16.reuse` | Existing csta.2-AP-16 teaches writing procedures. It does not cover incorporating existing code, media, or libraries with attribution and remains untouched. |
| `1A-AP-08` | `csta.1A-AP-08.follow` | Existing csta.1A.AP.8 teaches arranging instructions; this remainder teaches executing an already specified routine. Both reference the same entry. |
| `1A-DA-05` | `csta.1A-DA-05.file-actions` | Existing csta.depth.1.DA.05 covers saving, finding, changing, and naming stored data. Copying and deleting are isolated here; only practice files are used. |
| `1B-AP-08` | `csta.1B-AP-08.revision` | Existing csta.depth.3.AP.08 compares algorithms and selects one; this remainder adds the refinement required by the entry. |
| `1B-DA-06` | `csta.1B-DA-06.claim` | Existing csta.1B-DA-06 organizes data and creates charts or answers a question. This remainder explicitly connects a displayed relationship to a supported claim. |
| `2-AP-17` | `csta.2-AP-17.repair` | Existing csta.2-AP-17 describes systematic edge-case testing and finding bugs. This remainder covers program refinement and rechecking after a repair. |

## Progression and access

Prerequisites are local to each graph. Later new skills use earlier skills from
the same expansion graph where those are honest antecedents. An empty list is a
deliberate start, with the reason stated in the source and below; it never claims
that prior learning in another graph is unnecessary.

| skill | entry-point reason |
|---|---|
| `csta.1A-CS-02` | Foundational K hardware strand: supported object matching and selection are assumed, with no earlier coding skill required. |
| `csta.1A-AP-08.follow` | Graph-local entry: ordering instructions is taught by csta.1A.AP.8 in csta-coding-k2, which this graph cannot reference. |
| `csta.1A-DA-05.file-actions` | Graph-local entry: saving and finding files are taught by csta.depth.1.DA.05 in coding-k12-depth, outside this graph. |
| `csta.1A.AP.8` | Deliberate foundational K sequencing entry point in this existing graph. |
| `csta.depth.1.AP.11` | Graph-local entry: basic sequencing is taught by csta.1A.AP.8 in csta-coding-k2, outside coding-k12-depth. |
| `csta.depth.2.AP.13` | Graph-local entry: making a simple program is taught by csta.1A.AP.10 in csta-coding-k2, outside coding-k12-depth. |
| `csta.depth.1.DA.05` | Graph-local entry: choosing and operating a practice application is taught by csta.1A-CS-01.software in the separate K-8 expansion graph. |
| `csta.1B-AP-10` | Graph-local entry: basic ordered and repeated programming is taught by csta.1A.AP.10 in csta-coding-k2, outside this existing graph. |
| `csta.1B-DA-06` | Graph-local entry: introductory data displays are taught by csta.1A-DA-06 in the separate K-8 expansion graph. |
| `csta.2-IC-20` | Graph-local entry: computing-related changes in community activities are taught by csta.1B-IC-18 in the separate K-8 expansion graph. |

K–2 evidence accepts pointing, matching, tangible cards, switches, signs, or AAC.
Communication-shaped work in later grades allows annotated diagrams, structured
text, demonstrations, or AAC as appropriate to the task. Existing descriptions
that use speaking-oriented verbs remain unchanged; `attested_modality_wording`
flags the cases where the evidence makes an alternative explicit. Program
operation counts and network-model observations assess the computation, not the
learner's speed. Collaboration checkpoints can be adjusted for access needs.

All files, accounts, credentials, incidents, and network-security exercises in
the evidence are fictional, teacher-prepared, or appropriately authorized. Toy
ciphers demonstrate a concept and are explicitly not recommended for protecting
real information. No live publication or contact with outside contributors is
required by the skill wording.

## Existing skills completed

| skill | universe entry | code | grade | sub-domain | prerequisites | evidence statements | flags |
|---|---|---|---|---|---|---|---|
| `csta.1A.AP.8` | `u.coding.csta.1a-ap-08` | `1A-AP-08` | K / K | algorithms-programming | (none; deliberate entry point) | 1. From mixed picture cards for a familiar routine, arranges a workable order and indicates the first and last actions by pointing, signing, or AAC. | band_scope_sequence_pending, scope_conflict |
| `csta.1A.AP.10` | `u.coding.csta.1a-ap-10` | `1A-AP-10` | K / K | algorithms-programming | `csta.1A.AP.8` | 1. Assembles a short block or tangible-card program with an ordered action sequence and a repeat block to achieve a shown goal.; 2. Runs or acts out the program and points to the repeated group and the result it produces, accepting switch input, signs, or AAC. | band_scope_sequence_pending |
| `csta.1A.AP.14` | `u.coding.csta.1a-ap-14` | `1A-AP-14` | K / K | algorithms-programming | `csta.1A.AP.10` | 1. Traces a short supplied sequence or repeat-block program with a pointer or tokens and marks the first result that differs from the goal picture.; 2. Changes the responsible order, action, or repeat count and reruns the small program to show the corrected outcome without a time limit. | band_scope_sequence_pending |
| `csta.depth.1.AP.11` | `u.coding.csta.1a-ap-11` | `1A-AP-11` | K / 1 | algorithms-programming | (none; deliberate entry point) | 1. Breaks a familiar task into action cards that each describe one doable step and arranges the cards in an unambiguous order.; 2. Uses props, pointing, signs, or AAC to identify a step that is too vague and replace it with a more precise instruction. | band_scope_sequence_pending, graph_local_entry_point, existing_grade_placement |
| `csta.depth.1.AP.12` | `u.coding.csta.1a-ap-12` | `1A-AP-12` | K / 1 | algorithms-programming | `csta.depth.1.AP.11` | 1. Before building, makes a picture or symbol plan showing the program goal and its ordered actions.; 2. Chooses or draws the expected result and marks how that result will show whether the planned program worked, using AAC or other preferred communication. | band_scope_sequence_pending, existing_grade_placement |
| `csta.depth.2.AP.13` | `u.coding.csta.1a-ap-13` | `1A-AP-13` | K / 2 | algorithms-programming | (none; deliberate entry point) | 1. For a classroom program using a supplied idea or asset, attaches the correct creator or source card to a credit panel rather than claiming it as entirely personal work.; 2. Uses a label, point, sign, or AAC message to distinguish the learner's own contribution from the borrowed contribution. | band_scope_sequence_pending, graph_local_entry_point, attested_modality_wording, existing_grade_placement |
| `csta.depth.2.AP.15` | `u.coding.csta.1a-ap-15` | `1A-AP-15` | K / 2 | algorithms-programming | `csta.depth.1.AP.12` | 1. Arranges project snapshots in development order and pairs a relevant coding word such as sequence, repeat, or error with the matching action.; 2. Uses the snapshots, signs, AAC, or words to identify one program choice and a change made after a trial, linking each to the intended result. | band_scope_sequence_pending, attested_modality_wording, existing_grade_placement |
| `csta.depth.1.DA.05` | `u.coding.csta.1a-da-05` | `1A-DA-05` | K / 1 | data-analysis | (none; deliberate entry point) | 1. Saves a practice drawing with an identifying name or picture, searches a prepared folder using that name or thumbnail, retrieves the matching file, and changes a specified part.; 2. Points to or selects the saved content as data and distinguishes the reopened saved version from a supplied unsaved change. | band_scope_sequence_pending, scope_conflict, graph_local_entry_point, attested_modality_wording, existing_grade_placement |
| `csta.depth.2.NI.04` | `u.coding.csta.1a-ni-04` | `1A-NI-04` | K / 2 | networks-internet | `csta.depth.1.DA.05` | 1. Selects a long, hard-to-guess practice secret from fictional choices and uses pictures or AAC to show that it restricts access to a pretend account.; 2. Uses the fictional secret in a practice sign-in and chooses a private handling action instead of posting it or sharing it with a peer; no real password is requested. | band_scope_sequence_pending, attested_modality_wording, existing_grade_placement |
| `csta.depth.3.AP.08` | `u.coding.csta.1b-ap-08` | `1B-AP-08` | 3 / 3 | algorithms-programming | `csta.depth.1.AP.11` | 1. Traces two algorithms for the same task and records whether each meets the required result.; 2. Selects the better fit for a stated criterion such as fewer commands or easier-to-follow steps and marks the comparison supporting that selection. | band_scope_sequence_pending, scope_conflict |
| `csta.depth.3.AP.09` | `u.coding.csta.1b-ap-09` | `1B-AP-09` | 3 / 3 | algorithms-programming | `csta.depth.1.DA.05` | 1. Builds a short program that initializes a named variable and changes its value in response to an action.; 2. Traces two successive updates in a table or with value cards and matches the program output to the current stored value. | band_scope_sequence_pending |
| `csta.depth.3.AP.15` | `u.coding.csta.1b-ap-15` | `1B-AP-15` | 3 / 3 | algorithms-programming | `csta.depth.1.AP.12` | 1. Runs a short program against a stated expected outcome and marks where the observed behavior differs.; 2. Edits the responsible instruction, reruns the same case, and demonstrates that the intended outcome now occurs. | band_scope_sequence_pending |
| `csta.1B-AP-10` | `u.coding.csta.1b-ap-10` | `1B-AP-10` | 3 / 4 | algorithms-programming | (none; deliberate entry point) | 1. Builds a small interactive program in which an event starts an ordered sequence containing repetition and a condition-dependent action.; 2. Demonstrates one input that makes the condition true and another that makes it false, tracing the visible result for each. | band_scope_sequence_pending, graph_local_entry_point, existing_grade_placement |
| `csta.1B-AP-11` | `u.coding.csta.1b-ap-11` | `1B-AP-11` | 3 / 5 | algorithms-programming | `csta.1B-AP-10` | 1. Separates a supplied program goal into smaller tasks that each have a clear result and together account for the goal.; 2. Uses a diagram or task cards to show how the smaller results connect and which task can be worked on first. | band_scope_sequence_pending, existing_grade_placement |
| `csta.1B-DA-06` | `u.coding.csta.1b-da-06` | `1B-DA-06` | 3 / 5 | data-analysis | (none; deliberate entry point) | 1. Sorts a supplied collection into labeled categories and produces a chart that preserves the recorded counts and units.; 2. Uses the chart to answer a stated count question by marking the relevant category and value. | band_scope_sequence_pending, scope_conflict, graph_local_entry_point, existing_grade_placement |
| `csta.2-AP-17` | `u.coding.csta.2-ap-17` | `2-AP-17` | 6 / 8 | algorithms-programming | `csta.2-AP-16` | 1. Creates a test table with ordinary and boundary inputs, expected results, and actual results for a supplied program.; 2. Uses a failing test and an execution trace to identify the responsible instruction or assumption, keeping an unresolved case visible. | band_scope_sequence_pending, scope_conflict, existing_grade_placement |
| `csta.2-IC-20` | `u.coding.csta.2-ic-20` | `2-IC-20` | 6 / 8 | impacts-of-computing | (none; deliberate entry point) | 1. Given two fictional everyday technology choices, marks a benefit, a cost, and a person whose experience may differ for each choice.; 2. For a supplied workplace-tool proposal, pairs a task it could reduce with a new responsibility it could introduce and shows the tradeoff using text, icons, or AAC. | band_scope_sequence_pending, graph_local_entry_point, existing_grade_placement |

## New draft skills

| skill | universe entry | code | grade | sub-domain | prerequisites | evidence statements | flags |
|---|---|---|---|---|---|---|---|
| `csta.1A-CS-02` | `u.coding.csta.1a-cs-02` | `1A-CS-02` | K / K | computing-systems | (none; deliberate entry point) | 1. With real components or tactile picture cards, pairs the labels screen, keyboard, switch, and speaker with the matching parts by pointing, signing, or AAC.; 2. For a classroom activity, selects the part used to enter a choice and the part that shows or plays the result, then demonstrates or matches each job. | band_scope_sequence_pending |
| `csta.1A-CS-01.software` | `u.coding.csta.1a-cs-01` | `1A-CS-01` | K / K | computing-systems | `csta.1A-CS-02` | 1. Given a picture-making task and an audio-message task, selects an appropriate practice application for each and uses its controls to produce the requested kind of result.; 2. From illustrated user needs, tries an available access choice such as larger buttons or switch selection and points to how a different user might prefer a different choice. | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.1A-CS-03` | `u.coding.csta.1a-cs-03` | `1A-CS-03` | K / K | computing-systems | `csta.1A-CS-02`, `csta.1A-CS-01.software` | 1. In two simulated problems, points to the affected hardware or application and selects an accurate message such as speaker is silent or drawing program is not responding.; 2. Uses a picture sequence, signs, or AAC to show a helper the action tried and the observed result without guessing an unsupported cause. | band_scope_sequence_pending |
| `csta.1A-AP-08.follow` | `u.coding.csta.1a-ap-08` | `1A-AP-08` | K / K | algorithms-programming | (none; deliberate entry point) | 1. Given a short illustrated routine and matching props, carries out every instruction in order and marks the current card with a pointer or token.; 2. Checks the finished arrangement against a goal picture and indicates whether all required actions were carried out. | band_scope_sequence_pending, scope_conflict, graph_local_entry_point |
| `csta.1A-AP-09` | `u.coding.csta.1a-ap-09` | `1A-AP-09` | K / K | algorithms-programming | `csta.1A-AP-08.follow` | 1. Places a number or picture symbol in a labeled pretend memory box and matches that symbol to the information it stands for.; 2. Follows a toy-game action, replaces the stored card with the new value, and points to the value the pretend program would read next. | band_scope_sequence_pending |
| `csta.1A-DA-05.file-actions` | `u.coding.csta.1a-da-05` | `1A-DA-05` | K / K | data-analysis | (none; deliberate entry point) | 1. In a teacher-prepared practice folder, duplicates a supplied picture file and points to the two separate copies without changing the original.; 2. Selects a designated disposable practice file for deletion, checks its name or thumbnail first, and shows that a different file is still available. | band_scope_sequence_pending, scope_conflict, graph_local_entry_point |
| `csta.1A-DA-06` | `u.coding.csta.1a-da-06` | `1A-DA-06` | K / K | data-analysis | `csta.1A-AP-09` | 1. Records each choice in a small classroom survey with one picture or tally, accepting a pointed, signed, or AAC response as a choice.; 2. Rebuilds the recorded counts as a picture display and a block chart, matching each category and checking that both displays preserve every count. | band_scope_sequence_pending |
| `csta.1A-DA-07` | `u.coding.csta.1a-da-07` | `1A-DA-07` | K / K | data-analysis | `csta.1A-DA-06` | 1. Points to a repeated or more common result in a labeled picture chart and identifies the marks supporting that observation.; 2. Selects a plausible next result using the chart and also selects a could be different card, distinguishing a prediction from a guarantee. | band_scope_sequence_pending |
| `csta.1A-IC-16` | `u.coding.csta.1a-ic-16` | `1A-IC-16` | K / K | impacts-of-computing | `csta.1A-CS-01.software` | 1. Using paired fictional scenes of a household or workplace, arranges before-and-after pictures around the introduction of a computing tool and marks a changed action.; 2. Matches one convenience and one changed need to the scenes by pointing, drawing, signing, or AAC; recognizes from a supplied scene that older tools may still be used. | band_scope_sequence_pending |
| `csta.1A-IC-17` | `u.coding.csta.1a-ic-17` | `1A-IC-17` | K / K | impacts-of-computing | `csta.1A-CS-01.software` | 1. In a teacher-controlled message simulation, chooses or builds a respectful response to a peer contribution using symbols, text, signs, or AAC.; 2. For a scenario involving someone else's picture or an upsetting message, selects the agreed permission or adult-help step instead of reposting it. | band_scope_sequence_pending |
| `csta.1A-IC-18.privacy` | `u.coding.csta.1a-ic-18` | `1A-IC-18` | K / K | impacts-of-computing | `csta.1A-IC-17` | 1. With fictional credentials, chooses the designated private place for the sign-in card and declines a simulated peer request to copy it, using a gesture, symbol, or AAC.; 2. On a practice sign-in screen, uses the sign-out control and checks for the signed-out view before handing over the device; real credentials are never requested. | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.1B-AP-08.revision` | `u.coding.csta.1b-ap-08` | `1B-AP-08` | 3 / 3 | algorithms-programming | `csta.1A-AP-08.follow` | 1. Traces two supplied routes against the same required stops, marks an unnecessary step in one route, and revises it without losing a required stop.; 2. Runs the revised route on a grid and records whether it still reaches the goal with the chosen improvement. | band_scope_sequence_pending, scope_conflict |
| `csta.1B-AP-12` | `u.coding.csta.1b-ap-12` | `1B-AP-12` | 3 / 3 | algorithms-programming | `csta.1B-AP-08.revision` | 1. Identifies a useful segment in a teacher-provided reusable program and predicts what that segment will do when inserted into a new project.; 2. Adapts the segment to add a specified feature, runs the project, and demonstrates both the borrowed behavior and the new result. | band_scope_sequence_pending |
| `csta.1B-AP-13` | `u.coding.csta.1b-ap-13` | `1B-AP-13` | 3 / 3 | algorithms-programming | `csta.1B-AP-12`, `csta.1A-IC-17` | 1. Makes a picture or text plan with a user goal and an observable success condition before assembling a small program.; 2. Offers a peer an accessible way to respond, records a preference or obstacle, and revises the plan and program to address it before another trial. | band_scope_sequence_pending |
| `csta.1B-IC-21` | `u.coding.csta.1b-ic-21` | `1B-IC-21` | 3 / 3 | impacts-of-computing | `csta.1A-IC-17` | 1. From media with supplied public-domain or Creative Commons permission summaries, selects an asset that permits the proposed reuse and rejects an asset with no permission information.; 2. Adds a credit when the supplied license requires it and follows any stated reuse condition; records why an unsuitable asset was replaced. | band_scope_sequence_pending |
| `csta.1B-AP-14` | `u.coding.csta.1b-ap-14` | `1B-AP-14` | 3 / 3 | algorithms-programming | `csta.1B-AP-12`, `csta.1B-IC-21` | 1. Checks the supplied reuse conditions for a program asset and identifies whether the planned change is allowed.; 2. Creates an accessible credit panel naming the creator and source of each borrowed asset and any required license information, with a note describing changes made. | band_scope_sequence_pending |
| `csta.1B-AP-16` | `u.coding.csta.1b-ap-16` | `1B-AP-16` | 3 / 3 | algorithms-programming | `csta.1B-AP-13` | 1. With teacher guidance and accessible role cards, completes a design, building, or checking task and places its result where the team can use it.; 2. Changes to a different role for a later project step and gives the next teammate a picture, text, or AAC handoff naming what is ready and what needs attention. | band_scope_sequence_pending |
| `csta.1B-AP-17` | `u.coding.csta.1b-ap-17` | `1B-AP-17` | 3 / 3 | algorithms-programming | `csta.1B-AP-12`, `csta.1B-AP-13` | 1. Adds a comment at a meaningful code location stating the purpose of that choice rather than only repeating the instruction.; 2. Uses a screen demonstration, annotated pictures, text, or AAC to connect a design choice to the intended result and a change made after trying it. | band_scope_sequence_pending |
| `csta.1B-CS-01` | `u.coding.csta.1b-cs-01` | `1B-CS-01` | 3 / 3 | computing-systems | `csta.1A-CS-02` | 1. Places external input and output parts and internal processor and storage parts on a supplied device diagram, labeling the job of each.; 2. Uses arrows or movable tokens to trace a familiar task across the relevant parts, distinguishing processing from storing the information. | band_scope_sequence_pending |
| `csta.1B-CS-02` | `u.coding.csta.1b-cs-02` | `1B-CS-02` | 3 / 3 | computing-systems | `csta.1B-CS-01`, `csta.1A-CS-01.software` | 1. Builds a card model for a task such as recording and replaying a sound, linking an application instruction to input, storage, processing, and output as needed.; 2. Traces the task in the model and points to what hardware supplies and what the software instructions control. | band_scope_sequence_pending |
| `csta.1B-CS-03` | `u.coding.csta.1b-cs-03` | `1B-CS-03` | 3 / 3 | computing-systems | `csta.1A-CS-03`, `csta.1B-CS-02` | 1. For a supplied no-sound or unresponsive-app case, chooses a relevant, reversible check such as the volume setting or reopening the practice app, with adult support as needed.; 2. Records what changed after one check and selects either a supported next check or a clear help request; does not open hardware or alter another person's files. | band_scope_sequence_pending |
| `csta.1B-DA-06.claim` | `u.coding.csta.1b-da-06` | `1B-DA-06` | 3 / 3 | data-analysis | `csta.1A-DA-06`, `csta.1A-DA-07` | 1. Chooses a suitable visual display for a supplied collection, keeps category labels and counts accurate, and highlights a specific comparison.; 2. Adds a claim as text, symbols, or AAC and marks the two chart values that support it without claiming information the collection does not contain. | band_scope_sequence_pending, scope_conflict |
| `csta.1B-DA-07` | `u.coding.csta.1b-da-07` | `1B-DA-07` | 3 / 3 | data-analysis | `csta.1B-DA-06.claim` | 1. Given a small table from a controlled toy experiment, marks an outcome pattern and records a prediction for a stated next trial with the data values used.; 2. For an observational comparison, selects a possible cause-and-effect question to investigate and identifies a missing check, distinguishing the proposed explanation from an established cause. | band_scope_sequence_pending, sme_accuracy |
| `csta.1B-IC-18` | `u.coding.csta.1b-ic-18` | `1B-IC-18` | 3 / 3 | impacts-of-computing | `csta.1A-IC-16` | 1. Using a supplied, attributed case about a communication or translation tool, marks one established community practice that influenced the tool's design.; 2. Builds a before-and-after diagram of one activity affected by the tool, retaining a stated limitation or differing user experience from the case. | band_scope_sequence_pending, sme_accuracy |
| `csta.1B-IC-19` | `u.coding.csta.1b-ic-19` | `1B-IC-19` | 3 / 3 | impacts-of-computing | `csta.1A-CS-01.software`, `csta.1B-AP-13` | 1. From supplied user preferences, identifies a concrete barrier such as a sound-only instruction or a small pointer target.; 2. Sketches two possible access changes and shows which stated need each addresses without assuming one setting suits every user. | band_scope_sequence_pending |
| `csta.1B-IC-20` | `u.coding.csta.1b-ic-20` | `1B-IC-20` | 3 / 3 | impacts-of-computing | `csta.1B-AP-13`, `csta.1B-IC-19` | 1. Identifies a perspective missing from a team's current feedback and prepares an accessible question about a specific project feature.; 2. Uses teacher-provided or consented feedback to revise one feature and links the revision to the need expressed, using an annotated example or AAC. | band_scope_sequence_pending |
| `csta.1B-NI-04` | `u.coding.csta.1b-ni-04` | `1B-NI-04` | 3 / 3 | networks-internet | `csta.1B-CS-01` | 1. Splits a short pretend message into numbered pieces with a destination label and routes the pieces through a model with more than one connected device.; 2. Reassembles pieces that arrive out of order and identifies a missing piece, showing that the original message is incomplete until the needed data arrives. | band_scope_sequence_pending |
| `csta.1B-NI-05` | `u.coding.csta.1b-ni-05` | `1B-NI-05` | 3 / 3 | networks-internet | `csta.1A-IC-18.privacy`, `csta.1B-NI-04` | 1. In a fictional message asking for a password or private contact details, marks the information at risk and chooses verification with a trusted adult rather than sharing it.; 2. Matches supplied risks such as an unattended shared device or an unknown link to a relevant protection and shows its purpose with icons, text, or AAC. | band_scope_sequence_pending |
| `csta.2-AP-10` | `u.coding.csta.2-ap-10` | `2-AP-10` | 6 / 6 | algorithms-programming | `csta.1B-AP-08.revision`, `csta.1B-AP-13` | 1. Produces a flowchart or structured pseudocode for a multi-step task with a decision and repetition, including a reachable stopping condition.; 2. Traces inputs that follow different branches and records the resulting actions, correcting a missing or ambiguous instruction. | band_scope_sequence_pending |
| `csta.2-AP-11` | `u.coding.csta.2-ap-11` | `2-AP-11` | 6 / 6 | algorithms-programming | `csta.1B-AP-12`, `csta.1A-AP-09` | 1. Declares or creates clearly named variables for a numeric quantity, a text label, and a Boolean condition in a small program.; 2. Applies type-appropriate operations to the values and completes a before-and-after trace showing the values and types the program uses. | band_scope_sequence_pending |
| `csta.2-AP-12` | `u.coding.csta.2-ap-12` | `2-AP-12` | 6 / 6 | algorithms-programming | `csta.2-AP-10`, `csta.2-AP-11` | 1. Creates a small program whose required behavior uses nested iteration and a compound Boolean condition, with a trace showing when each branch runs.; 2. Runs contrasting inputs, identifies a mismatch with the intended result, and revises the structure until the recorded cases meet the requirement. | band_scope_sequence_pending |
| `csta.2-AP-13.decomposition` | `u.coding.csta.2-ap-13` | `2-AP-13` | 6 / 6 | algorithms-programming | `csta.2-AP-10`, `csta.1B-AP-16` | 1. From a supplied program request, separates input handling, processing, and reporting into coherent tasks with a stated purpose for each.; 2. Draws dependencies between the tasks and assigns a checkable result to each so teammates can build and review them separately. | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.2-AP-14` | `u.coding.csta.2-ap-14` | `2-AP-14` | 6 / 6 | algorithms-programming | `csta.2-AP-11`, `csta.2-AP-13.decomposition` | 1. Extracts a repeated behavior into a named procedure with a parameter and replaces the repeated code with calls.; 2. Calls the procedure with at least two different arguments and traces how the supplied value changes the result while the procedure body stays the same. | band_scope_sequence_pending |
| `csta.2-AP-15` | `u.coding.csta.2-ap-15` | `2-AP-15` | 6 / 6 | algorithms-programming | `csta.1B-IC-20`, `csta.2-AP-13.decomposition` | 1. Collects or interprets accessible feedback from a teammate and a user, separating reported obstacles from proposed fixes.; 2. Selects a change linked to a stated need, implements it, and records an appropriate follow-up trial with the user or a supplied user scenario. | band_scope_sequence_pending |
| `csta.2-AP-16.reuse` | `u.coding.csta.2-ap-16` | `2-AP-16` | 6 / 6 | algorithms-programming | `csta.1B-AP-14`, `csta.2-AP-14` | 1. Checks supplied permission and interface information before incorporating a reusable component or asset into an original project.; 2. Adapts the connection to the project, verifies the combined behavior with a relevant input, and records the creator, source, and any required reuse information. | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.2-AP-17.repair` | `u.coding.csta.2-ap-17` | `2-AP-17` | 6 / 6 | algorithms-programming | `csta.2-AP-12`, `csta.2-AP-15` | 1. Uses a supplied failing case and expected result to localize a defect, edits the responsible code, and records the new actual result.; 2. Runs normal, boundary, and earlier passing cases after the change and records any remaining discrepancy instead of declaring untested behavior correct. | band_scope_sequence_pending, scope_conflict |
| `csta.2-AP-18` | `u.coding.csta.2-ap-18` | `2-AP-18` | 6 / 6 | algorithms-programming | `csta.1B-AP-16`, `csta.2-AP-13.decomposition` | 1. Creates an accessible task board for a small project with responsibilities, dependencies, and agreed checkpoints that allow accommodations.; 2. Updates the board after a supplied blocked task or changed requirement and adjusts the shared timeline with a clear handoff; no learner is assessed for speed. | band_scope_sequence_pending |
| `csta.2-AP-19` | `u.coding.csta.2-ap-19` | `2-AP-19` | 6 / 6 | algorithms-programming | `csta.1B-AP-17`, `csta.2-AP-17.repair` | 1. Writes or records a short run guide naming required inputs, expected outputs, and one known limitation of a program.; 2. Adds purposeful code comments or diagrams at non-obvious decisions and uses a peer's attempt to follow the guide to correct a missing instruction. | band_scope_sequence_pending |
| `csta.2-CS-01` | `u.coding.csta.2-cs-01` | `2-CS-01` | 6 / 6 | computing-systems | `csta.1B-CS-02`, `csta.1B-IC-19` | 1. Uses a supplied interaction trace or an accessible observation protocol to locate a specific device-use difficulty rather than attributing it to the user.; 2. Produces a labeled redesign and links its changed control, display, or feedback to the observed difficulty and a way to check improvement. | band_scope_sequence_pending |
| `csta.2-CS-02` | `u.coding.csta.2-cs-02` | `2-CS-02` | 6 / 6 | computing-systems | `csta.1B-CS-02`, `csta.1B-NI-04`, `csta.2-AP-11` | 1. Builds a safe classroom circuit or simulator linking an input sensor, a program, and an output or receiving component, with the data path labeled.; 2. Collects at least two distinguishable readings and demonstrates their transfer to the receiving component, checking that the displayed data matches the sent data. | band_scope_sequence_pending |
| `csta.2-CS-03` | `u.coding.csta.2-cs-03` | `2-CS-03` | 6 / 6 | computing-systems | `csta.1B-CS-03`, `csta.2-CS-02` | 1. For a supplied device or simulator fault, lists plausible causes and chooses a safe check that distinguishes between two of them.; 2. Changes one relevant factor at a time, records observations, and verifies the repaired function or escalates with the evidence when an authorized fix is unavailable. | band_scope_sequence_pending |
| `csta.2-DA-07` | `u.coding.csta.2-da-07` | `2-DA-07` | 6 / 6 | data-analysis | `csta.1B-NI-04`, `csta.1A-AP-09` | 1. Encodes a short message or small image using two supplied symbol-to-value rules, keeping the data-to-symbol mapping consistent.; 2. Decodes both versions back to the source information and marks how the schemes differ in available symbols or representation length. | band_scope_sequence_pending |
| `csta.2-DA-08` | `u.coding.csta.2-da-08` | `2-DA-08` | 6 / 6 | data-analysis | `csta.1B-DA-06.claim`, `csta.2-CS-02` | 1. Uses a form, sensor, or other classroom computational tool to collect data with labeled units and an agreed record format.; 2. Identifies duplicate, missing, or inconsistent values in the collected table, applies a stated cleaning rule while retaining the raw data, and records what remains uncertain. | band_scope_sequence_pending |
| `csta.2-DA-09` | `u.coding.csta.2-da-09` | `2-DA-09` | 6 / 6 | data-analysis | `csta.2-DA-08`, `csta.2-AP-12` | 1. Runs a supplied model under recorded inputs and identifies a mismatch between its output and the stated rule or comparison data.; 2. Revises one justified rule or parameter, reruns comparable inputs, and shows whether the mismatch improved while noting a remaining limitation. | band_scope_sequence_pending |
| `csta.2-IC-21` | `u.coding.csta.2-ic-21` | `2-IC-21` | 6 / 6 | impacts-of-computing | `csta.1B-IC-19`, `csta.1B-IC-20` | 1. Uses supplied user cases to identify a concrete access barrier or unequal treatment in a device, interface, or automated decision.; 2. Links the concern to a specific design choice, proposes an accessible alternative or further check, and avoids generalizing a group's needs from one person. | band_scope_sequence_pending |
| `csta.2-IC-22` | `u.coding.csta.2-ic-22` | `2-IC-22` | 6 / 6 | impacts-of-computing | `csta.1B-IC-20`, `csta.2-DA-08` | 1. Designs an accessible, non-sensitive class survey or a moderated contribution task with a clear purpose and a way to decline participation.; 2. Organizes consented or teacher-supplied contributions into a project decision, documents the selection rule, and identifies a perspective the responses may not represent. | band_scope_sequence_pending |
| `csta.2-IC-23` | `u.coding.csta.2-ic-23` | `2-IC-23` | 6 / 6 | impacts-of-computing | `csta.1B-NI-05`, `csta.2-IC-22` | 1. For fictional data-sharing scenarios, marks the intended audience, the useful information, and details that could reveal more than intended.; 2. Selects an appropriate sharing scope or redaction and explains a benefit and a remaining privacy cost using an annotated example, text, or AAC. | band_scope_sequence_pending |
| `csta.2-NI-04` | `u.coding.csta.2-ni-04` | `2-NI-04` | 6 / 6 | networks-internet | `csta.1B-NI-04`, `csta.2-DA-07` | 1. Defines a small classroom protocol with destination, sequence, and message fields plus an agreed response for a missing piece.; 2. Traces a transfer through a network model, including an out-of-order or missing piece, and identifies why matching rules are needed at sender and receiver. | band_scope_sequence_pending |
| `csta.2-NI-05` | `u.coding.csta.2-ni-05` | `2-NI-05` | 6 / 6 | networks-internet | `csta.1B-NI-05`, `csta.2-IC-23` | 1. In a fictional classroom-device case, maps a locked storage space and an account-access control to the different access paths they restrict.; 2. Uses a diagram to show why either control alone leaves a stated risk and chooses a combination appropriate to the supplied situation. | band_scope_sequence_pending |
| `csta.2-NI-06` | `u.coding.csta.2-ni-06` | `2-NI-06` | 6 / 6 | networks-internet | `csta.2-DA-07`, `csta.2-NI-04` | 1. Encrypts and decrypts a short non-sensitive message with two supplied toy methods, such as a fixed letter shift and a repeated-key bitwise XOR table, recovering the original in each case.; 2. Traces which information the sender and intended receiver need and demonstrates a stated weakness of each toy method rather than recommending either for private information. | band_scope_sequence_pending, sme_accuracy |

## Open questions for the SME

The band-start placement needs grade-sequence review. The following content or
future-item sourcing constraints remain explicit; none has been signed off.

| skill | review focus |
|---|---|
| `csta.1B-DA-07` | SME should confirm the grade-band treatment of possible causal explanations. Co-occurrence is never treated as proof of causation. |
| `csta.1B-IC-18` | The eventual item must supply a checkable source for the selected community case; no culture-wide behavior is assumed. |
| `csta.2-NI-06` | SME should verify the chosen toy-method worked examples and age framing. These models explicitly make no claim of modern cryptographic security. |

## Validation and independent review

Local authoring checks and independent review are recorded separately. The
independent adversarial pass is complete with the scope fixes recorded below.
Human SME review remains **pending**. No human reviewer identity, approval,
attestation, or external run evidence is asserted.

### Author checks completed

- `corepack pnpm --filter @aivo/skill-graphs build` passed.
- `corepack pnpm --filter @aivo/skill-graphs test` passed: 13 tests.
- A source-level comparison with the supplied base verified that all existing
  graph metadata and skill semantic fields are unchanged. Exactly 20 coding
  skills changed across both slices, through annotation fields only.
- Direct graph validation found no duplicate IDs, missing prerequisites,
  self-prerequisites, or cycles in any of the five coding graphs.
- New IDs do not collide with the base catalogue after the real
  `normalizeCurriculumSkillId` function is applied. Every new reference code,
  sub-domain, and grade equals the associated universe entry.
- The slice's authored mapping contains 50 new skills, 17 existing completions, and 62 entry IDs. Every
  covering skill has descriptions, a sub-domain, one to three evidence
  statements, and prerequisites or an explicit entry-point marker.
- I inspected the full new wording for scope and accessible response modes.
  A supplemental scan of all 105 new descriptions and 210 new evidence
  statements found no contiguous eight-word copy of their source descriptors.
  This scan is an author check, not a substitute for independent review.

### Integrated gates reported by the integrator

After the combined catalogue export, the real coverage report records all
120 coding K–12 entries as skill-complete: 62 in K–8 and 58 in grades 9–12.
The full quality gate passed over 4,445 descriptors and 333 item stems with the
unchanged 118-finding baseline. The skill-graph package's 13 tests also passed.
These results apply to the integrated files at that run; the integrator will
repeat the gates after subsequent review fixes across the wave. No item- or
lesson-layer completion is inferred from the skill count.

Human SME approval remains pending. The independent authoring review found
no unresolved block after the fixes and verification recorded below.


### Post-review fixes — independent adversarial pass

- **Block C-K8-1, resolved:** the evidence for `1A-DA-05` covered saving, retrieving and changing data but left searching implicit. I revised only the allowed evidence annotation of `csta.depth.1.DA.05` to require a search by name or thumbnail in a prepared folder before retrieval. This remains within its unchanged save/find/change description; copying and deletion remain in the existing draft remainder.

I inspected every new description and evidence statement against its linked universe descriptor, all 20 completion records against the baseline descriptions, and the seven unchanged code/content mismatches. The full-file comparison found no contiguous eight-word copy in 105 new descriptions or 210 new evidence statements; the highest description-to-descriptor similarity was 0.296 before the scope repair. I also checked exact code references, universe and skill grades, sub-domains, graph-local entry points, prerequisites, K–2 response access, later communication alternatives and absence of timed learner pressure.

After the fixes, a parsed source comparison confirmed that all protected fields and metadata in the three existing coding graphs remain unchanged and all seven mismatched old skills remain wholly untouched. A source-based recount found 120 of 120 in-scope entries complete under the skill-layer contract: 62 K–8 and 58 HS. Both expansion graphs remain draft. The package build passed and all 14 package tests passed. The integrator retains ownership of the next catalogue and full coverage/quality regeneration.

## Integrated skill-layer result

The final regenerated catalogue and coverage report show **complete 62 of 62 universe entries** at the skill layer for this slice. The coordinated consumer rebuild, checks, and remaining CI-only verification are recorded in [the Wave 2 closeout](wave2-closeout.md). This result does not establish item or lesson completeness, human SME approval, or production readiness.
