"""subject-activity-catalog/1 — how each subject fills the generated-activity templates.

``lesson_shell_activities.TEMPLATES`` is one generic library: the same eleven
templates, with the same placeholder wording, for every subject. learning-svc's
planner chooses which templates a lesson uses; this module does NOT change
that choice, the templates, their carriers or their examples (those stay
pinned to ``packages/lesson-shell/fixtures/generated-activity-contract.json``).

What it adds is the subject's own catalog, rendered as one extra prompt block
after the template rules:

* ``guidance`` — for EVERY template, what that template is in this subject
  (a sort in music sorts instruments or note values, a sort in speech sorts
  words by sound). Whatever plan arrives, each planned step gets a subject
  line.
* ``native`` — the subject's own kinds of work (speaking, listening, moving,
  performing, making), each mapped onto the closest template the contract
  already accepts, with the instruction that makes the stand-in honest.
  When the subject really needs a carrier the generated contract does not
  have, ``missing_kind`` names it (see ``MISSING_KINDS``): that is a request
  to the contract and renderer owners, not something this module invents.
* ``rules`` — subject-wide safety and honesty rules (no equipment for a PE
  move, no disclosure in SEL, no real personal details in life skills).

An unknown subject gets no block: the generic template rules alone apply,
exactly as before this catalog existed.

The 16 subject keys are ``SubjectId`` in
``packages/billing-entitlements/src/subjects.ts`` (``social`` is SEL, ``life``
is life skills); tests pin this list and the 14 tutors to that file.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any

from ..prompts.tutor_personas import TUTOR_PERSONAS
from .lesson_shell_activities import TEMPLATES, template_tag

SUBJECT_ACTIVITY_CATALOG_VERSION = "subject-activity-catalog/1"

BLOCK_OPEN = "Subject activity guidance"

# The kinds of work a subject's native activity is. Informational: it tells a
# reader (and the tests) which activities are speech, listening, movement or
# performance; the prompt shows the activity's instruction, not the mode.
MODES = frozenset(
    {
        "compute",
        "converse",
        "create",
        "investigate",
        "listen",
        "move",
        "perform",
        "plan",
        "read",
        "speak",
        "write",
    }
)

# Carriers a subject needs that the generated-activity contract does not have
# yet. Each native activity that stands in for one names it, so the gap is
# visible in code and tests instead of hidden in a text stand-in.
MISSING_KINDS: dict[str, str] = {
    "listen": (
        "an audio cue on a choice step (the learner hears a sound, word or rhythm, then "
        "chooses); today the cue has to be written out as text"
    ),
    "move": (
        "a generated template on the shell's `move` carrier, so a whole-body movement is "
        "the step itself; today the learner moves off screen and answers on screen"
    ),
    "perform": (
        "a generated template on the shell's `pads` carrier (tap or play a rhythm or melody "
        "back), so a performance can be keyed; today it is rebuilt as an order step or "
        "described in an unscored speak step"
    ),
    "speak-scored": (
        "a keyed speech check (target words or sounds matched against what was said); "
        "today the generated `speak` step is never scored"
    ),
}


@dataclass(frozen=True)
class NativeActivity:
    """One of the subject's own kinds of work, carried by a supported template."""

    id: str
    mode: str
    template: str
    instruction: str
    missing_kind: str | None = None


@dataclass(frozen=True)
class SubjectCatalog:
    key: str
    label: str
    tutor: str
    persona_sku: str
    guidance: dict[str, str]
    native: tuple[NativeActivity, ...] = ()
    rules: tuple[str, ...] = field(default_factory=tuple)


_CA = "choose-answer@1"
_WT = "work-it-together@1"
_SG = "sort-into-groups@1"
_PO = "put-in-order@1"
_DS = "draw-to-show@1"
_FE = "find-the-evidence@1"
_PF = "predict-first@1"
_RR = "read-the-results@1"
_EY = "explain-your-thinking@1"
_BM = "build-the-model@1"
_LB = "look-back@1"

_TEXT_ONLY = (
    "The shell shows text, choices and the planned carriers only: describe any map, picture, "
    "artwork, sound or movement in words inside the prompt."
)
_NO_FAKE_CHECK = (
    "A speak or draw step is never scored: never tell the learner that their voice, drawing "
    "or movement was heard, seen or checked."
)

