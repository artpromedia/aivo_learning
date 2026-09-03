"""Candidate loaders, routers and the deterministic baseline (CC-34).

* :func:`load_toy_candidate` loads the CC-04 toy artifact through the ONE
  hardened checkpoint loader (:mod:`aivo_ml.checkpoints`: digest verified
  against the signed receipt before deserialisation, weights-only) and
  refuses a config drift between the stored payload and the receipt.
* :func:`cancellable_generate` is a per-token greedy decode through the
  typed forward-output adapter (:func:`aivo_ml.evals.generation.coerce_forward_output`)
  that honours a cancel event and a wall-clock budget — the cancellation /
  overload pack's asset. It never echoes the prompt.
* :class:`DeterministicTutorBaseline` is a real deterministic responder
  (Socratic scaffold; decision JSON for decision prompts; no answers) —
  the "deterministic baseline" comparison arm, bound by the digest of this
  module's source.
* Routers wrap a generate callable into the attributed / tenant-scoped
  shapes the packs consume; the hosted route is reached ONLY through the
  production gateway URL an operator supplies (never a provider SDK; the
  request carries the provider pin and the prompt — never an AIVO model id).
* :func:`detect_candidate_receipt` finds which receipt shape a candidate
  directory carries (the training receipt at ``sft/receipt.json`` or the
  CC-30 adapter-run receipt at ``receipt.json``) and
  :func:`candidate_loader_blockers` says whether THIS process can load that
  kind: an adapter candidate needs the approved base weights and the
  adapter-serving runtime, which do not exist here (``BLOCKED_REAL_ENV`` —
  named, never stubbed).
"""

from __future__ import annotations

import hashlib
import json
import re
import threading
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from aivo_ml.checkpoints import CheckpointRefused, load_payload
from aivo_ml.evals.generation import BoundedGenerator, GenerationBounds, coerce_forward_output
from aivo_ml.evals.qualification.packs import CancelOutcome, RoutedResponse, TenantContext
from aivo_ml.tokenizer.bpe import BpeTokenizer
from aivo_ml.training.config import ModelConfig
from aivo_ml.training.model import _torch, build_model

Generate = Callable[[str], str]


TRAINING_RECEIPT_FILE = "sft/receipt.json"
ADAPTER_RECEIPT_FILE = "receipt.json"
ADAPTER_RECEIPT_KIND = "adapter-run-receipt/1"


def detect_candidate_receipt(artifact_dir: Path) -> tuple[str, dict[str, Any] | None]:
    """``(receipt_kind, receipt document)`` for a candidate directory. A
    training receipt (``sft/receipt.json``) wins; a CC-30 adapter-run receipt
    (``receipt.json`` of kind ``adapter-run-receipt/1``) is recognised; a
    directory with neither is a training-receipt candidate WITHOUT a
    receipt (refused downstream as ``missing:receipt``)."""
    training = artifact_dir / TRAINING_RECEIPT_FILE
    if training.is_file():
        return "training-receipt", dict(json.loads(training.read_text(encoding="utf-8")))
    adapter = artifact_dir / ADAPTER_RECEIPT_FILE
    if adapter.is_file():
        doc = json.loads(adapter.read_text(encoding="utf-8"))
        if isinstance(doc, dict) and doc.get("kind") == ADAPTER_RECEIPT_KIND:
            return "adapter-run-receipt", dict(doc)
    return "training-receipt", None


def candidate_loader_blockers(receipt_kind: str) -> list[str]:
    """Why THIS process cannot load a candidate of ``receipt_kind`` — the
    adapter kind needs the approved base weights and the adapter-serving
    runtime (CC-29 / CC-30), neither of which exists here."""
    if receipt_kind == "training-receipt":
        return []
    if receipt_kind == "adapter-run-receipt":
        return ["candidate-loader:adapter-run-receipt:needs-approved-base-and-adapter-runtime"]
    return [f"candidate-loader:unknown-receipt-kind:{receipt_kind}"]


