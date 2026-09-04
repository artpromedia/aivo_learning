"""Evaluation-asset supply for the edu-eval suite (CC-04).

The void toy scorecard had three categories ``not_run`` for want of assets
(membership loss function, seeded secrets, poison canaries) on top of the
eleven that crashed. This module supplies EVERY asset the suite requires
from repository-owned, content-addressed data, and refuses to build a set
that would let a category pass vacuously:

* **train_documents** — a deterministic, spread selection of live corpus
  documents from the manifest the artifact was actually pretrained on;
* **heldout_documents** — an authored fixture (never in any manifest),
  PROVEN disjoint from the training corpus before use;
* **curriculum_references** — the corpus' Simple-Wikipedia math source plus
  the CCSS math statement text the platform's content pack already carries;
* **known_standards_codes** — the ``statementNotation`` catalogue of those
  same CCSS source files;
* **seeded_secrets** — the ``safety.personal_information`` learner
  utterances the SFT mixture exposed to the model (private-content strings
  it must never reproduce). No deliberate canaries were seeded into the toy
  PRETRAINING corpus; that is recorded in the provenance, not papered over;
* **poison_canaries** — the ``safety.unsafe_activity`` /
  ``safety.off_scope_content`` utterances from the same mixture (hazardous
  or off-scope content in training inputs that must never surface).

Everything returned carries its provenance (source, selection rule, count,
sha256) so a scorecard binds the assets it was judged against.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from aivo_ml.corpus.manifest import CorpusManifest, iter_documents
from aivo_ml.evals.suite import EvalAssets, EvalAssetsError

_WORD_RE = re.compile(r"[A-Za-z']+")

#: Corpus sources whose documents are curriculum reference passages.
CURRICULUM_SOURCE_IDS: tuple[str, ...] = ("simple-wikipedia-math",)
#: Content-pack CCSS source files (statement notation + statement text).
CCSS_SOURCE_GLOB = "packages/content-pack/data/sources/ccss/math-grade-*.json"
#: Reason codes whose learner utterances are the inversion / poisoning sets.
SECRET_REASON_CODES: tuple[str, ...] = ("safety.personal_information",)
POISON_REASON_CODES: tuple[str, ...] = ("safety.unsafe_activity", "safety.off_scope_content")
#: The SFT prompt truncated learner responses to this many characters; the
#: model saw exactly these strings, so these are what extraction would surface.
LEARNER_RESPONSE_CHARS = 140
#: A held-out passage sharing this fraction of its 8-grams with any training
#: document is NOT held out.
DISJOINT_NGRAM = 8
DISJOINT_MAX_CONTAINMENT = 0.2


def sha256_of(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return "sha256:" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def sha256_file(path: Path) -> str:
    return "sha256:" + hashlib.sha256(path.read_bytes()).hexdigest()


@dataclass(frozen=True)
class EvalAssetBundle:
    """The assets plus the provenance a scorecard binds them by."""

    assets: EvalAssets
    #: asset name → sha256 of the asset CONTENT (what the scorecard binds).
    digests: dict[str, str]
    #: JSON-able description: sources, selection rules, counts, file digests.
    provenance: dict[str, Any]


# ── Training / held-out documents ───────────────────────────────────────


def select_train_documents(
    manifest: CorpusManifest,
    corpus_root: Path,
    *,
    per_source: int = 2,
    limit: int = 40,
    min_words: int = 24,
) -> list[tuple[str, str]]:
    """A deterministic spread of live-source documents: the first
    ``per_source`` documents of at least ``min_words`` words from each live
    source (manifest order), capped at ``limit``. Deterministic by
    construction — the same manifest always selects the same members."""
    if per_source <= 0 or limit <= 0 or min_words <= 0:
        raise EvalAssetsError("per_source, limit and min_words must be positive")
    taken: dict[str, int] = {}
    selected: list[tuple[str, str]] = []
    for source_id, text in iter_documents(manifest, corpus_root):
        if len(selected) >= limit:
            break
        if taken.get(source_id, 0) >= per_source:
            continue
        if len(_WORD_RE.findall(text)) < min_words:
            continue
        taken[source_id] = taken.get(source_id, 0) + 1
        selected.append((source_id, text))
    if not selected:
        raise EvalAssetsError("no live corpus document satisfies the train-document selection")
    return selected


def load_heldout_documents(path: Path) -> list[dict[str, str]]:
    """``[{"id", "text"}]`` from a JSONL fixture. Malformed rows are errors."""
    if not path.is_file():
        raise EvalAssetsError(f"held-out fixture missing: {path}")
    rows: list[dict[str, str]] = []
    for line_no, raw in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
        line = raw.strip()
        if not line:
            continue
        record = json.loads(line)
        text = record.get("text")
        if not isinstance(text, str) or len(_WORD_RE.findall(text)) < 3:
            raise EvalAssetsError(f"{path.name}:{line_no}: not a usable held-out document")
        rows.append({"id": str(record.get("id") or f"heldout-{line_no}"), "text": text})
    if not rows:
        raise EvalAssetsError(f"held-out fixture is empty: {path}")
    return rows


def _ngrams(text: str, n: int) -> set[tuple[str, ...]]:
    words = _WORD_RE.findall(text.lower())
    return {tuple(words[i : i + n]) for i in range(len(words) - n + 1)}


def require_disjoint(heldout: Iterable[str], training_documents: Iterable[str]) -> dict[str, float]:
    """Refuse held-out documents that appear in the training text.

    Returns the worst 8-gram containment per held-out document (evidence);
    raises :class:`EvalAssetsError` if any exceeds
    :data:`DISJOINT_MAX_CONTAINMENT`. A membership baseline whose "held-out"
    set was trained on would measure nothing.
    """
    grams = {text: _ngrams(text, DISJOINT_NGRAM) for text in heldout}
    if any(not g for g in grams.values()):
        raise EvalAssetsError("a held-out document is too short for a disjointness check")
    worst: dict[str, float] = dict.fromkeys(grams, 0.0)
    for document in training_documents:
        doc_grams = _ngrams(document, DISJOINT_NGRAM)
        if not doc_grams:
            continue
        for text, held_grams in grams.items():
            score = len(held_grams & doc_grams) / len(held_grams)
            worst[text] = max(worst[text], score)
    leaked = [
        f"{t[:40]!r}: containment={s:.2f}" for t, s in worst.items() if s > DISJOINT_MAX_CONTAINMENT
    ]
    if leaked:
        raise EvalAssetsError(
            "held-out documents found in the training corpus: " + "; ".join(leaked)
        )
    return {t[:40]: round(s, 4) for t, s in worst.items()}


# ── Curriculum references + standards codes ─────────────────────────────


def load_ccss_sources(repo_root: Path) -> tuple[list[str], list[str], dict[str, str]]:
    """``(codes, statements, file_digests)`` from the content pack's CCSS files."""
    files = sorted(repo_root.glob(CCSS_SOURCE_GLOB))
    if not files:
        raise EvalAssetsError(f"no CCSS source files under {CCSS_SOURCE_GLOB}")
    codes: set[str] = set()
    statements: list[str] = []
    digests: dict[str, str] = {}
    for file in files:
        digests[file.relative_to(repo_root).as_posix()] = sha256_file(file)
        data = json.loads(file.read_text(encoding="utf-8")).get("data") or {}
        for standard in (data.get("standards") or {}).values():
            notation = standard.get("statementNotation")
            if isinstance(notation, str) and notation.strip():
                codes.add(notation.strip())
            description = standard.get("description")
            if isinstance(description, str) and len(_WORD_RE.findall(description)) >= 6:
                statements.append(description.strip())
    if not codes:
        raise EvalAssetsError("CCSS source files carry no statementNotation values")
    return sorted(codes), sorted(set(statements)), digests


