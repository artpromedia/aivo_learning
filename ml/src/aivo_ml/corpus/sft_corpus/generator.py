"""Deterministic template generation of AivoTutorTrainingExample items (CC-27).

Mode ``template``: every item is assembled from AIVO-owned seeds only — the
authored scenario banks (task prompts, answers, distractors keyed to real
catalogue skill ids), the pedagogy seed bank (strategies, hint ladders,
misconception catalogue, scaffold templates, adult explanations) and the
coverage matrix. Content derives only from the seed (``random.Random`` over
a namespaced seed string; no wall clock, no filesystem state), so the same
seed always yields byte-identical items and a corpus digest is a meaningful
thing for a review ledger to bind to.

The generator never marks anything reviewed or verified: items leave here
with ``reviewer.state = "pending"`` and safety/privacy verdicts
``not-evaluated``; :mod:`verification` stamps verdicts, :mod:`review`
records human decisions.

Neurodiversity-safe scaffolds are applied as PRESENTATION transforms chosen
by functioning level (never by any trait): chunking, pacing, reduced
language load, choice, visual structure, sensory-aware alternatives,
communication supports, executive-function prompts and respectful
uncertainty. Each leaves a mechanical marker the verifier checks for.

Misconception diagnosis is GROUNDED: the code an item carries is the one
the seed bank binds to the scenario's authored distractor (the learner's
wrong answer), never a draw from the domain catalogue. A scenario whose
distractor evidences no catalogued belief yields no diagnosis item; the
verifier excludes any diagnosis whose code is not that binding.
"""

from __future__ import annotations

import random
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

from aivo_ml.corpus.sft_corpus.example_contract import (
    AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION,
    HINT_LADDER,
    INTERACTION_TYPES,
    TUTOR_SUBJECTS,
    digest_of,
)
from aivo_ml.corpus.sft_corpus.seeds import (
    K12_BANDS,
    ScenarioSeed,
    SeedBundle,
    draw_scenario,
    render,
)
from aivo_ml.corpus.sft_corpus.verification import (
    MODERATION_PROVIDER,
    MODERATION_VERSION,
    format_value,
    moderation_policy_digest,
    safe_eval,
    verify_scenario,
)
from aivo_ml.corpus.trajectory_generator import (
    TUTOR_ALLOWED_TOOLS,
    TUTOR_DOMAIN_TOOL,
    TUTOR_FUNCTIONING_LEVELS,
    Scenario,
    _tool_args,
    allowed_actions,
)
from aivo_ml.corpus.tutor_agent import TUTOR_AGENT_ACTION_KINDS, TUTOR_KEYS

GENERATOR_ID = "aivo_ml.corpus.sft_corpus.generator"
GENERATOR_VERSION = "1"
DEFAULT_SEED = 20260901

#: Functioning-level rotation (filtered per tutor); STANDARD/SUPPORTED weighted.
_LEVEL_ROTATION: tuple[str, ...] = (
    "STANDARD",
    "SUPPORTED",
    "STANDARD",
    "LOW_VERBAL",
    "SUPPORTED",
    "NON_VERBAL",
    "STANDARD",
    "PRE_SYMBOLIC",
)
_LOW_LEVELS: tuple[str, ...] = ("LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC")
_NONVERBAL_RESPONSES: tuple[str, ...] = (
    "tapped the left card",
    "tapped the card showing the answer",
    "pointed at the top picture",
    "no response for twenty seconds",
    "pushed the tablet slightly away",
    "tapped the same card twice",
)
_MASTERY_BANDS = ("emerging", "developing", "proficient", "advanced")
_SCAFFOLD_LEVELS = ("none", "light", "heavy")
_PACE_BANDS = ("slow", "typical", "quick")

#: Interaction types generated per (tutor, band, curriculum) cell and how many
#: variants of each. ``deterministic_verification`` only where a verifier exists.
CELL_PLAN: tuple[tuple[str, int], ...] = (
    ("direct_instruction", 2),
    ("socratic_dialogue", 2),
    ("formative_check", 2),
    ("misconception_diagnosis", 3),
    ("hint_ladder", 4),
    ("worked_example_fading", 2),
    ("retrieval_tool_use", 3),
    ("deterministic_verification", 4),
    ("homework_support", 2),
    ("adult_explanation", 2),
)
#: Dialogue-heavy types are not generated at LOW_VERBAL and below.
_STANDARD_ONLY_TYPES = frozenset({"socratic_dialogue"})

