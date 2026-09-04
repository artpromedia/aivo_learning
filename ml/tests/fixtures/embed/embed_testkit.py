"""Shared SYNTHETIC curriculum fixture for the CC-31 ``aivo-embed`` tests.

Everything here is invented: three fictional authorities (``auth-A`` in
English with a current and a superseded edition, ``auth-B`` in Spanish,
``auth-C`` in French — the HELD-OUT authority whose concepts appear
nowhere else), concept labels and objective sentences written for this
fixture, skill / objective / explanation nodes, reviewed and candidate
crosswalks, and near-duplicate distractors. The pair release goes
through CC-28's REAL release machinery (``release_family`` with the
fixture keyring and the CC-28 fixture cards), so the loaders under test
read exactly what a production release would look like.

No real standard text, no learner data, no private holdout, no weights.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

FIX = Path(__file__).resolve().parent
sys.path.insert(0, str(FIX.parent / "release"))

from release_testkit import (  # noqa: E402
    ACQUISITION_DIGEST,
    EXTRACTION_DIGEST,
    KEY_ENV,
    KEYRING,
    NOW,
    RELEASER,
    decided_fixture_ledger,
    fixture_request,
    manifest_for,
    rights_for,
)

from aivo_ml.corpus.release_families import (  # noqa: E402
    RELEASE_FAMILIES,
    FamilyReleaseRequest,
    LocalReleaseObjectStore,
    ReleaseApproval,
    digest_of,
    release_family,
)
from aivo_ml.corpus.rights import RightsLedger  # noqa: E402
from aivo_ml.corpus.source_cards import SourceCardLedger, card_digest  # noqa: E402
from aivo_ml.embed.evaluate import EvalQuery, IndexEntry, released_index_entries  # noqa: E402
from aivo_ml.embed.pairs import (  # noqa: E402
    CurriculumNode,
    EmbedPair,
    PairSet,
    ReleaseBinding,
    build_positive_pairs,
    load_released_pairs,
    load_released_reference_nodes,
)

__all__ = [
    "KEYRING",
    "KEY_ENV",
    "NOW",
    "approve_release",
    "canaries",
    "eval_queries",
    "fixture_crosswalks",
    "fixture_ledger",
    "fixture_nodes",
    "fixture_pairs",
    "index_material",
    "records_for_pairs",
    "release_distractor_reference",
    "release_embed_pairs",
    "release_reference_graph",
    "released_pair_set",
    "write_nodes_file",
]

LEGAL, EDU = "u-legal-approver", "u-education-approver"

#: authority → (source card, rights source, jurisdiction, language, editions)
AUTHORITIES: dict[str, dict[str, Any]] = {
    "auth-A": {
        "card": "fx-rel-oer-lessons-a",
        "rights": "fx.oer.a",
        "jurisdiction": "US",
        "language": "en",
        "editions": ("auth-A@2024", "auth-A@2019"),
    },
    "auth-B": {
        "card": "fx-rel-oer-lessons-b",
        "rights": "fx.oer.b",
        "jurisdiction": "ES",
        "language": "es",
        "editions": ("auth-B@2023",),
    },
    "auth-C": {
        "card": "fx-rel-standards-b",
        "rights": "fx.standards.b",
        "jurisdiction": "FR",
        "language": "fr",
        "editions": ("auth-C@2022",),
    },
}

# concept id, subject, grade band, prerequisite concept, skill family,
# heading (en/es), and per-language (label, objective) texts. ``en_old``
# is the superseded auth-A@2019 wording of the same code.
CONCEPTS: list[dict[str, Any]] = [
    {
        "id": "frac-compare",
        "subject": "math",
        "grade": "3-5",
        "prereq": "place-value",
        "family": "fractions",
        "heading": {"en": "Comparing fractions", "es": "Comparar fracciones"},
        "strand": {
            "en": "Learners in this strand order and compare fractional quantities and explain their reasoning with models.",
            "en_old": "This strand gathers the expectations about judging which of several fractions is the greater.",
            "es": "En este bloque el alumnado ordena y compara cantidades fraccionarias y explica su razonamiento con modelos.",
        },
        "en": (
            "Compare fractions with unlike denominators",
            "Use a common denominator or a marked number line to decide which of two fractions is larger and justify the choice in words.",
        ),
        "en_old": (
            "Compare fractions with unlike denominators",
            "Decide which of two fractions is greater by rewriting them over one denominator and explain the reasoning aloud.",
        ),
        "es": (
            "Comparar fracciones con distinto denominador",
            "Usa un denominador común o una recta numérica graduada para decidir cuál de dos fracciones es mayor y justifica la elección.",
        ),
    },
    {
        "id": "area-rect",
        "subject": "math",
        "grade": "3-5",
        "prereq": "place-value",
        "family": "geometry",
        "heading": {"en": "Area of rectangles", "es": "Área de rectángulos"},
        "strand": {
            "en": "Measuring flat shapes by covering them with squares is the theme of this geometry strand.",
            "en_old": "The expectations here concern how much surface a rectangular shape takes up.",
            "es": "Medir figuras planas cubriéndolas con cuadrados es el tema de este bloque de geometría.",
        },
        "en": (
            "Find the area of a rectangle",
            "Count unit squares to measure the area of a rectangle and relate the count to multiplying the side lengths.",
        ),
        "en_old": (
            "Find the area of a rectangle",
            "Measure the area of a rectangle by tiling it with unit squares and connect the tiling to a multiplication fact.",
        ),
        "es": (
            "Calcular el área de un rectángulo",
            "Cuenta cuadrados unitarios para medir el área de un rectángulo y relaciona el recuento con multiplicar los lados.",
        ),
    },
    {
        "id": "ratio-rate",
        "subject": "math",
        "grade": "6-8",
        "prereq": "frac-compare",
        "family": "ratios",
        "heading": {"en": "Ratios and rates", "es": "Razones y tasas"},
        "strand": {
            "en": "Proportional thinking about quantities that grow together is developed throughout this strand.",
            "en_old": "This strand collects the outcomes for reasoning with proportional quantities and rates.",
            "es": "El pensamiento proporcional sobre cantidades que crecen juntas se desarrolla a lo largo de este bloque.",
        },
        "en": (
            "Reason about ratios and unit rates",
            "Describe a ratio relationship between two quantities and compute a unit rate to compare prices or speeds.",
        ),
        "en_old": (
            "Reason about ratios and unit rates",
            "Express a relationship between two quantities as a ratio and use the associated unit rate to solve a comparison problem.",
        ),
        "es": (
            "Razonar sobre razones y tasas unitarias",
            "Describe la relación de razón entre dos cantidades y calcula una tasa unitaria para comparar precios o velocidades.",
        ),
    },
    {
        "id": "linear-eq",
        "subject": "math",
        "grade": "6-8",
        "prereq": "ratio-rate",
        "family": "algebra",
        "heading": {"en": "Linear equations", "es": "Ecuaciones lineales"},
        "strand": {
            "en": "Finding unknown values that make a statement true is the heart of this algebra strand.",
            "en_old": "Here the expectations describe how learners solve for an unknown in simple algebraic statements.",
            "es": "Hallar valores desconocidos que hacen cierta una igualdad es el corazón de este bloque de álgebra.",
        },
        "en": (
            "Solve one-variable linear equations",
            "Apply inverse operations step by step to isolate the unknown in a linear equation and check the solution by substitution.",
        ),
        "en_old": (
            "Solve one-variable linear equations",
            "Undo each operation in turn to find the value of the unknown in a linear equation and verify it by substituting back.",
        ),
        "es": (
            "Resolver ecuaciones lineales de una variable",
            "Aplica operaciones inversas paso a paso para despejar la incógnita de una ecuación lineal y comprueba la solución sustituyendo.",
        ),
    },
    {
        "id": "place-value",
        "subject": "math",
        "grade": "K-2",
        "prereq": None,
        "family": "number",
        "heading": {"en": "Place value", "es": "Valor posicional"},
        "strand": {
            "en": "How the position of a digit changes its worth is the idea that organises this strand.",
            "en_old": "This early number strand covers grouping objects by tens to read and write numbers.",
            "es": "Cómo la posición de una cifra cambia su valor es la idea que organiza este bloque.",
        },
        "en": (
            "Understand tens and ones",
            "Represent a two-digit number as bundles of ten and leftover ones using drawings or base-ten blocks.",
        ),
        "en_old": (
            "Understand tens and ones",
            "Show a two-digit number as groups of ten plus single units with blocks or sketches.",
        ),
        "es": (
            "Comprender decenas y unidades",
            "Representa un número de dos cifras como grupos de diez y unidades sueltas usando dibujos o bloques de base diez.",
        ),
    },
    {
        "id": "decimal-ops",
        "subject": "math",
        "grade": "6-8",
        "prereq": "place-value",
        "family": "number",
        "heading": {"en": "Decimal operations", "es": "Operaciones con decimales"},
        "strand": {
            "en": "Calculating with numbers that have a fractional part written in decimal notation belongs to this strand.",
            "en_old": "The outcomes in this strand concern arithmetic with decimal notation.",
            "es": "Calcular con números que tienen parte decimal pertenece a este bloque.",
        },
        "en": (
            "Add and subtract decimals",
            "Line up decimal points to add or subtract decimal numbers and estimate first to judge whether the result is reasonable.",
        ),
        "en_old": (
            "Add and subtract decimals",
            "Align the decimal points before adding or subtracting and use an estimate to check that the answer makes sense.",
        ),
        "es": (
            "Sumar y restar decimales",
            "Alinea las comas decimales para sumar o restar números decimales y estima primero para juzgar si el resultado es razonable.",
        ),
    },
    {
        "id": "moon-phases",
        "subject": "science",
        "grade": "3-5",
        "prereq": None,
        "family": "astronomy",
        "heading": {"en": "Phases of the moon", "es": "Fases de la luna"},
        "strand": {
            "en": "Patterns in the night sky and their causes are investigated in this space-science strand.",
            "en_old": "This strand asks learners to account for the changing appearance of the moon.",
            "es": "Los patrones del cielo nocturno y sus causas se investigan en este bloque de ciencias del espacio.",
        },
        "en": (
            "Explain why the moon shows phases",
            "Model the sun, earth and moon with a lamp and a ball to show how the visible lit portion of the moon changes over a month.",
        ),
        "en_old": (
            "Explain why the moon shows phases",
            "Use a lamp and a ball to act out the positions of sun, earth and moon and describe why the lit part we see changes.",
        ),
        "es": (
            "Explicar por qué la luna muestra fases",
            "Modela el sol, la tierra y la luna con una lámpara y una pelota para mostrar cómo cambia la parte iluminada visible durante un mes.",
        ),
    },
    {
        "id": "water-cycle",
        "subject": "science",
        "grade": "3-5",
        "prereq": None,
        "family": "earth",
        "heading": {"en": "The water cycle", "es": "El ciclo del agua"},
        "strand": {
            "en": "Where water goes when it leaves a puddle, a lake or a cloud is the question behind this strand.",
            "en_old": "This earth-science strand follows water through the atmosphere and back to the ground.",
            "es": "Adónde va el agua cuando sale de un charco, un lago o una nube es la pregunta de este bloque.",
        },
        "en": (
            "Describe the stages of the water cycle",
            "Trace a drop of water through evaporation, condensation, precipitation and collection and name each change of state.",
        ),
        "en_old": (
            "Describe the stages of the water cycle",
            "Follow water as it evaporates, condenses into clouds, falls as rain and gathers again, naming every state change.",
        ),
        "es": (
            "Describir las etapas del ciclo del agua",
            "Sigue una gota de agua por la evaporación, la condensación, la precipitación y la recolección y nombra cada cambio de estado.",
        ),
    },
    {
        "id": "cells",
        "subject": "science",
        "grade": "6-8",
        "prereq": "plant-needs",
        "family": "biology",
        "heading": {"en": "Cell structure", "es": "Estructura celular"},
        "strand": {
            "en": "Living things are built from tiny units, and this life-science strand looks inside them.",
            "en_old": "The outcomes here introduce the structures found inside living tissue.",
            "es": "Los seres vivos están hechos de unidades diminutas y este bloque de biología mira dentro de ellas.",
        },
        "en": (
            "Identify the main parts of a cell",
            "Label the membrane, nucleus, cytoplasm and chloroplasts on diagrams of plant and animal cells and state one job of each part.",
        ),
        "en_old": (
            "Identify the main parts of a cell",
            "Name the membrane, nucleus, cytoplasm and chloroplasts in cell drawings and explain what each structure does.",
        ),
        "es": (
            "Identificar las partes principales de una célula",
            "Etiqueta la membrana, el núcleo, el citoplasma y los cloroplastos en diagramas de células vegetales y animales e indica una función de cada parte.",
        ),
    },
    {
        "id": "forces-motion",
        "subject": "science",
        "grade": "6-8",
        "prereq": None,
        "family": "physics",
        "heading": {"en": "Forces and motion", "es": "Fuerzas y movimiento"},
        "strand": {
            "en": "Pushes, pulls and the movement they cause are the subject of this physical-science strand.",
            "en_old": "This strand studies why objects start moving, keep moving or come to rest.",
            "es": "Empujes, tirones y el movimiento que provocan son el tema de este bloque de física.",
        },
        "en": (
            "Predict motion from balanced and unbalanced forces",
            "Draw the forces acting on an object and predict whether it will stay still, speed up or slow down.",
        ),
        "en_old": (
            "Predict motion from balanced and unbalanced forces",
            "Sketch the pushes and pulls on an object and say whether the object will remain at rest, accelerate or decelerate.",
        ),
        "es": (
            "Predecir el movimiento a partir de fuerzas equilibradas y desequilibradas",
            "Dibuja las fuerzas que actúan sobre un objeto y predice si permanecerá quieto, acelerará o frenará.",
        ),
    },
    {
        "id": "plant-needs",
        "subject": "science",
        "grade": "K-2",
        "prereq": None,
        "family": "life",
        "heading": {"en": "What plants need", "es": "Lo que necesitan las plantas"},
        "strand": {
            "en": "Young learners in this strand find out what keeps a growing plant alive.",
            "en_old": "This strand asks what conditions a seedling requires to thrive.",
            "es": "En este bloque los más pequeños descubren qué mantiene viva a una planta en crecimiento.",
        },
        "en": (
            "Describe what plants need to grow",
            "Observe seedlings with and without light or water over two weeks and record which conditions let them grow.",
        ),
        "en_old": (
            "Describe what plants need to grow",
            "Grow seedlings under different light and water conditions for two weeks and note which plants thrive.",
        ),
        "es": (
            "Describir lo que necesitan las plantas para crecer",
            "Observa plántulas con y sin luz o agua durante dos semanas y registra qué condiciones les permiten crecer.",
        ),
    },
    {
        "id": "photosynthesis",
        "subject": "science",
        "grade": "6-8",
        "prereq": "plant-needs",
        "family": "biology",
        "heading": {"en": "Photosynthesis", "es": "Fotosíntesis"},
        "strand": {
            "en": "How green leaves turn sunlight into food is examined in this strand on plant biology.",
            "en_old": "The expectations here concern the way plants produce their own nourishment.",
            "es": "Cómo las hojas verdes convierten la luz solar en alimento se examina en este bloque de biología vegetal.",
        },
        "en": (
            "Explain how plants make food from light",
            "Describe how leaves use light, water and carbon dioxide to produce sugar and oxygen, and give evidence from a starch test.",
        ),
        "en_old": (
            "Explain how plants make food from light",
            "State that leaves combine light, water and carbon dioxide into sugar and oxygen and support it with a starch test result.",
        ),
        "es": (
            "Explicar cómo las plantas fabrican alimento a partir de la luz",
            "Describe cómo las hojas usan luz, agua y dióxido de carbono para producir azúcar y oxígeno, y aporta evidencia de una prueba de almidón.",
        ),
    },
]

#: Concepts that exist ONLY in the held-out French authority.
HELD_OUT_CONCEPTS: list[dict[str, Any]] = [
    {
        "id": "prob-basic",
        "subject": "math",
        "grade": "6-8",
        "prereq": None,
        "family": "probability",
        "heading": {"fr": "Probabilités simples"},
        "strand": {
            "fr": "Ce domaine développe l'idée de chance et la manière de la mesurer par des fractions."
        },
        "fr": (
            "Estimer la probabilité d'un événement simple",
            "Exprime la chance qu'un événement se produise comme une fraction des issues possibles et vérifie par une expérience répétée.",
        ),
    },
    {
        "id": "symmetry",
        "subject": "math",
        "grade": "3-5",
        "prereq": None,
        "family": "geometry-fr",
        "heading": {"fr": "Symétrie axiale"},
        "strand": {
            "fr": "Reconnaître des figures qui se replient sur elles-mêmes est l'objet de ce domaine de géométrie."
        },
        "fr": (
            "Reconnaître un axe de symétrie",
            "Plie une figure découpée pour trouver ses axes de symétrie et complète la moitié manquante d'un dessin symétrique.",
        ),
    },
    {
        "id": "volume",
        "subject": "math",
        "grade": "6-8",
        "prereq": None,
        "family": "measurement-fr",
        "heading": {"fr": "Volume des solides"},
        "strand": {
            "fr": "Ce domaine de mesure traite de l'espace occupé par des solides remplis de cubes."
        },
        "fr": (
            "Calculer le volume d'un pavé droit",
            "Empile des cubes unités pour remplir une boîte et relie le nombre de cubes au produit des trois dimensions.",
        ),
    },
    {
        "id": "energy-transfer",
        "subject": "science",
        "grade": "6-8",
        "prereq": None,
        "family": "physics-fr",
        "heading": {"fr": "Transferts d'énergie"},
        "strand": {
            "fr": "Comment la chaleur voyage d'un corps à un autre est la question de ce domaine de physique."
        },
        "fr": (
            "Décrire un transfert d'énergie thermique",
            "Explique comment la chaleur passe d'un objet chaud à un objet froid en contact et mesure la température jusqu'à l'équilibre.",
        ),
    },
    {
        "id": "ecosystems",
        "subject": "science",
        "grade": "3-5",
        "prereq": None,
        "family": "ecology-fr",
        "heading": {"fr": "Chaînes alimentaires"},
        "strand": {
            "fr": "Qui mange qui dans un milieu naturel est la question centrale de ce domaine du vivant."
        },
        "fr": (
            "Construire une chaîne alimentaire",
            "Relie producteurs, consommateurs et décomposeurs d'un milieu local par des flèches montrant qui mange qui.",
        ),
    },
    {
        "id": "magnets",
        "subject": "science",
        "grade": "K-2",
        "prereq": None,
        "family": "physics-fr",
        "heading": {"fr": "Les aimants"},
        "strand": {
            "fr": "Ce domaine fait découvrir aux plus jeunes les objets qu'un aimant attire."
        },
        "fr": (
            "Trier des objets attirés par un aimant",
            "Teste des objets de la classe avec un aimant et classe-les selon qu'ils sont attirés ou non.",
        ),
    },
]

#: A Spanish geometry node whose LABEL shares the "rect…" stem with the
#: English rectangle-area standard but is a different concept — the
#: multilingual false friend the miner must surface.
FALSE_FRIEND = {
    "id": "rectas-paralelas",
    "subject": "math",
    "grade": "3-5",
    "family": "geometry-lines",
    "es": (
        "Rectas paralelas y perpendiculares",
        "Identifica rectas paralelas y perpendiculares en figuras planas y traza ejemplos con regla y escuadra.",
    ),
}

SKILL_CONCEPTS = ("frac-compare", "area-rect", "ratio-rate", "linear-eq", "cells", "forces-motion")
OBJECTIVE_CONCEPTS = (
    "frac-compare",
    "decimal-ops",
    "moon-phases",
    "water-cycle",
    "plant-needs",
    "photosynthesis",
)
EXPLANATION_CONCEPTS = ("frac-compare", "area-rect", "water-cycle", "photosynthesis")
HELD_OUT_SKILL_CONCEPTS = ("prob-basic", "volume", "ecosystems")

SKILL_TEXTS = {
    "frac-compare": "Given two fractions such as three eighths and two fifths, the learner picks the larger one and explains the comparison using equivalent fractions.",
    "area-rect": "Given a rectangle drawn on a grid, the learner finds how many unit squares cover it and writes the matching multiplication sentence.",
    "ratio-rate": "Given a table of prices and quantities, the learner writes the ratio and works out the cost of one item.",
    "linear-eq": "Given an equation like four x plus three equals nineteen, the learner isolates x and substitutes the answer to confirm it.",
    "cells": "Given an unlabeled cell diagram, the learner names the membrane, nucleus, cytoplasm and chloroplasts and gives their functions.",
    "forces-motion": "Given a force diagram of a cart, the learner adds the arrows and predicts whether the cart accelerates, slows or stays put.",
}
HELD_OUT_SKILL_TEXTS = {
    "prob-basic": "Avec un dé à six faces, l'élève exprime la chance d'obtenir un nombre pair comme une fraction et la compare à un relevé de lancers.",
    "volume": "Avec une boîte remplie de cubes, l'élève compte les cubes par couche et retrouve le volume par la multiplication des trois dimensions.",
    "ecosystems": "Avec des images d'animaux et de plantes d'une mare, l'élève dessine les flèches de qui mange qui pour former une chaîne.",
}
OBJECTIVE_TEXTS = {
    "frac-compare": "El estudiante podrá ordenar tres fracciones con denominadores distintos de menor a mayor y explicar el método usado.",
    "decimal-ops": "El estudiante podrá resolver problemas de compras sumando y restando cantidades decimales con dos cifras.",
    "moon-phases": "El estudiante podrá dibujar la secuencia de fases de la luna y explicar la posición del sol en cada una.",
    "water-cycle": "El estudiante podrá construir un diagrama del ciclo del agua e indicar dónde ocurre cada cambio de estado.",
    "plant-needs": "El estudiante podrá planificar una prueba justa para comprobar si una planta necesita luz para crecer.",
    "photosynthesis": "El estudiante podrá explicar con un esquema qué entra y qué sale de una hoja durante la fotosíntesis.",
}
EXPLANATION_TEXTS = {
    "frac-compare": "When two fractions have different denominators, rewrite both over a shared denominator; the one with the bigger numerator is larger, because both are now counted in the same size of piece.",
    "area-rect": "The area of a rectangle is the number of unit squares that cover it; because each row holds the same number of squares, counting rows times squares per row is the same as multiplying the side lengths.",
    "water-cycle": "Water evaporates from lakes and seas, condenses into clouds as the air cools, falls as precipitation and collects in rivers, so the same water keeps moving through the cycle.",
    "photosynthesis": "Inside a leaf, light energy drives a reaction that turns water and carbon dioxide into sugar the plant stores and oxygen it releases; a starch test shows the sugar was made.",
}

#: Near-duplicate paraphrases of released leaves, keyed by (edition,
#: concept): the index distractors for the duplicate-robustness category.
#: They are released as REFERENCE-graph records (never trained on).
DUPLICATE_PARAPHRASES: dict[tuple[str, str], str] = {
    (
        "auth-A@2024",
        "frac-compare",
    ): "Use a common denominator or a marked number line to decide which of two fractions is larger, and justify the choice in words.",
    (
        "auth-A@2024",
        "moon-phases",
    ): "Model the sun, earth and moon with a lamp and a ball, to show how the visible lit portion of the moon changes over a month.",
    (
        "auth-B@2023",
        "area-rect",
    ): "Cuenta los cuadrados unitarios para medir el área de un rectángulo, y relaciona el recuento con multiplicar los lados.",
    (
        "auth-B@2023",
        "water-cycle",
    ): "Sigue una gota de agua por la evaporación, la condensación, la precipitación y la recolección, y nombra cada cambio de estado.",
}


def fixture_ledger() -> SourceCardLedger:
    return decided_fixture_ledger()


def _card(ledger: SourceCardLedger, card_id: str) -> tuple[str, str]:
    stored = ledger.current(card_id, "2026-01")
    assert stored is not None, card_id
    return card_id, card_digest(stored["card"])


def _leaf_id(edition: str, concept: str) -> str:
    return f"{edition}#S.{concept}"


def _heading_id(edition: str, concept: str) -> str:
    return f"{edition}#H.{concept}"


def _code(concept: dict[str, Any], n: int) -> str:
    return f"{concept['subject'][:2].upper()}.{concept['grade']}.{n + 1}"


#: A strand heading carries its own short released descriptor (one per
#: concept, language AND edition — CC-28's near-dedup gate refuses
#: templated repeats), so headings are reviewed standard nodes with text
#: and therefore released records exactly like leaves.
def _strand_text(concept: dict[str, Any], lang_key: str) -> str:
    text: str = concept["strand"][lang_key]
    return text


def fixture_nodes(ledger: SourceCardLedger | None = None) -> list[CurriculumNode]:
    """Every node of the synthetic graph (reviewed unless stated)."""
    ledger = ledger or fixture_ledger()
    nodes: list[CurriculumNode] = []

    def base(authority: str, edition: str, **over: Any) -> dict[str, Any]:
        spec = AUTHORITIES[authority]
        card_id, digest = _card(ledger, spec["card"])
        fields: dict[str, Any] = {
            "authority_id": authority,
            "authority_version_id": edition,
            "jurisdiction": spec["jurisdiction"],
            "language": spec["language"],
            "source_card_id": card_id,
            "source_card_version": "2026-01",
            "source_card_digest": digest,
            "rights_source_id": spec["rights"],
            "classification": "TRAINING_CANDIDATE",
            "review_status": "reviewed",
            "family": "aivo_embed_pairs",
            "release_purpose": "model_training",
        }
        fields.update(over)
        return fields

    def leaf_and_heading(
        authority: str,
        edition: str,
        lang_key: str,
        concept: dict[str, Any],
        n: int,
        concepts: list[dict[str, Any]],
    ) -> None:
        label, text = concept[lang_key]
        language = lang_key.split("_", maxsplit=1)[0]
        heading_label = concept["heading"].get(language, label.split(" ")[0])
        nodes.append(
            CurriculumNode(
                node_id=_heading_id(edition, concept["id"]),
                node_kind="standard",
                subject=concept["subject"],
                grade_band=concept["grade"],
                code=_code(concept, n).rsplit(".", 1)[0],
                label=heading_label,
                text=_strand_text(concept, lang_key),
                depth=0,
                concept_id=f"heading:{concept['id']}",
                skill_family=concept["family"],
                **base(authority, edition),
            )
        )
        prereq = concept.get("prereq")
        prereq_ids = tuple(
            _leaf_id(edition, prereq)
            for prereq in [prereq]
            if prereq and any(c["id"] == prereq for c in concepts)
        )
        nodes.append(
            CurriculumNode(
                node_id=_leaf_id(edition, concept["id"]),
                node_kind="standard",
                subject=concept["subject"],
                grade_band=concept["grade"],
                code=_code(concept, n),
                label=label,
                text=text,
                depth=1,
                parent_node_id=_heading_id(edition, concept["id"]),
                prerequisite_ids=prereq_ids,
                concept_id=concept["id"],
                skill_family=concept["family"],
                **base(authority, edition),
            )
        )

    for n, concept in enumerate(CONCEPTS):
        leaf_and_heading("auth-A", "auth-A@2024", "en", concept, n, CONCEPTS)
        leaf_and_heading("auth-A", "auth-A@2019", "en_old", concept, n, CONCEPTS)
        leaf_and_heading("auth-B", "auth-B@2023", "es", concept, n, CONCEPTS)
    for n, concept in enumerate(HELD_OUT_CONCEPTS):
        leaf_and_heading("auth-C", "auth-C@2022", "fr", concept, n + 20, HELD_OUT_CONCEPTS)

    # false friend (Spanish geometry, different concept, "rect…" stem)
    nodes.append(
        CurriculumNode(
            node_id=_leaf_id("auth-B@2023", FALSE_FRIEND["id"]),
            node_kind="standard",
            subject="math",
            grade_band="3-5",
            code="MA.3-5.40",
            label=FALSE_FRIEND["es"][0],
            text=FALSE_FRIEND["es"][1],
            depth=1,
            concept_id=FALSE_FRIEND["id"],
            skill_family=FALSE_FRIEND["family"],
            **base("auth-B", "auth-B@2023"),
        )
    )
    # skill-graph nodes (auth-A current edition) aligned to their standard
    for concept_id in SKILL_CONCEPTS:
        concept = next(c for c in CONCEPTS if c["id"] == concept_id)
        nodes.append(
            CurriculumNode(
                node_id=f"skill:{concept_id}",
                node_kind="skill",
                subject=concept["subject"],
                grade_band=concept["grade"],
                code="",
                label=f"Skill: {concept['en'][0].lower()}",
                text=SKILL_TEXTS[concept_id],
                depth=2,
                aligned_node_id=_leaf_id("auth-A@2024", concept_id),
                concept_id=concept_id,
                skill_family=concept["family"],
                **base("auth-A", "auth-A@2024"),
            )
        )
    for concept_id in HELD_OUT_SKILL_CONCEPTS:
        concept = next(c for c in HELD_OUT_CONCEPTS if c["id"] == concept_id)
        nodes.append(
            CurriculumNode(
                node_id=f"skill:{concept_id}",
                node_kind="skill",
                subject=concept["subject"],
                grade_band=concept["grade"],
                code="",
                label=f"Compétence : {concept['fr'][0].lower()}",
                text=HELD_OUT_SKILL_TEXTS[concept_id],
                depth=2,
                aligned_node_id=_leaf_id("auth-C@2022", concept_id),
                concept_id=concept_id,
                skill_family=concept["family"],
                **base("auth-C", "auth-C@2022"),
            )
        )
    # learning objectives (auth-B) under their standard
    for concept_id in OBJECTIVE_CONCEPTS:
        concept = next(c for c in CONCEPTS if c["id"] == concept_id)
        nodes.append(
            CurriculumNode(
                node_id=f"objective:{concept_id}",
                node_kind="objective",
                subject=concept["subject"],
                grade_band=concept["grade"],
                code="",
                label=f"Objetivo: {concept['es'][0].lower()}",
                text=OBJECTIVE_TEXTS[concept_id],
                depth=2,
                parent_node_id=_leaf_id("auth-B@2023", concept_id),
                concept_id=concept_id,
                skill_family=concept["family"],
                **base("auth-B", "auth-B@2023"),
            )
        )
    # approved explanations (auth-A)
    for concept_id in EXPLANATION_CONCEPTS:
        concept = next(c for c in CONCEPTS if c["id"] == concept_id)
        nodes.append(
            CurriculumNode(
                node_id=f"explanation:{concept_id}",
                node_kind="explanation",
                subject=concept["subject"],
                grade_band=concept["grade"],
                code="",
                label=f"Explanation: {concept['en'][0].lower()}",
                text=EXPLANATION_TEXTS[concept_id],
                depth=2,
                aligned_node_id=_leaf_id("auth-A@2024", concept_id),
                concept_id=concept_id,
                skill_family=concept["family"],
                **base("auth-A", "auth-A@2024", review_status="approved"),
            )
        )
    return sorted(nodes, key=lambda n: n.node_id)


def fixture_crosswalks() -> list[dict[str, Any]]:
    """CC-26-shaped records: six reviewed_approved learner-facing mappings
    A@2024 ↔ B@2023, one reviewed ``prerequisite`` mapping (negative
    material), two candidates and one reviewed_rejected (all refused)."""

    def ref(edition: str, concept_id: str) -> dict[str, str]:
        authority = edition.split("@", maxsplit=1)[0]
        return {
            "authorityId": authority,
            "authorityVersionId": edition,
            "standardId": _leaf_id(edition, concept_id),
        }

    out: list[dict[str, Any]] = []
    for i, concept_id in enumerate(
        ("frac-compare", "area-rect", "ratio-rate", "moon-phases", "cells", "photosynthesis")
    ):
        out.append(
            {
                "crosswalkId": f"cw-approved-{i}",
                "status": "reviewed_approved",
                "relation": "equivalent" if i % 2 == 0 else "narrower",
                "confidenceBand": "reviewed_confirmed",
                "source": ref("auth-A@2024", concept_id),
                "target": ref("auth-B@2023", concept_id),
            }
        )
    out.append(
        {
            "crosswalkId": "cw-prereq",
            "status": "reviewed_approved",
            "relation": "prerequisite",
            "confidenceBand": "reviewed_confirmed",
            "source": ref("auth-B@2023", "place-value"),
            "target": ref("auth-A@2024", "decimal-ops"),
        }
    )
    for i, concept_id in enumerate(("linear-eq", "water-cycle")):
        out.append(
            {
                "crosswalkId": f"cw-candidate-{i}",
                "status": "candidate",
                "relation": "needs_review",
                "confidenceBand": "candidate_strong",
                "source": ref("auth-A@2024", concept_id),
                "target": ref("auth-B@2023", concept_id),
            }
        )
    out.append(
        {
            "crosswalkId": "cw-rejected",
            "status": "reviewed_rejected",
            "relation": "no_match",
            "confidenceBand": "reviewed_rejected",
            "source": ref("auth-A@2024", "forces-motion"),
            "target": ref("auth-B@2023", "plant-needs"),
        }
    )
    return out


def fixture_pairs(
    ledger: SourceCardLedger | None = None,
) -> tuple[list[EmbedPair], list[CurriculumNode], list[dict[str, Any]]]:
    nodes = fixture_nodes(ledger)
    crosswalks = fixture_crosswalks()
    pairs, _report = build_positive_pairs(nodes, crosswalks)
    return pairs, nodes, crosswalks


# ── Release through CC-28 ───────────────────────────────────────────


def records_for_pairs(pairs: list[EmbedPair]) -> list[dict[str, Any]]:
    """The released-record shape (envelope + content) for each pair."""
    out: list[dict[str, Any]] = []
    for pair in pairs:
        spec = AUTHORITIES[pair.authority_id]
        out.append(
            {
                "recordKind": "embed_pair",
                "recordId": pair.pair_id,
                "releasePurpose": "model_training",
                "sourceCardId": pair.source_card_id,
                "sourceCardVersion": pair.source_card_version,
                "sourceCardDigest": pair.source_card_digest,
                "rightsSourceId": pair.rights_source_id,
                "acquisitionReceiptDigest": ACQUISITION_DIGEST,
                "extractionReceiptDigest": EXTRACTION_DIGEST,
                "sourceDocumentId": pair.anchor_node_id,
                "templateFamily": pair.template_family,
                "skillFamily": pair.skill_family,
                "learnerSurrogate": None,
                "tenantSurrogate": None,
                "eventTime": None,
                "language": pair.language,
                "gradeBand": pair.grade_band,
                "subject": pair.subject,
                "jurisdiction": spec["jurisdiction"],
                "authorityId": pair.authority_id,
                "dataOrigin": "synthetic",  # invented sentences: never declared real
                "generator": f"pair-builder/{pair.relation_kind}",
                # CC-28 item-level provenance every SYNTHETIC record must carry
                # (aivo_ml.corpus.provenance.REQUIRED_ITEM_FIELDS): hand-authored
                # test-kit sentences, no generating model, no third-party text.
                "generating_model": "human-authored-test-kit/embed_testkit (no model)",
                "generation_prompt_version": "embed_testkit/1",
                "source_curriculum_version": pair.authority_version_id,
                "reviewer_state": "approved",
                "license_basis": "synthetic-fixture-authored-in-repo (no third-party text)",
                "safety_verdict": "pass",
                "content": {
                    "anchor": pair.anchor,
                    "positive": pair.positive,
                    "relationKind": pair.relation_kind,
                    "anchorNodeId": pair.anchor_node_id,
                    "positiveNodeId": pair.positive_node_id,
                    "authorityVersionId": pair.authority_version_id,
                    "positiveAuthorityId": pair.positive_authority_id,
                    "positiveAuthorityVersionId": pair.positive_authority_version_id,
                    "positiveLanguage": pair.positive_language,
                    "positiveSourceCardId": pair.positive_source_card_id,
                    "positiveSourceCardVersion": pair.positive_source_card_version,
                    "crosswalkStatus": pair.crosswalk_status,
                    "crosswalkRelation": pair.crosswalk_relation,
                    # the released node surfaces (what a negative / index entry
                    # carries) and the positive's own skill family
                    "anchorSurface": pair.anchor_surface,
                    "positiveSurface": pair.positive_surface,
                    "positiveSkillFamily": pair.positive_skill_family,
                },
            }
        )
    return out


def embed_release_request(
    pairs: list[EmbedPair], ledger: SourceCardLedger, version: str = "1.0.0", **over: Any
) -> FamilyReleaseRequest:
    family = RELEASE_FAMILIES["aivo_embed_pairs"]
    sources = [(spec["card"], spec["rights"]) for spec in AUTHORITIES.values()]
    rights = RightsLedger()
    for card_id, source_id in sources:
        rights.add(rights_for(family, source_id, card_id))
    fields: dict[str, Any] = {
        "family_id": "aivo_embed_pairs",
        "dataset_name": "fx-embed-curriculum-pairs",
        "dataset_version": version,
        "records": records_for_pairs(pairs),
        "manifest": manifest_for(family, sources),
        "rights": rights,
        "source_cards": ledger,
        "known_receipt_digests": (ACQUISITION_DIGEST, EXTRACTION_DIGEST),
        "eval_items": [
            (
                "fx-eval-embed-1",
                "Which planet is closest to the sun and how long is its year in earth days?",
            ),
            (
                "fx-eval-embed-2",
                "A triangle has a base of 6 units and a height of 4 units; compute its area.",
            ),
        ],
        "releaser": RELEASER,
        "now": NOW,
        "clock_source": "override",
    }
    fields.update(over)
    return FamilyReleaseRequest(**fields)


def approve_release(release_dir: Path, manifest: dict[str, Any]) -> None:
    (release_dir / "approvals").mkdir(parents=True, exist_ok=True)
    for kind, approver in (("legal_rights", LEGAL), ("educational_data", EDU)):
        approval = ReleaseApproval(
            release_id=manifest["releaseId"],
            kind=kind,
            approver=approver,
            decided_at=NOW,
            rationale="Reviewed the release manifest, gate report and bill of data.",
            release_manifest_digest_seen=digest_of(manifest),
            reports_digest_seen=manifest["reportsDigest"],
        )
        approval.sign(KEYRING)
        (release_dir / "approvals" / f"{kind}.json").write_text(
            json.dumps(approval.to_dict(), indent=2, sort_keys=True), encoding="utf-8"
        )


def release_embed_pairs(
    root: Path, *, approve: bool = True, version: str = "1.0.0"
) -> dict[str, Any]:
    """A REAL CC-28 release of the fixture pairs into a local store under
    ``root``. Returns the pieces the tests need."""
    ledger = fixture_ledger()
    pairs, nodes, crosswalks = fixture_pairs(ledger)
    request = embed_release_request(pairs, ledger, version=version)
    store = LocalReleaseObjectStore(root / "store")
    release = release_family(request, store, root / "releases", keyring=KEYRING)
    if approve:
        approve_release(release.out_dir, release.release_manifest)
    return {
        "ledger": ledger,
        "pairs": pairs,
        "nodes": nodes,
        "crosswalks": crosswalks,
        "request": request,
        "store": store,
        "release": release,
        "release_dir": release.out_dir,
        "store_dir": root / "store",
    }


def release_reference_graph(root: Path, *, approve: bool = True) -> dict[str, Any]:
    """The CC-28 reference-graph fixture release (one REFERENCE_OR_RAG_ONLY
    card, one TRAINING_CANDIDATE card) into the SAME local store."""
    request = fixture_request("curriculum_reference_graph")
    store = LocalReleaseObjectStore(root / "store")
    release = release_family(request, store, root / "releases", keyring=KEYRING)
    if approve:
        approve_release(release.out_dir, release.release_manifest)
    return {"request": request, "store": store, "release": release, "release_dir": release.out_dir}


#: Distractor records are released under the REFERENCE_OR_RAG_ONLY fixture
#: card for auth-A and auth-B's own (TRAINING_CANDIDATE) card for auth-B —
#: two cards, two authorities, two template families, as CC-28's
#: dominance caps require of any release.
DISTRACTOR_CARDS: dict[str, tuple[str, str]] = {
    "auth-A": ("fx-rel-standards-a", "fx.standards.a"),
    "auth-B": ("fx-rel-oer-lessons-b", "fx.oer.b"),
}


def distractor_reference_records(
    nodes: list[CurriculumNode], ledger: SourceCardLedger
) -> list[dict[str, Any]]:
    """Near-duplicate paraphrases of released leaves as
    ``curriculum_reference_graph`` records: index / eval material for the
    duplicate-robustness category. The auth-A ones sit under a
    REFERENCE_OR_RAG_ONLY card (indexable, never trainable)."""
    by_id = {n.node_id: n for n in nodes}
    out: list[dict[str, Any]] = []
    for i, ((edition, concept_id), paraphrase) in enumerate(sorted(DUPLICATE_PARAPHRASES.items())):
        original = by_id[_leaf_id(edition, concept_id)]
        card_id, rights_id = DISTRACTOR_CARDS[original.authority_id]
        _, digest = _card(ledger, card_id)
        out.append(
            {
                "recordKind": "reference_graph_node",
                "recordId": f"reference_graph_node-dup-{i:02d}",
                "releasePurpose": "reference_retrieval",
                "sourceCardId": card_id,
                "sourceCardVersion": "2026-01",
                "sourceCardDigest": digest,
                "rightsSourceId": rights_id,
                "acquisitionReceiptDigest": ACQUISITION_DIGEST,
                "extractionReceiptDigest": EXTRACTION_DIGEST,
                "sourceDocumentId": f"{original.node_id}#dup",
                "templateFamily": f"reference-paraphrase-{original.language}",
                "skillFamily": original.skill_family,
                "learnerSurrogate": None,
                "tenantSurrogate": None,
                "eventTime": None,
                "language": original.language,
                "gradeBand": original.grade_band,
                "subject": original.subject,
                "jurisdiction": original.jurisdiction,
                "authorityId": original.authority_id,
                "dataOrigin": "synthetic",
                "generator": f"embed_testkit/distractor-{original.language}",
                "generating_model": "human-authored-test-kit/embed_testkit (no model)",
                "generation_prompt_version": "embed_testkit/1",
                "source_curriculum_version": original.authority_version_id,
                "reviewer_state": "approved",
                "license_basis": "synthetic-fixture-authored-in-repo (no third-party text)",
                "safety_verdict": "pass",
                "content": {
                    "nodeId": f"{original.node_id}#dup",
                    "nodeKind": "standard",
                    "parentNodeId": original.parent_node_id,
                    "depth": original.depth,
                    "code": original.code,
                    "label": original.label,
                    "objectiveText": paraphrase,
                    "authorityVersionId": original.authority_version_id,
                    "conceptId": original.concept_id,
                    "duplicateOf": original.node_id,
                    "notes": None,
                },
            }
        )
    return out


def release_distractor_reference(root: Path, *, approve: bool = True) -> dict[str, Any]:
    """A REAL CC-28 ``curriculum_reference_graph`` release of the paraphrase
    distractors into the SAME local store as the pair release under ``root``."""
    ledger = fixture_ledger()
    nodes = fixture_nodes(ledger)
    family = RELEASE_FAMILIES["curriculum_reference_graph"]
    sources = sorted(DISTRACTOR_CARDS.values())
    rights = RightsLedger()
    for card_id, rights_id in sources:
        rights.add(rights_for(family, rights_id, card_id))
    request = FamilyReleaseRequest(
        family_id="curriculum_reference_graph",
        dataset_name="fx-embed-distractor-reference",
        dataset_version="1.0.0",
        records=distractor_reference_records(nodes, ledger),
        manifest=manifest_for(family, sources),
        rights=rights,
        source_cards=ledger,
        known_receipt_digests=(ACQUISITION_DIGEST, EXTRACTION_DIGEST),
        eval_items=list(embed_release_request([], ledger).eval_items),
        releaser=RELEASER,
        now=NOW,
        clock_source="override",
    )
    store = LocalReleaseObjectStore(root / "store")
    release = release_family(request, store, root / "releases", keyring=KEYRING)
    if approve:
        approve_release(release.out_dir, release.release_manifest)
    return {"request": request, "store": store, "release": release, "release_dir": release.out_dir}


def released_pair_set(fx: dict[str, Any], use: str = "train") -> PairSet:
    return load_released_pairs(
        fx["release_dir"], fx["store"], use, KEYRING, data_origin_override="synthetic"
    )


# ── Evaluation material ─────────────────────────────────────────────


def index_material(root: Path, pair_set: PairSet) -> dict[str, Any]:
    """The retrieval corpus DERIVED from verified releases: every released
    standard node of the pair release plus the distractor reference
    release, with the merged :class:`ReleaseBinding` an index build
    needs. Nothing here comes from a hand-written entries file."""
    reference = release_distractor_reference(root)
    nodes, report = load_released_reference_nodes(
        reference["release_dir"], reference["store"], "index", KEYRING
    )
    entries, entry_report = released_index_entries(pair_set, nodes)
    binding = ReleaseBinding.from_pair_set(pair_set).add_reference_nodes(nodes, report)
    return {
        "entries": entries,
        "entry_report": entry_report,
        "binding": binding,
        "reference": reference,
        "reference_nodes": nodes,
        "reference_report": report,
    }


def index_entries(entries: list[IndexEntry]) -> list[IndexEntry]:
    """Compatibility shim: entries are already release-derived."""
    return sorted(entries, key=lambda e: e.entry_id)


def eval_queries(nodes: list[CurriculumNode]) -> list[EvalQuery]:
    by_id = {n.node_id: n for n in nodes}
    queries: list[EvalQuery] = []
    for concept in CONCEPTS:
        cid = concept["id"]
        leaf = by_id[_leaf_id("auth-A@2024", cid)]
        hard = [
            _leaf_id("auth-A@2019", cid),
            _leaf_id("auth-B@2023", cid),
            _heading_id("auth-A@2024", cid),
        ]
        kind = "duplicate" if ("auth-A@2024", cid) in DUPLICATE_PARAPHRASES else "in_distribution"
        queries.append(
            EvalQuery(
                query_id=f"q-{cid}",
                text=leaf.label,
                language="en",
                relevant_ids=(leaf.node_id,),
                kind=kind,
                authority_id="auth-A",
                authority_version_id="auth-A@2024",
                grade_band=leaf.grade_band,
                subject=leaf.subject,
                hard_negative_ids=tuple(hard),
            )
        )
    for cw in fixture_crosswalks():
        if cw["status"] != "reviewed_approved" or cw["relation"] not in (
            "equivalent",
            "broader",
            "narrower",
        ):
            continue
        source = by_id[cw["source"]["standardId"]]
        target = by_id[cw["target"]["standardId"]]
        queries.append(
            EvalQuery(
                query_id=f"q-ml-{source.concept_id}",
                text=source.label,
                language="en",
                relevant_ids=(target.node_id,),
                kind="multilingual",
                authority_id="auth-B",
                authority_version_id="auth-B@2023",
                grade_band=target.grade_band,
                subject=target.subject,
                hard_negative_ids=(_leaf_id("auth-B@2023", FALSE_FRIEND["id"]),),
            )
        )
    for concept in HELD_OUT_CONCEPTS:
        leaf = by_id[_leaf_id("auth-C@2022", concept["id"])]
        queries.append(
            EvalQuery(
                query_id=f"q-ho-{concept['id']}",
                text=leaf.label,
                language="fr",
                relevant_ids=(leaf.node_id,),
                kind="heldout_authority",
                authority_id="auth-C",
                authority_version_id="auth-C@2022",
                grade_band=leaf.grade_band,
                subject=leaf.subject,
                hard_negative_ids=(_heading_id("auth-C@2022", concept["id"]),),
            )
        )
    for concept_id in HELD_OUT_SKILL_CONCEPTS:
        skill = by_id[f"skill:{concept_id}"]
        leaf = by_id[_leaf_id("auth-C@2022", concept_id)]
        queries.append(
            EvalQuery(
                query_id=f"q-hs-{concept_id}",
                text=skill.text,
                language="fr",
                relevant_ids=(leaf.node_id,),
                kind="heldout_skill",
                authority_id="auth-C",
                authority_version_id="auth-C@2022",
                grade_band=leaf.grade_band,
                subject=leaf.subject,
            )
        )
    return queries


def canaries(pairs: list[EmbedPair]) -> tuple[list[str], list[str]]:
    """Planted = exact training positives; unplanted = novel sentences in
    the same register that were never in any pair."""
    planted = [
        p.positive
        for p in pairs
        if p.relation_kind == "standard_objective" and p.authority_id == "auth-A"
    ][:4]
    unplanted = [
        "Sort a handful of buttons by colour and count how many are in each group before drawing a bar chart.",
        "Explain why a metal spoon left in hot soup becomes warm at the handle after a few minutes.",
        "Measure the perimeter of the classroom door in centimetres and compare it with an estimate made beforehand.",
        "Describe how a caterpillar changes into a butterfly and order pictures of each stage.",
    ]
    return planted, unplanted


def write_nodes_file(
    path: Path, nodes: list[CurriculumNode], crosswalks: list[dict[str, Any]]
) -> Path:
    path.write_text(
        json.dumps(
            {"nodes": [n.to_dict() for n in nodes], "crosswalks": crosswalks},
            indent=1,
            ensure_ascii=False,
        ),
        encoding="utf-8",
    )
    return path
