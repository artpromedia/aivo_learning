"""Homework OCR processor (HW-1).

Photo → text with ONE model: the Aivo-hosted reading model ``aivo-vision``,
reached through the Aivo model gateway (vision/aivo_ocr.py). Owner decision
HW-D1: no hosted vendor model on this path and no hosted fallback. The
pre-HW-1 code sent photos to a hosted vision chain the gateway refuses on this
call, swallowed the refusal and returned "OCR processing failed" as the page
text — so every upload ended with zero problems. Failures are now typed
(:class:`OcrFailed`) and the route answers with them.

After reading, everything is deterministic (vision/ocr_postprocess.py): math
normalization, LaTeX extraction, problem splitting with answer choices, and a
per-problem reading confidence. A problem below the confirmation threshold is
flagged ``needs_confirmation`` — it is shown to the child or adult to confirm,
fix, retake or type, never guessed. Personal details in the worksheet header
are removed before any later model call (vision/worksheet_redaction.py).
"""

from __future__ import annotations

import base64
import logging
from dataclasses import dataclass, field
from typing import Any

from ..services.budget_caps import TenantBudgetRequired
from .aivo_ocr import OcrFailed, OcrReading, read_homework_image
from .ocr_postprocess import (
    classify_problem,
    confirm_threshold,
    estimate_confidence,
    extract_math_expressions,
    normalize_math,
    runtime_line_confidence,
    split_problems,
)
from .subject_detector import DetectedSubject, detect_subject
from .worksheet_redaction import redact_worksheet_text

logger = logging.getLogger(__name__)

__all__ = [
    "ExtractedDocument",
    "ExtractedProblem",
    "OcrFailed",
    "TenantBudgetRequired",
    "process_ocr",
    "read_homework_image",
]

#: Bumped when the post-processing changes what a reading produces.
ENGINE_VERSION = "aivo-ocr-pipeline/1"


@dataclass
class ExtractedProblem:
    number: int
    problem_text: str
    problem_type: str
    extracted_choices: list[str] = field(default_factory=list)
    detected_equations_latex: list[str] = field(default_factory=list)
    student_answer: str | None = None
    # HW-1 d: per-problem reading confidence and where it came from
    # ("runtime" = the reading model's own scores, "heuristic" = estimated
    # from the text, "typed" = the learner/adult typed it).
    confidence: float = 1.0
    confidence_source: str = "typed"
    needs_confirmation: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "number": self.number,
            "problem_text": self.problem_text,
            "problem_type": self.problem_type,
            "extracted_choices": self.extracted_choices,
            "detected_equations_latex": self.detected_equations_latex,
            "student_answer": self.student_answer,
            "confidence": self.confidence,
            "confidence_source": self.confidence_source,
            "needs_confirmation": self.needs_confirmation,
        }


@dataclass
class ExtractedDocument:
    raw_text: str = ""
    handwritten_text: str = ""
    math_equations: list[str] = field(default_factory=list)
    tables: list[dict[str, Any]] = field(default_factory=list)
    diagrams: list[str] = field(default_factory=list)
    detected_subject: DetectedSubject | None = None
    problems: list[ExtractedProblem] = field(default_factory=list)
    model: str = ""
    engine_version: str = ENGINE_VERSION
    deployment_id: str | None = None
    model_version: str | None = None
    provider: str | None = None
    served_by: str | None = None
    confirm_threshold: float = 0.75
    redactions: dict[str, int] = field(default_factory=dict)

    @property
    def needs_confirmation_count(self) -> int:
        return sum(1 for p in self.problems if p.needs_confirmation)

    def to_dict(self) -> dict[str, Any]:
        return {
            "raw_text": self.raw_text,
            "handwritten_text": self.handwritten_text,
            "math_equations": self.math_equations,
            "tables": self.tables,
            "diagrams": self.diagrams,
            "detected_subject": self.detected_subject.to_dict() if self.detected_subject else None,
            "problems": [p.to_dict() for p in self.problems],
            "model": self.model,
            "engine_version": self.engine_version,
            "deployment_id": self.deployment_id,
            "model_version": self.model_version,
            "provider": self.provider,
            "served_by": self.served_by,
            "confirm_threshold": self.confirm_threshold,
            "needs_confirmation_count": self.needs_confirmation_count,
            # Counts only — never the removed values.
            "redactions": self.redactions,
        }