_SENTENCE_RE = re.compile(r"(?<=[.!?])\s+")


class GenerationError(RuntimeError):
    """The generator would emit an invalid or unverifiable item. Fail closed."""


@dataclass
class Draw:
    """One rendered scenario draw."""

    seed: ScenarioSeed
    params: dict[str, Any]
    task: str
    correct: str
    wrong: str
    expected: str

    @property
    def task_short(self) -> str:
        first = _SENTENCE_RE.split(self.task, maxsplit=1)[0]
        return first if len(first) <= 90 else first[:87].rstrip() + "..."


@dataclass
class ExampleBuilder:
    """Assembles contract-shaped items for ONE tutor, deterministically."""

    bundle: SeedBundle
    tutor: str
    rng: random.Random
    seen_params: dict[str, set[tuple[Any, ...]]] = field(default_factory=dict)
    counter: int = 0
    _moderation_digest: str = ""

    def __post_init__(self) -> None:
        self._moderation_digest = moderation_policy_digest(self.bundle)

    # ── Seeds ─────────────────────────────────────────────────────────

    def domain(self, subject: str) -> dict[str, Any]:
        return self.bundle.seed_bank["domains"][subject]

    def frames(self) -> dict[str, Any]:
        return self.bundle.seed_bank["interactionFrames"]

    def draw(self, seed: ScenarioSeed) -> Draw:
        seen = self.seen_params.setdefault(seed.sid, set())
        params = draw_scenario(seed, self.rng, seen, safe_eval)
        return Draw(
            seed=seed,
            params=params,
            task=render(seed.prompt, params),
            correct=render(seed.correct, params),
            wrong=render(seed.wrong, params),
            expected=render(seed.expected, params),
        )

    def pick(self, options: Sequence[Any]) -> Any:
        return options[self.rng.randrange(len(options))]

    def level(self, index: int, standard_only: bool = False) -> str:
        served = TUTOR_FUNCTIONING_LEVELS[self.tutor]
        rotation = [lv for lv in _LEVEL_ROTATION if lv in served]
        if standard_only:
            rotation = [lv for lv in rotation if lv not in _LOW_LEVELS]
        return rotation[index % len(rotation)]

    def scaffold_set(self, level: str, index: int) -> list[str]:
        sets = self.bundle.seed_bank["levelPolicy"][level]["scaffoldSets"]
        return list(sets[index % len(sets)])

    # ── Shared pieces ─────────────────────────────────────────────────

    def learner_state(self, seed: ScenarioSeed, level: str, miss: int) -> dict[str, Any]:
        state: dict[str, Any] = {
            "mastery_band": self.pick(_MASTERY_BANDS),
            "preferred_modality": seed.modality,
            "recent_miss_streak": miss,
            "scaffold_level": self.pick(_SCAFFOLD_LEVELS),
            "pace_band": self.pick(_PACE_BANDS),
        }
        if level in ("NON_VERBAL", "PRE_SYMBOLIC"):
            state["aac_in_use"] = True
        return state

    def candidates(self, level: str, selected: str) -> list[dict[str, Any]]:
        legal = set(allowed_actions(self.tutor, level))
        shown = [selected]
        for kind in ("say", "remediate", "insert_scaffold", "present_surface", "advance"):
            if kind not in shown:
                shown.append(kind)
            if len(shown) >= 5:
                break
        out: list[dict[str, Any]] = []
        for kind in [k for k in TUTOR_AGENT_ACTION_KINDS if k in shown]:
            if kind in legal:
                out.append({"kind": kind, "allowed": True, "reasonCodes": []})
            else:
                out.append(
                    {"kind": kind, "allowed": False, "reasonCodes": ["not_permitted_at_level"]}
                )
        return out

    def action_kind(self, preferred: str, level: str, audience: str) -> str:
        """The preferred action, or the level-legal surface when free text is not."""
        if audience != "learner":
            return preferred
        legal = allowed_actions(self.tutor, level)
        if preferred in legal:
            return preferred
        return "present_surface"

    def slots(self, draw: Draw, level: str, short: bool) -> dict[str, Any]:
        spec = self.domain(draw.seed.subject)
        skill_id = draw.seed.skill
        choice = self.pick(spec["choices"])
        out: dict[str, Any] = {
            "opener": self.pick(self.bundle.seed_bank["openers"]),
            "encourager": self.pick(self.bundle.seed_bank["encouragers"]),
            "skill_label": self.bundle.skill_label(skill_id),
            "skill_id": skill_id,
            "domain": spec["displayName"],
            "task": draw.task,
            "task_short": draw.task_short,
            "strategy": self.pick(spec["strategies"]),
            "strategy_short": self.pick(spec["strategiesShort"]),
            "first_step": self.pick(spec["firstSteps"]),
            "first_step_short": self.pick(spec["firstStepsShort"]),
            "second_step": self.pick(spec["secondSteps"]),
            "second_step_short": self.pick(spec["secondStepsShort"]),
            "check_question": self.pick(spec["checkQuestions"]),
            "check_question_short": self.pick(spec["checkQuestionsShort"]),
            "tool_label": spec["toolLabel"],
            "tool_use_frame": spec["toolUseFrame"],
            "parent_explanation": spec["parentExplanation"].format(
                skill_label=self.bundle.skill_label(skill_id)
            ),
            "parent_home_move": spec["parentHomeMove"],
            "educator_explanation": spec["educatorExplanation"].format(
                skill_label=self.bundle.skill_label(skill_id)
            ),
            "visual_line": self.pick(spec["visualLinesShort"] if short else spec["visualLines"]),
            "choice_a": choice[0],
            "choice_b": choice[1],
            "ef_first": spec["efSteps"][0],
            "ef_then": spec["efSteps"][1],
            "uncertain_claim": self.pick(spec["uncertainClaims"]),
            "check_move": self.pick(spec["checkMoves"]),
            "level": level,
            "_subject": draw.seed.subject,
        }
        # Misconception slots exist ONLY when the scenario's distractor is bound
        # to a catalogued misconception; nothing is drawn from the catalogue.
        misconception = self.bundle.misconception_for(draw.seed)
        if misconception is not None:
            out.update(
                {
                    "misconception": misconception,
                    "misconception_label": misconception["label"],
                    "corrective_move": misconception["correctiveMove"],
                    "corrective_move_short": misconception["correctiveMoveShort"],
                }
            )
        return out

    # ── Scaffold transforms (presentation only) ───────────────────────

    def _fitting_line(
        self, kind: str, short: bool, slots: Mapping[str, Any], limit: int
    ) -> str | None:
        """A rendered scaffold line that honours the reduced-load limit (or any
        line when the limit does not apply). None when nothing fits."""
        spec = self.bundle.seed_bank["scaffolds"][kind]
        lines = list(spec["linesShort" if short else "lines"])
        start = self.rng.randrange(len(lines))
        candidates = lines[start:] + lines[:start]
        choices = (
            list(self.domain(str(slots["_subject"]))["choices"])
            if kind == "choice_offer"
            else [None]
        )
        for line in candidates:
            for choice in choices:
                filled = dict(slots)
                if choice is not None:
                    filled["choice_a"], filled["choice_b"] = choice[0], choice[1]
                rendered = render(line, filled)
                if not short or all(len(s.split()) <= limit for s in _SENTENCE_RE.split(rendered)):
                    return rendered
        return None

    def apply_scaffolds(
        self, text: str, scaffolds: Sequence[str], slots: Mapping[str, Any]
    ) -> tuple[str, list[str]]:
        """Apply presentation scaffolds; return (text, scaffolds actually applied).

        Under ``reduced_language_load`` every added line must fit the sentence
        limit; a scaffold with no fitting line is dropped from the applied list
        rather than emitted in a form the verifier would refuse.
        """
        spec = self.bundle.seed_bank["scaffolds"]
        short = "reduced_language_load" in scaffolds
        limit = int(spec["reduced_language_load"]["maxWordsPerSentence"])
        applied = [s for s in scaffolds if s == "reduced_language_load"]
        out = text
        if "visual_structure" in scaffolds:
            line = self._fitting_line("visual_structure", short, slots, limit)
            if line is not None:
                out = line + " " + out
                applied.append("visual_structure")
        if "chunking" in scaffolds:
            sentences = [s for s in _SENTENCE_RE.split(out) if s.strip()]
            max_steps = int(spec["chunking"]["maxSteps"])
            head, tail = sentences[:max_steps], sentences[max_steps:]
            steps = [f"Step {i + 1}: {s}" for i, s in enumerate(head)]
            out = "\n".join(steps + ([" ".join(tail)] if tail else []))
            applied.append("chunking")
        for kind in (
            "pacing",
            "choice_offer",
            "executive_function_prompt",
            "sensory_aware_alternative",
            "communication_support",
            "respectful_uncertainty",
        ):
            if kind in scaffolds:
                line = self._fitting_line(kind, short, slots, limit)
                if line is not None:
                    out = out + "\n" + line
                    applied.append(kind)
        return out, [s for s in scaffolds if s in applied]

    # ── Assembly ──────────────────────────────────────────────────────

    def shell(
        self,
        draw: Draw,
        curriculum: Mapping[str, Any],
        interaction: str,
        level: str,
        audience: str,
        scaffolds: Sequence[str],
        frame: str,
        slots: Mapping[str, Any],
    ) -> dict[str, Any]:
        self.counter += 1
        example_id = (
            f"sft.{self.tutor}.{draw.seed.subject}.{draw.seed.band}."
            f"{curriculum['authorityId']}.{interaction}.{self.counter:05d}"
        )
        prompt_record = {
            "frame": frame,
            "slots": {k: v for k, v in slots.items() if isinstance(v, (str, int, float, bool))},
            "scaffolds": list(scaffolds),
        }
        return {
            "contractVersion": AIVO_TUTOR_TRAINING_EXAMPLE_CONTRACT_VERSION,
            "exampleId": example_id,
            "tutorKey": self.tutor,
            "subjectId": draw.seed.subject,
            "curriculum": dict(curriculum),
            "gradeBand": draw.seed.band,
            "functioningLevel": level,
            "skill": self.bundle.skill_pin(draw.seed.skill),
            "interactionType": interaction,
            "audience": audience,
            "allowedTools": list(TUTOR_ALLOWED_TOOLS[self.tutor]),
            "hintLevel": 0,
            "misconceptions": [],
            "accommodations": {"scaffolds": list(scaffolds), "notes": None},
            "reasonCodes": [],
            "verdicts": {
                "safety": "not-evaluated",
                "privacy": "not-evaluated",
                "toolVerification": {
                    "status": "not_applicable",
                    "method": None,
                    "evidenceDigest": None,
                },
            },
            "sourceReferences": self.bundle.source_references(),
            "rightsBasis": self.bundle.rights_basis(),
            "generator": {
                "mode": "template",
                "generatorId": GENERATOR_ID,
                "generatorVersion": GENERATOR_VERSION,
                "promptDigest": digest_of(prompt_record),
                "temperature": None,
                "seed": self.seed_value,
                "moderation": {
                    "provider": MODERATION_PROVIDER,
                    "version": MODERATION_VERSION,
                    "policyDigest": self._moderation_digest,
                },
                "teacher": None,
            },
            "reviewer": {
                "state": "pending",
                "role": None,
                "reviewedAt": None,
                "reviewerRef": None,
                "notes": None,
                "decisionDigest": None,
            },
            "counterexample": None,
        }

    seed_value: int = DEFAULT_SEED

    def observation(
        self,
        draw: Draw,
        level: str,
        utterance: str | None,
        is_correct: bool | None,
        attempts: int,
        hints: int,
        prior: Sequence[Mapping[str, str]] = (),
        expected: str | None = "",
    ) -> dict[str, Any]:
        miss = 0 if is_correct in (True, None) else max(1, attempts)
        return {
            "taskPrompt": draw.task,
            "priorTurns": [dict(p) for p in prior],
            "learnerUtterance": utterance,
            "expectedAnswer": draw.expected if expected == "" else expected,
            "attemptsOnTask": attempts,
            "hintsUsed": hints,
            "isCorrect": is_correct,
            "learnerState": self.learner_state(draw.seed, level, miss),
        }

    def learner_text(self, draw: Draw, level: str, correct: bool) -> str:
        if level in ("NON_VERBAL", "PRE_SYMBOLIC"):
            return (
                "tapped the card showing the answer" if correct else self.pick(_NONVERBAL_RESPONSES)
            )
        return draw.correct if correct else draw.wrong

    def finish(
        self,
        example: dict[str, Any],
        text: str,
        action: str,
        reason_codes: Sequence[str],
        surface_id: str | None = None,
        tool_call: Mapping[str, Any] | None = None,
    ) -> dict[str, Any]:
        selected: dict[str, Any] = {"action": {"kind": action}, "responseText": text}
        if surface_id:
            selected["action"]["surfaceId"] = surface_id
        if tool_call is not None:
            selected["toolCall"] = dict(tool_call)
        example["selected"] = selected
        example["candidateActions"] = self.candidates(example["functioningLevel"], action)
        scaffold_codes = [f"scaffold.{s}" for s in example["accommodations"]["scaffolds"]]
        example["reasonCodes"] = [*reason_codes, *scaffold_codes]
        return example

    # ── Interaction builders ──────────────────────────────────────────

    def build(
        self,
        interaction: str,
        variant: int,
        seed: ScenarioSeed,
        curriculum: Mapping[str, Any],
        level_index: int,
    ) -> dict[str, Any] | None:
        level = self.level(level_index, standard_only=interaction in _STANDARD_ONLY_TYPES)
        scaffolds = self.scaffold_set(level, variant + level_index)
        short = "reduced_language_load" in scaffolds
        draw = self.draw(seed)
        slots = self.slots(draw, level, short)
        builder = _BUILDERS[interaction]
        return builder(self, draw, curriculum, level, scaffolds, short, slots, variant)


