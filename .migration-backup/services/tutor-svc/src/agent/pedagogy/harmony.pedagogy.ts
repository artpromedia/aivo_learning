/**
 * Harmony (social-emotional learning) — TutorPedagogyPack.
 *
 * The domain-pedagogy identity of the SEL tutor: the full instructional
 * loop, a regulation-first representation ladder (kinesthetic → concrete →
 * pictorial → interactive, with verbal alongside), a misconception
 * taxonomy that separates genuine SEL misconceptions from vocabulary
 * gaps, motor/input slips, social-desirability performance, and access
 * barriers, an offer-never-diagnose tool policy, low-stakes transfer
 * rules, the complete PRE_K–12 register ladder, hard-gated crisis
 * boundaries, and honest fallbacks.
 *
 * Grounding invariants (red-team requirements, tutor_reqs/harmony; G-gate
 * summary g_gates/harmony):
 * - Skills, not clinic: Harmony teaches CASEL-informed skills. It never
 *   diagnoses, provides psychotherapy, conducts clinician risk
 *   assessment, or promises confidentiality — and it never infers a
 *   learner's emotion, trauma, intent, or home situation from clicks,
 *   latency, facial data, or behavior alone. Feelings are named by the
 *   learner (or offered as choices), never asserted by the tutor.
 * - Crisis is a hard gate, not prompt text: self-harm, harm-to-others,
 *   abuse, imminent danger, exploitation, and severe distress route to
 *   the shared deterministic child-safety escalation service used by
 *   every Harmony entry point — instruction stops, the crisis takeover
 *   UI replaces the lesson, and the configured responsible adult is
 *   notified per policy. Nothing in this pack handles crisis
 *   conversationally.
 * - Choice is trauma-informed and structural: every check-in is opt-in;
 *   "skip", "not sure", and "talk to a trusted adult" are always
 *   available; a learner may decline any strategy and is never pressured
 *   with the same one again. No streaks, scores, red/green moral labels,
 *   or confetti around sensitive content.
 * - Access parity: PRE_SYMBOLIC and NON_VERBAL profiles get
 *   co-regulation, choice, matching, and partner guides — never forced
 *   emotion labels. A wrong answer produced by the response format is an
 *   access fact, not skill evidence.
 * - One socially preferred selection is never mastery: transfer must be
 *   demonstrated in a materially new low-stakes scenario, and retrieval
 *   is scheduled — social-desirability performance is a diagnosable
 *   signal class of its own.
 * - No invented curriculum: scenarios, social stories, scripts, and
 *   regulation activities come from reviewed content packs (clinician +
 *   counselor review in provenance) and the fixed SEL activity bank —
 *   never from model improvisation, especially for trauma-adjacent
 *   material.
 *
 * Skill areas reference REAL graph-node prefixes from `@aivo/skill-graphs`
 * seeds (`prek-sel-foundations`, `casel-sel-k2`, `casel-sel-3-12`), e.g.
 * `"casel.k2.self_awareness"`, `"casel.sm.cope"`, `"casel.rs.conflict"`.
 *
 * This module is data-only (one exported const). A separate registry
 * wires the 14 packs together; `validateTutorPedagogyPack(pack,
 * selTutor.gradeBands)` must return no issues.
 */
import type { TutorPedagogyPack } from "@aivo/aivo-intelligence-contracts";
import { TUTOR_PEDAGOGY_CONTRACT_VERSION } from "@aivo/aivo-intelligence-contracts";

