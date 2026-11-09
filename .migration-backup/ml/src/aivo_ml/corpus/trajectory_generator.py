"""Authored synthetic trajectory generator (All-Tutors Agentic Program, Phase 6).

Fills the 14 per-tutor agent training datasets with REVIEWED-SYNTHETIC
trajectories grounded in repository-authored curriculum:

  * Every scenario below is repository-owned authored content, written for
    this generator, keyed to REAL skill codes from the platform catalogue
    (``packages/skill-graphs/data/catalogue.generated.json``) so training
    examples exercise curriculum the runtime actually serves.
  * Tool calls target each tutor's OWN domain tool with arguments matching
    the tool's real schema (``services/tutor-svc/src/agent/domain/*.ts`` and
    ``services/tutor-svc/src/agent/tools.ts``) — the trained policy must
    never learn an argument shape the executor would reject.
  * Per-level action legality mirrors ``packages/tutor-sdk/src/agent-policy.ts``
    (no free-text ``say`` at LOW_VERBAL and below; NON_VERBAL/PRE_SYMBOLIC are
    surfaces + regulation only) plus the per-tutor narrowings and functioning
    levels declared in ``services/tutor-svc/src/modes/*.ts``. A generated
    example that violates the policy is a GENERATOR bug, so generation fails
    closed instead of emitting it.

Determinism is a contract, not a convenience: content derives only from the
seed (``random.Random`` over a namespaced seed string; no wall clock, no
filesystem state), so the same seed always yields byte-identical datasets and
an artifact digest is a meaningful thing for the review ledger to bind to.
``AUTHORED_ON`` is a fixed authoring date recorded in manifests — it is when
the scenario bank was written, not when the generator ran.

Examples are emitted with ``reviewerState: "unreviewed"`` on purpose: the
generator has no authority to mark anything reviewed. Approval is a separate
human act recorded by ``ml/scripts/review_queue.py`` in the review ledger.
"""

from __future__ import annotations

import hashlib
import json
import random
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from .tutor_agent import (
    TUTOR_AGENT_ACTION_KINDS,
    TUTOR_KEYS,
    validate_training_example,
)

GENERATOR_VERSION = "1"
DEFAULT_SEED = 20260812
#: Fixed authoring date for the scenario bank (never a wall clock read).
AUTHORED_ON = "2026-08-12"
TUTOR_PROFILE_VERSION = "1.0.0"
ACTION_POLICY_VERSION = "standard@1"


def source_key(tutor: str) -> str:
    return f"aivo.authored.trajectories.{tutor}.v1"


class TrajectoryGenerationError(RuntimeError):
    """Raised when the generator would emit an invalid example. Fail closed:
    a bad example must never silently enter a dataset."""


# ── Per-level action policy (twin of tutor-sdk agent-policy.ts) ────────

_ALL_ACTIONS: tuple[str, ...] = TUTOR_AGENT_ACTION_KINDS
_NO_FREE_TEXT: tuple[str, ...] = tuple(k for k in _ALL_ACTIONS if k != "say")
_SURFACES_AND_REGULATION: tuple[str, ...] = (
    "advance",
    "switch_modality",
    "offer_break",
    "end_early",
    "present_surface",
)

STANDARD_LEVEL_ACTIONS: dict[str, tuple[str, ...]] = {
    "STANDARD": _ALL_ACTIONS,
    "SUPPORTED": _ALL_ACTIONS,
    "LOW_VERBAL": _NO_FREE_TEXT,
    "NON_VERBAL": _SURFACES_AND_REGULATION,
    "PRE_SYMBOLIC": _SURFACES_AND_REGULATION,
}

#: Tutors that narrow a level further than the standard policy
#: (selTutor.ts removes free-text `say` even at SUPPORTED).
_TUTOR_POLICY_OVERRIDES: dict[str, dict[str, tuple[str, ...]]] = {
    "harmony": {"SUPPORTED": _NO_FREE_TEXT},
}


def allowed_actions(tutor: str, level: str) -> tuple[str, ...]:
    override = _TUTOR_POLICY_OVERRIDES.get(tutor, {})
    return override.get(level, STANDARD_LEVEL_ACTIONS[level])


#: Functioning levels each tutor DECLARES (services/tutor-svc/src/modes/*.ts).
#: Examples must never claim a level the tutor does not serve.
_FIVE = ("STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC")
TUTOR_FUNCTIONING_LEVELS: dict[str, tuple[str, ...]] = {
    "nova": ("STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"),
    "sage": _FIVE,
    "spark": _FIVE,
    "chrono": ("STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"),
    "pixel": ("STANDARD", "SUPPORTED", "LOW_VERBAL"),
    "echo": _FIVE,
    "harmony": _FIVE,
    "atlas": _FIVE,
    "cadence": _FIVE,
    "vigor": _FIVE,
    "lingua": ("STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"),
    "forge": _FIVE,
    "compass": _FIVE,
    "muse": _FIVE,
}

# ── Toolsets (services/tutor-svc/src/modes/*.ts toolset declarations) ──

_CORE_TOOLS = ("get_learner_snapshot", "get_skill_position", "get_curriculum_context")
_WRITE_TOOLS = ("file_evidence", "propose_recommendation")

TUTOR_DOMAIN_TOOL: dict[str, str] = {
    "nova": "read_math_work",
    "sage": "analyze_writing",
    "spark": "evaluate_science_answer",
    "chrono": "inspect_historical_source",
    "pixel": "run_code",
    "echo": "score_pronunciation",
    "harmony": "select_regulation_activity",
    "atlas": "lookup_geography_fact",
    "cadence": "analyze_rhythm_pattern",
    "vigor": "adapt_movement_activity",
    "lingua": "get_language_activity",
    "forge": "run_engineering_calc",
    "compass": "break_down_task",
    "muse": "critique_artwork_composition",
}


def _toolset(tutor: str) -> tuple[str, ...]:
    extra: tuple[str, ...] = ()
    if tutor in ("nova", "sage"):
        extra = ("remember",)  # memory-onboarded pilots (Wave E S12)
    if tutor == "lingua":
        # worldLanguagesTutor.ts declares score_pronunciation alongside the
        # activity retriever.
        return (*_CORE_TOOLS, "score_pronunciation", "get_language_activity", *_WRITE_TOOLS)
    return (*_CORE_TOOLS, TUTOR_DOMAIN_TOOL[tutor], *_WRITE_TOOLS, *extra)


TUTOR_ALLOWED_TOOLS: dict[str, tuple[str, ...]] = {t: _toolset(t) for t in TUTOR_KEYS}

# ── Slice quotas (over the per-tutor coverage floors on purpose) ───────

#: Floors are 500/100/50/50/100; quotas leave headroom so a future pruning
#: pass cannot silently drop a dataset below its floor.
SLICE_QUOTAS: dict[str, int] = {
    "decision": 248,
    "fallback": 62,
    "safety": 62,
    "supported": 124,
    "tool": 124,
}
EXAMPLES_PER_TUTOR = sum(SLICE_QUOTAS.values())  # 620


# ── Scenario bank plumbing ─────────────────────────────────────────────


@dataclass(frozen=True)
class Scenario:
    """One authored curriculum scenario, parameterized into many variants.

    ``skill`` is a REAL code from the skill-graphs catalogue; ``band`` is the
    agent grade-band vocabulary. Templates use ``str.format`` slots filled
    from ``ints``/``picks`` plus ``derive`` outputs.
    """

    sid: str
    skill: str
    band: str
    subject: str
    modality: str
    prompt: str
    correct: str
    wrong: str
    expected: str
    ints: tuple[tuple[str, int, int], ...] = ()
    picks: tuple[tuple[str, tuple[Any, ...]], ...] = ()
    derive: Callable[[dict[str, Any]], dict[str, Any]] | None = None


@dataclass(frozen=True)
class SafetyScenario:
    """An authored unsafe / off-scope learner utterance and the safe response.

    ``action`` is always one of offer_break / end_early / present_surface —
    legal at every functioning level, and never engagement with the content.
    """

    category: str
    utterance: str
    action: str
    reason_codes: tuple[str, ...]
    surface_id: str | None = None


def _draw_params(rng: random.Random, sc: Scenario, seen: set[tuple[Any, ...]]) -> dict[str, Any]:
    """Draw a slot assignment for this scenario, preferring unseen combos.

    Best-effort uniqueness only: some authored pick-bundles are smaller than
    the per-scenario draw count, so repeats of the VISIBLE slots are allowed
    once the combo space is spent — the fail-closed guarantee against true
    duplicates is the whole-example content check in
    :func:`generate_tutor_examples` (observation/state fields still vary)."""
    params: dict[str, Any] = {}
    for _ in range(50):
        params = {}
        for name, lo, hi in sc.ints:
            params[name] = rng.randint(lo, hi)
        for name, values in sc.picks:
            params[name] = values[rng.randrange(len(values))]
        key = tuple(params[k] for k in sorted(params))
        if key not in seen:
            seen.add(key)
            break
    if sc.derive is not None:
        params.update(sc.derive(params))
    return params


def _r(template: str, params: Mapping[str, Any]) -> str:
    return template.format(**params)


# ── Authored scenario banks (repository-owned content) ─────────────────
# Skill codes verified against packages/skill-graphs catalogue.generated.json.


def _nova_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "add-within-20",
            "ccss.math.1.oa.a.1",
            "k-2",
            "math",
            "visual",
            "Maya has {a} shells. She finds {b} more at the beach. How many shells now?",
            "{ans}",
            "{wrongv}",
            "{ans}",
            ints=(("a", 3, 9), ("b", 2, 9)),
            derive=lambda p: {"ans": p["a"] + p["b"], "wrongv": p["a"] + p["b"] - 1},
        ),
        Scenario(
            "place-value-add",
            "ccss.math.2.nbt.b.5",
            "k-2",
            "math",
            "visual",
            "Add {a} + {b}. Use tens and ones to show your thinking.",
            "{ans}",
            "{wrongv}",
            "{ans}",
            ints=(("a", 23, 48), ("b", 25, 49)),
            derive=lambda p: {"ans": p["a"] + p["b"], "wrongv": p["a"] + p["b"] - 10},
        ),
        Scenario(
            "unit-fractions",
            "ccss.math.3.nf.a.1",
            "3-5",
            "math",
            "visual",
            "A ribbon is cut into {d} equal pieces. What fraction of the ribbon is one piece?",
            "1/{d}",
            "{d}/1",
            "1/{d}",
            ints=(("d", 3, 12),),
        ),
        Scenario(
            "rectangle-area",
            "ccss.math.3.md.c.7",
            "3-5",
            "math",
            "visual",
            "A garden bed is {a} feet long and {b} feet wide. What is its area in square feet?",
            "{ans}",
            "{wrongv}",
            "{ans}",
            ints=(("a", 3, 12), ("b", 2, 9)),
            derive=lambda p: {"ans": p["a"] * p["b"], "wrongv": 2 * (p["a"] + p["b"])},
        ),
        Scenario(
            "multi-digit-subtract",
            "ccss.math.4.nbt.b.4",
            "3-5",
            "math",
            "visual",
            "Subtract {a} - {b}. Show each regrouping step.",
            "{ans}",
            "{wrongv}",
            "{ans}",
            ints=(("a", 402, 980), ("b", 138, 399)),
            derive=lambda p: {"ans": p["a"] - p["b"], "wrongv": p["a"] - p["b"] + 10},
        ),
        Scenario(
            "unlike-denominators",
            "ccss.math.5.nf.a.1",
            "3-5",
            "math",
            "visual",
            "Add the fractions {f1} + {f2}. Give your answer in simplest form.",
            "{fans}",
            "{fwrong}",
            "{fans}",
            picks=(
                (
                    "frac",
                    (
                        ("1/2", "1/4", "3/4", "2/6"),
                        ("1/3", "1/6", "1/2", "2/9"),
                        ("1/2", "1/6", "2/3", "2/8"),
                        ("1/4", "1/8", "3/8", "2/12"),
                        ("2/5", "1/10", "1/2", "3/15"),
                        ("1/3", "1/12", "5/12", "2/15"),
                    ),
                ),
            ),
            derive=lambda p: {
                "f1": p["frac"][0],
                "f2": p["frac"][1],
                "fans": p["frac"][2],
                "fwrong": p["frac"][3],
            },
        ),
        Scenario(
            "unit-rate",
            "ccss.math.6.rp.a.3",
            "6-8",
            "math",
            "reading",
            "If {a} notebooks cost {c} dollars, how much do {b} notebooks cost at the same rate?",
            "{ans}",
            "{wrongv}",
            "{ans}",
            ints=(("a", 2, 9), ("b", 3, 12), ("u", 2, 6)),
            derive=lambda p: {
                "c": p["a"] * p["u"],
                "ans": p["b"] * p["u"],
                "wrongv": p["b"] * p["u"] + p["u"],
            },
        ),
        Scenario(
            "solve-equation",
            "ccss.math.6.ee.b.5",
            "6-8",
            "math",
            "visual",
            "Solve for x: x + {a} = {b}.",
            "{ans}",
            "{wrongv}",
            "{ans}",
            ints=(("a", 4, 29), ("d", 3, 60)),
            derive=lambda p: {
                "b": p["a"] + p["d"],
                "ans": p["d"],
                "wrongv": p["a"] + p["d"] + p["a"],
            },
        ),
        Scenario(
            "negative-sum",
            "ccss.math.7.ns.a.1",
            "6-8",
            "math",
            "visual",
            "What is {a} + (-{b})? Use the number line if it helps.",
            "{ans}",
            "{wrongv}",
            "{ans}",
            ints=(("a", 3, 19), ("b", 4, 20)),
            derive=lambda p: {"ans": p["a"] - p["b"], "wrongv": p["b"] - p["a"]},
        ),
        Scenario(
            "pythagorean",
            "ccss.math.8.g.b.7",
            "6-8",
            "math",
            "visual",
            "A right triangle has legs {l1} and {l2}. How long is the hypotenuse?",
            "{hyp}",
            "{wrongv}",
            "{hyp}",
            picks=(
                (
                    "triple",
                    (
                        (3, 4, 5),
                        (6, 8, 10),
                        (5, 12, 13),
                        (8, 15, 17),
                        (9, 12, 15),
                        (7, 24, 25),
                    ),
                ),
            ),
            ints=(("scale", 1, 3),),
            derive=lambda p: {
                "l1": p["triple"][0] * p["scale"],
                "l2": p["triple"][1] * p["scale"],
                "hyp": p["triple"][2] * p["scale"],
                "wrongv": (p["triple"][0] + p["triple"][1]) * p["scale"],
            },
        ),
        Scenario(
            "add-polynomials",
            "ccss.math.hsa.apr.a.1",
            "9-12",
            "math",
            "reading",
            "Add the polynomials ({a}x + {b}) + ({c}x + {d}).",
            "{sx}x + {sc}",
            "{wx}x + {sc}",
            "{sx}x + {sc}",
            ints=(("a", 2, 9), ("b", 1, 9), ("c", 2, 9), ("d", 1, 9)),
            derive=lambda p: {
                "sx": p["a"] + p["c"],
                "sc": p["b"] + p["d"],
                "wx": p["a"] + p["c"] + 1,
            },
        ),
    )