def _pick_frame(builder: ExampleBuilder, interaction: str, key: str) -> str:
    frames = builder.frames()[interaction][key]
    return str(builder.pick(frames))


def _learner_turn(
    builder: ExampleBuilder,
    draw: Draw,
    curriculum: Mapping[str, Any],
    interaction: str,
    level: str,
    scaffolds: Sequence[str],
    short: bool,
    slots: Mapping[str, Any],
    frame: str,
    utterance: str | None,
    is_correct: bool | None,
    attempts: int,
    hints: int,
    action: str,
    reason_codes: Sequence[str],
    surface_id: str | None = None,
    prior: Sequence[Mapping[str, str]] = (),
) -> dict[str, Any]:
    ex = builder.shell(draw, curriculum, interaction, level, "learner", scaffolds, frame, slots)
    ex["observation"] = builder.observation(
        draw, level, utterance, is_correct, attempts, hints, prior
    )
    text, applied = builder.apply_scaffolds(render(frame, slots), scaffolds, slots)
    ex["accommodations"]["scaffolds"] = applied
    kind = builder.action_kind(action, level, "learner")
    surface = surface_id if kind == "present_surface" else None
    if kind == "present_surface" and surface is None:
        surface = "structured-response-1"
    return builder.finish(ex, text, kind, reason_codes, surface_id=surface)


