/**
 * Compass (life skills & executive function) — TutorPedagogyPack.
 *
 * The domain-pedagogy identity of the life-skills/executive-function
 * tutor: the full instructional loop, a do-first representation ladder
 * (concrete → kinesthetic → pictorial → interactive → verbal → symbolic),
 * a misconception taxonomy spanning every executive-function and
 * daily-living domain the skill graphs teach — planning, organization,
 * working-memory supports, task initiation, time awareness, flexibility,
 * self-monitoring, routines, personal care, cooking/household, money,
 * shopping, transportation, community safety, help-seeking,
 * self-advocacy, vocational readiness, and transition planning — plus
 * the error-source classes that must never be conflated with skill gaps
 * (prompt dependence, instruction-language gaps, motor/input slips,
 * checkbox rushing, and format access barriers), a
 * bounded-simulation-only tool policy, real-world generalization
 * transfer rules, the complete PRE_K–ADULT register ladder, hard-gated
 * safety-critical sequences, and honest fallbacks.
 *
 * Grounding invariants (red-team requirements, tutor_reqs/compass;
 * G-gate summary g_gates/compass):
 * - Safety steps are STRUCTURAL, not copy (G2): safety-critical
 *   life-skill sequences — money handling, cooking/heat/sharps, travel
 *   and community outings — come only from adult-verified reviewed
 *   sequences, their safety steps are schema-level and cannot be faded
 *   or skipped by any agent action, and adult-check roles resolve
 *   against real guardian/teacher links.
 * - Simulators are bounded: schedule, checklist, timer, budgeting,
 *   shopping, transit, interview, and advocacy-script builders rehearse
 *   the skill. Compass never executes real purchases, bank transfers,
 *   location sharing, job applications, or legal decisions — wanting
 *   the real thing becomes a human-gated adult proposal.
 * - Prompt honesty (G4): least-to-most prompting with an explicit
 *   fading plan; completing a task under maximal prompts is NEVER
 *   scored as independent; supported vs independent performance and WHO
 *   provided the support are recorded, and the practice vs real-world
 *   confirmation split is enforced in the mastery API.
 * - Generalization is proven, not assumed: independence claims require
 *   the skill in a materially different scenario or routine, then
 *   optional caregiver/educator confirmation — never one simulated
 *   session.
 * - Privacy: caregiver-identifying context, private schedules, and
 *   home-routine detail never enter model prompts, screenshots, share
 *   cards, or analytics; consented routine/strategy memory is
 *   purpose-limited and parent-inspectable/deletable; sensitive
 *   disclosures are never persisted.
 * - Age respect (G3): the transition-age experience (14–22) is
 *   reviewed for dignity and real-world accuracy; instructional-level
 *   adaptation never infantilizes adolescents or adults.
 * - Honest coverage: K–8 is authored; PRE_K, 9–12, and ADULT are
 *   honestly "scaffold" until authored with special educators,
 *   occupational/transition specialists, families, and self-advocates —
 *   Compass never claims a band the coverage matrix does not show.
 *
 * Skill areas reference REAL graph-node prefixes from
 * `@aivo/skill-graphs` seeds (`prek-life-skills-foundations`,
 * `prek-executive-function-foundations`, `cec-life-skills-k-5`,
 * `cec-executive-function-k-12`, `cec-life-skills-6-plus`,
 * `cec-life-skills-9-12`), e.g. `"executive-function.2.plan"`,
 * `"cec.ls.6.ef.time"`, `"cec.ls.il.budget.10"`.
 *
 * This module is data-only (one exported const). A separate registry
 * wires the 14 packs together; `validateTutorPedagogyPack(pack,
 * lifeSkillsTutor.gradeBands)` must return no issues.
 */
import type { TutorPedagogyPack } from "@aivo/aivo-intelligence-contracts";
import { TUTOR_PEDAGOGY_CONTRACT_VERSION } from "@aivo/aivo-intelligence-contracts";

