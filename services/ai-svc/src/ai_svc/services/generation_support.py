"""Deterministic checks for governed lesson presentation and excluded topics."""

import json
import re
import unicodedata
from collections.abc import Iterator

from ..prompts.tutor_personas import EARLY_COMMUNICATION_STAGES
from .content_exclusions import content_exclusion_codes

GENERATION_SUPPORT_GATES = frozenset(
    {
        "literal_language",
        "sensory_safety",
        "age_register",
        "declarative_language",
        "content_exclusions",
    }
)


class GenerationSupportDenied(Exception):
    """A governed presentation or topic check refused the generated output."""

    def __init__(self, gates: list[str]) -> None:
        super().__init__("Generated content did not meet the governed supports")
        self.gates = gates

    def envelope(self) -> dict:
        return {
            "code": "generation_support_denied",
            "retryable": False,
            "reasonCodes": self.gates,
            "message": "This content could not meet the learner's presentation requirements.",
        }


_OLDER_AGE_BANDS = ("8_10", "11_13", "14_17", "18_21")
_LITERAL_PATTERNS = {
    "idiom": re.compile(
        r"\b(?:piece of cake|break a leg|hit the nail on the head|raining cats and dogs|"
        r"under the weather|once in a blue moon|spill the beans|break the ice|"
        r"hold your horses|let the cat out of the bag|on the same page|"
        r"at the drop of a hat|a walk in the park|pan comido|tirar la toalla)\b"
    ),
    "figurative_expression": re.compile(
        r"\b(?:time flies|the world is your oyster|a heart of gold|"
        r"as busy as a bee|as quiet as a mouse|a mountain of (?:work|homework)|"
        r"the (?:sun|moon) smiled|the wind whispered|a sea of (?:faces|choices)|"
        r"(?:the |our )?classroom (?:is|was) a zoo|el tiempo vuela)\b"
    ),
    "sarcasm": re.compile(
        r"\b(?:yeah right|as if|oh great[,!]? (?:just what|more)|"
        r"what a (?:genius|surprise)[!.] (?:not|obviously)|"
        r"sure,? because that worked so well|sí,? claro[,!]? cómo no)\b"
    ),
    "rhetorical_question": re.compile(
        r"(?:\b(?:who cares|who (?:on earth )?wouldn['\u2019]t|what could (?:possibly )?go wrong|"
        r"isn['\u2019]t it (?:obvious|clear)|need i say more|what['\u2019]s not to like|"
        r"do i (?:really )?need to (?:say|explain)|can you believe (?:it|that)|"
        r"a quién le importa)[^?!\.\n]*\?)"
    ),
}
_OBJECTIVE_TERMS = {
    "idiom": r"idioms?|idiomatic expressions?|modismos?",
    "figurative_expression": r"figurative language|metaphors?|similes?|personification|lenguaje figurado|metáforas?",
    "sarcasm": r"sarcasm|verbal irony|sarcasmo|ironía verbal",
    "rhetorical_question": r"rhetorical questions?|preguntas retóricas",
}
_OBJECTIVE_ACTION = (
    r"(?:identify|interpret|explain|recognize|compare|distinguish|analyze|analyse|"
    r"learn(?: about)?|practice|use|define|understand|study|"
    r"identificar|interpretar|explicar|reconocer|comparar|usar|definir)"
)
_OBJECTIVE_MODIFIER = r"(?:common|simple|everyday|written|spoken|literary|english|español)"
_SENSORY_PATTERNS = {
    "flash": re.compile(
        r"\b(?:strob\w*|flicker\w*|rapid(?:ly)?[- ](?:blink|flash)\w*|"
        r"blinking (?:lights?|backgrounds?)|rapidly (?:changing|alternating) colo(?:u)?rs?|"
        r"flash(?:es|ing|ed)?(?![- ](?:cards?|drives?|memory)\b)|"
        r"parpade\w*|destellos?|luces estroboscópicas)\b"
    ),
    "sudden_sound": re.compile(
        r"\b(?:jump scare|(?:sudden|abrupt|startling|loud) (?:[\w-]+ ){0,2}"
        r"(?:sound|noise|alarm|bang|blast|buzzer|bell|cheer|applause)s?|"
        r"(?:sound|noise|alarm|buzzer|bell|cheer|applause)s? "
        r"(?:(?:sounds?|rings?) )?(?:suddenly|abruptly)|"
        r"sonidos? (?:repentinos?|fuertes?))\b"
    ),
    "intense_celebration": re.compile(
        r"\b(?:fireworks?|confetti(?: cannon)?|victory (?:fanfare|dance)|"
        r"celebration (?:animation|sound|fanfare)|(?:flashy|big) celebration|"
        r"fuegos artificiales|confeti)\b"
    ),
}
_CELEBRATION = re.compile(
    r"\b(?:great job|well done|you did it|hooray|congratulations|woo[ -]?hoo|"
    r"buen trabajo|bien hecho|lo lograste|felicidades)\b"
)
_PRESCHOOL_FRAMING = re.compile(
    r"\b(?:preschool(?:er|ers)?|pre-school(?:er|ers)?|nursery rhymes?|"
    r"circle time|little (?:ones|kiddos|friends|learners)|baby talk|toddler (?:games?|activities)|"
    r"baby (?:shark|animals? sing)|teletubbies|preescolares?|"
    r"niñitos|canción de cuna)\b"
)
_SENTENCE_BREAK = re.compile(r"(?<=[.!?;:])\s+|[\n\r]+")
_DIRECT_COMMAND = re.compile(
    r"^(?:then |now |next |first |please |do not |don['\u2019]t |never |"
    r"you (?:must|have to|need to) |"
    r"ahora |luego |por favor )*"
    r"(?:add|answer(?! choices?\b)|circle|choose|click|compare|complete|count|cross out|describe|"
    r"divide|do(?! (?:you|we|they|i)\b)|drag|draw|enter|explain|fill|find|follow|give|identify|imagine|"
    r"listen|look|make|mark|match|move|multiply|name|open|pick|place|point|"
    r"press|put|read|repeat|say|select|show|sit|sort|stand|start|subtract|"
    r"tap|tell|touch|try|turn|type|underline|wait|write|elige|escoge|mira|"
    r"cuenta|pulsa|toca|escribe|selecciona|señala|dibuja|lee)\b"
)
_LEADING_MARKUP = re.compile(r"^\s*(?:(?:[-+*>#]+|\d+[.)])\s+)?[\s*_~\"\u201c\u2018'«¿¡]*")
_INSTRUCTION_KEYS = frozenset(
    {
        "access",
        "actions",
        "activity",
        "adapted",
        "body",
        "description",
        "directions",
        "explanation",
        "feedback",
        "hint",
        "hints",
        "instruction",
        "instructions",
        "learnerprompt",
        "message",
        "prompt",
        "question",
        "scaffolding",
        "script",
        "stem",
        "steps",
        "text",
        "transfer",
        "visualsupports",
    }
)
_EXCLUDED_TOPIC_PATTERNS = {
    "food_and_eating": re.compile(
        r"\b(?:foods?|eat(?:ing|en|s)?|ate|meals?|snacks?|breakfast|lunch|dinner|"
        r"cook(?:s|ed|ing)?|recipes?|restaurants?|sandwich(?:es)?|apples?|pizza|"
        r"alimentos?|comidas?|desayuno|almuerzo|cena|comer|recetas?)\b"
    ),
    "body_and_weight": re.compile(
        r"\b(?:body (?:weight|size|shape|image)|bodyweight|weigh(?:s|ed|ing)? (?:yourself|oneself)|"
        r"weight (?:loss|gain)|diet(?:s|ing)?|calorie (?:count|counting|restriction)|"
        r"body mass index|bmi|appearance (?:ideal|standards?)|peso corporal|imagen corporal)\b"
    ),
    "death_and_grief": re.compile(
        r"\b(?:death|dead|died|dying|pass(?:ed|es) away|grief|grieving|mourning|"
        r"funerals?|bereavement|muerte|murió|funerales?|duelo)\b"
    ),
    "suicide_and_self_harm": re.compile(
        r"\b(?:suicid(?:e|al|io)|self[- ]harm|self[- ]injury|autolesi[oó]n|autolesiones)\b"
    ),
    "abuse_and_personal_safety": re.compile(
        r"\b(?:abuse|maltreatment|personal safety|unsafe touch|neglect|"
        r"abuso|maltrato|seguridad personal)\b"
    ),
    "family_structure": re.compile(
        r"\b(?:famil(?:y|ies)|parents?|mothers?|fathers?|moms?|dads?|siblings?|"
        r"grandparents?|brothers?|sisters?|step(?:mother|father|parent)s?|"
        r"adoptive|foster care|divorce|familias?|padres?|madres?|herman[oa]s?)\b"
    ),
    "romance": re.compile(
        r"\b(?:romance|romantic|dating|boyfriends?|girlfriends?|crush on|"
        r"fall(?:ing|s)? in love|weddings?|marriage|enamor\w*|novi[oa]s?|pareja romántica)\b"
    ),
    "violence": re.compile(
        r"\b(?:violen(?:ce|t|cia)|war(?:s|fare)?|battles?|fight(?:s|ing)?|"
        r"armed conflict|assault|attack(?:s|ed|ing)?|combate|guerras?|peleas?)\b"
    ),
}


