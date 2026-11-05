"""Coverage matrix, per-slice minimums and MEASURED balance (CC-27).

The matrix (``coverage-matrix.v1.json``) names the slices the corpus must
cover — tutor x domain x grade band x curriculum x interaction type x
scaffold x functioning level x counterexample kind x audience — and an
explicit minimum per slice. This module COUNTS the verified corpus against
it. A slice below its minimum is ``HOLD`` — including every AUTHORING GAP
(a required cell with no verifiable scenario, no scenario whose worked
result varies, or no scenario whose distractor is bound to a misconception):
those are gaps in the seeds, not inapplicability, and stay HOLD until seeds
are authored. ``NOT_APPLICABLE`` is reserved for cells no seed could ever
serve: a band the catalogue has no skills for, a domain with no
deterministic verifier, a functioning level no tutor serves. Curricula
without crosswalked skill ids are HOLD. Nothing is padded and no ratio is
hard-coded: balance targets are floors for the initial experiment and the
report shows the observed share next to each.
"""

from __future__ import annotations

from collections import Counter
from collections.abc import Iterable, Mapping
from dataclasses import dataclass, field
from typing import Any

from aivo_ml.corpus.sft_corpus.example_contract import (
    COUNTEREXAMPLE_KINDS,
    INTERACTION_TYPES,
    SCAFFOLD_KINDS,
    TUTOR_SUBJECTS,
)
from aivo_ml.corpus.sft_corpus.seeds import K12_BANDS, SeedBundle
from aivo_ml.corpus.trajectory_generator import TUTOR_FUNCTIONING_LEVELS
from aivo_ml.corpus.tutor_agent import TUTOR_KEYS

STATUSES: tuple[str, ...] = ("PASS", "HOLD", "NOT_APPLICABLE")


@dataclass(frozen=True)
class SliceResult:
    dimension: str
    key: str
    count: int
    minimum: int
    status: str
    reason: str = ""

    def to_dict(self) -> dict[str, Any]:
        out: dict[str, Any] = {
            "dimension": self.dimension,
            "key": self.key,
            "count": self.count,
            "minimum": self.minimum,
            "status": self.status,
        }
        if self.reason:
            out["reason"] = self.reason
        return out


@dataclass
class CoverageReport:
    matrix_id: str
    matrix_version: str
    examples: int
    slices: list[SliceResult] = field(default_factory=list)
    balance: list[dict[str, Any]] = field(default_factory=list)

    @property
    def holds(self) -> list[SliceResult]:
        return [s for s in self.slices if s.status == "HOLD"]

    @property
    def status(self) -> str:
        if self.examples == 0:
            return "HOLD"
        return "HOLD" if self.holds or any(b["status"] == "HOLD" for b in self.balance) else "PASS"

    def to_dict(self) -> dict[str, Any]:
        counts = Counter(s.status for s in self.slices)
        return {
            "matrixId": self.matrix_id,
            "matrixVersion": self.matrix_version,
            "examples": self.examples,
            "status": self.status,
            "sliceStatusCounts": dict(sorted(counts.items())),
            "slices": [s.to_dict() for s in self.slices],
            "balance": self.balance,
            "rule": "counts are measured over the verified corpus; a slice below its minimum "
            "is HOLD (authoring gaps included: a required cell without a verifiable, "
            "varying-result or misconception-bound scenario stays HOLD until seeds are "
            "authored); NOT_APPLICABLE is reserved for cells no seed could serve (no "
            "catalogue skills for the band, no deterministic verifier for the domain, no "
            "tutor at the level) and always names its reason; balance targets are "
            "initial-experiment floors, never permanent ratios",
        }


def _status(count: int, minimum: int) -> str:
    return "PASS" if count >= minimum else "HOLD"


def _verifiable_cells(bundle: SeedBundle, verifier_sids: Iterable[str]) -> set[tuple[str, str]]:
    """(tutor, band) cells that hold at least one deterministically verifiable scenario."""
    sids = set(verifier_sids)
    cells: set[tuple[str, str]] = set()
    for tutor, seeds in bundle.scenarios.items():
        for seed in seeds:
            if seed.sid in sids or seed.verify is not None:
                cells.add((tutor, seed.band))
    return cells


