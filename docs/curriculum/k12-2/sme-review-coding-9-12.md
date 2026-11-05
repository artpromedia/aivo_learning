# SME review sheet — coding, grades 9-12 (K12-2 Wave 2)

**Everything on this sheet is DRAFT.** Provenance: `ai_drafted`. Reviewer:
`null`. An independent adversarial pass and its fixes are recorded below.
Human SME approval remains pending. No attestation is added.

Source: `packages/skill-graphs/data/k12-universe/coding.json`. Work order:
`docs/curriculum/k12-2/manifest-coding-9-12.json`. I followed
`docs/curriculum/k12-2/CONVENTIONS.md` and kept all existing semantic fields and
graph metadata unchanged from the supplied `b8dede46` base.

## Scope and accounting

The slice contains **58 universe entries**. I authored **55 new draft
skills** in `k12w2-coding-9-12` and added annotation-only completions to
**3 existing skills**. The new count includes 3 full replacements for
code/content mismatches and 0 explicit scope remainders. All 58 entry IDs
have an authored mapping; no in-scope entry is marked uncoverable. This is the
skill layer only. No assessment items or lessons are claimed complete.

The universe pins CSTA bands to grades 9, 11. Every row carries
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
| `3A-AP-15` | `csta.3A-AP-15.control-choice` | Existing csta.3A-AP-15 uses composite data. Its description does not teach choosing control structures or their tradeoffs, so it remains untouched. |
| `3A-NI-04` | `csta.3A-NI-04.network-design` | Existing csta.3A-NI-04 describes security threats and protections, not scalability or reliability of network designs; it remains untouched. |
| `3B-AP-15` | `csta.3B-AP-15.patterns` | Existing csta.3B-AP-15 analyzes algorithm time and space efficiency. It does not teach recognizing generalizable patterns in a large computational problem and remains untouched. |

## Progression and access

Prerequisites are local to each graph. Later new skills use earlier skills from
the same expansion graph where those are honest antecedents. An empty list is a
deliberate start, with the reason stated in the source and below; it never claims
that prior learning in another graph is unnecessary.

| skill | entry-point reason |
|---|---|
| `csta.3A-AP-13` | Graph-local high-school programming entry: algorithm planning and control structures are taught by csta.2-AP-10 and csta.2-AP-12 in the separate K-8 expansion graph. |
| `csta.3A-CS-01` | Graph-local systems entry: component roles and hardware-software cooperation are taught by csta.1B-CS-01 and csta.1B-CS-02 in the separate K-8 expansion graph. |
| `csta.3A-DA-09` | Graph-local data entry: agreed encoding rules are taught by csta.2-DA-07 in the separate K-8 expansion graph; place-value reasoning is also assumed. |
| `csta.3A-IC-24` | Graph-local impacts entry: benefits and costs of computing are taught by csta.2-IC-20 in the existing csta-coding-3-12 graph. |
| `csta.3A-NI-04.network-design` | Graph-local networking entry: packet movement and shared protocol rules are taught by csta.1B-NI-04 and csta.2-NI-04 in the separate K-8 expansion graph. |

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
| `csta.3A-AP-17` | `u.coding.csta.3a-ap-17` | `3A-AP-17` | 9 / 10 | algorithms-programming | `csta.3A-AP-15` | 1. Analyzes a supplied program request and groups its responsibilities into modules, accounting for each required behavior.; 2. Specifies each module's inputs, outputs, and assumptions and traces one end-to-end interaction across the interfaces. | band_scope_sequence_pending, existing_grade_placement |
| `csta.3B-AP-12` | `u.coding.csta.3b-ap-12` | `3B-AP-12` | 11 / 11 | algorithms-programming | `csta.3A-AP-15` | 1. Uses operation traces to contrast a sequence, a stack or queue, and a key-value mapping for supplied tasks.; 2. Selects a structure for a task with explicit access and update needs, explaining the choice through a diagram, operation table, text, or AAC. | band_scope_sequence_pending |
| `csta.3B-IC-25` | `u.coding.csta.3b-ic-25` | `3B-IC-25` | 11 / 12 | impacts-of-computing | `csta.2-IC-20` | 1. For a supplied computing-system proposal, identifies intended beneficiaries and plausible adverse effects for at least two affected groups using the evidence provided.; 2. Applies an explicit ethical review rubric to weigh benefits against harms and records a policy or design condition needed before use, including an unresolved concern. | band_scope_sequence_pending, existing_grade_placement |