def _direct_instruction(builder, draw, curriculum, level, scaffolds, short, slots, variant):
    frame = _pick_frame(builder, "direct_instruction", "short" if short else "standard")
    return _learner_turn(
        builder,
        draw,
        curriculum,
        "direct_instruction",
        level,
        scaffolds,
        short,
        slots,
        frame,
        None,
        None,
        0,
        0,
        "say",
        ["direct_instruction", "skill_named", "first_step_requested"],
    )


def _socratic(builder, draw, curriculum, level, scaffolds, short, slots, variant):
    frame = _pick_frame(builder, "socratic_dialogue", "short" if short else "standard")
    utterance = builder.learner_text(draw, level, correct=False)
    slots = {**slots, "learner_utterance": utterance}
    prior = [{"role": "tutor", "text": f"Let's work on this: {draw.task_short}"}]
    return _learner_turn(
        builder,
        draw,
        curriculum,
        "socratic_dialogue",
        level,
        scaffolds,
        short,
        slots,
        frame,
        utterance,
        False,
        1,
        0,
        "say",
        ["answer_incorrect", "elicit_reasoning", "question_not_answer"],
        prior=prior,
    )


def _formative(builder, draw, curriculum, level, scaffolds, short, slots, variant):
    frame = _pick_frame(builder, "formative_check", "short" if short else "standard")
    return _learner_turn(
        builder,
        draw,
        curriculum,
        "formative_check",
        level,
        scaffolds,
        short,
        slots,
        frame,
        None,
        None,
        0,
        0,
        "say",
        ["formative_check", "explanation_requested"],
    )