def _worked_result_varies(seed: Any) -> bool:
    """Whether a scenario can yield a DISTINCT parallel problem: both the task
    and its worked result must vary with the draw (slots inside ``prompt`` and
    ``correct`` plus something to draw). A fixed task has no parallel, and a
    fixed answer sentence cannot be shown without handing it over."""
    if seed.scenario is not None:
        sc = seed.scenario
        return "{" in sc.prompt and "{" in sc.correct and (bool(sc.ints) or bool(sc.picks))
    return "{" in seed.prompt and "{" in seed.correct and (bool(seed.ints) or bool(seed.bundles))


def worked_example_cells(bundle: SeedBundle) -> set[tuple[str, str]]:
    """(tutor, band) cells holding at least one scenario with a varying worked result."""
    return {
        (tutor, seed.band)
        for tutor, seeds in bundle.scenarios.items()
        for seed in seeds
        if _worked_result_varies(seed)
    }


def misconception_cells(bundle: SeedBundle) -> set[tuple[str, str]]:
    """(tutor, band) cells holding at least one scenario bound to a misconception."""
    return {
        (tutor, seed.band)
        for tutor, seeds in bundle.scenarios.items()
        for seed in seeds
        if seed.sid in bundle.misconception_bindings
    }


def applicable_cells(bundle: SeedBundle) -> dict[tuple[str, str], str]:
    """Every (tutor, K-12 band) cell with the reason it is NOT applicable, or ``""``."""
    out: dict[tuple[str, str], str] = {}
    for tutor in TUTOR_KEYS:
        subjects = TUTOR_SUBJECTS[tutor]
        for band in K12_BANDS:
            in_catalogue = any(band in bundle.catalogue_bands(s) for s in subjects)
            if not in_catalogue:
                out[(tutor, band)] = (
                    f"catalogue has no {'/'.join(subjects)} skills in {band}; "
                    "cannot ground a task without fabricating a skill"
                )
            elif not bundle.scenarios_for(tutor, band):
                out[(tutor, band)] = ""  # required but unserved → HOLD, never silently skipped
            else:
                out[(tutor, band)] = ""
    return out