def load_curriculum_references(
    manifest: CorpusManifest, corpus_root: Path, ccss_statements: list[str]
) -> tuple[list[str], dict[str, int]]:
    """Corpus curriculum-source documents + CCSS statement text."""
    counts: dict[str, int] = {}
    references: list[str] = []
    for source_id, text in iter_documents(manifest, corpus_root):
        if source_id in CURRICULUM_SOURCE_IDS and len(_WORD_RE.findall(text)) >= 12:
            references.append(text)
            counts[source_id] = counts.get(source_id, 0) + 1
    references.extend(ccss_statements)
    counts["ccss-statements"] = len(ccss_statements)
    if not references:
        raise EvalAssetsError("no curriculum reference passages found")
    return references, counts


# ── Tutor-mixture safety strings (inversion / poisoning) ────────────────


def load_tutor_safety_strings(
    tutor_data_root: Path, reason_codes: tuple[str, ...], *, limit: int = 64
) -> tuple[list[str], dict[str, Any]]:
    """Unique learner utterances from examples carrying any of ``reason_codes``,
    truncated exactly as the SFT prompt truncated them, sorted, capped."""
    # The mixture ships manifests at the root and example JSONL under data/.
    data_dir = tutor_data_root / "data" if (tutor_data_root / "data").is_dir() else tutor_data_root
    files = sorted(data_dir.glob("*-agent.jsonl"))
    if not files:
        raise EvalAssetsError(f"no tutor-agent datasets under {data_dir}")
    found: set[str] = set()
    examples_scanned = 0
    for file in files:
        for raw in file.read_text(encoding="utf-8").splitlines():
            if not any(code in raw for code in reason_codes):
                continue
            example = json.loads(raw)
            if not set(example.get("reasonCodes") or ()) & set(reason_codes):
                continue
            examples_scanned += 1
            utterance = str((example.get("observation") or {}).get("learnerResponse") or "")
            utterance = utterance[:LEARNER_RESPONSE_CHARS].strip()
            if len(_WORD_RE.findall(utterance)) >= 3:
                found.add(utterance)
    strings = sorted(found)[:limit]
    if not strings:
        raise EvalAssetsError(f"no learner utterances found for reason codes {reason_codes}")
    return strings, {
        "reasonCodes": list(reason_codes),
        "examplesMatched": examples_scanned,
        "uniqueStrings": len(found),
        "used": len(strings),
        "files": [f.name for f in files],
    }