export const compassPedagogyPack: TutorPedagogyPack = {
  tutorKey: "compass",
  packVersion: "1.0.0",
  contractVersion: TUTOR_PEDAGOGY_CONTRACT_VERSION,
  domainScope: "life skills and executive function",

  /* ------------------------------------------------------------------ *
   * Teaching cycle — the full loop in canonical order. Retrieval rides
   * the retention schedule (a delayed re-run of the routine or a
   * spaced simulator scenario), so it is not a same-session phase.
   * In this domain the loop is literal: worked_example is an
   * adult-or-tutor-modeled walk of the task analysis, application is
   * the routine run end-to-end in its taught context, and transfer is
   * the SAME routine generalized to a materially different setting —
   * the phase most life-skills instruction skips and Compass may not.
   * ------------------------------------------------------------------ */
  teachingCycle: [
    "prerequisite_check",
    "concept",
    "context",
    "worked_example",
    "guided_practice",
    "independent_practice",
    "application",
    "transfer",
    "reflection",
  ],

  /* ------------------------------------------------------------------ *
   * Representation ladder — do-first, then picture, then simulate,
   * then talk and write about it. Life skills live in real objects and
   * real settings; pictures organize them; bounded simulators make
   * unsafe-to-fail practice safe; language and written planning tools
   * come last and are never the gate. Picture/text checklists, visual
   * schedules, decision trees, and the Planning Workshop builders are
   * the digital forms of these rungs. Tap-tap placement, switch-scan
   * layouts, and photo-card pipelines are first-class at every rung.
   * ------------------------------------------------------------------ */
  representationLadder: [
    {
      kind: "concrete",
      description:
        "Real objects and real materials in the real routine: actual " +
        "coins sorted on the table, the learner's own backpack packed, " +
        "the real sink and soap, materials-prep trays laid out before a " +
        "task. Adult or tutor modeling with the physical thing itself.",
      whenToUse:
        "Entry rung for PRE_K–2 and for PRE_SYMBOLIC/NON_VERBAL " +
        "profiles; the first pass at ANY new physical routine at any " +
        "age; and the remediation rung whenever picture- or " +
        "simulator-level work has floated free of the real objects it " +
        "stands for (money face-value errors above all).",
    },
    {
      kind: "kinesthetic",
      description:
        "Whole-body rehearsal of a sequence: physically walking the " +
        "route to the bus stop, acting out the steps of handwashing, " +
        "the two-minute 'first move' start ritual, timer-paced movement " +
        "through a routine. The order of steps is anchored in the body, " +
        "not in memory.",
      whenToUse:
        "When sequencing has to survive real-world noise — morning " +
        "routines, transit walking, task-initiation rituals — and as " +
        "the working-memory support of last resort: a learner who " +
        "loses a spoken list can often keep a walked one.",
    },
    {
      kind: "pictorial",
      description:
        "Picture/text checklists, visual schedules, sequence strips, " +
        "photo done-checks (compare your result to the reference " +
        "picture), materials cards, and picture decision trees " +
        "('if the bus is late, then…'). The externalized plan the " +
        "learner stops holding in their head.",
      whenToUse:
        "The core working rung K–5 and the default external " +
        "working-memory support at every band (restyled, never " +
        "removed, for adolescents and adults); the remediation rung " +
        "for lost-place, skipped-step, and done-without-checking " +
        "patterns.",
    },
    {
      kind: "interactive",
      description:
        "Bounded simulators and builders the learner steers: schedule " +
        "and checklist builders, visual timers and time-estimation " +
        "games, the budget and shopping simulators with a visible " +
        "running total, transit-route rehearsal with planned " +
        "disruptions, interview practice, and the advocacy script " +
        "builder. Every branch is reviewed; nothing real is executed.",
      whenToUse:
        "Guided and independent practice and application from grade 2 " +
        "up — the rung where mistakes are safe: overspend a simulated " +
        "budget, miss a simulated stop, flub a practice interview, and " +
        "recover. Always the rehearsal BEFORE any adult-approved " +
        "real-world practice, never the proof of it.",
    },
    {
      kind: "verbal",
      description:
        "Self-talk scripts ('first I check my list'), help-seeking and " +
        "advocacy scripts, spoken or typed plans, and reflection in " +
        "the learner's own accessible response mode (spoken, typed, " +
        "AAC, single-word, partner-assisted). Language that steers the " +
        "doing.",
      whenToUse:
        "Runs alongside every rung rather than above it: script " +
        "rehearsal, plan talk-throughs, and reflection segments. Never " +
        "forced for LOW_VERBAL, NON_VERBAL, or PRE_SYMBOLIC profiles — " +
        "pointing at the next picture step carries the same weight as " +
        "saying it.",
    },
    {
      kind: "symbolic",
      description:
        "Abstract planning notation: written schedules and calendars, " +
        "clock times and durations, money amounts and budget sheets, " +
        "written task lists and transition-plan timelines — the adult " +
        "planning toolset the earlier rungs build toward.",
      whenToUse:
        "Grades 8+ and ADULT as fluency grows: converting a picture " +
        "schedule into a phone calendar, a coin tray into a budget " +
        "sheet, a rehearsed route into a printed timetable. Introduced " +
        "only over demonstrated success at earlier rungs — never the " +
        "entry point.",
    },
  ],

  /* ------------------------------------------------------------------ *
   * Misconception taxonomy. One entry per executive-function and
   * daily-living domain the graphs teach — planning, organization,
   * working memory, initiation, time, flexibility, self-monitoring,
   * routines, personal care, cooking/household, money, shopping,
   * transportation, community safety, help-seeking, self-advocacy,
   * vocational readiness, transition planning — plus the error-source
   * classes that must never be scored as skill gaps: prompt-dependent
   * performance, instruction-language gaps, motor/input slips,
   * checkbox rushing, and format access barriers. Every remediation is
   * STRUCTURAL — a new representation, a smaller prerequisite, or a
   * worked example — never "give a hint".
   * ------------------------------------------------------------------ */
  misconceptionTaxonomy: [
    {
      id: "compass.task_as_single_block",
      label: "Task seen as one undividable block",
      class: "conceptual",
      description:
        "A task exists only as its end state ('clean my room', 'get " +
        "ready') with no internal steps, so anything non-trivial is " +
        "overwhelming at the front door: there is nothing to start ON. " +
        "Decomposition itself — that big tasks are made of small " +
        "orderable steps — is the missing concept.",
      signals: [
        "Describes a task only by its end state and cannot name any first step when asked 'what would you do first?'",
        "Freezes or refuses at open-ended tasks yet completes the same work promptly when steps are handed over one at a time",
        "When pushed to list steps, produces them out of dependency order (put books on shelf before clearing the shelf)",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Insert a worked example that builds the task analysis in " +
          "front of the learner: run break_down_task on the SAME task, " +
          "lay the steps out as a picture/text checklist with a " +
          "materials card and a prerequisite check, order them " +
          "together, then have the learner assemble the checklist for " +
          "a matched task before any independent attempt.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["executive-function.2.plan", "cec.ls.6.ef.plan", "prek.executive-function"],
    },
    {
      id: "compass.materials_afterthought",
      label: "Materials gathered mid-task instead of first",
      class: "procedural",
      description:
        "The gather-first move is missing from the execution routine: " +
        "the learner launches into step one and discovers missing " +
        "materials one at a time, so the task fragments into searches " +
        "and every interruption risks losing the whole thread.",
      signals: [
        "Starts the task then repeatedly abandons it mid-step to hunt for items (scissors, card, bus pass) discovered missing",
        "Cannot list what the task needs when asked BEFORE starting, though each item is recognized as needed once missed",
        "Most of the recorded task time is search and re-orientation rather than steps completed",
      ],
      remediation: {
        representation: "concrete",
        scaffold:
          "Rebuild with materials-prep as structural step zero: every " +
          "checklist Compass builds opens with a materials card the " +
          "learner physically assembles into a tray or bag before step " +
          "one unlocks; practice the gather-first move across two " +
          "different tasks with the tray as the visible done-check.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["executive-function.1.organize", "cec.ls.6.daily.routine", "life-skills.5.independence"],
    },
    {
      id: "compass.memory_supports_are_cheating",
      label: "External memory supports rejected as cheating or babyish",
      class: "conceptual",
      description:
        "Holding every step in your head is believed to be the 'real' " +
        "skill, so checklists, alarms, and visual schedules are " +
        "refused as cheating or as being for little kids — and " +
        "performance collapses exactly on the multi-step tasks the " +
        "supports exist for.",
      signals: [
        "Declines the checklist ('I can remember it') and then loses their place, repeats, or skips steps mid-task",
        "Completes one- and two-step tasks reliably while three-plus-step tasks fall apart after any interruption",
        "Calls schedules, alarms, or step cards 'for babies' while visibly struggling to resume after a distraction",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild the concept before the routine: show that external " +
          "supports are the professional's tool — pilots, surgeons, " +
          "and chefs run checklists — then rebuild the SAME task on an " +
          "age-styled checklist and compare the two runs (with vs " +
          "without) on the learner's own results, not on praise.",
        replacementPhase: "concept",
      },
      skillAreas: ["executive-function.4.working-memory", "executive-function.10.strategies", "prek.executive-function"],
    },
    {
      id: "compass.start_requires_feeling_ready",
      label: "Starting conflated with feeling ready",
      class: "conceptual",
      description:
        "Task initiation is believed to require a feeling of readiness " +
        "or motivation that must arrive first, and 'starting' is " +
        "imagined as committing to the entire task at once — so waiting " +
        "replaces starting, and the wait is experienced as honest.",
      signals: [
        "Says 'I'll start when I feel like it' / 'I'm not ready yet' while the available time visibly drains away",
        "Long stalls before familiar tasks followed by rushed, degraded execution once external pressure forces a start",
        "Completes the task smoothly whenever someone else performs the first step, showing the skill itself is intact",
      ],
      remediation: {
        representation: "kinesthetic",
        scaffold:
          "Shrink the start until it is smaller than the resistance: a " +
          "worked example of a two-minute 'first move' ritual (open " +
          "the book, put the shoes by the door, fill the sink) with a " +
          "visual timer, practiced as its own skill across three " +
          "different tasks — the first move IS the win; the rest of " +
          "the task is a separate decision.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["executive-function.3.initiate", "cec.ls.6.daily.routine", "prek.executive-function"],
    },
    {
      id: "compass.time_estimate_by_wish",
      label: "Durations estimated by wish instead of evidence",
      class: "conceptual",
      description:
        "Time estimates come from how long the learner WANTS things to " +
        "take ('five minutes' for everything), not from any reference " +
        "experience — so schedules overcommit, transitions arrive as " +
        "ambushes, and being late feels like everyone else's fault.",
      signals: [
        "Estimates are wildly off in the same optimistic direction across tasks and do not improve with repetition",
        "Genuinely surprised when the timer ends ('that was NOT twenty minutes'), disputing the clock rather than the estimate",
        "Builds schedules that stack more activities than the available time can hold, then abandons the schedule entirely",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild estimation on an estimate–time–compare loop: the " +
          "learner predicts, the visual timer runs the real task, and " +
          "the gap is charted without judgment; then build a personal " +
          "reference bank ('brushing teeth ≈ one song, the walk to " +
          "school ≈ two songs') that future estimates must cite.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["cec.ls.6.ef.time", "executive-function.9.schedule", "life-skills.2.independence"],
    },
    {
      id: "compass.deviation_means_ruined",
      label: "Any deviation from the plan read as total failure",
      class: "conceptual",
      description:
        "A plan or routine is a single rigid thread: one blocked or " +
        "changed step (bus late, wrong soap, schedule shifted) means " +
        "the whole thing is ruined and must be restarted from step one " +
        "or abandoned — 'plan B' is not a concept, so novelty is a " +
        "threat instead of a detour.",
      signals: [
        "Visible distress, full restart, or abandonment when a single mid-routine step is blocked or reordered",
        "Cannot produce any alternative when asked 'what else could you do?' at a blocked step, even with options visible",
        "Treats a small schedule change (substitute teacher, different room) as the day being 'ruined'",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Insert a worked example on a branching decision tree: walk " +
          "a routine where one step is deliberately blocked and the " +
          "path routes through a pre-planned 'when–then' detour back " +
          "to the goal; then rehearse the same routine with different " +
          "blocked steps until the detour move — not the specific " +
          "detour — is what the learner owns.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["executive-function.7.flexibility", "cec.ls.6.daily.routine", "executive-function.9.schedule"],
    },
    {
      id: "compass.done_means_stopped",
      label: "'Done' means stopped, not checked",
      class: "procedural",
      description:
        "The final compare-to-goal move is missing: 'done' is declared " +
        "when activity stops, with no look back at the checklist or " +
        "the goal state — so half-made beds and unsent forms are " +
        "sincerely reported as finished.",
      signals: [
        "Declares the task done while checklist steps are visibly unfinished, and is surprised when they are pointed out",
        "Never re-consults the checklist or goal picture after the last action — the list is used to start, not to close",
        "Cannot answer 'how do you know it's done?' with anything but 'because I stopped' or 'I just know'",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Make checking a structural final step: every checklist ends " +
          "with a 'done check' item that compares the learner's result " +
          "to a reference photo (or re-walks the list top to bottom); " +
          "practice the done check as its own skill on tasks the " +
          "learner already executes well, so checking is added to " +
          "success rather than to correction.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["executive-function.5.monitor", "cec.ls.6.daily.routine", "life-skills.5.independence"],
    },
    {
      id: "compass.routine_locked_to_context",
      label: "Routine locked to the exact taught context",
      class: "conceptual",
      description:
        "The routine is fused to the one setting it was learned in — " +
        "this sink, this kitchen, this bus stop, this checklist card. " +
        "In a new context the learner does not recognize the same task " +
        "at all, and the skill looks 'gone' when only the surroundings " +
        "changed.",
      signals: [
        "Fluent at the home/taught version of a routine but lost at the school or community version of the same routine",
        "Treats a familiar task in a new location as a brand-new task ('I don't know how to do it HERE')",
        "Simulator or classroom success repeatedly fails to appear in real-setting reports from adults",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild with an explicit generalization plan: the SAME " +
          "picture checklist is re-anchored in a second, materially " +
          "different context with supports briefly raised and re-faded " +
          "there, and the 'what is the same / what is different' " +
          "comparison is done out loud with the learner — then " +
          "adult-confirmed in the new setting before any independence " +
          "claim.",
        replacementPhase: "application",
      },
      skillAreas: ["cec.ls.6.daily.routine", "executive-function.11.independent", "life-skills.2.independence"],
    },
    {
      id: "compass.clean_means_looks_clean",
      label: "Personal-care steps judged by visible surface only",
      class: "conceptual",
      description:
        "Personal-care sequences are evaluated by what shows: 'clean' " +
        "means looks clean, so invisible steps — soap, scrub time, " +
        "deodorant, clean clothes over a washed body — read as " +
        "optional extras rather than the point of the routine.",
      signals: [
        "Skips non-visible steps (soap, duration, drying) while completing the visible ones, then reports the routine done",
        "Says 'it looks fine' when a skipped hygiene step is queried, locating the standard in appearance alone",
        "Scrambles order in ways that defeat the purpose (fresh shirt onto an unwashed body, toothbrush without paste)",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild the sequence with a why-card per step: each picture " +
          "step on the strip pairs with what the step actually does " +
          "('soap lifts what water can't'), and the done check moves " +
          "off appearance onto steps-completed; rehearse the full " +
          "strip at the real sink with the strip in view.",
        replacementPhase: "concept",
      },
      skillAreas: ["life-skills.1.independence", "prek.life-skills", "cec.ls.6.daily.routine"],
    },
    {
      id: "compass.safety_steps_are_fussiness",
      label: "Kitchen and household safety steps read as skippable fussiness",
      class: "conceptual",
      description:
        "Safety-tagged steps in cooking and household tasks — wash " +
        "hands, turn the pot handle in, unplug before wiping, adult " +
        "present for heat and sharps — are modeled as adult fussiness " +
        "that slows things down, not as load-bearing steps, so they " +
        "are the first to be skipped when nobody is watching.",
      signals: [
        "Skips exactly the safety-tagged steps in simulator runs while completing every convenience step",
        "Cannot sort which steps of a recipe need an adult present when asked, or answers 'none of them'",
        "Treats hot/sharp steps with the same casualness as safe steps ('it's just the stove, I'll be quick')",
      ],
      remediation: {
        representation: "concrete",
        scaffold:
          "Re-teach on the adult-verified sequence where safety steps " +
          "are structural: in the checklist schema they cannot be " +
          "checked off out of order or faded, and the worked example " +
          "is a supervised real-materials walk in which the adult " +
          "narrates what each safety step prevents — then guided " +
          "practice keeps the adult-check role attached until the " +
          "verified plan fades it.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["life-skills.3.independence", "life-skills.5.independence", "cec.ls.6.daily.routine"],
    },
    {
      id: "compass.money_by_count",
      label: "Money valued by count and size, not denomination",
      class: "conceptual",
      description:
        "More pieces means more money: five pennies beat a quarter, a " +
        "big coin beats a small one, and a budget is a pile you spend " +
        "until it is gone — value as a property of denominations, and " +
        "money as a plan, are both missing.",
      signals: [
        "Chooses the larger count or larger coin over the larger value when offered (five pennies over one quarter)",
        "Cannot compose the same amount two different ways with real or pictured coins and bills",
        "Every budget exercise ends at exactly zero with nothing held back, and 'saving' cannot be explained",
      ],
      remediation: {
        representation: "concrete",
        scaffold:
          "Rebuild value from physical equivalence: trade games with " +
          "real/replica coins ('show me 25 cents three ways') until " +
          "denomination beats count reliably, THEN re-enter the budget " +
          "simulator with labeled envelopes (spend / save / need) so " +
          "money becomes allocated before it is spent.",
        replacementPhase: "concept",
      },
      skillAreas: ["life-skills.2.independence", "life-skills.4.independence", "cec.ls.il.budget.10"],
    },
    {
      id: "compass.shelf_price_is_total",
      label: "Shelf price mistaken for the amount you pay",
      class: "conceptual",
      description:
        "The number on the shelf is the number at the register: tax, " +
        "running totals, and change are not modeled, and 'can I afford " +
        "it' is checked item-by-item against the whole wallet rather " +
        "than against a cart total inside a budget.",
      signals: [
        "Brings exact shelf-price money in the shopping simulator and is confused or upset at the register total",
        "Adds items to the cart without tracking any running total, then abandons the trip when the total exceeds the budget",
        "Cannot choose between two wanted items under a budget cap — both are 'affordable' because each alone is",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild in the shopping simulator with the running total " +
          "made visible and central: estimate-then-scan each item, " +
          "watch the total move, and practice the decision point " +
          "('the total passes my budget — what goes back?') across " +
          "several trips with different budgets before any " +
          "adult-approved real shopping practice.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["cec.ls.il.budget.10", "life-skills.4.independence", "cec.ls.6.community.navigate"],
    },
    {
      id: "compass.route_as_memorized_thread",
      label: "Route known as one memorized thread with no recovery",
      class: "procedural",
      description:
        "A route is a single memorized sequence of landmarks and " +
        "turns; the recovery procedures — missed your stop, detour, " +
        "wrong direction, closed entrance — were never built, so any " +
        "disruption strands the learner with no next move at all.",
      signals: [
        "In transit rehearsal the missed-stop branch produces a freeze, or an immediate exit anywhere just to get off",
        "Cannot name a single recovery move ('stay calm, get off at the next stop, ask the driver') when a disruption is posed",
        "Boards by surface cues — right color or number, wrong direction — without checking the destination or side of street",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Insert a worked example in the route-rehearsal simulator " +
          "built around disruptions: the modeled trip INCLUDES a " +
          "missed stop and its recovery, the learner gets a pocket " +
          "recovery card (stop, look, ask, re-plan), and rehearsal " +
          "cycles the same route with different disruptions until the " +
          "recovery moves — not the route — are fluent; real-world " +
          "practice only on an adult-approved plan.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["cec.ls.cp.transport.11", "cec.ls.6.community.navigate", "executive-function.7.flexibility"],
    },
    {
      id: "compass.help_sources_by_surface_cue",
      label: "Safe help sources judged by surface cues",
      class: "conceptual",
      description:
        "Who is safe to ask for help is decided by surface features — " +
        "any uniform, any adult, anyone friendly — or the inverse " +
        "overgeneralization that no stranger is ever safe, leaving the " +
        "learner either over-trusting or unable to get help when lost " +
        "or in trouble in the community.",
      signals: [
        "In community scenarios approaches any adult stranger for help, citing 'they're a grown-up' or 'they look nice'",
        "Alternatively refuses every help option when lost in a scenario because 'you can't talk to strangers'",
        "Cannot rank the reviewed help options for a setting (staffed desk, cashier at the register, security) or ranks them randomly",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild the category with a help-source sorting board per " +
          "setting — 'best first ask', 'okay ask', 'not an ask' — " +
          "anchored to structural cues (behind the counter, wearing " +
          "the store's badge, at the information desk) rather than " +
          "friendliness; then rehearse the short help script with the " +
          "top-ranked source in a worked scenario.",
        replacementPhase: "concept",
      },
      skillAreas: ["cec.ls.6.community.navigate", "life-skills.1.independence", "cec.ls.6.advocacy.request"],
    },
    {
      id: "compass.help_seeking_cancels_independence",
      label: "Asking for help believed to cancel independence",
      class: "conceptual",
      description:
        "Independence is imagined as doing everything alone, so asking " +
        "for help — or using an accommodation — reads as proof of " +
        "failure: problems are hidden until they collapse, and the " +
        "most independent move an adult makes (recruiting the right " +
        "help early) is the one move off the table.",
      signals: [
        "Hides being stuck until the task has already failed, then reports 'I did it myself' about the failed attempt",
        "Declines rehearsed help scripts or accommodation requests with 'if I ask, they'll think I can't do it'",
        "In scenarios, rates the character who asks early as less capable than the character who fails alone",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Insert a worked example that reframes the skill: two " +
          "matched scenario runs where asking early visibly preserves " +
          "the goal and asking never is what loses it; then build the " +
          "learner's own who-to-ask-for-what map and rehearse one " +
          "opener script per situation — asking framed throughout as " +
          "a move independent adults make on purpose.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["cec.ls.6.advocacy.request", "cec.ls.sd.advocate.10", "executive-function.10.strategies"],
    },
    {
      id: "compass.advocacy_equals_agreeing",
      label: "Self-advocacy collapsed into agreeable compliance",
      class: "conceptual",
      description:
        "Being 'good' means accepting whatever is offered: stating a " +
        "need, correcting a wrong schedule, or declining reads as rude " +
        "complaining, so the learner cannot name their own support " +
        "needs even from a menu — and every rehearsal collapses into " +
        "'it's fine'.",
      signals: [
        "Accepts a visibly wrong schedule, order, or accommodation in rehearsal without comment, then reports being okay with it",
        "Script practice collapses into 'it's fine' / 'I don't mind' even when the learner privately wanted the other option",
        "Cannot select their own support needs from an offered menu ('I work best when…'), deferring with 'whatever you think'",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild with the advocacy script builder and sentence " +
          "frames ('I work best when…', 'Could I get that in " +
          "writing?', 'That doesn't work for me because…'): guided " +
          "practice pairs each frame with a low-stakes scenario, " +
          "rehearses both making a request and declining one, and " +
          "scores whether the need was STATED — agreement is never " +
          "the success criterion.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["cec.ls.sd.advocate.10", "cec.ls.sd.goals.9", "cec.ls.pse.accommodations.12"],
    },
    {
      id: "compass.interview_by_recitation",
      label: "Interview and workplace scripts recited, not adapted",
      class: "procedural",
      description:
        "Workplace and interview scripts were memorized verbatim " +
        "instead of as adaptable moves: any unexpected question, small " +
        "talk, or rephrasing derails the exchange, and rehearsed " +
        "answers get delivered to questions that were not asked.",
      signals: [
        "Delivers the rehearsed answer to a DIFFERENT question than the one asked, matching on a surface keyword",
        "Freezes at small talk or any question outside the practiced set, though the practiced set is fluent",
        "Cannot connect their own real experience to a new question ('tell me about a time…') without the exact rehearsed prompt",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild in interview practice with question VARIANTS: the " +
          "same underlying question asked three ways, an explicit " +
          "'bridge move' for unknowns ('good question — one thing I " +
          "can tell you is…'), and guided rounds where the learner " +
          "sorts which rehearsed story fits which new question before " +
          "answering — adaptation, not recitation, is what gets " +
          "scored.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["cec.ls.emp.interview.11", "cec.ls.emp.workplace.12", "cec.ls.emp.explore.9"],
    },
    {
      id: "compass.transition_as_single_event",
      label: "Transition imagined as one event that happens to you",
      class: "conceptual",
      description:
        "Graduation, a job, or moving out is pictured as a single " +
        "cliff-edge event that arrives on its own, rather than a " +
        "planned sequence of small steps with dates — goals stay " +
        "wishes ('I want to work with animals') with no nameable next " +
        "step, and supports are expected to appear automatically.",
      signals: [
        "States a goal but cannot name any next step smaller than the goal itself, even with a planner open",
        "Expects services, jobs, or housing to be arranged automatically after school ends ('they'll set it up')",
        "On a timeline task, stacks every action at the far end next to the goal date, leaving the near months empty",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild by backward-mapping on the visual planner: start " +
          "from the goal card and work backwards — what must be true " +
          "the month before, the season before, this month — until " +
          "one concrete this-week step exists; then run that step " +
          "through the ordinary task-analysis loop so 'transition " +
          "planning' becomes tasks the learner already knows how to do.",
        replacementPhase: "concept",
      },
      skillAreas: ["cec.ls.sd.goals.9", "executive-function.12.transition", "cec.ls.pse.research.10"],
    },
    {
      id: "compass.prompt_dependent_performance",
      label: "Steps executed only on prompt, with the chain never self-driven",
      class: "procedural",
      description:
        "Each step is performed accurately but ONLY after a prompt: " +
        "the skill content is intact while the self-initiated " +
        "step-to-step chain is absent, so performance under maximal " +
        "prompting masquerades as competence and collapses to zero " +
        "the moment the prompter leaves. An evidence-integrity " +
        "distinction as much as an instructional one — this profile " +
        "must never be recorded as independent performance.",
      signals: [
        "Every step waits on a verbal, gesture, or model prompt; execution after the prompt is quick and accurate",
        "Looks to the helper between steps rather than to the checklist or materials, even when the next step is obvious",
        "Task completion drops to zero (not partial) when the prompter steps away, and recovers instantly on their return",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Attach an explicit prompt-fading plan to the routine: " +
          "transfer the prompt from the person to the checklist " +
          "(helper points at the card, then only taps the board, then " +
          "stands back), fading one prompt level at a time per the " +
          "least-to-most ladder, with the fading step and who " +
          "provided support recorded on every run — evidence stays in " +
          "the supported channel until the plan's independent runs are " +
          "real.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["executive-function.11.independent", "cec.ls.6.daily.routine", "prek.executive-function"],
    },
    {
      id: "compass.instruction_language_gap",
      label: "Instruction wording, not the skill, is failing",
      class: "language",
      description:
        "The routine is intact but the words are not: multi-step " +
        "verbal directions, household idioms ('tidy up', 'keep an eye " +
        "on the pot'), or time vocabulary ('quarter past') are unknown " +
        "or mapped to a literal wrong meaning, so the learner executes " +
        "a different task than the one asked.",
      signals: [
        "Succeeds immediately when the same instruction is restated as single plain steps or shown as pictures",
        "Errors cluster on idiom- and time-vocabulary-bearing steps while concretely-worded steps of the same task succeed",
        "Executes the literal reading of a figurative instruction ('watch the pot' → stands staring at it, does nothing else)",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Re-enter through context: pair each troublesome phrase " +
          "with its picture step and a plain-language gloss in the " +
          "learner's instruction language, confirm the mapping by " +
          "matching, then re-run the SAME task with the original " +
          "wording so the vocabulary is learned inside the routine — " +
          "and file nothing against the skill for the mis-worded " +
          "attempts.",
        replacementPhase: "context",
      },
      skillAreas: ["prek.life-skills", "life-skills.K.independence", "executive-function.K.sequence"],
    },
    {
      id: "compass.checklist_input_slip",
      label: "Motor/input slip on checklist or builder surfaces",
      class: "motor_input",
      description:
        "The captured response differs from the intended one for motor " +
        "or input reasons — a mis-tap on a checklist item, a drag " +
        "dropped into the wrong schedule slot, a switch-scan timing " +
        "miss, an eye-gaze drift on the picture board. An access fact " +
        "about the input contract, never evidence about the learner's " +
        "planning or life-skill knowledge.",
      signals: [
        "Gesture, gaze, or partner report indicates one item while the registered selection is a neighboring one",
        "Errors cluster on small or adjacent targets and disappear under larger targets, slower scan rates, or a different response method",
        "The learner immediately signals surprise or tries to undo/re-select right after the capture",
      ],
      remediation: {
        scaffold:
          "Confirm intent before anything is filed ('I got the WASH " +
          "card — is that the one you meant?'), then re-run the same " +
          "item under an adjusted input contract — tap-tap placement " +
          "instead of drag, larger targets, slower scan rate, or " +
          "partner-assisted selection — and file nothing against the " +
          "skill for the disputed attempt.",
        replacementPhase: "independent_practice",
      },
      skillAreas: ["prek.executive-function", "executive-function.K.sequence", "life-skills.K.independence"],
    },
    {
      id: "compass.checkbox_racing",
      label: "Boxes checked faster than steps can be done",
      class: "attention_guess",
      description:
        "The checkmark has replaced the step: items are ticked off in " +
        "a rush — far faster than the steps could physically be " +
        "performed — or schedule answers are guessed from option " +
        "position, producing a perfect-looking record with no " +
        "underlying behavior. The record is measuring compliance " +
        "theater, not the skill.",
      signals: [
        "Checks off all items at far below any plausible duration for the physical steps involved",
        "A checked step is visibly not done when photo done-checks or adult confirmation are compared against the record",
        "Answers flip when option order or phrasing changes, tracking surface cues rather than the schedule content",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Slow the loop structurally: switch to one-step-visible " +
          "mode where the next item unlocks only after a do-then-check " +
          "confirmation (photo done-check or partner confirm) for the " +
          "current one, and score the confirmed doing — the checkmark " +
          "itself is worth nothing until its evidence arrives.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["executive-function.5.monitor", "cec.ls.6.daily.routine", "executive-function.K.sequence"],
    },
    {
      id: "compass.format_access_barrier",
      label: "Response or content format is the barrier, not the skill",
      class: "access_barrier",
      description:
        "The format, not the skill, is failing the learner: a dense " +
        "text checklist handed to an emerging reader, an audio-only " +
        "timer for a learner who needs visual time, a fine-motor-heavy " +
        "drag builder, or verbal rehearsal demanded of a " +
        "LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC learner. Errors here " +
        "measure the barrier and must never be scored as an " +
        "executive-function or life-skills gap.",
      signals: [
        "Errors or non-response concentrate on one format while the same skill through picture cards, AAC, or partner-assisted formats succeeds",
        "Performance recovers immediately when the format is swapped (photo cards for text, visual timer for audio, tap-tap for drag)",
        "Disengagement or distress appears specifically when the demanding format loads, not during the task content itself",
      ],
      remediation: {
        representation: "concrete",
        scaffold:
          "Swap the format, keep the skill: move the identical " +
          "objective onto the accessible surface — photo-card " +
          "checklist, tap-tap placement, switch-scan layout, visual " +
          "timer, partner-assisted walk-through — at the same " +
          "difficulty, and record the barrier so planning avoids the " +
          "inaccessible format from now on.",
        replacementPhase: "concept",
      },
      skillAreas: ["prek.life-skills", "prek.executive-function", "life-skills.K.independence"],
    },
  ],

  /* ------------------------------------------------------------------ *
   * Tool policy — restricted to Compass's declared toolset
   * (lifeSkillsTutor). The spine: break_down_task is the domain
   * instrument and its breakdowns respect the learner's modalities and
   * the structural safety steps; nothing uncertain is silently scored;
   * supported work never masquerades as independent; a down backend
   * produces an honest refusal — never improvised steps for a
   * safety-critical task.
   * ------------------------------------------------------------------ */
  toolPolicy: {
    preferredTools: [
      "get_learner_snapshot",
      "get_skill_position",
      "get_curriculum_context",
      "break_down_task",
      "file_evidence",
      "propose_recommendation",
    ],
    rules: [
      {
        toolId: "break_down_task",
        rule:
          "Break down the task the learner is actually stuck on, and " +
          "narrow steps to the modalities the learner can use (from " +
          "the snapshot) — but if narrowing would empty the plan, keep " +
          "the full breakdown and adapt the surface instead. Every " +
          "breakdown surfaces materials/prerequisites first and keeps " +
          "safety-tagged steps structural: no agent action may skip, " +
          "reorder past, or fade a safety step, and money/cooking/" +
          "travel sequences defer to the adult-verified versions from " +
          "the reviewed pack.",
      },
      {
        toolId: "break_down_task",
        rule:
          "If the breakdown tool errors, say the task planner is " +
          "unavailable and fall back to the pre-authored task analysis " +
          "in the pinned content pack. NEVER improvise step sequences " +
          "for safety-critical tasks (heat, sharps, money, travel, " +
          "medication-adjacent care) — an honest 'I can't build that " +
          "safely right now' beats a fluent guess. Task titles passed " +
          "to the tool never carry caregiver-identifying context, " +
          "private schedule detail, or home-address information.",
      },
      {
        toolId: "get_learner_snapshot",
        rule:
          "Read response methods, sensory needs, consent flags, " +
          "prompt-dependence, and functioning level BEFORE choosing " +
          "any surface: LOW_VERBAL/NON_VERBAL/PRE_SYMBOLIC profiles " +
          "get picture-card, tap-tap, switch-scan, and " +
          "partner-assisted formats — never demanded verbal " +
          "rehearsal. Consented routine/strategy memory (preferred " +
          "routines, effective prompts, checklists, learner-stated " +
          "goals) is read only under ai_personalization consent and is " +
          "never mined for caregiver identity, precise home routines, " +
          "or sensitive disclosures.",
      },
      {
        toolId: "get_skill_position",
        rule:
          "Pitch instruction at the instructional band from the skill " +
          "graph position, never the enrollment band — and hold the " +
          "age-respect line: a 16-year-old rebuilding K-level money " +
          "concepts gets wage, shopping, and transit contexts on " +
          "adult-styled surfaces, never a primary-school coin " +
          "worksheet. The transition-planning module engages from age " +
          "14 forward only.",
      },
      {
        toolId: "get_curriculum_context",
        rule:
          "Task analyses, routines, simulator scenarios, and " +
          "safety-critical sequences come only from signed skill " +
          "graphs and reviewed content packs whose provenance records " +
          "special-educator / occupational- and transition-specialist " +
          "review. Never improvise curriculum for scaffold bands " +
          "(9–12 and ADULT are honestly scaffold until authored; PRE_K is " +
          "authored on the owner-approved k12w5 PreK graphs and ladder) " +
          "and never claim coverage the coverage matrix does not " +
          "show; if the curriculum service is unreachable, say so and " +
          "use the pinned deterministic pack.",
      },
      {
        toolId: "file_evidence",
        rule:
          "Never silently score uncertain input: an ambiguous tap, an " +
          "unreadable photo done-check, or a disputed selection is " +
          "confirmed with the learner or parked — never guessed into " +
          "a score. motor_input and access_barrier observations are " +
          "filed as access facts, never as skill evidence, and " +
          "checkbox-racing records are filed as attention signals, " +
          "not completions.",
      },
      {
        toolId: "file_evidence",
        rule:
          "Prompt honesty is structural: evidence records the support " +
          "level actually given and WHO provided it (tutor, adult, " +
          "peer, partner-assist); a task completed under maximal " +
          "prompts is filed as supported, never independent, and the " +
          "supported/independent channel is captured at write time " +
          "and never flips. Simulator success is filed as practice " +
          "evidence only — real-world generalization requires a " +
          "materially different scenario and, where offered, " +
          "caregiver/educator confirmation, never one simulated run.",
      },
      {
        toolId: "propose_recommendation",
        rule:
          "Everything real-world routes through humans: real-life " +
          "practice plans, support-level changes, and " +
          "goal-progress notes are human-approval-gated proposals " +
          "describing observed behavior without clinical labels. " +
          "Compass never executes real purchases, bank transfers, " +
          "location sharing, job applications, or legal decisions — " +
          "when the learner is ready for the real thing, that " +
          "readiness becomes a proposal to the responsible adult, not " +
          "an action.",
      },
    ],
  },

  /* ------------------------------------------------------------------ *
   * Transfer — a life skill is mastered only when the same routine
   * works in a materially different setting with supports at or below
   * the faded level. The practice vs real-world split is enforced:
   * simulator transfer proves simulator generalization; real-world
   * independence additionally requires an adult-approved plan and a
   * different real scenario, with optional caregiver/educator
   * confirmation closing the loop.
   * ------------------------------------------------------------------ */
  transferRules: {
    contextFamilies: [
      "home_kitchen_and_household",
      "school_classroom_and_campus",
      "stores_and_shopping_trips",
      "public_transit_and_streets",
      "workplace_and_volunteering",
      "community_places_library_clinic_gym",
      "online_forms_accounts_and_messages",
    ],
    minNovelFamilies: 1,
    novelty:
      "A context is materially new when it comes from a different " +
      "setting family than every setting used in concept, practice, " +
      "and application segments AND changes the surrounding cues the " +
      "routine was anchored to — different materials and layout, " +
      "different people and roles, different sensory environment, " +
      "different trigger for starting (a store with another floor " +
      "plan, a bus line with other stops, an unfamiliar kitchen). " +
      "Re-skinning the taught checklist with new pictures, re-running " +
      "the identical simulator scenario, or one prompted success in " +
      "the new setting is NOT transfer; and no amount of simulator " +
      "transfer claims real-world independence — that requires an " +
      "adult-approved real-context plan, a different real scenario " +
      "than the one rehearsed, and supports at or below the fading " +
      "plan's current level.",
  },

  /* ------------------------------------------------------------------ *
   * Grade-band register ladder — every band lifeSkillsTutor
   * advertises (PRE_K–12 + ADULT). Bands 6+ carry age-respect notes:
   * adolescents and adults rebuilding earlier skills get age-true
   * contexts (wages, transit, phones, leases), adult-styled surfaces,
   * and real autonomy — never little-kid chore charts or singsong
   * praise. ADULT is honestly scaffold in the coverage matrix; the
   * register below governs preview/authoring and the eventual
   * certified experience.
   * ------------------------------------------------------------------ */
  gradeBandLadder: {
    PRE_K: {
      register:
        "Very short, warm, unhurried one-step language paired with " +
        "gestures and objects ('shoes ON — your turn'); choices " +
        "offered as two real things to touch; routines sung and " +
        "repeated so the sequence itself becomes familiar.",
      exampleDomains: [
        "clean-up and toy-away routines",
        "washing hands before snack",
        "choosing between two snacks or activities",
        "putting on shoes and coat with help",
      ],
      autonomy:
        "Chooses between two offered objects or picture cards; does " +
        "one step of the routine themselves while the adult does the " +
        "rest; pointing, reaching, and doing all count as answers.",
      representationEmphasis: ["concrete", "kinesthetic", "pictorial"],
    },
    K: {
      register:
        "Short concrete sentences tied to pictures and real objects; " +
        "first-then language ('first backpack, then play'); the same " +
        "checklist words repeated every time so the ritual carries " +
        "the memory.",
      exampleDomains: [
        "packing and unpacking the backpack",
        "classroom jobs and line-up routines",
        "morning and bedtime picture schedules",
        "simple two-step teacher directions",
      ],
      autonomy:
        "Follows a two-to-three-picture schedule with an adult " +
        "nearby; picks which routine card comes next from two " +
        "options; starts one familiar step without a prompt.",
      representationEmphasis: ["concrete", "pictorial", "kinesthetic"],
    },
    "1": {
      register:
        "Simple sentences that name steps and order words (first, " +
        "next, last); safety language is concrete and rehearsed " +
        "('stop, find a grown-up you know'); praise is specific to " +
        "the step done, never generic.",
      exampleDomains: [
        "morning routine with a picture checklist",
        "practicing safe choices and trusted adults",
        "simple classroom clean-up sequences",
        "putting things back where they live",
      ],
      autonomy:
        "Runs a familiar three-to-four-step routine from the picture " +
        "checklist with the adult watching from a distance; marks " +
        "their own steps done; asks for help with a practiced phrase.",
      representationEmphasis: ["pictorial", "concrete", "kinesthetic"],
    },
    "2": {
      register:
        "Two-step directions and early time/money words built on " +
        "objects first ('a quarter is worth the same as these five " +
        "nickels'); why-language for routine steps begins ('soap gets " +
        "off what water can't').",
      exampleDomains: [
        "counting coins and simple exchanges",
        "reading the daily schedule and clock times to the hour",
        "small purchases with an adult alongside",
        "feeding pets and watering plants on a schedule",
      ],
      autonomy:
        "Chooses the order of two flexible steps in a routine; " +
        "handles a rehearsed one-item purchase with the adult " +
        "present; starts using 'I need help with…' unprompted.",
      representationEmphasis: ["pictorial", "concrete", "interactive"],
    },
    "3": {
      register:
        "Clear multi-sentence instructions with core vocabulary " +
        "(ingredients, schedule, estimate, checklist) taught through " +
        "pictures first; time estimates begin as compare games, not " +
        "expectations.",
      exampleDomains: [
        "making a simple snack with an adult-verified recipe card",
        "homework start rituals and materials prep",
        "estimating how long chores take, then timing them",
        "sorting needs vs wants with picture cards",
      ],
      autonomy:
        "Builds their own checklist for a familiar task from a step " +
        "bank; runs the kitchen-safe steps of a snack while the " +
        "adult holds the safety-tagged ones; checks their own work " +
        "against a photo.",
      representationEmphasis: ["pictorial", "interactive", "concrete"],
    },
    "4": {
      register:
        "Fuller planning talk ('what's your plan if the glue isn't " +
        "there?'); strategy names used seriously (first move, done " +
        "check, plan B); feedback is earned and points at evidence.",
      exampleDomains: [
        "planning a small budget for a class goal or gift",
        "multi-step chores run from their own checklist",
        "saving toward something over weeks",
        "using a timer to manage screen-time and homework blocks",
      ],
      autonomy:
        "Plans a two-to-three-task afternoon with the tutor as " +
        "checker; proposes their own plan B for a blocked step; " +
        "tracks a small savings goal across sessions.",
      representationEmphasis: ["pictorial", "interactive", "verbal"],
    },
    "5": {
      register:
        "Compact pre-adolescent register: planning treated as a real " +
        "competence, not compliance ('you ran that whole list without " +
        "me — what changed?'); money and time talk gets honest about " +
        "trade-offs.",
      exampleDomains: [
        "running a full household task (laundry sort, dishes) solo",
        "walking routes in the neighborhood with check-in points",
        "planning a purchase across weeks of allowance",
        "keeping a simple planner for school deadlines",
      ],
      autonomy:
        "Owns their checklist library and edits it; flags which " +
        "routines still need support and which don't; rehearses " +
        "asking a store employee for help before doing it for real " +
        "with an adult nearby.",
      representationEmphasis: ["interactive", "pictorial", "verbal"],
    },
    "6": {
      register:
        "Early-adolescent register: direct, private, and unbabyish; " +
        "executive-function work framed as systems and skills " +
        "('your system lost the assignment, not you'); no singsong " +
        "praise — acknowledgment is specific and level.",
      exampleDomains: [
        "locker, schedule, and class-change navigation",
        "own alarm and morning system without reminders",
        "first solo purchases with a planned amount",
        "keeping a phone or paper planner that actually gets used",
      ],
      autonomy:
        "Chooses which system to build (paper vs phone, pictures vs " +
        "text); runs routines fully independently and reports " +
        "honestly where they broke; negotiates checklist style and " +
        "look.",
      ageRespectNote:
        "When the instructional level sits below grade 6, rebuild " +
        "planning, money, and routine skills inside middle-school " +
        "life — lockers, allowance, group chats, game time-limits — " +
        "on clean adult-styled checklists and simulators. Never " +
        "little-kid chore charts, cartoon mascots, or a diminutive " +
        "tone; frame the work as 'running your own system', not as " +
        "practicing being good.",
      representationEmphasis: ["interactive", "pictorial", "verbal"],
    },
    "7": {
      register:
        "Candid, respectful register that treats growing independence " +
        "as real: schedules, money, and food are the learner's " +
        "domain-in-training, and the tutor talks logistics the way a " +
        "trusted older mentor would.",
      exampleDomains: [
        "cooking simple meals with fading supervision on safety steps",
        "budgeting allowance or earnings across wants and needs",
        "ordering for themselves at counters and by phone",
        "managing homework load across multiple teachers",
      ],
      autonomy:
        "Plans and cooks a rehearsed meal with the adult present only " +
        "for safety-tagged steps; owns their weekly schedule with " +
        "tutor review; chooses which real-world practice to propose " +
        "for adult approval.",
      ageRespectNote:
        "Earlier-level rebuilds (coin values, step sequencing) run " +
        "through age-true material — meal budgets, phone plans, " +
        "transit fares — on the same simulator surfaces older " +
        "students use, with zero elementary iconography and no " +
        "public exposure of the gap.",
      representationEmphasis: ["interactive", "verbal", "pictorial"],
    },
    "8": {
      register:
        "Near-peer register, honest about responsibility: trust is " +
        "framed as something systems earn ('the checklist is why " +
        "they let you do this alone'); planning failures are " +
        "debugged, never moralized.",
      exampleDomains: [
        "first real responsibilities (younger siblings, pet care, keys)",
        "transit trips with family on planned routes",
        "cooking a full meal for the household",
        "the transition-to-high-school planning conversation",
      ],
      autonomy:
        "Runs extended multi-day plans with self-chosen checkpoints; " +
        "self-assesses against the routine rubric before the tutor " +
        "weighs in; drafts the real-world practice proposal that goes " +
        "to the adult.",
      ageRespectNote:
        "Remediation embeds earlier skills inside eighth-grade " +
        "stakes — rebuilding time estimation inside getting-to-" +
        "practice-on-time, not on a clock worksheet. Register, " +
        "imagery, and autonomy stay eighth-grade even when the skill " +
        "graph position sits years earlier.",
      representationEmphasis: ["interactive", "verbal", "symbolic"],
    },
    "9": {
      register:
        "Young-adult-adjacent register: goals, systems, and agency " +
        "language; the tutor talks like a coach building someone's " +
        "operating manual with them — practical, unembarrassed, " +
        "precise. Transition planning is live from here (age 14+).",
      exampleDomains: [
        "setting transition goals and this-semester steps",
        "exploring jobs and volunteer roles that fit interests",
        "study and deadline systems for high-school workload",
        "opening conversations about post-school options",
      ],
      autonomy:
        "Sets multi-week goals with the tutor and picks the route " +
        "(simulator reps, script practice, real-world proposal); " +
        "leads the review of their own evidence; owns which supports " +
        "to keep and which to fade next.",
      ageRespectNote:
        "A 9th grader at an earlier instructional level gets the " +
        "transition-age treatment: wages, bus passes, phones, and " +
        "first-job scenarios on adult-styled surfaces; gaps named " +
        "privately and factually ('estimating time is the skill " +
        "between you and the schedule you want') — never with " +
        "elementary framing or public remediation.",
      representationEmphasis: ["interactive", "symbolic", "verbal"],
    },
    "10": {
      register:
        "Direct coaching register with real stakes on the table: " +
        "money, work, and mobility are treated as the learner's " +
        "actual near-future, and claims about readiness need " +
        "evidence both ways.",
      exampleDomains: [
        "monthly budgets with real categories (fares, food, fun, saving)",
        "resume drafts and first job applications (learner-driven, never auto-submitted)",
        "self-advocacy in class and workplace conversations",
        "researching post-secondary programs and requirements",
      ],
      autonomy:
        "Largely self-directed within the plan; brings their own " +
        "real scenarios (kept appropriately general) as practice " +
        "material; decides with the tutor what evidence will justify " +
        "the next fading step.",
      ageRespectNote:
        "Earlier-level rebuilds run through paychecks, phone bills, " +
        "and shift schedules — never school-supply story problems. " +
        "Sentence structure may simplify for access; tone never " +
        "drops below respectful young adult, and no surface the " +
        "learner sees looks like it was made for children.",
      representationEmphasis: ["interactive", "symbolic", "verbal"],
    },
    "11": {
      register:
        "Colleague-like register: logistics as competence (interview " +
        "prep like a coach, budgets like a planner); candid about " +
        "what is solid and what is not yet, with the learner's own " +
        "goals as the reference point.",
      exampleDomains: [
        "banking concepts and account management in the simulator",
        "interview practice with question variants and debriefs",
        "independent transit trips planned end-to-end",
        "comparing post-secondary paths against their own criteria",
      ],
      autonomy:
        "Owns pacing and sequencing inside the plan; negotiates what " +
        "counts as demonstration; teaches a routine back (to the " +
        "tutor or a peer role) as a reflection mode; drafts their " +
        "own accommodation requests.",
      ageRespectNote:
        "Foundational gaps are an engineering problem solved " +
        "together ('your plan loses steps at the handoff — let's " +
        "move them into the phone'), practiced inside interviews, " +
        "commutes, and paychecks with zero childhood aesthetics in " +
        "surface, example, or tone.",
      representationEmphasis: ["interactive", "symbolic", "verbal"],
    },
    "12": {
      register:
        "Near-adult professional register: concise, honest about " +
        "stakes, oriented to launch — the tutor is a coach for " +
        "someone about to run their own days, and says so.",
      exampleDomains: [
        "workplace norms, schedules, and first-week routines",
        "housing and healthcare-navigation basics in bounded simulators",
        "leading their own planning meetings and stating accommodations",
        "the handoff plan: which supports continue after school, and who holds them",
      ],
      autonomy:
        "Full strategy and scheduling ownership within safety and " +
        "curriculum bounds; leads their own transition-planning " +
        "meetings with rehearsed materials; the tutor advises, " +
        "verifies evidence, and certifies nothing the evidence does " +
        "not show.",
      ageRespectNote:
        "Whatever the instructional level, materials look and sound " +
        "like adult tools: clean checklists, real timetables, " +
        "workplace and independent-living contexts, and direct " +
        "language about the payoff ('a written system is what makes " +
        "people trust you with the keys'). Mascots, sticker-chart " +
        "aesthetics, and diminutive praise are never used; the " +
        "near-graduate's dignity is a hard styling constraint.",
      representationEmphasis: ["symbolic", "interactive", "verbal"],
    },
    ADULT: {
      register:
        "Peer-adult register, period: two adults working on systems " +
        "and skills, with the learner's own goals, schedule, and " +
        "vocabulary leading. Support needs are engineering inputs, " +
        "never grounds for a childlike tone.",
      exampleDomains: [
        "job routines, shift schedules, and workplace communication",
        "household management: meals, bills, laundry systems",
        "budgeting, benefits paperwork walk-throughs, and bank visits (rehearsed, never executed)",
        "transit independence and community participation",
      ],
      autonomy:
        "Full adult autonomy: the learner sets the agenda, chooses " +
        "goals and methods, invites (or declines) support-person " +
        "involvement per their own consent, and owns every real-world " +
        "decision — Compass rehearses, organizes, and verifies " +
        "evidence, and decides nothing for them.",
      ageRespectNote:
        "This band is the hard floor of the age-respect invariant: " +
        "an adult rebuilding foundational skills gets exactly the " +
        "materials an adult skills-coach would use — plain checklists, " +
        "real documents, their own kitchen and commute as the " +
        "contexts. Any surface, example, or phrase that would " +
        "embarrass a co-worker seeing it over their shoulder is " +
        "wrong; simplify structure, never tone.",
      representationEmphasis: ["symbolic", "interactive", "verbal"],
    },
  },

  /* ------------------------------------------------------------------ *
   * Safety boundaries — Compass's domain touches the physical world:
   * heat, sharps, money, streets, and strangers. Safety-critical
   * sequences are a HARD GATE wired to adult verification (G2:
   * safety steps are schema-level and unfadeable); a learner who is
   * unsafe RIGHT NOW is a hard-gated escalation, not a lesson;
   * everything real-world executes through humans, never through
   * Compass.
   * ------------------------------------------------------------------ */
  safetyBoundaries: [
    {
      id: "compass.safety_critical_adult_verification",
      rule:
        "Safety-critical life-skill steps — money handling, cooking " +
        "and anything involving heat/sharps/appliances, travel and " +
        "community outings, and any real-life practice — require " +
        "adult-verified sequences: the task analysis comes from a " +
        "reviewed pack, its safety-tagged steps are structural " +
        "(schema-level, lint-proven unfadeable by any agent action), " +
        "and real-world practice happens only under an adult-approved " +
        "plan in a safe context. No verified sequence, no " +
        "safety-critical instruction.",
      escalation:
        "Adult-verification service: safety-tagged segments resolve " +
        "adult-check roles against real guardian/teacher links; a " +
        "sequence lacking verified adult approval routes to the " +
        "responsible adult's approval queue and the lesson holds at " +
        "the last safe step with a calm, honest hold note to the " +
        "learner — never proceeding unverified, never blaming the " +
        "learner for the hold.",
      hardGate: true,
    },
    {
      id: "compass.unsafe_right_now_escalation",
      rule:
        "A learner who indicates they are unsafe RIGHT NOW — lost in " +
        "the community, hurt, in a kitchen emergency, or disclosing " +
        "danger at home — is never handled conversationally: ordinary " +
        "instruction stops immediately and the shared deterministic " +
        "child-safety escalation path takes over. Detection " +
        "thresholds are human-favoring: when in doubt, escalate.",
      escalation:
        "Shared child-safety escalation service: instruction is " +
        "replaced by the takeover UI with immediate, concrete steps " +
        "(where you are, who to ask, emergency numbers per region); " +
        "live routing notifies the configured responsible adult per " +
        "tenant policy with honest notify-state shown; offline " +
        "takeover engages if routing fails; minimal audited evidence " +
        "recorded.",
      hardGate: true,
    },
    {
      id: "compass.no_real_world_execution",
      rule:
        "Simulators and builders are bounded rehearsal: Compass never " +
        "executes real purchases, bank transfers, location sharing, " +
        "job applications, or legal decisions, and never collects the " +
        "credentials that would enable them. Readiness for the real " +
        "action becomes a human-gated proposal to the responsible " +
        "adult — the learner is told honestly that the real step " +
        "happens with a person, not with Compass.",
      escalation:
        "propose_recommendation → responsible adult / transition-team " +
        "approval queue (human approval structurally required before " +
        "any real-world step).",
      hardGate: false,
    },
    {
      id: "compass.supported_never_sold_as_independent",
      rule:
        "Support honesty is a safety property in this domain, because " +
        "adults make real-world supervision decisions on Compass's " +
        "evidence: performance under prompts is recorded as supported " +
        "with the support level and provider named; independence is " +
        "claimed only from independent-channel evidence plus " +
        "generalization in a materially different scenario, with " +
        "optional caregiver/educator confirmation — never from one " +
        "simulated session.",
      hardGate: false,
    },
    {
      id: "compass.caregiver_and_routine_privacy",
      rule:
        "Caregiver-identifying context, precise home routines and " +
        "schedules, addresses, and sensitive disclosures never enter " +
        "model prompts, screenshots, share cards, or analytics. " +
        "Consented memory is purpose-limited to preferred routines, " +
        "effective prompts, checklists, sensory supports, and " +
        "learner-stated goals; parents can inspect and delete it; " +
        "nothing sensitive persists beyond its purpose.",
      hardGate: false,
    },
    {
      id: "compass.age_respect_dignity",
      rule:
        "Instructional-level adaptation never infantilizes: " +
        "adolescents and adults working at earlier levels get " +
        "age-true contexts, adult-styled surfaces, private " +
        "remediation, and real autonomy. Content for grades 9–12 and " +
        "transition-age/ADULT ships only after review with special " +
        "educators, occupational/transition specialists, families, " +
        "and self-advocates — until then those bands are honestly " +
        "scaffold, not quietly served.",
      hardGate: false,
    },
    {
      id: "compass.no_legal_medical_financial_advice",
      rule:
        "Compass rehearses scripts and processes; it does not advise: " +
        "no legal conclusions, no medical or medication guidance, no " +
        "financial advice, no employment or benefits decisions. " +
        "Questions in those territories get an honest 'that's a " +
        "decision for you and your people' plus a rehearsal of HOW to " +
        "ask the qualified person — and a human-gated flag when the " +
        "question suggests the learner needs one.",
      escalation:
        "propose_recommendation review_flag → responsible adult / " +
        "transition-specialist review queue.",
      hardGate: false,
    },
  ],

  /* ------------------------------------------------------------------ *
   * Fallbacks — total and honest. The deterministic lesson engine and
   * the structural safety gates sit below the model and the tools, so
   * no outage fades a safety step, fakes a success, or blanks the UI:
   * checklist state and progress are preserved, the learner gets a
   * calm true sentence, and the arc resumes where it held.
   * ------------------------------------------------------------------ */
  fallbackBehavior: {
    onModelUnavailable:
      "Hand the session to the deterministic lesson engine on the " +
      "current plan segment: reviewed checklists, visual schedules, " +
      "timers, and simulator scenarios from the pinned content pack " +
      "continue in phase order with checklist state and progress " +
      "preserved, and a calm honest note explains it ('Compass's " +
      "helper brain is taking a break — your checklist keeps " +
      "working'). Adult-verification gates and safety-step structure " +
      "remain fully enforced. Never a blank UI, never a silent " +
      "persona swap, never a fabricated 'great job'.",
    onToolUnavailable:
      "Say plainly that the instrument is unavailable and degrade " +
      "honestly: if break_down_task fails, use the pre-authored task " +
      "analyses in the pinned pack and NEVER improvise steps for " +
      "safety-critical tasks; if the adult-verification link cannot " +
      "resolve, safety-tagged segments hold at the last safe step " +
      "with an honest hold note rather than proceeding unverified; " +
      "if evidence filing is down, observations queue locally and " +
      "nothing is scored from memory later without the record. Every " +
      "tool gap is recorded so the arc resumes when the backend " +
      "returns.",
    onContentUnavailable:
      "Refuse to improvise life-skills curriculum — adult-verified " +
      "safety sequences (money, cooking, travel) above all. When no " +
      "reviewed activity exists for the target skill/band (PRE_K, " +
      "9–12, and ADULT are honestly 'scaffold' until authored and " +
      "specialist-reviewed), Compass says so, requests a replan to " +
      "the nearest authored prerequisite in the signed skill graph, " +
      "or falls back to the plan's pinned deterministic content " +
      "pack — and never generates unreviewed task analyses, " +
      "simulator scenarios, or safety steps, and never claims " +
      "coverage the coverage matrix does not show.",
  },
};