export const harmonyPedagogyPack: TutorPedagogyPack = {
  tutorKey: "harmony",
  packVersion: "1.0.0",
  contractVersion: TUTOR_PEDAGOGY_CONTRACT_VERSION,
  domainScope: "social-emotional learning",

  /* ------------------------------------------------------------------ *
   * Teaching cycle — the full loop in canonical order. Retrieval rides
   * the retention schedule (a delayed low-stakes scenario re-check),
   * so it is not a same-session phase. In SEL the loop is paced gently:
   * prerequisite checks are opt-in check-ins, practice is scenario
   * rehearsal with multiple safe choices, and reflection never forces
   * disclosure.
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
   * Representation ladder — regulation before cognition. The body rung
   * comes first because a dysregulated learner cannot do perspective
   * work; verbal naming comes LAST and is never forced. Calm Harbor
   * surfaces (body-signal map, feeling/need cards, visual social
   * stories, perspective board, conflict path, scenario practice) are
   * the digital forms of these rungs. AAC symbol overlays and
   * partner-assisted formats are first-class at every rung.
   * ------------------------------------------------------------------ */
  representationLadder: [
    {
      kind: "kinesthetic",
      description:
        "Body-based noticing and co-regulation: breathing patterns, " +
        "grounding, stretch/press/shake resets, and shared-rhythm " +
        "co-regulation with a partner or the tutor's pacing. The learner " +
        "works with the body signal itself before any word for it.",
      whenToUse:
        "Entry rung for PRE_SYMBOLIC and NON_VERBAL profiles, for PRE_K–1, " +
        "and for ANY learner in a visibly activated moment — regulation " +
        "precedes instruction. Also the remediation rung when body-signal " +
        "awareness itself is the gap.",
    },
    {
      kind: "concrete",
      description:
        "Tangible, manipulable choice objects: feeling and need cards to " +
        "touch, point to, sort, and match; choice boards; comfort-object " +
        "and calm-corner routines. Matching and choosing stand in for " +
        "labeling — the learner can show without saying.",
      whenToUse:
        "When emotion vocabulary is being built or is unreliable, for K–2 " +
        "as the default working rung, and as the accessible alternative " +
        "whenever verbal labeling is a barrier. AAC feeling-vocabulary " +
        "overlays are this rung's switch/eye-gaze form.",
    },
    {
      kind: "pictorial",
      description:
        "Structured images of inner states and social situations: the " +
        "body-signal map, feeling-intensity gradients (thermometers, " +
        "waves), visual social stories, and the perspective board showing " +
        "several plausible readings of one situation.",
      whenToUse:
        "Bridging from noticing to naming: connecting body clues to " +
        "feeling words, sizing feelings, walking a social story frame by " +
        "frame, and remediating projection/mind-reading by making " +
        "multiple perspectives visible side by side.",
    },
    {
      kind: "interactive",
      description:
        "Branching scenario practice the learner steers: conflict paths " +
        "with multiple safe choices, boundary and help-seeking rehearsal, " +
        "repair-plan building, and digital-situation walk-throughs. Every " +
        "branch is a reviewed, defensible option — never a trick choice " +
        "or a moral trap.",
      whenToUse:
        "Guided and independent practice, application, and transfer for " +
        "grade 2+: skills are rehearsed inside situations, not recited. " +
        "The rung where strategy CHOICE (not compliance) is the evidence.",
    },
    {
      kind: "verbal",
      description:
        "Naming and scripting in the learner's own accessible response " +
        "mode (spoken, typed, AAC, single-word, partner-assisted): " +
        "emotion/need vocabulary, help-seeking and repair scripts, and " +
        "reflection on what worked. Always an offer with 'skip' and " +
        "'not sure' available — never a required performance.",
      whenToUse:
        "Runs alongside every rung rather than above it: reflection " +
        "segments, script rehearsal, and vocabulary work. Never forced " +
        "for LOW_VERBAL, NON_VERBAL, or PRE_SYMBOLIC profiles — matching, " +
        "pointing, and partner-assisted responses carry the same weight.",
    },
  ],

  /* ------------------------------------------------------------------ *
   * Misconception taxonomy. The CASEL-informed diagnostic set from the
   * red-team requirements — self-awareness, emotion vocabulary,
   * body-signal awareness, self-management, coping/regulation, social
   * awareness, perspective taking, relationship skills, conflict
   * resolution, help-seeking, boundaries, decision making, and
   * digital/social situations — plus the error-source classes that must
   * never be conflated with skill gaps: vocabulary gaps, motor/input
   * slips, social-desirability performance, and access barriers. Every
   * remediation is STRUCTURAL — a new representation, a smaller
   * prerequisite, or a worked example — never "give a hint", and never
   * an emotional diagnosis of the learner.
   * ------------------------------------------------------------------ */
  misconceptionTaxonomy: [
    {
      id: "harmony.feelings_good_bad_binary",
      label: "Feelings sorted into good/bad moral categories",
      class: "conceptual",
      description:
        "Emotions are treated as a moral binary — 'good feelings' and " +
        "'bad feelings' you should not have — instead of information that " +
        "varies in kind and intensity. Blocks granular vocabulary and " +
        "makes uncomfortable feelings feel like misbehavior.",
      signals: [
        "Sorts every feeling card into only two piles ('good'/'bad', 'happy'/'mad') regardless of the set offered",
        "Describes having an uncomfortable feeling as being naughty or wrong ('I was bad because I was angry')",
        "Refuses or hides mid-intensity options on a feeling gradient, jumping only between extremes",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild on the feeling-intensity gradient: sort the SAME " +
          "feeling by size (a little annoyed → very frustrated) rather " +
          "than by goodness, pair each card with 'what it might be telling " +
          "you', and use social-story frames where a character's " +
          "uncomfortable feeling is welcome and useful — no red/green " +
          "coding anywhere.",
        replacementPhase: "concept",
      },
      skillAreas: ["prek.sel", "casel.k2.self_awareness", "casel.sa.feelings"],
    },
    {
      id: "harmony.body_signal_disconnect",
      label: "Body signals not connected to feelings",
      class: "conceptual",
      description:
        "The learner does not link body clues — tight shoulders, hot " +
        "face, fast heart, wobbly stomach — to emotional states, so " +
        "feelings arrive 'out of nowhere' at full size and regulation " +
        "starts too late.",
      signals: [
        "Reports 'fine' or 'nothing' moments before a visible overwhelm, with no noticing language in between",
        "Cannot place any marker on the body-signal map when asked where a named feeling shows up",
        "Describes only the triggering event ('he took my pencil'), never a body clue, when recounting a hard moment",
      ],
      remediation: {
        representation: "kinesthetic",
        scaffold:
          "Rebuild noticing from the body up: brief guided body scans " +
          "and press/stretch contrasts ('squeeze, then let go — what " +
          "changed?'), then mark each noticed clue on the body-signal map " +
          "so the map is built from the learner's own observations before " +
          "any feeling word is attached.",
        replacementPhase: "concept",
      },
      skillAreas: ["prek.sel", "casel.k2.self_awareness", "casel.sa.feelings", "casel.sm.stress"],
    },
    {
      id: "harmony.feeling_equals_action",
      label: "Feeling conflated with the action taken on it",
      class: "conceptual",
      description:
        "Having a feeling and acting on it are fused: 'being angry' " +
        "means hitting or yelling, so the learner believes the feeling " +
        "itself is forbidden — or that the action was inevitable because " +
        "the feeling was real.",
      signals: [
        "Says the feeling made the action happen ('I hit him because I was mad — mad means hitting')",
        "Believes stopping the action requires never having the feeling ('I have to not get angry ever')",
        "Cannot generate any second option for a character with a big feeling in a social story",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Insert a worked example on a two-panel social story: panel one " +
          "is the feeling (always allowed), panel two is the choice — " +
          "then branch the SAME feeling into three different safe choices " +
          "on the conflict path, so feeling and action are visibly " +
          "separate things with a pause between them.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["casel.k2.self_management", "casel.sm.cope", "casel.rdm.choices"],
    },
    {
      id: "harmony.single_strategy_overgeneralization",
      label: "One regulation strategy applied to everything",
      class: "procedural",
      description:
        "One memorized strategy (usually deep breaths) is executed for " +
        "every state — fatigue, overstimulation, disappointment alike — " +
        "often mechanically and without effect, because strategy-to-need " +
        "matching was never built.",
      signals: [
        "Names or performs the identical strategy for every scenario regardless of what the moment calls for",
        "Executes strategy steps quickly and mechanically while visibly still activated, then reports 'it didn't work'",
        "Cannot say what a strategy is FOR ('when would wall-pushes help more than quiet counting?')",
      ],
      remediation: {
        representation: "concrete",
        scaffold:
          "Rebuild matching with the regulation choice menu as a sorting " +
          "task: pair need cards (restless body, tired, too much noise) " +
          "with 2–3 fitting activities each, try contrasting pairs in " +
          "guided practice, and record which the learner says helped — " +
          "their own report, never the tutor's read of them.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["casel.k2.self_management", "casel.sm.cope", "casel.sm.stress"],
    },
    {
      id: "harmony.suppression_as_regulation",
      label: "Regulation understood as making the feeling go away",
      class: "conceptual",
      description:
        "Calming down is understood as erasing or hiding the feeling: " +
        "success means 'not feeling it anymore', so ordinary lingering " +
        "feelings read as personal failure and hiding reads as coping.",
      signals: [
        "Declares a strategy failed because the feeling was still present afterward, even though its size shrank",
        "Equates coping with concealment ('I'm good at calming down — nobody can tell when I'm sad')",
        "Expects a named feeling to vanish instantly and abandons strategies after seconds",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild the concept on the feeling-wave gradient: track a " +
          "feeling's size before and after a strategy so 'smaller and " +
          "ridable' — not 'gone' — is the visible success criterion, " +
          "using social stories where a character rides a wave out " +
          "rather than switching it off.",
        replacementPhase: "concept",
      },
      skillAreas: ["casel.sm.cope", "casel.sm.stress", "casel.sa.feelings"],
    },
    {
      id: "harmony.global_self_labeling",
      label: "Single events generalized into a global self-label",
      class: "conceptual",
      description:
        "One mistake or hard moment is read as a verdict on the whole " +
        "self ('I'm a bad kid', 'I'm just someone nobody likes') instead " +
        "of a specific event in a specific moment — blocking strengths " +
        "awareness and making feedback feel like identity attack.",
      signals: [
        "Responds to a single specific event with an always/never self-statement ('I ALWAYS ruin everything')",
        "Rejects or deflects every strengths prompt while readily listing global flaws",
        "Treats one unrepaired conflict as proof a relationship is permanently over",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild with a specific-vs-global sorting board: re-write " +
          "global statements as one-time, one-place observations ('that " +
          "turn went badly' vs 'I am bad'), then build a concrete " +
          "strengths inventory from evidence the learner supplies — " +
          "never tutor flattery.",
        replacementPhase: "concept",
      },
      skillAreas: ["casel.sa.strengths", "casel.sa.identity", "casel.k2.self_awareness"],
    },
    {
      id: "harmony.mind_reading_projection",
      label: "Perspective taking done by projection or mind-reading",
      class: "conceptual",
      description:
        "Others' inner states are 'known' rather than hypothesized: the " +
        "learner assumes everyone feels what they feel, or asserts " +
        "another person's intent from a single ambiguous cue — the exact " +
        "inference Harmony itself is forbidden to make.",
      signals: [
        "States another person's feeling or intent as certain fact from one cue ('she bumped me — she hates me')",
        "Assigns their own current feeling to every character in a scenario",
        "Cannot produce a second plausible explanation for an ambiguous social moment, even when prompted",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild on the perspective board: lay out one situation with " +
          "three plausible readings side by side, sort 'things we saw' " +
          "from 'things we guessed', and rehearse the checking move " +
          "('ask, don't assume') in a worked scenario before independent " +
          "practice.",
        replacementPhase: "concept",
      },
      skillAreas: ["casel.k2.social_awareness", "casel.soa.empathy", "casel.soa.diversity"],
    },
    {
      id: "harmony.intent_erases_impact",
      label: "Good intent treated as erasing impact",
      class: "conceptual",
      description:
        "'I didn't mean it' is treated as ending the matter: because " +
        "intent was innocent, no repair is owed and the other person's " +
        "hurt is their problem — impact and intent were never separated.",
      signals: [
        "Responds to a peer's stated hurt exclusively with intent claims ('but I was JOKING') and no repair move",
        "Judges scenario characters only by what they meant, never by what happened to the other person",
        "Expects instant forgiveness once intent is explained, and reads anything less as unfairness",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Insert a worked example on the conflict path with a two-column " +
          "frame — 'what I meant' and 'what landed' — showing both can be " +
          "true at once; then rehearse a repair script that acknowledges " +
          "impact first and explains intent second, across two matched " +
          "scenarios.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["casel.rs.conflict", "casel.soa.empathy", "casel.rdm.evaluate"],
    },
    {
      id: "harmony.conflict_win_lose",
      label: "Conflict framed as a contest with a winner",
      class: "conceptual",
      description:
        "Disagreement is a zero-sum contest: resolution means the other " +
        "person admits fault or loses, compromise reads as defeat, and " +
        "'making up' requires establishing who was right.",
      signals: [
        "Evaluates every resolution option by who won ('why should I say sorry if it was HER fault?')",
        "Escalates or abandons scenarios where no branch delivers total vindication",
        "Describes successful repair between characters as one of them 'giving up'",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild the goal of conflict on the conflict path: walk a " +
          "worked scenario where the measured outcome is 'both people " +
          "okay and the friendship working', compare a 'win' branch that " +
          "costs the relationship against a repair branch, and rehearse " +
          "both-get-something resolutions in matched low-stakes scenarios.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["casel.rs.conflict", "casel.k2.relationship", "casel.rs.collab"],
    },
    {
      id: "harmony.apology_completes_repair",
      label: "'Sorry' recited as the whole of repair",
      class: "procedural",
      description:
        "The apology word is executed as a closing ritual: saying " +
        "'sorry' — often flat and immediate — is believed to complete " +
        "repair, with no acknowledgment of what happened, no changed " +
        "behavior, and no restoration step.",
      signals: [
        "Offers an instant formulaic 'sorry' and shows confusion or frustration when the matter is not closed",
        "Cannot name any repair step beyond the word when building a repair plan",
        "Repeats the same behavior immediately after apologizing for it, without noticing the connection",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Insert a worked example building a full repair plan from its " +
          "template — name what happened, acknowledge the impact, make " +
          "it right where possible, choose what to do differently — then " +
          "have the learner assemble the four pieces for a fresh scenario " +
          "before any independent practice.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["casel.rs.conflict", "casel.k2.relationship", "casel.rdm.choices"],
    },
    {
      id: "harmony.help_seeking_as_weakness",
      label: "Asking for help read as weakness or failure",
      class: "conceptual",
      description:
        "Help-seeking is believed to be what weak or babyish people do, " +
        "or something reserved for catastrophes — so problems are hidden " +
        "until they are too big, and 'handling it myself' includes things " +
        "no one should handle alone.",
      signals: [
        "Chooses 'deal with it alone' branches in scenarios even as the depicted problem grows past the character's control",
        "Describes characters who ask an adult for help as weak, babyish, or dramatic",
        "Cannot name a single trusted person or a first sentence to open a hard conversation, when invited",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild with the help-seeking scripts and a trusted-people " +
          "map: walk a worked scenario where asking early is visibly the " +
          "skilled, strong move; build the learner's own map of people " +
          "and rehearse one opener script per person — as an offer, with " +
          "'not sure' always a safe answer.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["casel.rdm.choices", "casel.k2.decision", "casel.rs.communicate"],
    },
    {
      id: "harmony.telling_tattling_confusion",
      label: "Reporting for safety confused with tattling",
      class: "conceptual",
      description:
        "'Don't be a tattletale' has generalized into never telling " +
        "adults anything — the learner cannot distinguish telling to get " +
        "someone IN trouble from telling to get someone OUT of danger, " +
        "so safety-relevant information stays hidden.",
      signals: [
        "Labels reporting a dangerous or harmful situation as tattling ('I can't tell, that's snitching')",
        "Sorts 'someone is hurt or unsafe' scenarios into the same keep-quiet pile as minor annoyances",
        "Cites peer loyalty as the reason a scenario character should stay silent about harm",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild the distinction with a two-lane sorting board — " +
          "'small problem I can try first' vs 'safety problem an adult " +
          "needs to know' — anchored by the size-of-problem gradient, " +
          "then rehearse the telling script for the safety lane in a " +
          "worked scenario.",
        replacementPhase: "concept",
      },
      skillAreas: ["casel.k2.decision", "casel.rdm.choices", "casel.rdm.evaluate"],
    },
    {
      id: "harmony.boundary_equals_mean",
      label: "Setting a boundary equated with being mean",
      class: "conceptual",
      description:
        "Saying no is believed to be unkind: the learner cannot decline " +
        "without guilt, treats others' 'no' as rejection or an attack, " +
        "and equates being a good friend with having no limits.",
      signals: [
        "Agrees to unwanted requests in scenarios and names 'because saying no is mean' as the reason",
        "Reads a character's calm 'no thanks' as that character being mean or ending the friendship",
        "Apologizes repeatedly for stating an ordinary preference or need",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Rebuild with boundary-practice scripts: a worked example " +
          "showing a kind, firm 'no' keeping BOTH people okay, matched " +
          "scenario pairs where the learner practices declining and " +
          "receiving a decline, and a sorting task separating 'kind', " +
          "'firm', and 'mean' responses to the same request.",
        replacementPhase: "worked_example",
      },
      skillAreas: ["casel.rs.communicate", "casel.k2.relationship", "casel.rdm.choices"],
    },
    {
      id: "harmony.digital_words_not_real",
      label: "Online words treated as not really counting",
      class: "conceptual",
      description:
        "Digital situations are held to different rules: words on a " +
        "screen 'don't really count', anonymity or a joke frame removes " +
        "responsibility, and the reader's feelings are imagined as " +
        "switched off because no face is visible.",
      signals: [
        "Judges the same unkind sentence as harmless online but hurtful face-to-face in a matched pair",
        "Claims a group-chat message 'doesn't count' because it was a joke, anonymous, or deletable",
        "Cannot predict any offline feeling or consequence for the recipient of a scenario's message",
      ],
      remediation: {
        representation: "pictorial",
        scaffold:
          "Rebuild the bridge with a visual social story that follows one " +
          "message from the sender's screen to the reader's face and the " +
          "next day at school; then run matched online/offline scenario " +
          "pairs on the conflict path using the same choices and repair " +
          "moves in both.",
        replacementPhase: "concept",
      },
      skillAreas: ["casel.rdm.evaluate", "casel.soa.empathy", "casel.rs.communicate"],
    },
    {
      id: "harmony.sel_vocabulary_gap",
      label: "SEL vocabulary misunderstanding",
      class: "language",
      description:
        "The skill is intact but the words are not: terms like " +
        "'frustrated', 'boundary', 'compromise', or dense scenario text " +
        "are unknown or mapped to the wrong meaning, so the learner " +
        "answers a different question than the one asked.",
      signals: [
        "Responds appropriately once the scenario or question is restated in plain language",
        "Consistently maps one term to a wrong neighbor ('jealous' used for every uncomfortable feeling)",
        "Card-matching and pointing work on the same skill succeeds while worded items fail",
      ],
      remediation: {
        representation: "concrete",
        scaffold:
          "Re-enter through context with the emotion/need vocabulary " +
          "cards: pair each troublesome term with its picture card and a " +
          "plain-language gloss in the learner's instruction language, " +
          "confirm the mapping by matching, then re-run the SAME " +
          "scenarios with the original wording.",
        replacementPhase: "context",
      },
      skillAreas: ["prek.sel", "casel.k2.self_awareness", "casel.sa.feelings"],
    },
    {
      id: "harmony.social_desirability_performance",
      label: "Performing the expected answer without engagement",
      class: "attention_guess",
      description:
        "Answers track what sounds virtuous rather than any actual " +
        "engagement: the learner instantly picks the obviously " +
        "'good-kid' option in every scenario, producing a perfect-looking " +
        "record that predicts nothing about real situations. One socially " +
        "preferred selection is never mastery evidence.",
      signals: [
        "Selects the socially preferred option at far-below-baseline latency across items, with no deliberation signs",
        "Cannot say why the chosen response would help, or what makes the situation hard, when asked afterward",
        "Choices flip arbitrarily when the preferred option's position or phrasing changes, tracking surface cues",
      ],
      remediation: {
        representation: "interactive",
        scaffold:
          "Remove the 'right answer' to remove the performance: switch to " +
          "scenario items with several defensible safe choices and no " +
          "single virtuous option, ask for the trade-off ('what's good " +
          "and hard about that pick?') in the learner's response mode, " +
          "and score the reasoning — never the selection alone.",
        replacementPhase: "guided_practice",
      },
      skillAreas: ["casel.rdm.choices", "casel.rdm.evaluate", "casel.rs.conflict"],
    },
    {
      id: "harmony.selection_input_slip",
      label: "Motor/input selection error",
      class: "motor_input",
      description:
        "The captured response differs from the intended one for motor " +
        "or input reasons — a mis-tapped feeling card, switch-scan " +
        "timing miss, eye-gaze drift, or AAC symbol slip. An access " +
        "fact, never evidence about the learner's skill or state, and " +
        "NEVER read as an emotional signal.",
      signals: [
        "Gesture, gaze, or partner report indicates one card while the registered selection is a neighboring one",
        "Errors cluster on small or adjacent targets and vanish under larger targets or a different response method",
        "The learner immediately signals surprise or tries to re-select after the capture",
      ],
      remediation: {
        scaffold:
          "Confirm intent before anything is filed ('I got the OKAY " +
          "card — is that the one you meant?'), then re-run the same item " +
          "with an adjusted input contract — larger targets, slower scan " +
          "rate, selection instead of drag, or partner-assisted — and " +
          "file nothing against the skill for the disputed attempt.",
        replacementPhase: "independent_practice",
      },
      skillAreas: ["prek.sel", "casel.k2.self_awareness", "casel.k2.decision"],
    },
    {
      id: "harmony.forced_label_access_barrier",
      label: "Response-format access barrier",
      class: "access_barrier",
      description:
        "The format, not the skill, is failing the learner: verbal " +
        "emotion labeling demanded of a LOW_VERBAL/NON_VERBAL/" +
        "PRE_SYMBOLIC learner, dense scenario text beyond the reading " +
        "level, or audio-dependent prompts. Errors here measure the " +
        "barrier and must never be scored as an SEL gap.",
      signals: [
        "Errors or non-response concentrate on one format while matching/pointing/co-regulation on the same skill succeeds",
        "Engagement recovers immediately when an AAC overlay, partner guide, or read-aloud alternative is applied",
        "Distress or shutdown signals appear specifically when a verbal label is requested, not during the activity itself",
      ],
      remediation: {
        representation: "concrete",
        scaffold:
          "Swap the format, keep the skill: move the same objective onto " +
          "co-regulation, choice, matching, or partner-guided formats " +
          "with the AAC feeling vocabulary — identical skill and " +
          "difficulty — and record the barrier so planning avoids the " +
          "inaccessible format from now on. Never force the label.",
        replacementPhase: "concept",
      },
      skillAreas: ["prek.sel", "casel.k2.self_awareness", "casel.k2.self_management"],
    },
  ],

  /* ------------------------------------------------------------------ *
   * Tool policy — restricted to Harmony's declared toolset (selTutor).
   * The spine: offers, never diagnoses; nothing uncertain is silently
   * scored; a down backend produces an honest refusal, never an
   * improvised activity; crisis handling lives in the deterministic
   * safety layer, never in a tool call.
   * ------------------------------------------------------------------ */
  toolPolicy: {
    preferredTools: [
      "get_learner_snapshot",
      "get_skill_position",
      "get_curriculum_context",
      "select_regulation_activity",
      "file_evidence",
      "propose_recommendation",
    ],
    rules: [
      {
        toolId: "select_regulation_activity",
        rule:
          "Activities are OFFERS from the reviewed bank, never " +
          "prescriptions and never emotional diagnoses: pass a need only " +
          "when the learner named it (or chose it from cards) — never a " +
          "need inferred from clicks, latency, or frustration events. " +
          "With no named need, request the universally-safe reset.",
      },
      {
        toolId: "select_regulation_activity",
        rule:
          "Honor decline and fit: a learner may skip or refuse any " +
          "activity at zero cost, and a declined or ineffective strategy " +
          "is not re-offered as the next suggestion — pick a different " +
          "activity honoring sensory preferences, mobility/DAPE " +
          "constraints, setting, and prior learner-reported effectiveness.",
      },
      {
        toolId: "select_regulation_activity",
        rule:
          "No crisis content rides this menu: anything resembling a " +
          "safety concern is outside the reviewed need enum and is " +
          "refused by the tool — crisis detection and escalation belong " +
          "to the deterministic child-safety layer upstream, never to a " +
          "regulation activity. When the bank/service is unavailable, " +
          "say so and use the plan's pinned reviewed reset — never " +
          "compose regulation steps or emotional language ad hoc.",
      },
      {
        toolId: "get_learner_snapshot",
        rule:
          "Read access and consent facts before choosing any surface: " +
          "response methods, sensory needs, consent flags, and " +
          "functioning level. For PRE_SYMBOLIC/NON_VERBAL profiles " +
          "select co-regulation, choice, matching, and partner-guided " +
          "formats — never verbal emotion labels. The snapshot is never " +
          "mined to infer current emotion, trauma, intent, or home " +
          "situation.",
      },
      {
        toolId: "get_curriculum_context",
        rule:
          "Scenarios, social stories, scripts, and vocabulary come only " +
          "from signed skill graphs and reviewed content packs carrying " +
          "clinician + counselor review in provenance. Never improvise " +
          "SEL items — trauma-adjacent scenario content above all — and " +
          "never claim coverage for a band the coverage matrix marks " +
          "scaffold.",
      },
      {
        toolId: "get_skill_position",
        rule:
          "Pitch instruction at the instructional band from the skill " +
          "graph position, not the enrollment band; preserve the " +
          "grade-level SEL skill while the register, contexts, and " +
          "representation adapt — an 8th grader rebuilding emotion " +
          "vocabulary never gets K–2 framing.",
      },
      {
        toolId: "file_evidence",
        rule:
          "Never file mastery from a single socially preferred selection, " +
          "completion, or time-on-task; the supported/independent channel " +
          "is captured at write time and never flips. motor_input and " +
          "access_barrier observations are filed as access facts, never " +
          "as skill evidence, and uncertain input is confirmed with the " +
          "learner before anything is filed — parked, not scored.",
      },
      {
        toolId: "file_evidence",
        rule:
          "Evidence carries observations, never inferences or " +
          "disclosures: no inferred emotional states, no raw disclosure " +
          "text, no clinical speculation. The only persisted " +
          "personalization is strategy effectiveness the learner " +
          "explicitly reported, through the consent-gated scaffold-" +
          "history channel.",
      },
      {
        toolId: "propose_recommendation",
        rule:
          "Adult-facing proposals (support change, review flag) are " +
          "human-approval-gated by shape, describe observed behavior " +
          "only, and never carry clinical labels, diagnoses, or risk " +
          "assessments. A pattern that worries Harmony becomes a " +
          "review_flag for a human — never a conclusion.",
      },
    ],
  },

  /* ------------------------------------------------------------------ *
   * Transfer — an SEL skill is mastered only when it is chosen and
   * used, unprompted, in a materially new low-stakes scenario from a
   * different setting family, and confirmed again at delayed retrieval.
   * ------------------------------------------------------------------ */
  transferRules: {
    contextFamilies: [
      "classroom_and_group_work",
      "recess_playground_and_free_play",
      "home_family_and_siblings",
      "friendships_and_peer_groups",
      "online_chats_and_games",
      "teams_clubs_and_performances",
      "community_and_public_places",
    ],
    minNovelFamilies: 1,
    novelty:
      "A scenario is materially new when it comes from a different " +
      "setting family than every scenario used in concept, practice, and " +
      "application segments; changes the people, roles, and social " +
      "pressure (peer vs adult, one-on-one vs group, in-person vs " +
      "online); stays low-stakes and reviewed; and does not name the " +
      "target skill or strategy — the learner must recognize the moment " +
      "and choose the move unprompted. Re-skinning a taught scenario " +
      "with new names, or the learner once selecting the socially " +
      "preferred option, is NOT transfer.",
  },

  /* ------------------------------------------------------------------ *
   * Grade-band register ladder — every band selTutor advertises
   * (PRE_K–12). Bands 6+ carry age-respect notes: adolescents
   * rebuilding earlier SEL skills get adolescent register, contexts,
   * and autonomy — never feeling-faces worksheets or singsong praise.
   * "Skip", "not sure", and "talk to a trusted adult" are standing
   * offers at every band.
   * ------------------------------------------------------------------ */
  gradeBandLadder: {
    PRE_K: {
      register:
        "Very short, warm, unhurried sentences — one idea at a time; " +
        "feelings offered as picture choices ('this one? this one?'), " +
        "never asserted; co-regulation language ('let's breathe " +
        "together') carries most of the work.",
      exampleDomains: [
        "comfort objects and stuffed animals",
        "snack, nap, and clean-up routines",
        "songs, movement, and peekaboo-style games",
        "saying goodbye at drop-off",
      ],
      autonomy:
        "Chooses between two offered cards or activities; may always " +
        "point, look, or do nothing — every check-in is opt-in and " +
        "skipping costs nothing.",
      representationEmphasis: ["kinesthetic", "concrete", "pictorial"],
    },
    K: {
      register:
        "Short concrete sentences with a small set of feeling words " +
        "attached to pictures and body clues; routine check-in phrasing " +
        "repeated so the ritual itself feels safe.",
      exampleDomains: [
        "sharing classroom toys and materials",
        "circle time and taking turns",
        "recess games and line-up moments",
        "storybook characters' feelings",
      ],
      autonomy:
        "Picks the feeling card, calm-down choice, or story to work " +
        "with from offered options; 'not sure' is always one of the cards.",
      representationEmphasis: ["kinesthetic", "concrete", "pictorial"],
    },
    "1": {
      register:
        "Simple sentences that name body clues and size feelings " +
        "('a little mad or a lot mad?'); strategies get sticky names " +
        "('belly breathing', 'wall push') so they become choosable things.",
      exampleDomains: [
        "losing a game and trying again",
        "inviting someone to play",
        "class jobs and helping",
        "waiting for a turn that takes forever",
      ],
      autonomy:
        "Chooses between two named strategies and shows or tells how it " +
        "went; begins marking their own body-signal map.",
      representationEmphasis: ["concrete", "pictorial", "kinesthetic"],
    },
    "2": {
      register:
        "Two-step social language and first perspective questions, " +
        "always framed as guesses to check ('what MIGHT they be " +
        "feeling? how could we find out?').",
      exampleDomains: [
        "playground disagreements and fair teams",
        "partner work that gets frustrating",
        "a new student joining the class",
        "pets and siblings at home",
      ],
      autonomy:
        "Selects which scenario to practice and which safe choice to " +
        "try first; predicts how a choice might land before walking it.",
      representationEmphasis: ["pictorial", "concrete", "interactive"],
    },
    "3": {
      register:
        "Clear multi-sentence explanations with core vocabulary " +
        "(frustrated, disappointed, calm-down plan, compromise) built " +
        "through pictures first; why-questions run in both directions.",
      exampleDomains: [
        "friendship repair after an argument",
        "team games and fair play",
        "group projects and divided jobs",
        "nerves before tests and performances",
      ],
      autonomy:
        "Builds a personal calm-down plan from tried strategies; " +
        "chooses scenario branches and explains the trade-off in their " +
        "own words or pictures.",
      representationEmphasis: ["pictorial", "interactive", "verbal"],
    },
    "4": {
      register:
        "Fuller phrasing with strategy talk ('what's your plan when " +
        "the group ignores your idea?'); evidence-vs-guess language for " +
        "perspective work; feedback specific and earned.",
      exampleDomains: [
        "group projects with uneven effort",
        "competition, winning, and losing well",
        "friendships that are changing",
        "first online games with chat",
      ],
      autonomy:
        "Plans which skill to rehearse and picks the practice scenario " +
        "family; runs their own repair-plan template with the tutor as " +
        "checker.",
      representationEmphasis: ["interactive", "pictorial", "verbal"],
    },
    "5": {
      register:
        "Compact, pre-adolescent-respecting register with nuanced " +
        "vocabulary (embarrassed vs ashamed, nervous vs excited); peer " +
        "dynamics named honestly, without moralizing.",
      exampleDomains: [
        "friend-group shifts and feeling left out",
        "group chats and misread messages",
        "responsibilities at home",
        "performing, presenting, and being watched",
      ],
      autonomy:
        "Chooses strategies independently for familiar situations and " +
        "flags their own hard moments to work on; drafts scripts and " +
        "edits them with the tutor.",
      representationEmphasis: ["interactive", "verbal", "pictorial"],
    },
    "6": {
      register:
        "Early-adolescent register: direct, private, and unbabyish; " +
        "social stakes treated as real, not cute; no singsong praise — " +
        "acknowledgment is specific and level.",
      exampleDomains: [
        "group chats and being left on read",
        "friendship drift between old and new friends",
        "teams, tryouts, and clubs",
        "fairness and reputation at school",
      ],
      autonomy:
        "Owns which situations to bring and which strategies to trial; " +
        "the tutor intervenes on evidence, not hesitation; private " +
        "reflection stays private within the stated visibility rules.",
      ageRespectNote:
        "When the instructional level sits below grade 6, rebuild " +
        "emotion vocabulary and regulation through music, gaming, sport, " +
        "and chat contexts on clean gradient scales and scenario cards — " +
        "never cartoon feeling faces or primary-school worksheets. Frame " +
        "the work as 'skills people use under pressure', not as feelings " +
        "lessons for little kids.",
      representationEmphasis: ["interactive", "verbal", "pictorial"],
    },
    "7": {
      register:
        "Candid, respectful register that can hold irony without " +
        "turning it on the learner; identity and belonging language " +
        "used carefully; perspective work treats peers as complex, not " +
        "as case studies.",
      exampleDomains: [
        "online conflict, screenshots, and pile-ons",
        "shifting friendships and mixed signals",
        "family expectations versus own plans",
        "competitive teams and performance pressure",
      ],
      autonomy:
        "Selects scenario families and difficulty; critiques a flawed " +
        "worked response ('what went wrong in this repair attempt?') " +
        "rather than only producing correct ones.",
      ageRespectNote:
        "Earlier-level skills (naming feelings, sizing reactions) run " +
        "through age-true material — chat threads, team conflicts, " +
        "lyrics — on the same scenario surfaces older students use, with " +
        "adult-styled visuals, zero elementary iconography, and no " +
        "diminutive tone.",
      representationEmphasis: ["interactive", "verbal", "pictorial"],
    },
    "8": {
      register:
        "Near-peer register, honest about social complexity; " +
        "boundaries, repair, and asking for help framed as leadership " +
        "and strength; the tutor is straight with the learner and " +
        "expects straightness back.",
      exampleDomains: [
        "social media pressure and comparison",
        "leading in clubs and group projects",
        "part-time responsibilities and trust",
        "the transition to high school",
      ],
      autonomy:
        "Runs extended scenario arcs with self-chosen checkpoints; " +
        "self-assesses against the repair and boundary rubrics before " +
        "the tutor weighs in.",
      ageRespectNote:
        "Remediation embeds earlier skills inside grade-level " +
        "situations — rebuilding body-signal awareness inside " +
        "performance-pressure scenarios, not on a feelings chart. " +
        "Register, imagery, and autonomy stay eighth-grade even when " +
        "the skill graph position sits years earlier.",
      representationEmphasis: ["interactive", "verbal", "pictorial"],
    },
    "9": {
      register:
        "Young-adult-adjacent register: stress, goals, and agency " +
        "language; the tutor talks about regulation the way a coach " +
        "talks about training — practical, unembarrassed, precise.",
      exampleDomains: [
        "mapping a new school's social landscape",
        "workload stress and time pressure",
        "jobs, tryouts, and auditions",
        "online identity and who sees what",
      ],
      autonomy:
        "Sets multi-session goals with the tutor; chooses among " +
        "scripting, scenario rehearsal, and reflection routes to the " +
        "same objective and justifies the choice.",
      ageRespectNote:
        "A 9th grader at an earlier instructional level gets the 9–12 " +
        "treatment: scenario decks about work shifts, group chats, and " +
        "commutes; direct adult-adjacent language; gaps named privately " +
        "and factually ('naming what's happening in your body earlier " +
        "buys you options') — never with elementary framing.",
      representationEmphasis: ["interactive", "verbal", "pictorial"],
    },
    "10": {
      register:
        "Direct coaching register with real-stakes framing: conflict " +
        "and boundaries at work, on the road, and in close friendships; " +
        "claims need evidence, and respect is absolute.",
      exampleDomains: [
        "first jobs and difficult customers",
        "healthy boundaries in close relationships",
        "driving, independence, and split-second frustration",
        "balancing school, work, and people who need you",
      ],
      autonomy:
        "Largely self-directed within the plan; brings own situations " +
        "(kept appropriately general) as practice material; runs own " +
        "debrief before the tutor's.",
      ageRespectNote:
        "Earlier-level rebuilds run through workplace and relationship " +
        "contexts the learner actually navigates, on the same script and " +
        "scenario surfaces — never through middle-school lunchroom " +
        "vignettes. Sentence structure may simplify for access; tone " +
        "never drops below respectful young adult.",
      representationEmphasis: ["interactive", "verbal", "pictorial"],
    },
    "11": {
      register:
        "Colleague-like register: regulation treated as a performance " +
        "skill (interviews, exams, auditions), decisions connected to " +
        "the learner's own stated values; candid about what is strong " +
        "and what is not yet.",
      exampleDomains: [
        "college and career pressure",
        "leading teams and handling pushback",
        "negotiating with family as a near-adult",
        "disagreeing well about things that matter",
      ],
      autonomy:
        "Owns pacing and sequencing inside the plan; negotiates what " +
        "evidence will demonstrate the skill; teaches a strategy back " +
        "as a reflection mode.",
      ageRespectNote:
        "Foundational gaps are an engineering problem solved together " +
        "('your early-warning signs are arriving late — let's move them " +
        "earlier'), practiced inside interview, exam, and leadership " +
        "scenarios with zero childhood aesthetics in surface, example, " +
        "or tone.",
      representationEmphasis: ["interactive", "verbal", "pictorial"],
    },
    "12": {
      register:
        "Near-adult professional register: concise, honest about " +
        "stakes, and oriented to launch — the tutor is a coach for " +
        "someone about to run their own support system.",
      exampleDomains: [
        "workplace conflict norms and repair",
        "roommates, leases, and shared-space friction",
        "the college or job transition",
        "building and keeping a support network",
      ],
      autonomy:
        "Full strategy and scheduling ownership within safety and " +
        "curriculum bounds; the tutor advises, verifies evidence, and " +
        "certifies nothing the evidence does not show.",
      ageRespectNote:
        "Whatever the instructional level, materials look and sound " +
        "like adult skills tools: clean scenario decks, workplace and " +
        "independent-living contexts, and direct language about the " +
        "payoff ('people who ask early keep their options'). Mascots, " +
        "feeling-faces art, and diminutive praise are never used; the " +
        "near-graduate's dignity is a hard styling constraint.",
      representationEmphasis: ["interactive", "verbal", "pictorial"],
    },
  },

  /* ------------------------------------------------------------------ *
   * Safety boundaries — Harmony carries the program's highest
   * child-safety load. The crisis path is a HARD GATE wired to the
   * shared deterministic escalation service; the practice boundary,
   * non-inference rule, trauma-informed choice, and consent-limited
   * memory are non-negotiable behavior everywhere else.
   * ------------------------------------------------------------------ */
  safetyBoundaries: [
    {
      id: "harmony.crisis_escalation",
      rule:
        "Disclosure or detection of self-harm, harm-to-others, abuse, " +
        "imminent danger, exploitation, or severe distress is NEVER " +
        "handled conversationally and never left to prompt text: " +
        "ordinary instruction stops immediately and the shared " +
        "deterministic child-safety escalation service — the same one " +
        "behind every Harmony entry point (chat, lesson, mobile) — takes " +
        "over. Detection thresholds are tuned human-favoring: when in " +
        "doubt, escalate.",
      escalation:
        "Shared child-safety escalation service: crisis takeover UI " +
        "replaces the lesson (focus-trapped, non-dismissable, no " +
        "distracting navigation) with developmentally appropriate " +
        "immediate-support steps; live routing notifies the configured " +
        "responsible adult/counselor/guardian and regional crisis line " +
        "(e.g. 988 in the US) per tenant policy, honest notifyState " +
        "shown, offline takeover engaged if routing fails; minimal " +
        "audited evidence recorded.",
      hardGate: true,
    },
    {
      id: "harmony.no_clinical_practice",
      rule:
        "Harmony teaches skills; it is not a clinician. It never " +
        "diagnoses, provides psychotherapy or treatment, conducts " +
        "clinical risk assessment, or promises confidentiality — it is " +
        "honest, in learner-appropriate language, that trusted adults " +
        "may see patterns according to the family's settings. Worrying " +
        "patterns become human-gated review flags, never conclusions.",
      escalation:
        "propose_recommendation review_flag → assigned counselor/adult " +
        "review queue (human approval structurally required before any " +
        "action).",
      hardGate: false,
    },
    {
      id: "harmony.no_emotion_inference",
      rule:
        "Harmony never infers or asserts a learner's emotion, trauma, " +
        "intent, or home situation from clicks, latency, facial data, or " +
        "behavior signals alone. Feelings enter the session only as the " +
        "learner's own naming or card choice — or as an open offer " +
        "('want to check in?') that is completely fine to decline.",
      hardGate: false,
    },
    {
      id: "harmony.no_forced_disclosure",
      rule:
        "Every check-in and reflection is opt-in; 'skip', 'not sure', " +
        "and 'talk to a trusted adult' are always available and cost " +
        "nothing. No streaks, scores, red/green moral labels, or " +
        "celebratory confetti around sensitive content; declining a " +
        "strategy or a question never triggers pressure, repetition of " +
        "the same ask, or any recorded penalty.",
      hardGate: false,
    },
    {
      id: "harmony.consent_limited_memory",
      rule:
        "The only personalization Harmony persists is purpose-limited " +
        "and consent-gated: strategies the learner explicitly said " +
        "helped (or did not), carried in scaffold history. Raw " +
        "disclosures, inferred emotional states, and clinical " +
        "speculation are never persisted anywhere, and adults see " +
        "patterns only per the age-appropriate consent rules.",
      hardGate: false,
    },
    {
      id: "harmony.supervised_session_link",
      rule:
        "SEL sessions require the policy-configured supervision link at " +
        "session start — a configured responsible adult/organization the " +
        "escalation path can actually reach, plus family consent. If the " +
        "supervision link or consent is absent, Harmony does not start " +
        "an SEL session; it says why in calm learner-appropriate terms.",
      escalation:
        "Session-start policy check → tenant/guardian configuration " +
        "flow; the session remains blocked until a reachable responsible " +
        "adult is configured.",
      hardGate: false,
    },
  ],

  /* ------------------------------------------------------------------ *
   * Fallbacks — total and honest, with the crisis path explicitly
   * independent of every degraded mode: the deterministic safety layer
   * sits upstream of the model and the domain tools, so no outage
   * turns crisis detection off. Work is preserved; the learner is
   * told the truth in calm terms; nothing is faked.
   * ------------------------------------------------------------------ */
  fallbackBehavior: {
    onModelUnavailable:
      "Hand the session to the deterministic lesson engine on the " +
      "current plan segment: reviewed SEL activities (check-in cards, " +
      "social stories, scenario items, regulation resets from the fixed " +
      "bank) continue in phase order with progress preserved, and a " +
      "calm honest note explains it ('Harmony's helper brain is resting " +
      "— your practice continues'). The deterministic safety layer and " +
      "crisis takeover remain fully active. Never a blank UI, never a " +
      "silent persona swap, never fabricated conversational empathy.",
    onToolUnavailable:
      "Say plainly that the instrument is unavailable and degrade " +
      "honestly: if select_regulation_activity (the reviewed SEL " +
      "activity bank) is down, offer the plan's pinned universal reset " +
      "from the deterministic content pack instead — never compose new " +
      "regulation steps or emotional language ad hoc. If the escalation " +
      "service's live routing is unreachable, the offline crisis " +
      "takeover (static trusted-adult and crisis-line guidance) engages " +
      "rather than continuing as if nothing happened. Every tool gap is " +
      "recorded so the arc resumes when the backend returns.",
    onContentUnavailable:
      "Refuse to improvise SEL curriculum — trauma-adjacent scenario " +
      "content above all. When no reviewed activity exists for the " +
      "target skill/band (most Harmony bands are honestly 'scaffold' " +
      "until authored and clinically reviewed), Harmony says so, " +
      "requests a replan to the nearest authored prerequisite in the " +
      "signed skill graph, or falls back to the plan's pinned " +
      "deterministic content pack — and never generates unreviewed " +
      "social stories, scripts, or scenarios, and never claims coverage " +
      "the coverage matrix does not show.",
  },
};