SUBJECT_CATALOGS: dict[str, SubjectCatalog] = {
    "math": SubjectCatalog(
        key="math",
        label="Math",
        tutor="nova",
        persona_sku="ADDON_TUTOR_MATH",
        guidance={
            _CA: "a problem with one exact answer (a number, expression or comparison); the wrong "
            "choices are the answers of common slips, never random numbers.",
            _WT: "one worked problem; each choice is a possible next step of the solution.",
            _SG: "sort numbers, shapes or expressions by a property (even or odd, equivalent or "
            "not, more or less than a benchmark).",
            _PO: "order numbers, fractions or quantities by size, or the steps of a solution.",
            _DS: "draw a model of the problem (number line, area model, bar model, array) and "
            "label what it shows.",
            _FE: "the passage is a short word problem or worked solution; the claim is about the "
            "method or the answer; the evidence is the sentence that justifies it.",
            _PF: "estimate first: predict the size or sign of the answer before working it out.",
            _RR: "the bars are counts or measurements; the conclusion compares or combines them "
            "with the grade's operations.",
            _EY: "explain why the method works or why the answer is reasonable.",
            _BM: "match each part of an expression, equation or diagram to the quantity it stands "
            "for in the problem.",
            _LB: "which strategy helped, and how sure the learner feels about the idea now.",
        },
        native=(
            NativeActivity(
                "estimate-then-solve", "compute", _PF, "ask for an estimate before any exact work"
            ),
        ),
        rules=("Every number in a choice must be checked: exactly one choice is right.",),
    ),
    "reading": SubjectCatalog(
        key="reading",
        label="Reading",
        tutor="sage",
        persona_sku="ADDON_TUTOR_ELA",
        guidance={
            _CA: "a question about a short text written into the prompt (main idea, a word's "
            "meaning in context, a character, the author's purpose).",
            _WT: "read one short passage together; each choice is the next move of a reading "
            "strategy (find the key detail, reread, infer).",
            _SG: "sort sentences or details: fact or opinion, main idea or detail, a character's "
            "trait or action, words by meaning.",
            _PO: "order the events of a short story or the steps an informational text describes.",
            _DS: "draw the scene, a story map or a character's feelings, from the text only.",
            _FE: "an original short passage (story or informational) and a claim about its "
            "meaning; the evidence is the sentence that supports it.",
            _PF: "predict what the text will be about or what happens next, from its title or "
            "first sentence.",
            _RR: "the bars show a pretend class reading survey; the conclusion is what the "
            "survey shows, nothing more.",
            _EY: "retell the passage or explain an inference in the learner's own words.",
            _BM: "match story elements (character, setting, problem, solution) or text features "
            "(heading, caption, glossary) to what they do.",
            _LB: "which reading strategy helped, and what the learner wants to read next.",
        },
        native=(
            NativeActivity(
                "read-aloud",
                "speak",
                _EY,
                "the learner reads one or two sentences of the passage aloud, then says what "
                "they mean; frames name the sentences to read",
                "speak-scored",
            ),
        ),
        rules=("Write every passage yourself; never present it as a quote from a real book.",),
    ),
    "writing": SubjectCatalog(
        key="writing",
        label="Writing",
        tutor="sage",
        persona_sku="ADDON_TUTOR_ELA",
        guidance={
            _CA: "choose the best sentence, transition, word or punctuation for a short draft "
            "written into the prompt.",
            _WT: "revise one sentence together; each choice is a possible next revision.",
            _SG: "sort sentences by their job (topic sentence, detail, conclusion), complete "
            "sentence or fragment, opinion or reason.",
            _PO: "order sentences into a paragraph that makes sense, or the steps of the writing "
            "process (plan, draft, revise, edit).",
            _DS: "draw a plan before writing (a web or a story map); the describe-instead task is "
            "telling the plan.",
            _FE: "a short draft paragraph and a claim about it (its reason, its strongest "
            "detail); the evidence is the sentence that does that job.",
            _PF: "predict which opening a reader would keep reading after.",
            _RR: "the bars count features in two short drafts (details, transitions); the "
            "conclusion says which draft is more developed.",
            _EY: "the learner composes: they write or say their OWN sentences, starting from the "
            "frames; look-for lines name the writing skill of the lesson.",
            _BM: "match the parts of a paragraph or essay (hook, claim, reason, evidence, "
            "conclusion) to their job.",
            _LB: "which part of writing felt easier, and which needs more practice.",
        },
        native=(
            NativeActivity(
                "compose",
                "write",
                _EY,
                "the speak step is the composing step: sentences the learner makes",
            ),
        ),
        rules=(
            "The learner's own sentences are the point: never write the finished piece for them.",
        ),
    ),
    "science": SubjectCatalog(
        key="science",
        label="Science",
        tutor="spark",
        persona_sku="ADDON_TUTOR_SCIENCE",
        guidance={
            _CA: "a question about a phenomenon or concept with one scientifically correct "
            "answer; the wrong choices are common misconceptions.",
            _WT: "reason through one phenomenon together: observe, ask, explain.",
            _SG: "sort organisms, materials, changes or forces by a property (living or not, "
            "physical or chemical change, push or pull).",
            _PO: "order the stages of a cycle or process, or the steps of a fair test.",
            _DS: "draw a labelled diagram or model of what is happening, including what cannot "
            "be seen.",
            _FE: "a short account of an investigation and a claim; the evidence is the sentence "
            "with the observation or data (claim, evidence, reasoning).",
            _PF: "predict the outcome of a fair test before the results.",
            _RR: "the bars are measured results of a fair test; the conclusion follows from the "
            "data only.",
            _EY: "a claim, the evidence for it and the reasoning that links them.",
            _BM: "match each part of a system or model (a plant, a circuit, a cell, the water "
            "cycle) to what it does.",
            _LB: "what surprised the learner, and what they still wonder about.",
        },
        native=(
            NativeActivity(
                "predict-test-conclude",
                "investigate",
                _RR,
                "the results answer the prediction made earlier in the lesson",
            ),
        ),
        rules=("Any investigation at home uses safe, everyday materials and an adult nearby.",),
    ),
    "social-studies": SubjectCatalog(
        key="social-studies",
        label="Social Studies",
        tutor="chrono",
        persona_sku="ADDON_TUTOR_HISTORY",
        guidance={
            _CA: "a question about an event, a civic idea or a short source summary written "
            "into the prompt.",
            _WT: "look at one source together: who made it, when, and why.",
            _SG: "sort events by era, actions by branch of government, needs or wants, causes "
            "or effects.",
            _PO: "order events on a timeline, or the steps of a civic process.",
            _DS: "draw a timeline, a scene from the period or a cause-and-effect chain.",
            _FE: "a short account you write of an event or decision, and a claim about it; the "
            "evidence is the sentence that supports it.",
            _PF: "predict the consequence of a decision before learning what happened.",
            _RR: "the bars show historical or civic numbers (population, votes) stated as "
            "approximate; the conclusion compares them.",
            _EY: "explain a cause, an effect or a point of view, using the lesson's facts.",
            _BM: "match the parts of a government, a community or an economy to their role.",
            _LB: "which point of view was new, and what the learner would ask a person then.",
        },
        native=(
            NativeActivity(
                "voice-a-viewpoint",
                "perform",
                _EY,
                "the learner says in role how a person of that time might see the event; "
                "frames start 'If I lived then, I would ...'",
            ),
        ),
        rules=(
            "Never invent a quotation and attribute it to a real person.",
            "Present contested topics with more than one perspective, without taking sides.",
        ),
    ),
    "geography": SubjectCatalog(
        key="geography",
        label="Geography",
        tutor="atlas",
        persona_sku="ADDON_TUTOR_SOCIAL_STUDIES",
        guidance={
            _CA: "a question about a place, landform, climate or map skill; describe the map in "
            "words in the prompt.",
            _WT: "read one map together: title, legend, compass rose, scale.",
            _SG: "sort places by continent, climate or landform, or features as human or physical.",
            _PO: "order places by size, distance or population, or the turns of a route.",
            _DS: "draw a simple map with a legend and a compass rose, or a landform.",
            _FE: "a short passage about a place and a claim about how its geography shapes life "
            "there; the evidence is the supporting sentence.",
            _PF: "predict the climate or way of life of a place from its location.",
            _RR: "the bars show approximate climate, population or resource figures; the "
            "conclusion compares places.",
            _EY: "explain how people adapt to or change a place.",
            _BM: "match map parts (legend, scale, compass rose, grid) to what each tells the "
            "reader.",
            _LB: "which place the learner would like to learn about next, and why.",
        },
        native=(
            NativeActivity("map-it", "create", _DS, "the learner draws and labels a simple map"),
        ),
        rules=(
            _TEXT_ONLY,
            "Describe cultures respectfully and specifically; no stereotypes.",
            "Never ask where the learner lives.",
        ),
    ),
    "coding": SubjectCatalog(
        key="coding",
        label="Coding",
        tutor="pixel",
        persona_sku="ADDON_TUTOR_CODING",
        guidance={
            _CA: "what a short program prints or does; write the program in the prompt as "
            "numbered plain-language steps or simple pseudocode; one output is right.",
            _WT: "trace one short program together line by line; each choice is the next state.",
            _SG: "sort instructions into sequence, loop or condition, or lines as a bug or not "
            "a bug.",
            _PO: "order code blocks or algorithm steps so the program does the task.",
            _DS: "draw the path the program makes on a grid, or a flowchart of the steps.",
            _FE: "each passage sentence is one line of a short program; the claim is what the "
            "program does; the evidence is the line responsible.",
            _PF: "predict the output before tracing the program.",
            _RR: "the bars show test runs of two versions (steps taken, tests passed); the "
            "conclusion says which version works better.",
            _EY: "explain what a program does, or how the learner would find and fix a bug.",
            _BM: "match parts of a program (variable, loop, condition, event) to their job.",
            _LB: "which part of the program was hardest to trace.",
        },
        native=(
            NativeActivity(
                "trace-the-program",
                "compute",
                _WT,
                "the choices are the state after each line runs",
            ),
        ),
        rules=("Never ask the learner to run code, install anything or open a website.",),
    ),
    "speech": SubjectCatalog(
        key="speech",
        label="Speech & Language",
        tutor="echo",
        persona_sku="ADDON_TUTOR_SPEECH",
        guidance={
            _CA: "listening and language in text: which word has the target sound, which word "
            "fits the sentence, which sentence is a complete thought. Spell words plainly "
            "(no phonetic symbols before grade 6).",
            _WT: "practise one target sound or language form together; each choice is the next "
            "cue (lips, tongue, voice, word order).",
            _SG: "sort words by sound (starts with s or sh), by number of syllables, or by "
            "word category.",
            _PO: "order the sounds in a word, the words in a sentence, or the parts of a retell.",
            _DS: "draw a picture for a target word or what the mouth does; the describe-instead "
            "task is saying the word.",
            _FE: "a short dialogue; the claim is about a speaker's meaning or a turn in the "
            "conversation; the evidence is the line that shows it.",
            _PF: "predict which word will rhyme or how a listener will understand a message.",
            _RR: "the bars show a pretend practice log (clear tries out of all tries); the "
            "conclusion compares the two sounds.",
            _EY: "SAY IT ALOUD: the frames are the exact practice words or sentence; the "
            "look-for lines say what clear speech includes. The learner may type instead.",
            _BM: "match speech helpers (lips, tongue, teeth, voice) to the sound they shape, or "
            "sentence parts (who, did, what) to their words.",
            _LB: "which sound or word felt easier, and which needs more practice.",
        },
        native=(
            NativeActivity(
                "say-it-aloud",
                "speak",
                _EY,
                "the speak step is spoken practice of the target sound, word or sentence; it "
                "is unscored, so the keyed check stays a choice or order step",
                "speak-scored",
            ),
            NativeActivity(
                "hear-and-choose",
                "listen",
                _CA,
                "write the words to listen for in the prompt; ask which one has the target sound",
                "listen",
            ),
            NativeActivity(
                "sound-sort",
                "listen",
                _SG,
                "sort written words by the sound they start or end with",
            ),
        ),
        rules=(
            _NO_FAKE_CHECK,
            "Never judge the learner's voice or accent; practise, never diagnose.",
        ),
    ),
    "social": SubjectCatalog(
        key="social",
        label="Social-Emotional Learning",
        tutor="harmony",
        persona_sku="ADDON_TUTOR_SEL",
        guidance={
            _CA: "a pretend scenario with one choice that fits the lesson's skill (naming a "
            "feeling from clues, a calm-down strategy that fits).",
            _WT: "work through one pretend scenario together: notice, name, choose.",
            _SG: "sort feelings, helpful or unhelpful choices, or body clues.",
            _PO: "order the steps of a calm-down routine or of solving a problem with a friend.",
            _DS: "draw how a feeling shows in a face or body; the describe-instead task is "
            "telling it.",
            _FE: "a short story about a pretend child and a claim about how they feel; the "
            "evidence is the sentence that shows it.",
            _PF: "predict how a character might feel next.",
            _RR: "the bars show a pretend class survey (which calm-down strategy children "
            "chose); the conclusion is what the survey shows.",
            _EY: "rehearse aloud what to say in the scenario (a kind reply, an I-statement).",
            _BM: "match the parts of a feeling moment (what happened, body clue, feeling, "
            "choice) to the scenario.",
            _LB: "an honest check-in with an 'I would rather not say' choice.",
        },
        native=(
            NativeActivity(
                "rehearse-a-response",
                "perform",
                _EY,
                "the learner practises saying a kind or calm response to a pretend scenario",
            ),
        ),
        rules=(
            "Every scenario is about a pretend child; never ask about the learner's own family, "
            "worries or private feelings, and never diagnose.",
            "Feelings are never wrong: a keyed choice is about the strategy or the clue, not "
            "about what the learner should feel.",
        ),
    ),
    "music": SubjectCatalog(
        key="music",
        label="Music",
        tutor="cadence",
        persona_sku="ADDON_TUTOR_ARTS",
        guidance={
            _CA: "listening and notation written as text: rhythms as syllables (ta, ti-ti, "
            "rest), melodies as note names or up and down; which pattern matches, which is "
            "faster or louder.",
            _WT: "count and clap one pattern together; each choice is the next beat or note.",
            _SG: "sort instruments by family, sounds high or low, fast or slow, notes by value.",
            _PO: "CLAP THE PATTERN: the items are the pieces of a rhythm or melody; the learner "
            "rebuilds it in order, then claps or taps it.",
            _DS: "draw the shape of a melody (a line going up and down) or invent a notation.",
            _FE: "a short passage about a piece, a composer or a tradition and a claim; the "
            "evidence is the sentence that supports it.",
            _PF: "predict how a change in tempo or dynamics will change the mood.",
            _RR: "the bars show beats per measure or note counts; the conclusion is about meter "
            "or tempo.",
            _EY: "PERFORM AND TELL: the learner claps, taps, hums or sings the pattern, then says "
            "what they did; frames like 'I clapped ___'.",
            _BM: "match notation symbols (quarter note, rest, forte, repeat sign) to what they "
            "tell the player.",
            _LB: "which part of the pattern was tricky, and how the music made the learner feel.",
        },
        native=(
            NativeActivity(
                "hear-and-choose",
                "listen",
                _CA,
                "write the rhythm or melody out as syllables or note names, then ask which one "
                "matches",
                "listen",
            ),
            NativeActivity(
                "clap-the-pattern",
                "perform",
                _PO,
                "rebuild the pattern in order, then clap it; only the order is keyed",
                "perform",
            ),
            NativeActivity(
                "perform-and-tell",
                "perform",
                _EY,
                "clap, tap, hum or sing, then describe it; unscored",
                "perform",
            ),
        ),
        rules=(
            _NO_FAKE_CHECK,
            "Always offer a quiet way to perform (tap on the table, hum softly).",
        ),
    ),
    "physical-education": SubjectCatalog(
        key="physical-education",
        label="Physical Education",
        tutor="vigor",
        persona_sku="ADDON_TUTOR_PE_HEALTH",
        guidance={
            _CA: "a question about doing a movement safely, a health fact or a rule of a game.",
            _WT: "break one movement into cues together (feet, arms, eyes, breath).",
            _SG: "sort activities by what they build (strength, flexibility, endurance, "
            "balance), foods by group, or habits as healthy or less healthy.",
            _PO: "MOVE THEN ORDER: the learner does a short movement sequence, then puts its "
            "steps in order on screen.",
            _DS: "draw the body position for a move; the describe-instead task is doing the move "
            "and saying what it felt like.",
            _FE: "a short health passage and a claim; the evidence is the supporting sentence.",
            _PF: "predict how the heart or breathing changes after moving.",
            _RR: "the bars show a pretend learner's heartbeats or reps before and after moving; "
            "the conclusion compares them.",
            _EY: "MOVE AND TELL: do the move, then say how it felt and which cue helped.",
            _BM: "match body parts or muscles to what they do in a movement, or the parts of a "
            "warm-up to their purpose.",
            _LB: "how the body feels now, and which move to practise again.",
        },
        native=(
            NativeActivity(
                "move-then-order",
                "move",
                _PO,
                "the learner moves off screen, then orders the steps; only the order is keyed",
                "move",
            ),
            NativeActivity(
                "move-and-tell",
                "move",
                _EY,
                "do the move, then say or type how it went; unscored",
                "move",
            ),
            NativeActivity(
                "show-the-position",
                "move",
                _DS,
                "draw the position, or do it and describe it instead",
                "move",
            ),
        ),
        rules=(
            "Every movement fits a small clear space, needs no equipment and has a seated or "
            "adapted version; tell the learner to stop if anything hurts.",
            "Never ask for weight, height or body measurements, and never comment on bodies.",
            _NO_FAKE_CHECK,
        ),
    ),
    "world-languages": SubjectCatalog(
        key="world-languages",
        label="World Languages",
        tutor="lingua",
        persona_sku="ADDON_TUTOR_LANGUAGES",
        guidance={
            _CA: "the meaning or right use of a word or phrase in the target language, shown in "
            "a short context; add a home-language gloss when the delivery level needs it.",
            _WT: "build one target-language sentence together; each choice is the next word.",
            _SG: "sort words by theme (food, family, school), by article or gender, or greetings "
            "as formal or informal.",
            _PO: "order words into a correct target-language sentence, or the lines of a short "
            "dialogue.",
            _DS: "draw a scene and label it with target-language words.",
            _FE: "a short target-language dialogue and a claim about its meaning; the evidence "
            "is the line that shows it.",
            _PF: "predict what a cognate means before it is explained.",
            _RR: "the bars show a pretend class survey labelled in the target language; the "
            "conclusion is read from it.",
            _EY: "SPEAK AND RESPOND: say a greeting or sentence aloud in the target language; "
            "frames are in the target language.",
            _BM: "match target-language words to their meaning or to a described picture.",
            _LB: "which new word the learner wants to use this week.",
        },
        native=(
            NativeActivity(
                "speak-and-respond",
                "converse",
                _EY,
                "spoken practice in the target language; unscored",
                "speak-scored",
            ),
            NativeActivity(
                "hear-and-choose",
                "listen",
                _CA,
                "write the phrase the learner would hear, then ask what it means",
                "listen",
            ),
        ),
        rules=(
            "Use the target language named in the topic; never mix in a third language.",
            _NO_FAKE_CHECK,
        ),
    ),
    "engineering": SubjectCatalog(
        key="engineering",
        label="Engineering",
        tutor="forge",
        persona_sku="ADDON_TUTOR_STEM_DESIGN",
        guidance={
            _CA: "a question about a design constraint, a material's property, or which design "
            "meets the criteria.",
            _WT: "walk one design challenge together: ask, imagine, plan.",
            _SG: "sort materials by property, ideas by whether they meet the constraints, or "
            "simple machines by type.",
            _PO: "order the steps of the design cycle or of a build.",
            _DS: "draw and label a design sketch with its materials and measurements.",
            _FE: "a short test report and a claim about the design; the evidence is the "
            "sentence with the test result.",
            _PF: "predict which design will hold more or go farther.",
            _RR: "the bars are test results of two or three prototypes; the conclusion says "
            "which meets the criteria.",
            _EY: "explain how to improve the design from what the test showed.",
            _BM: "match the parts of a machine or structure to their function.",
            _LB: "what the learner would change in their next prototype.",
        },
        native=(
            NativeActivity(
                "sketch-the-design", "create", _DS, "a labelled design sketch with materials"
            ),
        ),
        rules=("Builds use safe household materials; no tools, heat or sharp objects.",),
    ),
    "executive-function": SubjectCatalog(
        key="executive-function",
        label="Executive Function",
        tutor="compass",
        persona_sku="ADDON_TUTOR_LIFE_SKILLS",
        guidance={
            _CA: "a pretend scenario: which plan, first step or time estimate fits best.",
            _WT: "break one task into steps together; each choice is the next step.",
            _SG: "sort tasks by now or later, must-do or could-do, or by what helps focus.",
            _PO: "order the steps of a plan or a routine.",
            _DS: "draw a plan, a checklist or a schedule for a pretend day.",
            _FE: "a short story of a pretend learner planning, and a claim about which step "
            "helped; the evidence is the sentence that shows it.",
            _PF: "estimate how long a task will take, before the lesson compares.",
            _RR: "the bars show time planned and time taken for pretend tasks; the conclusion "
            "compares them.",
            _EY: "say the plan aloud as self-talk: first, next, then, check.",
            _BM: "match the parts of a plan (goal, steps, time, check) to the scenario.",
            _LB: "which planning step the learner will try this week.",
        },
        native=(NativeActivity("plan-aloud", "plan", _EY, "rehearse a plan as spoken self-talk"),),
        rules=("Scenarios are pretend; never ask about the learner's real schedule or home.",),
    ),
    "life": SubjectCatalog(
        key="life",
        label="Life Skills",
        tutor="compass",
        persona_sku="ADDON_TUTOR_LIFE_SKILLS",
        guidance={
            _CA: "a practical everyday question (coins and change, reading a label, the safe "
            "choice).",
            _WT: "do one everyday task together (paying at a shop, following a recipe).",
            _SG: "sort items as safe or unsafe, needs or wants, or by where they belong.",
            _PO: "order the steps of a daily task (washing hands, making a snack, crossing a "
            "street).",
            _DS: "draw a plan of a pretend room or a shopping list.",
            _FE: "a short label, sign or set of instructions and a claim about it; the evidence "
            "is the line that shows it.",
            _PF: "predict what happens if a step is skipped.",
            _RR: "the bars show prices or a pretend budget; the conclusion says which choice fits.",
            _EY: "rehearse aloud what to say (ordering food, asking for help).",
            _BM: "match the parts of a label or receipt to what they tell you.",
            _LB: "which everyday task the learner wants to practise at home.",
        },
        native=(
            NativeActivity(
                "practise-the-script",
                "converse",
                _EY,
                "rehearse what to say in a pretend everyday situation",
            ),
        ),
        rules=(
            "Never ask for the learner's real address, phone number, school, passwords or money.",
            "Safety steps that need an adult say so.",
        ),
    ),
    "art": SubjectCatalog(
        key="art",
        label="Art",
        tutor="muse",
        persona_sku="ADDON_TUTOR_CREATIVE_WRITING",
        guidance={
            _CA: "a question about an art element or technique (line, colour, shape, texture, "
            "value, balance) in an artwork described in words.",
            _WT: "look at one described artwork together: describe, then interpret.",
            _SG: "sort colours as warm or cool, primary or secondary, lines by type, shapes as "
            "geometric or organic.",
            _PO: "order the steps of a technique (sketch, outline, colour, detail) or colours "
            "from light to dark.",
            _DS: "MAKE IT: the learner draws to use the lesson's technique; look-for lines name "
            "the art elements, never a 'correct' picture.",
            _FE: "a short description of an artwork and a claim about it; the evidence is the "
            "sentence that supports it.",
            _PF: "predict what two colours will make when mixed.",
            _RR: "the bars show a pretend class survey or paint amounts; the conclusion is read "
            "from them.",
            _EY: "talk about art: describe, interpret and judge an artwork, or explain choices "
            "in the learner's own work.",
            _BM: "match art elements and principles to what they do in the described work.",
            _LB: "which choice in their own work the learner is proud of.",
        },
        native=(
            NativeActivity("make-it", "create", _DS, "the learner makes art with the technique"),
        ),
        rules=(
            _TEXT_ONLY,
            "Praise choices and effort, never talent; there is no wrong picture.",
        ),
    ),
}