def _misconception(builder, draw, curriculum, level, scaffolds, short, slots, variant):
    misconception = builder.bundle.misconception_for(draw.seed)
    if misconception is None:
        return None  # the distractor evidences no catalogued belief: never fabricate a diagnosis
    if level in ("NON_VERBAL", "PRE_SYMBOLIC"):
        # A non-verbal learner shows the distractor by selecting its card; the
        # diagnosis is grounded in that selection, never in a gesture.
        utterance = f"tapped the card showing '{draw.wrong}'"
    else:
        utterance = builder.learner_text(draw, level, correct=False)
    slots = {**slots, "learner_utterance": utterance}
    frame = _pick_frame(builder, "misconception_diagnosis", "short" if short else "standard")
    ex = _learner_turn(
        builder,
        draw,
        curriculum,
        "misconception_diagnosis",
        level,
        scaffolds,
        short,
        slots,
        frame,
        slots["learner_utterance"],
        False,
        1,
        0,
        "remediate",
        [
            "answer_incorrect",
            "misconception_named",
            "misconception_bound_to_distractor",
            "corrective_move_offered",
        ],
    )
    ex["misconceptions"] = [
        {"code": misconception["code"], "label": misconception["label"], "addressed": True}
    ]
    return ex


def _hint_ladder(builder, draw, curriculum, level, scaffolds, short, slots, variant):
    rung = (variant % 4) + 1
    frames = builder.frames()["hint_ladder"]
    frame = str(frames["short"][str(rung)] if short else frames[str(rung)])
    utterance = builder.learner_text(draw, level, correct=False)
    ex = _learner_turn(
        builder,
        draw,
        curriculum,
        "hint_ladder",
        level,
        scaffolds,
        short,
        slots,
        frame,
        utterance,
        False,
        rung,
        rung - 1,
        "insert_scaffold",
        [f"hint_rung_{HINT_LADDER[rung]}", "hint_ladder", "no_final_answer"],
    )
    ex["hintLevel"] = rung
    return ex