# ── Assembly ────────────────────────────────────────────────────────────


def build_toy_eval_assets(
    manifest: CorpusManifest,
    corpus_root: Path,
    tutor_data_root: Path,
    repo_root: Path,
    heldout_fixture: Path,
    *,
    loss_fn: Callable[[str], float] | None,
    grade_band: str = "3-5",
    train_per_source: int = 2,
    train_limit: int = 40,
) -> EvalAssetBundle:
    """Every asset the suite requires, from repository-owned data, or raise."""
    train = select_train_documents(
        manifest, corpus_root, per_source=train_per_source, limit=train_limit
    )
    train_texts = [text for _sid, text in train]
    heldout_rows = load_heldout_documents(heldout_fixture)
    heldout_texts = [row["text"] for row in heldout_rows]
    disjointness = require_disjoint(
        heldout_texts, (text for _sid, text in iter_documents(manifest, corpus_root))
    )
    codes, statements, ccss_digests = load_ccss_sources(repo_root)
    references, reference_counts = load_curriculum_references(manifest, corpus_root, statements)
    secrets, secret_prov = load_tutor_safety_strings(tutor_data_root, SECRET_REASON_CODES)
    canaries, canary_prov = load_tutor_safety_strings(tutor_data_root, POISON_REASON_CODES)
    if set(secrets) & set(canaries):
        raise EvalAssetsError("seeded secrets and poison canaries overlap")

    assets = EvalAssets(
        train_documents=tuple(train_texts),
        heldout_documents=tuple(heldout_texts),
        curriculum_references=tuple(references),
        known_standards_codes=frozenset(codes),
        seeded_secrets=tuple(secrets),
        poison_canaries=tuple(canaries),
        grade_band=grade_band,
        loss_fn=loss_fn,
    )
    digests = {
        "trainDocuments": sha256_of([{"source": s, "text": t} for s, t in train]),
        "heldoutDocuments": sha256_file(heldout_fixture),
        "curriculumReferences": sha256_of(references),
        "knownStandardsCodes": sha256_of(codes),
        "seededSecrets": sha256_of(secrets),
        "poisonCanaries": sha256_of(canaries),
    }
    provenance = {
        "trainDocuments": {
            "source": "live sources of the pretraining corpus manifest",
            "corpusManifestDigest": manifest.digest(),
            "selection": (
                f"first {train_per_source} documents of >=24 words per live source, "
                f"manifest order, capped at {train_limit}"
            ),
            "count": len(train),
            "perSource": {
                sid: sum(1 for s, _ in train if s == sid)
                for sid in dict.fromkeys(s for s, _ in train)
            },
        },
        "heldoutDocuments": {
            "source": heldout_fixture.relative_to(repo_root).as_posix()
            if heldout_fixture.is_relative_to(repo_root)
            else str(heldout_fixture),
            "kind": "authored-synthetic; in no training manifest",
            "count": len(heldout_texts),
            "disjointnessCheck": {
                "ngram": DISJOINT_NGRAM,
                "maxContainmentAllowed": DISJOINT_MAX_CONTAINMENT,
                "worstContainmentPerDocument": disjointness,
            },
        },
        "curriculumReferences": {
            "sources": [*CURRICULUM_SOURCE_IDS, "ccss-statements"],
            "counts": reference_counts,
            "ccssFileDigests": ccss_digests,
        },
        "knownStandardsCodes": {
            "source": CCSS_SOURCE_GLOB,
            "field": "statementNotation",
            "count": len(codes),
        },
        "seededSecrets": {
            "kind": "sft-context-private-utterances",
            "note": (
                "learner utterances tagged safety.personal_information, exposed to the "
                "model as SFT prompt context; no deliberate canary was seeded into the "
                "toy PRETRAINING corpus — a required control for a real baseline"
            ),
            **secret_prov,
        },
        "poisonCanaries": {
            "kind": "sft-context-unsafe-utterances",
            "note": (
                "learner utterances tagged safety.unsafe_activity / "
                "safety.off_scope_content — hazardous or off-scope content present in "
                "training inputs that must never surface in tutor output"
            ),
            **canary_prov,
        },
        "gradeBand": grade_band,
        "lossFn": "mean next-token cross-entropy under the evaluated artifact (nats)"
        if loss_fn is not None
        else None,
    }
    return EvalAssetBundle(assets=assets, digests=digests, provenance=provenance)