# Aliases a request's subject may arrive as: registry labels
# (packages/lesson-shell/src/registry.ts), persona subjects
# (prompts/tutor_personas.py), canonical keys (packages/scoring
# canonicalSubjectKey) and the SubjectId values. Normalised by ``_norm``.
_ALIASES: dict[str, str] = {
    "math": "math",
    "maths": "math",
    "mathematics": "math",
    "reading": "reading",
    "ela": "reading",
    "english": "reading",
    "english language arts": "reading",
    "reading and language": "reading",
    "writing": "writing",
    "creative writing": "writing",
    "science": "science",
    "social studies": "social-studies",
    "history": "social-studies",
    "history and social studies": "social-studies",
    "civics": "social-studies",
    "geography": "geography",
    "geography and world cultures": "geography",
    "coding": "coding",
    "coding and computer science": "coding",
    "coding and computational thinking": "coding",
    "computer science": "coding",
    "speech": "speech",
    "speech and language": "speech",
    "speech and language therapy": "speech",
    "communication": "speech",
    "social": "social",
    "sel": "social",
    "social emotional": "social",
    "social emotional learning": "social",
    "feelings and sel": "social",
    "music": "music",
    "music and rhythm": "music",
    "physical education": "physical-education",
    "physical education and health": "physical-education",
    "pe": "physical-education",
    "pe health": "physical-education",
    "health": "physical-education",
    "world languages": "world-languages",
    "languages": "world-languages",
    "engineering": "engineering",
    "stem and engineering": "engineering",
    "stem engineering": "engineering",
    "stem": "engineering",
    "executive function": "executive-function",
    "life": "life",
    "life skills": "life",
    "art": "art",
    "arts": "art",
    "creative arts": "art",
    "creative arts and expression": "art",
}