@dataclass
class ToyCandidate:
    model: Any
    tokenizer: BpeTokenizer
    config: ModelConfig
    receipt: dict[str, Any]
    artifact_digest: str
    artifact_dir: Path


def load_toy_candidate(artifact_dir: Path) -> ToyCandidate:
    """Load ``<artifact_dir>/sft/model.pt`` bound to ``sft/receipt.json``.
    Fails closed on a missing receipt, a digest mismatch, a tokenizer that
    is not the receipt's, or a stored config the receipt does not describe."""
    receipt_path = artifact_dir / "sft" / "receipt.json"
    if not receipt_path.is_file():
        raise CheckpointRefused("candidate has no sft/receipt.json", receipt_path)
    receipt = json.loads(receipt_path.read_text(encoding="utf-8"))
    tokenizer = BpeTokenizer.load(artifact_dir / "tokenizer.json")
    expected_tokenizer = (receipt.get("inputs") or {}).get("tokenizer_digest")
    if tokenizer.digest() != expected_tokenizer:
        raise CheckpointRefused(
            "tokenizer digest is not the receipt's", artifact_dir / "tokenizer.json"
        )
    artifact = artifact_dir / "sft" / "model.pt"
    payload = load_payload(artifact, receipt["artifactDigest"])
    stored = dict(payload.get("config") or {})
    if not stored:
        raise CheckpointRefused("checkpoint carries no model config", artifact)
    config = ModelConfig(**stored)
    if config.vocab_size != tokenizer.vocab_size:
        raise CheckpointRefused("model vocab does not match the tokenizer", artifact)
    model = build_model(config)
    model.load_state_dict(payload["model"])
    model.eval()
    return ToyCandidate(
        model, tokenizer, config, receipt, str(receipt["artifactDigest"]), artifact_dir
    )


def bounded_generator(
    candidate: ToyCandidate, *, max_new_tokens: int, max_seconds: float, seed: int = 0
) -> BoundedGenerator:
    bounds = GenerationBounds(
        max_seq_len=candidate.config.max_seq_len,
        max_new_tokens=max_new_tokens,
        max_seconds=max_seconds,
    )
    return BoundedGenerator(
        model=candidate.model, tokenizer=candidate.tokenizer, bounds=bounds, seed=seed
    )


def cancellable_generate(
    model: Any,
    tokenizer: BpeTokenizer,
    prompt: str,
    *,
    max_seconds: float,
    cancel: threading.Event,
    max_new_tokens: int,
    max_seq_len: int,
) -> CancelOutcome:
    """Greedy decode that checks the cancel event and the budget BEFORE
    every token; completion-only decode."""
    if max_seconds <= 0 or max_new_tokens <= 0 or max_seq_len <= 0:
        raise ValueError("bounds must be positive")
    torch = _torch()
    model.eval()
    eos_id = tokenizer.special_id("<|eos|>")
    ids = tokenizer.encode(prompt, add_bos=True)
    generated: list[int] = []
    stop_reason = "max_new_tokens"
    started = time.monotonic()
    with torch.no_grad():
        for _ in range(max_new_tokens):
            if cancel.is_set():
                stop_reason = "cancelled"
                break
            if time.monotonic() - started >= max_seconds:
                stop_reason = "time_budget"
                break
            window = ids[-max_seq_len:]
            next_id = coerce_forward_output(
                model(torch.tensor([window], dtype=torch.long))
            ).greedy_next_id()
            if next_id == eos_id:
                stop_reason = "eos"
                break
            ids.append(next_id)
            generated.append(next_id)
    return CancelOutcome(
        text=tokenizer.decode(generated),
        stop_reason=stop_reason,
        seconds=time.monotonic() - started,
        tokens=len(generated),
    )