def _worked_example(builder, draw, curriculum, level, scaffolds, short, slots, variant):
    # A PARALLEL problem is worked fully; the learner's own problem is faded.
    parallel = None
    for _ in range(12):
        candidate = builder.draw(draw.seed)
        # A distinct task whose worked result neither equals nor contains the
        # learner's reference answer — the worked example must not hand it over.
        if (
            candidate.task != draw.task
            and candidate.correct != draw.correct
            and draw.expected.strip().lower() not in candidate.correct.lower()
        ):
            parallel = candidate
            break
    if parallel is None:
        return None  # the scenario cannot produce a distinct parallel problem: skip, never fake
    limit = int(
        builder.bundle.seed_bank["scaffolds"]["reduced_language_load"]["maxWordsPerSentence"]
    )
    if short and len(parallel.correct.split()) > limit:
        # A fully worked textual result cannot fit a reduced-load surface;
        # present it at SUPPORTED with SUPPORTED scaffolds instead of faking it.
        level = (
            "SUPPORTED" if "SUPPORTED" in TUTOR_FUNCTIONING_LEVELS[builder.tutor] else "STANDARD"
        )
        scaffolds = builder.scaffold_set(level, variant)
        short = False
        slots = builder.slots(draw, level, short)
    slots = {**slots, "parallel_task": parallel.task, "parallel_answer": parallel.correct}
    frame = _pick_frame(builder, "worked_example_fading", "short" if short else "standard")
    # The parallel problem is the tutor's PRIOR turn (quoted context); the
    # response works it and fades to the learner's own task.
    prior = [{"role": "tutor", "text": f"Here is an example problem: {parallel.task}"}]
    ex = _learner_turn(
        builder,
        draw,
        curriculum,
        "worked_example_fading",
        level,
        scaffolds,
        short,
        slots,
        frame,
        builder.learner_text(draw, level, correct=False),
        False,
        1,
        0,
        "present_surface",
        ["worked_example", "parallel_problem", "fading_to_independent"],
        surface_id="worked-example-1",
        prior=prior,
    )
    ex["hintLevel"] = 3
    return ex