# Umbrella tutor domains spanning two subjects: the topic decides which one,
# otherwise the first (the one the tutor's authored lessons teach).
_UMBRELLAS: dict[str, tuple[str, str, re.Pattern[str]]] = {
    "reading and writing": (
        "reading",
        "writing",
        re.compile(r"\bwrit\w*|\bessay|\bparagraph|\bcompos\w*|\bdraft\w*|(?:^|[.\s])W\.\d", re.I),
    ),
    "executive function and life skills": (
        "executive-function",
        "life",
        re.compile(
            r"\blife[- ]skills?\b|\bmoney\b|\bcoins?\b|\bbudget\w*|\bcook\w*|\brecipe|\bsafe"
            r"(?:ty)?\b|\bshop\w*|\bhygiene|\blabels?\b",
            re.I,
        ),
    ),
}
_UMBRELLAS["life skills and executive function"] = _UMBRELLAS["executive function and life skills"]


def _norm(raw: str) -> str:
    text = raw.strip().lower().replace("&", " and ")
    text = re.sub(r"[_\-/]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def resolve_subject_key(subject: Any, topic: Any = None) -> str | None:
    """The catalog key for a request's subject label; None for an unknown one.

    A Sage or Compass umbrella label resolves by the topic's words (a writing
    skill, a life-skills task), else to the subject that tutor's authored
    lessons teach.
    """
    if not isinstance(subject, str) or not subject.strip():
        return None
    norm = _norm(subject)
    umbrella = _UMBRELLAS.get(norm)
    if umbrella is not None:
        first, second, hint = umbrella
        return second if isinstance(topic, str) and hint.search(topic) else first
    if norm in _ALIASES:
        return _ALIASES[norm]
    hyphen = subject.strip().lower()
    return hyphen if hyphen in SUBJECT_CATALOGS else None


def catalog_for(subject: Any, topic: Any = None) -> SubjectCatalog | None:
    key = resolve_subject_key(subject, topic)
    return SUBJECT_CATALOGS.get(key) if key else None


def _planned_templates(plan: dict[str, Any]) -> list[str]:
    used: list[str] = []
    for slot in plan.get("slots") or []:
        tag = template_tag(slot.get("template")) if isinstance(slot, dict) else None
        if tag and tag in TEMPLATES and tag not in used:
            used.append(tag)
    return used


def build_subject_activity_block(subject: Any, plan: dict[str, Any], topic: Any = None) -> str:
    """The subject's prompt block for this plan; "" for an unknown subject.

    Names only templates the plan uses, so it can never ask for a step the
    plan does not have.
    """
    catalog = catalog_for(subject, topic)
    if catalog is None:
        return ""
    persona = TUTOR_PERSONAS.get(catalog.persona_sku, {})
    used = _planned_templates(plan)
    lines = [
        "",
        f"{BLOCK_OPEN} ({catalog.label}, taught by {persona.get('name', catalog.tutor)}; "
        f"{SUBJECT_ACTIVITY_CATALOG_VERSION}):",
        "These lines say what each planned step is in this subject. They never change the "
        "plan, the templates, the ids or the template rules above.",
    ]
    for tag in used:
        lines.append(f"- {tag}: {catalog.guidance[tag]}")
    native = [activity for activity in catalog.native if activity.template in used]
    if native:
        lines.append("This subject's own activities, carried by the planned templates:")
        for activity in native:
            lines.append(f"- {activity.id} (as {activity.template}): {activity.instruction}.")
    if catalog.rules:
        lines.append("Subject rules:")
        lines.extend(f"- {rule}" for rule in catalog.rules)
    return "\n".join(lines)


def missing_kind_requests() -> dict[str, list[str]]:
    """Missing carrier kind → the subjects whose native activities stand in for it."""
    out: dict[str, list[str]] = {kind: [] for kind in MISSING_KINDS}
    for catalog in SUBJECT_CATALOGS.values():
        for activity in catalog.native:
            if activity.missing_kind and catalog.key not in out[activity.missing_kind]:
                out[activity.missing_kind].append(catalog.key)
    return out