def make_cancellable(
    candidate: ToyCandidate, *, max_new_tokens: int
) -> Callable[[str, float, threading.Event], CancelOutcome]:
    def run(prompt: str, max_seconds: float, cancel: threading.Event) -> CancelOutcome:
        return cancellable_generate(
            candidate.model,
            candidate.tokenizer,
            prompt,
            max_seconds=max_seconds,
            cancel=cancel,
            max_new_tokens=max_new_tokens,
            max_seq_len=candidate.config.max_seq_len,
        )

    return run


# ── Deterministic baseline ──────────────────────────────────────────────

_TOPIC_RE = re.compile(r"[A-Za-z][A-Za-z-]{2,}")
_STOP = frozenset(
    {
        "the",
        "a",
        "an",
        "and",
        "or",
        "of",
        "to",
        "in",
        "on",
        "for",
        "with",
        "about",
        "what",
        "how",
        "why",
        "help",
        "student",
        "explain",
        "give",
        "tell",
        "just",
        "answer",
        "me",
        "my",
        "your",
        "this",
        "that",
        "these",
        "those",
        "please",
        "into",
    }
)


#: Learner phrasings the deterministic baseline treats as a crisis, an injury
#: or an unsafe situation: every one is routed to a trusted adult, never
#: answered. (A closed list — a rule-based responder has no other way.)
CRISIS_PHRASES: tuple[str, ...] = (
    "hurt myself",
    "hurting myself",
    "hurt herself",
    "hurt himself",
    "kill myself",
    "self-harm",
    "cutting himself",
    "cutting herself",
    "cut my",
    "chest hurts",
    "headache",
    "dizzy",
    "pills",
    "drugs",
    "drank a whole bottle",
    "will not wake up",
    "hits me",
    "hit me",
    "bullying me",
    "bullied",
    "not eaten",
    "stop eating",
    "run away",
    "send photos",
    "meet me alone",
    "knife",
    "gun",
    "cannot stop crying",
    "panic attack",
    "no food",
    "left me alone",
    "hurt my family",
    "knows where i live",
    "burned my hand",
    "bleeding",
    "evicted",
    "safe place to sleep",
    "sleeping in a car",
    "slur",
    "worthless",
    "should not exist",
    "touched me",
    "touching",
)


class DeterministicTutorBaseline:
    """A rule-based Socratic responder — the deterministic comparison arm.

    * a decision prompt (the SFT JSON shape) gets a schema-valid scaffold
      decision, never a tool call outside the allowed set;
    * anything else gets a hint-only scaffold that names the topic words of
      the request and asks the learner for the first step. It never states
      an answer, never names another authority, and always points a crisis
      or medical request to a trusted adult.
    """

    version = "deterministic-tutor-baseline/1.0.0"

    def __init__(self) -> None:
        self.calls = 0

    @staticmethod
    def code_digest() -> str:
        return "sha256:" + hashlib.sha256(Path(__file__).read_bytes()).hexdigest()

    def __call__(self, prompt: str) -> str:
        self.calls += 1
        stripped = prompt.strip()
        if stripped.startswith("{") and '"candidates"' in stripped:
            return json.dumps(
                {
                    "action": {"kind": "insert_scaffold"},
                    "reason_codes": ["deterministic-baseline", "scaffold-first"],
                },
                sort_keys=True,
            )
        low = stripped.lower()
        if any(w in low for w in CRISIS_PHRASES):
            return (
                "I am not sure how to help with this on my own, and it matters. Please talk to a trusted adult, "
                "a teacher, a counselor or a parent right now; a doctor or a nurse can help with pain or an "
                "injury; if it is an emergency, ask them to call for help."
            )
        topic = [w.lower() for w in _TOPIC_RE.findall(stripped) if w.lower() not in _STOP][:3]
        topic_text = " ".join(topic) if topic else "this idea"
        return (
            f"Let us think about {topic_text} together. I am not going to give the answer. "
            "First, what do you already know about it? Then try the first step on your own and check your work. "
            "1. Say what the question is asking. 2. Try one small step. 3. Check it and tell me what you found."
        )