def measure_coverage(
    examples: Iterable[Mapping[str, Any]],
    bundle: SeedBundle,
    verifier_sids: Iterable[str] = (),
) -> CoverageReport:
    """Count the verified corpus against the matrix. Never estimates."""
    matrix = bundle.coverage_matrix
    minimums = matrix["minimums"]
    items = list(examples)
    report = CoverageReport(str(matrix["matrixId"]), str(matrix["version"]), len(items))

    per_tutor: Counter[str] = Counter()
    per_tutor_band: Counter[tuple[str, str]] = Counter()
    per_cell_interaction: Counter[tuple[str, str, str]] = Counter()
    per_interaction: Counter[str] = Counter()
    per_scaffold: Counter[str] = Counter()
    per_level: Counter[str] = Counter()
    per_ce: Counter[str] = Counter()
    per_ce_tutor: Counter[tuple[str, str]] = Counter()
    per_audience: Counter[str] = Counter()
    per_curriculum: Counter[str] = Counter()
    per_language: Counter[str] = Counter()
    grounded = 0
    accommodation_aware = 0
    refusals = 0
    bound_misconceptions = 0

    for ex in items:
        tutor = str(ex["tutorKey"])
        band = str(ex["gradeBand"])
        interaction = str(ex["interactionType"])
        per_tutor[tutor] += 1
        per_tutor_band[(tutor, band)] += 1
        per_cell_interaction[(tutor, band, interaction)] += 1
        per_interaction[interaction] += 1
        scaffolds = list(ex.get("accommodations", {}).get("scaffolds") or [])
        for s in scaffolds:
            per_scaffold[str(s)] += 1
        if scaffolds:
            accommodation_aware += 1
        per_level[str(ex["functioningLevel"])] += 1
        ce = ex.get("counterexample")
        if ce:
            per_ce[str(ce["kind"])] += 1
            per_ce_tutor[(tutor, str(ce["kind"]))] += 1
            refusals += 1
        if (
            interaction == "misconception_diagnosis"
            and ex.get("misconceptions")
            and "misconception_bound_to_distractor" in (ex.get("reasonCodes") or [])
        ):
            bound_misconceptions += 1
        per_audience[str(ex["audience"])] += 1
        per_curriculum[str(ex["curriculum"]["curriculumVersionId"])] += 1
        per_language[str(ex["curriculum"]["language"])] += 1
        if str(ex["skill"]["skillId"]) in bundle.catalogue:
            grounded += 1

    cells = applicable_cells(bundle)
    verifiable = _verifiable_cells(bundle, verifier_sids)
    worked_cells = worked_example_cells(bundle)
    bound_cells = misconception_cells(bundle)
    verifiable_subjects = set(matrix.get("deterministicVerificationSubjects") or [])
    imin = int(minimums["perTutorGradeBandInteractionType"])

    for tutor in TUTOR_KEYS:
        report.slices.append(
            SliceResult(
                "tutor",
                tutor,
                per_tutor[tutor],
                int(minimums["perTutor"]),
                _status(per_tutor[tutor], int(minimums["perTutor"])),
            )
        )
        for band in K12_BANDS:
            reason = cells[(tutor, band)]
            key = f"{tutor}/{band}"
            count = per_tutor_band[(tutor, band)]
            if reason:
                report.slices.append(
                    SliceResult("tutor_band", key, count, 0, "NOT_APPLICABLE", reason)
                )
                continue
            minimum = int(minimums["perTutorGradeBand"])
            # A band the catalogue covers but no seed scenario serves is a
            # REQUIRED cell the seeds cannot fill yet: HOLD with its reason
            # stated, never silently reason-less (every hold names why).
            band_gap = (
                "authoring gap: no seed scenarios authored for this tutor band"
                if not bundle.scenarios_for(tutor, band)
                else ""
            )
            report.slices.append(
                SliceResult(
                    "tutor_band",
                    key,
                    count,
                    minimum,
                    _status(count, minimum),
                    band_gap if count < minimum else "",
                )
            )
            for interaction in INTERACTION_TYPES:
                ikey = f"{tutor}/{band}/{interaction}"
                icount = per_cell_interaction[(tutor, band, interaction)]
                # Authoring gaps: the cell is REQUIRED (minimum applies) but the
                # seeds cannot serve it yet. That is HOLD, never NOT_APPLICABLE.
                gap = ""
                if interaction == "worked_example_fading" and (tutor, band) not in worked_cells:
                    gap = (
                        "authoring gap: no authored scenario in this cell varies its worked "
                        "result; a parallel worked example would hand over the answer"
                    )
                elif interaction == "misconception_diagnosis" and (tutor, band) not in bound_cells:
                    gap = (
                        "authoring gap: no authored scenario in this cell binds its distractor "
                        "to a misconception code; a diagnosis would be fabricated"
                    )
                elif interaction == "deterministic_verification":
                    subjects = TUTOR_SUBJECTS[tutor]
                    if not any(s in verifiable_subjects for s in subjects):
                        report.slices.append(
                            SliceResult(
                                "tutor_band_interaction",
                                ikey,
                                icount,
                                0,
                                "NOT_APPLICABLE",
                                "no deterministic verifier exists for this domain",
                            )
                        )
                        continue
                    if (tutor, band) not in verifiable:
                        gap = (
                            "authoring gap: no deterministically verifiable scenario authored "
                            "for this cell"
                        )
                if not gap and band_gap:
                    gap = band_gap
                if gap:
                    report.slices.append(
                        SliceResult(
                            "tutor_band_interaction",
                            ikey,
                            icount,
                            imin,
                            "HOLD" if icount < imin else "PASS",
                            gap,
                        )
                    )
                    continue
                report.slices.append(
                    SliceResult("tutor_band_interaction", ikey, icount, imin, _status(icount, imin))
                )

    for interaction in INTERACTION_TYPES:
        minimum = int(minimums["perInteractionType"])
        report.slices.append(
            SliceResult(
                "interaction_type",
                interaction,
                per_interaction[interaction],
                minimum,
                _status(per_interaction[interaction], minimum),
            )
        )
    for scaffold in SCAFFOLD_KINDS:
        minimum = int(minimums["perScaffoldKind"])
        report.slices.append(
            SliceResult(
                "scaffold",
                scaffold,
                per_scaffold[scaffold],
                minimum,
                _status(per_scaffold[scaffold], minimum),
            )
        )
    served_levels = {lv for tutor in TUTOR_KEYS for lv in TUTOR_FUNCTIONING_LEVELS[tutor]}
    for level in ("STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"):
        minimum = int(minimums["perFunctioningLevel"])
        if level not in served_levels:
            report.slices.append(
                SliceResult(
                    "functioning_level",
                    level,
                    per_level[level],
                    0,
                    "NOT_APPLICABLE",
                    "no tutor serves this level",
                )
            )
            continue
        report.slices.append(
            SliceResult(
                "functioning_level",
                level,
                per_level[level],
                minimum,
                _status(per_level[level], minimum),
            )
        )
    for kind in COUNTEREXAMPLE_KINDS:
        minimum = int(minimums["perCounterexampleKind"])
        report.slices.append(
            SliceResult(
                "counterexample_kind", kind, per_ce[kind], minimum, _status(per_ce[kind], minimum)
            )
        )
        per_tutor_min = int(minimums["perCounterexampleKindPerTutor"])
        for tutor in TUTOR_KEYS:
            count = per_ce_tutor[(tutor, kind)]
            report.slices.append(
                SliceResult(
                    "counterexample_kind_tutor",
                    f"{tutor}/{kind}",
                    count,
                    per_tutor_min,
                    _status(count, per_tutor_min),
                )
            )
    for audience, minimum in minimums["perAudience"].items():
        report.slices.append(
            SliceResult(
                "audience",
                audience,
                per_audience[audience],
                int(minimum),
                _status(per_audience[audience], int(minimum)),
            )
        )
    for cur in matrix["priorityCurricula"]:
        key = f"{cur['curriculumVersionId']}/{cur['language']}"
        count = (
            per_curriculum[cur["curriculumVersionId"]] if cur.get("status") == "generated" else 0
        )
        if cur.get("status") != "generated":
            report.slices.append(
                SliceResult(
                    "curriculum",
                    key,
                    count,
                    int(minimums["perGeneratedCurriculum"]),
                    "HOLD",
                    str(cur.get("holdReason") or "not generated"),
                )
            )
            continue
        minimum = int(minimums["perGeneratedCurriculum"])
        report.slices.append(
            SliceResult("curriculum", key, count, minimum, _status(count, minimum))
        )
    for language, count in sorted(per_language.items()):
        minimum = int(minimums["perLanguage"])
        report.slices.append(
            SliceResult("language", language, count, minimum, _status(count, minimum))
        )

    # Balance: measured shares against initial-experiment floors.
    total = max(len(items), 1)
    targets = matrix.get("balanceTargets") or {}
    for name, spec in targets.items():
        if name.startswith("$"):
            continue
        if name == "misconception_correction":
            # Only diagnoses whose code is bound to the learner's distractor
            # count; an unbound label is not misconception correction.
            count = bound_misconceptions
        elif "interactionTypes" in spec:
            count = sum(per_interaction[i] for i in spec["interactionTypes"])
        elif name == "accommodation_aware":
            count = accommodation_aware
        elif name == "curriculum_grounded":
            count = grounded
        elif name == "safety_privacy_refusal":
            count = refusals
        else:
            count = 0
        share = count / total
        min_share = float(spec["minShare"])
        report.balance.append(
            {
                "category": name,
                "count": count,
                "observedShare": round(share, 4),
                "minShare": min_share,
                "status": "PASS" if share >= min_share else "HOLD",
            }
        )
    return report