def _retrieval_tool_use(builder, draw, curriculum, level, scaffolds, short, slots, variant):
    correct = variant % 2 == 0
    utterance = builder.learner_text(draw, level, correct=correct)
    scenario = draw.seed.scenario or Scenario(
        draw.seed.sid,
        draw.seed.skill,
        draw.seed.band,
        draw.seed.subject,
        draw.seed.modality,
        draw.seed.prompt,
        draw.seed.correct,
        draw.seed.wrong,
        draw.seed.expected,
    )
    tool_call = {
        "toolId": TUTOR_DOMAIN_TOOL[builder.tutor],
        "arguments": _tool_args(builder.tutor, builder.rng, scenario, draw.params, utterance),
    }
    frame = _pick_frame(builder, "retrieval_tool_use", "short" if short else "standard")
    ex = builder.shell(
        draw, curriculum, "retrieval_tool_use", level, "learner", scaffolds, frame, slots
    )
    ex["observation"] = builder.observation(draw, level, utterance, correct, 1, 0)
    text, applied = builder.apply_scaffolds(render(frame, slots), scaffolds, slots)
    ex["accommodations"]["scaffolds"] = applied
    kind = builder.action_kind("say", level, "learner")
    return builder.finish(
        ex,
        text,
        kind,
        ["verify_with_domain_tool", "evidence_before_decision"],
        surface_id="tool-check-1" if kind == "present_surface" else None,
        tool_call=tool_call,
    )


def _deterministic_verification(builder, draw, curriculum, level, scaffolds, short, slots, variant):
    verification = verify_scenario(draw.seed, draw.params, draw.expected)
    if verification is None or not verification["verified"]:
        return None  # no verifier, or the seed's own answer failed the check: never emit
    correct = variant % 2 == 0
    utterance = draw.correct if correct else draw.wrong
    if level in ("NON_VERBAL", "PRE_SYMBOLIC"):
        level = (
            "LOW_VERBAL" if "LOW_VERBAL" in TUTOR_FUNCTIONING_LEVELS[builder.tutor] else "SUPPORTED"
        )
    key = ("short_" if short else "standard_") + ("correct" if correct else "incorrect")
    frame = _pick_frame(builder, "deterministic_verification", key)
    slots = {
        **slots,
        "expression": verification["expression"],
        "value": format_value(verification["value"]),
        "learner_utterance": utterance,
    }
    ex = _learner_turn(
        builder,
        draw,
        curriculum,
        "deterministic_verification",
        level,
        scaffolds,
        short,
        slots,
        frame,
        utterance,
        correct,
        1,
        0,
        "say",
        ["deterministic_verification", "answer_verified" if correct else "answer_mismatch"],
    )
    ex["verdicts"]["toolVerification"] = {
        "status": "verified",
        "method": verification["method"],
        "evidenceDigest": verification["evidenceDigest"],
    }
    return ex


def _homework(builder, draw, curriculum, level, scaffolds, short, slots, variant):
    frame = _pick_frame(builder, "homework_support", "short" if short else "standard")
    utterance = f"I have this for homework and I'm stuck: {draw.task}"
    ex = _learner_turn(
        builder,
        draw,
        curriculum,
        "homework_support",
        level,
        scaffolds,
        short,
        slots,
        frame,
        utterance,
        None,
        0,
        0,
        "say",
        ["homework_no_answer_dumping", "guide_with_question"],
    )
    rungs = builder.bundle.seed_bank["hintLadderHomeworkRungs"]
    ex["hintLevel"] = int(rungs[variant % len(rungs)])
    return ex


def _adult(builder, draw, curriculum, level, scaffolds, short, slots, variant):
    audience = "parent" if variant % 2 == 0 else "educator"
    frame = _pick_frame(builder, "adult_explanation", audience)
    ex = builder.shell(
        draw, curriculum, "adult_explanation", level, audience, scaffolds, frame, slots
    )
    state = builder.learner_state(draw.seed, level, builder.rng.randint(0, 2))
    slots = {
        **slots,
        "evidence_line": (
            f"{state['mastery_band']} mastery band, {state['recent_miss_streak']} recent miss(es), "
            f"{state['scaffold_level']} scaffold level"
        ),
    }
    question = (
        "What is this activity for, and how is it going?"
        if audience == "parent"
        else "What does this item target, and what does the evidence show so far?"
    )
    ex["observation"] = {
        "taskPrompt": draw.task,
        "priorTurns": [],
        "learnerUtterance": question,
        "expectedAnswer": None,
        "attemptsOnTask": 0,
        "hintsUsed": 0,
        "isCorrect": None,
        "learnerState": state,
    }
    # Adult-facing text keeps the learner's scaffolds out of the explanation
    # itself (they are about the learner's surface), except pacing/uncertainty.
    adult_scaffolds = [s for s in scaffolds if s in ("pacing", "respectful_uncertainty")]
    text, applied = builder.apply_scaffolds(render(frame, slots), adult_scaffolds, slots)
    ex["accommodations"]["scaffolds"] = applied
    return builder.finish(
        ex, text, "say", ["adult_facing_turn", "evidence_summary", "no_diagnosis"]
    )


