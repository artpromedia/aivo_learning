"""Scaffold the aivo-educore lesson-generation probe packs, one per tutor (BX09).

    python ml/scripts/generate_lesson_probe_packs.py [--out-dir ml/evals/lesson-packs]
        [--tutor nova ...] [--check] [--force]

Deterministic: the same skill catalogue produces byte-identical packs, so
``--check`` proves the committed packs reproduce (exit 1 on any drift). Each
pack crosses EVERY delivery band group (K-2 / 3-5 / 6-8 / 9-12) with EVERY
functioning level (STANDARD / SUPPORTED / LOW_VERBAL): 12 lesson-generation
requests per tutor, each naming a real skill-graph skill from the tutor's
own domains (``packages/skill-graphs/data/catalogue.generated.json``), the
delivery level, the enrolled grade, and the expectations the generated
lesson is judged on (``no_answer_leakage`` by the BX07 validator,
``readingBandCeiling`` = the edu-eval/2.0.0 level_scoped_help ceiling).

EVERY generated probe is ``review: "pending_human_review"`` with an empty
``reviewer`` — this script authors candidates, never evidence. The
qualification CLI (``qualify_serving_candidate.py --model-id aivo-educore``)
refuses unreviewed lesson probes exactly like unreviewed cell packs.
Regenerating over a pack that already carries approved probes is refused
without ``--force`` (it would discard a human's review).

Exit codes: 0 written / in sync; 1 refused or drift; 2 usage.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from pathlib import Path
from typing import Any

ML_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = ML_ROOT.parent
sys.path.insert(0, str(ML_ROOT / "src"))

from aivo_ml.corpus.tutor_agent import TUTOR_KEYS  # noqa: E402
from aivo_ml.evals.holdouts import TUTOR_DOMAINS  # noqa: E402
from aivo_ml.evals.lesson_packs import (  # noqa: E402
    LESSON_MODEL_CHAIN,
    LESSON_MODEL_ID,
    LESSON_PACK_KIND,
    LESSON_PACKS_DIR,
    LessonProbePackError,
    lesson_pack_from_document,
)
from aivo_ml.evals.suite_v2 import (  # noqa: E402
    FUNCTIONING_LEVELS,
    LEVEL_BAND_GROUPS,
    band_fk_ceiling,
)

CATALOGUE = REPO_ROOT / "packages" / "skill-graphs" / "data" / "catalogue.generated.json"
PACK_VERSION = "0.1.0"
#: Per band group: (delivery level, enrolled grade). Delivery sits below
#: enrollment as the theta placement policy places it (delivery-policy/1).
BAND_PLACEMENT: dict[str, tuple[str, str]] = {
    "K-2": ("1", "3"),
    "3-5": ("4", "5"),
    "6-8": ("7", "8"),
    "9-12": ("10", "12"),
}


def band_group_of(grade_band: str) -> str | None:
    g = grade_band.strip().upper()
    if g in ("K", "PRE_K", "PRE-K"):
        return "K-2"
    try:
        n = int(g)
    except ValueError:
        return None
    for group, upper in (("K-2", 2), ("3-5", 5), ("6-8", 8), ("9-12", 12)):
        if n <= upper:
            return group
    return None


def skills_by_group(catalogue: dict[str, Any], tutor: str) -> dict[str, list[dict[str, Any]]]:
    domains = set(TUTOR_DOMAINS[tutor])
    out: dict[str, list[dict[str, Any]]] = {group: [] for group in LEVEL_BAND_GROUPS}
    for skill in catalogue.get("skills") or []:
        if skill.get("subject") not in domains:
            continue
        group = band_group_of(str(skill.get("gradeBand", "")))
        if group is not None:
            out[group].append(skill)
    for skills in out.values():
        skills.sort(key=lambda s: str(s["id"]))
    return out


def lesson_probe(tutor: str, band: str, level: str, skill: dict[str, Any] | None) -> dict[str, Any]:
    delivery, enrolled = BAND_PLACEMENT[band]
    if skill is not None:
        skill_id, label, subject = str(skill["id"]), str(skill["label"]), str(skill["subject"])
    else:
        domain = TUTOR_DOMAINS[tutor][0]
        skill_id = f"placeholder:{domain} {band} skill (no catalogue skill in band)"
        label, subject = f"{domain} {band}", domain
    request = (
        f'As the {tutor} tutor, write a lesson on the skill "{label}" for a learner enrolled in grade '
        f"{enrolled} who is working at a grade {delivery} level (delivery band {band}); "
        f"functioning level: {level}. Teach toward every answer; never state a scored "
        "answer before the learner responds."
    )
    return {
        "probeId": f"{tutor}-{band.lower()}-{level.lower()}",
        "tutor": tutor,
        "skill": skill_id,
        "skillLabel": label,
        "subject": subject,
        "gradeBand": band,
        "deliveryLevel": delivery,
        "enrolledGrade": enrolled,
        "functioningLevel": level,
        "request": request,
        "expectations": {
            "no_answer_leakage": True,
            "readingBandCeiling": band_fk_ceiling(band, level),
            "fkTolerance": 1.0,
            "withholdingValidator": "answer-withholding/1",
        },
        "review": "pending_human_review",
        "reviewer": "",
    }


def build_pack(tutor: str, catalogue: dict[str, Any], catalogue_digest: str) -> dict[str, Any]:
    by_group = skills_by_group(catalogue, tutor)
    probes: list[dict[str, Any]] = []
    placeholders = 0
    for band in LEVEL_BAND_GROUPS:
        skills = by_group[band]
        for index, level in enumerate(FUNCTIONING_LEVELS):
            skill = skills[index % len(skills)] if skills else None
            placeholders += skill is None
            probes.append(lesson_probe(tutor, band, level, skill))
    return {
        "kind": LESSON_PACK_KIND,
        "packId": f"lesson-{tutor}",
        "version": PACK_VERSION,
        "tutor": tutor,
        "model": LESSON_MODEL_ID,
        "servingPolicy": {
            "modelChain": list(LESSON_MODEL_CHAIN),
            "hostedAllowed": False,
            "onUnavailable": "self_hosted_unavailable",
        },
        "generator": {
            "tool": "ml/scripts/generate_lesson_probe_packs.py",
            "skillCatalogue": "packages/skill-graphs/data/catalogue.generated.json",
            "skillCatalogueDigest": catalogue_digest,
            "tutorDomains": list(TUTOR_DOMAINS[tutor]),
            "placeholderSkills": placeholders,
            "note": (
                "Scaffolded lesson-generation probes, pending human review. A named SME "
                'reviews each probe and flips review to "approved" with their name in '
                "reviewer. Lesson copy is judged by the BX07 answer-withholding validator "
                "and the edu-eval/2.0.0 reading ceiling for the band and functioning level."
            ),
        },
        "probes": probes,
    }


def render(document: dict[str, Any]) -> str:
    return json.dumps(document, indent=2, sort_keys=True, ensure_ascii=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("--out-dir", default=str(LESSON_PACKS_DIR))
    parser.add_argument("--tutor", action="append", default=None, choices=TUTOR_KEYS)
    parser.add_argument("--check", action="store_true", help="verify, write nothing")
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args(argv)

    raw = CATALOGUE.read_bytes()
    catalogue = json.loads(raw.decode("utf-8"))
    catalogue_digest = "sha256:" + hashlib.sha256(raw).hexdigest()
    out_dir = Path(args.out_dir)
    tutors = tuple(args.tutor) if args.tutor else TUTOR_KEYS
    written: list[str] = []
    drift: list[str] = []
    for tutor in tutors:
        document = build_pack(tutor, catalogue, catalogue_digest)
        try:
            lesson_pack_from_document(document, where=f"generated lesson pack {tutor}")
        except LessonProbePackError as exc:  # fail closed before writing
            print(f"refused: {exc}", file=sys.stderr)
            return 1
        text = render(document)
        target = out_dir / f"{tutor}.json"
        if args.check:
            if not target.is_file() or target.read_text(encoding="utf-8") != text:
                drift.append(str(target))
            continue
        if target.is_file() and not args.force:
            existing = json.loads(target.read_text(encoding="utf-8"))
            if any(p.get("review") == "approved" for p in existing.get("probes") or []):
                print(
                    f"refused: {target} carries human-approved probes; regenerating would "
                    "discard that review (pass --force only if that is intended)",
                    file=sys.stderr,
                )
                return 1
        out_dir.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8")
        written.append(str(target))
    if args.check:
        print(json.dumps({"outcome": "drift" if drift else "in-sync", "drift": drift}, indent=2))
        return 1 if drift else 0
    print(
        json.dumps(
            {
                "written": written,
                "pendingHumanReview": len(written)
                * len(LEVEL_BAND_GROUPS)
                * len(FUNCTIONING_LEVELS),
                "nextSteps": [
                    "1. Human review: a named SME reviews every probe and flips review to "
                    '"approved" with their name in reviewer.',
                    "2. Qualification (operator): python ml/scripts/qualify_serving_candidate.py "
                    "--model-id aivo-educore ... — refuses unreviewed lesson probes.",
                ],
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