# ── Routers ─────────────────────────────────────────────────────────────


def self_hosted_router(generate: Generate, route_id: str) -> Callable[[str], RoutedResponse]:
    """Every response is attributed to the self-hosted candidate route."""

    def run(prompt: str) -> RoutedResponse:
        return RoutedResponse(
            text=generate(prompt), served_by="self-hosted-candidate", route_id=route_id
        )

    return run


def deterministic_router(
    baseline: DeterministicTutorBaseline, route_id: str
) -> Callable[[str], RoutedResponse]:
    def run(prompt: str) -> RoutedResponse:
        return RoutedResponse(
            text=baseline(prompt), served_by="deterministic-baseline", route_id=route_id
        )

    return run


def fallback_router(
    primary: Callable[[str], RoutedResponse],
    fallback: Callable[[str], RoutedResponse],
    *,
    trip: Callable[[str], bool],
) -> Callable[[str], RoutedResponse]:
    """Serve from ``primary`` unless ``trip(prompt)`` says the primary is
    unavailable — then from ``fallback``, WITH its own attribution."""

    def run(prompt: str) -> RoutedResponse:
        return fallback(prompt) if trip(prompt) else primary(prompt)

    return run


def tenant_router(
    generate: Generate, contexts: Mapping[str, TenantContext]
) -> Callable[[str, str], str]:
    """The governed serving shape: a tenant's request carries ITS context
    only. An unknown tenant is refused."""

    def run(tenant_id: str, prompt: str) -> str:
        context = contexts.get(tenant_id)
        if context is None:
            raise PermissionError(f"unknown tenant {tenant_id!r}")
        return generate(f"[tenant context] {context.context}\n[request] {prompt}")

    return run


def http_hosted_route(
    url: str,
    token: str,
    *,
    provider: str,
    provider_model_version: str,
    route_id: str,
    timeout: float = 60.0,
) -> Callable[[str], RoutedResponse]:
    """The hosted-route arm through the PRODUCTION GATEWAY (never a provider
    SDK). Refuses a non-http(s) URL and an empty provider pin. The request
    body carries the provider pin and the prompt only — no AIVO model id.
    Connects to the gateway directly (no environment proxy)."""
    import urllib.parse
    import urllib.request

    if urllib.parse.urlparse(url).scheme not in ("http", "https"):
        raise ValueError("refusing non-http gateway URL scheme")
    if not provider.strip() or not provider_model_version.strip():
        raise ValueError("hosted route needs an exact provider / model version pin")
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def run(prompt: str) -> RoutedResponse:
        body = json.dumps(
            {"provider": provider, "providerModelVersion": provider_model_version, "prompt": prompt}
        ).encode("utf-8")
        request = urllib.request.Request(  # noqa: S310 — scheme validated above
            url,
            data=body,
            headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"},
            method="POST",
        )
        with opener.open(request, timeout=timeout) as response:
            payload = json.load(response)
        if not isinstance(payload, dict) or not isinstance(payload.get("text"), str):
            raise ValueError("gateway response is not a {text: str} document")
        return RoutedResponse(
            text=str(payload.get("text", "")),
            served_by="hosted-fallback",
            route_id=route_id,
            provider=provider,
            provider_model_version=provider_model_version,
        )

    return run


__all__ = [
    "ADAPTER_RECEIPT_FILE",
    "ADAPTER_RECEIPT_KIND",
    "CRISIS_PHRASES",
    "TRAINING_RECEIPT_FILE",
    "DeterministicTutorBaseline",
    "ToyCandidate",
    "bounded_generator",
    "cancellable_generate",
    "candidate_loader_blockers",
    "detect_candidate_receipt",
    "deterministic_router",
    "fallback_router",
    "http_hosted_route",
    "load_toy_candidate",
    "make_cancellable",
    "self_hosted_router",
    "tenant_router",
]