## New draft skills

| skill | universe entry | code | grade | sub-domain | prerequisites | evidence statements | flags |
|---|---|---|---|---|---|---|---|
| `csta.3A-AP-13` | `u.coding.csta.3a-ap-13` | `3A-AP-13` | 9 / 9 | algorithms-programming | (none; deliberate entry point) | 1. States a concrete user goal, chooses a manageable part to prototype, and represents the proposed input-to-output process with an algorithm.; 2. Builds and runs the prototype on representative inputs, using a known programming technique and recording what the trial does and does not demonstrate. | band_scope_sequence_pending, graph_local_entry_point |
| `csta.3A-AP-14` | `u.coding.csta.3a-ap-14` | `3A-AP-14` | 9 / 9 | algorithms-programming | `csta.3A-AP-13` | 1. Refactors a supplied solution with separately named values into a list-based solution that preserves the required output.; 2. Processes a shorter and a longer collection without adding a new variable for each item, showing the index or iteration rule used. | band_scope_sequence_pending |
| `csta.3A-AP-15.control-choice` | `u.coding.csta.3a-ap-15` | `3A-AP-15` | 9 / 9 | algorithms-programming | `csta.3A-AP-14` | 1. Implements or traces two control-structure alternatives for the same requirement and checks that both produce the intended results on stated cases.; 2. Uses the code and an operation-count trace to compare implementation effort, readability, and work performed, then records a justified choice without timing the learner. | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.3A-AP-16` | `u.coding.csta.3a-ap-16` | `3A-AP-16` | 9 / 9 | algorithms-programming | `csta.3A-AP-13`, `csta.3A-AP-15.control-choice` | 1. Defines event handlers and relevant state for a personally meaningful or practical interactive project, including an accessible input option.; 2. Tries different event orders, records a response that needs improvement, and revises a handler or state transition to meet the intended behavior. | band_scope_sequence_pending |
| `csta.3A-AP-18` | `u.coding.csta.3a-ap-18` | `3A-AP-18` | 9 / 9 | algorithms-programming | `csta.3A-AP-14`, `csta.3A-AP-15.control-choice` | 1. Builds a small artifact from cooperating procedures or data-and-procedure units, with each unit assigned a stated responsibility.; 2. Traces a request through the cooperating units and verifies that the data passed between them produces the expected combined result. | band_scope_sequence_pending |
| `csta.3A-AP-19` | `u.coding.csta.3a-ap-19` | `3A-AP-19` | 9 / 9 | algorithms-programming | `csta.3A-AP-16` | 1. Defines an audience and gathers accessible, consented or teacher-supplied feedback that includes differing user needs rather than only the creator's preferences.; 2. Links prioritized feedback to a requirement, implements a change, and documents a follow-up trial and any need that remains unmet. | band_scope_sequence_pending |
| `csta.3A-AP-20` | `u.coding.csta.3a-ap-20` | `3A-AP-20` | 9 / 9 | algorithms-programming | `csta.3A-AP-13` | 1. Reads supplied license terms or an instructor-verified summary and identifies conditions relevant to a proposed use, such as attribution, modification, or redistribution.; 2. Compares two resources against the same project plan, records a supported choice, and flags an ambiguous condition for clarification rather than inventing permission. | band_scope_sequence_pending |
| `csta.3A-AP-21` | `u.coding.csta.3a-ap-21` | `3A-AP-21` | 9 / 9 | algorithms-programming | `csta.3A-AP-19` | 1. Uses accessible task trials or supplied user traces to identify a specific usability or access barrier, such as lost focus or an unlabeled control.; 2. Revises the interface, repeats the relevant task with an appropriate input method, and records whether the original barrier is removed without assuming all access needs are solved. | band_scope_sequence_pending |
| `csta.3A-AP-22` | `u.coding.csta.3a-ap-22` | `3A-AP-22` | 9 / 9 | algorithms-programming | `csta.3A-AP-18`, `csta.3A-AP-19` | 1. Agrees on distinct team responsibilities and records work items, interfaces, and handoffs in a collaborative tool with accessible participation options.; 2. Contributes an agreed component, integrates it with another team contribution, and uses the shared record to resolve a stated coordination problem. | band_scope_sequence_pending |
| `csta.3A-AP-23` | `u.coding.csta.3a-ap-23` | `3A-AP-23` | 9 / 9 | algorithms-programming | `csta.3A-AP-22`, `csta.3A-AP-15.control-choice` | 1. Creates a text, diagram, recorded demonstration, or AAC-supported record linking a significant program choice to a requirement and an alternative considered.; 2. Identifies the affected code or interface and supplies an example showing the choice's consequence, then corrects an ambiguity found by a reader. | band_scope_sequence_pending |
| `csta.3A-CS-01` | `u.coding.csta.3a-cs-01` | `3A-CS-01` | 9 / 9 | computing-systems | (none; deliberate entry point) | 1. For a supplied embedded-device model, labels the user-facing action and the lower-level sensing, processing, or actuation steps it hides.; 2. Shows how the same useful interface could remain while an internal implementation changes, using a layered diagram or a concrete alternative. | band_scope_sequence_pending, graph_local_entry_point |
| `csta.3A-CS-02` | `u.coding.csta.3a-cs-02` | `3A-CS-02` | 9 / 9 | computing-systems | `csta.3A-CS-01`, `csta.3A-AP-18` | 1. Builds a layered model of an application task such as saving a file, distinguishing application behavior, system-software services, and hardware actions.; 2. Traces requests and returned results between the layers and identifies a detail visible at one level but hidden by an abstraction at another. | band_scope_sequence_pending |
| `csta.3A-CS-03` | `u.coding.csta.3a-cs-03` | `3A-CS-03` | 9 / 9 | computing-systems | `csta.3A-CS-02`, `csta.3A-AP-23` | 1. Turns supplied fault evidence into a decision guide with observable checks, expected results, and branches that distinguish plausible causes and lead to an authorized corrective action or appropriate escalation.; 2. Trials the guide on a second prepared case, carries out a permitted corrective action, verifies the required behavior, and revises an unclear step while retaining stopping points for actions outside the user's authority. | band_scope_sequence_pending |
| `csta.3A-DA-09` | `u.coding.csta.3a-da-09` | `3A-DA-09` | 9 / 9 | data-analysis | (none; deliberate entry point) | 1. Uses supplied conventions to convert an unsigned whole number, a character from a defined table, and pixels from a small monochrome image to bit representations and back.; 2. Shows with a worked example that the interpretation depends on the encoding and flags a value outside the representable range instead of silently changing it. | band_scope_sequence_pending, graph_local_entry_point |
| `csta.3A-DA-10` | `u.coding.csta.3a-da-10` | `3A-DA-10` | 9 / 9 | data-analysis | `csta.3A-DA-09` | 1. Compares two supplied record layouts for a stated retrieval or update task, identifying redundant data, lookup needs, or consistency risks.; 2. Evaluates local and shared storage options under supplied constraints on availability, cost, access control, and collaboration, recording a choice and its remaining tradeoff. | band_scope_sequence_pending |
| `csta.3A-DA-11` | `u.coding.csta.3a-da-11` | `3A-DA-11` | 9 / 9 | data-analysis | `csta.3A-DA-10`, `csta.3A-AP-14` | 1. Uses a documented data set to create an interactive visualization with a purposeful filter, selection, or linked view and appropriate labels and units.; 2. Demonstrates how two view choices help answer a stated question and preserves information needed to interpret the change, including a relevant limitation of the data. | band_scope_sequence_pending |
| `csta.3A-DA-12` | `u.coding.csta.3a-da-12` | `3A-DA-12` | 9 / 9 | data-analysis | `csta.3A-DA-11`, `csta.3A-AP-18` | 1. Selects relevant measured variables, states assumptions, and implements a computational rule representing a proposed relationship between them.; 2. Compares model outputs with observations, records discrepancies, and identifies a condition outside the evidence rather than claiming the model explains every case. | band_scope_sequence_pending |
| `csta.3A-IC-24` | `u.coding.csta.3a-ic-24` | `3A-IC-24` | 9 / 9 | impacts-of-computing | (none; deliberate entry point) | 1. Uses a supplied source packet to identify personal, social, economic, cultural, and ethical consequences of a computing change, distinguishing documented effects from plausible concerns.; 2. Constructs an accessible stakeholder comparison that supports a judgment with evidence and retains a stated tradeoff or disagreement. | band_scope_sequence_pending, graph_local_entry_point, sme_accuracy |
| `csta.3A-IC-25` | `u.coding.csta.3a-ic-25` | `3A-IC-25` | 9 / 9 | impacts-of-computing | `csta.3A-IC-24`, `csta.3A-DA-11`, `csta.3A-AP-21` | 1. Designs or selects test cases that vary a relevant access need or input representation and records differences in outcomes against an explicit fairness or access criterion.; 2. Changes a responsible rule, data treatment, or interface feature, reruns the cases, and reports both the measured improvement and what the check does not establish. | band_scope_sequence_pending |
| `csta.3A-IC-26` | `u.coding.csta.3a-ic-26` | `3A-IC-26` | 9 / 9 | impacts-of-computing | `csta.3A-AP-14`, `csta.3A-DA-12` | 1. Maps two supplied problems from different disciplines onto a shared algorithmic pattern, identifying the inputs, operations, and required outputs in each.; 2. Adapts and traces the algorithm for both contexts and identifies a domain-specific assumption that must be checked rather than transferred automatically. | band_scope_sequence_pending |
| `csta.3A-IC-27` | `u.coding.csta.3a-ic-27` | `3A-IC-27` | 9 / 9 | impacts-of-computing | `csta.3A-AP-22`, `csta.3A-IC-24` | 1. Chooses a collaboration method for a supplied cross-cultural or cross-professional project by considering access, language support, working hours, and task needs stated in the case.; 2. Sets up an accessible shared artifact and a clear contribution or handoff process, then demonstrates how a contributor can participate without being present at the same time. | band_scope_sequence_pending |
| `csta.3A-IC-28` | `u.coding.csta.3a-ic-28` | `3A-IC-28` | 9 / 9 | impacts-of-computing | `csta.3A-AP-20`, `csta.3A-IC-24` | 1. Given an instructor-verified rule summary and a computing case, identifies a protection or incentive it gives a creator and a restriction it places on another use.; 2. Builds a reasoned comparison of effects on innovation using the case evidence, distinguishing the stated rule from a personal judgment about what the rule should be. | band_scope_sequence_pending |
| `csta.3A-IC-29` | `u.coding.csta.3a-ic-29` | `3A-IC-29` | 9 / 9 | impacts-of-computing | `csta.3A-DA-10`, `csta.3A-NI-05` | 1. From a supplied system description, distinguishes information deliberately entered from logs, sensor readings, metadata, or inferences generated during use.; 2. Draws a data-flow map showing a collection point, a recipient or storage location, and a privacy concern tied to a stated user expectation or missing notice. | band_scope_sequence_pending |
| `csta.3A-IC-30` | `u.coding.csta.3a-ic-30` | `3A-IC-30` | 9 / 9 | impacts-of-computing | `csta.3A-IC-29`, `csta.3A-IC-24` | 1. Uses a supplied safety, ethics, or law-related case to compare social and economic effects of two data-use options for distinct affected groups.; 2. Supports a recommendation with case evidence, identifies a safeguard or less intrusive option, and states a remaining disagreement or uncertainty through text, diagrams, or AAC. | band_scope_sequence_pending |
| `csta.3A-NI-04.network-design` | `u.coding.csta.3a-ni-04` | `3A-NI-04` | 9 / 9 | networks-internet | (none; deliberate entry point) | 1. Labels the roles of switches, routers, and servers and traces an addressed message through a supplied topology without treating their jobs as interchangeable.; 2. Compares two network designs under added demand and a stated component failure, identifying a bottleneck or single point of failure and a justified improvement. | band_scope_sequence_pending, code_match_content_mismatch, graph_local_entry_point |
| `csta.3A-NI-05` | `u.coding.csta.3a-ni-05` | `3A-NI-05` | 9 / 9 | networks-internet | `csta.3A-NI-04.network-design`, `csta.3A-DA-10` | 1. In supplied fictional incidents, traces the path from a harmful attachment, deceptive request, or compromised account to the sensitive information at risk.; 2. Classifies the described effect as unauthorized disclosure, alteration, or loss of access and identifies evidence needed before deciding that an incident actually occurred. | band_scope_sequence_pending |
| `csta.3A-NI-06` | `u.coding.csta.3a-ni-06` | `3A-NI-06` | 9 / 9 | networks-internet | `csta.3A-NI-05` | 1. Prioritizes stated threats and sensitive resources in a supplied scenario and matches candidate controls to the specific access or failure paths they address.; 2. Recommends a combination under provided resource constraints, explaining operational effort, feasibility, and an ethical consequence for affected users. | band_scope_sequence_pending |
| `csta.3A-NI-07` | `u.coding.csta.3a-ni-07` | `3A-NI-07` | 9 / 9 | networks-internet | `csta.3A-NI-06`, `csta.3A-AP-21` | 1. Compares two supplied account or device-control designs against the same unauthorized-access scenario and states the assumptions under which each helps.; 2. Walks an authorized user through both designs, including an access need or recovery case, and records a justified usability-security tradeoff. | band_scope_sequence_pending |
| `csta.3A-NI-08` | `u.coding.csta.3a-ni-08` | `3A-NI-08` | 9 / 9 | networks-internet | `csta.3A-NI-07` | 1. For a recommended control, records rollout dependencies, required support, maintenance work, and a recovery path under the supplied system constraints.; 2. Compares adoption with an alternative or deferred option, documenting reduced risk, implementation burden, and a remaining exposure rather than promising complete protection. | band_scope_sequence_pending |
| `csta.3B-AP-08` | `u.coding.csta.3b-ap-08` | `3B-AP-08` | 11 / 11 | algorithms-programming | `csta.3A-DA-12`, `csta.3A-IC-25` | 1. For supplied software and physical-system examples, identifies the AI component, its inputs, its produced output, and the surrounding action or decision.; 2. Distinguishes a search or rule-based approach from a learned model in the examples and shows how an incorrect output could affect the whole system. | band_scope_sequence_pending |
| `csta.3B-AP-10` | `u.coding.csta.3b-ap-10` | `3B-AP-10` | 11 / 11 | algorithms-programming | `csta.3A-AP-14`, `csta.3A-AP-15.control-choice` | 1. Chooses a supplied classic search or sorting algorithm whose preconditions fit a problem and adapts it to a stated record key or comparison rule.; 2. Implements the adaptation and checks ordinary, empty, and relevant duplicate or missing-target cases, documenting a precondition that must still hold. | band_scope_sequence_pending |
| `csta.3B-AP-09` | `u.coding.csta.3b-ap-09` | `3B-AP-09` | 11 / 11 | algorithms-programming | `csta.3B-AP-08`, `csta.3B-AP-10`, `csta.3A-AP-18` | 1. Implements a decision rule, heuristic, or small search that evaluates legal actions in a specified classroom game and returns a legal move.; 2. Plays or simulates contrasting game states against human-selected moves, records the strategy's decisions, and identifies a case where its limited search or scoring can fail. | band_scope_sequence_pending |
| `csta.3B-AP-11` | `u.coding.csta.3b-ap-11` | `3B-AP-11` | 11 / 11 | algorithms-programming | `csta.3B-AP-10` | 1. Compares two candidate algorithms using stated preconditions, representative and boundary cases, and a reasoned check of correctness beyond a single example.; 2. Counts relevant operations and storage as input size changes and uses an explicit clarity criterion to justify a choice; computation cost is evaluated without timing the learner. | band_scope_sequence_pending |
| `csta.3B-AP-13` | `u.coding.csta.3b-ap-13` | `3B-AP-13` | 11 / 11 | algorithms-programming | `csta.3A-AP-18`, `csta.3B-AP-10` | 1. For a supplied terminating recursive function and input, builds a call-stack trace showing arguments, the base case, and pending work at each level.; 2. Completes returned values in the correct order and identifies how a changed input or missing base case affects termination under the function's stated domain. | band_scope_sequence_pending |
| `csta.3B-AP-14` | `u.coding.csta.3b-ap-14` | `3B-AP-14` | 11 / 11 | algorithms-programming | `csta.3A-AP-18`, `csta.3B-AP-13` | 1. Authors at least two cooperating procedures, modules, or objects for a stated problem and records their inputs, outputs, and error expectations.; 2. Integrates the components into a working solution and uses an interface-level test to show that data and responsibility pass between them as specified. | band_scope_sequence_pending |
| `csta.3B-AP-15.patterns` | `u.coding.csta.3b-ap-15` | `3B-AP-15` | 11 / 11 | algorithms-programming | `csta.3B-AP-10`, `csta.3B-AP-14` | 1. Analyzes a supplied multi-part problem such as processing records from several sites and marks repeated transformations, decisions, or data relationships.; 2. Expresses a shared solution with parameters or another appropriate abstraction, instantiates it for contrasting parts, and records an exception that needs separate handling. | band_scope_sequence_pending, code_match_content_mismatch |
| `csta.3B-AP-16` | `u.coding.csta.3b-ap-16` | `3B-AP-16` | 11 / 11 | algorithms-programming | `csta.3B-AP-14`, `csta.3A-AP-20` | 1. Uses supplied documentation and reuse terms to select a library function or classroom API endpoint and passes arguments in the required form.; 2. Integrates the result into an original program and handles a documented error or unavailable-response case using a local fixture or authorized test service. | band_scope_sequence_pending |
| `csta.3B-AP-17` | `u.coding.csta.3b-ap-17` | `3B-AP-17` | 11 / 11 | algorithms-programming | `csta.3A-AP-19`, `csta.3A-AP-22`, `csta.3B-AP-14` | 1. Organizes a project around requirements from a broad audience, design decisions, implementation tasks, validation, and later maintenance, with traceable outputs for each stage.; 2. Uses feedback from a trial to revisit an earlier decision and updates the acceptance criteria and release or maintenance plan instead of treating the first build as final. | band_scope_sequence_pending |
| `csta.3B-AP-18` | `u.coding.csta.3b-ap-18` | `3B-AP-18` | 11 / 11 | algorithms-programming | `csta.3A-NI-08`, `csta.3B-AP-16` | 1. Inspects supplied toy code or a data-flow diagram for a concrete issue such as unchecked input, an embedded pretend secret, or a missing authorization check.; 2. Explains the route from the weakness to a possible compromise and proposes a defensive change plus a relevant safe test, without using real accounts or sensitive data. | band_scope_sequence_pending |
| `csta.3B-AP-19` | `u.coding.csta.3b-ap-19` | `3B-AP-19` | 11 / 11 | algorithms-programming | `csta.3B-AP-14`, `csta.3A-CS-02` | 1. Builds or adapts an application for two supplied runtime or operating-system targets, isolating a platform-specific input, storage, or interface dependency where needed.; 2. Runs the same core behavior checks on both targets and records the platform-specific interaction or access adjustments required for successful use. | band_scope_sequence_pending |
| `csta.3B-AP-20` | `u.coding.csta.3b-ap-20` | `3B-AP-20` | 11 / 11 | algorithms-programming | `csta.3A-AP-22`, `csta.3B-AP-14` | 1. Uses an IDE or equivalent accessible development environment and version control to create a focused change with a meaningful commit and supporting documentation.; 2. Reviews or integrates a teammate's change in a classroom repository, resolves a supplied conflict or coordination issue, and verifies the combined result with the team's agreed checks. | band_scope_sequence_pending |
| `csta.3B-AP-21` | `u.coding.csta.3b-ap-21` | `3B-AP-21` | 11 / 11 | algorithms-programming | `csta.3B-AP-17`, `csta.3B-AP-14` | 1. Derives test cases from explicit design requirements, including normal inputs, boundaries, and invalid or exceptional inputs relevant to the specification.; 2. Records expected and actual results, links failures to the affected requirement, and distinguishes a passing tested case from an untested claim. | band_scope_sequence_pending |
| `csta.3B-AP-22` | `u.coding.csta.3b-ap-22` | `3B-AP-22` | 11 / 11 | algorithms-programming | `csta.3B-AP-21`, `csta.3B-AP-20` | 1. Inspects dependencies in an existing program, specifies the desired new behavior, and predicts at least one existing behavior the change might affect.; 2. Implements the change, runs feature and regression checks, and documents an unintended effect found or a clearly bounded check for the predicted risk. | band_scope_sequence_pending |
| `csta.3B-AP-23` | `u.coding.csta.3b-ap-23` | `3B-AP-23` | 11 / 11 | algorithms-programming | `csta.3B-AP-21`, `csta.3B-AP-18` | 1. Uses a supplied review rubric to inspect correctness, clarity, maintainability, and a relevant security or accessibility property of a program.; 2. Records a finding with a precise code location or behavior example, explains its consequence, and proposes a checkable revision while separating evidence from preference. | band_scope_sequence_pending |
| `csta.3B-AP-24` | `u.coding.csta.3b-ap-24` | `3B-AP-24` | 11 / 11 | algorithms-programming | `csta.3B-AP-19`, `csta.3B-AP-10` | 1. Implements or traces equivalent small solutions in two supplied languages and compares relevant features such as type handling, control constructs, or supported libraries using provided documentation.; 2. Recommends a language for stated task and platform constraints, tying the choice to observed features and acknowledging a relevant tradeoff rather than claiming one language is universally best. | band_scope_sequence_pending |
| `csta.3B-CS-01` | `u.coding.csta.3b-cs-01` | `3B-CS-01` | 11 / 11 | computing-systems | `csta.3A-CS-02` | 1. Classifies supplied situations under process scheduling, memory management, file management, device coordination, or access control and explains the classification with a system diagram.; 2. Traces one application request through the relevant operating-system services and distinguishes those services from the application's own goal. | band_scope_sequence_pending |
| `csta.3B-CS-02` | `u.coding.csta.3b-cs-02` | `3B-CS-02` | 11 / 11 | computing-systems | `csta.3A-CS-02`, `csta.3A-DA-09` | 1. Builds or interprets a simple gate-level circuit in a simulator and completes a truth table connecting its input combinations to its output.; 2. Places the logic circuit within an input-processing-output model with a sensor or switch and an indicator, tracing one signal change across the components. | band_scope_sequence_pending |
| `csta.3B-DA-05` | `u.coding.csta.3b-da-05` | `3B-DA-05` | 11 / 11 | data-analysis | `csta.3A-DA-11`, `csta.3A-DA-12` | 1. Uses computational filtering, grouping, or visualization to investigate a stated question in a multi-variable data set from a supplied complex-system context.; 2. Checks the apparent pattern against a subgroup, alternate scale, or missing-data issue and reports a supported relationship without treating association as a proven cause. | band_scope_sequence_pending, sme_accuracy |
| `csta.3B-DA-06` | `u.coding.csta.3b-da-06` | `3B-DA-06` | 11 / 11 | data-analysis | `csta.3B-DA-05`, `csta.3A-DA-10` | 1. Translates a question or claim into measurable variables and selects a computational collection method with a reasoned sampling or observation plan.; 2. Generates a small consented or simulated data set, records units and provenance, and identifies measurement limits, missing groups, or privacy constraints affecting the claim it can support. | band_scope_sequence_pending |
| `csta.3B-DA-07` | `u.coding.csta.3b-da-07` | `3B-DA-07` | 11 / 11 | data-analysis | `csta.3B-DA-06`, `csta.3A-DA-12` | 1. States a hypothesis and the observations that could challenge it, then evaluates whether a supplied model represents the variables and assumptions needed for that test.; 2. Compares model predictions with separate observations or test conditions, uses the discrepancy to refine a hypothesis or model assumption, and records what remains unresolved. | band_scope_sequence_pending |
| `csta.3B-IC-26` | `u.coding.csta.3b-ic-26` | `3B-IC-26` | 11 / 11 | impacts-of-computing | `csta.3A-IC-25`, `csta.3B-DA-06` | 1. Uses a supplied, dated source set to compare access to a computing resource across contexts, separating available infrastructure from affordability, usable access, and influence over decisions.; 2. Evaluates a proposed allocation or access change from affected groups' perspectives with evidence and identifies a limit in the comparison rather than generalizing about an entire population. | band_scope_sequence_pending, sme_accuracy |
| `csta.3B-IC-27` | `u.coding.csta.3b-ic-27` | `3B-IC-27` | 11 / 11 | impacts-of-computing | `csta.3A-IC-24`, `csta.3A-DA-12` | 1. Extracts an evidence-based change and a social or technical constraint from a supplied history of a computing innovation.; 2. Develops two plausible future scenarios under different assumptions and marks which statements are documented facts, projections, or unresolved uncertainties. | band_scope_sequence_pending, sme_accuracy |
| `csta.3B-IC-28` | `u.coding.csta.3b-ic-28` | `3B-IC-28` | 11 / 11 | impacts-of-computing | `csta.3A-IC-28`, `csta.3A-IC-30` | 1. Reads dated, jurisdiction-labeled rule excerpts or verified summaries and identifies how the stated permissions or obligations affect a supplied software-development or use case.; 2. Builds contrasting positions grounded in that evidence, answers a counterargument using text, a structured visual, recorded speech, or AAC, and separates the current rule from a proposed change. | band_scope_sequence_pending, sme_accuracy |
| `csta.3B-NI-03` | `u.coding.csta.3b-ni-03` | `3B-NI-03` | 11 / 11 | networks-internet | `csta.3A-NI-04.network-design`, `csta.3A-DA-11` | 1. Interprets supplied capacity, traffic-load, and latency observations for a network path and identifies a plausible bottleneck without treating bandwidth and delay as the same quantity.; 2. Varies one factor in a network model, such as offered load or topology, and uses the resulting observations to explain the effect and a remaining limit of the model. | band_scope_sequence_pending |
| `csta.3B-NI-04` | `u.coding.csta.3b-ni-04` | `3B-NI-04` | 11 / 11 | networks-internet | `csta.3A-NI-06`, `csta.3A-NI-07`, `csta.3B-AP-18` | 1. Compares supplied designs using identity verification, permission checks, and protected data storage against the same unauthorized-access scenarios, stating relevant key or account assumptions.; 2. Uses an access matrix and data-flow diagram to show a strength and a remaining exposure in each design and justifies a developer control appropriate to the stated threat. | band_scope_sequence_pending |

## Open questions for the SME

The band-start placement needs grade-sequence review. The following content or
future-item sourcing constraints remain explicit; none has been signed off.

| skill | review focus |
|---|---|
| `csta.3A-IC-24` | Future items must supply dated, checkable evidence for the chosen case rather than asking learners to rely on cultural stereotypes. |
| `csta.3B-DA-05` | SME should verify the eventual data set, contextual claims, and selected statistical treatment; causal conclusions are explicitly limited. |
| `csta.3B-IC-26` | Future item sources must support the selected global comparison and avoid treating location as a proxy for individual ability or preference. |
| `csta.3B-IC-27` | An SME must check historical source material in future items. Forecasts are scenarios, not factual claims about what will happen. |
| `csta.3B-IC-28` | Legal source accuracy and currency must be checked when items are authored; no particular law is asserted here. |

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
- The slice's authored mapping contains 55 new skills, 3 existing completions, and 58 entry IDs. Every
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

- **Block C-HS-1, resolved:** the new `3A-CS-03` guide assessed diagnosis and escalation without demonstrating a repair path. I revised the draft description and both evidence statements to require an authorized corrective action, a trial on another prepared case and verification of the required behavior. The guide still stops at actions outside the learner’s authority.

I inspected every new description and evidence statement against its linked universe descriptor, all 20 completion records against the baseline descriptions, and the seven unchanged code/content mismatches. The full-file comparison found no contiguous eight-word copy in 105 new descriptions or 210 new evidence statements; the highest description-to-descriptor similarity was 0.296 before the scope repair. I also checked exact code references, universe and skill grades, sub-domains, graph-local entry points, prerequisites, K–2 response access, later communication alternatives and absence of timed learner pressure.

After the fixes, a parsed source comparison confirmed that all protected fields and metadata in the three existing coding graphs remain unchanged and all seven mismatched old skills remain wholly untouched. A source-based recount found 120 of 120 in-scope entries complete under the skill-layer contract: 62 K–8 and 58 HS. Both expansion graphs remain draft. The package build passed and all 14 package tests passed. The integrator retains ownership of the next catalogue and full coverage/quality regeneration.

## Integrated skill-layer result

The final regenerated catalogue and coverage report show **complete 58 of 58 universe entries** at the skill layer for this slice. The coordinated consumer rebuild, checks, and remaining CI-only verification are recorded in [the Wave 2 closeout](wave2-closeout.md). This result does not establish item or lesson completeness, human SME approval, or production readiness.