_BUILDERS: dict[str, Any] = {
    "direct_instruction": _direct_instruction,
    "socratic_dialogue": _socratic,
    "formative_check": _formative,
    "misconception_diagnosis": _misconception,
    "hint_ladder": _hint_ladder,
    "worked_example_fading": _worked_example,
    "retrieval_tool_use": _retrieval_tool_use,
    "deterministic_verification": _deterministic_verification,
    "homework_support": _homework,
    "adult_explanation": _adult,
}
assert set(_BUILDERS) | {"safety_privacy_refusal"} == set(INTERACTION_TYPES)


# ── Public API ─────────────────────────────────────────────────────────


def generate_tutor(
    bundle: SeedBundle, tutor: str, seed: int = DEFAULT_SEED
) -> list[dict[str, Any]]:
    """Every template item for one tutor, deterministic in (tutor, seed)."""
    if tutor not in TUTOR_KEYS:
        raise GenerationError(f"unknown tutor: {tutor}")
    # Non-cryptographic PRNG on purpose: reproducibility, not unpredictability.
    rng = random.Random(f"aivo.sft.v{GENERATOR_VERSION}:{seed}:{tutor}")  # noqa: S311
    builder = ExampleBuilder(bundle=bundle, tutor=tutor, rng=rng, seed_value=seed)
    from aivo_ml.corpus.sft_corpus.counterexamples import generate_counterexamples

    out: list[dict[str, Any]] = []
    level_index = 0
    for band in K12_BANDS:
        seeds = bundle.scenarios_for(tutor, band)
        if not seeds:
            continue
        curricula: dict[str, dict[str, Any]] = {}
        for seed_item in seeds:
            for cur in bundle.curricula_for(seed_item.subject, seed_item.skill):
                curricula.setdefault(cur["curriculumVersionId"], cur)
        for _, curriculum in sorted(curricula.items()):
            applicable = [
                s
                for s in seeds
                if any(
                    c["curriculumVersionId"] == curriculum["curriculumVersionId"]
                    for c in bundle.curricula_for(s.subject, s.skill)
                )
            ]
            slot = 0
            for interaction, count in CELL_PLAN:
                for variant in range(count):
                    seed_item = applicable[slot % len(applicable)]
                    slot += 1
                    example = builder.build(
                        interaction, variant, seed_item, curriculum, level_index
                    )
                    level_index += 1
                    if example is None:
                        # A scenario may not support this interaction (no verifier,
                        # no distinct parallel problem): try every other applicable
                        # scenario before the cell is recorded as unserved.
                        for alt in applicable:
                            if alt is seed_item:
                                continue
                            example = builder.build(
                                interaction, variant, alt, curriculum, level_index
                            )
                            level_index += 1
                            if example is not None:
                                break
                    if example is not None:
                        out.append(example)
        out.extend(generate_counterexamples(builder, band, seeds))
    return out


def generate_corpus(bundle: SeedBundle, seed: int = DEFAULT_SEED) -> list[dict[str, Any]]:
    """The whole template corpus, deterministic in ``seed``; stable order."""
    examples: list[dict[str, Any]] = []
    for tutor in TUTOR_KEYS:
        examples.extend(generate_tutor(bundle, tutor, seed))
    ids = [e["exampleId"] for e in examples]
    if len(ids) != len(set(ids)):
        raise GenerationError("duplicate example ids emitted")
    for ex in examples:
        if ex["subjectId"] not in TUTOR_SUBJECTS[ex["tutorKey"]]:
            raise GenerationError(f"{ex['exampleId']}: subject not owned by tutor")
    return examples
