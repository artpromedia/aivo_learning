"""PII / secrets scanners + the five-report bundle (GAP TAP-18/19).

The tutor-agent dataset approval gate (``TutorAgentDatasetManifest``,
``REQUIRED_REPORTS``) demands five reports — dedup, contamination,
quality, pii, secrets — each ``clean`` or ``resolved`` before a manifest
may be approved. This module produces them.

Design rules (house conventions):

  * **Report, never delete.** Every scanner returns findings; the caller
    (or a human reviewer) decides what happens to the flagged lines.
  * **Masked excerpts only.** A finding proves the match exists without
    re-publishing it — a secrets report that echoes the secret is itself
    a leak. Excerpts are masked and capped at 40 characters.
  * **Honest absence.** ``build_reports`` runs contamination against a
    caller-provided reference corpus; when the caller provides none, the
    report says "clean by absence of a reference corpus" in its detail
    rather than pretending a comparison happened.
  * **Stdlib only.** Regex scanners, not a model: deterministic, cheap
    enough to run on every build, auditable pattern by pattern.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Iterable, Iterator
from pathlib import Path
from typing import Any

from .contamination import ngrams
from .tutor_agent import validate_training_example

#: Word-token width for the contamination overlap check: a shared run of
#: 12 tokens is not idiomatic coincidence.
CONTAMINATION_NGRAM = 12

MAX_EXCERPT = 40

# ── Patterns ──────────────────────────────────────────────────────────
# Each entry: (pattern-name, compiled regex). Names are stable — they
# appear in reports that reviewers and receipts bind to.

PII_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("email", re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")),
    # E.164: + then 8-15 digits (optionally separated).
    ("phone-e164", re.compile(r"\+\d{1,3}[\s.-]?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{2,6}\b")),
    # US: 555-123-4567 / (555) 123-4567 / 555.123.4567 — separators
    # required so plain integers and fractions never match.
    ("phone-us", re.compile(r"\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b")),
    ("ssn", re.compile(r"\b\d{3}-\d{2}-\d{4}\b")),
    (
        "street-address",
        re.compile(
            r"\b\d{1,5}\s+(?:[A-Z][A-Za-z]*\s+){0,2}[A-Z][A-Za-z]*\s+"
            r"(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr|Court|Ct|Way|Place|Pl)\.?\b"
        ),
    ),
    ("dob-date", re.compile(r"\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|\b(?:19|20)\d{2}-\d{2}-\d{2}\b")),
    ("dob-phrase", re.compile(r"\b(?:date\s+of\s+birth|born\s+on|birthday\s+is)\b", re.IGNORECASE)),
)

SECRET_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("pem-private-key", re.compile(r"-----BEGIN(?: [A-Z0-9]+)* PRIVATE KEY-----")),
    ("aws-access-key", re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("github-token", re.compile(r"\bgh[po]_[A-Za-z0-9]{20,}\b")),
    ("sk-key", re.compile(r"\bsk-[A-Za-z0-9_-]{16,}\b")),
    ("jwt", re.compile(r"\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}\b")),
    ("password-literal", re.compile(r"\bpassword\s*=\s*\S{4,}", re.IGNORECASE)),
)


def mask_excerpt(matched: str, limit: int = MAX_EXCERPT) -> str:
    """Prove-it-exists excerpt: first/last 2 chars kept, middle starred,
    hard-capped at `limit` characters. Never echoes the full match."""
    text = matched.strip()
    if len(text) <= 6:
        return "*" * len(text)
    masked = text[:2] + "*" * (len(text) - 4) + text[-2:]
    if len(masked) > limit:
        masked = masked[: limit - 1] + "…"
    return masked


TextSource = str | Path | Iterable[str] | Iterable[tuple[str, str]]


def _iter_texts(source: TextSource) -> Iterator[tuple[str, str]]:
    """Normalize the accepted inputs to (location, text) pairs.

    A str/Path is read as a file, one location per line (``line:N``); an
    iterable yields either bare strings (``text:N``) or explicit
    ``(location, text)`` pairs.
    """
    if isinstance(source, (str, Path)):
        path = Path(source)
        for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), start=1):
            yield f"line:{lineno}", line
        return
    for index, item in enumerate(source, start=1):
        if isinstance(item, tuple):
            location, text = item
            yield str(location), str(text)
        else:
            yield f"text:{index}", str(item)


def _scan(kind: str, patterns: Iterable[tuple[str, re.Pattern[str]]], source: TextSource) -> dict:
    findings: list[dict] = []
    scanned = 0
    for location, text in _iter_texts(source):
        scanned += 1
        for name, regex in patterns:
            for match in regex.finditer(text):
                findings.append(
                    {"location": location, "pattern": name, "excerpt": mask_excerpt(match.group(0))}
                )
    return {
        "kind": kind,
        "status": "findings" if findings else "clean",
        "findings": findings,
        "detail": f"{scanned} text unit(s) scanned, {len(findings)} finding(s)",
    }


def scan_pii(source: TextSource) -> dict:
    """Scan texts (or a file path, line by line) for PII patterns."""
    return _scan("pii", PII_PATTERNS, source)


def scan_secrets(source: TextSource) -> dict:
    """Scan texts (or a file path, line by line) for secret material."""
    return _scan("secrets", SECRET_PATTERNS, source)


# ── The five-report bundle ────────────────────────────────────────────


def _string_leaves(value: Any, out: list[str]) -> None:
    """Collect every string leaf of a JSON value — the scannable surface
    of a training example, wherever the text is nested."""
    if isinstance(value, str):
        out.append(value)
    elif isinstance(value, dict):
        for key, child in value.items():
            out.append(str(key))
            _string_leaves(child, out)
    elif isinstance(value, list):
        for child in value:
            _string_leaves(child, out)


def build_reports(
    dataset_path: str | Path,
    other_corpus: Iterable[tuple[str, str]] = (),
) -> dict[str, dict]:
    """Produce all five ``REQUIRED_REPORTS`` for a JSONL dataset file.

    Returns ``{kind: report}`` for exactly the manifest's report kinds:

      * ``dedup``          — exact-duplicate lines (normalized hash).
      * ``contamination``  — 12-token n-gram overlap between any example's
        text and a caller-provided ``(doc_id, text)`` reference corpus.
        An empty reference corpus cannot prove contamination absent; the
        report is ``clean`` but its detail says clean-by-absence honestly.
      * ``quality``        — every line parses as JSON and passes
        :func:`validate_training_example`.
      * ``pii`` / ``secrets`` — the scanners above, run over every string
        leaf of every example (not just top-level fields).

    Nothing is deleted or rewritten; findings are the caller's decision.
    """
    path = Path(dataset_path)
    lines = path.read_text(encoding="utf-8").splitlines()

    dedup_findings: list[dict] = []
    quality_findings: list[dict] = []
    line_texts: list[tuple[str, str]] = []  # (location, joined text) for scanners
    line_grams: list[tuple[str, set[str]]] = []
    seen_hashes: dict[str, str] = {}

    for lineno, line in enumerate(lines, start=1):
        location = f"line:{lineno}"
        if not line.strip():
            quality_findings.append({"location": location, "pattern": "blank-line", "excerpt": ""})
            continue

        digest = hashlib.sha256(" ".join(line.split()).encode("utf-8")).hexdigest()
        if digest in seen_hashes:
            dedup_findings.append(
                {
                    "location": location,
                    "pattern": f"exact-duplicate-of:{seen_hashes[digest]}",
                    "excerpt": mask_excerpt(line),
                }
            )
        else:
            seen_hashes[digest] = location

        try:
            example = json.loads(line)
        except json.JSONDecodeError as exc:
            quality_findings.append(
                {
                    "location": location,
                    "pattern": f"parse-error:{exc.msg}",
                    "excerpt": mask_excerpt(line),
                }
            )
            line_texts.append((location, line))
            line_grams.append((location, ngrams(line, CONTAMINATION_NGRAM)))
            continue

        for issue in validate_training_example(example if isinstance(example, dict) else {}):
            quality_findings.append(
                {"location": location, "pattern": f"validator:{issue}", "excerpt": ""}
            )

        leaves: list[str] = []
        _string_leaves(example, leaves)
        joined = " ".join(leaves)
        line_texts.append((location, joined))
        line_grams.append((location, ngrams(joined, CONTAMINATION_NGRAM)))

    # Contamination: shared >=12-token n-gram against the reference corpus.
    contamination_findings: list[dict] = []
    corpus_docs = 0
    for doc_id, text in other_corpus:
        corpus_docs += 1
        doc_grams = ngrams(text, CONTAMINATION_NGRAM)
        if not doc_grams:
            continue
        for location, grams in line_grams:
            shared = grams & doc_grams
            if shared:
                contamination_findings.append(
                    {
                        "location": location,
                        "pattern": f"ngram{CONTAMINATION_NGRAM}-overlap:{doc_id}",
                        "excerpt": mask_excerpt(sorted(shared)[0]),
                    }
                )
    if corpus_docs == 0:
        contamination_detail = (
            "clean-by-absence: no reference corpus provided (0 documents compared); "
            "this report proves nothing about corpora that were not supplied"
        )
    else:
        contamination_detail = (
            f"{corpus_docs} reference document(s) compared at n={CONTAMINATION_NGRAM}, "
            f"{len(contamination_findings)} overlap(s)"
        )

    pii_report = scan_pii(line_texts)
    secrets_report = scan_secrets(line_texts)

    def _report(kind: str, findings: list[dict], detail: str) -> dict:
        return {
            "kind": kind,
            "status": "findings" if findings else "clean",
            "findings": findings,
            "detail": detail,
        }

    return {
        "dedup": _report(
            "dedup",
            dedup_findings,
            f"{len(lines)} line(s), {len(dedup_findings)} exact duplicate(s)",
        ),
        "contamination": _report("contamination", contamination_findings, contamination_detail),
        "quality": _report(
            "quality",
            quality_findings,
            f"{len(lines)} line(s) checked: JSON parse + training-example validator",
        ),
        "pii": pii_report,
        "secrets": secrets_report,
    }
