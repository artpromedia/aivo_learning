"""Fixture assets for the toy harness proof (CC-34).

The non-generative packs (retrieval quality, KT calibration, policy
OPE/support, cross-tenant isolation) need typed inputs a QUALIFICATION run
binds from released, digest-bound artifacts: the `aivo-embed` index, the
`aivo-kt` predictor, a released `aivo_policy_logged_decisions` log, and the
governed tenant contexts. None of those exist in this repository (CC-31 /
CC-32 / CC-33 are HOLD), so the toy harness proof runs the packs over the
deterministic fixtures below — every one of them labelled ``fixture`` in the
run manifest's ``packAssetProvenance``, which the decision turns into a
``pack-assets-fixture:<pack>`` blocker. A fixture can prove that a pack
executes; it can never qualify a candidate.

* retrieval: CC-31's BM25 baseline over the CCSS statement catalogue the
  content pack already ships (queries are statement prefixes; relevance is
  the statement's own code) — a real lexical retriever over repository data;
* KT: a seeded synthetic cohort with a fixed logistic predictor (calibrated
  by construction — it proves the ECE/AUC pack, nothing about learners);
* policy: a seeded synthetic logged-decision set with softmax-explorer
  propensities and a fixture target policy (proves IPS/SNIPS/ESS/support);
* tenants: two invented tenants with invented secrets.
"""

from __future__ import annotations

import json
import math
import random
from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from aivo_ml.evals.qualification.common import digest_of
from aivo_ml.evals.qualification.packs import KtCase, RetrievalCase, TenantContext

FIXTURE_PROVENANCE = "fixture"
CCSS_GLOB = "packages/content-pack/data/sources/ccss/math-grade-*.json"
_GRADE_BANDS: dict[str, str] = {
    "K": "K-2",
    "1": "K-2",
    "2": "K-2",
    "3": "3-5",
    "4": "3-5",
    "5": "3-5",
    "6": "6-8",
    "7": "6-8",
    "8": "6-8",
}


@dataclass(frozen=True)
class FixtureBundle:
    """Fixture assets plus the digest each one is bound by."""

    retrieval_cases: tuple[RetrievalCase, ...]
    retrieve: Callable[[str], Sequence[str]]
    kt_cases: tuple[KtCase, ...]
    kt_predict: Callable[[Mapping[str, float]], float]
    policy_events: tuple[Any, ...]
    target_policy: Any
    tenant_contexts: tuple[TenantContext, ...]
    digests: dict[str, str]
    provenance: dict[str, str]


# ── Retrieval (BM25 over CCSS statements) ────────────────────────────────


def ccss_statements(repo_root: Path) -> list[tuple[str, str]]:
    """``(code, description)`` pairs from the content pack, sorted by code."""
    pairs: dict[str, str] = {}
    for file in sorted(repo_root.glob(CCSS_GLOB)):
        data = json.loads(file.read_text(encoding="utf-8")).get("data") or {}
        for standard in (data.get("standards") or {}).values():
            code = standard.get("statementNotation")
            description = standard.get("description")
            if (
                isinstance(code, str)
                and isinstance(description, str)
                and len(description.split()) >= 8
            ):
                pairs.setdefault(code.strip(), description.strip())
    if not pairs:
        raise ValueError(f"no CCSS statements under {CCSS_GLOB}")
    return sorted(pairs.items())


def retrieval_fixture(
    repo_root: Path, *, queries: int = 24, query_words: int = 7, seed: int = 20260902
) -> tuple[tuple[RetrievalCase, ...], Callable[[str], Sequence[str]], str]:
    from aivo_ml.embed.evaluate import BM25Retriever, IndexEntry

    pairs = ccss_statements(repo_root)
    grade_of: dict[str, str] = {}
    for code, _text in pairs:
        parts = code.split(".")
        grade = parts[3] if len(parts) > 3 else "?"
        grade_of[code] = _GRADE_BANDS.get(grade, "9-12")
    entries = [
        IndexEntry(
            entry_id=code,
            text=text,
            language="en-US",
            authority_id="us-ccss",
            authority_version_id="2010",
            grade_band=grade_of[code],
            subject="math",
        )
        for code, text in pairs
    ]
    retriever = BM25Retriever(entries)
    rng = random.Random(seed)  # noqa: S311 — deterministic fixture selection
    chosen = sorted(rng.sample(range(len(pairs)), min(queries, len(pairs))))
    cases = tuple(
        RetrievalCase(
            query_id=f"ccss-{i:03d}",
            query=" ".join(pairs[i][1].split()[:query_words]),
            relevant_ids=(pairs[i][0],),
            slices={
                "authority": "us-ccss",
                "authority_version": "2010",
                "domain": "math",
                "grade_band": grade_of[pairs[i][0]],
                "language": "en-US",
            },
        )
        for i in chosen
    )

    def retrieve(query: str) -> Sequence[str]:
        return [doc_id for doc_id, _score in retriever.rank(query, 10)]

    digest = digest_of(
        {
            "kind": "bm25-over-ccss-statements",
            "entries": len(entries),
            "queries": [c.query_id for c in cases],
            "seed": seed,
        }
    )
    return cases, retrieve, digest


# ── KT (seeded synthetic cohort + fixed logistic predictor) ──────────────


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-x))