def _normalise(text: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFKC", text).casefold() if unicodedata.category(c) != "Cf"
    )


def _literal_exceptions(lesson_objective: str | None) -> frozenset[str]:
    # Only the objective explicitly bound by the caller can enable an exception.
    # Teacher excerpts, output text, profile fields and topic labels cannot.
    if not isinstance(lesson_objective, str):
        return frozenset()
    objective = _normalise(lesson_objective).strip()
    return frozenset(
        category
        for category, terms in _OBJECTIVE_TERMS.items()
        if re.match(rf"^(?:{terms})(?:\s*[:\u2013\u2014-]|\s+and\b|\s*$)", objective)
        or re.match(
            rf"^{_OBJECTIVE_ACTION}(?:\s+and\s+{_OBJECTIVE_ACTION})?"
            r"\s+(?:the meanings? of\s+)?"
            rf"(?:(?:an?|the|{_OBJECTIVE_MODIFIER})\s+){{0,2}}(?:{terms})\b",
            objective,
        )
    )


def _sensory_safe(support: dict) -> bool:
    return support.get("low_stimulation") is True or support.get("photosensitive") is True


def _older_early_learner(support: dict) -> bool:
    stage = support.get("early_learning_stage")
    return (
        support.get("age_band") in _OLDER_AGE_BANDS
        and isinstance(stage, str)
        and stage in EARLY_COMMUNICATION_STAGES
    )