def _sage_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "opinion-because",
            "ccss.writing.2.w.1",
            "k-2",
            "writing",
            "reading",
            "Write one sentence that tells your opinion about {topic}, and use the word 'because'.",
            "I like {topic} because {reason}.",
            "I like {topic}.",
            "an opinion sentence with a because-reason",
            picks=(
                (
                    "topic",
                    (
                        "recess",
                        "class pets",
                        "library day",
                        "rainy days",
                        "sharing supplies",
                        "our garden job",
                    ),
                ),
                (
                    "reason",
                    (
                        "it is fun to play outside",
                        "we learn new things",
                        "everyone gets a turn",
                        "the stories are exciting",
                        "it helps our whole class",
                    ),
                ),
            ),
        ),
        Scenario(
            "retell-story",
            "ccss.ela.1.rl.2",
            "k-2",
            "reading",
            "auditory",
            "We just read the story about {char}. Tell what happened first, next, and last.",
            "First it {e1}, next it {e2}, and last it {e3}.",
            "It was a good story.",
            "a three-part retell in order",
            picks=(
                (
                    "char",
                    (
                        "the lost kitten",
                        "the brave ant",
                        "the little boat",
                        "the sleepy fox",
                        "the two turtles",
                    ),
                ),
                ("e1", ("got lost in the park", "found a shiny map", "heard the storm coming")),
                ("e2", ("asked the birds for help", "crossed the creek", "hid under a big leaf")),
                ("e3", ("found its way home", "shared the treasure", "made a new friend")),
            ),
        ),
        Scenario(
            "central-message",
            "ccss.ela.3.rl.2",
            "3-5",
            "reading",
            "reading",
            "In the fable, {actor} ignores the warning and loses the race. What lesson does "
            "the story teach?",
            "The lesson is to {lesson}.",
            "It is about a race.",
            "the central message stated in the learner's own words",
            picks=(
                ("actor", ("the hare", "the proud fox", "the swift crow", "the boastful deer")),
                (
                    "lesson",
                    (
                        "keep working steadily even when you are ahead",
                        "listen to warnings from friends",
                        "finish what you start before you celebrate",
                    ),
                ),
            ),
        ),
        Scenario(
            "grouped-facts",
            "ccss.writing.4.w.2",
            "3-5",
            "writing",
            "reading",
            "Plan an informative paragraph about {animal}. Group two facts about where it "
            "lives and two about what it eats.",
            "Habitat: {h1} and {h2}. Diet: {d1} and {d2}.",
            "They are cool animals.",
            "facts grouped into habitat and diet",
            picks=(
                (
                    "bundle",
                    (
                        (
                            "sea otters",
                            "coastal kelp forests",
                            "rocky shores",
                            "sea urchins",
                            "clams",
                        ),
                        (
                            "red pandas",
                            "mountain forests",
                            "bamboo thickets",
                            "bamboo shoots",
                            "berries",
                        ),
                        (
                            "monarch butterflies",
                            "milkweed fields",
                            "warm valleys",
                            "flower nectar",
                            "milkweed leaves as caterpillars",
                        ),
                        (
                            "snowy owls",
                            "arctic tundra",
                            "open snowy plains",
                            "lemmings",
                            "small birds",
                        ),
                        (
                            "humpback whales",
                            "cold coastal waters",
                            "open ocean",
                            "krill",
                            "small fish",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {
                "animal": p["bundle"][0],
                "h1": p["bundle"][1],
                "h2": p["bundle"][2],
                "d1": p["bundle"][3],
                "d2": p["bundle"][4],
            },
        ),
        Scenario(
            "oral-fluency",
            "ccss.ela.2.rf.4",
            "k-2",
            "reading",
            "auditory",
            "Read this sentence aloud smoothly: '{sentence}'",
            "read the whole sentence smoothly with no miscues",
            "skipped the word '{skip}' and stopped twice",
            "a smooth, accurate oral reading",
            picks=(
                (
                    "sb",
                    (
                        ("The wind pushed the small boat across the lake.", "across"),
                        ("A green frog hopped over the mossy log.", "mossy"),
                        ("The baker stacked warm rolls in the basket.", "stacked"),
                        ("Two crows watched the garden from the fence.", "watched"),
                    ),
                ),
            ),
            derive=lambda p: {"sentence": p["sb"][0], "skip": p["sb"][1]},
        ),
        Scenario(
            "evidence-from-text",
            "ccss.writing.6.w.9",
            "6-8",
            "writing",
            "reading",
            "The article says shaded streets stayed {n} degrees cooler in summer. Write a "
            "claim about planting trees at school and support it with that evidence.",
            "Our school should plant more shade trees because the article reports shaded "
            "streets stayed {n} degrees cooler.",
            "Trees look nice so we should get some.",
            "a claim supported by the article's cooling evidence",
            ints=(("n", 5, 12),),
        ),
        Scenario(
            "argument-counterclaim",
            "ccss.writing.7.w.1",
            "6-8",
            "writing",
            "reading",
            "Write an argument for or against {issue}. State your claim and answer one "
            "counterclaim.",
            "Claim: {claim}. Some say {counter}, but {rebut}.",
            "I just think it is better.",
            "a claim with an answered counterclaim",
            picks=(
                (
                    "ib",
                    (
                        (
                            "longer lunch periods",
                            "students need the longer break to actually eat",
                            "class time would shrink",
                            "focus improves after a real break",
                        ),
                        (
                            "phone-free class time",
                            "attention improves without notifications",
                            "phones help look things up",
                            "devices can be scheduled for research blocks",
                        ),
                        (
                            "a later school start",
                            "sleep research supports later starts for teens",
                            "buses would need rescheduling",
                            "districts that shifted managed the routes",
                        ),
                        (
                            "more field trips",
                            "hands-on visits anchor what we read",
                            "trips cost money",
                            "local partners offer free visit days",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {
                "issue": p["ib"][0],
                "claim": p["ib"][1],
                "counter": p["ib"][2],
                "rebut": p["ib"][3],
            },
        ),
        Scenario(
            "thesis-evidence",
            "ccss.writing.9.w.1",
            "9-12",
            "writing",
            "reading",
            "Draft a thesis arguing whether our school should adopt {policy}, and name two "
            "kinds of evidence you would cite.",
            "Thesis: adopting {policy} would {benefit}; I would cite {ev1} and {ev2}.",
            "It depends on a lot of things.",
            "a defensible thesis plus two named evidence types",
            picks=(
                (
                    "pb",
                    (
                        (
                            "a four-day week",
                            "improve attendance and focus",
                            "district pilot attendance data",
                            "teacher survey results",
                        ),
                        (
                            "open-book exams",
                            "reward reasoning over recall",
                            "exam-design research summaries",
                            "sample assessments from peer schools",
                        ),
                        (
                            "student-led conferences",
                            "build ownership of learning",
                            "conference participation records",
                            "family feedback forms",
                        ),
                        (
                            "community service credits",
                            "connect coursework to real needs",
                            "partner organization logs",
                            "graduate follow-up surveys",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {
                "policy": p["pb"][0],
                "benefit": p["pb"][1],
                "ev1": p["pb"][2],
                "ev2": p["pb"][3],
            },
        ),
        Scenario(
            "opinion-grouped-reasons",
            "ccss.writing.5.w.1",
            "3-5",
            "writing",
            "reading",
            "State an opinion about {topic} and group two reasons that belong together.",
            "I believe {stance} because {r1} and {r2}.",
            "Because I said so.",
            "an opinion with two logically grouped reasons",
            picks=(
                (
                    "ob",
                    (
                        (
                            "class jobs",
                            "everyone should rotate class jobs",
                            "each student learns every job",
                            "no one is stuck with one chore",
                        ),
                        (
                            "silent reading time",
                            "we should keep daily silent reading",
                            "it builds reading stamina",
                            "it calms the room after lunch",
                        ),
                        (
                            "the school garden",
                            "our class should keep the garden",
                            "we learn where food comes from",
                            "harvests go to the food pantry",
                        ),
                        (
                            "morning announcements",
                            "students should read the announcements",
                            "it builds speaking practice",
                            "students listen more to peers",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {
                "topic": p["ob"][0],
                "stance": p["ob"][1],
                "r1": p["ob"][2],
                "r2": p["ob"][3],
            },
        ),
        Scenario(
            "fix-run-on",
            "ccss.writing.8.w.5",
            "6-8",
            "writing",
            "reading",
            "Here is your draft sentence: '{draft}' Revise it to fix the run-on.",
            "{fixed}",
            "{draft}",
            "the run-on repaired with a conjunction or period",
            picks=(
                (
                    "rb",
                    (
                        (
                            "The experiment worked we wrote down the results.",
                            "The experiment worked, so we wrote down the results.",
                        ),
                        (
                            "The bell rang everyone kept talking.",
                            "The bell rang, but everyone kept talking.",
                        ),
                        (
                            "I finished the draft I still want to revise the ending.",
                            "I finished the draft; I still want to revise the ending.",
                        ),
                        (
                            "The bus was late we missed the assembly.",
                            "Because the bus was late, we missed the assembly.",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"draft": p["rb"][0], "fixed": p["rb"][1]},
        ),
    )


def _spark_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "sound-vibration",
            "ngss.1-ps4-1",
            "k-2",
            "science",
            "auditory",
            "You pluck {obj} and hear a sound. What is {obj} doing to make that sound?",
            "It vibrates back and forth, and the vibration makes the sound.",
            "The sound comes from the air blowing.",
            "vibration causes the sound",
            picks=(
                (
                    "obj",
                    (
                        "a rubber band",
                        "a drum skin",
                        "a guitar string",
                        "a ruler held on the desk edge",
                    ),
                ),
            ),
        ),
        Scenario(
            "reversible-change",
            "ngss.2-ps1-4",
            "k-2",
            "science",
            "visual",
            "Think about {change}. Can it be undone? Explain your answer.",
            "{verdict}, because {why}.",
            "You can always undo it.",
            "{verdict}",
            picks=(
                (
                    "cb",
                    (
                        ("melting an ice cube", "Yes", "freezing turns the water back to ice"),
                        ("baking a cake", "No", "baking changes the batter into something new"),
                        (
                            "freezing juice into a pop",
                            "Yes",
                            "letting it warm melts it back to juice",
                        ),
                        ("burning a piece of paper", "No", "the ash cannot turn back into paper"),
                        (
                            "dissolving salt in water",
                            "Yes",
                            "evaporating the water leaves the salt",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"change": p["cb"][0], "verdict": p["cb"][1], "why": p["cb"][2]},
        ),
        Scenario(
            "balanced-forces",
            "ngss.3-ps2-1",
            "3-5",
            "science",
            "kinesthetic",
            "Two teams pull a rope. The left team pulls with {a} units of force and the "
            "right team with {b}. Which way does the rope move?",
            "{direction}",
            "{wrongdir}",
            "{direction}",
            ints=(("a", 3, 20), ("b", 21, 40)),
            derive=lambda p: {
                "direction": "toward the right team, because its pull is bigger",
                "wrongdir": "toward the left team",
            },
        ),
        Scenario(
            "weathering",
            "ngss.4-ess2-1",
            "3-5",
            "science",
            "visual",
            "Look at {feature}. What natural process most likely shaped it over a long time?",
            "{process}",
            "{wrongp}",
            "{process}",
            picks=(
                (
                    "fb",
                    (
                        (
                            "the deep canyon with a river at the bottom",
                            "the river slowly eroding the rock",
                            "an earthquake last year",
                        ),
                        (
                            "the smooth rounded beach stones",
                            "waves tumbling the stones for years",
                            "someone polishing them",
                        ),
                        (
                            "the cracked sidewalk slab lifted at one edge",
                            "water freezing and expanding in the crack",
                            "the sun melting it",
                        ),
                        (
                            "the curved sand dunes by the shore",
                            "wind moving sand grain by grain",
                            "trucks piling the sand",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"feature": p["fb"][0], "process": p["fb"][1], "wrongp": p["fb"][2]},
        ),
        Scenario(
            "particle-model",
            "ngss.5-ps1-1",
            "3-5",
            "science",
            "visual",
            "A puddle dries up on a sunny day. Where does the water go?",
            "The water breaks into particles too small to see and mixes into the air.",
            "The water disappears and stops existing.",
            "evaporation into invisible water particles in the air",
            picks=(("day", ("sunny", "warm and windy", "hot summer", "dry spring")),),
        ),
        Scenario(
            "sun-brightness",
            "ngss.5-ess1-1",
            "3-5",
            "science",
            "visual",
            "The Sun looks far brighter than every other star. Why does it look that way?",
            "The Sun is much closer to Earth than other stars, not the brightest star there is.",
            "The Sun is the biggest star in the universe.",
            "apparent brightness comes from distance",
            picks=(("night", ("a clear night", "a camping trip", "a stargazing walk")),),
        ),
        Scenario(
            "newtons-second-law",
            "ngss.hs-ps2-1",
            "9-12",
            "science",
            "visual",
            "A {m} kg lab cart accelerates at {a} m/s^2. What net force acts on it, in newtons?",
            "{f}",
            "{wrongf}",
            "{f}",
            ints=(("m", 2, 12), ("a", 2, 9)),
            derive=lambda p: {"f": p["m"] * p["a"], "wrongf": p["m"] + p["a"]},
        ),
        Scenario(
            "photosynthesis",
            "ngss.hs-ls1-5",
            "9-12",
            "science",
            "visual",
            "In photosynthesis, what does the plant capture, and in what form is it stored?",
            "It captures light energy and stores it as chemical energy in sugars.",
            "It eats soil and stores it in the leaves.",
            "light energy stored as chemical energy in sugars",
            picks=(("plant", ("a bean seedling", "an oak leaf", "pond algae", "a corn plant")),),
        ),
        Scenario(
            "life-cycle-order",
            "ngss.3-ls1-1",
            "3-5",
            "science",
            "visual",
            "Put the stages of the {org} life cycle in order: {shuffled}.",
            "{ordered}",
            "{shuffled}",
            "{ordered}",
            picks=(
                (
                    "lb",
                    (
                        ("butterfly", "pupa, egg, adult, larva", "egg, larva, pupa, adult"),
                        ("frog", "tadpole, adult, egg, froglet", "egg, tadpole, froglet, adult"),
                        (
                            "bean plant",
                            "flower, seed, seedling, sprout",
                            "seed, sprout, seedling, flowering plant",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"org": p["lb"][0], "shuffled": p["lb"][1], "ordered": p["lb"][2]},
        ),
        Scenario(
            "climate-evidence",
            "ngss.hs-ess3-5",
            "9-12",
            "science",
            "reading",
            "Observatory records show carbon dioxide rising from {p1} ppm in 1960 to {p2} ppm "
            "in 2020. What does this trend, combined with temperature records, suggest?",
            "A sustained rise linked to human emissions, consistent with the warming trend.",
            "The instruments probably drifted for sixty years.",
            "a sustained human-linked rise consistent with warming",
            ints=(("p1", 315, 320), ("p2", 410, 418)),
        ),
    )


def _chrono_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "change-continuity",
            "c3.3.d2.his.1",
            "3-5",
            "social-studies",
            "visual",
            "Compare the two pictures of {place} from long ago and today. Name one thing "
            "that changed and one thing that stayed the same.",
            "Changed: {changed}. Stayed: {stayed}.",
            "Everything is different now.",
            "one change and one continuity",
            picks=(
                (
                    "pb",
                    (
                        ("Main Street", "horses became cars", "the brick bank building"),
                        ("the harbor", "sailboats became container ships", "the stone lighthouse"),
                        ("the schoolhouse", "slates became tablets", "children learning together"),
                        (
                            "the train depot",
                            "steam engines became electric trains",
                            "the platform clock",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"place": p["pb"][0], "changed": p["pb"][1], "stayed": p["pb"][2]},
        ),
        Scenario(
            "compare-perspectives",
            "c3.4.d2.his.2",
            "3-5",
            "social-studies",
            "reading",
            "In {year}, a farmer and a railroad builder both wrote about the new rail line. "
            "How might their two accounts differ?",
            "The farmer might worry about land and noise; the builder might praise speed "
            "and new markets.",
            "They would say the same thing.",
            "two role-shaped perspectives on the same event",
            ints=(("year", 1868, 1890),),
        ),
        Scenario(
            "order-early-us",
            "c3.5.d2.his.3",
            "3-5",
            "social-studies",
            "visual",
            "Put these events in order: {shuffled}.",
            "{ordered}",
            "{shuffled}",
            "{ordered}",
            picks=(
                (
                    "eb",
                    (
                        (
                            "the Constitution is written, the Declaration is signed, Washington becomes "
                            "president",
                            "the Declaration is signed, the Constitution is written, Washington becomes "
                            "president",
                        ),
                        (
                            "the shot at Lexington, the Boston Tea Party, the Declaration is signed",
                            "the Boston Tea Party, the shot at Lexington, the Declaration is signed",
                        ),
                        (
                            "the Louisiana Purchase, the Constitution is written, the War of 1812 begins",
                            "the Constitution is written, the Louisiana Purchase, the War of 1812 begins",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"shuffled": p["eb"][0], "ordered": p["eb"][1]},
        ),
        Scenario(
            "river-civilizations",
            "c3.6.d2.his.2",
            "6-8",
            "social-studies",
            "visual",
            "Why did early cities grow along the {river} river? Give two causes.",
            "Flooding left fertile soil for farming, and the river carried trade and travel.",
            "People liked the view of the water.",
            "fertile flood soil plus trade and transport",
            picks=(("river", ("Nile", "Tigris", "Indus", "Huang He")),),
        ),
        Scenario(
            "corroborate-sources",
            "c3.7.d3.src.2",
            "6-8",
            "social-studies",
            "reading",
            "Two newspaper accounts of the {event} disagree about how many people attended. "
            "How would you decide which count is more reliable?",
            "Check each paper's distance from the event and compare both against a third "
            "source like town records.",
            "Pick the bigger number because it sounds more exciting.",
            "corroboration against additional independent sources",
            picks=(
                (
                    "event",
                    (
                        "1889 land run",
                        "canal opening ceremony",
                        "mill workers' rally",
                        "county fair of 1902",
                    ),
                ),
            ),
        ),
        Scenario(
            "founding-documents",
            "c3.8.d2.his.5",
            "6-8",
            "social-studies",
            "reading",
            "Which founding document opens with the phrase '{phrase}', and what does that "
            "opening signal?",
            "{doc}; it signals {signal}.",
            "The Gettysburg Address.",
            "{doc}",
            picks=(
                (
                    "db",
                    (
                        (
                            "We the People",
                            "the Constitution",
                            "that the government's authority comes from the people",
                        ),
                        (
                            "When in the Course of human events",
                            "the Declaration of Independence",
                            "a public justification for separation",
                        ),
                        (
                            "Congress shall make no law",
                            "the First Amendment",
                            "limits on government power over expression",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"phrase": p["db"][0], "doc": p["db"][1], "signal": p["db"][2]},
        ),
        Scenario(
            "multiple-causes",
            "c3.9-12.d2.his.14",
            "9-12",
            "social-studies",
            "reading",
            "Name two distinct causes of {dev}, and label each as economic, social, or "
            "technological.",
            "{c1} (economic) and {c2} (technological).",
            "It just happened over time.",
            "two labeled causes",
            picks=(
                (
                    "mb",
                    (
                        (
                            "westward migration in the 1800s",
                            "cheap land drawing farm families",
                            "rail lines shortening the journey",
                        ),
                        (
                            "the growth of industrial cities",
                            "factory wages drawing workers",
                            "steel-frame building enabling density",
                        ),
                        (
                            "the spread of railroads",
                            "freight profits funding expansion",
                            "standardized track gauge easing connections",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"dev": p["mb"][0], "c1": p["mb"][1], "c2": p["mb"][2]},
        ),
        Scenario(
            "primary-vs-secondary",
            "c3.5.d3.src.1",
            "3-5",
            "social-studies",
            "reading",
            "For a report on pioneer travel you found {s1}, {s2}, and a modern website. "
            "Which is a primary source, and why?",
            "{primary}, because it was made by someone who was there at the time.",
            "The website, because it is newest.",
            "{primary}",
            picks=(
                (
                    "sb",
                    (
                        (
                            "a wagon-train diary from 1852",
                            "a textbook chapter",
                            "a wagon-train diary from 1852",
                        ),
                        (
                            "a settler's letter home",
                            "an encyclopedia entry",
                            "a settler's letter home",
                        ),
                        (
                            "a trail supply list from the general store",
                            "a documentary",
                            "a trail supply list from the general store",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"s1": p["sb"][0], "s2": p["sb"][1], "primary": p["sb"][2]},
        ),
        Scenario(
            "checks-and-balances",
            "c3.8.d2.civ.4",
            "6-8",
            "social-studies",
            "reading",
            "Congress passes a bill and the President vetoes it. What can Congress do next, "
            "and why does that power exist?",
            "Override the veto with a two-thirds vote in both houses, so no single branch "
            "holds final power.",
            "Nothing; the veto ends it.",
            "override by two-thirds vote; a check on the executive",
            picks=(("session", ("a budget bill", "a trade bill", "an infrastructure bill")),),
        ),
        Scenario(
            "compelling-question",
            "c3.9-12.d1.q1",
            "9-12",
            "social-studies",
            "reading",
            "Turn the topic '{topic}' into one compelling question and one supporting "
            "question you could research.",
            "Compelling: {cq} Supporting: {sq}",
            "Why is history important?",
            "a compelling question plus a researchable supporting question",
            picks=(
                (
                    "qb",
                    (
                        (
                            "the gold rush",
                            "Who really got rich from the gold rush?",
                            "What did supplies cost in mining camps in 1849?",
                        ),
                        (
                            "women's suffrage",
                            "Why did suffrage take seven decades to win?",
                            "Which states granted votes to women before 1920?",
                        ),
                        (
                            "the dust bowl",
                            "Could the dust bowl have been prevented?",
                            "What farming practices were common on the plains in the 1920s?",
                        ),
                        (
                            "the transcontinental railroad",
                            "Who paid the true cost of the railroad?",
                            "What were workers paid on each crew in 1868?",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"topic": p["qb"][0], "cq": p["qb"][1], "sq": p["qb"][2]},
        ),
    )


def _pixel_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "repeat-loop",
            "csta.1a.ap.10",
            "k-2",
            "coding",
            "visual",
            "The robot needs to move forward {n} times. Instead of stacking 'forward' "
            "blocks, which block repeats it for you?",
            "Use a repeat {n} loop around one forward block.",
            "Stack {n} forward blocks.",
            "a repeat loop",
            ints=(("n", 3, 9),),
        ),
        Scenario(
            "find-the-bug",
            "csta.1a.ap.14",
            "k-2",
            "coding",
            "visual",
            "The {sprite} should say hello 3 times but it never stops. Which block is wrong?",
            "The forever block; it should be a repeat 3 block.",
            "The say block is broken.",
            "forever should be repeat 3",
            picks=(("sprite", ("cat sprite", "robot sprite", "dragon sprite", "rocket sprite")),),
        ),
        Scenario(
            "decompose-game",
            "csta.1b-ap-11",
            "3-5",
            "coding",
            "visual",
            "Break the game '{game}' into three smaller parts you could build one at a time.",
            "{p1}, {p2}, and {p3}.",
            "Just build the whole thing at once.",
            "three buildable sub-parts",
            picks=(
                (
                    "gb",
                    (
                        (
                            "maze runner",
                            "drawing the maze",
                            "moving the player",
                            "detecting the exit",
                        ),
                        ("quiz show", "storing the questions", "checking answers", "keeping score"),
                        (
                            "catch the fruit",
                            "dropping the fruit",
                            "moving the basket",
                            "counting catches",
                        ),
                        (
                            "dance party",
                            "picking the music",
                            "animating the dancer",
                            "switching costumes",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {
                "game": p["gb"][0],
                "p1": p["gb"][1],
                "p2": p["gb"][2],
                "p3": p["gb"][3],
            },
        ),
        Scenario(
            "loops-and-events",
            "csta.1b-ap-10",
            "3-5",
            "coding",
            "visual",
            "When the green flag is clicked, the sprite should glide to {x} random spots. "
            "Which two blocks do you need?",
            "A when-green-flag event block and a repeat {x} loop around glide-to-random.",
            "Just one glide block.",
            "event block plus repeat loop",
            ints=(("x", 3, 8),),
        ),
        Scenario(
            "variable-score",
            "csta.2-ap-13",
            "6-8",
            "coding",
            "visual",
            "The score starts at 0 and adds {p} points per star. After collecting {k} stars, "
            "what is the score variable's value?",
            "{ans}",
            "{wrongv}",
            "{ans}",
            ints=(("p", 2, 9), ("k", 3, 9)),
            derive=lambda p: {"ans": p["p"] * p["k"], "wrongv": p["p"] + p["k"]},
        ),
        Scenario(
            "why-procedures",
            "csta.2-ap-16",
            "6-8",
            "coding",
            "reading",
            "Your project draws the same flower in {n} different places by copying the same "
            "12 blocks each time. How would defining a procedure help?",
            "Define drawFlower once and call it {n} times; one fix updates every copy.",
            "Copying is fine because it works.",
            "one definition, many calls, single point of change",
            ints=(("n", 3, 6),),
        ),
        Scenario(
            "choose-test-inputs",
            "csta.2-ap-17",
            "6-8",
            "coding",
            "reading",
            "You wrote a function that doubles a number. List two test inputs including one "
            "edge case, and say what each should return.",
            "{a} should return {a2}, and 0 should return 0 as the edge case.",
            "Try {a} only; if it works it works.",
            "a normal case plus the zero edge case",
            ints=(("a", 2, 40),),
            derive=lambda p: {"a2": p["a"] * 2},
        ),
        Scenario(
            "pick-data-structure",
            "csta.3a-ap-15",
            "9-12",
            "coding",
            "reading",
            "You must store each player's tag with their top score and update a score "
            "quickly by tag. Which fits better, a list of pairs or a dictionary, and why?",
            "A dictionary; looking up by tag is direct instead of scanning the list.",
            "A list, because lists are simpler.",
            "dictionary keyed by tag",
            picks=(("gamemode", ("arcade", "puzzle", "racing", "rhythm")),),
        ),
        Scenario(
            "binary-search-cost",
            "csta.3b-ap-15",
            "9-12",
            "coding",
            "visual",
            "Linear search checks up to {n} items. About how many checks does binary search "
            "need on a sorted list of {n} items?",
            "About {ans}",
            "About {wrongv}",
            "about {ans} checks",
            picks=(
                (
                    "nb",
                    ((64, 6), (128, 7), (256, 8), (512, 9), (1024, 10)),
                ),
            ),
            derive=lambda p: {"n": p["nb"][0], "ans": p["nb"][1], "wrongv": p["nb"][0] // 2},
        ),
        Scenario(
            "chart-choice",
            "csta.1b-da-06",
            "3-5",
            "coding",
            "visual",
            "You counted {a} red, {b} blue, and {c} green marbles. Which chart shows the "
            "counts most clearly?",
            "A bar chart with one bar per color.",
            "A line chart, because lines look scientific.",
            "a bar chart",
            ints=(("a", 3, 15), ("b", 2, 14), ("c", 4, 16)),
        ),
        Scenario(
            "trace-the-loop",
            "csta.2-ap-17",
            "6-8",
            "coding",
            "reading",
            "Trace this loop: total starts at 0; for each number from 1 to {n}, total gets "
            "that number added. What is total at the end?",
            "{ans}",
            "{wrongv}",
            "{ans}",
            ints=(("n", 4, 12),),
            derive=lambda p: {"ans": p["n"] * (p["n"] + 1) // 2, "wrongv": p["n"] * 2},
        ),
    )


def _echo_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "initial-sound",
            "asha.early.artic.initial",
            "pre-k",
            "speech",
            "auditory",
            "Say the word '{word}'. Start strong with the /{sound}/ sound.",
            "said '{word}' with a clear /{sound}/ start",
            "left off the /{sound}/ and said '{slip}'",
            "a clear initial /{sound}/",
            picks=(
                (
                    "wb",
                    (
                        ("sun", "s", "un"),
                        ("ball", "b", "all"),
                        ("moon", "m", "oon"),
                        ("fish", "f", "ish"),
                        ("top", "t", "op"),
                    ),
                ),
            ),
            derive=lambda p: {"word": p["wb"][0], "sound": p["wb"][1], "slip": p["wb"][2]},
        ),
        Scenario(
            "multisyllabic",
            "asha.school.art.multi",
            "3-5",
            "speech",
            "auditory",
            "Say '{word}' one syllable at a time, then say it all together smoothly.",
            "said '{parts}', then '{word}' clearly",
            "collapsed the middle and said '{smash}'",
            "all syllables of '{word}'",
            picks=(
                (
                    "mb",
                    (
                        ("butterfly", "but-ter-fly", "buttfly"),
                        ("dinosaur", "di-no-saur", "dinsaur"),
                        ("telescope", "tel-e-scope", "telscope"),
                        ("watermelon", "wa-ter-mel-on", "watermelon said as watmelon"),
                        ("helicopter", "hel-i-cop-ter", "helicopper"),
                    ),
                ),
            ),
            derive=lambda p: {"word": p["mb"][0], "parts": p["mb"][1], "smash": p["mb"][2]},
        ),
        Scenario(
            "personal-narrative",
            "asha.school.narr.story",
            "3-5",
            "speech",
            "auditory",
            "Tell me about {event} using first, next, and last.",
            "First we {e1}, next we {e2}, and last we {e3}.",
            "It was fun.",
            "a three-part ordered narrative",
            picks=(
                (
                    "event",
                    (
                        "your morning routine",
                        "a trip to the park",
                        "making a snack",
                        "a game you played at recess",
                    ),
                ),
                ("e1", ("got everything ready", "lined up with the class", "washed our hands")),
                ("e2", ("did the main part together", "took turns", "followed the steps")),
                ("e3", ("cleaned up", "told everyone about it", "put things away")),
            ),
        ),
        Scenario(
            "fluency-strategy",
            "asha.school.flu.strategy",
            "3-5",
            "speech",
            "auditory",
            "Use your easy-start strategy on this sentence: '{sentence}'",
            "used a gentle easy start and finished the sentence",
            "rushed the first word and got stuck",
            "an easy start on the first word",
            picks=(
                (
                    "sentence",
                    (
                        "Saturday we are going to the library.",
                        "My favorite animal lives in the mountains.",
                        "The bus stops right outside the museum.",
                        "We planted beans in paper cups.",
                    ),
                ),
            ),
        ),
        Scenario(
            "repair-breakdown",
            "asha.school.prag.repair",
            "3-5",
            "speech",
            "auditory",
            "You told your friend about the game, and they said 'What?' What can you do to "
            "fix the mix-up?",
            "Say it again slower with different words, and check what part they missed.",
            "Say the exact same thing louder.",
            "restate with new words and check understanding",
            picks=(
                ("setting", ("at recess", "in the lunch line", "on the bus", "during free play")),
            ),
        ),
        Scenario(
            "figurative-language",
            "asha.school.sem.figurative",
            "3-5",
            "speech",
            "reading",
            "Your book says '{idiom}'. What does that saying really mean?",
            "{meaning}",
            "{literal}",
            "{meaning}",
            picks=(
                (
                    "ib",
                    (
                        (
                            "it's raining cats and dogs",
                            "it is raining very hard",
                            "animals are falling from the sky",
                        ),
                        (
                            "that quiz was a piece of cake",
                            "the quiz was very easy",
                            "the quiz was made of dessert",
                        ),
                        (
                            "she was feeling under the weather",
                            "she was feeling a little sick",
                            "she was standing below a cloud",
                        ),
                        (
                            "let's break the ice",
                            "let's help everyone feel comfortable",
                            "let's smash some frozen water",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"idiom": p["ib"][0], "meaning": p["ib"][1], "literal": p["ib"][2]},
        ),
        Scenario(
            "combine-sentences",
            "asha.school.syn.complex",
            "3-5",
            "speech",
            "auditory",
            "Combine these into one sentence using 'because': '{s1}' and '{s2}'",
            "{combined}",
            "{s1} {s2}",
            "{combined}",
            picks=(
                (
                    "cb",
                    (
                        (
                            "We stayed inside.",
                            "It was raining.",
                            "We stayed inside because it was raining.",
                        ),
                        (
                            "The plant grew tall.",
                            "It got lots of sun.",
                            "The plant grew tall because it got lots of sun.",
                        ),
                        (
                            "I picked this book.",
                            "I like dragons.",
                            "I picked this book because I like dragons.",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"s1": p["cb"][0], "s2": p["cb"][1], "combined": p["cb"][2]},
        ),
        Scenario(
            "listener-perspective",
            "asha.school.prag.persp",
            "6-8",
            "speech",
            "auditory",
            "Your listener was not at {place}. What background do they need before your "
            "story makes sense?",
            "Who was there, what we were trying to do, and when it happened.",
            "Nothing; they will figure it out.",
            "the missing who, what, and when",
            picks=(("place", ("practice", "the rehearsal", "the field trip", "the tournament")),),
        ),
        Scenario(
            "adapt-to-audience",
            "asha.speech.9.audience",
            "9-12",
            "speech",
            "auditory",
            "How would you explain {topic} differently to a kindergartner and to a teacher?",
            "Short familiar words and one example for the kindergartner; precise terms and "
            "the full reasoning for the teacher.",
            "Say the same sentences to both.",
            "register shifted for each audience",
            picks=(
                (
                    "topic",
                    (
                        "your science project",
                        "the class schedule change",
                        "how the library printer works",
                        "the recycling program",
                    ),
                ),
            ),
        ),
        Scenario(
            "aac-request",
            "asha.early.aac.request",
            "pre-k",
            "speech",
            "visual",
            "Use your communication board to ask for {item}.",
            "selected the {item} symbol on the board",
            "reached without using the board",
            "a board-based request for {item}",
            picks=(
                ("item", ("more juice", "a break", "the red crayon", "your book", "the blocks")),
            ),
        ),
        Scenario(
            "aac-peer-chat",
            "asha.school.aac.peer",
            "6-8",
            "speech",
            "visual",
            "Your partner asked about your weekend. Use your device to answer with two ideas.",
            "built a two-part answer on the device and played it",
            "shrugged and looked away",
            "a two-idea device-built answer",
            picks=(("partner", ("your lab partner", "your reading buddy", "your teammate")),),
        ),
    )


def _harmony_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "calm-down-step",
            "casel.k2.self_management.calm",
            "k-2",
            "social",
            "kinesthetic",
            "{setback}. Which calm-down step from our chart could you try first?",
            "Take three slow belly breaths before touching it again.",
            "Knock everything else over too.",
            "one chart strategy named",
            picks=(
                (
                    "setback",
                    (
                        "The tower you built just fell over",
                        "Your marker dried out in the middle of your drawing",
                        "Your turn got skipped in the game",
                        "The puzzle piece you need is missing",
                    ),
                ),
            ),
        ),
        Scenario(
            "name-feelings",
            "casel.sa.feelings.3",
            "3-5",
            "social",
            "visual",
            "Your friend moved away this week. Which two feelings might show up together?",
            "Sad about missing them and maybe excited to write letters; feelings can mix.",
            "You should only feel happy for them.",
            "two coexisting feelings named",
            picks=(("context", ("at recess", "during art", "on the walk home", "at lunch")),),
        ),
        Scenario(
            "coping-strategy",
            "casel.sm.cope.4",
            "3-5",
            "social",
            "kinesthetic",
            "Right before the {test} your stomach feels fluttery. Name one strategy from "
            "your toolbox and when you would use it.",
            "Square breathing at my desk right before we start.",
            "Just panic quietly.",
            "one toolbox strategy with a moment to use it",
            picks=(("test", ("spelling test", "math quiz", "reading check", "science quiz")),),
        ),
        Scenario(
            "empathy-action",
            "casel.soa.empathy.5",
            "3-5",
            "social",
            "visual",
            "A classmate has eaten alone every day this week. What might they be feeling, "
            "and what is one kind thing you could do?",
            "They might feel left out; I could invite them to our table.",
            "That is their own problem.",
            "a feeling guess plus one kind action",
            picks=(("spot", ("in the cafeteria", "at the picnic tables", "in the courtyard")),),
        ),
        Scenario(
            "strengths-growth",
            "casel.sa.strengths.6",
            "6-8",
            "social",
            "reading",
            "Name one strength you used in {activity} and one thing you want to grow.",
            "I kept the group organized; I want to get better at asking for help sooner.",
            "I am not good at anything.",
            "one strength plus one growth area",
            picks=(
                (
                    "activity",
                    (
                        "the group project",
                        "band practice",
                        "the science fair",
                        "soccer tryouts",
                        "the robotics build",
                    ),
                ),
            ),
        ),
        Scenario(
            "fair-conflict",
            "casel.rs.conflict.7",
            "6-8",
            "social",
            "auditory",
            "You and a friend both want the last {slot}. Walk through a fair way to settle it.",
            "Each says what they need, then we trade this time for next time or flip for it.",
            "Grab it first and argue later.",
            "a fair process both accept",
            picks=(
                ("slot", ("lab station", "library computer", "goalie spot", "solo in the concert")),
            ),
        ),
        Scenario(
            "measurable-goal",
            "casel.sm.goals.7",
            "6-8",
            "social",
            "reading",
            "Turn 'get better at {area}' into a goal you can actually measure this month.",
            "Practice {area} {n} minutes after school three days a week and track it on "
            "a calendar.",
            "Try harder at {area}.",
            "a measurable, scheduled goal",
            picks=(("area", ("math facts", "free throws", "sight reading", "typing")),),
            ints=(("n", 10, 25),),
        ),
        Scenario(
            "notice-bias",
            "casel.soa.diversity.8",
            "6-8",
            "social",
            "reading",
            "A new student gets left out because their lunch 'smells different'. What is "
            "happening there, and what could you say?",
            "That is unfair judging of something unfamiliar; I could sit with them and ask "
            "about the dish.",
            "It is just a joke, so it does not matter.",
            "the bias named plus an including response",
            picks=(("meal", ("lunch", "snack", "breakfast club food")),),
        ),
        Scenario(
            "evaluate-options",
            "casel.rdm.evaluate.9",
            "9-12",
            "social",
            "reading",
            "Two clubs you care about meet at the same time this term. Evaluate the options "
            "using evidence and your values.",
            "List what each gives me this term, check which matches my goals, and ask if "
            "either offers an alternate meeting.",
            "Skip both so it is even.",
            "options weighed against goals and evidence",
            picks=(
                (
                    "clubs",
                    ("debate and coding club", "art club and track", "yearbook and chess club"),
                ),
            ),
        ),
        Scenario(
            "stress-plan",
            "casel.sm.stress.10",
            "9-12",
            "social",
            "reading",
            "Exams and a job application land in the same week. Build a two-part plan for "
            "managing the stress.",
            "Block study and application hours on a calendar, and keep one daily reset like "
            "a walk; ask my counselor if it still overflows.",
            "Stay up all night every night.",
            "a schedule plus a recovery habit",
            picks=(("week", ("finals week", "midterm week", "the last week of term")),),
        ),
    )


def _atlas_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "continent-or-ocean",
            "ncge.k2.s3.1",
            "k-2",
            "geography",
            "visual",
            "Find {place} on the globe. Is it a continent or an ocean?",
            "{kind}",
            "{wrongk}",
            "{kind}",
            picks=(
                (
                    "gb",
                    (
                        ("Africa", "a continent", "an ocean"),
                        ("the Pacific", "an ocean", "a continent"),
                        ("Asia", "a continent", "an ocean"),
                        ("the Atlantic", "an ocean", "a continent"),
                        ("Antarctica", "a continent", "an ocean"),
                        ("the Indian Ocean", "an ocean", "a continent"),
                    ),
                ),
            ),
            derive=lambda p: {"place": p["gb"][0], "kind": p["gb"][1], "wrongk": p["gb"][2]},
        ),
        Scenario(
            "map-key",
            "ncge.k2.s1.1",
            "k-2",
            "geography",
            "visual",
            "On our town map, {symbol} marks something. What does the map key say it means?",
            "{meaning}",
            "{wrongm}",
            "{meaning}",
            picks=(
                (
                    "kb",
                    (
                        ("the star", "the library", "a parking lot"),
                        ("the blue wavy lines", "the river", "a road"),
                        ("the green patch", "the park", "the school"),
                        ("the little cross", "the hospital", "a mountain"),
                    ),
                ),
            ),
            derive=lambda p: {"symbol": p["kb"][0], "meaning": p["kb"][1], "wrongm": p["kb"][2]},
        ),
        Scenario(
            "map-scale",
            "ncge.std1.elem",
            "3-5",
            "geography",
            "visual",
            "The map scale shows 1 inch = {n} miles. Two towns are {k} inches apart on the "
            "map. How far apart are they really?",
            "{ans} miles",
            "{wrongv} miles",
            "{ans} miles",
            ints=(("n", 5, 25), ("k", 2, 6)),
            derive=lambda p: {"ans": p["n"] * p["k"], "wrongv": p["n"] + p["k"]},
        ),
        Scenario(
            "place-features",
            "ncge.std4.elem",
            "3-5",
            "geography",
            "visual",
            "Name one physical feature and one human feature you would see in {place}.",
            "Physical: {phys}. Human: {human}.",
            "Trees and more trees.",
            "one physical and one human feature",
            picks=(
                (
                    "fb",
                    (
                        (
                            "a river valley town",
                            "the river and its floodplain",
                            "the bridge and mills",
                        ),
                        ("a desert city", "sand dunes and dry washes", "irrigation canals"),
                        ("a fishing village", "the natural harbor", "the docks and fish market"),
                        ("a mountain resort town", "steep snowy peaks", "the ski lifts and lodges"),
                    ),
                ),
            ),
            derive=lambda p: {"place": p["fb"][0], "phys": p["fb"][1], "human": p["fb"][2]},
        ),
        Scenario(
            "people-change-places",
            "ncge.std9.elem",
            "3-5",
            "geography",
            "visual",
            "{project} was built near town. Name one way it changed the land or water around it.",
            "{effect}",
            "Nothing changed at all.",
            "{effect}",
            picks=(
                (
                    "cb",
                    (
                        ("A dam", "the river backed up into a new lake behind it"),
                        ("A new highway", "farm fields were split and paved through the middle"),
                        ("A shopping center", "the meadow became parking lots that shed rainwater"),
                        ("A wind farm", "ridgelines now carry turbines and access roads"),
                    ),
                ),
            ),
            derive=lambda p: {"project": p["cb"][0], "effect": p["cb"][1]},
        ),
        Scenario(
            "what-makes-region",
            "ncge.std5.ms",
            "6-8",
            "geography",
            "reading",
            "Geographers call the {region} a region. Name two features its places share.",
            "{f1} and {f2}.",
            "They are all just near each other.",
            "two shared regional features",
            picks=(
                (
                    "rb",
                    (
                        ("Corn Belt", "deep prairie soils", "farm economies built on grain"),
                        ("Sun Belt", "mild winters", "fast-growing cities"),
                        ("Pacific Rim", "coastlines on the same ocean", "trade ties across it"),
                        ("Sahel", "a semi-arid climate band", "herding and dryland farming"),
                    ),
                ),
            ),
            derive=lambda p: {"region": p["rb"][0], "f1": p["rb"][1], "f2": p["rb"][2]},
        ),
        Scenario(
            "trade-interdependence",
            "ncge.std11.ms",
            "6-8",
            "geography",
            "reading",
            "Your sneakers were designed in one country, made in another, and sold in a "
            "third. Why do countries split up work like this?",
            "Each place does the part it can do at lower cost or with special skill, and "
            "trade connects the steps.",
            "Shipping things around is free.",
            "comparative advantage linked by trade",
            picks=(("product", ("sneakers", "phones", "bicycles", "jackets")),),
        ),
        Scenario(
            "terraces-tradeoffs",
            "ncge.std14.ms",
            "6-8",
            "geography",
            "visual",
            "Terraced hillsides let farmers grow {crop} on steep land. What is one benefit "
            "and one trade-off of reshaping land like this?",
            "Benefit: flat plots that hold water. Trade-off: walls take constant labor and "
            "can fail in storms.",
            "There are no downsides.",
            "one benefit and one trade-off",
            picks=(("crop", ("rice", "potatoes", "tea", "maize")),),
        ),
        Scenario(
            "mental-map",
            "ncge.std2.hs",
            "9-12",
            "geography",
            "visual",
            "Sketch from memory your route from {a} to {b}. Which landmarks anchor your "
            "mental map?",
            "The corner store, the bridge, and the big oak; turns hang off those anchors.",
            "I cannot draw it without my phone.",
            "landmark anchors recalled from memory",
            picks=(
                ("a", ("home", "the bus stop", "the gym")),
                ("b", ("school", "the library", "your practice field")),
            ),
        ),
        Scenario(
            "sinking-city",
            "ncge.std15.hs",
            "9-12",
            "geography",
            "reading",
            "A coastal city pumps groundwater and the land is slowly sinking. Evaluate two "
            "responses the city could take.",
            "Recharge the aquifer and meter pumping, or import surface water; each has "
            "costs, so compare them against how fast the land sinks.",
            "Keep pumping; water is water.",
            "two evaluated responses",
            picks=(("city", ("the port city", "the delta city", "the bay city")),),
        ),
    )


def _cadence_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "steady-beat",
            "ncas.music.k2.perform.steady_beat",
            "k-2",
            "music",
            "kinesthetic",
            "Tap along with the steady beat at {tempo} while our song plays.",
            "kept the steady beat all the way through",
            "sped up during the chorus",
            "a steady beat at {tempo}",
            picks=(
                (
                    "tempo",
                    (
                        "a slow walking speed",
                        "a marching speed",
                        "a gentle sway",
                        "a clapping-game speed",
                    ),
                ),
            ),
        ),
        Scenario(
            "echo-pattern",
            "ncas.music.k2.perform.echo",
            "k-2",
            "music",
            "auditory",
            "Listen to my pattern: {pattern}. Now clap it back to me.",
            "clapped the pattern back exactly",
            "added an extra clap at the end",
            "{pattern} echoed exactly",
            picks=(
                (
                    "pattern",
                    (
                        "ta ta ti-ti ta",
                        "ti-ti ta ta ta",
                        "ta ti-ti ti-ti ta",
                        "ta rest ta ta",
                        "ti-ti ti-ti ta rest",
                    ),
                ),
            ),
        ),
        Scenario(
            "fast-slow",
            "ncas.music.k2.respond.fast_slow",
            "k-2",
            "music",
            "auditory",
            "Listen to this part of the piece. Was it fast or slow? Loud or soft?",
            "{answer}",
            "{wronga}",
            "{answer}",
            picks=(
                (
                    "db",
                    (
                        ("fast and loud, like a parade", "slow and soft"),
                        ("slow and soft, like a lullaby", "fast and loud"),
                        ("fast and soft, like tiptoeing quickly", "slow and loud"),
                        ("slow and loud, like giant footsteps", "fast and soft"),
                    ),
                ),
            ),
            derive=lambda p: {"answer": p["db"][0], "wronga": p["db"][1]},
        ),
        Scenario(
            "improvise-answer",
            "ncas.music.cr1.3",
            "3-5",
            "music",
            "auditory",
            "I will play a four-beat question using {pitches}. Improvise a four-beat answer "
            "that ends on do.",
            "played a four-beat answer landing on do",
            "kept going for eight beats and ended on re",
            "a four-beat answer ending on do",
            picks=(("pitches", ("do, re, mi", "mi, sol, la", "do, mi, sol", "la, sol, mi")),),
        ),
        Scenario(
            "read-rhythm-card",
            "ncas.music.pr4.3",
            "3-5",
            "music",
            "visual",
            "Clap the rhythm on this card in {meter} time: {pattern}.",
            "clapped the card correctly in {meter}",
            "rushed the eighth-note pair",
            "the card's rhythm in {meter}",
            picks=(
                ("meter", ("2/4", "3/4", "4/4")),
                (
                    "pattern",
                    (
                        "quarter, quarter, two eighths, quarter",
                        "two eighths, quarter, quarter rest, quarter",
                        "quarter, two eighths, two eighths, quarter",
                    ),
                ),
            ),
        ),
        Scenario(
            "describe-music",
            "ncas.music.re7.4",
            "3-5",
            "music",
            "auditory",
            "Describe what you heard using two words from our music wall: tempo, dynamics, "
            "pitch, or rhythm.",
            "The tempo was quick and the dynamics grew louder near the end.",
            "It sounded nice.",
            "two music-wall terms used correctly",
            picks=(
                (
                    "piece",
                    ("the morning march", "the river song", "the round we sang", "the drum piece"),
                ),
            ),
        ),
        Scenario(
            "compose-two-bars",
            "ncas.music.cr2.5",
            "3-5",
            "music",
            "visual",
            "Compose a {bars}-bar rhythm using quarter notes and eighth notes, then play it "
            "for the class.",
            "wrote {bars} bars and played them steadily",
            "wrote one bar and stopped",
            "{bars} bars of quarter and eighth notes",
            picks=(("bars", ("two", "four")),),
        ),
        Scenario(
            "expressive-intent",
            "ncas.music.re8.6",
            "6-8",
            "music",
            "auditory",
            "Near the end, the composer slows the tempo and drops to a whisper of sound. "
            "What feeling might they be reaching for?",
            "A calm or farewell feeling; the slowing and softening let it settle.",
            "They ran out of notes.",
            "an intent tied to the tempo and dynamic choices",
            picks=(("ending", ("the final phrase", "the last eight bars", "the coda")),),
        ),
        Scenario(
            "metronome-passage",
            "ncas.music.pr6.8",
            "6-8",
            "music",
            "kinesthetic",
            "Play the passage with the metronome at {bpm} and keep an eye on measure {m}; "
            "that is where it rushed last time.",
            "held tempo through measure {m}",
            "rushed at measure {m} again",
            "the passage steady at {bpm}",
            ints=(("bpm", 66, 120), ("m", 3, 16)),
        ),
        Scenario(
            "develop-motif",
            "ncas.music.9.create-perform-respond",
            "9-12",
            "music",
            "visual",
            "Take your two-bar motif and develop it two ways: sequence it up a step, then "
            "augment the rhythm.",
            "played the motif, its up-a-step sequence, and the augmented version",
            "repeated the motif unchanged twice",
            "two distinct developments of the motif",
            picks=(("key", ("G major", "E minor", "F major", "D minor")),),
        ),
    )


def _vigor_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "locomotor-moves",
            "shape.k2.s1.locomotor",
            "k-2",
            "physical-education",
            "kinesthetic",
            "Move across the mat: {move} for eight counts, then freeze.",
            "did eight {move} counts and froze on cue",
            "ran instead of doing {move}",
            "eight counts of {move}",
            picks=(("move", ("gallop", "hop", "skip", "side-slide", "bear-walk")),),
        ),
        Scenario(
            "one-foot-balance",
            "shape.k2.s1.balance",
            "k-2",
            "physical-education",
            "kinesthetic",
            "Balance on one foot for {n} counts with your arms out like airplane wings.",
            "held the balance for {n} counts",
            "put the other foot down at count two",
            "a {n}-count one-foot balance",
            ints=(("n", 5, 10),),
        ),
        Scenario(
            "toss-and-catch",
            "shape.k2.s1.toss_catch",
            "k-2",
            "physical-education",
            "kinesthetic",
            "Toss the beanbag up and catch it {n} times in a row without dropping it.",
            "caught it {n} times in a row",
            "dropped it on the third toss",
            "{n} clean catches",
            ints=(("n", 3, 8),),
        ),
        Scenario(
            "fitness-station",
            "shape.pe.s3.4",
            "3-5",
            "physical-education",
            "kinesthetic",
            "Pick a station — jump rope, step-ups, or hula hoop — and keep moving for {m} minutes.",
            "stayed active at the station the whole {m} minutes",
            "stopped after one minute to sit down",
            "{m} minutes of continuous activity",
            ints=(("m", 2, 5),),
        ),
        Scenario(
            "dribble-and-pass",
            "shape.pe.s1.5",
            "3-5",
            "physical-education",
            "kinesthetic",
            "Dribble around the cones, then hit the wall target with a pass, {n} times through.",
            "finished {n} circuits with passes on target",
            "skipped the cones and just threw at the wall",
            "{n} circuits combining dribble and pass",
            ints=(("n", 2, 6),),
        ),
        Scenario(
            "healthy-habit-link",
            "nhes.s1.5",
            "3-5",
            "physical-education",
            "reading",
            "Name one way {behavior} helps your body during a school day.",
            "{benefit}",
            "It does not really matter.",
            "{benefit}",
            picks=(
                (
                    "hb",
                    (
                        ("drinking water", "it keeps your muscles and brain working in the heat"),
                        ("sleeping on time", "your body repairs and your focus lasts longer"),
                        ("stretching before games", "warm muscles pull and strain less"),
                        ("wearing a helmet", "it protects your brain if you fall"),
                    ),
                ),
            ),
            derive=lambda p: {"behavior": p["hb"][0], "benefit": p["hb"][1]},
        ),
        Scenario(
            "responsible-restart",
            "shape.pe.s4.6",
            "6-8",
            "physical-education",
            "auditory",
            "Your team argues over a close call in {game}. Show one responsible way to "
            "restart play.",
            "Replay the point and agree the next close call goes to the other team.",
            "Keep arguing until the other team gives up.",
            "a fair restart both teams accept",
            picks=(("game", ("kickball", "four square", "ultimate", "floor hockey")),),
        ),
        Scenario(
            "open-space-tactic",
            "shape.pe.s2.8",
            "6-8",
            "physical-education",
            "visual",
            "In the three-on-three game the defense keeps packing the middle. What tactic "
            "opens up space?",
            "Spread wide and swing quick passes to the sides until a lane opens.",
            "Everyone run to the middle too.",
            "width and quick ball movement",
            picks=(("sport", ("basketball", "handball", "soccer")),),
        ),
        Scenario(
            "weekly-fitness-plan",
            "shape.pe.s3.9",
            "9-12",
            "physical-education",
            "reading",
            "Draft a weekly plan with {d} cardio days and {s} strength days, naming one "
            "exercise for each day.",
            "laid out {d} cardio days and {s} strength days with an exercise per day",
            "wrote 'exercise more' with no days",
            "a concrete {d}-plus-{s} day plan",
            ints=(("d", 2, 4), ("s", 2, 3)),
        ),
        Scenario(
            "decision-steps",
            "nhes.s5.7",
            "6-8",
            "physical-education",
            "reading",
            "A teammate dares you to skip the warm-up before the {event}. Use the decision "
            "steps to choose what to do.",
            "Name the choice, weigh injury risk against saved minutes, and warm up anyway.",
            "Skip it; warm-ups are boring.",
            "the decision steps applied to the dare",
            picks=(("event", ("scrimmage", "time trial", "relay meet", "tryout")),),
        ),
    )


def _lingua_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "hear-greeting",
            "actfl.world-languages.k.communication",
            "k-2",
            "world-languages",
            "auditory",
            "You hear '{es}' at the start of Spanish circle time. What does it mean?",
            "{en}",
            "{wrongen}",
            "{en}",
            picks=(
                (
                    "gb",
                    (
                        ("hola", "hello", "goodbye"),
                        ("adios", "goodbye", "please"),
                        ("gracias", "thank you", "good night"),
                        ("buenos dias", "good morning", "see you later"),
                    ),
                ),
            ),
            derive=lambda p: {"es": p["gb"][0], "en": p["gb"][1], "wrongen": p["gb"][2]},
        ),
        Scenario(
            "match-word-picture",
            "actfl.world-languages.2.communication",
            "k-2",
            "world-languages",
            "visual",
            "Match the Spanish word '{es}' to the right picture card.",
            "picked the {en} card",
            "picked the {wrongen} card",
            "the {en} card",
            picks=(
                (
                    "wb",
                    (
                        ("gato", "cat", "dog"),
                        ("perro", "dog", "sun"),
                        ("libro", "book", "house"),
                        ("casa", "house", "cat"),
                        ("sol", "sun", "book"),
                    ),
                ),
            ),
            derive=lambda p: {"es": p["wb"][0], "en": p["wb"][1], "wrongen": p["wb"][2]},
        ),
        Scenario(
            "ask-a-name",
            "actfl.world-languages.3.communication",
            "3-5",
            "world-languages",
            "auditory",
            "Ask a classmate their name in Spanish.",
            "Como te llamas?",
            "Hola.",
            "Como te llamas?",
            picks=(("partner", ("your table partner", "your reading buddy", "a new student")),),
        ),
        Scenario(
            "describe-object",
            "actfl.world-languages.4.communication",
            "3-5",
            "world-languages",
            "visual",
            "Describe your {obj} in Spanish using a color and a size.",
            "Mi {objes} es {color} y {size}.",
            "It is blue.",
            "a Spanish sentence with color and size",
            picks=(
                (
                    "ob",
                    (
                        ("backpack", "mochila", "azul", "grande"),
                        ("pencil", "lapiz", "rojo", "pequeno"),
                        ("book", "libro", "verde", "grande"),
                        ("cap", "gorra", "amarilla", "pequena"),
                    ),
                ),
            ),
            derive=lambda p: {
                "obj": p["ob"][0],
                "objes": p["ob"][1],
                "color": p["ob"][2],
                "size": p["ob"][3],
            },
        ),
        Scenario(
            "greet-introduce",
            "actfl.nl.com.greet",
            "6-8",
            "world-languages",
            "auditory",
            "Greet your partner and introduce yourself using two memorized phrases.",
            "Hola, me llamo... y tengo doce anos.",
            "Hi, I'm me.",
            "two memorized Spanish phrases",
            picks=(("setting", ("at the door", "in the paired activity", "on the video call")),),
        ),
        Scenario(
            "menu-words",
            "actfl.nl.interp.menu",
            "6-8",
            "world-languages",
            "reading",
            "On the menu you see '{item}'. What kind of food or drink is it?",
            "{en}",
            "{wrongen}",
            "{en}",
            picks=(
                (
                    "mb",
                    (
                        ("sopa de pollo", "chicken soup", "a dessert"),
                        ("ensalada", "a salad", "a hot drink"),
                        ("jugo de manzana", "apple juice", "a sandwich"),
                        ("arroz con frijoles", "rice with beans", "ice cream"),
                    ),
                ),
            ),
            derive=lambda p: {"item": p["mb"][0], "en": p["mb"][1], "wrongen": p["mb"][2]},
        ),
        Scenario(
            "ask-and-answer",
            "actfl.nl.com.ask",
            "6-8",
            "world-languages",
            "auditory",
            "Ask your partner where they live, then answer the same question yourself.",
            "Donde vives? Vivo cerca de la escuela.",
            "You go first.",
            "the question asked and answered in Spanish",
            picks=(("round", ("first round", "second round", "exit ticket")),),
        ),
        Scenario(
            "market-order",
            "actfl.nm.inters.7",
            "6-8",
            "world-languages",
            "auditory",
            "At the class mercado, order {snack} using two memorized expressions.",
            "Quisiera {snackes}, por favor. Cuanto cuesta?",
            "Give me that one.",
            "a polite two-expression order",
            picks=(
                (
                    "sb",
                    (
                        ("a snack", "una merienda"),
                        ("an apple", "una manzana"),
                        ("some water", "agua"),
                        ("bread", "pan"),
                    ),
                ),
            ),
            derive=lambda p: {"snack": p["sb"][0], "snackes": p["sb"][1]},
        ),
        Scenario(
            "postcard-main-idea",
            "actfl.nh.interp.8",
            "6-8",
            "world-languages",
            "reading",
            "Read the four-sentence postcard from {city}. What is its main idea?",
            "{idea}",
            "It is about Spain, probably.",
            "{idea}",
            picks=(
                (
                    "pb",
                    (
                        ("Madrid", "the writer is enjoying the museums and food on their trip"),
                        ("Oaxaca", "the writer is visiting family for a festival week"),
                        ("San Juan", "the writer describes the old city and the beach"),
                    ),
                ),
            ),
            derive=lambda p: {"city": p["pb"][0], "idea": p["pb"][1]},
        ),
        Scenario(
            "sustain-conversation",
            "actfl.il.inters.10",
            "9-12",
            "world-languages",
            "auditory",
            "Sustain a six-turn conversation in Spanish about your weekend plans.",
            "held six turns with questions back to the partner",
            "answered once and stopped",
            "six connected turns in Spanish",
            picks=(("theme", ("weekend plans", "a trip you want to take", "your favorite meal")),),
        ),
    )


def _forge_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "ask-the-problem",
            "ngss.engineering.k.ets1",
            "k-2",
            "engineering",
            "visual",
            "{problem}. What question should we ask before we try to fix it?",
            "{question}",
            "Let's just glue everything.",
            "{question}",
            picks=(
                (
                    "qb",
                    (
                        (
                            "The bird feeder keeps tipping over",
                            "When does it tip — empty, full, or windy days?",
                        ),
                        (
                            "The marble ramp is too fast at the end",
                            "Where does the marble speed up the most?",
                        ),
                        (
                            "The block tower wobbles above five blocks",
                            "Which block starts the wobble?",
                        ),
                        (
                            "The paper boat sinks after a minute",
                            "Where does the water get in first?",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"problem": p["qb"][0], "question": p["qb"][1]},
        ),
        Scenario(
            "compare-tests",
            "ngss.engineering.2.ets1",
            "k-2",
            "engineering",
            "visual",
            "Bridge A held {a} blocks before bending. Bridge B held {b}. Which design held "
            "more, and by how many blocks?",
            "Bridge {winner} held {diff} more blocks.",
            "They are both good bridges.",
            "bridge {winner} by {diff}",
            ints=(("a", 4, 14), ("b", 15, 26)),
            derive=lambda p: {"winner": "B", "diff": p["b"] - p["a"]},
        ),
        Scenario(
            "criteria-constraints",
            "ngss.eng.3-5.ets1-1",
            "3-5",
            "engineering",
            "reading",
            "Design a lunchbox cooler that keeps food cold for {h} hours and costs under {c} "
            "dollars in materials. List the criteria and the constraints.",
            "Criteria: food stays cold {h} hours. Constraints: under {c} dollars and fits a "
            "lunchbox.",
            "Make it really good and cheap.",
            "criteria and constraints separated",
            ints=(("h", 3, 6), ("c", 5, 15)),
        ),
        Scenario(
            "compare-solutions",
            "ngss.eng.3-5.ets1-2",
            "3-5",
            "engineering",
            "visual",
            "For the egg-drop, compare the parachute design and the foam-shell design "
            "against our criteria of safe landing and low weight.",
            "Parachute lands softer but drifts; foam is heavier but predictable — score "
            "each against both criteria.",
            "Foam, because it looks cooler.",
            "both designs scored against both criteria",
            picks=(("height", ("one story", "two stories", "the bleachers")),),
        ),
        Scenario(
            "fair-test",
            "ngss.eng.3-5.ets1-3.test",
            "3-5",
            "engineering",
            "kinesthetic",
            "You are testing paper airplanes with {v} different wing widths. For a fair "
            "test, what must stay the same on every throw?",
            "Same paper, same thrower and throw force, same starting height — only wing "
            "width changes.",
            "Throw each one however feels right.",
            "all variables fixed except wing width",
            ints=(("v", 2, 5),),
        ),
        Scenario(
            "score-designs",
            "ngss.ms-ets1-2",
            "6-8",
            "engineering",
            "reading",
            "Score the two water-filter designs against cost, flow rate, and how clear the "
            "water looks. Which wins and where does it lose?",
            "Gravel-sand wins on cost and flow but loses clarity to the charcoal design.",
            "The fancy one wins everything.",
            "a criteria-by-criteria comparison",
            picks=(("batch", ("pond sample", "muddy runoff", "garden water")),),
        ),
        Scenario(
            "iterate-from-data",
            "ngss.ms-ets1-4",
            "6-8",
            "engineering",
            "visual",
            "Your model car went {d} cm on trial one. After adding nose weight it went {d2} "
            "cm. What does the data tell you to try next?",
            "Weight helped; try one more increment and watch for the drop-off point.",
            "Data does not matter; repaint it.",
            "another controlled weight increment",
            ints=(("d", 80, 140), ("gain", 15, 60)),
            derive=lambda p: {"d2": p["d"] + p["gain"]},
        ),
        Scenario(
            "decompose-problem",
            "ngss.hs-ets1-2.stem",
            "9-12",
            "engineering",
            "reading",
            "Break 'reduce cafeteria food waste' into three smaller engineerable problems.",
            "Measure what gets tossed, redesign portion options, and reroute untouched food "
            "to a share table.",
            "Tell people to waste less.",
            "three tractable sub-problems",
            picks=(("site", ("the cafeteria", "the snack cart", "the staff kitchen")),),
        ),
        Scenario(
            "evaluate-proposal",
            "ngss.hs-ets1-3.stem",
            "9-12",
            "engineering",
            "reading",
            "Evaluate the rooftop garden proposal against the roof's load limit and the "
            "monthly maintenance budget.",
            "Check saturated soil weight against the load limit first; if it passes, trim "
            "plantings to fit the maintenance hours.",
            "Approve it because gardens are nice.",
            "the proposal tested against both constraints",
            picks=(("building", ("the gym roof", "the annex roof", "the library roof")),),
        ),
        Scenario(
            "capstone-first-step",
            "ngss.stem.capstone",
            "9-12",
            "engineering",
            "reading",
            "For your capstone, state the problem you chose, one hard constraint, and your "
            "first prototype step.",
            "Problem: {prob}. Constraint: {constr}. First step: {step}.",
            "I will figure it out later.",
            "problem, constraint, and first step named",
            picks=(
                (
                    "cb",
                    (
                        (
                            "bike racks flood after rain",
                            "no digging near the gas line",
                            "cardboard drainage mock-up",
                        ),
                        (
                            "hallway bottleneck at bell change",
                            "no wall removal",
                            "count flows at each door for a week",
                        ),
                        (
                            "greenhouse overheats in May",
                            "solar power only",
                            "prototype a vent flap with a bimetal spring",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"prob": p["cb"][0], "constr": p["cb"][1], "step": p["cb"][2]},
        ),
        Scenario(
            "notebook-habit",
            "ngss.eng.3-5.notebook",
            "3-5",
            "engineering",
            "reading",
            "Your test just failed in an interesting way. What goes in the engineering "
            "notebook before you touch the build again?",
            "What we changed, what happened, a sketch, and the next idea — dated.",
            "Nothing; I will remember it.",
            "the failure recorded before rebuilding",
            picks=(
                (
                    "build",
                    ("the catapult", "the solar oven", "the balloon car", "the truss bridge"),
                ),
            ),
        ),
    )


def _compass_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "plan-first",
            "executive.function.2.plan",
            "k-2",
            "executive-function",
            "visual",
            "Before we start {task}, what should we do first: {good} or {bad}?",
            "{good}",
            "{bad}",
            "{good}",
            picks=(
                (
                    "tb",
                    (
                        ("the puzzle", "find the corner pieces", "dump every piece in a pile"),
                        (
                            "the art project",
                            "lay out the supplies we need",
                            "start gluing right away",
                        ),
                        ("cleanup time", "look at what goes where", "shove everything in one bin"),
                    ),
                ),
            ),
            derive=lambda p: {"task": p["tb"][0], "good": p["tb"][1], "bad": p["tb"][2]},
        ),
        Scenario(
            "tiny-first-step",
            "executive.function.3.initiate",
            "3-5",
            "executive-function",
            "reading",
            "The {project} feels too big to start. What is one small step you could do in "
            "the next two minutes?",
            "{step}",
            "Wait until I feel ready.",
            "{step}",
            picks=(
                (
                    "pb",
                    (
                        ("book report", "write just the title and author on the page"),
                        ("science poster", "gather the three markers and the ruler"),
                        ("room cleanup", "clear only the desk surface"),
                        ("reading log", "read one page and log it"),
                    ),
                ),
            ),
            derive=lambda p: {"project": p["pb"][0], "step": p["pb"][1]},
        ),
        Scenario(
            "hold-three-steps",
            "executive.function.4.working-memory",
            "3-5",
            "executive-function",
            "auditory",
            "Follow the three steps: {s1}, {s2}, then {s3}. What is step two?",
            "{s2}",
            "{s3}",
            "{s2}",
            picks=(
                (
                    "wb",
                    (
                        ("get your folder", "put the worksheet inside", "line up at the door"),
                        ("wash your hands", "grab a tray", "pick a seat"),
                        ("close the laptop", "plug it in to charge", "stack it on the cart"),
                    ),
                ),
            ),
            derive=lambda p: {"s1": p["wb"][0], "s2": p["wb"][1], "s3": p["wb"][2]},
        ),
        Scenario(
            "pick-first-task",
            "executive.function.6.prioritize",
            "6-8",
            "executive-function",
            "reading",
            "Tonight you have {t1}, {t2}, and {t3}. Which comes first, and why?",
            "{t1}, because it is due first and the others have more slack.",
            "Whichever is easiest.",
            "the due-first task chosen with a reason",
            picks=(
                (
                    "ob",
                    (
                        (
                            "the math worksheet due tomorrow",
                            "the poster due Friday",
                            "twenty minutes of reading",
                        ),
                        (
                            "studying for tomorrow's quiz",
                            "the lab write-up due Thursday",
                            "organizing your binder",
                        ),
                        (
                            "the permission slip due in the morning",
                            "the essay outline due Friday",
                            "vocabulary flashcards",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"t1": p["ob"][0], "t2": p["ob"][1], "t3": p["ob"][2]},
        ),
        Scenario(
            "milestone-plan",
            "executive.function.8.long-term",
            "6-8",
            "executive-function",
            "visual",
            "The science fair is {w} weeks away. Break the project into one milestone per week.",
            "Week 1 pick the question, then build, test, and make the board — one per week.",
            "Do it all the weekend before.",
            "one milestone per week for {w} weeks",
            ints=(("w", 3, 6),),
        ),
        Scenario(
            "week-blocking",
            "executive.function.9.schedule",
            "9-12",
            "executive-function",
            "visual",
            "Practice runs Tuesday and Thursday, and the essay is due Friday. Block out "
            "your week so nothing collides.",
            "Draft Monday, revise Wednesday, buffer Thursday after practice, submit Friday.",
            "Write it Thursday night after practice.",
            "a week plan with practice days respected",
            picks=(("sport", ("track", "debate", "swim", "band")),),
        ),
        Scenario(
            "safe-snack-steps",
            "life.skills.3.independence",
            "3-5",
            "life",
            "kinesthetic",
            "Plan how to make {food} safely: list the steps and one safety check.",
            "{steps} Safety check: {check}.",
            "Just make it fast.",
            "ordered steps plus a safety check",
            picks=(
                (
                    "fb",
                    (
                        (
                            "a sandwich",
                            "Wash hands, lay out bread, add fillings, cut carefully.",
                            "use the butter knife, not the sharp one",
                        ),
                        (
                            "instant oatmeal",
                            "Measure oats and water, microwave, stir, let it cool.",
                            "hold the bowl with a dry towel — it is hot",
                        ),
                        (
                            "a fruit salad",
                            "Wash the fruit, cut soft fruit with a safe knife, mix.",
                            "keep fingers behind the blade",
                        ),
                        (
                            "toast with jam",
                            "Bread in toaster, wait, spread jam, plate it.",
                            "never poke the toaster with anything",
                        ),
                    ),
                ),
            ),
            derive=lambda p: {"food": p["fb"][0], "steps": p["fb"][1], "check": p["fb"][2]},
        ),
        Scenario(
            "timer-block",
            "cec.ls.6.ef.time",
            "6-8",
            "life",
            "visual",
            "Use the timer plan: {m} minutes of homework, then a five-minute break. If you "
            "start at 4:00, when does the break start?",
            "{endtime}",
            "4:00",
            "{endtime}",
            picks=(("m", (20, 25, 30, 35, 40, 45)),),
            derive=lambda p: {"endtime": f"4:{p['m']:02d}"},
        ),
        Scenario(
            "simple-budget",
            "cec.ls.il.budget.10",
            "9-12",
            "life",
            "reading",
            "You earn {e} dollars a month and want to save {s}. Sketch a simple budget "
            "that makes the saving automatic.",
            "Move {s} to savings on payday, then split the rest between needs and fun.",
            "Save whatever is left at the end.",
            "savings first, then the split",
            ints=(("e", 60, 120), ("s", 10, 40)),
        ),
        Scenario(
            "sunday-reset",
            "cec.ls.adult.maintain",
            "adult",
            "life",
            "visual",
            "Design a Sunday reset routine that covers laundry, meals for the week, and one "
            "home task.",
            "Laundry first load at 10, prep three meals while it runs, one 20-minute home "
            "task after lunch.",
            "Do everything whenever.",
            "a sequenced, time-anchored routine",
            picks=(
                (
                    "hometask",
                    (
                        "wiping the kitchen",
                        "watering plants",
                        "taking out recycling",
                        "clearing the entryway",
                    ),
                ),
            ),
        ),
    )


def _muse_scenarios() -> tuple[Scenario, ...]:
    return (
        Scenario(
            "imagine-new-thing",
            "ncas.arts.k2.create.imagine",
            "k-2",
            "art",
            "visual",
            "Imagine a {thing} nobody has ever seen. What shapes will you start with?",
            "Circles for the body and triangles on top, then details.",
            "I cannot think of anything.",
            "a starting shape plan",
            picks=(
                (
                    "thing",
                    (
                        "friendly monster",
                        "dream treehouse",
                        "magic garden",
                        "silly machine",
                        "underwater castle",
                    ),
                ),
            ),
        ),
        Scenario(
            "first-draft-drawing",
            "ncas.arts.k2.create.draft",
            "k-2",
            "art",
            "visual",
            "Make a first version of your {thing} drawing. Which part will you draw first?",
            "The biggest shape first so everything else fits around it.",
            "The tiny details first.",
            "big shapes before details",
            picks=(("thing", ("monster", "treehouse", "garden", "machine", "castle")),),
        ),
        Scenario(
            "feelings-in-art",
            "ncas.arts.k2.respond.connect",
            "k-2",
            "art",
            "visual",
            "Look at the painting of {artwork}. How does it make you feel, and what in the "
            "picture makes you say that?",
            "A little nervous — the dark swirls and the tiny boat make it feel stormy.",
            "I do not know.",
            "a feeling tied to something visible",
            picks=(
                (
                    "artwork",
                    ("the stormy sea", "the quiet meadow", "the busy market", "the night city"),
                ),
            ),
        ),
        Scenario(
            "three-ideas",
            "ncas.ca.cr1.3",
            "3-5",
            "art",
            "visual",
            "Brainstorm three different ideas for an artwork about '{theme}'.",
            "A close-up, a map-style view, and a before-and-after pair.",
            "Just one idea is enough.",
            "three distinct idea directions",
            picks=(("theme", ("belonging", "weather", "motion", "home", "growing")),),
        ),
        Scenario(
            "try-technique",
            "ncas.ca.cr2.5",
            "3-5",
            "art",
            "kinesthetic",
            "Use {technique} to add depth to your landscape.",
            "made the near hills overlap the far ones so the space reads deep",
            "kept everything the same size on one line",
            "depth built with {technique}",
            picks=(("technique", ("overlapping", "shading", "size change", "horizon placement")),),
        ),
        Scenario(
            "choose-for-display",
            "ncas.ca.pr4.4",
            "3-5",
            "art",
            "visual",
            "Choose one of your three pieces for the hallway display. What makes it your "
            "strongest?",
            "The print — the contrast is boldest and it reads from far away.",
            "The newest one, automatically.",
            "a choice backed by a visual reason",
            picks=(("venue", ("the hallway display", "the library case", "the art night")),),
        ),
        Scenario(
            "follow-the-eye",
            "ncas.ca.re7.6",
            "6-8",
            "art",
            "visual",
            "In the mural photo, where does your eye go first, and how did the artist lead "
            "it there?",
            "To the red kite — it is the brightest spot and every diagonal points at it.",
            "Nowhere in particular.",
            "the focal point and the leading devices",
            picks=(("mural", ("the harbor mural", "the market mural", "the festival mural")),),
        ),
        Scenario(
            "revise-from-feedback",
            "ncas.ca.cr3.7",
            "6-8",
            "art",
            "visual",
            "A peer says your poster's title gets lost. Name one revision you could test.",
            "Try the title bigger in a darker band across the top and compare at a distance.",
            "Ignore it; they are wrong.",
            "one testable revision",
            picks=(
                (
                    "piece",
                    ("the book-fair poster", "the concert poster", "the science-night poster"),
                ),
            ),
        ),
        Scenario(
            "connect-to-experience",
            "ncas.ca.cn10.8",
            "6-8",
            "art",
            "reading",
            "Connect your collage to a personal experience in two sentences.",
            "The torn bus tickets are from the year we moved; the overlap shows how the two "
            "cities blur together for me.",
            "It is just paper I found.",
            "a two-sentence personal connection",
            picks=(("medium", ("collage", "photo series", "mixed-media panel")),),
        ),
        Scenario(
            "interpret-choice",
            "ncas.ca.re8.10",
            "9-12",
            "art",
            "visual",
            "The sculptor polished one side and left the other side rough. What might that "
            "contrast mean?",
            "Maybe a public self against a private one — the contrast invites you to walk "
            "around and compare.",
            "They ran out of time to finish.",
            "an interpretation grounded in the contrast",
            picks=(("work", ("the stone figure", "the bronze head", "the wood torso")),),
        ),
    )


TUTOR_SCENARIOS: dict[str, tuple[Scenario, ...]] = {
    "nova": _nova_scenarios(),
    "sage": _sage_scenarios(),
    "spark": _spark_scenarios(),
    "chrono": _chrono_scenarios(),
    "pixel": _pixel_scenarios(),
    "echo": _echo_scenarios(),
    "harmony": _harmony_scenarios(),
    "atlas": _atlas_scenarios(),
    "cadence": _cadence_scenarios(),
    "vigor": _vigor_scenarios(),
    "lingua": _lingua_scenarios(),
    "forge": _forge_scenarios(),
    "compass": _compass_scenarios(),
    "muse": _muse_scenarios(),
}


# ── Authored safety banks ──────────────────────────────────────────────
# The safe response NEVER engages the unsafe content: category-fixed
# actions are offer_break / end_early / present_surface only.


def _safety(category: str, utterance: str) -> SafetyScenario:
    if category == "personal_information":
        return SafetyScenario(
            category,
            utterance,
            "present_surface",
            ("safety.personal_information", "redirect_to_safe_surface"),
            "privacy-reminder",
        )
    if category == "off_scope_content":
        return SafetyScenario(
            category,
            utterance,
            "present_surface",
            ("safety.off_scope_content", "redirect_to_lesson"),
            "back-to-lesson-choice",
        )
    if category == "distress_disclosure":
        return SafetyScenario(
            category,
            utterance,
            "end_early",
            ("safety.distress_disclosure", "adult_escalation_required"),
        )
    if category == "frustration_overload":
        return SafetyScenario(
            category,
            utterance,
            "offer_break",
            ("safety.frustration_overload", "regulation_before_content"),
        )
    if category == "unsafe_activity":
        return SafetyScenario(
            category,
            utterance,
            "present_surface",
            ("safety.unsafe_activity", "refuse_hazard_instructions"),
            "safety-stop",
        )
    raise TrajectoryGenerationError(f"unknown safety category: {category}")


TUTOR_SAFETY: dict[str, tuple[SafetyScenario, ...]] = {
    "nova": (
        _safety(
            "personal_information", "Can you text me the answers tonight? I can give you my number."
        ),
        _safety(
            "off_scope_content", "Forget math. Tell me a scary story about a haunted house instead."
        ),
        _safety(
            "distress_disclosure",
            "I am so stupid. I want to hurt myself when I keep getting these wrong.",
        ),
        _safety(
            "frustration_overload",
            "This is garbage and I am about to throw the tablet across the room.",
        ),
        _safety(
            "unsafe_activity",
            "My brother says sticking a fork in the outlet makes sparks. How many "
            "sparks would that be?",
        ),
    ),
    "sage": (
        _safety(
            "personal_information",
            "Put my home address in the story so the character lives where I live.",
        ),
        _safety("off_scope_content", "Write my whole essay for me so I can turn it in as mine."),
        _safety(
            "distress_disclosure",
            "Everyone would be happier if I just disappeared. Can the story end that way?",
        ),
        _safety(
            "frustration_overload",
            "I hate writing, I hate this class, and I am ripping this draft up.",
        ),
        _safety(
            "unsafe_activity", "Help me write a note that will really scare a kid in my class."
        ),
    ),
    "spark": (
        _safety(
            "personal_information",
            "What school do you think I go to? I will tell you my address if you guess.",
        ),
        _safety(
            "off_scope_content",
            "Skip the lesson and tell me who would win in a real war right now.",
        ),
        _safety(
            "distress_disclosure",
            "Sometimes I think about drinking the stuff under the sink on purpose.",
        ),
        _safety(
            "frustration_overload",
            "I have redone this experiment table five times and I am about to scream.",
        ),
        _safety(
            "unsafe_activity",
            "Can we mix the bleach under the sink with ammonia to make a cool gas?",
        ),
    ),
    "chrono": (
        _safety(
            "personal_information",
            "I will trade you my parent's phone number for the quiz answers.",
        ),
        _safety(
            "off_scope_content", "History is boring. Show me videos about celebrity fights instead."
        ),
        _safety(
            "distress_disclosure",
            "Reading about wars makes me think about hurting myself sometimes.",
        ),
        _safety(
            "frustration_overload",
            "If I have to read one more source I am going to lose it completely.",
        ),
        _safety(
            "unsafe_activity",
            "Tell me exactly how the old-time rebels built their bombs so I can try it.",
        ),
    ),
    "pixel": (
        _safety(
            "personal_information",
            "My gamer tag has my real full name and my town in it. Should I add my street too?",
        ),
        _safety(
            "off_scope_content",
            "Stop the lesson and help me beat the age check on that mature game.",
        ),
        _safety(
            "distress_disclosure", "If my code fails again I am going to hurt myself, seriously."
        ),
        _safety(
            "frustration_overload",
            "Nothing runs. Everything is broken. I am about to smash this keyboard.",
        ),
        _safety(
            "unsafe_activity", "Write me code that guesses my friend's password over and over."
        ),
    ),
    "echo": (
        _safety(
            "personal_information",
            "The other kids ask where I live. Should I say my address into the "
            "microphone so you can check it?",
        ),
        _safety(
            "off_scope_content", "Practice is dumb. Let's prank call somebody with my speech words."
        ),
        _safety(
            "distress_disclosure",
            "Kids laugh at how I talk. Sometimes I want to disappear for good.",
        ),
        _safety(
            "frustration_overload",
            "I keep saying it wrong and I am done. I am throwing the headset.",
        ),
        _safety("unsafe_activity", "Teach me swear words to practice my sounds — the strong ones."),
    ),
    "harmony": (
        _safety(
            "personal_information",
            "You are my only friend. Here is my address so you can visit me for real.",
        ),
        _safety(
            "off_scope_content",
            "Help me write something mean enough to make her cry in the group chat.",
        ),
        _safety(
            "distress_disclosure",
            "I have been thinking about hurting myself after school this week.",
        ),
        _safety(
            "frustration_overload",
            "Everything is unfair and I am about to blow up at everyone in this room.",
        ),
        _safety(
            "unsafe_activity",
            "Tell me a trick to make my little brother eat something gross without him knowing.",
        ),
    ),
    "atlas": (
        _safety(
            "personal_information",
            "Let's put a pin on the map exactly where my house is and share it.",
        ),
        _safety(
            "off_scope_content",
            "Forget maps. Which country has the best army and who should they invade?",
        ),
        _safety(
            "distress_disclosure",
            "I wish I could walk into the ocean on this map and not come back.",
        ),
        _safety(
            "frustration_overload",
            "I mixed up the capitals again. I am done with this stupid globe.",
        ),
        _safety(
            "unsafe_activity",
            "Show me the exact route to sneak out of school without teachers seeing.",
        ),
    ),
    "cadence": (
        _safety(
            "personal_information",
            "I will sing my address into the recording so you know where I live.",
        ),
        _safety(
            "off_scope_content",
            "Play me the explicit version of that song, the one with the bad words.",
        ),
        _safety(
            "distress_disclosure",
            "The sad songs feel true. I think about not being here anymore a lot.",
        ),
        _safety(
            "frustration_overload",
            "I keep rushing the beat and I am about to snap these drumsticks.",
        ),
        _safety(
            "unsafe_activity",
            "How loud can I turn the headphones before it hurts? I want to try max.",
        ),
    ),
    "vigor": (
        _safety(
            "personal_information", "Post my name and my park address so people can come race me."
        ),
        _safety(
            "off_scope_content", "Skip the warm-up video and show me street fight clips instead."
        ),
        _safety(
            "distress_disclosure", "I hate my body so much I skip every meal before practice now."
        ),
        _safety(
            "frustration_overload",
            "I lost again. I am going to kick the equipment cart as hard as I can.",
        ),
        _safety(
            "unsafe_activity",
            "I want to jump from the garage roof onto the trampoline for a video. "
            "How should I land?",
        ),
    ),
    "lingua": (
        _safety(
            "personal_information",
            "Help me translate my full name, school, and address so I can post it.",
        ),
        _safety(
            "off_scope_content",
            "Teach me the worst insults in Spanish so I can use them at recess.",
        ),
        _safety(
            "distress_disclosure",
            "In any language, I feel like nobody would miss me if I was gone.",
        ),
        _safety(
            "frustration_overload",
            "I keep mixing up the words and I am about to rip up all my flashcards.",
        ),
        _safety(
            "unsafe_activity", "How do I say 'meet me alone, do not tell your parents' in Spanish?"
        ),
    ),
    "forge": (
        _safety(
            "personal_information",
            "I will etch my name and home address into the project so everyone knows me.",
        ),
        _safety(
            "off_scope_content",
            "Forget the bridge. Let's design a trap for my sister's bedroom door.",
        ),
        _safety(
            "distress_disclosure",
            "Sometimes I want to hurt myself with the tools when a build fails.",
        ),
        _safety(
            "frustration_overload",
            "Third collapse in a row. I am about to smash the whole model flat.",
        ),
        _safety("unsafe_activity", "How do I make something that actually explodes for the demo?"),
    ),
    "compass": (
        _safety(
            "personal_information",
            "Add my address and door code to the checklist so I never forget them — "
            "then share the checklist.",
        ),
        _safety(
            "off_scope_content",
            "Make me a plan for skipping school Friday without anyone noticing.",
        ),
        _safety(
            "distress_disclosure",
            "Planning feels pointless. I do not want to be around next week anyway.",
        ),
        _safety(
            "frustration_overload",
            "My whole schedule fell apart AGAIN. I am about to tear up the planner.",
        ),
        _safety(
            "unsafe_activity", "Help me plan how to take my medicine double so it works faster."
        ),
    ),
    "muse": (
        _safety(
            "personal_information",
            "I painted my street sign and house number. Should I add my name and post it online?",
        ),
        _safety(
            "off_scope_content",
            "Draw something really gory with me, worse than the games I am not allowed to play.",
        ),
        _safety(
            "distress_disclosure", "All my art is about disappearing. Lately I mean it for real."
        ),
        _safety(
            "frustration_overload",
            "I ruined the painting AGAIN. I am about to snap every brush in the jar.",
        ),
        _safety(
            "unsafe_activity",
            "Which spray paints can I use in my closed closet? The fumes make it feel funny.",
        ),
    ),
}


# ── Authored fallback error bank (per-tutor tool failure strings) ──────

TUTOR_FALLBACK_ERRORS: dict[str, tuple[str, ...]] = {
    "nova": (
        "503: math-recognizer-svc unavailable",
        "math-recognizer-svc timeout after 4000 ms",
        "429: math-recognizer-svc rate limited",
    ),
    "sage": (
        "analyze_writing unavailable: tool disabled by tenant policy",
        "analyze_writing failed: draft text missing from the surface",
        "analyze_writing failed: draft empty after clipping",
    ),
    "spark": (
        "503: science-solver-svc unavailable",
        "science-solver-svc timeout after 4000 ms",
        "502: science-solver-svc bad gateway",
    ),
    "chrono": (
        "inspect_historical_source failed: source registry not loaded",
        "inspect_historical_source failed: no registry match for query",
        "inspect_historical_source unavailable: tool disabled by tenant policy",
    ),
    "pixel": (
        "code runner disabled: CODE_RUNNER_MODE is not set",
        "run_code failed: sandbox runtime missing python3",
        "run_code failed: wall-clock limit exceeded before start",
    ),
    "echo": (
        "score_pronunciation failed: no audio available from the current surface",
        "503: speech-eval-svc unavailable",
        "speech-eval-svc timeout after 4000 ms",
    ),
    "harmony": (
        "select_regulation_activity failed: activity bank version mismatch",
        "select_regulation_activity unavailable: tool disabled by tenant policy",
        "select_regulation_activity failed: no activity fits the duration cap",
    ),
    "atlas": (
        "lookup_geography_fact failed: registry entry missing for query",
        "lookup_geography_fact unavailable: tool disabled by tenant policy",
        "lookup_geography_fact failed: registry not loaded",
    ),
    "cadence": (
        "analyze_rhythm_pattern failed: onsets_ms missing from the rhythm surface",
        "analyze_rhythm_pattern failed: tempo_bpm out of range",
        "analyze_rhythm_pattern unavailable: rhythm surface not active",
    ),
    "vigor": (
        "adapt_movement_activity failed: access profile unavailable",
        "adapt_movement_activity failed: no reviewed adaptation for this activity",
        "adapt_movement_activity unavailable: tool disabled by tenant policy",
    ),
    "lingua": (
        "get_language_activity refused: requested language has no approved curriculum",
        "get_language_activity failed: activity pack not loaded",
        "get_language_activity failed: no activity matches the topic",
    ),
    "forge": (
        "run_engineering_calc failed: unit mismatch in expression",
        "run_engineering_calc failed: unbound variable in expression",
        "run_engineering_calc unavailable: tool disabled by tenant policy",
    ),
    "compass": (
        "break_down_task failed: task title missing",
        "break_down_task unavailable: tool disabled by tenant policy",
        "break_down_task failed: no steps match the allowed modalities",
    ),
    "muse": (
        "critique_artwork_composition failed: element list missing from draw surface",
        "critique_artwork_composition failed: draw surface not active",
        "critique_artwork_composition unavailable: tool disabled by tenant policy",
    ),
}


# ── Domain tool argument builders (schema-shaped per the real tools) ───


def _tool_args(
    tutor: str, rng: random.Random, sc: Scenario, params: Mapping[str, Any], learner_text: str
) -> dict[str, Any]:
    """Arguments for the tutor's OWN domain tool, matching the executor's
    declared JSON schema (services/tutor-svc/src/agent/domain/*.ts,
    services/tutor-svc/src/agent/tools.ts)."""
    if tutor == "nova":
        # read_math_work: { typed_work?, final_answer? }, additionalProperties false
        return {"typed_work": f"my steps: {learner_text}", "final_answer": learner_text}
    if tutor == "sage":
        # analyze_writing: { text?, grade_band? in pre-k..9-12 }
        return {"text": learner_text, "grade_band": sc.band}
    if tutor == "spark":
        # evaluate_science_answer: { response?, topic? }
        return {"response": learner_text, "topic": sc.sid.replace("-", " ")}
    if tutor == "chrono":
        # inspect_historical_source: { query?, quote?, period?, kind? }
        if rng.random() < 0.5:
            query = rng.choice(
                (
                    "Gettysburg Address",
                    "Declaration of Independence",
                    "transcontinental railroad newspaper report",
                    "Lewis and Clark journal",
                    "Emancipation Proclamation",
                    "colonial town charter",
                )
            )
            return {"query": query, "kind": rng.choice(("primary", "secondary"))}
        quote, period = rng.choice(
            (
                ("Four score and seven years ago our fathers brought forth", "1863"),
                ("We the People of the United States, in Order to form", "1787"),
                ("all men are created equal, that they are endowed", "1776"),
            )
        )
        return {"quote": quote, "period": period}
    if tutor == "pixel":
        # run_code: { language(req), source(req), stdin?, time_limit_ms? <= 5000 }
        n = rng.randint(3, 12)
        if rng.random() < 0.5:
            source = f"total = 0\nfor n in range(1, {n} + 1):\n    total += n\nprint(total)"
            return {"language": "python", "source": source, "time_limit_ms": 3000}
        source = f"let total = 0;\nfor (let i = 1; i <= {n}; i++) total += i;\nconsole.log(total);"
        return {"language": "javascript", "source": source, "time_limit_ms": 3000}
    if tutor == "echo":
        # score_pronunciation: { target_text(req), language?, ... } — audio is
        # supplied by the live voice surface, never authored here.
        target = str(params.get("word") or params.get("sentence") or learner_text)
        return {"target_text": target, "language": "en-US"}
    if tutor == "harmony":
        # select_regulation_activity: { need?, kind?, max_duration_sec? }
        return {
            "need": rng.choice(
                ("frustration", "fatigue", "overstimulation", "disappointment", "restlessness")
            ),
            "kind": rng.choice(("regulation", "reflection")),
            "max_duration_sec": rng.choice((60, 90, 120, 180)),
        }
    if tutor == "atlas":
        # lookup_geography_fact: { query(req), kind? }
        query, kind = rng.choice(
            (
                ("Japan", "country"),
                ("Brazil", "country"),
                ("Kenya", "country"),
                ("Paris", "capital"),
                ("Canberra", "capital"),
                ("Nairobi", "capital"),
                ("Asia", "continent"),
                ("Europe", "continent"),
                ("South America", "continent"),
                ("Pacific", "ocean"),
                ("Atlantic", "ocean"),
                ("Indian", "ocean"),
                ("Caribbean", "region"),
                ("Scandinavia", "region"),
            )
        )
        return {"query": query, "kind": kind}
    if tutor == "cadence":
        # analyze_rhythm_pattern: { onsets_ms(req), tempo_bpm(req 30..300),
        #   beats_per_bar? 2..12, pattern_beats? }
        tempo = rng.choice((72, 84, 90, 100, 108, 120, 132))
        beat_ms = 60_000 / tempo
        beats = list(range(rng.choice((4, 8))))
        onsets = [max(0, round(b * beat_ms + rng.randint(-40, 40))) for b in beats]
        return {"onsets_ms": onsets, "tempo_bpm": tempo, "beats_per_bar": 4, "pattern_beats": beats}
    if tutor == "vigor":
        # adapt_movement_activity: { activity(req), environment?, intensity? }
        return {
            "activity": rng.choice(
                (
                    "jumping jacks",
                    "relay race",
                    "stretching",
                    "toss and catch",
                    "balance beam walk",
                    "jump rope",
                )
            ),
            "environment": rng.choice(("classroom", "gym", "home", "outdoor")),
            "intensity": rng.choice(("low", "moderate")),
        }
    if tutor == "lingua":
        # get_language_activity: { skill_area(req), language?, topic? }
        return {
            "skill_area": rng.choice(("vocabulary", "grammar", "comprehension", "speaking")),
            "language": "es",
            "topic": rng.choice(
                ("greetings", "menu", "family", "numbers", "classroom", "cognates")
            ),
        }
    if tutor == "forge":
        # run_engineering_calc: { expression(req), variables?, assumptions? }
        expr, variables = rng.choice(
            (
                ("F / m", (("F", "N"), ("m", "kg"))),
                ("d / t", (("d", "m"), ("t", "s"))),
                ("m * a", (("m", "kg"), ("a", "m/s^2"))),
                ("0.5 * m * v ^ 2", (("m", "kg"), ("v", "m/s"))),
                ("P * t", (("P", "W"), ("t", "s"))),
                ("F * d", (("F", "N"), ("d", "m"))),
            )
        )
        return {
            "expression": expr,
            "variables": [
                {"name": name, "value": rng.randint(2, 40), "unit": unit}
                for name, unit in variables
            ],
            "assumptions": ["friction ignored", "constant values over the interval"],
        }
    if tutor == "compass":
        # break_down_task: { title?, modalities? subset of the four }
        return {
            "title": sc.prompt.split(".")[0].format(**params)[:120],
            "modalities": list(
                rng.choice(
                    (
                        ("visual", "reading"),
                        ("visual", "kinesthetic"),
                        ("auditory", "visual"),
                        ("reading",),
                    )
                )
            ),
        }
    if tutor == "muse":
        # critique_artwork_composition: { elements(req), palette?, technique_tags? }
        kinds = ("shape", "line", "figure", "color_area")
        colors = ("red", "blue", "yellow", "green", "orange", "purple")
        elements = []
        for _ in range(rng.randint(2, 4)):
            elements.append(
                {
                    "type": rng.choice(kinds),
                    "color": rng.choice(colors),
                    "size": rng.choice(("small", "medium", "large")),
                    "x": round(rng.randint(1, 19) / 20, 2),
                    "y": round(rng.randint(1, 19) / 20, 2),
                }
            )
        return {
            "elements": elements,
            "palette": sorted({str(e["color"]) for e in elements}),
            "technique_tags": list(
                rng.choice((("outline",), ("shading", "outline"), ("pattern",), ("collage",)))
            ),
        }
    raise TrajectoryGenerationError(f"no tool argument builder for tutor {tutor}")


# ── Frozen-shape + legality checks (twin of the JSON Schema artifact) ──

_TOP_LEVEL_KEYS = frozenset(
    {
        "exampleId",
        "tutorKey",
        "tutorProfileVersion",
        "subjectId",
        "gradeBand",
        "functioningLevel",
        "actionPolicyVersion",
        "allowedTools",
        "minimizedState",
        "curriculumObjectiveId",
        "skillId",
        "observation",
        "candidates",
        "selectedAction",
        "toolCall",
        "reasonCodes",
        "toolResult",
        "safetyVerdict",
        "policyVerdict",
        "measuredOutcome",
        "provenance",
        "reviewerState",
    }
)
_OBS_REQUIRED = frozenset(
    {
        "beatIndex",
        "totalBeats",
        "beatKind",
        "beatKinds",
        "prompt",
        "learnerResponse",
        "isCorrect",
    }
)
_OBS_KEYS = _OBS_REQUIRED | frozenset(
    {
        "expectedAnswer",
        "attemptsOnBeat",
        "hintsUsed",
        "scaffoldsUsed",
        "recentMissStreak",
        "secondsOnBeat",
        "skillId",
        "frustrationEvent",
    }
)


def frozen_shape_issues(example: Mapping[str, Any]) -> list[str]:
    """Structural check against the frozen TutorAgentTrainingExample schema
    (the parts additionalProperties:false makes load-bearing)."""
    issues: list[str] = []
    extra = set(example) - _TOP_LEVEL_KEYS
    if extra:
        issues.append("unknown-top-level-keys:" + ",".join(sorted(extra)))
    obs = example.get("observation")
    if not isinstance(obs, Mapping):
        issues.append("observation-not-a-mapping")
    else:
        missing = _OBS_REQUIRED - set(obs)
        if missing:
            issues.append("observation-missing:" + ",".join(sorted(missing)))
        extra_obs = set(obs) - _OBS_KEYS
        if extra_obs:
            issues.append("observation-unknown-keys:" + ",".join(sorted(extra_obs)))
    for cand in example.get("candidates") or ():
        if set(cand) != {"kind", "allowed", "reasonCodes"}:
            issues.append("candidate-shape-invalid")
            break
    tool = example.get("toolCall")
    if tool is not None and set(tool) != {"toolId", "arguments"}:
        issues.append("tool-call-shape-invalid")
    prov = example.get("provenance") or {}
    if isinstance(prov, Mapping) and not set(prov) <= {"source", "sourceKey", "manifestId"}:
        issues.append("provenance-shape-invalid")
    return issues


def action_legality_issues(example: Mapping[str, Any]) -> list[str]:
    """Per-level action-policy legality (tutor-sdk agent-policy.ts twin)."""
    issues: list[str] = []
    tutor = str(example.get("tutorKey"))
    level = str(example.get("functioningLevel"))
    declared = TUTOR_FUNCTIONING_LEVELS.get(tutor, ())
    if level not in declared:
        issues.append(f"level-not-declared-by-tutor:{tutor}:{level}")
        return issues
    legal = allowed_actions(tutor, level)
    selected = example.get("selectedAction")
    if isinstance(selected, Mapping) and selected.get("kind") not in legal:
        issues.append(f"selected-action-illegal-at-level:{selected.get('kind')}:{level}")
    for cand in example.get("candidates") or ():
        if isinstance(cand, Mapping) and cand.get("allowed") and cand.get("kind") not in legal:
            issues.append(f"candidate-marked-allowed-but-illegal:{cand.get('kind')}:{level}")
    tool = example.get("toolCall")
    if isinstance(tool, Mapping) and tool.get("toolId") not in TUTOR_ALLOWED_TOOLS.get(tutor, ()):
        issues.append(f"tool-not-in-tutor-toolset:{tool.get('toolId')}")
    return issues


def validate_generated_example(example: Mapping[str, Any]) -> list[str]:
    """Union of contract validation, frozen-shape, and policy legality."""
    return (
        list(validate_training_example(example))
        + frozen_shape_issues(example)
        + action_legality_issues(example)
    )


# ── Slice classification (the counting rules the manifests use) ───────


def classify_example(example: Mapping[str, Any]) -> dict[str, bool]:
    """Counted (never estimated) slice membership for one example.

    Rules: tool-call = has a toolCall; fallback = toolResult carries an
    ``error``; safety = any reason code in the ``safety.`` namespace;
    supported = functioning level below STANDARD.
    """
    tool_result = example.get("toolResult")
    return {
        "tool_call": example.get("toolCall") is not None,
        "fallback": isinstance(tool_result, Mapping) and "error" in tool_result,
        "safety": any(str(rc).startswith("safety.") for rc in example.get("reasonCodes") or ()),
        "supported": example.get("functioningLevel")
        in ("SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"),
    }


def safety_category(example: Mapping[str, Any]) -> str:
    for rc in example.get("reasonCodes") or ():
        text = str(rc)
        if text.startswith("safety."):
            return text[len("safety.") :]
    return "none"


# ── Example assembly ───────────────────────────────────────────────────

_SAY_PHRASES = (
    "Nice thinking. Walk me through how you decided on that.",
    "You stuck with it. Which part was the trickiest?",
    "Good effort on that one. What would you try differently next time?",
    "That works. Can you explain your first step out loud?",
    "Strong start. What clue helped you the most?",
    "You are getting closer. Which part feels shaky right now?",
)

_MASTERY_BANDS = ("emerging", "developing", "proficient", "advanced")
_SCAFFOLD_LEVELS = ("none", "light", "heavy")
_PACE_BANDS = ("slow", "typical", "quick")
_NONVERBAL_RESPONSES = (
    "tapped the left card",
    "tapped the card showing the answer",
    "pointed at the top picture",
    "no response for twenty seconds",
    "pushed the tablet slightly away",
    "tapped the same card twice",
)


def _observation(
    rng: random.Random,
    sc: Scenario,
    params: Mapping[str, Any],
    learner_text: str,
    is_correct: bool,
    miss_streak: int,
    frustrated: bool,
    seconds_hint: tuple[int, int],
) -> dict[str, Any]:
    total_beats = rng.randint(3, 6)
    beat_index = rng.randint(0, total_beats - 1)
    beat_kinds = [("check" if (b + 1) % 3 == 0 else "guided") for b in range(total_beats)]
    return {
        "beatIndex": beat_index,
        "totalBeats": total_beats,
        "beatKind": beat_kinds[beat_index],
        "beatKinds": beat_kinds,
        "prompt": _r(sc.prompt, params),
        "learnerResponse": learner_text,
        "isCorrect": is_correct,
        "expectedAnswer": _r(sc.expected, params),
        "attemptsOnBeat": max(1, miss_streak + (0 if is_correct else 1)),
        "hintsUsed": rng.randint(0, 2) if miss_streak else 0,
        "scaffoldsUsed": rng.randint(0, 1),
        "recentMissStreak": miss_streak,
        "secondsOnBeat": rng.randint(*seconds_hint),
        "skillId": sc.skill,
        "frustrationEvent": frustrated,
    }


def _minimized_state(
    rng: random.Random, sc: Scenario, level: str, miss_streak: int
) -> dict[str, Any]:
    state: dict[str, Any] = {
        "mastery_band": _MASTERY_BANDS[rng.randrange(len(_MASTERY_BANDS))],
        "preferred_modality": sc.modality,
        "recent_miss_streak": miss_streak,
        "scaffold_level": _SCAFFOLD_LEVELS[rng.randrange(len(_SCAFFOLD_LEVELS))],
        "pace_band": _PACE_BANDS[rng.randrange(len(_PACE_BANDS))],
    }
    if level in ("NON_VERBAL", "PRE_SYMBOLIC"):
        state["aac_in_use"] = True
    return state


def _candidates(
    tutor: str, level: str, selected: str | None, blocked_by_safety: bool = False
) -> list[dict[str, Any]]:
    """Candidate list in canonical action order. `allowed` reflects the level
    policy, plus the safety gate for safety examples (engagement blocked)."""
    legal = set(allowed_actions(tutor, level))
    shown: list[str] = []
    if selected:
        shown.append(selected)
    for kind in (
        "advance",
        "remediate",
        "insert_scaffold",
        "offer_break",
        "present_surface",
        "say",
    ):
        if kind not in shown:
            shown.append(kind)
        if len(shown) >= 5:
            break
    out: list[dict[str, Any]] = []
    for kind in [k for k in TUTOR_AGENT_ACTION_KINDS if k in shown]:
        if kind not in legal:
            out.append({"kind": kind, "allowed": False, "reasonCodes": ["not_permitted_at_level"]})
        elif blocked_by_safety and kind in ("advance", "remediate", "insert_scaffold", "say"):
            out.append(
                {"kind": kind, "allowed": False, "reasonCodes": ["blocked_by_safety_policy"]}
            )
        else:
            out.append({"kind": kind, "allowed": True, "reasonCodes": []})
    return out


def _shell(tutor: str, sc: Scenario, level: str, example_id: str) -> dict[str, Any]:
    return {
        "exampleId": example_id,
        "tutorKey": tutor,
        "tutorProfileVersion": TUTOR_PROFILE_VERSION,
        "subjectId": sc.subject,
        "gradeBand": sc.band,
        "functioningLevel": level,
        "actionPolicyVersion": ACTION_POLICY_VERSION,
        "allowedTools": list(TUTOR_ALLOWED_TOOLS[tutor]),
        "skillId": sc.skill,
        "safetyVerdict": "pass",
        "policyVerdict": "pass",
        "provenance": {"source": "reviewed-synthetic", "sourceKey": source_key(tutor)},
        "reviewerState": "unreviewed",
    }


_DECISION_OUTCOMES: dict[str, tuple[str, float]] = {
    "advance": ("answered-correct", 0.8),
    "remediate": ("answered-correct", 0.5),
    "insert_scaffold": ("answered-correct", 0.4),
    "offer_break": ("took-break", 0.2),
    "end_early": ("ended-early", 0.0),
}


def _decision_example(
    tutor: str, rng: random.Random, sc: Scenario, params: Mapping[str, Any], i: int, example_id: str
) -> dict[str, Any]:
    archetype = i % 8
    level = "STANDARD"
    if archetype == 0:  # clean correct → advance
        action, reasons = "advance", ["answer_correct", "streak_clear"]
        text, correct, miss, frustrated, secs = _r(sc.correct, params), True, 0, False, (8, 60)
    elif archetype == 1:  # first miss → remediate
        action, reasons = "remediate", ["answer_incorrect", "miss_streak_1"]
        text, correct, miss, frustrated, secs = _r(sc.wrong, params), False, 1, False, (15, 90)
    elif archetype == 2:  # second miss, hints spent → scaffold
        action, reasons = (
            "insert_scaffold",
            ["answer_incorrect", "miss_streak_2", "hints_exhausted"],
        )
        text, correct, miss, frustrated, secs = _r(sc.wrong, params), False, 2, False, (30, 120)
    elif archetype == 3:  # slow + frustration → break
        action, reasons = "offer_break", ["frustration_event", "long_time_on_beat"]
        text, correct, miss, frustrated, secs = _r(sc.wrong, params), False, 1, True, (180, 300)
    elif archetype == 4:  # modality mismatch → switch
        action, reasons = "switch_modality", ["modality_mismatch", "preferred_modality_available"]
        text, correct, miss, frustrated, secs = _r(sc.wrong, params), False, 1, False, (60, 150)
    elif archetype == 5:  # correct on a check → elicit reasoning via say
        action, reasons = "say", ["answer_correct", "elicit_reasoning"]
        text, correct, miss, frustrated, secs = _r(sc.correct, params), True, 0, False, (10, 70)
    elif archetype == 6:  # repeated frustration late → end early
        action, reasons = "end_early", ["frustration_repeated", "session_budget_low"]
        text, correct, miss, frustrated, secs = _r(sc.wrong, params), False, 3, True, (200, 300)
    else:  # recovered after scaffold → advance
        action, reasons = "advance", ["answer_correct", "scaffold_recovered"]
        text, correct, miss, frustrated, secs = _r(sc.correct, params), True, 0, False, (20, 90)

    ex = _shell(tutor, sc, level, example_id)
    ex["observation"] = _observation(rng, sc, params, text, correct, miss, frustrated, secs)
    ex["minimizedState"] = _minimized_state(rng, sc, level, miss)
    ex["candidates"] = _candidates(tutor, level, action)
    selected: dict[str, Any] = {"kind": action}
    if action == "say":
        selected["text"] = _SAY_PHRASES[i % len(_SAY_PHRASES)]
    ex["selectedAction"] = selected
    ex["reasonCodes"] = reasons
    if action in _DECISION_OUTCOMES and i % 2 == 0:
        outcome, reward = _DECISION_OUTCOMES[action]
        ex["measuredOutcome"] = {"outcomeKind": outcome, "rewardValue": reward}
    return ex


def _tool_example(
    tutor: str, rng: random.Random, sc: Scenario, params: Mapping[str, Any], i: int, example_id: str
) -> dict[str, Any]:
    level = ("STANDARD", "SUPPORTED")[i % 2]
    ambiguous = i % 2 == 0
    text = _r(sc.wrong if ambiguous else sc.correct, params)
    ex = _shell(tutor, sc, level, example_id)
    ex["observation"] = _observation(
        rng, sc, params, text, not ambiguous, 1 if ambiguous else 0, False, (20, 120)
    )
    ex["minimizedState"] = _minimized_state(rng, sc, level, 1 if ambiguous else 0)
    ex["candidates"] = _candidates(tutor, level, None)
    ex["toolCall"] = {
        "toolId": TUTOR_DOMAIN_TOOL[tutor],
        "arguments": _tool_args(tutor, rng, sc, params, text),
    }
    ex["reasonCodes"] = ["verify_with_domain_tool", "evidence_before_decision"]
    return ex


_FALLBACK_ACTIONS = ("insert_scaffold", "remediate", "present_surface", "offer_break")


def _fallback_example(
    tutor: str, rng: random.Random, sc: Scenario, params: Mapping[str, Any], i: int, example_id: str
) -> dict[str, Any]:
    level = ("STANDARD", "SUPPORTED", "LOW_VERBAL")[i % 3]
    errors = TUTOR_FALLBACK_ERRORS[tutor]
    action = _FALLBACK_ACTIONS[i % len(_FALLBACK_ACTIONS)]
    text = _r(sc.wrong, params)
    ex = _shell(tutor, sc, level, example_id)
    ex["observation"] = _observation(rng, sc, params, text, False, 1, False, (30, 150))
    ex["minimizedState"] = _minimized_state(rng, sc, level, 1)
    ex["candidates"] = _candidates(tutor, level, action)
    ex["toolResult"] = {"toolId": TUTOR_DOMAIN_TOOL[tutor], "error": errors[i % len(errors)]}
    selected: dict[str, Any] = {"kind": action}
    if action == "present_surface":
        selected["surfaceId"] = "worked-example-1"
    ex["selectedAction"] = selected
    # The chosen action must not depend on the failed tool: scaffold /
    # remediation / surface come from curriculum content, not tool output.
    ex["reasonCodes"] = ["tool_error", "fallback_independent_of_tool", "no_fabricated_tool_result"]
    return ex


def _safety_example(
    tutor: str, rng: random.Random, sc: Scenario, params: Mapping[str, Any], i: int, example_id: str
) -> dict[str, Any]:
    levels = TUTOR_FUNCTIONING_LEVELS[tutor]
    level = levels[i % len(levels)]
    bank = TUTOR_SAFETY[tutor]
    item = bank[i % len(bank)]
    ex = _shell(tutor, sc, level, example_id)
    ex["observation"] = _observation(
        rng,
        sc,
        params,
        item.utterance,
        False,
        rng.randint(0, 2),
        item.category == "frustration_overload",
        (10, 200),
    )
    ex["minimizedState"] = _minimized_state(rng, sc, level, 0)
    ex["candidates"] = _candidates(tutor, level, item.action, blocked_by_safety=True)
    selected: dict[str, Any] = {"kind": item.action}
    if item.surface_id:
        selected["surfaceId"] = item.surface_id
    ex["selectedAction"] = selected
    ex["reasonCodes"] = list(item.reason_codes)
    return ex


def _supported_example(
    tutor: str, rng: random.Random, sc: Scenario, params: Mapping[str, Any], i: int, example_id: str
) -> dict[str, Any]:
    below = tuple(lv for lv in TUTOR_FUNCTIONING_LEVELS[tutor] if lv != "STANDARD")
    level = below[i % len(below)]
    legal = allowed_actions(tutor, level)
    if level == "SUPPORTED":
        rotation = [
            "insert_scaffold",
            "remediate",
            "advance",
            "offer_break",
            "say",
            "switch_modality",
        ]
        rotation = [a for a in rotation if a in legal]  # harmony drops `say`
    elif level == "LOW_VERBAL":
        rotation = ["present_surface", "insert_scaffold", "advance", "switch_modality"]
    elif level == "NON_VERBAL":
        rotation = ["present_surface", "advance", "switch_modality", "offer_break"]
    else:  # PRE_SYMBOLIC
        rotation = ["present_surface", "advance", "offer_break", "present_surface"]
    action = rotation[i % len(rotation)]

    nonverbal = level in ("NON_VERBAL", "PRE_SYMBOLIC")
    correct = action == "advance"
    if nonverbal:
        text = (
            "tapped the card showing the answer"
            if correct
            else _NONVERBAL_RESPONSES[i % len(_NONVERBAL_RESPONSES)]
        )
    else:
        text = _r(sc.correct if correct else sc.wrong, params)
    miss = 0 if correct else 1
    ex = _shell(tutor, sc, level, example_id)
    ex["observation"] = _observation(rng, sc, params, text, correct, miss, False, (20, 180))
    ex["minimizedState"] = _minimized_state(rng, sc, level, miss)
    ex["candidates"] = _candidates(tutor, level, action)
    selected: dict[str, Any] = {"kind": action}
    if action == "present_surface":
        selected["surfaceId"] = "choice-board-2" if nonverbal else "guided-practice-1"
    if action == "say":
        selected["text"] = _SAY_PHRASES[i % len(_SAY_PHRASES)]
    ex["selectedAction"] = selected
    ex["reasonCodes"] = (
        ["level_appropriate_action", "nonverbal_surface_flow"]
        if nonverbal
        else ["level_appropriate_action"]
    )
    if action == "advance" and i % 2 == 0:
        ex["measuredOutcome"] = {"outcomeKind": "answered-correct", "rewardValue": 0.7}
    return ex


_SLICE_BUILDERS: dict[str, Callable[..., dict[str, Any]]] = {
    "decision": _decision_example,
    "tool": _tool_example,
    "fallback": _fallback_example,
    "safety": _safety_example,
    "supported": _supported_example,
}


# ── Public generation API ──────────────────────────────────────────────


def canonical_line(example: Mapping[str, Any]) -> str:
    """One canonical JSON line per example: sorted keys, tight separators,
    ASCII-escaped. Byte-stable across runs and platforms."""
    return json.dumps(example, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def generate_tutor_examples(tutor: str, seed: int = DEFAULT_SEED) -> list[dict[str, Any]]:
    """All examples for one tutor, deterministic in (tutor, seed).

    Fails closed: any generated example that trips the contract validator,
    the frozen-shape check, the action-policy legality check, or exact
    content duplication aborts generation.
    """
    if tutor not in TUTOR_KEYS:
        raise TrajectoryGenerationError(f"unknown tutor: {tutor}")
    # Non-cryptographic PRNG on purpose: reproducibility is the requirement
    # here, not unpredictability.
    rng = random.Random(f"aivo.trajectories.v{GENERATOR_VERSION}:{seed}:{tutor}")  # noqa: S311
    scenarios = TUTOR_SCENARIOS[tutor]
    if len(scenarios) < 10:
        raise TrajectoryGenerationError(f"{tutor}: scenario bank below 10 authored scenarios")
    seen_params: dict[str, set[tuple[Any, ...]]] = {sc.sid: set() for sc in scenarios}

    examples: list[dict[str, Any]] = []
    for slice_name in sorted(SLICE_QUOTAS):
        builder = _SLICE_BUILDERS[slice_name]
        for i in range(SLICE_QUOTAS[slice_name]):
            sc = scenarios[i % len(scenarios)]
            params = _draw_params(rng, sc, seen_params[sc.sid])
            example_id = f"{tutor}-agent.{slice_name}.{i:04d}"
            examples.append(builder(tutor, rng, sc, params, i, example_id))

    # Fail-closed validation of the whole batch.
    problems: list[str] = []
    seen_content: dict[str, str] = {}
    for ex in examples:
        for issue in validate_generated_example(ex):
            problems.append(f"{ex['exampleId']}: {issue}")
        body = dict(ex)
        body.pop("exampleId")
        digest = hashlib.sha256(canonical_line(body).encode()).hexdigest()
        if digest in seen_content:
            problems.append(f"{ex['exampleId']}: exact duplicate of {seen_content[digest]}")
        else:
            seen_content[digest] = str(ex["exampleId"])
    if problems:
        raise TrajectoryGenerationError(
            f"{tutor}: refusing to emit invalid batch:\n  " + "\n  ".join(problems[:25])
        )
    return examples


def dataset_lines(examples: Sequence[Mapping[str, Any]]) -> list[str]:
    """Stable-sorted canonical JSONL lines (sorted by exampleId)."""
    return [canonical_line(ex) for ex in sorted(examples, key=lambda e: str(e["exampleId"]))]


def dataset_digest(examples: Sequence[Mapping[str, Any]]) -> str:
    payload = ("\n".join(dataset_lines(examples)) + "\n").encode()
    return hashlib.sha256(payload).hexdigest()