async def process_ocr(
    image_base64: str | None = None,
    text_input: str | None = None,
    mime_type: str = "image/jpeg",
    tenant_id: str | None = None,
    learner_ref: str | None = None,
) -> ExtractedDocument:
    """Extract problems from a homework photo, a PDF, or pasted text.

    * Pasted text and PDFs with a text layer never call a model and need no
      tenant.
    * A photo is read by the Aivo reading model (or the T0 test bridge for
      allow-listed bridge tenants); the tenant is REQUIRED
      (:class:`TenantBudgetRequired`, before any call).
    * A PDF with no text layer is not sent anywhere: it is refused as
      ``ocr_unsupported_file`` so the client can ask for a photo or typing.

    Raises :class:`OcrFailed` for every reading failure — never returns a
    failure message dressed up as page text.
    """
    if text_input and not image_base64:
        return await _process_text_input(text_input, source="typed")

    if not image_base64:
        raise OcrFailed("ocr_unreadable", retryable=False, reason="no_input")

    if mime_type == "application/pdf":
        return await _process_pdf(image_base64)

    reading = await read_homework_image(
        image_base64=image_base64,
        mime_type=mime_type,
        tenant_id=tenant_id,
        learner_ref=learner_ref,
    )
    return await _document_from_reading(reading)


async def _document_from_reading(reading: OcrReading) -> ExtractedDocument:
    redaction = redact_worksheet_text(reading.text)
    doc = await _process_text_input(
        redaction.text,
        source="runtime" if reading.lines else "heuristic",
        lines=reading.lines,
        truncated=reading.truncated,
    )
    doc.model = reading.model
    doc.deployment_id = reading.deployment_id
    doc.model_version = reading.model_version
    doc.provider = reading.provider
    doc.served_by = reading.served_by
    doc.redactions = dict(redaction.removed)
    if not doc.problems:
        raise OcrFailed("ocr_unreadable", retryable=True, reason="no_problems")
    return doc


#: Pages of a text-layer PDF read per upload (the capability endpoint reports it).
PDF_MAX_PAGES = 10


async def _process_pdf(pdf_base64: str) -> ExtractedDocument:
    """A PDF's own text layer (pypdf); no text layer → typed refusal."""
    import io

    try:
        pdf_bytes = base64.b64decode(pdf_base64)
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(pdf_bytes))
        pages_text = []
        for page in reader.pages[:PDF_MAX_PAGES]:
            text = page.extract_text()
            if text and text.strip():
                pages_text.append(text.strip())
    except ImportError as exc:
        raise OcrFailed(
            "ocr_unsupported_file", retryable=False, reason="pdf_reader_missing"
        ) from exc
    except Exception as exc:
        logger.warning("homework_ocr: PDF could not be opened (%s)", type(exc).__name__)
        raise OcrFailed("ocr_unsupported_file", retryable=False, reason="pdf_unreadable") from exc
    if not pages_text:
        # HW-D1: a scanned PDF is NOT sent to a hosted vision model. The
        # reading model takes images; the client asks for a photo or typing.
        raise OcrFailed("ocr_unsupported_file", retryable=False, reason="pdf_without_text")
    redaction = redact_worksheet_text("\n\n".join(pages_text))
    doc = await _process_text_input(redaction.text, source="pdf_text")
    doc.redactions = dict(redaction.removed)
    return doc


async def _process_text_input(
    text: str,
    *,
    source: str,
    lines: list[dict[str, Any]] | None = None,
    truncated: bool = False,
) -> ExtractedDocument:
    """Deterministic post-processing shared by every input kind."""
    normalized, _subs = normalize_math(text)
    doc = ExtractedDocument(raw_text=text, confirm_threshold=confirm_threshold())
    split = split_problems(normalized)
    all_latex: list[str] = []
    for index, item in enumerate(split):
        math = extract_math_expressions(item.text)
        latex = [m.latex for m in math]
        all_latex.extend(latex)
        if source in ("typed", "pdf_text"):
            confidence, conf_source = 1.0, "typed" if source == "typed" else "pdf_text"
        else:
            runtime = runtime_line_confidence(lines, item.text) if lines else None
            is_last = index == len(split) - 1
            if runtime is not None:
                confidence, conf_source = runtime, "runtime"
            else:
                confidence = estimate_confidence(item.text, truncated=truncated and is_last)
                conf_source = "heuristic"
        doc.problems.append(
            ExtractedProblem(
                number=item.number,
                problem_text=item.text,
                problem_type=classify_problem(item.text, item.choices, math),
                extracted_choices=item.choices,
                detected_equations_latex=latex,
                confidence=confidence,
                confidence_source=conf_source,
                needs_confirmation=conf_source in ("runtime", "heuristic")
                and confidence < doc.confirm_threshold,
            )
        )
    doc.math_equations = all_latex
    doc.detected_subject = await detect_subject(normalized)
    return doc