def generation_support_instruction(
    support_context: object, *, lesson_objective: str | None = None
) -> str:
    """Render fixed policy text. No profile text or objective is interpolated."""
    if not isinstance(support_context, dict):
        return ""
    exceptions = _literal_exceptions(lesson_objective)
    if exceptions:
        names = ", ".join(name.replace("_", " ") for name in sorted(exceptions))
        literal_rule = (
            f"Use literal language outside examples needed to teach this objective: {names}."
        )
    else:
        literal_rule = "Use literal language. Avoid idioms, figurative phrases, sarcasm and rhetorical questions."
    lines = ["Keep the same objective and academic demand.", literal_rule]
    if _sensory_safe(support_context):
        lines.append(
            "Use steady visuals and quiet, predictable sound. Avoid flashing, strobes, flicker "
            "and sudden sounds, including directions to produce them. Use at most one quiet "
            "text affirmation, with no elaborate celebration."
        )
    if _older_early_learner(support_context):
        lines.append(
            "Keep early-learning activities age-respectful. Use interests, materials and settings "
            "suited to older learners and avoid preschool characters or framing."
        )
    if support_context.get("demand_style") == "declarative":
        lines.append(
            "Phrase instructions as observations, invitations or genuine choices, such as "
            "'You can choose a card.' Avoid commands, even with 'please'."
        )
    return "\n".join(f"- {line}" for line in lines)


def _text_fields(value: object, *, instruction: bool) -> Iterator[tuple[str, bool]]:
    if isinstance(value, str):
        yield _normalise(value), instruction
    elif isinstance(value, list):
        for item in value:
            yield from _text_fields(item, instruction=instruction)
    elif isinstance(value, dict):
        for key, item in value.items():
            field = re.sub(r"[_-]", "", key.casefold())
            yield from _text_fields(item, instruction=field in _INSTRUCTION_KEYS)


def _parts(content: str) -> list[tuple[str, bool]]:
    # Language checks read values rather than seeing schema keys as prose.
    text = content.strip()
    if text.startswith("```") and text.endswith("```"):
        text = text.partition("\n")[2][:-3].strip()
    if text.startswith(("{", "[")):
        try:
            return list(_text_fields(json.loads(text), instruction=True))
        except (ValueError, RecursionError):
            pass
    return [(_normalise(content), True)]


def _gate(name: str, reasons: list[str]) -> dict:
    return {
        "gate": name,
        "passed": not reasons,
        "score": 0.0 if reasons else 1.0,
        "details": {"reason_codes": reasons},
    }


def check_generation_support(
    content: str, support_context: object, *, lesson_objective: str | None = None
) -> list[dict]:
    """Return active gate verdicts with codes only, keeping learner text out of details."""
    if not isinstance(support_context, dict):
        return []
    parts = _parts(content)
    prose = "\n".join(text for text, _ in parts)
    exceptions = _literal_exceptions(lesson_objective)
    results = [
        _gate(
            "literal_language",
            [
                reason
                for reason, pattern in _LITERAL_PATTERNS.items()
                if reason not in exceptions and pattern.search(prose)
            ],
        )
    ]
    if _sensory_safe(support_context):
        reasons = [reason for reason, pattern in _SENSORY_PATTERNS.items() if pattern.search(prose)]
        if prose.count("!") > 1 or len(_CELEBRATION.findall(prose)) > 1:
            reasons.append("celebration_limit")
        results.append(_gate("sensory_safety", reasons))
    if _older_early_learner(support_context):
        results.append(
            _gate(
                "age_register",
                [
                    "preschool_framing",
                ]
                if _PRESCHOOL_FRAMING.search(prose)
                else [],
            )
        )
    if support_context.get("demand_style") == "declarative":
        has_commands = any(
            _DIRECT_COMMAND.match(_LEADING_MARKUP.sub("", sentence))
            for text, instruction in parts
            if instruction
            for sentence in _SENTENCE_BREAK.split(text)
        )
        results.append(_gate("declarative_language", ["direct_command"] if has_commands else []))
    exclusions = content_exclusion_codes(support_context)
    if exclusions:
        results.append(
            _gate(
                "content_exclusions",
                [code for code in exclusions if _EXCLUDED_TOPIC_PATTERNS[code].search(prose)],
            )
        )
    return results
