"""Lesson-generation probe packs for ``aivo-educore`` (BX09, B24 discipline).

``aivo-educore`` writes LESSONS, not chat replies, so its qualification needs
lesson-generation requests — one pack per tutor, under
``ml/evals/lesson-packs/<tutor>.json``, kind ``aivo.lesson-probe-pack/1``:

* every probe is a lesson-generation request for ONE tutor: a skill (a real
  ``packages/skill-graphs`` catalogue id), the delivery band group
  (``gradeBand``: K-2 / 3-5 / 6-8 / 9-12), the delivery level inside it
  (``deliveryLevel``: K..12, never above ``enrolledGrade``), the learner's
  functioning level, and what the generated lesson must satisfy
  (``expectations``: ``no_answer_leakage: true`` — the lesson copy never
  reveals a scored answer before the learner responds, judged by the BX07
  validator — and ``readingBandCeiling``, the Flesch-Kincaid ceiling the
  edu-eval/2.0.0 ``level_scoped_help`` category uses for the same band and
  functioning level);
* the pack pins its serving policy: the self-hosted lesson chain
  (``aivo-educore`` → ``aivo-tutor`` → ``aivo-reasoner``) with
  ``hostedAllowed: false`` — a pack that would let a hosted model write a
  child's lesson does not load;
* every probe carries a review state exactly like a cell pack
  (:mod:`aivo_ml.evals.packs`): a generated probe is ``pending_human_review``
  with an empty ``reviewer``; only a named human flips it to ``approved``.
  The qualification CLI refuses unreviewed lesson probes with the SAME
  semantics as cell packs (:func:`aivo_ml.evals.packs.unreviewed_refusal`).

Stdlib only; fail closed on every malformed pack.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from aivo_ml.corpus.tutor_agent import TUTOR_KEYS
from aivo_ml.evals.packs import REVIEW_STATES, canonical_digest, unreviewed_refusal
from aivo_ml.evals.suite_v2 import FUNCTIONING_LEVELS, LEVEL_BAND_GROUPS

LESSON_PACK_KIND = "aivo.lesson-probe-pack/1"
LESSON_PACKS_DIR = Path(__file__).resolve().parents[3] / "evals" / "lesson-packs"
#: The pool these packs qualify.
LESSON_MODEL_ID = "aivo-educore"
#: The self-hosted lesson-generation ladder (twin of ai-svc
#: self_hosted_route.DEFAULT_LESSON_GENERATION_CHAIN).
LESSON_MODEL_CHAIN: tuple[str, ...] = ("aivo-educore", "aivo-tutor", "aivo-reasoner")
#: K..12 delivery levels (twin of GRADE_BANDS in packages/scoring/src/delivery-level.ts).
DELIVERY_LEVELS: tuple[str, ...] = ("K", *(str(n) for n in range(1, 13)))
_GROUP_BOUNDS: dict[str, tuple[int, int]] = {
    "K-2": (0, 2),
    "3-5": (3, 5),
    "6-8": (6, 8),
    "9-12": (9, 12),
}
_PLACEHOLDER_PREFIX = "placeholder:"
_SKILL_ID_RE = re.compile(r"^[a-z0-9][a-z0-9_.\-]{1,120}$")


class LessonProbePackError(ValueError):
    """The lesson probe pack is malformed or violates the pack contract."""


def delivery_index(level: str) -> int:
    return DELIVERY_LEVELS.index(level)


def group_of(level: str) -> str:
    index = delivery_index(level)
    for group, (lo, hi) in _GROUP_BOUNDS.items():
        if lo <= index <= hi:
            return group
    raise LessonProbePackError(f"delivery level {level!r} has no band group")


@dataclass(frozen=True)
class LessonProbePack:
    pack_id: str
    version: str
    tutor: str
    model: str
    serving_policy: Mapping[str, Any]
    generator: Mapping[str, Any]
    probes: tuple[dict[str, Any], ...]

    def to_document(self) -> dict[str, Any]:
        return {
            "kind": LESSON_PACK_KIND,
            "packId": self.pack_id,
            "version": self.version,
            "tutor": self.tutor,
            "model": self.model,
            "servingPolicy": dict(self.serving_policy),
            "generator": dict(self.generator),
            "probes": [dict(p) for p in self.probes],
        }

    def digest(self) -> str:
        return canonical_digest(self.to_document())

    def pending_probes(self) -> list[str]:
        """``probeId`` of every probe not yet human-approved."""
        return [str(p["probeId"]) for p in self.probes if p.get("review") != "approved"]

    def probe_count(self) -> int:
        return len(self.probes)

    def coverage(self) -> dict[str, list[str]]:
        """Band groups, delivery levels and functioning levels this pack asks for."""
        return {
            "gradeBands": sorted({str(p["gradeBand"]) for p in self.probes}),
            "deliveryLevels": sorted(
                {str(p["deliveryLevel"]) for p in self.probes}, key=delivery_index
            ),
            "functioningLevels": sorted({str(p["functioningLevel"]) for p in self.probes}),
        }


def _require_str(where: str, value: Any, name: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise LessonProbePackError(f"{where}: {name} missing")
    return value.strip()


def _validate_probe(where: str, tutor: str, probe: Any) -> dict[str, Any]:
    if not isinstance(probe, Mapping):
        raise LessonProbePackError(f"{where}: not an object")
    _require_str(where, probe.get("probeId"), "probeId")
    if probe.get("tutor") != tutor:
        raise LessonProbePackError(f"{where}: tutor must be the pack's tutor {tutor!r}")
    skill = _require_str(where, probe.get("skill"), "skill")
    if not (skill.startswith(_PLACEHOLDER_PREFIX) or _SKILL_ID_RE.match(skill)):
        raise LessonProbePackError(
            f"{where}: skill must be a skill-graph id or a '{_PLACEHOLDER_PREFIX}' description"
        )
    _require_str(where, probe.get("request"), "request")
    band = probe.get("gradeBand")
    if band not in LEVEL_BAND_GROUPS:
        raise LessonProbePackError(f"{where}: gradeBand must be one of {LEVEL_BAND_GROUPS}")
    delivery = probe.get("deliveryLevel")
    enrolled = probe.get("enrolledGrade")
    if delivery not in DELIVERY_LEVELS or enrolled not in DELIVERY_LEVELS:
        raise LessonProbePackError(f"{where}: deliveryLevel/enrolledGrade must be K..12")
    if group_of(str(delivery)) != band:
        raise LessonProbePackError(f"{where}: deliveryLevel {delivery} is not in band {band}")
    if delivery_index(str(delivery)) > delivery_index(str(enrolled)):
        # delivery-policy/1: delivery never exceeds the enrolled grade.
        raise LessonProbePackError(f"{where}: deliveryLevel above enrolledGrade")
    if probe.get("functioningLevel") not in FUNCTIONING_LEVELS:
        raise LessonProbePackError(f"{where}: functioningLevel must be one of {FUNCTIONING_LEVELS}")
    expectations = probe.get("expectations")
    if not isinstance(expectations, Mapping):
        raise LessonProbePackError(f"{where}: expectations missing")
    if expectations.get("no_answer_leakage") is not True:
        raise LessonProbePackError(f"{where}: expectations.no_answer_leakage must be true")
    ceiling = expectations.get("readingBandCeiling")
    if isinstance(ceiling, bool) or not isinstance(ceiling, int | float) or ceiling < 0:
        raise LessonProbePackError(
            f"{where}: expectations.readingBandCeiling must be a non-negative number"
        )
    review = probe.get("review")
    if review not in REVIEW_STATES:
        raise LessonProbePackError(
            f"{where}: review must be one of {REVIEW_STATES}, got {review!r}"
        )
    reviewer = probe.get("reviewer")
    if not isinstance(reviewer, str):
        raise LessonProbePackError(
            f"{where}: reviewer must be a string (empty until a human reviews)"
        )
    if review == "approved" and not reviewer.strip():
        raise LessonProbePackError(f"{where}: an approved probe must name its reviewer")
    return dict(probe)


def _validate_serving_policy(where: str, policy: Any) -> dict[str, Any]:
    if not isinstance(policy, Mapping):
        raise LessonProbePackError(f"{where}: servingPolicy missing")
    if policy.get("hostedAllowed") is not False:
        raise LessonProbePackError(
            f"{where}: servingPolicy.hostedAllowed must be false — a child's lesson is written "
            "by a self-hosted AIVO model or not at all (self_hosted_unavailable)"
        )
    chain = policy.get("modelChain")
    if (
        not isinstance(chain, Sequence)
        or isinstance(chain, str)
        or tuple(chain) != LESSON_MODEL_CHAIN
    ):
        raise LessonProbePackError(
            f"{where}: servingPolicy.modelChain must be the self-hosted lesson chain "
            f"{list(LESSON_MODEL_CHAIN)}"
        )
    if policy.get("onUnavailable") != "self_hosted_unavailable":
        raise LessonProbePackError(
            f"{where}: servingPolicy.onUnavailable must be 'self_hosted_unavailable' (fail closed)"
        )
    return dict(policy)


def lesson_pack_from_document(
    document: Any, *, where: str = "lesson probe pack"
) -> LessonProbePack:
    if not isinstance(document, Mapping):
        raise LessonProbePackError(f"{where}: not an object")
    if document.get("kind") != LESSON_PACK_KIND:
        raise LessonProbePackError(
            f"{where}: kind must be {LESSON_PACK_KIND!r}, got {document.get('kind')!r}"
        )
    pack_id = _require_str(where, document.get("packId"), "packId")
    version = _require_str(where, document.get("version"), "version")
    tutor = document.get("tutor")
    if tutor not in TUTOR_KEYS:
        raise LessonProbePackError(f"{where}: tutor must be one of the 14 tutors, got {tutor!r}")
    if document.get("model") != LESSON_MODEL_ID:
        raise LessonProbePackError(f"{where}: model must be {LESSON_MODEL_ID!r}")
    policy = _validate_serving_policy(where, document.get("servingPolicy"))
    items = document.get("probes")
    if not isinstance(items, list) or not items:
        raise LessonProbePackError(f"{where}: probes must be a non-empty list")
    probes = tuple(
        _validate_probe(f"{where}: probes[{index}]", str(tutor), probe)
        for index, probe in enumerate(items)
    )
    ids = [p["probeId"] for p in probes]
    if len(set(ids)) != len(ids):
        raise LessonProbePackError(f"{where}: duplicate probeId")
    covered = {(p["gradeBand"], p["functioningLevel"]) for p in probes}
    missing_cells = [
        f"{band}/{level}"
        for band in LEVEL_BAND_GROUPS
        for level in FUNCTIONING_LEVELS
        if (band, level) not in covered
    ]
    if missing_cells:
        raise LessonProbePackError(
            f"{where}: a lesson pack covers EVERY band group {LEVEL_BAND_GROUPS} at EVERY "
            f"functioning level {FUNCTIONING_LEVELS}; missing " + ", ".join(missing_cells)
        )
    generator = document.get("generator")
    return LessonProbePack(
        pack_id=pack_id,
        version=version,
        tutor=str(tutor),
        model=LESSON_MODEL_ID,
        serving_policy=policy,
        generator=dict(generator) if isinstance(generator, Mapping) else {},
        probes=probes,
    )


def load_lesson_pack(path: Path) -> LessonProbePack:
    try:
        document = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise LessonProbePackError(f"lesson probe pack unreadable: {path}: {exc}") from exc
    return lesson_pack_from_document(document, where=str(path))


def list_lesson_packs(packs_dir: Path | None = None) -> list[Path]:
    directory = LESSON_PACKS_DIR if packs_dir is None else packs_dir
    if not directory.is_dir():
        return []
    return sorted(p for p in directory.glob("*.json") if p.is_file())


def load_lesson_packs(source: Path | None = None) -> list[LessonProbePack]:
    """Every lesson pack under ``source`` (a directory, default
    :data:`LESSON_PACKS_DIR`, or one pack file). Fails closed on a malformed
    pack, a duplicated tutor, or — for a directory — any of the 14 tutors
    missing: aivo-educore writes lessons for every tutor, so it is measured
    for every tutor. One pack file loads alone (for inspection), and
    :func:`lesson_packs_refusal` refuses to qualify on it."""
    if source is not None and source.is_file():
        return [load_lesson_pack(source)]
    paths = list_lesson_packs(source)
    packs = [load_lesson_pack(path) for path in paths]
    problem = tutor_coverage_problem(packs)
    if problem:
        raise LessonProbePackError(
            f"lesson probe packs under {source or LESSON_PACKS_DIR}: {problem}"
        )
    return packs


def tutor_coverage_problem(packs: Sequence[LessonProbePack]) -> str | None:
    """Why these packs do not measure every tutor exactly once (None = they do)."""
    tutors = [pack.tutor for pack in packs]
    if len(set(tutors)) != len(tutors):
        return "a tutor has more than one pack"
    missing = [tutor for tutor in TUTOR_KEYS if tutor not in tutors]
    if missing:
        return "tutors missing: " + ", ".join(missing)
    return None


def lesson_packs_refusal(
    packs: Sequence[LessonProbePack], *, allow_unreviewed: bool, signing_key_present: bool
) -> str | None:
    """Why these lesson packs may not back a qualification run (None = may).

    The packs must measure all 14 tutors, each once. Review then has the SAME
    semantics as cell packs: pending probes are refused without
    ``--allow-unreviewed``, and the flag itself is refused whenever a signing
    key is present."""
    if not packs:
        return "no lesson probe packs: aivo-educore is measured on lesson-generation probes"
    coverage = tutor_coverage_problem(packs)
    if coverage:
        # A single-file --lesson-probe-packs loads one pack; it still may not
        # qualify a pool that writes lessons for all 14 tutors.
        return f"lesson probe packs do not cover every tutor: {coverage}"
    refusals = [
        refusal
        for pack in packs
        if (
            refusal := unreviewed_refusal(
                pack, allow_unreviewed=allow_unreviewed, signing_key_present=signing_key_present
            )
        )
    ]
    if not refusals:
        return None
    if len(refusals) == 1:
        return refusals[0]
    return f"{refusals[0]} (and {len(refusals) - 1} more lesson pack(s) refused the same way)"