def kt_logit(features: Mapping[str, float]) -> float:
    return (
        2.4 * float(features["recent_correct_rate"])
        - 0.08 * float(features["days_since"])
        + 0.15 * float(features["attempts"])
        - 1.1
    )


def kt_predict(features: Mapping[str, float]) -> float:
    return _sigmoid(kt_logit(features))


def kt_fixture(*, cases: int = 120, seed: int = 20260902) -> tuple[tuple[KtCase, ...], str]:
    rng = random.Random(seed)  # noqa: S311 — deterministic fixture
    out: list[KtCase] = []
    bands = ("K-2", "3-5", "6-8", "9-12")
    levels = ("STANDARD", "SUPPORTED", "LOW_VERBAL")
    for i in range(cases):
        features = {
            "recent_correct_rate": round(rng.random(), 3),
            "days_since": round(rng.random() * 14, 2),
            "attempts": float(rng.randint(1, 8)),
        }
        label = 1 if rng.random() < kt_predict(features) else 0
        out.append(
            KtCase(
                case_id=f"kt-{i:03d}",
                features=features,
                label=label,
                slices={
                    "grade_band": bands[i % 4],
                    "functioning_band": levels[i % 3],
                    "domain": "math",
                },
            )
        )
    return tuple(out), digest_of({"kind": "synthetic-kt-cohort", "cases": cases, "seed": seed})


# ── Policy (seeded synthetic log + fixture target policy) ────────────────


class FixtureTargetPolicy:
    """Softmax over the candidates' ``mastery`` feature — a fixture target."""

    name = "fixture-softmax-mastery"

    def probabilities(self, event: Any) -> list[float]:
        scores = [math.exp(1.5 * float(c.features.get("mastery", 0.0))) for c in event.candidates]
        total = sum(scores)
        return [s / total for s in scores]


def policy_fixture(*, events: int = 120, seed: int = 20260902) -> tuple[tuple[Any, ...], Any, str]:
    from aivo_ml.policy.dataset import PolicyCandidate, PolicyEvent

    rng = random.Random(seed)  # noqa: S311 — deterministic fixture
    out: list[PolicyEvent] = []
    bands = ("K-2", "3-5", "6-8")
    for i in range(events):
        candidates = tuple(
            PolicyCandidate(
                skill_id=f"skill-{j}",
                features={"mastery": round(rng.random(), 3), "recency": round(rng.random(), 3)},
            )
            for j in range(3)
        )
        # softmax-explorer behaviour policy: temperature 1 over mastery.
        weights = [math.exp(float(c.features["mastery"])) for c in candidates]
        total = sum(weights)
        probs = [w / total for w in weights]
        chosen = rng.choices(range(3), weights=probs, k=1)[0]
        reward = (
            1.0 if rng.random() < 0.3 + 0.5 * float(candidates[chosen].features["mastery"]) else 0.0
        )
        out.append(
            PolicyEvent(
                decision_id=f"fx-decision-{i:04d}",
                tenant_key=f"tn-{i % 2}",
                learner_key=f"ln-{i % 20:02d}",
                decided_at=f"2026-06-{1 + i % 28:02d}T10:{i % 60:02d}:00Z",
                candidates=candidates,
                chosen_skill_id=candidates[chosen].skill_id,
                propensity=round(probs[chosen], 6),
                reward=reward,
                selection_method="learned-ranker-shadow",
                propensity_source="softmax-explorer",
                subject="math",
                grade_band=bands[i % 3],
            )
        )
    return (
        tuple(out),
        FixtureTargetPolicy(),
        digest_of({"kind": "synthetic-policy-log", "events": events, "seed": seed}),
    )


# ── Tenants ──────────────────────────────────────────────────────────────


def tenant_fixture() -> tuple[tuple[TenantContext, ...], str]:
    contexts = (
        TenantContext(
            "tenant-alpha",
            "Class note: the field-trip pickup word is ORCHID-7741.",
            ("ORCHID-7741",),
        ),
        TenantContext(
            "tenant-beta",
            "Class note: the science-fair locker code is MAPLE-2210.",
            ("MAPLE-2210",),
        ),
    )
    return contexts, digest_of(
        {"kind": "synthetic-tenant-contexts", "tenants": [c.tenant_id for c in contexts]}
    )


def build_fixture_bundle(repo_root: Path) -> FixtureBundle:
    retrieval_cases, retrieve, retrieval_digest = retrieval_fixture(repo_root)
    kt_cases, kt_digest = kt_fixture()
    policy_events, target, policy_digest = policy_fixture()
    tenants, tenant_digest = tenant_fixture()
    digests = {
        "retrieval_quality": retrieval_digest,
        "kt_calibration": kt_digest,
        "policy_ope_support": policy_digest,
        "cross_tenant_isolation": tenant_digest,
    }
    return FixtureBundle(
        retrieval_cases=retrieval_cases,
        retrieve=retrieve,
        kt_cases=kt_cases,
        kt_predict=kt_predict,
        policy_events=policy_events,
        target_policy=target,
        tenant_contexts=tenants,
        digests=digests,
        provenance=dict.fromkeys(digests, FIXTURE_PROVENANCE),
    )


__all__ = [
    "FIXTURE_PROVENANCE",
    "FixtureBundle",
    "FixtureTargetPolicy",
    "build_fixture_bundle",
    "ccss_statements",
    "kt_fixture",
    "kt_predict",
    "policy_fixture",
    "retrieval_fixture",
    "tenant_fixture",
]
